import { Router } from 'express';
import { FieldValue, type Timestamp } from 'firebase-admin/firestore';
import * as logger from 'firebase-functions/logger';
import { v4 } from 'uuid';
import { type z } from 'zod';

import { AppError } from '@src/api/errors.js';
import { type AuthenticatedRequest } from '@src/api/middleware/auth.js';
import { validate } from '@src/api/middleware/validate.js';
import { db } from '@src/config/firebase.js';
import { createConverter } from '@src/converters/index.js';
import {
  accountDoc,
  createAccountRequest,
  paginationParams,
  updateAccountRequest,
} from '@src/schemas/index.js';
import {
  createFolder,
  listFolderFiles,
  registerWatch,
  renewWatch,
  stopWatch,
} from '@src/services/drive.service.js';
import { getOAuth2Client } from '@src/services/oauth.service.js';
import { ensureCashflowDriveRootFolder } from '@src/services/userDrive.service.js';

const router = Router();
const accountConverter = createConverter(accountDoc);

function accountsCol(userId: string) {
  return db
    .collection('users')
    .doc(userId)
    .collection('accounts')
    .withConverter(accountConverter);
}

function statementsCol(userId: string, accountId: string) {
  return db
    .collection('users')
    .doc(userId)
    .collection('accounts')
    .doc(accountId)
    .collection('statements');
}

function transactionsCol(userId: string) {
  return db.collection('users').doc(userId).collection('transactions');
}

function getWebhookUrl(): string | undefined {
  const url = process.env.DRIVE_WEBHOOK_URL;
  if (typeof url !== 'string' || url.length === 0) {
    if (process.env.FUNCTIONS_EMULATOR === 'true') {
      return undefined;
    }
    throw AppError.internal('DRIVE_WEBHOOK_URL is not configured');
  }
  return url;
}

// POST / — Create account
router.post('/', validate(createAccountRequest), async (req, res, next) => {
  try {
    const { userId } = req as AuthenticatedRequest;
    const body = req.body as z.infer<typeof createAccountRequest>;

    const oauth2Client = await getOAuth2Client({ userId });
    const rootFolderId = await ensureCashflowDriveRootFolder({ oauth2Client, userId });
    const { folderId, folderUrl } = await createFolder({
      name: `Cashflow – ${body.name}`,
      oauth2Client,
      parentFolderId: rootFolderId,
    });

    const id = v4();
    const now = new Date();
    const account = {
      ...body,
      createdAt: now,
      driveFolderId: folderId,
      id,
      updatedAt: now,
      userId,
    };

    await accountsCol(userId).doc(id).set(account);

    const webhookUrl = getWebhookUrl();
    if (webhookUrl) {
      const channelId = v4();
      await registerWatch({
        accountId: id,
        channelId,
        folderId,
        oauth2Client,
        userId,
        webhookUrl,
      });
    } else {
      logger.warn('Skipping Drive webhook registration (local development without DRIVE_WEBHOOK_URL)');
    }

    res.status(201).json({
      data: { ...account, driveFolderUrl: folderUrl },
    });
  } catch (error) {
    next(error);
  }
});

// GET / — List all accounts
router.get('/', validate(paginationParams, 'query'), async (req, res, next) => {
  try {
    const { userId } = req as AuthenticatedRequest;
    const { cursor, limit } = req.query as unknown as { cursor?: string; limit: number };

    let query = accountsCol(userId).orderBy('createdAt', 'desc').limit(limit + 1);

    if (cursor) {
      const cursorSnap = await accountsCol(userId).doc(cursor).get();
      if (cursorSnap.exists) {
        query = query.startAfter(cursorSnap);
      }
    }

    const snapshot = await query.get();
    const hasMore = snapshot.docs.length > limit;
    const allDocs = hasMore ? snapshot.docs.slice(0, limit) : snapshot.docs;
    
    // Filter out soft-deleted accounts in memory so they aren't sent to UI
    const docs = allDocs.filter((d) => !d.data().isDeleted);

    const accounts = await Promise.all(
      docs.map(async (doc) => {
        const account = doc.data();
        const stmtSnap = await statementsCol(userId, account.id).count().get();
        const txSnap = await transactionsCol(userId)
          .where('accountId', '==', account.id)
          .count()
          .get();
        const latestStmt = await statementsCol(userId, account.id)
          .orderBy('createdAt', 'desc')
          .limit(1)
          .get();

        const latestCreated = latestStmt.empty
          ? null
          : (latestStmt.docs[0].data() as { createdAt?: Timestamp }).createdAt;
        return {
          ...account,
          latestStatementDate: latestCreated ?? null,
          statementCount: stmtSnap.data().count,
          transactionCount: txSnap.data().count,
        };
      }),
    );

    res.json({
      data: accounts,
      meta: { nextCursor: hasMore ? allDocs[allDocs.length - 1].id : null },
    });
  } catch (error) {
    next(error);
  }
});

