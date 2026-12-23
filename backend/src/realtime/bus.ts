import { EventEmitter } from 'node:events';
import type { LiveEvent } from '@ahvanam/shared';

/** Services announce here; the socket server listens. Neither knows about the other. */
const bus = new EventEmitter();
export const publish = (e: LiveEvent): void => void bus.emit('live', e);
export const onLive = (fn: (e: LiveEvent) => void): void => void bus.on('live', fn);

export type Disconnect = { sessionId: string } | { userId: string };
export const disconnectSockets = (d: Disconnect): void => void bus.emit('disconnect', d);
export const onDisconnect = (fn: (d: Disconnect) => void): void => void bus.on('disconnect', fn);
export const resetBus = (): void => void bus.removeAllListeners();
