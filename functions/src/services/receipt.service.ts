import { FieldValue, type Query } from 'firebase-admin/firestore';
import * as logger from 'firebase-functions/logger';
import { v4 } from 'uuid';

import { AppError } from '@src/api/errors.js';
import { db } from '@src/config/firebase.js';
import { createConverter } from '@src/converters/index.js';
import {
  type Category,
  type Item,
  type RawLineItem,
  type Receipt,
  type ReceiptStatus,
  type Transaction,
  categoryDoc,
  itemDoc,
  receiptDoc,
  transactionDoc,
} from '@src/schemas/index.js';
import { getCategoriesForSuggestionPrompt } from '@src/services/category.service.js';
import { downloadFile } from '@src/services/drive.service.js';
import { parseReceipt, suggestCategories } from '@src/services/gemini.service.js';
import { getOAuth2Client } from '@src/services/oauth.service.js';

const categoryConverter = createConverter(categoryDoc);
const itemConverter = createConverter(itemDoc);
const receiptConverter = createConverter(receiptDoc);
const transactionConverter = createConverter(transactionDoc);

const MS_PER_DAY = 1000 * 60 * 60 * 24;
const DATE_WINDOW_DAYS = 3;
const RECEIPT_CATEGORY_CHUNK = 40;
const RECEIPT_CATEGORY_MIN_CONFIDENCE = 0.5;

function lineItemCategoryNamePath(
  categoryId: string,
  categoryById: Map<string, Category>,
): string[] {
  const cat = categoryById.get(categoryId);
  if (cat === undefined) {
    return [];
  }
  return cat.path.map((id) => categoryById.get(id)?.name ?? 'Unknown');
}

function computeMatchScore(receipt: Receipt, transaction: Transaction): number {
  let score = 0;

  if (receipt.date) {
    const daysDiff = Math.abs(
      (receipt.date.getTime() - transaction.date.getTime()) / MS_PER_DAY,
    );
    score += 0.35 * Math.max(0, 1 - daysDiff / (DATE_WINDOW_DAYS + 1));
  }

  const receiptTotalForScore = receipt.total;
  if (receiptTotalForScore !== null && receiptTotalForScore !== undefined) {
    const diff = Math.abs(
      Math.abs(receiptTotalForScore) - Math.abs(transaction.amount),
    );
    const base = Math.abs(receiptTotalForScore) || 1;
    score += 0.45 * Math.max(0, 1 - diff / base);
  }

  if (receipt.merchant && transaction.merchant) {
    const rm = receipt.merchant.toLowerCase();
    const tm = transaction.merchant.toLowerCase();
    if (rm === tm) {
      score += 0.2;
    } else if (rm.includes(tm) || tm.includes(rm)) {
      score += 0.15;
    }
  }

  return Math.round(score * 1000) / 1000;
}

