import { api } from './client';

export type ReceiptStatus = 'draft' | 'matched' | 'unmatched';

export type RawLineItem = {
  amount: number;
  description: string;
  quantity: number | null;
  unitPrice: number | null;
};

export type Receipt = {
  id: string;
  matchedTransactionId: string | null;
  userId: string;
  createdAt: string;
  date: string | null;
  fileName: string;
  itemsPromoted: boolean;
  matchConfidence: number;
  merchant: string;
  rawLineItems: RawLineItem[];
  status: ReceiptStatus;
  storageUrl: string;
  suggestedTransactionIds: string[];
  total: number | null;
  updatedAt: string;
};

export type SuggestedTransaction = {
  transactionId: string;
  amount: number;
  confidence: number;
  date: string;
  merchant: string;
};

export type ReceiptDetail = Receipt & {
  matchedTransaction?: unknown;
  promotedItems?: unknown[];
  suggestedTransactions?: SuggestedTransaction[];
};

type PaginatedResponse<T> = {
  data: T[];
  meta: { nextCursor: string | null };
};

export const receiptsApi = {
  list(params?: { limit?: number; cursor?: string; dateFrom?: string; dateTo?: string; status?: string }) {
    return api.get<PaginatedResponse<Receipt>>('/receipts', params);
  },
  get(id: string) {
    return api.get<{ data: ReceiptDetail }>(`/receipts/${id}`);
  },
  upload(data: { fileName: string; mimeType: string; fileContent: string }) {
    return api.post<{ data: Receipt }>('/receipts/upload', data);
  },
  update(id: string, data: { merchant?: string; date?: string; total?: number; matchedTransactionId?: string | null }) {
    return api.patch<{ data: Receipt }>(`/receipts/${id}`, data);
  },
  acceptMatch(id: string, transactionId: string) {
    return api.post<{ data: { receipt: Receipt; transaction: unknown; items: unknown[] } }>(
      `/receipts/${id}/accept-match`,
      { transactionId },
    );
  },
  rejectMatch(id: string) {
    return api.post<{ data: Receipt }>(`/receipts/${id}/reject-match`);
  },
  reprocess(id: string) {
    return api.post<{ data: ReceiptDetail }>(`/receipts/${id}/reprocess`);
  },
  rematch(id: string) {
    return api.post<{ data: Array<{ transactionId: string; confidence: number }> }>(
      `/receipts/${id}/rematch`,
    );
  },
};
