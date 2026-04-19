import { Router } from 'express';
import { type z } from 'zod';

import { type AuthenticatedRequest } from '@src/api/middleware/auth.js';
import { validate } from '@src/api/middleware/validate.js';
import {
  bulkCategorizeItemsRequest,
  createItemsRequest,
  itemFilters,
  paginationParams,
  updateItemRequest,
} from '@src/schemas/index.js';
import {
  bulkCategorizeItems,
  createItems,
  deleteItem,
  getItems,
  getItemsByTransaction,
  updateItem,
} from '@src/services/item.service.js';

const transactionItemsRouter = Router({ mergeParams: true });

transactionItemsRouter.get('/', async (req, res, next) => {
  try {
    const { userId } = req as unknown as AuthenticatedRequest;
    const { transactionId } = req.params as { transactionId: string };
    const items = await getItemsByTransaction({ transactionId, userId });
    res.json({ data: items });
  } catch (error) {
    next(error);
  }
});

transactionItemsRouter.post('/', validate(createItemsRequest), async (req, res, next) => {
  try {
    const { userId } = req as unknown as AuthenticatedRequest;
    const { transactionId } = req.params as { transactionId: string };
    const { items } = req.body as z.infer<typeof createItemsRequest>;
    const result = await createItems({ items, transactionId, userId });
    res.status(201).json({ data: result });
  } catch (error) {
    next(error);
  }
});

transactionItemsRouter.patch('/:itemId', validate(updateItemRequest), async (req, res, next) => {
  try {
    const { userId } = req as unknown as AuthenticatedRequest;
    const itemId = req.params.itemId as string;
    const item = await updateItem({
      data: req.body as z.infer<typeof updateItemRequest>,
      itemId,
      userId,
    });
    res.json({ data: item });
  } catch (error) {
    next(error);
  }
});

transactionItemsRouter.delete('/:itemId', async (req, res, next) => {
  try {
    const { userId } = req as unknown as AuthenticatedRequest;
    const {itemId} = req.params;
    const transaction = await deleteItem({ itemId, userId });
    res.json({ data: transaction });
  } catch (error) {
    next(error);
  }
});

transactionItemsRouter.post(
  '/bulk-categorize',
  validate(bulkCategorizeItemsRequest),
  async (req, res, next) => {
    try {
      const { userId } = req as unknown as AuthenticatedRequest;
      const { transactionId } = req.params as { transactionId: string };
      const { categoryId, itemIds } = req.body as z.infer<typeof bulkCategorizeItemsRequest>;
      const result = await bulkCategorizeItems({ categoryId, itemIds, transactionId, userId });
      res.json({ data: result });
    } catch (error) {
      next(error);
    }
  },
);

const itemsRouter = Router();

itemsRouter.get(
  '/',
  validate(paginationParams.merge(itemFilters), 'query'),
  async (req, res, next) => {
    try {
      const { userId } = req as AuthenticatedRequest;
      const { cursor, limit, ...filters } = req.query as Record<string, unknown>;
      const result = await getItems({
        cursor: cursor as string | undefined,
        filters: filters as Record<string, unknown>,
        limit: limit as number | undefined,
        userId,
      });
      res.json({
        data: result.items,
        meta: { pagination: { nextCursor: result.nextCursor } },
      });
    } catch (error) {
      next(error);
    }
  },
);

export { itemsRouter, transactionItemsRouter };
