import { Router } from 'express';

import { type AuthenticatedRequest } from '@src/api/middleware/auth.js';
import { validate } from '@src/api/middleware/validate.js';
import {
  type DashboardSpendingOverTimeQuery,
  dashboardSpendingOverTimeQuery,
  dateRangeParams,
} from '@src/schemas/index.js';
import { getBudgets, getPeriodBounds } from '@src/services/budget.service.js';
import {
  getMonthEndBalanceSeries,
  getSpendingOverTimeForDashboard,
} from '@src/services/dashboard.service.js';
import { getNetWorthForPeriod } from '@src/services/netWorth.service.js';
import { getTransactions, getTransactionSummary } from '@src/services/transaction.service.js';

const dashboardRouter = Router();

function defaultMonthRange(): { dateFrom: Date; dateTo: Date } {
  const now = new Date();
  const dateFrom = new Date(now.getFullYear(), now.getMonth(), 1);
  const dateTo = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
  return { dateFrom, dateTo };
}

dashboardRouter.get('/overview', validate(dateRangeParams, 'query'), async (req, res, next) => {
  try {
    const { userId } = req as AuthenticatedRequest;
    const { dateFrom: qFrom, dateTo: qTo } = req.query as Record<string, unknown>;
    const defaults = defaultMonthRange();
    const dateFrom = (qFrom as Date | undefined) ?? defaults.dateFrom;
    const dateTo = (qTo as Date | undefined) ?? defaults.dateTo;

    const { nextCursor: _, transactions } = await getTransactions({
      filters: { dateFrom, dateTo },
      limit: 10_000,
      userId,
    });

    let totalIncome = 0;
    let totalExpenses = 0;
    let draftTransactionCount = 0;

    for (const txn of transactions) {
      if (txn.isTransfer) {
        continue;
      }
      if (txn.amount >= 0) {
        totalIncome += txn.amount;
      } else {
        totalExpenses += Math.abs(txn.amount);
      }
      if (txn.status === 'draft') {
        draftTransactionCount += 1;
      }
    }

    totalIncome = Math.round(totalIncome * 100) / 100;
    totalExpenses = Math.round(totalExpenses * 100) / 100;
    const net = Math.round((totalIncome - totalExpenses) * 100) / 100;
    const transactionCount = transactions.length;
    const averageTransactionAmount =
      transactionCount > 0
        ? Math.round((transactions.reduce((s, t) => s + Math.abs(t.amount), 0) / transactionCount) * 100) / 100
        : 0;

    const unmatchedReceiptCount = 0;

    const overview = {
      averageTransactionAmount,
      draftTransactionCount,
      net,
      totalExpenses,
      totalIncome,
      transactionCount,
      unmatchedReceiptCount,
    };

    res.json({ data: overview });
  } catch (error) {
    next(error);
  }
});

dashboardRouter.get(
  '/spending-by-category',
  validate(dateRangeParams, 'query'),
  async (req, res, next) => {
    try {
      const { userId } = req as AuthenticatedRequest;
      const { dateFrom: qFrom, dateTo: qTo } = req.query as Record<string, unknown>;
      const defaults = defaultMonthRange();
      const dateFrom = (qFrom as Date | undefined) ?? defaults.dateFrom;
      const dateTo = (qTo as Date | undefined) ?? defaults.dateTo;

      const summary = await getTransactionSummary({
        params: { dateFrom, dateTo, groupBy: 'category' },
        userId,
      });

      const tree = summary.map((row) => ({
        categoryId: row.groupKey,
        categoryName: row.groupLabel,
        net: row.net,
        totalExpenses: row.totalExpenses,
        totalIncome: row.totalIncome,
        transactionCount: row.transactionCount,
      }));

      res.json({ data: tree });
    } catch (error) {
      next(error);
    }
  },
);

