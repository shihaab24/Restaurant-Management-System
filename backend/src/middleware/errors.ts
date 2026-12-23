import type {} from 'pino-http';
import type { ErrorRequestHandler, RequestHandler } from 'express';
import multer from 'multer';
import { AppError } from '../common/errors.js';
import { logger, requestId } from '../common/logger.js';

export const notFoundHandler: RequestHandler = () => {
  throw new AppError(404, 'NOT_FOUND', 'That address does not exist');
};

export const errorHandler: ErrorRequestHandler = (err: unknown, req, res, _next) => {
  let e: AppError;
  const type = (err as { type?: string } | null)?.type;
  if (err instanceof AppError) e = err;
  else if (err instanceof multer.MulterError)
    e =
      err.code === 'LIMIT_FILE_SIZE'
        ? new AppError(413, 'FILE_TOO_LARGE', 'Photos can be up to 5 MB')
        : new AppError(400, 'BAD_UPLOAD', 'Send one photo');
  else if (type === 'entity.parse.failed') e = new AppError(400, 'BAD_JSON', 'The request is not valid JSON');
  else if (type === 'entity.too.large') e = new AppError(413, 'TOO_LARGE', 'The request is too large');
  else {
    logger.error({ err, requestId: req.id }, 'Unexpected error');
    res.status(500).json({
      error: {
        code: 'INTERNAL',
        message: 'Something went wrong. Please try again.',
        requestId: requestId(req),
      },
    });
    return;
  }
  res.status(e.status).json({
    error: { code: e.code, message: e.message, details: e.details, requestId: requestId(req) },
  });
};
