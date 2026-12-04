import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import Cart from './models/Cart.js';
import Order from './models/Order.js';
import Product from './models/Product.js';

const router = Router();
const sessionPattern = /^[a-f\d-]{36}$/i;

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
