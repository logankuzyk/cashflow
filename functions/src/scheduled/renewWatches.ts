import * as logger from 'firebase-functions/logger';

import { db } from '@src/config/firebase.js';
import { renewWatch, stopWatch } from '@src/services/drive.service.js';
import { getOAuth2Client } from '@src/services/oauth.service.js';

export async function renewExpiringWatches(): Promise<void> {
  const twoDaysFromNow = new Date();
  twoDaysFromNow.setDate(twoDaysFromNow.getDate() + 2);

  const expiringWatches = await db
    .collection('driveWatches')
    .where('expiration', '<=', twoDaysFromNow)
    .get();

  logger.info('Renewing Drive watches', { count: expiringWatches.size });

  const results = { failed: 0, renewed: 0, skipped: 0 };

  for (const doc of expiringWatches.docs) {
    const watchData = doc.data();
    const { userId } = watchData;

    try {
      const oauth2Client = await getOAuth2Client({ userId });
      const webhookUrl = process.env.DRIVE_WEBHOOK_URL ?? '';

      await renewWatch({
        oauth2Client,
        watchId: doc.id,
        webhookUrl,
      });

      results.renewed += 1;
      logger.info('Renewed watch', { watchId: doc.id });
    } catch (error) {
      results.failed += 1;
      logger.error('Failed to renew watch', { error, watchId: doc.id });
    }
  }

  const expiredWatches = await db
    .collection('driveWatches')
    .where('expiration', '<', new Date())
    .get();

  for (const doc of expiredWatches.docs) {
    try {
      const watchData = doc.data();
      const oauth2Client = await getOAuth2Client({ userId: watchData.userId });
      await stopWatch({
        channelId: doc.id,
        oauth2Client,
        resourceId: watchData.resourceId,
      });
    } catch (error) {
      logger.warn('Failed to clean up expired watch', { error, watchId: doc.id });
    }
  }

  logger.info('Watch renewal complete', results);
}
