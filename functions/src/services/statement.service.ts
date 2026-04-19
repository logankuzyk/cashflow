import { FieldValue, type DocumentReference, type Query } from 'firebase-admin/firestore';
import * as logger from 'firebase-functions/logger';
import { v4 } from 'uuid';

import { AppError } from '@src/api/errors.js';
import { db } from '@src/config/firebase.js';
import { createConverter } from '@src/converters/index.js';
import {
  type Category,
  type GeminiInvestmentStatementExtraction,
  type Statement,
  type StatementStatus,
  type Transaction,
  accountDoc,
  statementDoc,
} from '@src/schemas/index.js';
import { getCategoriesForSuggestionPrompt } from '@src/services/category.service.js';
import { downloadFile } from '@src/services/drive.service.js';
import {
  parseInvestmentStatement,
  parseStatement,
  suggestCategories,
} from '@src/services/gemini.service.js';
import { getOAuth2Client } from '@src/services/oauth.service.js';
import {
  amountFromGeminiStatementLine,
  generateDedupeHash,
} from '@src/services/transaction.service.js';
import { detectAndLinkTransfers } from '@src/services/transfer.service.js';

const accountConverter = createConverter(accountDoc);
const statementConverter = createConverter(statementDoc);

const BATCH_LIMIT = 500;
const CATEGORY_GEMINI_CHUNK = 40;
const CATEGORY_GEMINI_MIN_CONFIDENCE = 0.5;

function transactionCategoryNamePath(
  categoryId: string,
  categoryById: Map<string, Category>,
): string[] {
  const cat = categoryById.get(categoryId);
  if (cat === undefined) {
    return [];
  }
  return cat.path.map((id) => categoryById.get(id)?.name ?? 'Unknown');
}

async function applyGeminiCategoriesToNewTransactions({
  newTransactions,
  stmtReadRef,
  userId,
}: {
  newTransactions: { amount: number; description: string; id: string }[];
  stmtReadRef: DocumentReference | undefined;
  userId: string;
}): Promise<void> {
  if (newTransactions.length === 0) {
    return;
  }
  const transactionsCol = db.collection(`users/${userId}/transactions`);

  async function finalizeProcessingPhaseIdle(): Promise<void> {
    let writeBatch = db.batch();
    let writes = 0;
    for (const row of newTransactions) {
      writeBatch.update(transactionsCol.doc(row.id), {
        processingPhase: 'idle',
        updatedAt: FieldValue.serverTimestamp(),
      });
      writes += 1;
      if (writes >= BATCH_LIMIT) {
        await writeBatch.commit();
        writeBatch = db.batch();
        writes = 0;
      }
    }
    if (writes > 0) {
      await writeBatch.commit();
    }
  }

  const { byId: categoryById, forGemini: categoryRows } =
    await getCategoriesForSuggestionPrompt(userId);
  if (categoryRows.length === 0) {
    await finalizeProcessingPhaseIdle();
    return;
  }
  const validCategoryIds = new Set(categoryRows.map((row) => row.id));

  try {
    for (let i = 0; i < newTransactions.length; i += CATEGORY_GEMINI_CHUNK) {
      if (stmtReadRef) {
        const st = await stmtReadRef.get();
        if ((st.data() as Statement | undefined)?.processingCancelRequested === true) {
          throw AppError.conflict('Statement processing was cancelled');
        }
      }

      const chunk = newTransactions.slice(i, i + CATEGORY_GEMINI_CHUNK);
      let suggestions;
      try {
        suggestions = await suggestCategories({
          categories: categoryRows,
          items: chunk.map((row) => ({
            amount: row.amount,
            description: row.description,
          })),
        });
      } catch (error) {
        logger.warn('statement_category_suggestions_failed', {
          chunkStart: i,
          error: error instanceof Error ? error.message : String(error),
          userId,
        });
        continue;
      }

      let writeBatch = db.batch();
      let writes = 0;
      for (const suggestion of suggestions.suggestions) {
        const row = chunk[suggestion.itemIndex];
        if (row === undefined) {
          continue;
        }
        if (
          suggestion.categoryId === null ||
          suggestion.confidence < CATEGORY_GEMINI_MIN_CONFIDENCE ||
          !validCategoryIds.has(suggestion.categoryId)
        ) {
          continue;
        }
        writeBatch.update(transactionsCol.doc(row.id), {
          categoryId: suggestion.categoryId,
          categoryPath: transactionCategoryNamePath(suggestion.categoryId, categoryById),
          updatedAt: FieldValue.serverTimestamp(),
        });
        writes += 1;
        if (writes >= BATCH_LIMIT) {
          await writeBatch.commit();
          writeBatch = db.batch();
          writes = 0;
        }
      }
      if (writes > 0) {
        await writeBatch.commit();
      }
    }
  } finally {
    await finalizeProcessingPhaseIdle();
  }
}

