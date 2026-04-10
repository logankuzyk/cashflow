import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import * as logger from 'firebase-functions/logger';
import { v4 } from 'uuid';

import { AppError } from '@src/api/errors.js';
import { db } from '@src/config/firebase.js';
import { createConverter } from '@src/converters/index.js';
import {
  budgetDoc,
  budgetResponse,
  categoryDoc,
  createBudgetRequest,
  itemDoc,
  transactionDoc,
  updateBudgetRequest,
  type Budget,
  type BudgetResponse,
  type Category,
  type CreateBudgetRequest,
  type Item,
  type Transaction,
  type UpdateBudgetRequest,
} from '@src/schemas/index.js';

const budgetConverter = createConverter(budgetDoc);
const categoryConverter = createConverter(categoryDoc);
const itemConverter = createConverter(itemDoc);
const transactionConverter = createConverter(transactionDoc);

const firestoreInLimit = 30;

export type BudgetSpendingHistoryRow = {
  end: Date;
  spend: number;
  start: Date;
};

export type BudgetDetailResponse = BudgetResponse & {
  spendingHistory: BudgetSpendingHistoryRow[];
};

export type BudgetReport = {
  budgets: BudgetResponse[];
  totals: {
    budgetedAmount: number;
    onTrackCount: number;
    projectedTotal: number;
    totalActual: number;
  };
  unbudgetedSpend: number;
};

function budgetCollection(userId: string) {
  return db.collection(`users/${userId}/budgets`).withConverter(budgetConverter);
}

function categoryCollection(userId: string) {
  return db.collection(`users/${userId}/categories`).withConverter(categoryConverter);
}

function itemCollection(userId: string) {
  return db.collection(`users/${userId}/items`).withConverter(itemConverter);
}

function transactionCollection(userId: string) {
  return db.collection(`users/${userId}/transactions`).withConverter(transactionConverter);
}

function chunkIds(ids: string[], size: number): string[][] {
  const chunks: string[][] = [];
  for (let offset = 0; offset < ids.length; offset += size) {
    chunks.push(ids.slice(offset, offset + size));
  }
  return chunks;
}

function endOfDayLocal(input: Date): Date {
  const end = new Date(input);
  end.setHours(23, 59, 59, 999);
  return end;
}

function inclusiveCalendarDays(startInput: Date, endInput: Date): number {
  const start = new Date(
    startInput.getFullYear(),
    startInput.getMonth(),
    startInput.getDate(),
  );
  const end = new Date(endInput.getFullYear(), endInput.getMonth(), endInput.getDate());
  return Math.floor((end.getTime() - start.getTime()) / 86_400_000) + 1;
}

function startOfDayLocal(input: Date): Date {
  const start = new Date(input);
  start.setHours(0, 0, 0, 0);
  return start;
}

function spendMagnitude(total: number): number {
  return Math.abs(total);
}

export function getPeriodBounds({
  period,
  referenceDate,
}: {
  period: Budget['period'];
  referenceDate: Date;
}): { end: Date; start: Date } {
  const ref = new Date(referenceDate);

  if (period === 'monthly') {
    const end = endOfDayLocal(new Date(ref.getFullYear(), ref.getMonth() + 1, 0));
    const start = startOfDayLocal(new Date(ref.getFullYear(), ref.getMonth(), 1));
    return { end, start };
  }

  if (period === 'weekly') {
    const day = ref.getDay();
    const daysSinceMonday = (day + 6) % 7;
    const start = startOfDayLocal(new Date(ref));
    start.setDate(start.getDate() - daysSinceMonday);
    const end = endOfDayLocal(new Date(start));
    end.setDate(end.getDate() + 6);
    return { end, start };
  }

  const end = endOfDayLocal(new Date(ref.getFullYear(), 11, 31));
  const start = startOfDayLocal(new Date(ref.getFullYear(), 0, 1));
  return { end, start };
}

async function fetchUserCategories({ userId }: { userId: string }): Promise<Category[]> {
  const snapshot = await categoryCollection(userId).get();
  return snapshot.docs.map((doc) => doc.data() as Category);
}

function collectDescendantCategoryIds({
  categories,
  rootCategoryId,
}: {
  categories: Category[];
  rootCategoryId: string;
}): string[] {
  const byParent = new Map<string | null, Category[]>();
  for (const category of categories) {
    const { parentId } = category;
    const list = byParent.get(parentId) ?? [];
    list.push(category);
    byParent.set(parentId, list);
  }

  const ids = new Set<string>();
  const walk = (id: string) => {
    ids.add(id);
    const children = byParent.get(id) ?? [];
    for (const child of children) {
      walk(child.id);
    }
  };

  walk(rootCategoryId);
  return [...ids];
}

