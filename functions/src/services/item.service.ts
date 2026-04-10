import { FieldValue, type Query } from 'firebase-admin/firestore';
import * as logger from 'firebase-functions/logger';
import { v4 } from 'uuid';

import { AppError } from '@src/api/errors.js';
import { db } from '@src/config/firebase.js';
import { createConverter } from '@src/converters/index.js';
import {
  type Category,
  type CreateItemRequest,
  type Item,
  type ItemFilters,
  type Transaction,
  type UpdateItemRequest,
  categoryDoc,
  itemDoc,
  transactionDoc,
} from '@src/schemas/index.js';

const categoryConverter = createConverter(categoryDoc);
const itemConverter = createConverter(itemDoc);
const transactionConverter = createConverter(transactionDoc);

const BATCH_LIMIT = 500;

function itemsCollection(userId: string) {
  return db.collection('users').doc(userId).collection('items');
}

function transactionsCollection(userId: string) {
  return db.collection('users').doc(userId).collection('transactions');
}

function categoriesCollection(userId: string) {
  return db.collection('users').doc(userId).collection('categories');
}

async function fetchAllCategories(userId: string): Promise<Category[]> {
  const snap = await categoriesCollection(userId).withConverter(categoryConverter).get();
  return snap.docs.map((d) => d.data() as Category);
}

function buildCategoryNamePath(
  categoryId: string,
  byId: Map<string, Category>,
): string[] {
  const cat = byId.get(categoryId);
  if (!cat) return [];
  return cat.path.map((pathId) => byId.get(pathId)?.name ?? 'Unknown');
}

async function recalculateTransactionItemTotals({
  transactionId,
  userId,
}: {
  transactionId: string;
  userId: string;
}): Promise<Transaction> {
  const itemsSnap = await itemsCollection(userId)
    .where('transactionId', '==', transactionId)
    .withConverter(itemConverter)
    .get();

  const items = itemsSnap.docs.map((d) => d.data());
  const itemCount = items.length;
  const itemsTotal = itemCount > 0
    ? Math.round(items.reduce((sum, item) => sum + item.amount, 0) * 100) / 100
    : null;

  const txnRef = transactionsCollection(userId).doc(transactionId);
  await txnRef.update({
    itemCount,
    itemsTotal,
    updatedAt: FieldValue.serverTimestamp(),
  });

  const updatedSnap = await txnRef.withConverter(transactionConverter).get();
  return updatedSnap.data()! as Transaction;
}

export async function getItemsByTransaction({
  transactionId,
  userId,
}: {
  transactionId: string;
  userId: string;
}): Promise<Item[]> {
  const snap = await itemsCollection(userId)
    .where('transactionId', '==', transactionId)
    .withConverter(itemConverter)
    .orderBy('createdAt', 'asc')
    .get();

  return snap.docs.map((d) => d.data() as Item);
}

export async function getItems({
  cursor,
  filters,
  limit = 50,
  userId,
}: {
  cursor?: string;
  filters?: ItemFilters;
  limit?: number;
  userId: string;
}): Promise<{ items: Item[]; nextCursor: string | null }> {
  const col = itemsCollection(userId).withConverter(itemConverter);
  let query: Query<Item> = col;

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
    query = query.where('categoryPath', 'array-contains', filters.categoryId);
  }
  if (filters?.uncategorized === true) {
    query = query.where('categoryId', '==', null);
  }

  query = query.orderBy('date', 'desc');

  if (cursor) {
    const cursorSnap = await itemsCollection(userId).doc(cursor).get();
    if (cursorSnap.exists) {
      query = query.startAfter(cursorSnap);
    }
  }

  const snapshot = await query.limit(limit + 1).get();
  let items = snapshot.docs.map((d) => d.data());
  const hasMore = items.length > limit;

  if (hasMore) {
    items = items.slice(0, limit);
  }

  return {
    items,
    nextCursor: hasMore ? items[items.length - 1]?.id ?? null : null,
  };
}