export async function processReceipt({
  receiptId,
  userId,
}: {
  receiptId: string;
  userId: string;
}): Promise<Receipt> {
  const receiptRef = db
    .collection(`users/${userId}/receipts`)
    .doc(receiptId);
  const receiptReadRef = receiptRef.withConverter(receiptConverter);

  const snap = await receiptReadRef.get();
  if (!snap.exists) {
    throw AppError.notFound(`Receipt ${receiptId} not found`);
  }
  const receipt = snap.data()!;

  await receiptRef.update({
    processingCancelRequested: false,
    updatedAt: FieldValue.serverTimestamp(),
  });

  const oauth2Client = await getOAuth2Client({ userId });
  const { content, mimeType } = await downloadFile({
    fileId: receipt.storageUrl,
    oauth2Client,
  });

  const cancelIfRequested = async () => {
    const r = await receiptReadRef.get();
    if ((r.data())?.processingCancelRequested === true) {
      throw AppError.conflict('Receipt processing was cancelled');
    }
  };

  await cancelIfRequested();

  const extraction = await parseReceipt({
    fileContent: content.toString('base64'),
    mimeType,
  });

  await cancelIfRequested();

  const rawLineItems: RawLineItem[] = extraction.lineItems.map((li) => ({
    amount: li.totalPrice,
    description: li.description,
    quantity: li.quantity,
    unitPrice: li.unitPrice,
  }));

  const { forGemini: categoryRows } = await getCategoriesForSuggestionPrompt(userId);
  if (categoryRows.length > 0 && rawLineItems.length > 0) {
    const validIds = new Set(categoryRows.map((c) => c.id));
    for (let i = 0; i < rawLineItems.length; i += RECEIPT_CATEGORY_CHUNK) {
      await cancelIfRequested();
      const chunk = rawLineItems.slice(i, i + RECEIPT_CATEGORY_CHUNK);
      try {
        const suggestions = await suggestCategories({
          categories: categoryRows,
          items: chunk.map((row) => ({
            amount: row.amount,
            description: row.description,
          })),
        });
        for (const suggestion of suggestions.suggestions) {
          const row = chunk[suggestion.itemIndex];
          if (row === undefined) {
            continue;
          }
          if (
            suggestion.categoryId === null ||
            suggestion.confidence < RECEIPT_CATEGORY_MIN_CONFIDENCE ||
            !validIds.has(suggestion.categoryId)
          ) {
            continue;
          }
          const idx = i + suggestion.itemIndex;
          const current = rawLineItems[idx];
          if (current !== undefined) {
            rawLineItems[idx] = { ...current, categoryId: suggestion.categoryId };
          }
        }
      } catch {
        /* keep uncategorized lines */
      }
    }
  }

  await receiptRef.update({
    date: extraction.date ? new Date(extraction.date) : null,
    merchant: extraction.merchant,
    rawLineItems,
    total: extraction.total,
    updatedAt: FieldValue.serverTimestamp(),
  });

  const updatedSnap = await receiptReadRef.get();
  const updatedReceipt = updatedSnap.data()!;

  await matchReceipt({ receipt: updatedReceipt, userId });

  const finalSnap = await receiptReadRef.get();
  const finalReceipt = finalSnap.data()!;

  if (finalReceipt.status === 'draft') {
    await receiptRef.update({ status: 'unmatched', updatedAt: FieldValue.serverTimestamp() });
    return (await receiptReadRef.get()).data()!;
  }

  return finalReceipt;
}

export async function requestCancelReceiptProcessing({
  receiptId,
  userId,
}: {
  receiptId: string;
  userId: string;
}): Promise<void> {
  const ref = db.collection(`users/${userId}/receipts`).doc(receiptId);
  const s = await ref.get();
  if (!s.exists) {
    throw AppError.notFound(`Receipt ${receiptId} not found`);
  }
  await ref.update({
    processingCancelRequested: true,
    updatedAt: FieldValue.serverTimestamp(),
  });
}

export async function matchReceipt({
  receipt,
  userId,
}: {
  receipt: Receipt;
  userId: string;
}): Promise<{ confidence: number; transactionId: string }[]> {
  const receiptDate = receipt.date;
  const receiptTotal = receipt.total;

  const suggestions: { confidence: number; transactionId: string }[] = [];

  if (!receiptDate || receiptTotal === null || receiptTotal === undefined) {
    logger.warn('matchReceipt: missing date or total; marking unmatched', {
      hasDate: Boolean(receiptDate),
      receiptId: receipt.id,
      receiptTotal,
    });
    await db
      .collection(`users/${userId}/receipts`)
      .doc(receipt.id)
      .update({
        matchConfidence: 0,
        status: 'unmatched',
        suggestedTransactionIds: [],
        updatedAt: FieldValue.serverTimestamp(),
      });
    return [];
  }

  const dateFrom = new Date(
    receiptDate.getTime() - DATE_WINDOW_DAYS * MS_PER_DAY,
  );
  const dateTo = new Date(
    receiptDate.getTime() + DATE_WINDOW_DAYS * MS_PER_DAY,
  );

  const candidates = await db
    .collection(`users/${userId}/transactions`)
    .withConverter(transactionConverter)
    .where('date', '>=', dateFrom)
    .where('date', '<=', dateTo)
    .get();

  const tolerance = Math.abs(receiptTotal) * 0.01;

  for (const doc of candidates.docs) {
    const txn = doc.data();
    const amountDiff = Math.abs(Math.abs(receiptTotal) - Math.abs(txn.amount));

    if (amountDiff > tolerance) {
      continue;
    }

    const confidence = computeMatchScore(receipt, txn);
    suggestions.push({ confidence, transactionId: txn.id });
  }

  suggestions.sort((a, b) => b.confidence - a.confidence);

  const receiptRef = db
    .collection(`users/${userId}/receipts`)
    .doc(receipt.id);
  const topConfidence =
    suggestions.length > 0 ? suggestions[0].confidence : 0;

  await receiptRef.update({
    matchConfidence: topConfidence,
    status: 'unmatched',
    suggestedTransactionIds: suggestions.map((s) => s.transactionId),
    updatedAt: FieldValue.serverTimestamp(),
  });

  return suggestions;
}