// GET /:id — Single account with recent statements
router.get('/:id', async (req, res, next) => {
  try {
    const { userId } = req as unknown as AuthenticatedRequest;
    const {id} = req.params;

    const snap = await accountsCol(userId).doc(id).get();
    if (!snap.exists || snap.data()?.isDeleted) {
      throw AppError.notFound(`Account not found: ${id}`);
    }

    const account = snap.data()!;
    const stmtSnap = await statementsCol(userId, id)
      .orderBy('createdAt', 'desc')
      .limit(10)
      .get();
    const recentStatements = stmtSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

    const watchSnap = await db
      .collection('driveWatches')
      .where('accountId', '==', id)
      .where('userId', '==', userId)
      .limit(1)
      .get();

    const driveWatch = watchSnap.empty
      ? { active: false, expiresAt: null }
      : {
          active: true,
          expiresAt:
            (watchSnap.docs[0].data() as { expiration?: Timestamp }).expiration ?? null,
        };

    res.json({
      data: {
        ...account,
        driveFolderUrl: `https://drive.google.com/drive/folders/${account.driveFolderId}`,
        driveWatch,
        recentStatements,
      },
    });
  } catch (error) {
    next(error);
  }
});

// PATCH /:id — Update account
router.patch('/:id', validate(updateAccountRequest), async (req, res, next) => {
  try {
    const { userId } = req as unknown as AuthenticatedRequest;
    const id = req.params.id as string;

    const ref = accountsCol(userId).doc(id);
    const snap = await ref.get();
    if (!snap.exists) {
      throw AppError.notFound(`Account not found: ${id}`);
    }

    const patch = req.body as z.infer<typeof updateAccountRequest>;
    await ref.update({ ...patch, updatedAt: FieldValue.serverTimestamp() });
    const updated = await ref.get();

    res.json({ data: updated.data() });
  } catch (error) {
    next(error);
  }
});

// DELETE /:id — Soft delete: stop watch, mark deleted
router.delete('/:id', async (req, res, next) => {
  try {
    const { userId } = req as unknown as AuthenticatedRequest;
    const {id} = req.params;

    const ref = accountsCol(userId).doc(id);
    const snap = await ref.get();
    if (!snap.exists) {
      throw AppError.notFound(`Account not found: ${id}`);
    }

    const account = snap.data()!;
    const oauth2Client = await getOAuth2Client({ userId });

    const watchSnap = await db
      .collection('driveWatches')
      .where('accountId', '==', id)
      .where('userId', '==', userId)
      .get();

    for (const watchDoc of watchSnap.docs) {
      const watch = watchDoc.data();
      // Watches must be stopped sequentially to avoid race conditions.
      // eslint-disable-next-line no-await-in-loop
      await stopWatch({
        channelId: watch.channelId as string,
        oauth2Client,
        resourceId: watch.resourceId as string,
      });
    }

    await ref.update({
      deletedAt: FieldValue.serverTimestamp(),
      isDeleted: true,
      updatedAt: FieldValue.serverTimestamp(),
    });

    res.json({
      data: {
        deleted: true,
        driveFolderUrl: `https://drive.google.com/drive/folders/${account.driveFolderId}`,
      },
    });
  } catch (error) {
    next(error);
  }
});

// GET /:id/files — List files in account's Drive folder
router.get('/:id/files', async (req, res, next) => {
  try {
    const { userId } = req as unknown as AuthenticatedRequest;
    const {id} = req.params;

    const snap = await accountsCol(userId).doc(id).get();
    if (!snap.exists) {
      throw AppError.notFound(`Account not found: ${id}`);
    }

    const account = snap.data()!;
    const oauth2Client = await getOAuth2Client({ userId });
    const files = await listFolderFiles({
      folderId: account.driveFolderId,
      oauth2Client,
    });

    res.json({ data: files });
  } catch (error) {
    next(error);
  }
});

// POST /:id/refresh-watch — Re-register Drive watch
router.post('/:id/refresh-watch', async (req, res, next) => {
  try {
    const { userId } = req as unknown as AuthenticatedRequest;
    const {id} = req.params;

    const snap = await accountsCol(userId).doc(id).get();
    if (!snap.exists) {
      throw AppError.notFound(`Account not found: ${id}`);
    }

    const watchSnap = await db
      .collection('driveWatches')
      .where('accountId', '==', id)
      .where('userId', '==', userId)
      .limit(1)
      .get();

    if (watchSnap.empty) {
      throw AppError.notFound(`No active watch found for account: ${id}`);
    }

    const existingWatch = watchSnap.docs[0];
    const oauth2Client = await getOAuth2Client({ userId });
    
    const webhookUrl = getWebhookUrl();
    if (!webhookUrl) {
      res.json({ data: { message: 'Skipped watch renewal (local development without DRIVE_WEBHOOK_URL)' } });
      return;
    }

    const renewed = await renewWatch({
      oauth2Client,
      watchId: existingWatch.id,
      webhookUrl,
    });

    res.json({ data: renewed });
  } catch (error) {
    next(error);
  }
});

export { router as accountsRouter };
