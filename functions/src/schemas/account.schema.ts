import { z } from 'zod';

import { firestoreTimestamp } from './common.schema.js';

export const accountBase = z.object({
  currency: z.string().length(3).default('CAD'),
  expenseSign: z.enum(['negative', 'positive']),
  institution: z.string().min(1).max(100),
  name: z.string().min(1).max(100),
  type: z.enum(['checking', 'credit_card', 'investment', 'savings']),
});

export const createAccountRequest = accountBase;
export type CreateAccountRequest = z.infer<typeof createAccountRequest>;

export const updateAccountRequest = accountBase.partial();
export type UpdateAccountRequest = z.infer<typeof updateAccountRequest>;

export const accountDoc = accountBase.extend({
  id: z.string(),
  driveFolderId: z.string(),
  userId: z.string(),
  createdAt: firestoreTimestamp,
  deletedAt: firestoreTimestamp.nullable().optional(),
  isDeleted: z.boolean().default(false).optional(),
  updatedAt: firestoreTimestamp,
});

export type Account = z.infer<typeof accountDoc>;

export const accountResponse = accountDoc.extend({
  driveFolderUrl: z.string().url().optional(),
  driveWatch: z.object({
    active: z.boolean(),
    expiresAt: firestoreTimestamp.nullable(),
  }).optional(),
  latestStatementDate: firestoreTimestamp.nullable(),
  statementCount: z.number().int().nonnegative(),
  transactionCount: z.number().int().nonnegative().optional(),
});

export type AccountResponse = z.infer<typeof accountResponse>;
