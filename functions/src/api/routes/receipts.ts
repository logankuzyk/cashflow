import { Router } from 'express';
import { FieldValue } from 'firebase-admin/firestore';
import { v4 } from 'uuid';
import { type z } from 'zod';

import { type AuthenticatedRequest } from '@src/api/middleware/auth.js';
import { validate } from '@src/api/middleware/validate.js';
import { db } from '@src/config/firebase.js';
import {
  acceptMatchRequest,
  dateRangeParams,
  paginationParams,
  updateReceiptRequest,
} from '@src/schemas/index.js';
import { createFolder, uploadFile } from '@src/services/drive.service.js';
import { getOAuth2Client } from '@src/services/oauth.service.js';
import {
  acceptMatch,
  getReceiptById,
  getReceipts,
  processReceipt,
  rejectMatch,
  rematch,
  requestCancelReceiptProcessing,
} from '@src/services/receipt.service.js';
import { ensureCashflowDriveRootFolder } from '@src/services/userDrive.service.js';

const receiptsRouter = Router();

receiptsRouter.post('/upload', async (req, res, next) => {
  try {
    const { userId } = req as AuthenticatedRequest;
    const { fileContent, fileName, mimeType } = req.body as {
      fileContent: string;
      fileName: string;
      mimeType: string;
    };

    const oauth2Client = await getOAuth2Client({ userId });

    const userRef = db.collection('users').doc(userId);
    const userDoc = await userRef.get();
    let receiptsFolderId = (userDoc.data() as Record<string, unknown> | undefined)
      ?.receiptsFolderId as string | undefined;

    if (!receiptsFolderId) {
      const rootFolderId = await ensureCashflowDriveRootFolder({ oauth2Client, userId });
      const { folderId } = await createFolder({
        name: 'Cashflow – Receipts',
        oauth2Client,
        parentFolderId: rootFolderId,
      });
      receiptsFolderId = folderId;
      await userRef.update({ receiptsFolderId, updatedAt: FieldValue.serverTimestamp() });
    }

    const contentBuffer = Buffer.from(fileContent, 'base64');
    const { fileId, webViewLink } = await uploadFile({
      content: contentBuffer,
      folderId: receiptsFolderId,
      mimeType,
      name: fileName,
      oauth2Client,
    });

    const receiptId = v4();
    const now = FieldValue.serverTimestamp();
    await db.collection(`users/${userId}/receipts`).doc(receiptId).set({
      createdAt: now,
      date: null,
      fileName,
      itemsPromoted: false,
      matchConfidence: 0,
      matchedTransactionId: null,
      merchant: '',
      rawLineItems: [],
      status: 'draft',
      storageUrl: fileId,
      suggestedTransactionIds: [],
      total: null,
      updatedAt: now,
      userId,
      webViewLink,
    });

    const receipt = await processReceipt({ receiptId, userId });
    res.status(201).json({ data: receipt });
  } catch (error) {
    next(error);
  }
});

receiptsRouter.get(
  '/',
  validate(paginationParams.merge(dateRangeParams), 'query'),
  async (req, res, next) => {
    try {
      const { userId } = req as AuthenticatedRequest;
      const { cursor, dateFrom, dateTo, limit, status } = req.query as Record<string, unknown>;
      const result = await getReceipts({
        cursor: cursor as string | undefined,
        filters: {
          dateFrom: dateFrom as Date | undefined,
          dateTo: dateTo as Date | undefined,
          status: status as 'draft' | 'matched' | 'unmatched' | undefined,
        },
        limit: limit as number | undefined,
        userId,
      });
      res.json({
        data: result.data,
        meta: { pagination: { nextCursor: result.nextCursor } },
      });
    } catch (error) {
      next(error);
    }
  },
);

receiptsRouter.post('/:id/cancel-processing', async (req, res, next) => {
  try {
    const { userId } = req as unknown as AuthenticatedRequest;
    const receiptId = req.params.id;
    await requestCancelReceiptProcessing({ receiptId, userId });
    res.json({ data: { cancelled: true } });
  } catch (error) {
    next(error);
  }
});

receiptsRouter.get('/:id', async (req, res, next) => {
  try {
    const { userId } = req as unknown as AuthenticatedRequest;
    const receiptId = req.params.id;
    const receipt = await getReceiptById({ receiptId, userId });
    res.json({ data: receipt });
  } catch (error) {
    next(error);
  }
});

receiptsRouter.patch('/:id', validate(updateReceiptRequest), async (req, res, next) => {
  try {
    const { userId } = req as unknown as AuthenticatedRequest;
    const receiptId = req.params.id as string;
    const receiptRef = db.collection(`users/${userId}/receipts`).doc(receiptId);
    const patch = req.body as z.infer<typeof updateReceiptRequest>;
    await receiptRef.update({ ...patch, updatedAt: FieldValue.serverTimestamp() });
    const receipt = await getReceiptById({ receiptId, userId });
    res.json({ data: receipt });
  } catch (error) {
    next(error);
  }
});

receiptsRouter.post('/:id/accept-match', validate(acceptMatchRequest), async (req, res, next) => {
  try {
    const { userId } = req as unknown as AuthenticatedRequest;
    const receiptId = req.params.id as string;
    const { transactionId } = req.body as z.infer<typeof acceptMatchRequest>;
    const result = await acceptMatch({ receiptId, transactionId, userId });
    res.json({ data: result });
  } catch (error) {
    next(error);
  }
});

receiptsRouter.post('/:id/reject-match', async (req, res, next) => {
  try {
    const { userId } = req as unknown as AuthenticatedRequest;
    const receiptId = req.params.id;
    const receipt = await rejectMatch({ receiptId, userId });
    res.json({ data: receipt });
  } catch (error) {
    next(error);
  }
});

receiptsRouter.post('/:id/rematch', async (req, res, next) => {
  try {
    const { userId } = req as unknown as AuthenticatedRequest;
    const receiptId = req.params.id;
    const suggestions = await rematch({ receiptId, userId });
    res.json({ data: suggestions });
  } catch (error) {
    next(error);
  }
});

receiptsRouter.post('/:id/reprocess', async (req, res, next) => {
  try {
    const { userId } = req as unknown as AuthenticatedRequest;
    const receiptId = req.params.id;
    const receipt = await processReceipt({ receiptId, userId });
    res.json({ data: receipt });
  } catch (error) {
    next(error);
  }
});

export { receiptsRouter };
