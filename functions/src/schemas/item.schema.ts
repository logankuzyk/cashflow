import { z } from 'zod';

import { firestoreTimestamp } from './common.schema.js';

export const itemBase = z.object({
  categoryId: z.string().nullable().default(null),
  amount: z.number(),
  description: z.string().min(1),
  quantity: z.number().int().positive().nullable().default(null),
  unitPrice: z.number().nullable().default(null),
});

export const createItemRequest = itemBase;
export type CreateItemRequest = z.infer<typeof createItemRequest>;

export const createItemsRequest = z.object({
  items: z.array(itemBase).min(1),
});
export type CreateItemsRequest = z.infer<typeof createItemsRequest>;

export const updateItemRequest = itemBase.partial();
export type UpdateItemRequest = z.infer<typeof updateItemRequest>;

export const itemDoc = itemBase.extend({
  id: z.string(),
  accountId: z.string(),
  receiptId: z.string().nullable().default(null),
  transactionId: z.string(),
  userId: z.string(),
  categoryPath: z.array(z.string()).default([]),
  createdAt: firestoreTimestamp,
  date: firestoreTimestamp,
  updatedAt: firestoreTimestamp,
});

export type Item = z.infer<typeof itemDoc>;

export const itemResponse = itemDoc.extend({
  categoryName: z.string().nullable().optional(),
  categoryPath: z.array(z.string()),
  transactionAmount: z.number().optional(),
  transactionDescription: z.string().optional(),
});

export type ItemResponse = z.infer<typeof itemResponse>;

export const bulkCategorizeItemsRequest = z.object({
  categoryId: z.string(),
  itemIds: z.array(z.string()).min(1),
});
export type BulkCategorizeItemsRequest = z.infer<typeof bulkCategorizeItemsRequest>;

export const itemFilters = z.object({
  accountId: z.string().optional(),
  categoryId: z.string().optional(),
  dateFrom: z.coerce.date().optional(),
  dateTo: z.coerce.date().optional(),
  uncategorized: z.coerce.boolean().optional(),
});
export type ItemFilters = z.infer<typeof itemFilters>;