export async function processStatement({
  statementId,
  userId,
}: {
  statementId: string;
  userId: string;
}): Promise<Statement> {
  const stmtRef = db
    .collection(`users/${userId}/statements`)
    .doc(statementId);
  const stmtReadRef = stmtRef.withConverter(statementConverter);

  const statementSnap = await stmtReadRef.get();
  if (!statementSnap.exists) {
    throw AppError.notFound(`Statement ${statementId} not found`);
  }
  const statement = statementSnap.data()!;

  if (statement.status !== 'pending') {
    throw AppError.conflict(
      `Statement status is '${statement.status}', expected 'pending'`,
    );
  }

  await stmtRef.update({
    processingCancelRequested: false,
    status: 'processing',
    updatedAt: FieldValue.serverTimestamp(),
  });

  try {
    const accountSnap = await db
      .collection(`users/${userId}/accounts`)
      .doc(statement.accountId)
      .withConverter(accountConverter)
      .get();
    if (!accountSnap.exists) {
      throw AppError.notFound(`Account ${statement.accountId} not found`);
    }
    const account = accountSnap.data()!;

    const oauth2Client = await getOAuth2Client({ userId });
    const { content, mimeType } = await downloadFile({
      fileId: statement.driveFileId,
      oauth2Client,
    });

    const fileContent = content.toString('base64');
    const resolvedMime = mimeType === 'text/csv' ? 'text/plain' : mimeType;
    const extraction =
      account.type === 'investment'
        ? await parseInvestmentStatement({
            fileContent,
            mimeType: resolvedMime,
          })
        : await parseStatement({
            fileContent,
            mimeType: resolvedMime,
          });

    const transactionsCol = db.collection(`users/${userId}/transactions`);
    const now = FieldValue.serverTimestamp();
    let batch = db.batch();
    let batchCount = 0;
    let transactionCount = 0;
    const newTransactions: { amount: number; description: string; id: string }[] = [];

    /* eslint-disable no-await-in-loop -- sequential dedupe checks and batch commits */
    for (const raw of extraction.transactions) {
      const rawAmount = Math.abs(raw.amount);
      const amount = amountFromGeminiStatementLine(raw);

      const dedupeHash = generateDedupeHash({
        accountId: statement.accountId,
        amount,
        date: raw.date,
        description: raw.description,
      });

      const existing = await transactionsCol
        .where('dedupeHash', '==', dedupeHash)
        .limit(1)
        .get();

      if (!existing.empty) {
        continue;
      }

      if (batchCount >= BATCH_LIMIT) {
        await batch.commit();
        batch = db.batch();
        batchCount = 0;
      }

      const transactionId = v4();
      batch.set(transactionsCol.doc(transactionId), {
        accountId: statement.accountId,
        amount,
        categoryId: null,
        categoryPath: [],
        counterpartTransactionId: null,
        createdAt: now,
        date: new Date(raw.date),
        dedupeHash,
        description: raw.description,
        isTransfer: false,
        itemCount: 0,
        itemsTotal: null,
        merchant: raw.merchant,
        notes: '',
        processingPhase: 'classifying',
        rawAmount,
        receiptId: null,
        statementId,
        status: 'draft',
        transferGroupId: null,
        updatedAt: now,
        userId,
      });
      newTransactions.push({
        amount,
        description: raw.description,
        id: transactionId,
      });
      batchCount++;
      transactionCount++;
    }
    /* eslint-enable no-await-in-loop */

    if (batchCount > 0) {
      await batch.commit();
    }

    await detectAndLinkTransfers({
      seedTransactionIds: newTransactions.map((row) => row.id),
      userId,
    });

    await applyGeminiCategoriesToNewTransactions({
      newTransactions,
      stmtReadRef: stmtRef,
      userId,
    });

    const periodEnd = extraction.periodEnd
      ? new Date(extraction.periodEnd)
      : null;
    const periodStart = extraction.periodStart
      ? new Date(extraction.periodStart)
      : null;

    const openingBalance = extraction.openingBalance ?? null;
    const closingBalance = extraction.closingBalance ?? null;
    const sumNewAmounts = newTransactions.reduce((sum, row) => sum + row.amount, 0);

    let balanceCheck: 'mismatch' | 'ok' | 'unknown' = 'unknown';
    let balanceDelta: number | null = null;
    let holdingsPayload: Statement['holdings'] = [];
    let cashBalancePayload: number | null = null;

    if (account.type === 'investment') {
      const inv = extraction as GeminiInvestmentStatementExtraction;
      holdingsPayload = inv.holdings
        .filter((h) => h.symbol.trim().length > 0)
        .map((h) => {
          const fromMarket = h.marketValue;
          const fromBook = h.bookCostTotal;
          const marketValue = (fromMarket ?? fromBook) ?? 0;
          return {
            bookCostTotal: fromBook ?? undefined,
            currency: h.currency,
            marketValue: Math.round(marketValue * 100) / 100,
            quantity: h.quantity,
            symbol: h.symbol.trim().toUpperCase(),
          };
        });
      cashBalancePayload = inv.cashBalance ?? null;

      const sumHoldings = holdingsPayload.reduce((s, h) => s + h.marketValue, 0);
      const hasComponents =
        holdingsPayload.length > 0 ||
        (cashBalancePayload !== null && cashBalancePayload !== undefined);
      if (
        closingBalance !== null &&
        closingBalance !== undefined &&
        hasComponents
      ) {
        const implied = sumHoldings + (cashBalancePayload ?? 0);
        balanceDelta = Math.round((implied - closingBalance) * 100) / 100;
        const tolerance = Math.max(5, Math.abs(closingBalance) * 0.01);
        balanceCheck = Math.abs(balanceDelta) <= tolerance ? 'ok' : 'mismatch';
      } else if (
        openingBalance !== null &&
        openingBalance !== undefined &&
        closingBalance !== null &&
        closingBalance !== undefined
      ) {
        const expectedClosing = openingBalance + sumNewAmounts;
        balanceDelta = Math.round((expectedClosing - closingBalance) * 100) / 100;
        balanceCheck = Math.abs(balanceDelta) <= 0.05 ? 'ok' : 'mismatch';
      }
    } else if (
      openingBalance !== null &&
      openingBalance !== undefined &&
      closingBalance !== null &&
      closingBalance !== undefined
    ) {
      const expectedClosing = openingBalance + sumNewAmounts;
      balanceDelta = Math.round((expectedClosing - closingBalance) * 100) / 100;
      balanceCheck = Math.abs(balanceDelta) <= 0.05 ? 'ok' : 'mismatch';
    }

    await stmtRef.update({
      balanceCheck,
      balanceDelta,
      cashBalance: cashBalancePayload,
      closingBalance,
      errorMessage: null,
      holdings: holdingsPayload,
      openingBalance,
      periodEnd,
      periodStart,
      status: 'processed',
      transactionCount,
      updatedAt: FieldValue.serverTimestamp(),
    });

    const updatedSnap = await stmtReadRef.get();
    return updatedSnap.data()!;
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : 'Unknown processing error';
    await stmtRef
      .update({
        errorMessage,
        processingCancelRequested: false,
        status: 'error',
        updatedAt: FieldValue.serverTimestamp(),
      })
      .catch((updateErr: unknown) => {
        logger.error('Failed to set statement error status', {
          statementId,
          updateErr,
        });
      });
    throw error;
  }
}

