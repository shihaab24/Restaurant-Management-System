import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import { env } from '../config/env.js';
import { logger } from '../common/logger.js';
import { authenticate } from '../modules/auth/auth.guard.js';
import { authService } from '../modules/auth/auth.service.js';
import { onDisconnect, onLive } from './bus.js';

/** Sockets only announce saved changes. The server picks the rooms, and ignores anything a client sends. */
export function attachSockets(http: HttpServer): Server {
  const io = new Server(http, {
    path: '/api/v1/live',
    cors: { origin: env().APP_ORIGIN },
    serveClient: false,
  });
  io.use((socket, next) => {
    void (async () => {
      const { token } = socket.handshake.auth as { token?: unknown };
      const user = await authenticate(typeof token === 'string' ? token : '');
      const { outlets } = await authService.me(user);
      await socket.join([
        `session:${user.sessionId}`,
        `user:${String(user.actor.id)}`,
        ...outlets.flatMap((o) => [`outlet:${o.id}`, `outlet:${o.id}:${o.role}`]),
      ]);
    })().then(
      () => next(),
      () => next(new Error('UNAUTHENTICATED')),
    );
  });
  onLive((e) => void io.to(`outlet:${e.outletId}`).emit('live', e));
  onDisconnect((d) => {
    io.in('sessionId' in d ? `session:${d.sessionId}` : `user:${d.userId}`).disconnectSockets(true);
    logger.debug('Live connections closed');
  });
  return io;
}
