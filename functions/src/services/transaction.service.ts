import { createHash } from 'node:crypto';

import {
  FieldValue,
  type Query,
  type QueryDocumentSnapshot,
} from 'firebase-admin/firestore';

import { AppError } from '@src/api/errors.js';
import { db } from '@src/config/firebase.js';
import { createConverter } from '@src/converters/index.js';
import {
  type Category,
  type Item,
  type Transaction,
  type TransactionFilters,
  type TransactionResponse,
  type TransactionSummaryParams,
  type UpdateTransactionRequest,
  accountDoc,
  categoryDoc,
  itemDoc,
  receiptDoc,
  statementDoc,
  transactionDoc,
} from '@src/schemas/index.js';

const accountConverter = createConverter(accountDoc);
const categoryConverter = createConverter(categoryDoc);
const itemConverter = createConverter(itemDoc);
const receiptConverter = createConverter(receiptDoc);
const statementConverter = createConverter(statementDoc);
const transactionConverter = createConverter(transactionDoc);

const BATCH_LIMIT = 500;

function transactionsCollection(userId: string) {
  return db.collection('users').doc(userId).collection('transactions');
}

function itemsCollection(userId: string) {
  return db.collection('users').doc(userId).collection('items');
}

function accountsCollection(userId: string) {
  return db.collection('users').doc(userId).collection('accounts');
}

function categoriesCollection(userId: string) {
  return db.collection('users').doc(userId).collection('categories');
}

function statementsCollection(userId: string) {
  return db.collection('users').doc(userId).collection('statements');
}

function receiptsCollection(userId: string) {
  return db.collection('users').doc(userId).collection('receipts');
}

async function fetchAllCategories(userId: string): Promise<Category[]> {
  const snap = await categoriesCollection(userId).withConverter(categoryConverter).get();
  return snap.docs.map((d) => d.data());
}

function buildCategoryNamePath(
  categoryId: string,
  byId: Map<string, Category>,
): string[] {
  const cat = byId.get(categoryId);
  if (!cat) return [];
  return cat.path.map((pathId) => byId.get(pathId)?.name ?? 'Unknown');
}

/** Leaf label for list/detail API; categoryPath stores name segments root→leaf. */
function categoryNameForTransaction(
  txn: Transaction,
  categoryById: Map<string, Category>,
): string | null {
  if (!txn.categoryId) {
    return null;
  }
  if (txn.categoryPath.length > 0) {
    return txn.categoryPath[txn.categoryPath.length - 1] ?? null;
  }
  return categoryById.get(txn.categoryId)?.name ?? null;
}

const cadCurrencyFormatter = new Intl.NumberFormat('en-CA', {
  currency: 'CAD',
  style: 'currency',
});

function formatCadAmount(amount: number): string {
  return cadCurrencyFormatter.format(amount);
}

async function fetchAccountNamesForIds(
  userId: string,
  accountIds: string[],
): Promise<Map<string, string>> {
  const uniqueIds = [...new Set(accountIds)].filter(Boolean);
  if (uniqueIds.length === 0) {
    return new Map();
  }
  const col = accountsCollection(userId).withConverter(accountConverter);
  const refs = uniqueIds.map((id) => col.doc(id));
  const snaps = await db.getAll(...refs);
  const byId = new Map<string, string>();
  for (const snap of snaps) {
    if (snap.exists) {
      const account = accountConverter.fromFirestore(
        snap as QueryDocumentSnapshot,
      );
      byId.set(snap.id, account.name);
    }
  }
  return byId;
}

async function fetchTransactionsByIdsForUser(
  userId: string,
  transactionIds: string[],
): Promise<Map<string, Transaction>> {
  const uniqueIds = [...new Set(transactionIds)].filter(Boolean);
  if (uniqueIds.length === 0) {
    return new Map();
  }
  const col = transactionsCollection(userId).withConverter(transactionConverter);
  const refs = uniqueIds.map((id) => col.doc(id));
  const snaps = await db.getAll(...refs);
  const byId = new Map<string, Transaction>();
  for (const snap of snaps) {
    if (snap.exists) {
      byId.set(snap.id, snap.data() as Transaction);
    }
  }
  return byId;
}

