import { type NextFunction, type Request, type Response } from 'express';
import * as logger from 'firebase-functions/logger';

import { AppError } from '@src/api/errors.js';
import { auth } from '@src/config/firebase.js';

export type AuthenticatedRequest = Request & {
  userId: string;
};

export async function authMiddleware(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    // The Functions emulator re-injects this per-request, so we must delete it
    // dynamically here to ensure Production Auth tokens verify properly instead 
    // of receiving "invalid signature".
    delete process.env.FIREBASE_AUTH_EMULATOR_HOST;

    const authHeader = req.headers.authorization;

    if (!authHeader?.startsWith('Bearer ')) {
      throw AppError.unauthorized('Missing or invalid authorization header');
    }

    const token = authHeader.split('Bearer ')[1];

    if (!token) {
      throw AppError.unauthorized('Missing token');
    }

    const decodedToken = await auth.verifyIdToken(token);
    (req as AuthenticatedRequest).userId = decodedToken.uid;
    next();
  } catch (error) {
    if (error instanceof AppError) {
      next(error);
      return;
    }

    logger.error('Auth verification failed', { error });
    next(AppError.unauthorized('Invalid or expired token'));
  }
}
