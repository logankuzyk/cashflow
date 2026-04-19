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

export const createBudgetPlannedItemRequest = z.object({
  amount: z.number().positive(),
  dueDay: z.number().int().min(1).max(31).nullable().optional(),
  label: z.string().min(1).max(200),
});

export type CreateBudgetPlannedItemRequest = z.infer<typeof createBudgetPlannedItemRequest>;

export const updateBudgetPlannedItemRequest = createBudgetPlannedItemRequest.partial();
export type UpdateBudgetPlannedItemRequest = z.infer<typeof updateBudgetPlannedItemRequest>;

export const budgetPlannedItemDoc = z.object({
  id: z.string(),
  budgetId: z.string(),
  userId: z.string(),
  amount: z.number().positive(),
  createdAt: firestoreTimestamp,
  dueDay: z.number().int().min(1).max(31).nullable().optional(),
  label: z.string().min(1).max(200),
  updatedAt: firestoreTimestamp,
});

export type BudgetPlannedItem = z.infer<typeof budgetPlannedItemDoc>;

export const budgetPlannedItemResponse = budgetPlannedItemDoc.extend({
  actualSpend: z.number(),
});

export type BudgetPlannedItemResponse = z.infer<typeof budgetPlannedItemResponse>;
