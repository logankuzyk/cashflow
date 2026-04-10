import type { NextFunction, Request, Response } from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { AppError } from '@src/api/errors.js';
import { errorHandler } from '@src/api/middleware/errorHandler.js';

vi.mock('firebase-functions/logger', () => ({
  error: vi.fn(),
}));

type MockResponse = {
  json: ReturnType<typeof vi.fn>;
  status: ReturnType<typeof vi.fn>;
};

function makeRes(): MockResponse & Response {
  const json = vi.fn();
  const status = vi.fn().mockReturnValue({ json });
  return { json, status } as MockResponse & Response;
}

function makeReq(): Request {
  return {} as Request;
}

function makeNext(): NextFunction {
  return vi.fn() as unknown as NextFunction;
}

describe('errorHandler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('responds with statusCode, code, and message for AppError', () => {
    const res = makeRes();
    const err = AppError.notFound('Missing resource');

    errorHandler(err, makeReq(), res, makeNext());

    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith({
      error: {
        code: 'NOT_FOUND',
        message: 'Missing resource',
      },
    });
  });

  it('flattens Zod details on AppError', () => {
    const schema = z.object({ id: z.string().uuid() });
    const parseResult = schema.safeParse({ id: 'bad' });
    expect(parseResult.success).toBe(false);
    if (parseResult.success) {
      throw new Error('expected parse failure');
    }

    const res = makeRes();
    const err = AppError.badRequest('Invalid input', parseResult.error);

    errorHandler(err, makeReq(), res, makeNext());

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      error: {
        code: 'VALIDATION_ERROR',
        details: parseResult.error.flatten(),
        message: 'Invalid input',
      },
    });
  });

  it('passes through plain object details on AppError', () => {
    const res = makeRes();
    const details = { field: 'email', reason: 'duplicate' };
    const err = AppError.conflict('Already exists', details);

    errorHandler(err, makeReq(), res, makeNext());

    expect(res.status).toHaveBeenCalledWith(409);
    expect(res.json).toHaveBeenCalledWith({
      error: {
        code: 'CONFLICT',
        details,
        message: 'Already exists',
      },
    });
  });

  it('responds with 500 and generic message for raw Error', () => {
    const res = makeRes();
    const err = new Error('Do not leak internals');

    errorHandler(err, makeReq(), res, makeNext());

    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({
      error: {
        code: 'INTERNAL',
        message: 'An unexpected error occurred',
      },
    });
  });

  it('responds with 500 when a string is thrown (non-AppError)', () => {
    const res = makeRes();

    errorHandler('boom' as unknown as Error, makeReq(), res, makeNext());

    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({
      error: {
        code: 'INTERNAL',
        message: 'An unexpected error occurred',
      },
    });
  });
});