export async function getStatements({
  cursor,
  filters,
  limit = 50,
  userId,
}: {
  cursor?: string;
  filters?: {
    accountId?: string;
    dateFrom?: Date;
    dateTo?: Date;
    status?: StatementStatus;
  };
  limit?: number;
  userId: string;
}): Promise<{ data: Statement[]; nextCursor: string | null }> {
  const col = db
    .collection(`users/${userId}/statements`)
    .withConverter(statementConverter);

  let query: Query<Statement> = col;

  if (filters?.accountId) {
    query = query.where('accountId', '==', filters.accountId);
  }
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
      .collection(`users/${userId}/statements`)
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

export async function getStatementById({
  statementId,
  userId,
}: {
  statementId: string;
  userId: string;
}): Promise<Statement & { accountName: string }> {
  const snap = await db
    .collection(`users/${userId}/statements`)
    .doc(statementId)
    .withConverter(statementConverter)
    .get();

  if (!snap.exists) {
    throw AppError.notFound(`Statement ${statementId} not found`);
  }
  const statement = snap.data()!;

  const accountSnap = await db
    .collection(`users/${userId}/accounts`)
    .doc(statement.accountId)
    .withConverter(accountConverter)
    .get();
  const accountName = accountSnap.exists
    ? accountSnap.data()!.name
    : 'Unknown';

  return { ...statement, accountName };
}

export async function requestCancelStatementProcessing({
  statementId,
  userId,
}: {
  statementId: string;
  userId: string;
}): Promise<void> {
  const ref = db.collection(`users/${userId}/statements`).doc(statementId);
  const snap = await ref.get();
  if (!snap.exists) {
    throw AppError.notFound(`Statement ${statementId} not found`);
  }
  await ref.update({
    processingCancelRequested: true,
    updatedAt: FieldValue.serverTimestamp(),
  });
}

export async function deleteStatement({
  deleteTransactions,
  statementId,
  userId,
}: {
  deleteTransactions: boolean;
  statementId: string;
  userId: string;
}): Promise<void> {
  const stmtRef = db.collection(`users/${userId}/statements`).doc(statementId);
  const stmtSnap = await stmtRef.withConverter(statementConverter).get();
  if (!stmtSnap.exists) {
    throw AppError.notFound(`Statement ${statementId} not found`);
  }
  const stmt = stmtSnap.data()!;
  if (stmt.status === 'processing') {
    throw AppError.conflict(
      'Statement is still processing. Cancel processing, then try deleting again.',
    );
  }

  const txnsCol = db.collection(`users/${userId}/transactions`);
  const itemsCol = db.collection(`users/${userId}/items`);
  const receiptsCol = db.collection(`users/${userId}/receipts`);

  const relatedSnap = await txnsCol.where('statementId', '==', statementId).get();
  const relatedDocs = relatedSnap.docs;
  const relatedData = relatedDocs.map((d) => d.data() as Transaction);
  const relatedIds = new Set(relatedDocs.map((d) => d.id));

  if (deleteTransactions) {
    for (const txn of relatedData) {
      const counterpartId = txn.counterpartTransactionId;
      if (
        counterpartId !== null &&
        counterpartId !== undefined &&
        !relatedIds.has(counterpartId)
      ) {
        const cref = txnsCol.doc(counterpartId);
        const csnap = await cref.get();
        if (csnap.exists) {
          await cref.update({
            counterpartTransactionId: null,
            isTransfer: false,
            transferGroupId: null,
            updatedAt: FieldValue.serverTimestamp(),
          });
        }
      }
    }

    const receiptIdsToUnmatch = new Set<string>();
    for (const txnId of relatedIds) {
      const matchedSnap = await receiptsCol.where('matchedTransactionId', '==', txnId).get();
      for (const doc of matchedSnap.docs) {
        receiptIdsToUnmatch.add(doc.id);
      }
    }
    for (const receiptId of receiptIdsToUnmatch) {
      await receiptsCol.doc(receiptId).update({
        matchedTransactionId: null,
        status: 'unmatched',
        updatedAt: FieldValue.serverTimestamp(),
      });
    }

    /* eslint-disable no-await-in-loop -- batch commits must be sequential */
    for (const txnId of relatedIds) {
      const itemsSnap = await itemsCol.where('transactionId', '==', txnId).get();
      if (!itemsSnap.empty) {
        for (let i = 0; i < itemsSnap.docs.length; i += BATCH_LIMIT) {
          const batch = db.batch();
          const chunk = itemsSnap.docs.slice(i, i + BATCH_LIMIT);
          for (const doc of chunk) {
            batch.delete(doc.ref);
          }
          await batch.commit();
        }
      }
    }

    for (let i = 0; i < relatedDocs.length; i += BATCH_LIMIT) {
      const batch = db.batch();
      const chunk = relatedDocs.slice(i, i + BATCH_LIMIT);
      for (const doc of chunk) {
        batch.delete(doc.ref);
      }
      await batch.commit();
    }
    /* eslint-enable no-await-in-loop */
  } else {
    /* eslint-disable no-await-in-loop */
    for (let i = 0; i < relatedDocs.length; i += BATCH_LIMIT) {
      const batch = db.batch();
      const chunk = relatedDocs.slice(i, i + BATCH_LIMIT);
      for (const doc of chunk) {
        batch.update(doc.ref, {
          statementId: null,
          updatedAt: FieldValue.serverTimestamp(),
        });
      }
      await batch.commit();
    }
    /* eslint-enable no-await-in-loop */
  }

  await stmtRef.delete();
}

export async function reprocessStatement({
  statementId,
  userId,
}: {
  statementId: string;
  userId: string;
}): Promise<Statement> {
  const stmtRef = db
    .collection(`users/${userId}/statements`)
    .doc(statementId);

  const snap = await stmtRef.withConverter(statementConverter).get();
  if (!snap.exists) {
    throw AppError.notFound(`Statement ${statementId} not found`);
  }

  const drafts = await db
    .collection(`users/${userId}/transactions`)
    .where('statementId', '==', statementId)
    .where('status', '==', 'draft')
    .get();

  /* eslint-disable no-await-in-loop -- batch deletes must be sequential */
  for (let i = 0; i < drafts.docs.length; i += BATCH_LIMIT) {
    const batch = db.batch();
    const chunk = drafts.docs.slice(i, i + BATCH_LIMIT);
    for (const doc of chunk) {
      batch.delete(doc.ref);
    }
    await batch.commit();
  }
  /* eslint-enable no-await-in-loop */

  await stmtRef.update({
    balanceCheck: 'unknown',
    balanceDelta: null,
    cashBalance: null,
    closingBalance: null,
    errorMessage: null,
    holdings: [],
    openingBalance: null,
    processingCancelRequested: false,
    status: 'pending',
    transactionCount: 0,
    updatedAt: FieldValue.serverTimestamp(),
  });

  return processStatement({ statementId, userId });
}

export async function createStatementFromUpload({
  accountId,
  driveFileId,
  fileName,
  userId,
}: {
  accountId: string;
  driveFileId: string;
  fileName: string;
  userId: string;
}): Promise<Statement> {
  const accountSnap = await db
    .collection(`users/${userId}/accounts`)
    .doc(accountId)
    .withConverter(accountConverter)
    .get();

  if (!accountSnap.exists) {
    throw AppError.notFound(`Account ${accountId} not found`);
  }

  const statementId = v4();
  const now = FieldValue.serverTimestamp();
  const stmtRef = db
    .collection(`users/${userId}/statements`)
    .doc(statementId);

  await stmtRef.set({
    accountId,
    balanceCheck: 'unknown',
    balanceDelta: null,
    cashBalance: null,
    closingBalance: null,
    createdAt: now,
    driveFileId,
    errorMessage: null,
    fileName,
    holdings: [],
    openingBalance: null,
    periodEnd: null,
    periodStart: null,
    processingCancelRequested: false,
    status: 'pending',
    transactionCount: 0,
    updatedAt: now,
    userId,
  });

  const snap = await stmtRef.withConverter(statementConverter).get();
  return snap.data()!;
}