function requireCategory({
  categories,
  categoryId,
}: {
  categories: Category[];
  categoryId: string;
}): Category {
  const category = categories.find((entry) => entry.id === categoryId);
  if (!category) {
    throw AppError.notFound(`Category not found: ${categoryId}`);
  }
  return category;
}

export async function computeCategorySpend({
  categoryId,
  dateFrom,
  dateTo,
  userId,
}: {
  categoryId: string;
  dateFrom: Date;
  dateTo: Date;
  userId: string;
}): Promise<number> {
  const categories = await fetchUserCategories({ userId });
  requireCategory({ categories, categoryId });
  const descendantIds = collectDescendantCategoryIds({ categories, rootCategoryId: categoryId });
  const fromTs = Timestamp.fromDate(startOfDayLocal(dateFrom));
  const toTs = Timestamp.fromDate(endOfDayLocal(dateTo));

  let rawTotal = 0;
  const idChunks = chunkIds(descendantIds, firestoreInLimit);

  const itemTasks = idChunks.map(async (chunk) => {
    const snapshot = await itemCollection(userId)
      .where('categoryId', 'in', chunk)
      .where('date', '>=', fromTs)
      .where('date', '<=', toTs)
      .get();
    let partial = 0;
    for (const doc of snapshot.docs) {
      partial += doc.data().amount;
    }
    return partial;
  });

  const transactionTasks = idChunks.map(async (chunk) => {
    const snapshot = await transactionCollection(userId)
      .where('categoryId', 'in', chunk)
      .where('date', '>=', fromTs)
      .where('date', '<=', toTs)
      .where('itemCount', '==', 0)
      .get();
    let partial = 0;
    for (const doc of snapshot.docs) {
      partial += doc.data().amount;
    }
    return partial;
  });

  const partials = await Promise.all([...itemTasks, ...transactionTasks]);
  rawTotal = partials.reduce((acc, value) => acc + value, 0);
  return spendMagnitude(rawTotal);
}

async function assertNoDuplicateBudget({
  budgetIdToExclude,
  categoryId,
  period,
  userId,
}: {
  budgetIdToExclude?: string;
  categoryId: string;
  period: Budget['period'];
  userId: string;
}): Promise<void> {
  const snapshot = await budgetCollection(userId)
    .where('categoryId', '==', categoryId)
    .where('period', '==', period)
    .get();
  const hasOther = snapshot.docs.some((doc) => doc.id !== budgetIdToExclude);
  if (hasOther) {
    throw AppError.conflict('A budget already exists for this category and period', {
      categoryId,
      period,
    });
  }
}

type BudgetStats = {
  currentSpend: number;
  dailyRate?: number;
  onTrack: boolean;
  percentUsed: number;
  projectedTotal?: number;
  remaining: number;
};

async function computeBudgetStats({
  amount,
  categoryId,
  period,
  referenceDate,
  userId,
}: {
  amount: number;
  categoryId: string;
  period: Budget['period'];
  referenceDate: Date;
  userId: string;
}): Promise<BudgetStats> {
  const { end, start } = getPeriodBounds({ period, referenceDate });
  const currentSpend = await computeCategorySpend({
    categoryId,
    dateFrom: start,
    dateTo: end,
    userId,
  });

  const remaining = amount - currentSpend;
  const percentUsed = amount > 0 ? (currentSpend / amount) * 100 : 0;
  const today = startOfDayLocal(referenceDate);
  const periodEndDay = startOfDayLocal(end);
  const effectiveEndDay = periodEndDay < today ? periodEndDay : today;
  const elapsedDays = Math.max(1, inclusiveCalendarDays(startOfDayLocal(start), effectiveEndDay));
  const totalDays = Math.max(1, inclusiveCalendarDays(startOfDayLocal(start), periodEndDay));
  const dailyRate = currentSpend / elapsedDays;
  const projectedTotal = dailyRate * totalDays;
  const isOnTrack = projectedTotal <= amount;

  return {
    currentSpend,
    dailyRate,
    onTrack: isOnTrack,
    percentUsed,
    projectedTotal,
    remaining,
  };
}

