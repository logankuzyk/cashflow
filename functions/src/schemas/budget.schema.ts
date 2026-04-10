import { z } from 'zod';

import { firestoreTimestamp } from './common.schema.js';

export const budgetBase = z.object({
  categoryId: z.string(),
  amount: z.number().positive(),
  period: z.enum(['monthly', 'weekly', 'yearly']),
  startDate: z.coerce.date(),
});

export const createBudgetRequest = budgetBase;
export type CreateBudgetRequest = z.infer<typeof createBudgetRequest>;

export const updateBudgetRequest = budgetBase.partial();
export type UpdateBudgetRequest = z.infer<typeof updateBudgetRequest>;

export const budgetDoc = budgetBase.extend({
  id: z.string(),
  userId: z.string(),
  createdAt: firestoreTimestamp,
  updatedAt: firestoreTimestamp,
});

export type Budget = z.infer<typeof budgetDoc>;

export const budgetResponse = budgetDoc.extend({
  categoryName: z.string(),
  categoryPath: z.array(z.string()),
  currentSpend: z.number(),
  dailyRate: z.number().optional(),
  onTrack: z.boolean(),
  percentUsed: z.number(),
  projectedTotal: z.number().optional(),
  remaining: z.number(),
});

export type BudgetResponse = z.infer<typeof budgetResponse>;
