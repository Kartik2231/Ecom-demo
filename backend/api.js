import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import nodemailer from 'nodemailer';
import { createSessionToken, hashPassword, hashSessionToken, verifyPassword } from './auth.js';
import AdminInvitation from './models/AdminInvitation.js';
import AdminSession from './models/AdminSession.js';
import AdminUser from './models/AdminUser.js';
import Cart from './models/Cart.js';
import Order from './models/Order.js';
import Product from './models/Product.js';
import User from './models/User.js';
import UserSession from './models/UserSession.js';

const router = Router();
const sessionPattern = /^[a-f\d-]{36}$/i;
const authCookieName = 'ecom_session';
const adminCookieName = 'ecom_admin_session';
const sessionLifetimeMs = 7 * 24 * 60 * 60 * 1000;
const cancellationReasons = ['defective', 'missing_item', 'not_as_described', 'wrong_item'];
const cancellationResolutions = ['replacement', 'refund', 'exchange'];
let lastAdminInviteSentAt = 0;
let adminInviteEmailInProgress = false;

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const asyncRoute = (handler) => (req, res, next) => {
  Promise.resolve(handler(req, res, next)).catch(next);
};

function validateSessionId(sessionId) {
  if (!sessionPattern.test(sessionId || '')) {
    throw new HttpError(400, 'A valid browser session ID is required.');
  }
}

function getSessionToken(req) {
  const cookie = (req.headers.cookie || '')
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${authCookieName}=`));
  return cookie ? cookie.slice(authCookieName.length + 1) : '';
}

function getAdminSessionToken(req) {
  const cookie = (req.headers.cookie || '')
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${adminCookieName}=`));
  return cookie ? cookie.slice(adminCookieName.length + 1) : '';
}

function setSessionCookie(res, token, maxAgeSeconds) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${authCookieName}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAgeSeconds}${secure}`,
  );
}

function setAdminSessionCookie(res, token, maxAgeSeconds) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${adminCookieName}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAgeSeconds}${secure}`,
  );
}

function clearSessionCookie(res) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${authCookieName}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure}`);
}

function clearAdminSessionCookie(res) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${adminCookieName}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure}`);
}

function publicUser(user) {
  return { id: String(user._id), name: user.name, email: user.email };
}

async function authenticatedUser(req, required = true) {
  const token = getSessionToken(req);
  if (!token) {
    if (required) throw new HttpError(401, 'Please log in.');
    return null;
  }

  const session = await UserSession.findOne({
    tokenHash: hashSessionToken(token),
    expiresAt: { $gt: new Date() },
  }).populate('userId', 'name email');
  if (session?.userId) return session.userId;
  if (required) throw new HttpError(401, 'Please log in.');
  return null;
}

async function authenticatedAdmin(req) {
  const token = getAdminSessionToken(req);
  if (!token) throw new HttpError(401, 'Admin login is required.');

  const session = await AdminSession.findOne({
    tokenHash: hashSessionToken(token),
    expiresAt: { $gt: new Date() },
  }).populate('adminId', 'name email');
  if (!session?.adminId) throw new HttpError(401, 'Admin login is required.');
  return session.adminId;
}

function ordersForUser(user) {
  const escapedEmail = user.email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return {
    $or: [
      { userId: user._id },
      { 'customer.email': { $regex: `^${escapedEmail}$`, $options: 'i' } },
    ],
  };
}

function orderDetails(order) {
  return {
    orderNumber: order.orderNumber,
    items: order.items,
    subtotal: order.subtotal,
    discount: order.discount,
    shipping: order.shipping,
    total: order.total,
    status: order.status,
    paymentStatus: order.paymentStatus,
    cancellationReason: order.cancellationReason || null,
    resolution: order.resolution || null,
    cancelledAt: order.cancelledAt || null,
    createdAt: order.createdAt,
  };
}

async function cancelOrder(orderQuery, orderNumber, reason, resolution) {
  const order = await Order.findOneAndUpdate(
    { ...orderQuery, orderNumber, status: 'placed' },
    {
      $set: {
        status: 'cancelled',
        cancellationReason: reason,
        resolution,
        cancelledAt: new Date(),
      },
    },
    { new: true, runValidators: true },
  ).lean();
  if (order) return orderDetails(order);

  const existing = await Order.findOne({ ...orderQuery, orderNumber }).select('status').lean();
  if (!existing) throw new HttpError(404, 'Order not found.');
  throw new HttpError(409, 'This order has already been cancelled or can no longer be cancelled.');
}