/**
 * One list row per linked transfer pair. `anchor` is whichever leg appears first in date-desc order.
 * Exported for unit tests.
 */
export function buildMergedTransferListRow(
  anchor: Transaction,
  other: Transaction,
  accountNameById: Map<string, string>,
): Transaction & { isListTransferAggregate: true } {
  let outflow: Transaction;
  if (anchor.amount < 0) {
    outflow = anchor;
  } else if (other.amount < 0) {
    outflow = other;
  } else {
    outflow = anchor.id < other.id ? anchor : other;
  }
  const inflow = outflow.id === anchor.id ? other : anchor;
  const fromName = accountNameById.get(outflow.accountId) ?? 'Account';
  const toName = accountNameById.get(inflow.accountId) ?? 'Account';
  const magnitude = Math.abs(outflow.amount);
  const description = `${fromName} → ${toName} · ${formatCadAmount(magnitude)}`;
  const status =
    anchor.status === 'confirmed' && other.status === 'confirmed' ? 'confirmed' : 'draft';

  return {
    ...outflow,
    amount: magnitude,
    categoryId: null,
    categoryPath: [],
    counterpartTransactionId: inflow.id,
    date: anchor.date,
    description,
    isListTransferAggregate: true,
    isTransfer: true,
    itemCount: 0,
    itemsTotal: null,
    merchant: 'Transfer',
    notes: '',
    rawAmount: magnitude,
    receiptId: null,
    status,
  };
}

/** Exported for unit tests. */
export function mergeTransferPairsForTransactionList(
  ordered: Transaction[],
  byId: Map<string, Transaction>,
  accountNameById: Map<string, string>,
): Transaction[] {
  const consumed = new Set<string>();
  const result: Transaction[] = [];

  for (const txn of ordered) {
    if (consumed.has(txn.id)) {
      continue;
    }

    if (
      txn.isTransfer &&
      txn.transferGroupId &&
      txn.counterpartTransactionId
    ) {
      const partner = byId.get(txn.counterpartTransactionId);
      if (
        partner &&
        partner.isTransfer &&
        partner.transferGroupId === txn.transferGroupId
      ) {
        consumed.add(txn.id);
        consumed.add(partner.id);
        result.push(buildMergedTransferListRow(txn, partner, accountNameById));
        continue;
      }
    }

    result.push(txn);
  }

  return result;
}

