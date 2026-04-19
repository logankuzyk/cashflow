import { type NextFunction, type Request, type Response } from 'express';
import { type ZodSchema, type z } from 'zod';

import { AppError } from '@src/api/errors.js';

type ValidationTarget = 'body' | 'params' | 'query';

export function validate<Schema extends ZodSchema>(
  schema: Schema,
  target: ValidationTarget = 'body',
) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req[target]);

    if (!result.success) {
      next(AppError.badRequest('Validation failed', result.error));
      return;
    }

    const parsed = result.data as z.infer<Schema>;
    if (target === 'body') {
      (req as Request & { body: z.infer<Schema> }).body = parsed;
    } else if (target === 'params') {
      (req as Request & { params: z.infer<Schema> }).params = parsed as Request['params'];
    } else {
      (req as Request & { query: z.infer<Schema> }).query = parsed as Request['query'];
    }
    next();
  };
}
