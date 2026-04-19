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
  endPeriodBalance: number | null;
  groupKey: string;
  groupLabel: string;
  totalIncome: number;
  totalExpenses: number;
  net: number;
  transactionCount: number;
};

export type MonthEndBalance = {
  isPartial: boolean;
  monthEnd: string;
  monthLabel: string;
  monthStart: string;
  totalBalance: number | null;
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

export type NetWorthSymbolBreakdown = {
  avgBookCost: number | null;
  marketValue: number;
  quantity: number;
  symbol: string;
};

export type NetWorthSnapshot = {
  asOf: string;
  bankAndSavingsTotal: number;
  creditCardDebt: number;
  holdings: NetWorthSymbolBreakdown[];
  investmentsCashTotal: number;
  investmentsPositionsTotal: number;
  investmentsTotal: number;
  isPartial: boolean;
  total: number;
};

export type NetWorthPeriod = {
  deltaTotal: number;
  periodEnd: NetWorthSnapshot;
  periodStart: NetWorthSnapshot;
};

export const dashboardApi = {
  accountsOverview() {
    return api.get<{ data: AccountOverview[] }>('/dashboard/accounts-overview');
  },
  forecast(params: { currentBalance: number; targetDate?: string }) {
    return api.get<{ data: Forecast }>('/dashboard/forecast', params as Record<string, string | number>);
  },
  monthEndBalances(params?: { dateFrom?: string; dateTo?: string }) {
    return api.get<{ data: MonthEndBalance[] }>('/dashboard/month-end-balances', params);
  },
  netWorth(params?: { dateFrom?: string; dateTo?: string }) {
    return api.get<{ data: NetWorthPeriod }>('/dashboard/net-worth', params);
  },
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
};