export async function getTransactions({
  cursor,
  filters,
  limit = 50,
  userId,
}: {
  cursor?: string;
  filters?: TransactionFilters;
  limit?: number;
  userId: string;
}): Promise<{ nextCursor: string | null; transactions: TransactionResponse[] }> {
  const col = transactionsCollection(userId).withConverter(transactionConverter);
  let query: Query<Transaction> = col;

  if (filters?.dateFrom) {
    query = query.where('date', '>=', filters.dateFrom);
  }
  if (filters?.dateTo) {
    query = query.where('date', '<=', filters.dateTo);
  }
  if (filters?.accountId) {
    query = query.where('accountId', '==', filters.accountId);
  }
  if (filters?.categoryId) {
    query = query.where('categoryId', '==', filters.categoryId);
  }
  if (filters?.status) {
    query = query.where('status', '==', filters.status);
  }
  if (filters?.hasReceipt === true) {
    query = query.where('receiptId', '!=', null);
  }
  if (filters?.hasItems === true) {
    query = query.where('itemCount', '>', 0);
  }
  if (filters?.uncategorized === true) {
    query = query.where('categoryId', '==', null);
    query = query.where('itemCount', '==', 0);
  }

  query = query.orderBy('date', 'desc');

  if (cursor) {
    const cursorSnap = await transactionsCollection(userId).doc(cursor).get();
    if (cursorSnap.exists) {
      query = query.startAfter(cursorSnap);
    }
  }

  const snapshot = await query.limit(limit + 1).get();
  let pageRows = snapshot.docs.map((document) => document.data());
  const hasMore = pageRows.length > limit;

  if (hasMore) {
    pageRows = pageRows.slice(0, limit);
  }

  const nextCursor = hasMore ? pageRows[pageRows.length - 1]?.id ?? null : null;

  let transactions = pageRows;
  if (filters?.search) {
    const term = filters.search.toLowerCase();
    transactions = transactions.filter(
      (transaction) =>
        transaction.description.toLowerCase().includes(term) ||
        transaction.merchant.toLowerCase().includes(term),
    );
  }

  const byId = new Map(transactions.map((transaction) => [transaction.id, transaction]));
  const missingCounterpartIds = [
    ...new Set(
      transactions.flatMap((transaction) => {
        const counterpartId = transaction.counterpartTransactionId;
        if (
          !transaction.isTransfer ||
          counterpartId === null ||
          byId.has(counterpartId)
        ) {
          return [];
        }
        return [counterpartId];
      }),
    ),
  ];
  if (missingCounterpartIds.length > 0) {
    const fetched = await fetchTransactionsByIdsForUser(userId, missingCounterpartIds);
    for (const [transactionId, doc] of fetched) {
      byId.set(transactionId, doc);
    }
  }

  const accountNameById = await fetchAccountNamesForIds(
    userId,
    [...byId.values()].map((transaction) => transaction.accountId),
  );
  transactions = mergeTransferPairsForTransactionList(transactions, byId, accountNameById);

  const categoryById = new Map(
    (await fetchAllCategories(userId)).map((category) => [category.id, category]),
  );
  const enriched: TransactionResponse[] = transactions.map((transaction) => {
    const isListTransferAggregate =
      'isListTransferAggregate' in transaction &&
      transaction.isListTransferAggregate === true;
    return {
      ...transaction,
      categoryName: isListTransferAggregate
        ? 'Transfer'
        : categoryNameForTransaction(transaction, categoryById),
    };
  });

  return {
    nextCursor,
    transactions: enriched,
  };
}

export async function getTransactionById({
  transactionId,
  userId,
}: {
  transactionId: string;
  userId: string;
}) {
  const snap = await transactionsCollection(userId)
    .doc(transactionId)
    .withConverter(transactionConverter)
    .get();

  if (!snap.exists) {
    throw AppError.notFound(`Transaction ${transactionId} not found`);
  }
  const transaction = snap.data()!;

  const [accountSnap, itemsSnap] = await Promise.all([
    accountsCollection(userId)
      .doc(transaction.accountId)
      .withConverter(accountConverter)
      .get(),
    itemsCollection(userId)
      .where('transactionId', '==', transactionId)
      .withConverter(itemConverter)
      .get(),
  ]);

  let statementFileName: string | undefined;
  if (transaction.statementId) {
    const statementSnap = await statementsCollection(userId)
      .doc(transaction.statementId)
      .withConverter(statementConverter)
      .get();
    if (statementSnap.exists) {
      statementFileName = statementSnap.data()!.fileName;
    }
  }

  const accountName = accountSnap.exists ? accountSnap.data()!.name : undefined;
  const items: Item[] = itemsSnap.docs.map((d) => d.data());

  let receiptStatus: string | null = null;
  if (transaction.receiptId) {
    const receiptSnap = await receiptsCollection(userId)
      .doc(transaction.receiptId)
      .withConverter(receiptConverter)
      .get();
    if (receiptSnap.exists) {
      receiptStatus = receiptSnap.data()!.status ?? null;
    }
  }

  const itemsTotal = items.reduce((sum, item) => sum + item.amount, 0);
  const amountDiscrepancy = items.length > 0
    ? Math.round((transaction.amount - itemsTotal) * 100) / 100
    : null;

  const categoryById = new Map(
    (await fetchAllCategories(userId)).map((c) => [c.id, c]),
  );

  return {
    ...transaction,
    accountName,
    amountDiscrepancy,
    categoryName: categoryNameForTransaction(transaction, categoryById),
    items,
    receiptStatus,
    statementFileName,
  };
}

