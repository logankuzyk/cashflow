import { type NextFunction, type Request, type Response } from 'express';
import { type ZodSchema } from 'zod';

import { AppError } from '@src/api/errors.js';

type ValidationTarget = 'body' | 'params' | 'query';

export function validate(schema: ZodSchema, target: ValidationTarget = 'body') {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req[target]);

    if (!result.success) {
      next(AppError.badRequest('Validation failed', result.error));
      return;
    }

    req[target] = result.data;
    next();
  };
}
