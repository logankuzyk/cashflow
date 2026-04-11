import { api } from './client';

export type BudgetPeriod = 'monthly' | 'weekly' | 'yearly';

export type Budget = {
  id: string;
  categoryId: string;
  amount: number;
  period: BudgetPeriod;
  startDate: string;
  userId: string;
  createdAt: string;
  updatedAt: string;
  categoryName: string;
  categoryPath: string[];
  currentSpend: number;
  dailyRate?: number;
  onTrack: boolean;
  percentUsed: number;
  projectedTotal?: number;
  remaining: number;
};

export type BudgetDetail = Budget & {
  spendingHistory: Array<{
    start: string;
    end: string;
    spend: number;
  }>;
};

export type BudgetReport = {
  budgets: Budget[];
  totals: {
    budgetedAmount: number;
    totalActual: number;
    projectedTotal: number;
    onTrackCount: number;
  };
  unbudgetedSpend: number;
};

export type CreateBudgetRequest = {
  categoryId: string;
  amount: number;
  period: BudgetPeriod;
  startDate: string;
};

export type UpdateBudgetRequest = Partial<CreateBudgetRequest>;

export const budgetsApi = {
  list() {
    return api.get<{ data: Budget[] }>('/budgets');
  },
  get(id: string) {
    return api.get<{ data: BudgetDetail }>(`/budgets/${id}`);
  },
  report() {
    return api.get<{ data: BudgetReport }>('/budgets/report');
  },
  create(data: CreateBudgetRequest) {
    return api.post<{ data: Budget }>('/budgets', data);
  },
  update(id: string, data: UpdateBudgetRequest) {
    return api.patch<{ data: Budget }>(`/budgets/${id}`, data);
  },
  delete(id: string) {
    return api.delete<{ data: { deleted: boolean } }>(`/budgets/${id}`);
  },
};
