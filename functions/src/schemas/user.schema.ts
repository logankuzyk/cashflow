import { z } from 'zod';

import { firestoreTimestamp } from './common.schema.js';

export const userDoc = z.object({
  userId: z.string(),
  createdAt: firestoreTimestamp,
  driveRootFolderId: z.string().nullable().optional(),
  displayName: z.string(),
  email: z.string().email(),
  payStubsFolderId: z.string().nullable().optional(),
  hasRefreshToken: z.boolean().default(false),
});

export type User = z.infer<typeof userDoc>;
