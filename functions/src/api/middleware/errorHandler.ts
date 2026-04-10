import { type NextFunction, type Request, type Response } from 'express';
import * as logger from 'firebase-functions/logger';
import { ZodError } from 'zod';

import { AppError } from '@src/api/errors.js';

export function errorHandler(
  err: Error,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
    const details = err.details instanceof ZodError
      ? err.details.flatten()
      : err.details;

    res.status(err.statusCode).json({
      error: {
        code: err.code,
        details,
        message: err.message,
      },
    });
    return;
  }

  logger.error('Unhandled error', { error: err.message, stack: err.stack });

  res.status(500).json({
    error: {
      code: 'INTERNAL',
      message: 'An unexpected error occurred',
    },
  });
}
