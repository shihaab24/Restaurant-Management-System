import { createHash } from 'node:crypto';
import type { Request } from 'express';
import { AppError, rule } from './errors.js';

export interface Idempotency {
  key: string;
  hash: string;
}
/** A retried request sends the same key, and gets the first result back instead of a second record. */
export function idempotency(req: Request, content: unknown): Idempotency {
  const key = req.headers['idempotency-key'];
  if (typeof key !== 'string' || !/^[\w-]{8,80}$/.test(key))
    throw new AppError(400, 'IDEMPOTENCY_KEY_REQUIRED', 'Send an Idempotency-Key header');
  return { key, hash: createHash('sha256').update(JSON.stringify(content)).digest('hex') };
}
export function checkSameRequest(saved: { requestHash: string }, i: Idempotency): void {
  if (saved.requestHash !== i.hash)
    throw rule('IDEMPOTENCY_KEY_REUSED', 'This request key was already used for something else');
}