function validateCancellation(reason, resolution) {
  if (!cancellationReasons.includes(reason)) {
    throw new HttpError(400, 'Choose a valid reason for cancelling this order.');
  }
  if (!cancellationResolutions.includes(resolution)) {
    throw new HttpError(400, 'Choose replacement, refund, or exchange for this order.');
  }
}

function roundMoney(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

async function getCartItems(sessionId) {
  const cart = await Cart.findOne({ sessionId }).lean();
  if (!cart) return [];

  const ids = cart.items.map((item) => item.productId);
  const products = await Product.find({ id: { $in: ids } }).lean();
  const productsById = new Map(products.map((product) => [product.id, product]));

  return cart.items.map(({ productId, quantity }) => {
    const product = productsById.get(productId);
    if (!product) throw new HttpError(409, `Product ${productId} is no longer available.`);
    return {
      id: product.id,
      name: product.name,
      price: product.price,
      image: `/assets/${product.image}`,
      quantity,
    };
  });
}

router.get('/health', (req, res) => {
  res.json({ status: 'ok', database: 'connected' });
});

router.post(
  '/auth/register',
  asyncRoute(async (req, res) => {
    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (name.length < 2 || name.length > 80) {
      throw new HttpError(400, 'Name must be between 2 and 80 characters.');
    }
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new HttpError(400, 'Please enter a valid email address.');
    }
    if (password.length < 8 || password.length > 128) {
      throw new HttpError(400, 'Password must be between 8 and 128 characters.');
    }

    try {
      await User.create({ name, email, passwordHash: await hashPassword(password) });
    } catch (error) {
      if (error.code === 11000) {
        throw new HttpError(409, 'An account with this email already exists. Please log in.');
      }
      throw error;
    }

    res.status(201).json({ message: 'Account created. Please log in.' });
  }),
);

router.post(
  '/admin/auth/send-invite',
  asyncRoute(async (req, res) => {
    const adminEmail = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
    const smtpHost = String(process.env.SMTP_HOST || '').trim();
    const smtpPort = Number(process.env.SMTP_PORT || 587);
    const smtpUser = String(process.env.SMTP_USER || '').trim();
    const smtpPassword = String(process.env.SMTP_PASSWORD || '');
    const smtpFrom = String(process.env.SMTP_FROM || '').trim();
    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail)
      || !smtpHost
      || !Number.isInteger(smtpPort)
      || smtpPort < 1
      || smtpPort > 65535
      || !smtpUser
      || !smtpPassword
      || !smtpFrom
    ) {
      throw new HttpError(503, 'Admin email is not configured. Set ADMIN_EMAIL and SMTP settings in .env.');
    }

    const requestedEmail = String(req.body?.email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(requestedEmail)) {
      throw new HttpError(400, 'Enter a valid admin email address.');
    }
    if (requestedEmail !== adminEmail) {
      throw new HttpError(403, 'Invitation codes can only be sent to the configured admin email.');
    }
    if (await AdminUser.exists({ email: adminEmail })) {
      throw new HttpError(409, 'An admin account already exists for this email. Log in instead.');
    }
    if (adminInviteEmailInProgress || Date.now() - lastAdminInviteSentAt < 60_000) {
      throw new HttpError(429, 'Please wait one minute before requesting another invitation email.');
    }

    adminInviteEmailInProgress = true;
    let invitation;
    let transport;
    try {
      const code = createSessionToken();
      invitation = await AdminInvitation.create({
        email: adminEmail,
        codeHash: hashSessionToken(code),
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
      });
      transport = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: process.env.SMTP_SECURE === 'true' || smtpPort === 465,
        auth: { user: smtpUser, pass: smtpPassword },
      });
      await transport.sendMail({
        from: smtpFrom,
        to: adminEmail,
        subject: 'Your Ecom Demo admin invitation code',
        text: `Your Ecom Demo admin invitation code is:\n\n${code}\n\nIt expires in 15 minutes. Use it to register your admin account. If you did not request this email, ignore it.`,
      });
      lastAdminInviteSentAt = Date.now();
    } catch (error) {
      if (invitation) {
        await AdminInvitation.deleteOne({ _id: invitation._id });
      }
      console.error('Admin invitation could not be prepared or sent.', error.code || error.name || 'Email error');
      throw new HttpError(503, 'The invitation email could not be sent. Check MongoDB and SMTP settings in .env.');
    } finally {
      transport?.close();
      adminInviteEmailInProgress = false;
    }

    res.json({ message: `Invitation code sent to ${adminEmail}.` });
  }),
);

