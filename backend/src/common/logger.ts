import { pino } from 'pino';

export const logger = pino({
  level: process.env.LOG_LEVEL ?? 'info',
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'res.headers["set-cookie"]',
      '*.code',
      '*.token',
    ],
    censor: '[hidden]',
  },
});
/** a***@example.com, so logs never hold a full address. */
export const maskEmail = (e: string): string => e.replace(/^(.).*(@.*)$/, '$1***$2');

/** Set by pino-http as a random id, so it is always text. */
export const requestId = (req: { id?: unknown }): string => (typeof req.id === 'string' ? req.id : '');
