import { z } from 'zod';

import { firestoreTimestamp } from './common.schema.js';

export const transactionStatus = z.enum(['confirmed', 'draft']);
export type TransactionStatus = z.infer<typeof transactionStatus>;

export const transactionDoc = z.object({
  id: z.string(),
  accountId: z.string(),
  categoryId: z.string().nullable().default(null),
  counterpartTransactionId: z.string().nullable().default(null),
  receiptId: z.string().nullable().default(null),
  statementId: z.string().nullable().default(null),
  transferGroupId: z.string().nullable().default(null),
  userId: z.string(),
  amount: z.number(),
  categoryPath: z.array(z.string()).default([]),
  createdAt: firestoreTimestamp,
  date: firestoreTimestamp,
  dedupeHash: z.string(),
  description: z.string(),
  isTransfer: z.boolean().default(false),
  itemCount: z.number().int().nonnegative().default(0),
  itemsTotal: z.number().nullable().default(null),
  merchant: z.string().default(''),
  notes: z.string().default(''),
  processingPhase: z.enum(['classifying', 'error', 'idle', 'ready']).default('idle'),
  rawAmount: z.number(),
  status: transactionStatus.default('draft'),
  updatedAt: firestoreTimestamp,
});

export type Transaction = z.infer<typeof transactionDoc>;

export const updateTransactionRequest = z.object({
  categoryId: z.string().nullable().optional(),
  isTransfer: z.boolean().optional(),
  merchant: z.string().optional(),
  notes: z.string().optional(),
  status: transactionStatus.optional(),
});

export type UpdateTransactionRequest = z.infer<typeof updateTransactionRequest>;

export const transactionResponse = transactionDoc.extend({
  accountName: z.string().optional(),
  amountDiscrepancy: z.number().nullable().optional(),
  categoryName: z.string().nullable().optional(),
  isListTransferAggregate: z.boolean().optional(),
  itemsCategorized: z.number().int().nonnegative().optional(),
  receiptStatus: z.string().nullable().optional(),
  statementFileName: z.string().optional(),
});

export type TransactionResponse = z.infer<typeof transactionResponse>;

export const transactionFilters = z.object({
  accountId: z.string().optional(),
  categoryId: z.string().optional(),
  dateFrom: z.coerce.date().optional(),
  dateTo: z.coerce.date().optional(),
  hasItems: z.coerce.boolean().optional(),
  hasReceipt: z.coerce.boolean().optional(),
  search: z.string().optional(),
  status: transactionStatus.optional(),
  uncategorized: z.coerce.boolean().optional(),
});

export type TransactionFilters = z.infer<typeof transactionFilters>;

export const bulkConfirmRequest = z.object({
  transactionIds: z.array(z.string()).min(1),
});

export type BulkConfirmRequest = z.infer<typeof bulkConfirmRequest>;

export const bulkCategorizeRequest = z.object({
  categoryId: z.string(),
  transactionIds: z.array(z.string()).min(1),
});

export type BulkCategorizeRequest = z.infer<typeof bulkCategorizeRequest>;

export const transactionSummaryParams = z.object({
  accountId: z.string().optional(),
  dateFrom: z.coerce.date().optional(),
  dateTo: z.coerce.date().optional(),
  groupBy: z.enum(['account', 'category', 'day', 'month', 'week']),
  status: transactionStatus.optional(),
});

export type TransactionSummaryParams = z.infer<typeof transactionSummaryParams>;
