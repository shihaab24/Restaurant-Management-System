import mongoose from 'mongoose';
import { logger } from './common/logger.js';

/** Connects, checks for the replica set that transactions need, and builds every index before serving. */
export async function connectDatabase(uri: string): Promise<void> {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000, autoIndex: false });
  const hello = await mongoose.connection.db!.admin().command({ hello: 1 });
  if (!hello.setName)
    throw new Error(
      'MongoDB must run as a replica set, because orders and bills use transactions. See README.md.',
    );
  await Promise.all(
    Object.values(mongoose.models).map(async (m) => {
      await m.createCollection();
      await m.createIndexes();
    }),
  );
  logger.info('Database ready');
}