export async function acceptMatch({
  receiptId,
  transactionId,
  userId,
}: {
  receiptId: string;
  transactionId: string;
  userId: string;
}): Promise<{ items: Item[]; receipt: Receipt; transaction: Transaction }> {
  const receiptRef = db
    .collection(`users/${userId}/receipts`)
    .doc(receiptId);
  const receiptSnap = await receiptRef
    .withConverter(receiptConverter)
    .get();
  if (!receiptSnap.exists) {
    throw AppError.notFound(`Receipt ${receiptId} not found`);
  }
  const receipt = receiptSnap.data()!;

  const txnRef = db
    .collection(`users/${userId}/transactions`)
    .doc(transactionId);
  const txnSnap = await txnRef.withConverter(transactionConverter).get();
  if (!txnSnap.exists) {
    throw AppError.notFound(`Transaction ${transactionId} not found`);
  }
  const transaction = txnSnap.data()!;

  const categoriesSnap = await db
    .collection(`users/${userId}/categories`)
    .withConverter(categoryConverter)
    .get();
  const categoryById = new Map(
    categoriesSnap.docs.map((d) => [d.id, d.data()]),
  );

  const batch = db.batch();
  const now = FieldValue.serverTimestamp();
  const itemsCol = db.collection(`users/${userId}/items`);
  const itemIds: string[] = [];

  const lineItems = receipt.rawLineItems ?? [];

  for (const lineItem of lineItems) {
    const itemId = v4();
    itemIds.push(itemId);
    const cid = lineItem.categoryId ?? null;
    const categoryPath = cid ? lineItemCategoryNamePath(cid, categoryById) : [];
    batch.set(itemsCol.doc(itemId), {
      accountId: transaction.accountId,
      amount: lineItem.amount,
      categoryId: cid,
      categoryPath,
      createdAt: now,
      date: transaction.date,
      description: lineItem.description,
      quantity: lineItem.quantity,
      receiptId,
      transactionId,
      unitPrice: lineItem.unitPrice,
      updatedAt: now,
      userId,
    });
  }

  const itemsTotal = lineItems.reduce(
    (sum, li) => sum + li.amount,
    0,
  );

  batch.update(receiptRef, {
    itemsPromoted: true,
    matchConfidence: 1,
    matchedTransactionId: transactionId,
    status: 'matched',
    suggestedTransactionIds: [],
    updatedAt: now,
  });

  batch.update(txnRef, {
    itemCount: lineItems.length,
    itemsTotal,
    receiptId,
    updatedAt: now,
  });

  await batch.commit();

  const [updatedReceiptSnap, updatedTxnSnap] = await Promise.all([
    receiptRef.withConverter(receiptConverter).get(),
    txnRef.withConverter(transactionConverter).get(),
  ]);

  const items = await Promise.all(
    itemIds.map(async (id) => {
      const itemSnap = await itemsCol
        .doc(id)
        .withConverter(itemConverter)
        .get();
      return itemSnap.data()!;
    }),
  );

  return {
    items,
    receipt: updatedReceiptSnap.data()!,
    transaction: updatedTxnSnap.data()!,
  };
}

