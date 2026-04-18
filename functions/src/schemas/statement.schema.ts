import { z } from 'zod';

import { firestoreTimestamp } from './common.schema.js';

export const statementStatus = z.enum(['error', 'pending', 'processed', 'processing']);
export type StatementStatus = z.infer<typeof statementStatus>;

export const statementBalanceCheck = z.enum(['mismatch', 'ok', 'unknown']);
export type StatementBalanceCheck = z.infer<typeof statementBalanceCheck>;

export const statementHoldingRow = z.object({
  bookCostTotal: z.number().nullable().optional(),
  currency: z.string().length(3).optional(),
  marketValue: z.number(),
  quantity: z.number(),
  symbol: z.string().min(1).max(32),
});

export type StatementHoldingRow = z.infer<typeof statementHoldingRow>;

export const statementDoc = z.object({
  id: z.string(),
  accountId: z.string(),
  balanceCheck: statementBalanceCheck.default('unknown'),
  balanceDelta: z.number().nullable().default(null).optional(),
  cashBalance: z.number().nullable().default(null).optional(),
  closingBalance: z.number().nullable().default(null).optional(),
  createdAt: firestoreTimestamp,
  driveFileId: z.string(),
  errorMessage: z.string().nullable().default(null),
  fileName: z.string(),
  holdings: z.array(statementHoldingRow).default([]),
  openingBalance: z.number().nullable().default(null).optional(),
  processingCancelRequested: z.boolean().default(false).optional(),
  periodEnd: firestoreTimestamp.nullable().default(null),
  periodStart: firestoreTimestamp.nullable().default(null),
  status: statementStatus.default('pending'),
  transactionCount: z.number().int().nonnegative().default(0),
  updatedAt: firestoreTimestamp,
  userId: z.string(),
});

export type Statement = z.infer<typeof statementDoc>;

export const statementResponse = statementDoc.extend({
  accountName: z.string().optional(),
  driveFileUrl: z.string().url().optional(),
  duplicatesSkipped: z.number().int().nonnegative().optional(),
  processingDurationMs: z.number().nullable().optional(),
  processingLog: z.array(z.object({
    status: statementStatus,
    timestamp: firestoreTimestamp,
  })).optional(),
});

export type StatementResponse = z.infer<typeof statementResponse>;
