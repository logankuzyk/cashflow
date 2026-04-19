import { extname } from 'node:path';

import {
  Router,
  type NextFunction,
  type Request,
  type Response,
} from 'express';
import * as logger from 'firebase-functions/logger';
import { z } from 'zod';

import { AppError } from '@src/api/errors.js';
import { type AuthenticatedRequest } from '@src/api/middleware/auth.js';
import { validate } from '@src/api/middleware/validate.js';
import { db } from '@src/config/firebase.js';
import { createConverter } from '@src/converters/index.js';
import {
  accountDoc,
  dateRangeParams,
  paginationParams,
  statementStatus,
} from '@src/schemas/index.js';
import { uploadFile } from '@src/services/drive.service.js';
import { getOAuth2Client } from '@src/services/oauth.service.js';
import {
  createStatementFromUpload,
  deleteStatement,
  getStatementById,
  getStatements,
  processStatement,
  reprocessStatement,
  requestCancelStatementProcessing,
} from '@src/services/statement.service.js';

const accountConverter = createConverter(accountDoc);

const listStatementsQuerySchema = paginationParams.merge(dateRangeParams).extend({
  accountId: z.string().optional(),
  status: statementStatus.optional(),
});

const statementIdParamsSchema = z.object({
  id: z.string(),
});

const deleteStatementQuerySchema = z.object({
  deleteTransactions: z
    .enum(['false', 'true'])
    .optional()
    .default('false')
    .transform((value) => value === 'true'),
});

const statementUploadBodySchema = z.object({
  accountId: z.string(),
  fileContent: z.string().min(1),
  fileName: z.string().min(1),
});

function guessMimeTypeFromFileName(fileName: string): string {
  const extension = extname(fileName).toLowerCase();
  const mimeTypes: Record<string, string> = {
    '.csv': 'text/csv',
    '.jpeg': 'image/jpeg',
    '.jpg': 'image/jpeg',
    '.pdf': 'application/pdf',
    '.png': 'image/png',
  };
  return mimeTypes[extension] ?? 'application/octet-stream';
}

export const statementsRouter = Router();

statementsRouter.post(
  '/upload',
  validate(statementUploadBodySchema),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { userId } = req as unknown as AuthenticatedRequest;
      const body = req.body as unknown as z.infer<typeof statementUploadBodySchema>;
      const accountSnap = await db
        .collection(`users/${userId}/accounts`)
        .doc(body.accountId)
        .withConverter(accountConverter)
        .get();

      if (!accountSnap.exists) {
        throw AppError.notFound(`Account ${body.accountId} not found`);
      }

      const folderId = accountSnap.data()!.driveFolderId;
      const oauth2Client = await getOAuth2Client({ userId });
      const content = Buffer.from(body.fileContent, 'base64');

      if (content.length === 0) {
        throw AppError.badRequest('Decoded file content is empty');
      }

      const mimeType = guessMimeTypeFromFileName(body.fileName);
      const { fileId } = await uploadFile({
        content,
        folderId,
        mimeType,
        name: body.fileName,
        oauth2Client,
      });

      const statement = await createStatementFromUpload({
        accountId: body.accountId,
        driveFileId: fileId,
        fileName: body.fileName,
        userId,
      });

      void processStatement({ statementId: statement.id, userId }).catch(logger.error);

      res.status(201).json({ data: statement });
    } catch (error) {
      next(error);
    }
  },
);

statementsRouter.get(
  '/',
  validate(listStatementsQuerySchema, 'query'),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { userId } = req as unknown as AuthenticatedRequest;
      const query = req.query as unknown as z.infer<typeof listStatementsQuerySchema>;
      const { data, nextCursor } = await getStatements({
        cursor: query.cursor,
        filters: {
          accountId: query.accountId,
          dateFrom: query.dateFrom,
          dateTo: query.dateTo,
          status: query.status,
        },
        limit: query.limit,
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

statementsRouter.post(
  '/:id/cancel-processing',
  validate(statementIdParamsSchema, 'params'),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { userId } = req as unknown as AuthenticatedRequest;
      const { id } = req.params as unknown as z.infer<typeof statementIdParamsSchema>;
      await requestCancelStatementProcessing({ statementId: id, userId });
      res.json({ data: { cancelled: true } });
    } catch (error) {
      next(error);
    }
  },
);

statementsRouter.delete(
  '/:id',
  validate(statementIdParamsSchema, 'params'),
  validate(deleteStatementQuerySchema, 'query'),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { userId } = req as unknown as AuthenticatedRequest;
      const { id } = req.params as unknown as z.infer<typeof statementIdParamsSchema>;
      const { deleteTransactions } = req.query as unknown as z.infer<
        typeof deleteStatementQuerySchema
      >;
      await deleteStatement({ deleteTransactions, statementId: id, userId });
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  },
);

statementsRouter.get(
  '/:id',
  validate(statementIdParamsSchema, 'params'),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { userId } = req as unknown as AuthenticatedRequest;
      const { id } = req.params as unknown as z.infer<typeof statementIdParamsSchema>;
      const statement = await getStatementById({ statementId: id, userId });
      res.json({ data: statement });
    } catch (error) {
      next(error);
    }
  },
);

statementsRouter.post(
  '/:id/reprocess',
  validate(statementIdParamsSchema, 'params'),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { userId } = req as unknown as AuthenticatedRequest;
      const { id } = req.params as unknown as z.infer<typeof statementIdParamsSchema>;
      const statement = await reprocessStatement({ statementId: id, userId });
      res.json({ data: statement });
    } catch (error) {
      next(error);
    }
  },
);
