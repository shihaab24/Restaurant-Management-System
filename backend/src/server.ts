import { createServer } from 'node:http';
import mongoose from 'mongoose';
import { createApp } from './app.js';
import { logger } from './common/logger.js';
import { env } from './config/env.js';
import { connectDatabase } from './database.js';
import { startHousekeeping } from './housekeeping.js';
import { startDayReminder } from './modules/days/day.service.js';
import { startNotificationWorker } from './modules/notifications/notifications.js';
import { attachSockets } from './realtime/socket.js';

async function main() {
  const { MONGODB_URI, PORT } = env();
  const http = createServer(createApp());
  await connectDatabase(MONGODB_URI);
  const io = attachSockets(http);
  const stopWorker = startNotificationWorker();
  const stopReminder = startDayReminder();
  const stopHousekeeping = startHousekeeping();
  http.listen(PORT, () => logger.info(`API listening on port ${PORT}`));
  const stop = () => {
    stopWorker();
    stopReminder();
    stopHousekeeping();
    void io
      .close()
      .then(() => mongoose.disconnect())
      .then(() => process.exit(0));
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}
main().catch((e: unknown) => {
  // Printed plainly, so a missing setting is easy to read.
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
