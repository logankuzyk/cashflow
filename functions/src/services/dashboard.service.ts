import { type Query } from 'firebase-admin/firestore';

import { db } from '@src/config/firebase.js';
import { createConverter } from '@src/converters/index.js';
import { accountDoc, statementDoc, transactionDoc, type Transaction } from '@src/schemas/index.js';
import { getItems } from '@src/services/item.service.js';
import { getTransactionSummary, type SummaryRow } from '@src/services/transaction.service.js';

const accountConverter = createConverter(accountDoc);
const statementConverter = createConverter(statementDoc);
const transactionConverter = createConverter(transactionDoc);

function accountsCollection(userId: string) {
  return db.collection('users').doc(userId).collection('accounts');
}

function statementsCollection(userId: string) {
  return db.collection('users').doc(userId).collection('statements');
}

function transactionsCollection(userId: string) {
  return db.collection('users').doc(userId).collection('transactions');
}

export type SpendingOverTimeRow = SummaryRow & { endPeriodBalance: number | null };

function dateGroupKey(date: Date, groupBy: string): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');

  switch (groupBy) {
    case 'day':
      return `${y}-${m}-${d}`;
    case 'week': {
      const dayOfWeek = date.getDay();
      const diff = date.getDate() - dayOfWeek + (dayOfWeek === 0 ? -6 : 1);
      const monday = new Date(date);
      monday.setDate(diff);
      const wy = monday.getFullYear();
      const wm = String(monday.getMonth() + 1).padStart(2, '0');
      const wd = String(monday.getDate()).padStart(2, '0');
      return `${wy}-W${wm}-${wd}`;
    }
    case 'month':
      return `${y}-${m}`;
    default:
      return `${y}-${m}-${d}`;
  }
}

/**
 * Sum of latest known closing balances per account from statements with periodEnd strictly before `before`.
 */
export async function getBaselineTotalBalanceBeforeDate({
  before,
  userId,
}: {
  before: Date;
  userId: string;
}): Promise<number | null> {
  const [accountSnap, statementSnap] = await Promise.all([
    accountsCollection(userId).withConverter(accountConverter).get(),
    statementsCollection(userId).withConverter(statementConverter).get(),
  ]);

  const accountIds = accountSnap.docs
    .map((d) => d.data())
    .filter((a) => a.isDeleted !== true)
    .map((a) => a.id);

  if (accountIds.length === 0) {
    return null;
  }

  const statements = statementSnap.docs
    .map((d) => d.data())
    .filter(
      (s) =>
        s.status === 'processed' &&
        s.closingBalance !== null &&
        s.closingBalance !== undefined &&
        s.periodEnd !== null &&
        s.periodEnd !== undefined &&
        s.periodEnd < before,
    );

  let total = 0;
  let missing = false;
  for (const accountId of accountIds) {
    const candidates = statements
      .filter((s) => s.accountId === accountId)
      .sort((a, b) => b.periodEnd!.getTime() - a.periodEnd!.getTime());
    const latest = candidates[0];
    const closingBal = latest?.closingBalance;
    if (closingBal === null || closingBal === undefined) {
      missing = true;
      break;
    }
    total += closingBal;
  }

  if (missing) {
    return null;
  }
  return Math.round(total * 100) / 100;
}

export async function enrichSpendingOverTimeWithBalances({
  accountId,
  dateFrom,
  dateTo,
  groupBy,
  summary,
  userId,
}: {
  accountId?: string;
  dateFrom: Date;
  dateTo: Date;
  groupBy: 'day' | 'month' | 'week';
  summary: SummaryRow[];
  userId: string;
}): Promise<SpendingOverTimeRow[]> {
  const baseline = await getBaselineTotalBalanceBeforeDate({ before: dateFrom, userId });
  if (baseline === null || baseline === undefined) {
    return summary.map((row) => ({ ...row, endPeriodBalance: null }));
  }

  let query: Query<Transaction> = transactionsCollection(userId)
    .withConverter(transactionConverter)
    .where('date', '>=', dateFrom)
    .where('date', '<=', dateTo);
  if (accountId) {
    query = query.where('accountId', '==', accountId);
  }
  const txnSnap = await query.get();
  const txns = txnSnap.docs
    .map((d) => d.data())
    .filter((t) => !t.isTransfer);

  const sumsByKey = new Map<string, number>();
  for (const txn of txns) {
    const key = dateGroupKey(txn.date, groupBy);
    sumsByKey.set(key, (sumsByKey.get(key) ?? 0) + txn.amount);
  }

  const sortedRows = [...summary].sort((a, b) => a.groupKey.localeCompare(b.groupKey));
  let cumulative = 0;
  const balanceByKey = new Map<string, number>();
  for (const row of sortedRows) {
    cumulative += sumsByKey.get(row.groupKey) ?? 0;
    balanceByKey.set(row.groupKey, Math.round((baseline + cumulative) * 100) / 100);
  }

  return summary.map((row) => ({
    ...row,
    endPeriodBalance: balanceByKey.get(row.groupKey) ?? null,
  }));
}

