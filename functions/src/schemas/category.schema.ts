import { z } from 'zod';

import { firestoreTimestamp } from './common.schema.js';

export const categoryBase = z.object({
  parentId: z.string().nullable().default(null),
  name: z.string().min(1).max(100),
});

export const createCategoryRequest = categoryBase;
export type CreateCategoryRequest = z.infer<typeof createCategoryRequest>;

export const updateCategoryRequest = categoryBase.partial();
export type UpdateCategoryRequest = z.infer<typeof updateCategoryRequest>;

export const categoryDoc = categoryBase.extend({
  id: z.string(),
  userId: z.string(),
  createdAt: firestoreTimestamp,
  depth: z.number().int().nonnegative(),
  path: z.array(z.string()),
  updatedAt: firestoreTimestamp,
});

export type Category = z.infer<typeof categoryDoc>;

export const categoryResponse = categoryDoc.extend({
  childCount: z.number().int().nonnegative(),
  descendantUsageCount: z.number().int().nonnegative().optional(),
  hasBudget: z.boolean().optional(),
  itemCount: z.number().int().nonnegative().optional(),
  transactionCount: z.number().int().nonnegative().optional(),
});

export type CategoryResponse = z.infer<typeof categoryResponse>;

export type CategoryTreeNode = z.infer<typeof categoryResponse> & {
  children: CategoryTreeNode[];
};

export const categoryTreeNode: z.ZodType<CategoryTreeNode> = categoryResponse.extend({
  children: z.lazy(() => z.array(categoryTreeNode)).default([]),
}) as z.ZodType<CategoryTreeNode>;
