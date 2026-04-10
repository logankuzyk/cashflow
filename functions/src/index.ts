import { onRequest } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';

import { app } from '@src/api/app.js';
import { geminiApiKey, googleClientId, googleClientSecret, tokenEncryptionKey } from '@src/config/secrets.js';
import { renewExpiringWatches } from '@src/scheduled/renewWatches.js';
import { handleDriveWebhook } from '@src/webhooks/drive.webhook.js';

export const api = onRequest(
  {
    cors: true,
    secrets: [geminiApiKey, googleClientId, googleClientSecret, tokenEncryptionKey],
  },
  app,
);

export const driveWebhook = onRequest(
  {
    secrets: [googleClientId, googleClientSecret, tokenEncryptionKey],
  },
  (req, res) => handleDriveWebhook(req as never, res as never),
);

export const renewDriveWatches = onSchedule(
  {
    schedule: 'every 24 hours',
    secrets: [googleClientId, googleClientSecret, tokenEncryptionKey],
  },
  async () => {
    await renewExpiringWatches();
  },
);
