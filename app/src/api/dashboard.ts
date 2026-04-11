import { api } from './client';

export type DashboardOverview = {
  totalIncome: number;
  totalExpenses: number;
  net: number;
  transactionCount: number;
  averageTransactionAmount: number;
  draftTransactionCount: number;
  unmatchedReceiptCount: number;
};

export type SpendingByCategory = {
  categoryId: string;
  categoryName: string;
  totalIncome: number;
  totalExpenses: number;
  net: number;
  transactionCount: number;
};

export type SpendingOverTime = {
  groupKey: string;
  groupLabel: string;
  totalIncome: number;
  totalExpenses: number;
  net: number;
  transactionCount: number;
};

export type Forecast = {
  currentBalance: number;
  targetDate: string;
  daysUntilTarget: number;
  dailySpendRate: number;
  projectedSpend: number;
  projectedBalance: number;
};

export type AccountOverview = {
  accountId: string;
  accountName: string;
  totalIncome: number;
  totalExpenses: number;
  net: number;
  transactionCount: number;
};

export const dashboardApi = {
  overview(params?: { dateFrom?: string; dateTo?: string }) {
    return api.get<{ data: DashboardOverview }>('/dashboard/overview', params);
  },
  spendingByCategory(params?: { dateFrom?: string; dateTo?: string }) {
    return api.get<{ data: SpendingByCategory[] }>('/dashboard/spending-by-category', params);
  },
  spendingOverTime(params?: {
    dateFrom?: string;
    dateTo?: string;
    bucket?: string;
    accountId?: string;
    categoryId?: string;
  }) {
    return api.get<{ data: SpendingOverTime[] }>('/dashboard/spending-over-time', params);
  },
  forecast(params: { currentBalance: number; targetDate?: string }) {
    return api.get<{ data: Forecast }>('/dashboard/forecast', params as Record<string, string | number>);
  },
  accountsOverview() {
    return api.get<{ data: AccountOverview[] }>('/dashboard/accounts-overview');
  },
};