router.post(
  '/admin/auth/register',
  asyncRoute(async (req, res) => {
    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const adminEmail = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
    const inviteCode = String(req.body?.inviteCode || '');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail)) {
      throw new HttpError(503, 'Admin registration is not configured. Set ADMIN_EMAIL in .env.');
    }
    if (name.length < 2 || name.length > 80) {
      throw new HttpError(400, 'Name must be between 2 and 80 characters.');
    }
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new HttpError(400, 'Please enter a valid email address.');
    }
    if (!adminEmail || email !== adminEmail) {
      throw new HttpError(403, 'Admin accounts can only be registered with the configured admin email.');
    }
    if (inviteCode.length < 32) {
      throw new HttpError(403, 'Request an invitation code by email before registering.');
    }
    if (password.length < 8 || password.length > 128) {
      throw new HttpError(400, 'Password must be between 8 and 128 characters.');
    }

    const invitation = await AdminInvitation.findOne({
      email: adminEmail,
      codeHash: hashSessionToken(inviteCode),
      expiresAt: { $gt: new Date() },
    });
    if (!invitation) throw new HttpError(403, 'The invitation code is invalid or has expired. Request a new one.');

    let admin;
    try {
      admin = await AdminUser.create({ name, email, passwordHash: await hashPassword(password) });
    } catch (error) {
      if (error.code === 11000) throw new HttpError(409, 'An admin account with this email already exists. Log in instead.');
      throw error;
    }

    const token = createSessionToken();
    await AdminSession.create({
      tokenHash: hashSessionToken(token),
      adminId: admin._id,
      expiresAt: new Date(Date.now() + sessionLifetimeMs),
    });
    await AdminInvitation.deleteOne({ _id: invitation._id });
    setAdminSessionCookie(res, token, Math.floor(sessionLifetimeMs / 1000));
    res.status(201).json({ admin: publicUser(admin) });
  }),
);

router.post(
  '/admin/auth/login',
  asyncRoute(async (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !password) {
      throw new HttpError(400, 'Please enter a valid admin email and password.');
    }

    const admin = await AdminUser.findOne({ email }).select('+passwordHash');
    if (!admin || !(await verifyPassword(password, admin.passwordHash))) {
      throw new HttpError(401, 'Admin email or password is incorrect.');
    }

    const token = createSessionToken();
    await AdminSession.create({
      tokenHash: hashSessionToken(token),
      adminId: admin._id,
      expiresAt: new Date(Date.now() + sessionLifetimeMs),
    });
    setAdminSessionCookie(res, token, Math.floor(sessionLifetimeMs / 1000));
    res.json({ admin: publicUser(admin) });
  }),
);

router.get(
  '/admin/auth/me',
  asyncRoute(async (req, res) => {
    const admin = await authenticatedAdmin(req);
    res.json({ admin: publicUser(admin) });
  }),
);

router.post(
  '/admin/auth/logout',
  asyncRoute(async (req, res) => {
    const token = getAdminSessionToken(req);
    if (token) await AdminSession.deleteOne({ tokenHash: hashSessionToken(token) });
    clearAdminSessionCookie(res);
    res.json({ message: 'Admin logged out.' });
  }),
);

router.get(
  '/admin/orders',
  asyncRoute(async (req, res) => {
    await authenticatedAdmin(req);
    const orders = await Order.find().sort({ createdAt: -1 }).lean();
    res.json({
      orders: orders.map((order) => ({
        ...orderDetails(order),
        customer: order.customer,
      })),
    });
  }),
);

router.patch(
  '/admin/orders/:orderNumber/payment-status',
  asyncRoute(async (req, res) => {
    await authenticatedAdmin(req);
    const paymentStatus = String(req.body?.paymentStatus || '');
    if (!['pending', 'paid'].includes(paymentStatus)) {
      throw new HttpError(400, 'Payment status must be pending or paid.');
    }
    const order = await Order.findOneAndUpdate(
      { orderNumber: req.params.orderNumber },
      { $set: { paymentStatus } },
      { new: true, runValidators: true },
    ).lean();
    if (!order) throw new HttpError(404, 'Order not found.');
    res.json({ order: { ...orderDetails(order), customer: order.customer } });
  }),
);

