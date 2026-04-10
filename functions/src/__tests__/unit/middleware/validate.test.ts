import type { NextFunction, Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { AppError } from '@src/api/errors.js';
import { validate } from '@src/api/middleware/validate.js';

function makeReq(partial: Partial<Request> = {}): Request {
  return {
    body: {},
    params: {},
    query: {},
    ...partial,
  } as Request;
}

function makeRes(): Response {
  return {} as Response;
}

function makeNext(): NextFunction {
  return vi.fn() as unknown as NextFunction;
}

function getNextError(next: NextFunction): AppError {
  const arg = vi.mocked(next).mock.calls[0]?.[0];
  expect(arg).toBeInstanceOf(AppError);
  return arg as unknown as AppError;
}

describe('validate', () => {
  it('sets req.body to parsed result and calls next when body is valid', () => {
    const schema = z.object({ name: z.string() });
    const req = makeReq({ body: { name: 'Ada' } });
    const next = makeNext();

    validate(schema)(req, makeRes(), next);

    expect(req.body).toEqual({ name: 'Ada' });
    expect(next).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledWith();
  });

  it('calls next with AppError (400) and Zod details when body is invalid', () => {
    const schema = z.object({ age: z.number() });
    const req = makeReq({ body: { age: 'not-a-number' } });
    const next = makeNext();

    validate(schema)(req, makeRes(), next);

    expect(next).toHaveBeenCalledTimes(1);
    const err = getNextError(next);
    expect(err.statusCode).toBe(400);
    expect(err.code).toBe('VALIDATION_ERROR');
    expect(err.message).toBe('Validation failed');
    expect(err.details).toBeInstanceOf(z.ZodError);
  });

  it('sets req.query to parsed result when target is query', () => {
    const schema = z.object({ page: z.string() });
    const req = makeReq({ query: { page: '2' } as Request['query'] });
    const next = makeNext();

    validate(schema, 'query')(req, makeRes(), next);

    expect(req.query).toEqual({ page: '2' });
    expect(next).toHaveBeenCalledWith();
  });

  it('sets req.params to parsed result when target is params', () => {
    const schema = z.object({ id: z.string().uuid() });
    const id = '123e4567-e89b-12d3-a456-426614174000';
    const req = makeReq({ params: { id } });
    const next = makeNext();

    validate(schema, 'params')(req, makeRes(), next);

    expect(req.params).toEqual({ id });
    expect(next).toHaveBeenCalledWith();
  });

  it('includes all validation issues in error details for multiple failures', () => {
    const schema = z.object({
      a: z.string().min(1),
      b: z.number(),
    });
    const req = makeReq({ body: { a: '', b: 'nan' } });
    const next = makeNext();

    validate(schema)(req, makeRes(), next);

    expect(next).toHaveBeenCalledTimes(1);
    const err = getNextError(next);
    expect(err.details).toBeInstanceOf(z.ZodError);
    const { issues } = err.details as z.ZodError;
    expect(issues.length).toBeGreaterThanOrEqual(2);
    const paths = issues.map((i) => i.path.join('.')).sort();
    expect(paths).toContain('a');
    expect(paths).toContain('b');
  });

  it('applies schema defaults to req.body', () => {
    const schema = z.object({
      label: z.string().default('untitled'),
    });
    const req = makeReq({ body: {} });
    const next = makeNext();

    validate(schema)(req, makeRes(), next);

    expect(req.body).toEqual({ label: 'untitled' });
    expect(next).toHaveBeenCalledWith();
  });

  it('coerces values in req.body when schema uses coercion', () => {
    const schema = z.object({
      limit: z.coerce.number(),
    });
    const req = makeReq({ body: { limit: '50' } });
    const next = makeNext();

    validate(schema)(req, makeRes(), next);

    expect(req.body).toEqual({ limit: 50 });
    expect(typeof (req.body as { limit: number }).limit).toBe('number');
    expect(next).toHaveBeenCalledWith();
  });
});
