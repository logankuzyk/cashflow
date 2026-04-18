import { z } from 'zod';

import { firestoreTimestamp } from './common.schema.js';

export const payStatementStatus = z.enum(['draft', 'error', 'pending', 'processed', 'processing']);
export type PayStatementStatus = z.infer<typeof payStatementStatus>;

export const payStubLineItem = z.object({
  categoryId: z.string().nullable().optional(),
  amount: z.number(),
  description: z.string(),
  kind: z.enum(['deduction', 'income', 'other']),
});

export type PayStubLineItem = z.infer<typeof payStubLineItem>;

export const payStatementDoc = z.object({
  id: z.string(),
  createdAt: firestoreTimestamp,
  employer: z.string().default(''),
  errorMessage: z.string().nullable().default(null),
  fileName: z.string(),
  lineItems: z.array(payStubLineItem).default([]),
  periodEnd: firestoreTimestamp.nullable().default(null),
  periodStart: firestoreTimestamp.nullable().default(null),
  processingCancelRequested: z.boolean().default(false).optional(),
  status: payStatementStatus.default('pending'),
  storageUrl: z.string(),
  userId: z.string(),
  updatedAt: firestoreTimestamp,
  webViewLink: z.string().optional(),
});

export type PayStatement = z.infer<typeof payStatementDoc>;
