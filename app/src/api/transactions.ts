import { api } from './client';

export type TransactionStatus = 'confirmed' | 'draft';

export type Transaction = {
  id: string;
  accountId: string;
  categoryId: string | null;
  receiptId: string | null;
  statementId: string | null;
  userId: string;
  amount: number;
  categoryPath: string[];
  createdAt: string;
  date: string;
  dedupeHash: string;
  description: string;
  itemCount: number;
  itemsTotal: number | null;
  merchant: string;
  notes: string;
  rawAmount: number;
  status: TransactionStatus;
  updatedAt: string;
};

export type TransactionListItem = Transaction & {
  accountName?: string;
  categoryName?: string | null;
  isListTransferAggregate?: boolean;
  receiptStatus?: string | null;
};

export type TransactionDetail = Transaction & {
  accountName?: string;
  amountDiscrepancy?: number | null;
  categoryName?: string | null;
  itemsCategorized?: number;
  receiptStatus?: string | null;
  statementFileName?: string;
  items?: ItemResponse[];
};

export type ItemResponse = {
  id: string;
  accountId: string;
  transactionId: string;
  receiptId: string | null;
  userId: string;
  categoryId: string | null;
  categoryName?: string | null;
  categoryPath: string[];
  amount: number;
  description: string;
  quantity: number | null;
  unitPrice: number | null;
  date: string;
  createdAt: string;
  updatedAt: string;
};

export type TransactionFilters = {
  accountId?: string;
  categoryId?: string;
  dateFrom?: string;
  dateTo?: string;
  hasItems?: boolean;
  hasReceipt?: boolean;
  search?: string;
  status?: TransactionStatus;
  uncategorized?: boolean;
};

export type TransactionSummaryItem = {
  groupKey: string;
  groupLabel: string;
  totalIncome: number;
  totalExpenses: number;
  net: number;
  transactionCount: number;
};

type PaginatedResponse<T> = {
  data: T[];
  meta: { nextCursor: string | null };
};

export const transactionsApi = {
  bulkCategorize(categoryId: string, transactionIds: string[]) {
    return api.post<{ data: { updated: string[]; skippedHasItems: string[]; notFound: string[] } }>(
      '/transactions/bulk-categorize',
      { categoryId, transactionIds },
    );
  },
  bulkConfirm(transactionIds: string[]) {
    return api.post<{ data: { confirmed: string[]; alreadyConfirmed: string[]; notFound: string[] } }>(
      '/transactions/bulk-confirm',
      { transactionIds },
    );
  },
  detectTransfers(params?: { dateFrom?: string; dateTo?: string }) {
    return api.post<{ data: { pairsLinked: number } }>(
      '/transactions/detect-transfers',
      undefined,
      params as Record<string, string | number | boolean | undefined>,
    );
  },
  get(id: string) {
    return api.get<{ data: TransactionDetail }>(`/transactions/${id}`);
  },
  list(params?: TransactionFilters & { limit?: number; cursor?: string }) {
    return api.get<PaginatedResponse<TransactionListItem>>('/transactions', params as Record<string, string | number | boolean | undefined>);
  },
  summary(params: { groupBy: string; accountId?: string; dateFrom?: string; dateTo?: string; status?: TransactionStatus }) {
    return api.get<{ data: TransactionSummaryItem[] }>('/transactions/summary', params as Record<string, string>);
  },
  update(id: string, data: { categoryId?: string | null; merchant?: string; notes?: string; status?: TransactionStatus }) {
    return api.patch<{ data: Transaction }>(`/transactions/${id}`, data);
  },
};
