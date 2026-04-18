import { FieldValue, type Query } from 'firebase-admin/firestore';
import * as logger from 'firebase-functions/logger';
import { v4 } from 'uuid';

import { AppError } from '@src/api/errors.js';
import { db } from '@src/config/firebase.js';
import { createConverter } from '@src/converters/index.js';
import { type PayStatement, type PayStubLineItem, payStatementDoc } from '@src/schemas/index.js';
import { getCategoriesForSuggestionPrompt } from '@src/services/category.service.js';
import { createFolder, downloadFile, uploadFile } from '@src/services/drive.service.js';
import { parsePayStub, suggestCategories } from '@src/services/gemini.service.js';
import { getOAuth2Client } from '@src/services/oauth.service.js';
import { ensureCashflowDriveRootFolder } from '@src/services/userDrive.service.js';

const payStatementConverter = createConverter(payStatementDoc);

const CATEGORY_CHUNK = 40;
const CATEGORY_MIN_CONFIDENCE = 0.5;

function payStatementsCol(userId: string) {
  return db.collection(`users/${userId}/payStatements`).withConverter(payStatementConverter);
}

export async function requestCancelPayStatementProcessing({
  payStatementId,
  userId,
}: {
  payStatementId: string;
  userId: string;
}): Promise<void> {
  const ref = payStatementsCol(userId).doc(payStatementId);
  const s = await ref.get();
  if (!s.exists) {
    throw AppError.notFound(`Pay statement ${payStatementId} not found`);
  }
  await ref.update({
    processingCancelRequested: true,
    updatedAt: FieldValue.serverTimestamp(),
  });
}

export async function processPayStatement({
  payStatementId,
  userId,
}: {
  payStatementId: string;
  userId: string;
}): Promise<PayStatement> {
  const docRef = payStatementsCol(userId).doc(payStatementId);
  const snap = await docRef.get();
  if (!snap.exists) {
    throw AppError.notFound(`Pay statement ${payStatementId} not found`);
  }
  const row = snap.data()! as PayStatement;

  if (row.status !== 'pending') {
    throw AppError.conflict(`Pay statement status is '${row.status}', expected 'pending'`);
  }

  await docRef.update({
    processingCancelRequested: false,
    status: 'processing',
    updatedAt: FieldValue.serverTimestamp(),
  });

  try {
    const oauth2Client = await getOAuth2Client({ userId });
    const { content, mimeType } = await downloadFile({
      fileId: row.storageUrl,
      oauth2Client,
    });

    const cancelIfRequested = async () => {
      const r = await docRef.get();
      if ((r.data() as PayStatement | undefined)?.processingCancelRequested === true) {
        throw AppError.conflict('Pay statement processing was cancelled');
      }
    };

    await cancelIfRequested();

    const extraction = await parsePayStub({
      fileContent: content.toString('base64'),
      mimeType,
    });

    await cancelIfRequested();

    let lineItems: PayStubLineItem[] = extraction.lineItems.map((li) => ({
      amount: li.amount,
      description: li.description,
      kind: li.kind,
    }));

    const { forGemini: categoryRows } = await getCategoriesForSuggestionPrompt(userId);
    if (categoryRows.length > 0 && lineItems.length > 0) {
      const validIds = new Set(categoryRows.map((c) => c.id));
      for (let i = 0; i < lineItems.length; i += CATEGORY_CHUNK) {
        await cancelIfRequested();
        const chunk = lineItems.slice(i, i + CATEGORY_CHUNK);
        try {
          const suggestions = await suggestCategories({
            categories: categoryRows,
            items: chunk.map((line) => ({
              amount: line.kind === 'deduction' ? -Math.abs(line.amount) : Math.abs(line.amount),
              description: `${line.kind}: ${line.description}`,
            })),
          });
          for (const suggestion of suggestions.suggestions) {
            const line = chunk[suggestion.itemIndex];
            if (line === undefined) {
              continue;
            }
            if (
              suggestion.categoryId === null ||
              suggestion.confidence < CATEGORY_MIN_CONFIDENCE ||
              !validIds.has(suggestion.categoryId)
            ) {
              continue;
            }
            const idx = i + suggestion.itemIndex;
            const cur = lineItems[idx];
            if (cur !== undefined) {
              lineItems[idx] = { ...cur, categoryId: suggestion.categoryId };
            }
          }
        } catch (error) {
          logger.warn('paystub_category_suggestions_failed', {
            error: error instanceof Error ? error.message : String(error),
            userId,
          });
        }
      }
    }

    const periodEnd = extraction.periodEnd ? new Date(extraction.periodEnd) : null;
    const periodStart = extraction.periodStart ? new Date(extraction.periodStart) : null;

    await docRef.update({
      employer: extraction.employer,
      errorMessage: null,
      lineItems,
      periodEnd,
      periodStart,
      status: 'processed',
      updatedAt: FieldValue.serverTimestamp(),
    });

    return (await docRef.get()).data()! as PayStatement;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown processing error';
    await docRef
      .update({
        errorMessage: message,
        status: 'error',
        updatedAt: FieldValue.serverTimestamp(),
      })
      .catch(() => undefined);
    throw error;
  }
}