export async function rejectMatch({
  receiptId,
  userId,
}: {
  receiptId: string;
  userId: string;
}): Promise<Receipt> {
  const receiptRef = db
    .collection(`users/${userId}/receipts`)
    .doc(receiptId);

  const snap = await receiptRef.withConverter(receiptConverter).get();
  if (!snap.exists) {
    throw AppError.notFound(`Receipt ${receiptId} not found`);
  }

  await receiptRef.update({
    matchConfidence: 0,
    matchedTransactionId: null,
    status: 'unmatched',
    suggestedTransactionIds: [],
    updatedAt: FieldValue.serverTimestamp(),
  });

  const updatedSnap = await receiptRef
    .withConverter(receiptConverter)
    .get();
  return updatedSnap.data()!;
}

export async function rematch({
  receiptId,
  userId,
}: {
  receiptId: string;
  userId: string;
}): Promise<{ confidence: number; transactionId: string }[]> {
  const snap = await db
    .collection(`users/${userId}/receipts`)
    .doc(receiptId)
    .withConverter(receiptConverter)
    .get();

  if (!snap.exists) {
    throw AppError.notFound(`Receipt ${receiptId} not found`);
  }

  return matchReceipt({ receipt: snap.data()!, userId });
}

export async function getReceipts({
  cursor,
  filters,
  limit = 50,
  userId,
}: {
  cursor?: string;
  filters?: {
    dateFrom?: Date;
    dateTo?: Date;
    status?: ReceiptStatus;
  };
  limit?: number;
  userId: string;
}): Promise<{ data: Receipt[]; nextCursor: string | null }> {
  const col = db
    .collection(`users/${userId}/receipts`)
    .withConverter(receiptConverter);

  let query: Query<Receipt> = col;

  if (filters?.status) {
    query = query.where('status', '==', filters.status);
  }
  if (filters?.dateFrom) {
    query = query.where('createdAt', '>=', filters.dateFrom);
  }
  if (filters?.dateTo) {
    query = query.where('createdAt', '<=', filters.dateTo);
  }

  query = query.orderBy('createdAt', 'desc');

  if (cursor) {
    const cursorSnap = await db
      .collection(`users/${userId}/receipts`)
      .doc(cursor)
      .get();
    if (cursorSnap.exists) {
      query = query.startAfter(cursorSnap);
    }
  }

  const snapshot = await query.limit(limit + 1).get();
  const data = snapshot.docs.map((doc) => doc.data());
  const hasMore = data.length > limit;

  if (hasMore) {
    data.pop();
  }

  return {
    data,
    nextCursor: hasMore ? data[data.length - 1].id : null,
  };
}

export async function getReceiptById({
  receiptId,
  userId,
}: {
  receiptId: string;
  userId: string;
}): Promise<
  Receipt & {
    matchedTransaction?: Transaction;
    suggestedTransactions?: Transaction[];
  }
> {
  const snap = await db
    .collection(`users/${userId}/receipts`)
    .doc(receiptId)
    .withConverter(receiptConverter)
    .get();

  if (!snap.exists) {
    throw AppError.notFound(`Receipt ${receiptId} not found`);
  }
  const receipt = snap.data()!;

  let matchedTransaction: Transaction | undefined;
  if (receipt.matchedTransactionId) {
    const txnSnap = await db
      .collection(`users/${userId}/transactions`)
      .doc(receipt.matchedTransactionId)
      .withConverter(transactionConverter)
      .get();
    if (txnSnap.exists) {
      matchedTransaction = txnSnap.data()!;
    }
  }

  const suggestedIds = receipt.suggestedTransactionIds ?? [];
  let suggestedTransactions: Transaction[] | undefined;
  if (suggestedIds.length > 0) {
    const snaps = await Promise.all(
      suggestedIds.map((id) =>
        db
          .collection(`users/${userId}/transactions`)
          .doc(id)
          .withConverter(transactionConverter)
          .get(),
      ),
    );
    suggestedTransactions = snaps
      .filter((s) => s.exists)
      .map((s) => s.data()!);
  }

  return {
    ...receipt,
    matchedTransaction,
    suggestedTransactions,
  };
}