export type MonthEndBalanceRow = {
  isPartial: boolean;
  monthEnd: string;
  monthLabel: string;
  monthStart: string;
  totalBalance: number | null;
};

export async function getMonthEndBalanceSeries({
  dateFrom,
  dateTo,
  userId,
}: {
  dateFrom: Date;
  dateTo: Date;
  userId: string;
}): Promise<MonthEndBalanceRow[]> {
  const [accountSnap, statementSnap] = await Promise.all([
    accountsCollection(userId).withConverter(accountConverter).get(),
    statementsCollection(userId).withConverter(statementConverter).get(),
  ]);

  const accountIds = accountSnap.docs
    .map((d) => d.data())
    .filter((a) => a.isDeleted !== true)
    .map((a) => a.id);

  const processedStatements = statementSnap.docs
    .map((d) => d.data())
    .filter(
      (s) =>
        s.status === 'processed' &&
        s.closingBalance !== null &&
        s.closingBalance !== undefined &&
        s.periodEnd !== null &&
        s.periodEnd !== undefined,
    );

  const rows: MonthEndBalanceRow[] = [];
  let y = dateFrom.getFullYear();
  let mo = dateFrom.getMonth();
  const endY = dateTo.getFullYear();
  const endM = dateTo.getMonth();

  while (y < endY || (y === endY && mo <= endM)) {
    const monthStart = new Date(y, mo, 1);
    const monthEnd = new Date(y, mo + 1, 0, 23, 59, 59, 999);
    const monthStartStr = monthStart.toISOString().split('T')[0];
    const monthEndStr = monthEnd.toISOString().split('T')[0];
    const monthLabel = monthStart.toLocaleDateString('en-CA', {
      month: 'long',
      year: 'numeric',
    });

    let total = 0;
    let isPartial = false;
    for (const accId of accountIds) {
      const candidates = processedStatements
        .filter((s) => s.accountId === accId && s.periodEnd! <= monthEnd)
        .sort((a, b) => b.periodEnd!.getTime() - a.periodEnd!.getTime());
      const latest = candidates[0];
      const closingBal = latest?.closingBalance;
      if (closingBal === null || closingBal === undefined) {
        isPartial = true;
        continue;
      }
      total += closingBal;
    }

    rows.push({
      isPartial,
      monthEnd: monthEndStr,
      monthLabel,
      monthStart: monthStartStr,
      totalBalance:
        accountIds.length === 0
          ? null
          : isPartial
            ? null
            : Math.round(total * 100) / 100,
    });

    mo += 1;
    if (mo > 11) {
      mo = 0;
      y += 1;
    }
  }

  return rows;
}

export async function getSpendingOverTimeForDashboard({
  accountId,
  categoryId,
  dateFrom,
  dateTo,
  groupBy,
  userId,
}: {
  accountId?: string;
  categoryId?: string;
  dateFrom: Date;
  dateTo: Date;
  groupBy: 'day' | 'month' | 'week';
  userId: string;
}): Promise<SpendingOverTimeRow[]> {
  const summary = await getTransactionSummary({
    params: {
      accountId,
      dateFrom,
      dateTo,
      groupBy,
    },
    userId,
  });

  if (categoryId) {
    const itemResult = await getItems({
      filters: { categoryId, dateFrom, dateTo },
      limit: 10_000,
      userId,
    });
    const itemTotal = itemResult.items.reduce((s, i) => s + Math.abs(i.amount), 0);
    return [
      {
        endPeriodBalance: null,
        groupKey: categoryId,
        groupLabel: categoryId,
        net: -itemTotal,
        totalExpenses: Math.round(itemTotal * 100) / 100,
        totalIncome: 0,
        transactionCount: itemResult.items.length,
      },
    ];
  }

  return enrichSpendingOverTimeWithBalances({
    accountId,
    dateFrom,
    dateTo,
    groupBy,
    summary,
    userId,
  });
}