export async function createPayStatementFromUpload({
  fileContent,
  fileName,
  mimeType,
  userId,
}: {
  fileContent: string;
  fileName: string;
  mimeType: string;
  userId: string;
}): Promise<PayStatement> {
  const oauth2Client = await getOAuth2Client({ userId });
  const userRef = db.collection('users').doc(userId);
  const userSnap = await userRef.get();
  let folderId = (userSnap.data() as { payStubsFolderId?: string } | undefined)?.payStubsFolderId;
  if (!folderId) {
    const rootId = await ensureCashflowDriveRootFolder({ oauth2Client, userId });
    const { folderId: fid } = await createFolder({
      name: 'Cashflow – Pay stubs',
      oauth2Client,
      parentFolderId: rootId,
    });
    folderId = fid;
    await userRef.set(
      { payStubsFolderId: folderId, updatedAt: FieldValue.serverTimestamp() },
      { merge: true },
    );
  }

  const content = Buffer.from(fileContent, 'base64');
  const { fileId, webViewLink } = await uploadFile({
    content,
    folderId,
    mimeType,
    name: fileName,
    oauth2Client,
  });

  const id = v4();
  const now = FieldValue.serverTimestamp();
  const rawCol = db.collection(`users/${userId}/payStatements`);
  await rawCol.doc(id).set({
    createdAt: now,
    employer: '',
    errorMessage: null,
    fileName,
    lineItems: [],
    periodEnd: null,
    periodStart: null,
    processingCancelRequested: false,
    status: 'pending',
    storageUrl: fileId,
    updatedAt: now,
    userId,
    webViewLink,
  });

  return (await payStatementsCol(userId).doc(id).get()).data()! as PayStatement;
}

export async function resetPayStatementForReprocess({
  payStatementId,
  userId,
}: {
  payStatementId: string;
  userId: string;
}): Promise<PayStatement> {
  const ref = payStatementsCol(userId).doc(payStatementId);
  const snap = await ref.get();
  if (!snap.exists) {
    throw AppError.notFound(`Pay statement ${payStatementId} not found`);
  }
  await ref.update({
    errorMessage: null,
    processingCancelRequested: false,
    status: 'pending',
    updatedAt: FieldValue.serverTimestamp(),
  });
  return (await ref.get()).data()! as PayStatement;
}

export async function getPayStatementById({
  payStatementId,
  userId,
}: {
  payStatementId: string;
  userId: string;
}): Promise<PayStatement> {
  const snap = await payStatementsCol(userId).doc(payStatementId).get();
  if (!snap.exists) {
    throw AppError.notFound(`Pay statement ${payStatementId} not found`);
  }
  return snap.data()! as PayStatement;
}

export async function getPayStatements({
  cursor,
  limit = 50,
  userId,
}: {
  cursor?: string;
  limit?: number;
  userId: string;
}): Promise<{ data: PayStatement[]; nextCursor: string | null }> {
  const col = payStatementsCol(userId);
  let query: Query<PayStatement> = col.orderBy('createdAt', 'desc');
  if (cursor) {
    const curSnap = await payStatementsCol(userId).doc(cursor).get();
    if (curSnap.exists) {
      query = query.startAfter(curSnap);
    }
  }
  const snap = await query.limit(limit + 1).get();
  let data = snap.docs.map((d) => d.data() as PayStatement);
  const hasMore = data.length > limit;
  if (hasMore) {
    data = data.slice(0, limit);
  }
  return {
    data,
    nextCursor: hasMore ? data[data.length - 1]?.id ?? null : null,
  };
}
