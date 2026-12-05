import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import express from 'express';
import { hashPassword, verifyPassword } from '../auth.js';
import api from '../api.js';
import { getCatalog } from '../data/products.js';

const app = express();
app.use(express.json());
app.use('/api', api);
let server;
let baseUrl;

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

test('catalog contains all homepage products and their offer variants', () => {
  const products = getCatalog();
  assert.equal(products.length, 375);
  assert.equal(new Set(products.map((product) => product.id)).size, products.length);
  assert.equal(products.find((product) => product.id === 'apple-imac').price, 2856.3);
  assert.equal(products.find((product) => product.id === 'apple-imac-offer-02').price, 2056.54);
  assert.equal(products.find((product) => product.id === 'samsung-freestyle-projector').price, 2856.3);
  assert.equal(products.find((product) => product.id === 'leapfrog-leappad-academy').name, 'LeapFrog LeapPad Academy');
});

test('cart API rejects invalid session IDs without querying MongoDB', async () => {
  const response = await fetch(`${baseUrl}/api/cart/not-a-session`);
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: 'A valid browser session ID is required.' });
});

test('orders, cancellation, and account changes require an authenticated account', async () => {
  const [ordersResponse, cancellationResponse, profileResponse, passwordResponse] = await Promise.all([
    fetch(`${baseUrl}/api/orders`),
    fetch(`${baseUrl}/api/orders/EC-12345678/cancel`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: 'defective', resolution: 'refund' }),
    }),
    fetch(`${baseUrl}/api/auth/account`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Customer', email: 'customer@example.com' }),
    }),
    fetch(`${baseUrl}/api/auth/password`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentPassword: 'current password', newPassword: 'new password 123' }),
    }),
  ]);

  assert.equal(ordersResponse.status, 401);
  assert.equal(cancellationResponse.status, 401);
  assert.equal(profileResponse.status, 401);
  assert.equal(passwordResponse.status, 401);
});

test('admin order and session endpoints require an admin session', async () => {
  const [sessionResponse, ordersResponse, paymentResponse, cancelResponse] = await Promise.all([
    fetch(`${baseUrl}/api/admin/auth/me`),
    fetch(`${baseUrl}/api/admin/orders`),
    fetch(`${baseUrl}/api/admin/orders/EC-12345678/payment-status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ paymentStatus: 'paid' }),
    }),
    fetch(`${baseUrl}/api/admin/orders/EC-12345678/cancel`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: 'defective', resolution: 'refund' }),
    }),
  ]);

  assert.equal(sessionResponse.status, 401);
  assert.equal(ordersResponse.status, 401);
  assert.equal(paymentResponse.status, 401);
  assert.equal(cancelResponse.status, 401);
});

test('admin registration requires the configured admin email', async () => {
  const configuredEmail = process.env.ADMIN_EMAIL;
  delete process.env.ADMIN_EMAIL;
  try {
    const response = await fetch(`${baseUrl}/api/admin/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Admin User',
        email: 'admin@example.com',
        password: 'secure-password',
        inviteCode: 'any-code',
      }),
    });
    assert.equal(response.status, 503);
    assert.match((await response.json()).error, /ADMIN_EMAIL/);
  } finally {
    if (configuredEmail !== undefined) process.env.ADMIN_EMAIL = configuredEmail;
  }
});

test('admin invitation delivery requires mail settings and rejects non-admin recipients', async () => {
  const keys = [
    'ADMIN_EMAIL',
    'SMTP_HOST',
    'SMTP_PORT',
    'SMTP_USER',
    'SMTP_PASSWORD',
    'SMTP_FROM',
  ];
  const saved = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  try {
    keys.forEach((key) => delete process.env[key]);
    const unconfiguredResponse = await fetch(`${baseUrl}/api/admin/auth/send-invite`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'owner@example.com' }),
    });
    assert.equal(unconfiguredResponse.status, 503);

    process.env.ADMIN_EMAIL = 'owner@example.com';
    process.env.SMTP_HOST = 'smtp.example.com';
    process.env.SMTP_PORT = '587';
    process.env.SMTP_USER = 'smtp-user';
    process.env.SMTP_PASSWORD = 'smtp-password';
    process.env.SMTP_FROM = 'owner@example.com';
    const unauthorizedResponse = await fetch(`${baseUrl}/api/admin/auth/send-invite`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'other@example.com' }),
    });
    assert.equal(unauthorizedResponse.status, 403);
  } finally {
    keys.forEach((key) => {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    });
  }
});

test('passwords are stored as salted hashes and verify only with the correct password', async () => {
  const firstHash = await hashPassword('correct horse battery');
  const secondHash = await hashPassword('correct horse battery');

  assert.notEqual(firstHash, 'correct horse battery');
  assert.notEqual(firstHash, secondHash);
  assert.equal(await verifyPassword('correct horse battery', firstHash), true);
  assert.equal(await verifyPassword('incorrect password', firstHash), false);
});

test('registration rejects invalid account details before accessing MongoDB', async () => {
  const response = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'A', email: 'not-an-email', password: 'short' }),
  });

  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: 'Name must be between 2 and 80 characters.' });
});