router.patch(
  '/admin/orders/:orderNumber/cancel',
  asyncRoute(async (req, res) => {
    await authenticatedAdmin(req);
    const reason = String(req.body?.reason || '');
    const resolution = String(req.body?.resolution || '');
    validateCancellation(reason, resolution);
    const order = await cancelOrder({}, req.params.orderNumber, reason, resolution);
    res.json({ order });
  }),
);

router.post(
  '/auth/login',
  asyncRoute(async (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !password) {
      throw new HttpError(400, 'Please enter a valid email and password.');
    }

    const user = await User.findOne({ email }).select('+passwordHash');
    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      throw new HttpError(401, 'Email or password is incorrect. Register first if you do not have an account.');
    }

    const token = createSessionToken();
    const expiresAt = new Date(Date.now() + sessionLifetimeMs);
    await UserSession.create({
      tokenHash: hashSessionToken(token),
      userId: user._id,
      expiresAt,
    });
    setSessionCookie(res, token, Math.floor(sessionLifetimeMs / 1000));
    res.json({ user: publicUser(user) });
  }),
);

router.get(
  '/auth/me',
  asyncRoute(async (req, res) => {
    const user = await authenticatedUser(req);
    return res.json({ user: publicUser(user) });
  }),
);

router.patch(
  '/auth/account',
  asyncRoute(async (req, res) => {
    const user = await authenticatedUser(req);
    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (name.length < 2 || name.length > 80) {
      throw new HttpError(400, 'Name must be between 2 and 80 characters.');
    }
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new HttpError(400, 'Please enter a valid email address.');
    }

    const previousEmail = user.email;
    user.name = name;
    user.email = email;
    try {
      await user.save();
    } catch (error) {
      if (error.code === 11000) throw new HttpError(409, 'An account with this email already exists.');
      throw error;
    }
    if (previousEmail !== email) {
      const escapedEmail = previousEmail.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      await Order.updateMany(
        { userId: { $exists: false }, 'customer.email': { $regex: `^${escapedEmail}$`, $options: 'i' } },
        { $set: { userId: user._id } },
      );
    }
    res.json({ user: publicUser(user) });
  }),
);

router.patch(
  '/auth/password',
  asyncRoute(async (req, res) => {
    const user = await authenticatedUser(req);
    const currentPassword = String(req.body?.currentPassword || '');
    const newPassword = String(req.body?.newPassword || '');
    if (newPassword.length < 8 || newPassword.length > 128) {
      throw new HttpError(400, 'New password must be between 8 and 128 characters.');
    }

    const storedUser = await User.findById(user._id).select('+passwordHash');
    if (!storedUser || !(await verifyPassword(currentPassword, storedUser.passwordHash))) {
      throw new HttpError(400, 'Current password is incorrect.');
    }
    storedUser.passwordHash = await hashPassword(newPassword);
    await storedUser.save();
    res.json({ message: 'Password updated successfully.' });
  }),
);

router.post(
  '/auth/logout',
  asyncRoute(async (req, res) => {
    const token = getSessionToken(req);
    if (token) await UserSession.deleteOne({ tokenHash: hashSessionToken(token) });
    clearSessionCookie(res);
    res.json({ message: 'Logged out.' });
  }),
);

