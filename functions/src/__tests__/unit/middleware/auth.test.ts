import type { NextFunction, Request, Response } from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { verifyIdTokenMock } = vi.hoisted(() => ({
  verifyIdTokenMock: vi.fn(),
}));

vi.mock('@src/config/firebase.js', () => ({
  auth: {
    verifyIdToken: verifyIdTokenMock,
  },
}));

vi.mock('firebase-functions/logger', () => ({
  error: vi.fn(),
}));

import { AppError } from '@src/api/errors.js';
import { authMiddleware, type AuthenticatedRequest } from '@src/api/middleware/auth.js';

function makeReq(partial: Partial<Request> = {}): Request {
  return {
    headers: {},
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

describe('authMiddleware', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('calls next with AppError (401) when Authorization header is missing', async () => {
    const req = makeReq();
    const next = makeNext();

    await authMiddleware(req, makeRes(), next);

    expect(next).toHaveBeenCalledTimes(1);
    const err = getNextError(next);
    expect(err.statusCode).toBe(401);
    expect(err.code).toBe('UNAUTHORIZED');
    expect(err.message).toBe('Missing or invalid authorization header');
  });

  it('calls next with AppError (401) when header does not use Bearer scheme', async () => {
    const req = makeReq({ headers: { authorization: 'Basic abc' } } as Partial<Request>);
    const next = makeNext();

    await authMiddleware(req, makeRes(), next);

    expect(next).toHaveBeenCalledTimes(1);
    const err = getNextError(next);
    expect(err.statusCode).toBe(401);
  });

  it('calls next with AppError (401) when token is empty after Bearer ', async () => {
    const req = makeReq({ headers: { authorization: 'Bearer ' } } as Partial<Request>);
    const next = makeNext();

    await authMiddleware(req, makeRes(), next);

    expect(next).toHaveBeenCalledTimes(1);
    const err = getNextError(next);
    expect(err.statusCode).toBe(401);
    expect(err.message).toBe('Missing token');
  });

  it('calls verifyIdToken, sets req.userId, and calls next when token is valid', async () => {
    verifyIdTokenMock.mockResolvedValue({ uid: 'user-123' } as never);

    const req = makeReq({ headers: { authorization: 'Bearer good-token' } } as Partial<Request>);
    const next = makeNext();

    await authMiddleware(req, makeRes(), next);

    expect(verifyIdTokenMock).toHaveBeenCalledWith('good-token');
    expect((req as AuthenticatedRequest).userId).toBe('user-123');
    expect(next).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledWith();
  });

  it('calls next with unauthorized AppError when verifyIdToken throws', async () => {
    verifyIdTokenMock.mockRejectedValue(new Error('network failure'));

    const req = makeReq({ headers: { authorization: 'Bearer any' } } as Partial<Request>);
    const next = makeNext();

    await authMiddleware(req, makeRes(), next);

    expect(next).toHaveBeenCalledTimes(1);
    const err = getNextError(next);
    expect(err.statusCode).toBe(401);
    expect(err.code).toBe('UNAUTHORIZED');
    expect(err.message).toBe('Invalid or expired token');
  });

  it('calls next with unauthorized AppError when verifyIdToken rejects (expired)', async () => {
    verifyIdTokenMock.mockRejectedValue(new Error('The Firebase ID token has expired.'));

    const req = makeReq({ headers: { authorization: 'Bearer expired' } } as Partial<Request>);
    const next = makeNext();

    await authMiddleware(req, makeRes(), next);

    expect(next).toHaveBeenCalledTimes(1);
    const err = getNextError(next);
    expect(err.statusCode).toBe(401);
    expect(err.message).toBe('Invalid or expired token');
  });
});
