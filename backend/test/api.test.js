import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import express from 'express';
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

test('catalog contains all existing products and their offer variants', () => {
  const products = getCatalog();
  assert.equal(products.length, 125);
  assert.equal(new Set(products.map((product) => product.id)).size, products.length);
  assert.equal(products.find((product) => product.id === 'apple-imac').price, 2856.3);
  assert.equal(products.find((product) => product.id === 'apple-imac-offer-02').price, 2056.54);
});

test('cart API rejects invalid session IDs without querying MongoDB', async () => {
  const response = await fetch(`${baseUrl}/api/cart/not-a-session`);
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: 'A valid browser session ID is required.' });
});
