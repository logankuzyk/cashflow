import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';

import { type AuthenticatedRequest } from '@src/api/middleware/auth.js';
import { validate } from '@src/api/middleware/validate.js';
import {
  createBudgetPlannedItemRequest,
  createBudgetRequest,
  updateBudgetPlannedItemRequest,
  updateBudgetRequest,
} from '@src/schemas/index.js';
import {
  createBudget,
  createBudgetPlannedItem,
  deleteBudget,
  deleteBudgetPlannedItem,
  getBudgetById,
  getBudgetReport,
  getBudgets,
  listBudgetPlannedItemsWithActuals,
  updateBudget,
  updateBudgetPlannedItem,
} from '@src/services/budget.service.js';

const budgetIdParams = z.object({
  id: z.string().uuid(),
});

const budgetPlannedItemParams = z.object({
  id: z.string().uuid(),
  itemId: z.string().uuid(),
});

const emptyQuery = z.object({});

const budgetsRouter = Router();

budgetsRouter.post(
  '/',
  validate(createBudgetRequest, 'body'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { userId } = req as AuthenticatedRequest;
      const budget = await createBudget({
        data: createBudgetRequest.parse(req.body),
        userId,
      });
      res.json({ data: budget });
    } catch (error) {
      next(error);
    }
  },
);

budgetsRouter.get('/', validate(emptyQuery, 'query'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { userId } = req as AuthenticatedRequest;
    const budgets = await getBudgets({ userId });
    res.json({ data: budgets });
  } catch (error) {
    next(error);
  }
});

budgetsRouter.get('/report', validate(emptyQuery, 'query'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { userId } = req as AuthenticatedRequest;
    const report = await getBudgetReport({ userId });
    res.json({ data: report });
  } catch (error) {
    next(error);
  }
});

budgetsRouter.get(
  '/:id/planned-items',
  validate(budgetIdParams, 'params'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { userId } = req as AuthenticatedRequest;
      const { id } = budgetIdParams.parse(req.params);
      const items = await listBudgetPlannedItemsWithActuals({ budgetId: id, userId });
      res.json({ data: items });
    } catch (error) {
      next(error);
    }
  },
);

budgetsRouter.post(
  '/:id/planned-items',
  validate(budgetIdParams, 'params'),
  validate(createBudgetPlannedItemRequest, 'body'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { userId } = req as AuthenticatedRequest;
      const { id } = budgetIdParams.parse(req.params);
      const item = await createBudgetPlannedItem({
        budgetId: id,
        data: createBudgetPlannedItemRequest.parse(req.body),
        userId,
      });
      res.status(201).json({ data: item });
    } catch (error) {
      next(error);
    }
  },
);

budgetsRouter.patch(
  '/:id/planned-items/:itemId',
  validate(budgetPlannedItemParams, 'params'),
  validate(updateBudgetPlannedItemRequest, 'body'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { userId } = req as AuthenticatedRequest;
      const { id, itemId } = budgetPlannedItemParams.parse(req.params);
      const item = await updateBudgetPlannedItem({
        budgetId: id,
        data: updateBudgetPlannedItemRequest.parse(req.body),
        itemId,
        userId,
      });
      res.json({ data: item });
    } catch (error) {
      next(error);
    }
  },
);

budgetsRouter.delete(
  '/:id/planned-items/:itemId',
  validate(budgetPlannedItemParams, 'params'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { userId } = req as AuthenticatedRequest;
      const { id, itemId } = budgetPlannedItemParams.parse(req.params);
      await deleteBudgetPlannedItem({ budgetId: id, itemId, userId });
      res.json({ data: { deleted: true } });
    } catch (error) {
      next(error);
    }
  },
);

budgetsRouter.get(
  '/:id',
  validate(budgetIdParams, 'params'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { userId } = req as AuthenticatedRequest;
      const { id } = budgetIdParams.parse(req.params);
      const budget = await getBudgetById({ budgetId: id, userId });
      res.json({ data: budget });
    } catch (error) {
      next(error);
    }
  },
);

budgetsRouter.patch(
  '/:id',
  validate(budgetIdParams, 'params'),
  validate(updateBudgetRequest, 'body'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { userId } = req as AuthenticatedRequest;
      const { id } = budgetIdParams.parse(req.params);
      const budget = await updateBudget({
        budgetId: id,
        data: updateBudgetRequest.parse(req.body),
        userId,
      });
      res.json({ data: budget });
    } catch (error) {
      next(error);
    }
  },
);

budgetsRouter.delete(
  '/:id',
  validate(budgetIdParams, 'params'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { userId } = req as AuthenticatedRequest;
      const { id } = budgetIdParams.parse(req.params);
      await deleteBudget({ budgetId: id, userId });
      res.json({ data: { deleted: true } });
    } catch (error) {
      next(error);
    }
  },
);

export { budgetsRouter };
