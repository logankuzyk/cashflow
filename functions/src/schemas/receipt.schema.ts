import { z } from 'zod';

import { firestoreTimestamp } from './common.schema.js';

export const receiptStatus = z.enum(['draft', 'matched', 'unmatched']);
export type ReceiptStatus = z.infer<typeof receiptStatus>;

export const rawLineItem = z.object({
  amount: z.number(),
  categoryId: z.string().nullable().optional(),
  description: z.string(),
  quantity: z.number().int().positive().nullable().default(null),
  unitPrice: z.number().nullable().default(null),
});

export type RawLineItem = z.infer<typeof rawLineItem>;

export const receiptDoc = z.object({
  id: z.string(),
  matchedTransactionId: z.string().nullable().default(null),
  userId: z.string(),
  createdAt: firestoreTimestamp,
  date: firestoreTimestamp.nullable().default(null),
  fileName: z.string(),
  itemsPromoted: z.boolean().default(false),
  matchConfidence: z.number().min(0).max(1).default(0),
  merchant: z.string().default(''),
  processingCancelRequested: z.boolean().default(false).optional(),
  rawLineItems: z.array(rawLineItem).default([]),
  status: receiptStatus.default('draft'),
  storageUrl: z.string(),
  suggestedTransactionIds: z.array(z.string()).default([]),
  total: z.number().nullable().default(null),
  updatedAt: firestoreTimestamp,
});

export type Receipt = z.infer<typeof receiptDoc>;

export const updateReceiptRequest = z.object({
  matchedTransactionId: z.string().nullable().optional(),
  date: z.coerce.date().optional(),
  merchant: z.string().optional(),
  total: z.number().optional(),
});

export type UpdateReceiptRequest = z.infer<typeof updateReceiptRequest>;

export const receiptResponse = receiptDoc.extend({
  matchedTransaction: z.unknown().optional(),
  promotedItems: z.array(z.unknown()).optional(),
  suggestedTransactions: z.array(z.object({
    transactionId: z.string(),
    amount: z.number(),
    confidence: z.number(),
    date: firestoreTimestamp,
    merchant: z.string(),
  })).optional(),
});

export type ReceiptResponse = z.infer<typeof receiptResponse>;

export const acceptMatchRequest = z.object({
  transactionId: z.string(),
});

export type AcceptMatchRequest = z.infer<typeof acceptMatchRequest>;