async function toBudgetResponse({
  budget,
  categories,
  userId,
}: {
  budget: Budget;
  categories: Category[];
  userId: string;
}): Promise<BudgetResponse> {
  const category = requireCategory({ categories, categoryId: budget.categoryId });
  const stats = await computeBudgetStats({
    amount: budget.amount,
    categoryId: budget.categoryId,
    period: budget.period,
    referenceDate: new Date(),
    userId,
  });

  return budgetResponse.parse({
    ...budget,
    categoryName: category.name,
    categoryPath: category.path,
    ...stats,
  });
}

function buildBudgetedCategoryUnion({
  budgets,
  categories,
}: {
  budgets: Budget[];
  categories: Category[];
}): Set<string> {
  const union = new Set<string>();
  for (const budget of budgets) {
    const ids = collectDescendantCategoryIds({
      categories,
      rootCategoryId: budget.categoryId,
    });
    for (const id of ids) {
      union.add(id);
    }
  }
  return union;
}

async function computeUnbudgetedSpend({
  budgetedCategoryIds,
  dateFrom,
  dateTo,
  userId,
}: {
  budgetedCategoryIds: Set<string>;
  dateFrom: Date;
  dateTo: Date;
  userId: string;
}): Promise<number> {
  const fromTs = Timestamp.fromDate(startOfDayLocal(dateFrom));
  const toTs = Timestamp.fromDate(endOfDayLocal(dateTo));

  const [itemSnapshot, transactionSnapshot] = await Promise.all([
    itemCollection(userId).where('date', '>=', fromTs).where('date', '<=', toTs).get(),
    transactionCollection(userId)
      .where('date', '>=', fromTs)
      .where('date', '<=', toTs)
      .where('itemCount', '==', 0)
      .get(),
  ]);

  let raw = 0;
  for (const doc of itemSnapshot.docs) {
    const item = doc.data() as Item;
    if (
      item.categoryId === null ||
      item.categoryId === undefined ||
      !budgetedCategoryIds.has(item.categoryId)
    ) {
      raw += item.amount;
    }
  }
  for (const doc of transactionSnapshot.docs) {
    const transaction = doc.data() as Transaction;
    if (
      transaction.categoryId === null ||
      transaction.categoryId === undefined ||
      !budgetedCategoryIds.has(transaction.categoryId)
    ) {
      raw += transaction.amount;
    }
  }
  return spendMagnitude(raw);
}

export async function createBudget({
  data,
  userId,
}: {
  data: CreateBudgetRequest;
  userId: string;
}): Promise<BudgetResponse> {
  const parsed = createBudgetRequest.parse(data);
  const categories = await fetchUserCategories({ userId });
  requireCategory({ categories, categoryId: parsed.categoryId });
  await assertNoDuplicateBudget({
    categoryId: parsed.categoryId,
    period: parsed.period,
    userId,
  });

  const budgetId = v4();
  const writeRef = db.collection(`users/${userId}/budgets`).doc(budgetId);
  await writeRef.set({
    amount: parsed.amount,
    categoryId: parsed.categoryId,
    createdAt: FieldValue.serverTimestamp(),
    period: parsed.period,
    startDate: Timestamp.fromDate(new Date(parsed.startDate)),
    updatedAt: FieldValue.serverTimestamp(),
    userId,
  });

  const docRef = budgetCollection(userId).doc(budgetId);
  const created = (await docRef.get()).data() as Budget | undefined;
  if (!created) {
    throw AppError.internal('Failed to read budget after create');
  }

  logger.info('budget created', { budgetId, userId });
  return toBudgetResponse({ budget: created, categories, userId });
}

export async function deleteBudget({
  budgetId,
  userId,
}: {
  budgetId: string;
  userId: string;
}): Promise<void> {
  const docRef = budgetCollection(userId).doc(budgetId);
  const snapshot = await docRef.get();
  if (!snapshot.exists) {
    throw AppError.notFound(`Budget not found: ${budgetId}`);
  }
  await docRef.delete();
  logger.info('budget deleted', { budgetId, userId });
}

