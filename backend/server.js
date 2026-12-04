import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import mongoose from 'mongoose';
import api from './api.js';
import { getCatalog } from './data/products.js';
import Product from './models/Product.js';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const app = express();
const port = Number(process.env.API_PORT || 3001);

app.disable('x-powered-by');
app.use(express.json({ limit: '100kb' }));
app.use('/api', api);

if (process.env.NODE_ENV === 'production') {
  const distPath = path.join(projectRoot, 'dist');
  app.use(express.static(distPath));
  app.get(/.*/, (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    return res.sendFile(path.join(distPath, 'index.html'));
  });
}

app.use((error, req, res, next) => {
  console.error(error);
  if (res.headersSent) return next(error);
  return res.status(500).json({ error: 'The server could not complete the request.' });
});

export async function startServer() {
  const mongoUri = process.env.MONGODB_URI;
  if (!mongoUri) {
    throw new Error('Set MONGODB_URI to your MongoDB Atlas connection string in .env.');
  }

  await mongoose.connect(mongoUri);

  const products = getCatalog();
  await Product.bulkWrite(
    products.map((product) => ({
      updateOne: {
        filter: { id: product.id },
        update: { $setOnInsert: product },
        upsert: true,
      },
    })),
    { ordered: false },
  );

  return app.listen(port, '127.0.0.1', () => {
    console.log(`MongoDB API listening at http://127.0.0.1:${port}`);
    console.log(`Connected to MongoDB database "${mongoose.connection.name}".`);
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  startServer().catch((error) => {
    console.error('Could not start the API. Check that MongoDB is running and MONGODB_URI is correct.', error);
    process.exitCode = 1;
  });
}