export async function updateTransaction({
  data,
  transactionId,
  userId,
}: {
  data: UpdateTransactionRequest;
  transactionId: string;
  userId: string;
}): Promise<Transaction> {
  const ref = transactionsCollection(userId).doc(transactionId);
  const snap = await ref.withConverter(transactionConverter).get();

  if (!snap.exists) {
    throw AppError.notFound(`Transaction ${transactionId} not found`);
  }

  const current = snap.data()!;
  const updates: Record<string, unknown> = { updatedAt: FieldValue.serverTimestamp() };

  if (data.isTransfer === false && current.isTransfer) {
    const counterpartId = current.counterpartTransactionId;
    const batch = db.batch();
    batch.update(ref, {
      counterpartTransactionId: null,
      isTransfer: false,
      transferGroupId: null,
      updatedAt: FieldValue.serverTimestamp(),
    });
    if (counterpartId) {
      batch.update(transactionsCollection(userId).doc(counterpartId), {
        counterpartTransactionId: null,
        isTransfer: false,
        transferGroupId: null,
        updatedAt: FieldValue.serverTimestamp(),
      });
    }
    await batch.commit();
  }

  if (data.categoryId !== undefined) {
    if (data.categoryId !== null) {
      const catSnap = await categoriesCollection(userId)
        .doc(data.categoryId)
        .withConverter(categoryConverter)
        .get();

      if (!catSnap.exists) {
        throw AppError.notFound(`Category ${data.categoryId} not found`);
      }

      const allCategories = await fetchAllCategories(userId);
      const byId = new Map(allCategories.map((c) => [c.id, c]));
      updates.categoryId = data.categoryId;
      updates.categoryPath = buildCategoryNamePath(data.categoryId, byId);
    } else {
      updates.categoryId = null;
      updates.categoryPath = [];
    }
  }

  if (data.notes !== undefined) updates.notes = data.notes;
  if (data.status !== undefined) updates.status = data.status;
  if (data.merchant !== undefined) updates.merchant = data.merchant;

  if (Object.keys(updates).length > 1) {
    await ref.update(updates);
  }

  const updatedSnap = await ref.withConverter(transactionConverter).get();
  return updatedSnap.data()!;
}

export async function bulkConfirm({
  transactionIds,
  userId,
}: {
  transactionIds: string[];
  userId: string;
}): Promise<{ alreadyConfirmed: string[]; confirmed: string[]; notFound: string[] }> {
  const confirmed: string[] = [];
  const alreadyConfirmed: string[] = [];
  const notFound: string[] = [];

  const col = transactionsCollection(userId);
  const snaps = await Promise.all(
    transactionIds.map((id) => col.doc(id).withConverter(transactionConverter).get()),
  );

  const mutators: ((batch: ReturnType<typeof db.batch>) => void)[] = [];

  for (let i = 0; i < transactionIds.length; i++) {
    const id = transactionIds[i];
    const snap = snaps[i];

    if (!snap.exists) {
      notFound.push(id);
      continue;
    }

    const txn = snap.data()!;
    if (txn.status === 'confirmed') {
      alreadyConfirmed.push(id);
      continue;
    }

    confirmed.push(id);
    mutators.push((batch) => {
      batch.update(col.doc(id), {
        status: 'confirmed',
        updatedAt: FieldValue.serverTimestamp(),
      });
    });
  }

  let offset = 0;
  while (offset < mutators.length) {
    const batch = db.batch();
    const end = Math.min(offset + BATCH_LIMIT, mutators.length);
    for (let idx = offset; idx < end; idx++) {
      mutators[idx](batch);
    }
    await batch.commit();
    offset = end;
  }

  return { alreadyConfirmed, confirmed, notFound };
}

