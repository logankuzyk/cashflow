import { z } from 'zod';

import { firestoreTimestamp } from './common.schema.js';

export const userDoc = z.object({
  driveRootFolderId: z.string().nullable().optional(),
  payStubsFolderId: z.string().nullable().optional(),
  userId: z.string(),
  createdAt: firestoreTimestamp,
  displayName: z.string(),
  email: z.string().email(),
  hasRefreshToken: z.boolean().default(false),
});

export type User = z.infer<typeof userDoc>;
