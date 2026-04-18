import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';

import { type AuthenticatedRequest } from '@src/api/middleware/auth.js';
import { validate } from '@src/api/middleware/validate.js';
import { paginationParams } from '@src/schemas/index.js';
import {
  createPayStatementFromUpload,
  getPayStatementById,
  getPayStatements,
  processPayStatement,
  requestCancelPayStatementProcessing,
  resetPayStatementForReprocess,
} from '@src/services/payStatement.service.js';

const uploadBodySchema = z.object({
  fileContent: z.string().min(1),
  fileName: z.string().min(1),
  mimeType: z.string().min(1),
});

const idParamsSchema = z.object({
  id: z.string(),
});

const listQuerySchema = paginationParams;

export const payStatementsRouter = Router();

payStatementsRouter.post(
  '/upload',
  validate(uploadBodySchema, 'body'),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { userId } = req as AuthenticatedRequest;
      const body = req.body as z.infer<typeof uploadBodySchema>;
      const created = await createPayStatementFromUpload({
        fileContent: body.fileContent,
        fileName: body.fileName,
        mimeType: body.mimeType,
        userId,
      });
      void processPayStatement({ payStatementId: created.id, userId }).catch(() => undefined);
      res.status(201).json({ data: created });
    } catch (error) {
      next(error);
    }
  },
);

payStatementsRouter.get(
  '/',
  validate(listQuerySchema, 'query'),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { userId } = req as AuthenticatedRequest;
      const listQuery = req.query as unknown as z.infer<typeof listQuerySchema>;
      const { data, nextCursor } = await getPayStatements({
        cursor: listQuery.cursor,
        limit: listQuery.limit,
        userId,
      });
      res.json({
        data,
        meta: { pagination: { nextCursor } },
      });
    } catch (error) {
      next(error);
    }
  },
);

payStatementsRouter.get(
  '/:id',
  validate(idParamsSchema, 'params'),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { userId } = req as AuthenticatedRequest;
      const { id } = req.params as unknown as z.infer<typeof idParamsSchema>;
      const row = await getPayStatementById({ payStatementId: id, userId });
      res.json({ data: row });
    } catch (error) {
      next(error);
    }
  },
);

payStatementsRouter.post(
  '/:id/reprocess',
  validate(idParamsSchema, 'params'),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { userId } = req as AuthenticatedRequest;
      const { id } = req.params as unknown as z.infer<typeof idParamsSchema>;
      const row = await resetPayStatementForReprocess({ payStatementId: id, userId });
      void processPayStatement({ payStatementId: id, userId }).catch(() => undefined);
      res.json({ data: row });
    } catch (error) {
      next(error);
    }
  },
);

payStatementsRouter.post(
  '/:id/cancel-processing',
  validate(idParamsSchema, 'params'),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { userId } = req as AuthenticatedRequest;
      const { id } = req.params as unknown as z.infer<typeof idParamsSchema>;
      await requestCancelPayStatementProcessing({ payStatementId: id, userId });
      res.json({ data: { cancelled: true } });
    } catch (error) {
      next(error);
    }
  },
);
