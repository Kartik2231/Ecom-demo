import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import app from './app.js';
import { connectDatabase } from './database.js';
const port = Number(process.env.API_PORT || 3001);

export async function startServer() {
  await connectDatabase();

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
 