export async function createItems({
  items,
  transactionId,
  userId,
}: {
  items: CreateItemRequest[];
  transactionId: string;
  userId: string;
}): Promise<{ createdItems: Item[]; transaction: Transaction }> {
  const txnRef = transactionsCollection(userId).doc(transactionId);
  const txnSnap = await txnRef.withConverter(transactionConverter).get();

  if (!txnSnap.exists) {
    throw AppError.notFound(`Transaction ${transactionId} not found`);
  }
  const transaction = txnSnap.data()!;

  const now = FieldValue.serverTimestamp();
  const col = itemsCollection(userId);
  const createdIds: string[] = [];

  const mutators: ((batch: ReturnType<typeof db.batch>) => void)[] = [];

  for (const item of items) {
    const itemId = v4();
    createdIds.push(itemId);

    let categoryPath: string[] = [];
    if (item.categoryId) {
      const allCategories = await fetchAllCategories(userId);
      const byId = new Map(allCategories.map((c) => [c.id, c]));
      categoryPath = buildCategoryNamePath(item.categoryId, byId);
    }

    mutators.push((batch) => {
      batch.set(col.doc(itemId), {
        accountId: transaction.accountId,
        amount: item.amount,
        categoryId: item.categoryId ?? null,
        categoryPath,
        createdAt: now,
        date: transaction.date,
        description: item.description,
        quantity: item.quantity ?? null,
        receiptId: null,
        transactionId,
        unitPrice: item.unitPrice ?? null,
        updatedAt: now,
        userId,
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

  const updatedTransaction = await recalculateTransactionItemTotals({ transactionId, userId });

  const createdItems = await Promise.all(
    createdIds.map(async (id) => {
      const snap = await col.doc(id).withConverter(itemConverter).get();
      return snap.data()! as Item;
    }),
  );

  return { createdItems, transaction: updatedTransaction };
}

export async function updateItem({
  data,
  itemId,
  userId,
}: {
  data: UpdateItemRequest;
  itemId: string;
  userId: string;
}): Promise<Item> {
  const ref = itemsCollection(userId).doc(itemId);
  const snap = await ref.withConverter(itemConverter).get();

  if (!snap.exists) {
    throw AppError.notFound(`Item ${itemId} not found`);
  }
  const existing = snap.data()!;

  const updates: Record<string, unknown> = { updatedAt: FieldValue.serverTimestamp() };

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

  if (data.description !== undefined) updates.description = data.description;
  if (data.amount !== undefined) updates.amount = data.amount;
  if (data.quantity !== undefined) updates.quantity = data.quantity;
  if (data.unitPrice !== undefined) updates.unitPrice = data.unitPrice;

  await ref.update(updates);

  if (data.amount !== undefined) {
    await recalculateTransactionItemTotals({
      transactionId: existing.transactionId,
      userId,
    });
  }

  const updatedSnap = await ref.withConverter(itemConverter).get();
  return updatedSnap.data()! as Item;
}

export async function deleteItem({
  itemId,
  userId,
}: {
  itemId: string;
  userId: string;
}): Promise<Transaction> {
  const ref = itemsCollection(userId).doc(itemId);
  const snap = await ref.withConverter(itemConverter).get();

  if (!snap.exists) {
    throw AppError.notFound(`Item ${itemId} not found`);
  }
  const item = snap.data()!;

  await ref.delete();

  return recalculateTransactionItemTotals({
    transactionId: item.transactionId,
    userId,
  });
}

export async function bulkCategorizeItems({
  categoryId,
  itemIds,
  transactionId,
  userId,
}: {
  categoryId: string;
  itemIds: string[];
  transactionId: string;
  userId: string;
}): Promise<{ notFound: string[]; updated: string[] }> {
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
  const notFound: string[] = [];

  const col = itemsCollection(userId);
  const snaps = await Promise.all(
    itemIds.map((id) => col.doc(id).withConverter(itemConverter).get()),
  );

  const mutators: ((batch: ReturnType<typeof db.batch>) => void)[] = [];

  for (let i = 0; i < itemIds.length; i++) {
    const id = itemIds[i];
    const snap = snaps[i];

    if (!snap.exists) {
      notFound.push(id);
      continue;
    }

    const item = snap.data()!;
    if (item.transactionId !== transactionId) {
      logger.warn('item.service.bulkCategorizeItems.wrong_transaction', {
        actualTransactionId: item.transactionId,
        expectedTransactionId: transactionId,
        itemId: id,
      });
      notFound.push(id);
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

  return { notFound, updated };
}
