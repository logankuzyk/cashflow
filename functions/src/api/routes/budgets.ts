import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';

import { type AuthenticatedRequest } from '@src/api/middleware/auth.js';
import { validate } from '@src/api/middleware/validate.js';
import { createBudgetRequest, updateBudgetRequest } from '@src/schemas/index.js';
import {
  createBudget,
  deleteBudget,
  getBudgetById,
  getBudgetReport,
  getBudgets,
  updateBudget,
} from '@src/services/budget.service.js';

const budgetIdParams = z.object({
  id: z.string().uuid(),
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