router.get(
  '/products',
  asyncRoute(async (req, res) => {
    const products = await Product.find().sort({ id: 1 }).lean();
    res.json(
      products.map((product) => ({
        ...product,
        image: product.image,
        price: `$${product.price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        oldPrice: `$${product.oldPrice.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      })),
    );
  }),
);

router.get(
  '/cart/:sessionId',
  asyncRoute(async (req, res) => {
    validateSessionId(req.params.sessionId);
    const items = await getCartItems(req.params.sessionId);
    res.json({ items });
  }),
);

router.put(
  '/cart/:sessionId',
  asyncRoute(async (req, res) => {
    const { sessionId } = req.params;
    validateSessionId(sessionId);
    if (!Array.isArray(req.body.items) || req.body.items.length > 100) {
      throw new HttpError(400, 'Cart items must be an array with at most 100 entries.');
    }

    const quantities = new Map();
    for (const item of req.body.items) {
      const productId = String(item?.id || '');
      const quantity = Number(item?.quantity);
      if (!productId || !Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
        throw new HttpError(400, 'Each cart item needs a product ID and quantity from 1 to 99.');
      }
      quantities.set(productId, Math.min(99, (quantities.get(productId) || 0) + quantity));
    }

    const productIds = [...quantities.keys()];
    const products = await Product.find({ id: { $in: productIds } }).select('id').lean();
    if (products.length !== productIds.length) {
      throw new HttpError(400, 'The cart contains an unknown product.');
    }

    const items = [...quantities].map(([productId, quantity]) => ({ productId, quantity }));
    await Cart.findOneAndUpdate(
      { sessionId },
      { $set: { items } },
      { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true },
    );
    res.json({ items: await getCartItems(sessionId) });
  }),
);

router.get(
  '/orders',
  asyncRoute(async (req, res) => {
    const user = await authenticatedUser(req);
    const orders = await Order.find(ordersForUser(user)).sort({ createdAt: -1 }).lean();
    res.json({ orders: orders.map(orderDetails) });
  }),
);

router.patch(
  '/orders/:orderNumber/cancel',
  asyncRoute(async (req, res) => {
    const user = await authenticatedUser(req);
    const reason = String(req.body?.reason || '');
    const resolution = String(req.body?.resolution || '');
    validateCancellation(reason, resolution);
    const order = await cancelOrder(ordersForUser(user), req.params.orderNumber, reason, resolution);
    return res.json({ order });
  }),
);

router.post(
  '/orders',
  asyncRoute(async (req, res) => {
    const { sessionId, customer, couponCode = '' } = req.body;
    validateSessionId(sessionId);

    const requiredFields = [
      'email',
      'firstName',
      'lastName',
      'address1',
      'address2',
      'country',
      'region',
      'postalCode',
      'phone',
    ];
    if (!customer || typeof customer !== 'object') {
      throw new HttpError(400, 'Checkout details are required.');
    }

    const details = Object.fromEntries(
      requiredFields.map((field) => [field, String(customer[field] || '').trim()]),
    );
    details.email = details.email.toLowerCase();
    if (requiredFields.some((field) => !details[field])) {
      throw new HttpError(400, 'Please complete all required checkout fields.');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(details.email)) {
      throw new HttpError(400, 'Please enter a valid email address.');
    }
    if (details.phone.length < 5 || details.phone.length > 32) {
      throw new HttpError(400, 'Please enter a valid phone number.');
    }
    if (couponCode && couponCode !== 'SAVE10') {
      throw new HttpError(400, 'The coupon code is not valid.');
    }

    const cartItems = await getCartItems(sessionId);
    if (!cartItems.length) throw new HttpError(400, 'Your cart is empty.');
    const user = await authenticatedUser(req, false);

    const items = cartItems.map((item) => ({
      productId: item.id,
      name: item.name,
      image: item.image,
      price: item.price,
      quantity: item.quantity,
    }));
    const subtotal = roundMoney(
      items.reduce((sum, item) => sum + item.price * item.quantity, 0),
    );
    const discount = couponCode === 'SAVE10' ? roundMoney(subtotal * 0.1) : 0;
    const shipping = subtotal === 0 || subtotal >= 75 ? 0 : 5.99;
    const order = await Order.create({
      orderNumber: `EC-${randomUUID().slice(0, 8).toUpperCase()}`,
      sessionId,
      userId: user?._id,
      customer: {
        ...details,
        company: String(customer.company || '').trim(),
        additionalInfo: String(customer.additionalInfo || '').trim(),
      },
      items,
      couponCode,
      subtotal,
      discount,
      shipping,
      total: roundMoney(subtotal - discount + shipping),
    });

    await Cart.findOneAndUpdate(
      { sessionId },
      { $set: { items: [] } },
      { upsert: true, runValidators: true },
    );

    res.status(201).json({
      orderNumber: order.orderNumber,
      total: order.total,
      status: order.status,
      paymentStatus: order.paymentStatus,
    });
  }),
);

router.use((error, req, res, next) => {
  if (error instanceof HttpError) {
    return res.status(error.status).json({ error: error.message });
  }
  return next(error);
});

export default router;
