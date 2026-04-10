import {
  Router,
  type NextFunction,
  type Request,
  type Response,
} from 'express';
import { z } from 'zod';

import { type AuthenticatedRequest } from '@src/api/middleware/auth.js';
import { validate } from '@src/api/middleware/validate.js';
import {
  bulkCategorizeRequest,
  bulkConfirmRequest,
  paginationParams,
  transactionFilters,
  transactionSummaryParams,
  updateTransactionRequest,
} from '@src/schemas/index.js';
import {
  bulkCategorize,
  bulkConfirm,
  getTransactionById,
  getTransactions,
  getTransactionSummary,
  updateTransaction,
} from '@src/services/transaction.service.js';

const listTransactionsQuerySchema = transactionFilters.merge(paginationParams);

const transactionIdParamsSchema = z.object({
  id: z.string(),
});

export const transactionsRouter = Router();

transactionsRouter.get(
  '/',
  validate(listTransactionsQuerySchema, 'query'),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { userId } = req as unknown as AuthenticatedRequest;
      const query = req.query as unknown as z.infer<typeof listTransactionsQuerySchema>;
      const { nextCursor, transactions } = await getTransactions({
        cursor: query.cursor,
        filters: {
          accountId: query.accountId,
          categoryId: query.categoryId,
          dateFrom: query.dateFrom,
          dateTo: query.dateTo,
          hasItems: query.hasItems,
          hasReceipt: query.hasReceipt,
          search: query.search,
          status: query.status,
          uncategorized: query.uncategorized,
        },
        limit: query.limit,
        userId,
      });

      res.json({
        data: transactions,
        meta: { pagination: { nextCursor } },
      });
    } catch (error) {
      next(error);
    }
  },
);

transactionsRouter.get(
  '/summary',
  validate(transactionSummaryParams, 'query'),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { userId } = req as unknown as AuthenticatedRequest;
      const params = req.query as unknown as z.infer<typeof transactionSummaryParams>;
      const summary = await getTransactionSummary({ params, userId });
      res.json({ data: summary });
    } catch (error) {
      next(error);
    }
  },
);

transactionsRouter.get(
  '/:id',
  validate(transactionIdParamsSchema, 'params'),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { userId } = req as unknown as AuthenticatedRequest;
      const { id } = req.params as unknown as z.infer<typeof transactionIdParamsSchema>;
      const transaction = await getTransactionById({ transactionId: id, userId });
      res.json({ data: transaction });
    } catch (error) {
      next(error);
    }
  },
);

transactionsRouter.patch(
  '/:id',
  validate(transactionIdParamsSchema, 'params'),
  validate(updateTransactionRequest),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { userId } = req as unknown as AuthenticatedRequest;
      const { id } = req.params as unknown as z.infer<typeof transactionIdParamsSchema>;
      const body = req.body as unknown as z.infer<typeof updateTransactionRequest>;
      const transaction = await updateTransaction({
        data: body,
        transactionId: id,
        userId,
      });
      res.json({ data: transaction });
    } catch (error) {
      next(error);
    }
  },
);

transactionsRouter.post(
  '/bulk-confirm',
  validate(bulkConfirmRequest),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { userId } = req as unknown as AuthenticatedRequest;
      const body = req.body as unknown as z.infer<typeof bulkConfirmRequest>;
      const result = await bulkConfirm({ transactionIds: body.transactionIds, userId });
      res.json({ data: result });
    } catch (error) {
      next(error);
    }
  },
);

transactionsRouter.post(
  '/bulk-categorize',
  validate(bulkCategorizeRequest),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { userId } = req as unknown as AuthenticatedRequest;
      const body = req.body as unknown as z.infer<typeof bulkCategorizeRequest>;
      const result = await bulkCategorize({
        categoryId: body.categoryId,
        transactionIds: body.transactionIds,
        userId,
      });
      res.json({ data: result });
    } catch (error) {
      next(error);
    }
  },
);