export async function bulkCategorize({
  categoryId,
  transactionIds,
  userId,
}: {
  categoryId: string;
  transactionIds: string[];
  userId: string;
}): Promise<{ notFound: string[]; skippedHasItems: string[]; updated: string[] }> {
  const catSnap = await categoriesCollection(userId)
    .doc(categoryId)
    .withConverter(categoryConverter)
    .get();

  if (!catSnap.exists) {
    throw AppError.notFound(`Category ${categoryId} not found`);
  }

  const allCategories = await fetchAllCategories(userId);
  const byId = new Map(allCategories.map((c) => [c.id, c]));
  const categoryPath = buildCategoryNamePath(categoryId, byId);

  const updated: string[] = [];
  const skippedHasItems: string[] = [];
  const notFound: string[] = [];

  const col = transactionsCollection(userId);
  const snaps = await Promise.all(
    transactionIds.map((id) => col.doc(id).withConverter(transactionConverter).get()),
  );

  const mutators: ((batch: ReturnType<typeof db.batch>) => void)[] = [];

  for (let i = 0; i < transactionIds.length; i++) {
    const id = transactionIds[i];
    const snap = snaps[i];

    if (!snap.exists) {
      notFound.push(id);
      continue;
    }

    const txn = snap.data()!;
    if ((txn.itemCount ?? 0) > 0) {
      skippedHasItems.push(id);
      continue;
    }

    updated.push(id);
    mutators.push((batch) => {
      batch.update(col.doc(id), {
        categoryId,
        categoryPath,
        updatedAt: FieldValue.serverTimestamp(),
      });
    });
  }

  let offset = 0;
  while (offset < mutators.length) {
    const batch = db.batch();
    const end = Math.min(offset + BATCH_LIMIT, mutators.length);
    for (let idx = offset; idx < end; idx++) {
      mutators[idx](batch);
    }
    await batch.commit();
    offset = end;
  }

  return { notFound, skippedHasItems, updated };
}

export type SummaryRow = {
  groupKey: string;
  groupLabel: string;
  net: number;
  totalExpenses: number;
  totalIncome: number;
  transactionCount: number;
};

