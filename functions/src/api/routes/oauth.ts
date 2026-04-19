import { Router } from 'express';
import { z } from 'zod';

import { type AuthenticatedRequest } from '@src/api/middleware/auth.js';
import { validate } from '@src/api/middleware/validate.js';
import { getOAuthStatus, storeRefreshToken } from '@src/services/oauth.service.js';

const router = Router();

const storeTokenBody = z.object({
  authorizationCode: z.string().min(1),
});

router.post('/store-token', validate(storeTokenBody), async (req, res, next) => {
  try {
    const { userId } = req as AuthenticatedRequest;
    const { authorizationCode } = req.body as z.infer<typeof storeTokenBody>;
    const result = await storeRefreshToken({ authorizationCode, userId });
    res.json({ data: result });
  } catch (error) {
    next(error);
  }
});

router.get('/status', async (req, res, next) => {
  try {
    const { userId } = req as AuthenticatedRequest;
    const result = await getOAuthStatus({ userId });
    res.json({ data: result });
  } catch (error) {
    next(error);
  }
});

export { router as oauthRouter };