export async function getBudgetById({
  budgetId,
  userId,
}: {
  budgetId: string;
  userId: string;
}): Promise<BudgetDetailResponse> {
  const snapshot = await budgetCollection(userId).doc(budgetId).get();
  if (!snapshot.exists) {
    throw AppError.notFound(`Budget not found: ${budgetId}`);
  }
  const budget = snapshot.data() as Budget | undefined;
  if (!budget) {
    throw AppError.notFound(`Budget not found: ${budgetId}`);
  }

  const categories = await fetchUserCategories({ userId });
  const base = await toBudgetResponse({ budget, categories, userId });

  const periodStarts: Date[] = [];
  let cursor = new Date();
  for (let index = 0; index < 6; index += 1) {
    const { start } = getPeriodBounds({ period: budget.period, referenceDate: cursor });
    periodStarts.push(start);
    cursor = new Date(start.getTime() - 86_400_000);
  }
  periodStarts.reverse();

  const spendingHistory = await Promise.all(
    periodStarts.map(async (start) => {
      const { end, start: periodStart } = getPeriodBounds({
        period: budget.period,
        referenceDate: start,
      });
      const spend = await computeCategorySpend({
        categoryId: budget.categoryId,
        dateFrom: periodStart,
        dateTo: end,
        userId,
      });
      return { end, spend, start: periodStart };
    }),
  );

  return { ...base, spendingHistory };
}

export async function getBudgetReport({ userId }: { userId: string }): Promise<BudgetReport> {
  const [budgetSnapshot, categories] = await Promise.all([
    budgetCollection(userId).get(),
    fetchUserCategories({ userId }),
  ]);
  const budgets = budgetSnapshot.docs.map((doc) => doc.data() as Budget);
  const rows = await Promise.all(
    budgets.map((budget) => toBudgetResponse({ budget, categories, userId })),
  );

  const budgetedCategoryIds = buildBudgetedCategoryUnion({ budgets, categories });
  const reportBounds = getPeriodBounds({ period: 'monthly', referenceDate: new Date() });
  const unbudgetedSpend = await computeUnbudgetedSpend({
    budgetedCategoryIds,
    dateFrom: reportBounds.start,
    dateTo: reportBounds.end,
    userId,
  });

  const totals = rows.reduce(
    (acc, row) => ({
      budgetedAmount: acc.budgetedAmount + row.amount,
      onTrackCount: acc.onTrackCount + (row.onTrack ? 1 : 0),
      projectedTotal: acc.projectedTotal + (row.projectedTotal ?? 0),
      totalActual: acc.totalActual + row.currentSpend,
    }),
    { budgetedAmount: 0, onTrackCount: 0, projectedTotal: 0, totalActual: 0 },
  );

  return { budgets: rows, totals, unbudgetedSpend };
}

export async function getBudgets({ userId }: { userId: string }): Promise<BudgetResponse[]> {
  const [budgetSnapshot, categories] = await Promise.all([
    budgetCollection(userId).get(),
    fetchUserCategories({ userId }),
  ]);
  const budgets = budgetSnapshot.docs.map((doc) => doc.data() as Budget);
  return Promise.all(budgets.map((budget) => toBudgetResponse({ budget, categories, userId })));
}

export async function updateBudget({
  budgetId,
  data,
  userId,
}: {
  budgetId: string;
  data: UpdateBudgetRequest;
  userId: string;
}): Promise<BudgetResponse> {
  const docRef = budgetCollection(userId).doc(budgetId);
  const snapshot = await docRef.get();
  if (!snapshot.exists) {
    throw AppError.notFound(`Budget not found: ${budgetId}`);
  }
  const existing = snapshot.data() as Budget | undefined;
  if (!existing) {
    throw AppError.notFound(`Budget not found: ${budgetId}`);
  }

  const parsed = updateBudgetRequest.parse(data);
  const categories = await fetchUserCategories({ userId });
  const nextCategoryId = parsed.categoryId ?? existing.categoryId;
  const nextPeriod = parsed.period ?? existing.period;
  requireCategory({ categories, categoryId: nextCategoryId });
  await assertNoDuplicateBudget({
    budgetIdToExclude: budgetId,
    categoryId: nextCategoryId,
    period: nextPeriod,
    userId,
  });

  const patch: Record<string, unknown> = {
    updatedAt: FieldValue.serverTimestamp(),
  };
  if (parsed.amount !== undefined) {
    patch.amount = parsed.amount;
  }
  if (parsed.categoryId !== undefined) {
    patch.categoryId = parsed.categoryId;
  }
  if (parsed.period !== undefined) {
    patch.period = parsed.period;
  }
  if (parsed.startDate !== undefined) {
    patch.startDate = Timestamp.fromDate(new Date(parsed.startDate));
  }

  await docRef.update(patch);
  const updated = (await docRef.get()).data() as Budget | undefined;
  if (!updated) {
    throw AppError.internal('Failed to read budget after update');
  }

  return toBudgetResponse({ budget: updated, categories, userId });
}
