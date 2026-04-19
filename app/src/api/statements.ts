import { api } from './client';

export type StatementStatus = 'error' | 'pending' | 'processed' | 'processing';

export type Statement = {
  id: string;
  accountId: string;
  driveFileId: string;
  userId: string;
  createdAt: string;
  errorMessage: string | null;
  fileName: string;
  periodEnd: string | null;
  periodStart: string | null;
  status: StatementStatus;
  transactionCount: number;
  updatedAt: string;
};

export type StatementDetail = Statement & {
  accountName?: string;
  driveFileUrl?: string;
  duplicatesSkipped?: number;
  processingDurationMs?: number | null;
  processingLog?: { status: string; timestamp: string }[];
};

type PaginatedResponse<T> = {
  data: T[];
  meta: { nextCursor: string | null };
};

export const statementsApi = {
  cancelProcessing(id: string) {
    return api.post<{ data: { cancelled: boolean } }>(`/statements/${id}/cancel-processing`);
  },
  get(id: string) {
    return api.get<{ data: StatementDetail }>(`/statements/${id}`);
  },
  list(params?: { limit?: number; cursor?: string; accountId?: string; status?: string; dateFrom?: string; dateTo?: string }) {
    return api.get<PaginatedResponse<Statement>>('/statements', params);
  },
  remove(id: string, params: { deleteTransactions: boolean }) {
    return api.delete<void>(`/statements/${id}`, {
      deleteTransactions: params.deleteTransactions,
    });
  },
  reprocess(id: string) {
    return api.post<{ data: Statement }>(`/statements/${id}/reprocess`);
  },
  upload(data: { accountId: string; fileName: string; fileContent: string }) {
    return api.post<{ data: Statement }>('/statements/upload', data);
  },
};