dashboardRouter.get(
  '/spending-over-time',
  validate(dashboardSpendingOverTimeQuery, 'query'),
  async (req, res, next) => {
    try {
      const { userId } = req as AuthenticatedRequest;
      const {
        accountId,
        bucket,
        categoryId,
        dateFrom: qFrom,
        dateTo: qTo,
      } = req.query as unknown as DashboardSpendingOverTimeQuery;
      const defaults = defaultMonthRange();
      const dateFrom = (qFrom as Date | undefined) ?? defaults.dateFrom;
      const dateTo = (qTo as Date | undefined) ?? defaults.dateTo;

      const groupBy = (bucket as string | undefined) ?? 'day';

      const series = await getSpendingOverTimeForDashboard({
        accountId: accountId as string | undefined,
        categoryId: categoryId as string | undefined,
        dateFrom,
        dateTo,
        groupBy: groupBy as 'day' | 'month' | 'week',
        userId,
      });

      res.json({ data: series });
    } catch (error) {
      next(error);
    }
  },
);

dashboardRouter.get(
  '/month-end-balances',
  validate(dateRangeParams, 'query'),
  async (req, res, next) => {
    try {
      const { userId } = req as AuthenticatedRequest;
      const { dateFrom: qFrom, dateTo: qTo } = req.query as Record<string, unknown>;
      const defaults = defaultMonthRange();
      const dateFrom = (qFrom as Date | undefined) ?? defaults.dateFrom;
      const dateTo = (qTo as Date | undefined) ?? defaults.dateTo;

      const series = await getMonthEndBalanceSeries({ dateFrom, dateTo, userId });
      res.json({ data: series });
    } catch (error) {
      next(error);
    }
  },
);

dashboardRouter.get('/net-worth', validate(dateRangeParams, 'query'), async (req, res, next) => {
  try {
    const { userId } = req as AuthenticatedRequest;
    const { dateFrom: qFrom, dateTo: qTo } = req.query as Record<string, unknown>;
    const defaults = defaultMonthRange();
    const dateFrom = (qFrom as Date | undefined) ?? defaults.dateFrom;
    const dateTo = (qTo as Date | undefined) ?? defaults.dateTo;

    const data = await getNetWorthForPeriod({ dateFrom, dateTo, userId });
    res.json({ data });
  } catch (error) {
    next(error);
  }
});

dashboardRouter.get('/forecast', async (req, res, next) => {
  try {
    const { userId } = req as AuthenticatedRequest;
    const { currentBalance, targetDate } = req.query as Record<string, unknown>;

    const balance = Number(currentBalance);
    const target = targetDate ? new Date(targetDate as string) : new Date();

    const budgets = await getBudgets({ userId });
    const now = new Date();
    const daysUntilTarget = Math.max(
      1,
      Math.ceil((target.getTime() - now.getTime()) / 86_400_000),
    );

    const { start: monthStart } = getPeriodBounds({ period: 'monthly', referenceDate: now });
    const elapsedDays = Math.max(
      1,
      Math.ceil((now.getTime() - monthStart.getTime()) / 86_400_000),
    );

    const totalMonthlyBudgeted = budgets
      .filter((b) => b.period === 'monthly')
      .reduce((s, b) => s + b.currentSpend, 0);
    const dailySpendRate = totalMonthlyBudgeted / elapsedDays;
    const projectedSpend = Math.round(dailySpendRate * daysUntilTarget * 100) / 100;
    const projectedBalance = Math.round((balance - projectedSpend) * 100) / 100;

    res.json({
      data: {
        currentBalance: balance,
        dailySpendRate: Math.round(dailySpendRate * 100) / 100,
        daysUntilTarget,
        projectedBalance,
        projectedSpend,
        targetDate: target.toISOString(),
      },
    });
  } catch (error) {
    next(error);
  }
});

dashboardRouter.get('/accounts-overview', async (req, res, next) => {
  try {
    const { userId } = req as AuthenticatedRequest;
    const defaults = defaultMonthRange();

    const summary = await getTransactionSummary({
      params: { dateFrom: defaults.dateFrom, dateTo: defaults.dateTo, groupBy: 'account' },
      userId,
    });

    const accounts = summary.map((row) => ({
      accountId: row.groupKey,
      accountName: row.groupLabel,
      net: row.net,
      totalExpenses: row.totalExpenses,
      totalIncome: row.totalIncome,
      transactionCount: row.transactionCount,
    }));

    res.json({ data: accounts });
  } catch (error) {
    next(error);
  }
});

export { dashboardRouter };
