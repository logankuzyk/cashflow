import { z } from 'zod';

import { firestoreTimestamp } from './common.schema.js';

export const statementStatus = z.enum(['error', 'pending', 'processed', 'processing']);
export type StatementStatus = z.infer<typeof statementStatus>;

export const statementDoc = z.object({
  id: z.string(),
  accountId: z.string(),
  driveFileId: z.string(),
  userId: z.string(),
  createdAt: firestoreTimestamp,
  errorMessage: z.string().nullable().default(null),
  fileName: z.string(),
  periodEnd: firestoreTimestamp.nullable().default(null),
  periodStart: firestoreTimestamp.nullable().default(null),
  status: statementStatus.default('pending'),
  transactionCount: z.number().int().nonnegative().default(0),
  updatedAt: firestoreTimestamp,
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
