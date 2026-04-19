import { type Request, type Response } from 'express';
import * as logger from 'firebase-functions/logger';

import { db } from '@src/config/firebase.js';
import { getChanges } from '@src/services/drive.service.js';
import { getOAuth2Client } from '@src/services/oauth.service.js';
import { createStatementFromUpload, processStatement } from '@src/services/statement.service.js';

type DriveWatchDoc = {
  accountId: string;
  pageToken?: string;
  userId: string;
};

export async function handleDriveWebhook(req: Request, res: Response): Promise<void> {
  try {
    const channelId = req.headers['x-goog-channel-id'] as string | undefined;
    const resourceId = req.headers['x-goog-resource-id'] as string | undefined;
    const resourceState = req.headers['x-goog-resource-state'] as string | undefined;

    if (!channelId || !resourceId) {
      logger.warn('Drive webhook: missing channel or resource ID');
      res.status(400).send('Missing headers');
      return;
    }

    if (resourceState === 'sync') {
      logger.info('Drive webhook: sync message received', { channelId });
      res.status(200).send('OK');
      return;
    }

    const watchDoc = await db.collection('driveWatches').doc(channelId).get();
    if (!watchDoc.exists) {
      logger.warn('Drive webhook: unknown channel', { channelId });
      res.status(404).send('Unknown channel');
      return;
    }

    const watchData = watchDoc.data() as DriveWatchDoc;
    const { accountId, pageToken, userId } = watchData;

    if (typeof pageToken !== 'string') {
      logger.warn('Drive webhook: missing page token', { channelId });
      res.status(500).send('Missing page token');
      return;
    }

    const oauth2Client = await getOAuth2Client({ userId });
    const { changes, newPageToken } = await getChanges({ oauth2Client, pageToken });

    await db.collection('driveWatches').doc(channelId).update({ pageToken: newPageToken });

    const newFiles = changes.filter(
      (change) => change.file && !change.file.trashed && change.file.id,
    );

    for (const change of newFiles) {
      const file = change.file!;
      const rawId = file.id;
      if (typeof rawId !== 'string' || rawId.length === 0) {
        continue;
      }
      const fileId = rawId;
      const fileName = change.file?.name ?? 'Unknown';

      const existingStatement = await db
        .collection(`users/${userId}/statements`)
        .where('driveFileId', '==', fileId)
        .limit(1)
        .get();

      if (!existingStatement.empty) {
        logger.info('Drive webhook: file already has statement', { fileId });
        continue;
      }

      const statement = await createStatementFromUpload({
        accountId,
        driveFileId: fileId,
        fileName,
        userId,
      });

      processStatement({ statementId: statement.id, userId }).catch((error: unknown) => {
        logger.error('Drive webhook: processing failed', { error, statementId: statement.id });
      });
    }

    res.status(200).send('OK');
  } catch (error) {
    logger.error('Drive webhook error', { error });
    res.status(500).send('Internal error');
  }
}
