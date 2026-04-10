import { z } from 'zod';

import { firestoreTimestamp } from './common.schema.js';

export const driveWatchDoc = z.object({
  id: z.string(),
  accountId: z.string(),
  channelId: z.string(),
  folderId: z.string(),
  resourceId: z.string(),
  userId: z.string(),
  createdAt: firestoreTimestamp,
  expiration: firestoreTimestamp,
  pageToken: z.string().default(''),
});

export type DriveWatch = z.infer<typeof driveWatchDoc>;