export async function getTransactionSummary({
  params,
  userId,
}: {
  params: TransactionSummaryParams;
  userId: string;
}): Promise<SummaryRow[]> {
  const col = transactionsCollection(userId).withConverter(transactionConverter);
  let query: Query<Transaction> = col;

  if (params.dateFrom) {
    query = query.where('date', '>=', params.dateFrom);
  }
  if (params.dateTo) {
    query = query.where('date', '<=', params.dateTo);
  }
  if (params.accountId) {
    query = query.where('accountId', '==', params.accountId);
  }
  if (params.status) {
    query = query.where('status', '==', params.status);
  }

  const snapshot = await query.get();
  const transactions = snapshot.docs
    .map((d) => d.data())
    .filter((t) => !t.isTransfer);

  const [allCategories, allItems] = await (async () => {
    const hasItemized = transactions.some((t) => t.itemCount > 0);
    if (!hasItemized && params.groupBy !== 'category') {
      return [[] as Category[], [] as Item[]] as const;
    }

    const itemizedTxnIds = transactions.filter((t) => t.itemCount > 0).map((t) => t.id);
    const categories = params.groupBy === 'category' ? await fetchAllCategories(userId) : [];

    let items: Item[] = [];
    if (itemizedTxnIds.length > 0) {
      const itemCol = itemsCollection(userId).withConverter(itemConverter);
      const chunks: string[][] = [];
      for (let i = 0; i < itemizedTxnIds.length; i += 30) {
        chunks.push(itemizedTxnIds.slice(i, i + 30));
      }
      const itemSnaps = await Promise.all(
        chunks.map((chunk) => itemCol.where('transactionId', 'in', chunk).get()),
      );
      items = itemSnaps.flatMap((s) => s.docs.map((d) => d.data()));
    }

    return [categories, items] as const;
  })();

  const categoryById = new Map(allCategories.map((c) => [c.id, c]));
  const itemsByTxnId = new Map<string, Item[]>();
  for (const item of allItems) {
    const list = itemsByTxnId.get(item.transactionId) ?? [];
    list.push(item);
    itemsByTxnId.set(item.transactionId, list);
  }

  const buckets = new Map<string, { expenses: number; income: number; label: string; txnCount: number }>();

  function addToBucket(key: string, label: string, amount: number) {
    const bucket = buckets.get(key) ?? { expenses: 0, income: 0, label, txnCount: 0 };
    if (amount < 0) {
      bucket.expenses += Math.abs(amount);
    } else {
      bucket.income += amount;
    }
    bucket.txnCount += 1;
    buckets.set(key, bucket);
  }

  function dateGroupKey(date: Date, groupBy: string): { key: string; label: string } {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');

    switch (groupBy) {
      case 'day':
        return { key: `${y}-${m}-${d}`, label: `${y}-${m}-${d}` };
      case 'week': {
        const dayOfWeek = date.getDay();
        const diff = date.getDate() - dayOfWeek + (dayOfWeek === 0 ? -6 : 1);
        const monday = new Date(date);
        monday.setDate(diff);
        const wy = monday.getFullYear();
        const wm = String(monday.getMonth() + 1).padStart(2, '0');
        const wd = String(monday.getDate()).padStart(2, '0');
        return { key: `${wy}-W${wm}-${wd}`, label: `Week of ${wy}-${wm}-${wd}` };
      }
      case 'month':
        return { key: `${y}-${m}`, label: `${y}-${m}` };
      default:
        return { key: `${y}-${m}-${d}`, label: `${y}-${m}-${d}` };
    }
  }

  for (const txn of transactions) {
    const hasItems = txn.itemCount > 0;
    const items = itemsByTxnId.get(txn.id) ?? [];

    if (params.groupBy === 'account') {
      addToBucket(txn.accountId, txn.accountId, txn.amount);
      continue;
    }

    if (params.groupBy === 'category') {
      if (hasItems && items.length > 0) {
        for (const item of items) {
          const catId = item.categoryId ?? 'uncategorized';
          const catName = item.categoryId
            ? (categoryById.get(item.categoryId)?.name ?? 'Unknown')
            : 'Uncategorized';
          addToBucket(catId, catName, item.amount);
        }
      } else {
        const catId = txn.categoryId ?? 'uncategorized';
        const catName = txn.categoryId
          ? (categoryById.get(txn.categoryId)?.name ?? 'Unknown')
          : 'Uncategorized';
        addToBucket(catId, catName, txn.amount);
      }
      continue;
    }

    const { key, label } = dateGroupKey(txn.date, params.groupBy);
    addToBucket(key, label, txn.amount);
  }

  const rows: SummaryRow[] = [];
  for (const [key, bucket] of buckets) {
    rows.push({
      groupKey: key,
      groupLabel: bucket.label,
      net: Math.round((bucket.income - bucket.expenses) * 100) / 100,
      totalExpenses: Math.round(bucket.expenses * 100) / 100,
      totalIncome: Math.round(bucket.income * 100) / 100,
      transactionCount: bucket.txnCount,
    });
  }

  rows.sort((a, b) => a.groupKey.localeCompare(b.groupKey));

  // Enrich account group labels with actual names
  if (params.groupBy === 'account') {
    const accountIds = [...new Set(rows.map((r) => r.groupKey))];
    const accountSnaps = await Promise.all(
      accountIds.map((id) =>
        accountsCollection(userId).doc(id).withConverter(accountConverter).get(),
      ),
    );
    const accountNames = new Map<string, string>();
    for (let i = 0; i < accountIds.length; i++) {
      const snap = accountSnaps[i];
      if (snap.exists) {
        accountNames.set(accountIds[i], snap.data()!.name);
      }
    }
    for (const row of rows) {
      row.groupLabel = accountNames.get(row.groupKey) ?? row.groupKey;
    }
  }

  return rows;
}

/** Gemini statement lines use a positive amount plus debit/credit; store debits negative and credits positive. */
export function amountFromGeminiStatementLine(raw: {
  amount: number;
  type: 'credit' | 'debit';
}): number {
  const magnitude = Math.abs(raw.amount);
  return raw.type === 'debit' ? -magnitude : magnitude;
}

export function generateDedupeHash({
  accountId,
  amount,
  date,
  description,
}: {
  accountId: string;
  amount: number;
  date: string;
  description: string;
}): string {
  const input = `${accountId}|${date}|${amount}|${description}`;
  return createHash('sha256').update(input).digest('hex');
}
