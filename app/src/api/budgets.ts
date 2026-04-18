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

export type BudgetPlannedItem = {
  id: string;
  budgetId: string;
  userId: string;
  label: string;
  amount: number;
  dueDay: number | null;
  actualSpend: number;
  createdAt: string;
  updatedAt: string;
};

export type CreateBudgetPlannedItemRequest = {
  label: string;
  amount: number;
  dueDay?: number | null;
};

export type UpdateBudgetPlannedItemRequest = Partial<CreateBudgetPlannedItemRequest>;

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
  listPlannedItems(budgetId: string) {
    return api.get<{ data: BudgetPlannedItem[] }>(`/budgets/${budgetId}/planned-items`);
  },
  createPlannedItem(budgetId: string, data: CreateBudgetPlannedItemRequest) {
    return api.post<{ data: BudgetPlannedItem }>(`/budgets/${budgetId}/planned-items`, data);
  },
  updatePlannedItem(budgetId: string, itemId: string, data: UpdateBudgetPlannedItemRequest) {
    return api.patch<{ data: BudgetPlannedItem }>(
      `/budgets/${budgetId}/planned-items/${itemId}`,
      data,
    );
  },
  deletePlannedItem(budgetId: string, itemId: string) {
    return api.delete<{ data: { deleted: boolean } }>(
      `/budgets/${budgetId}/planned-items/${itemId}`,
    );
  },
};
