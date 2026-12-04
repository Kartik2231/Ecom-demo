import mongoose from 'mongoose';
import { getCatalog } from './data/products.js';
import Product from './models/Product.js';

let connectionPromise;
let catalogSeeded = false;

export function connectDatabase() {
  if (catalogSeeded && mongoose.connection.readyState === 1) return Promise.resolve();
  if (connectionPromise && [1, 2].includes(mongoose.connection.readyState)) return connectionPromise;

  let connection;
  if (mongoose.connection.readyState === 1) {
    connection = Promise.resolve();
  } else {
    const mongoUri = process.env.MONGODB_URI;
    if (!mongoUri) {
      throw new Error('Set MONGODB_URI to your MongoDB Atlas connection string.');
    }
    connection = mongoose.connect(mongoUri);
  }

  connectionPromise = connection
    .then(async () => {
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
      catalogSeeded = true;
    })
    .catch((error) => {
      connectionPromise = undefined;
      throw error;
    });

  return connectionPromise;
}
