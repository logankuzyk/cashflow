import { api } from './client';

export type Account = {
  id: string;
  name: string;
  institution: string;
  type: 'checking' | 'credit_card' | 'investment' | 'savings';
  currency: string;
  expenseSign: 'negative' | 'positive';
  driveFolderId: string;
  userId: string;
  createdAt: string;
  updatedAt: string;
};

export type AccountListItem = Account & {
  driveFolderUrl?: string;
  statementCount: number;
  transactionCount?: number;
  latestStatementDate: string | null;
};

export type AccountDetail = Account & {
  driveFolderUrl?: string;
  driveWatch?: { active: boolean; expiresAt: string | null };
  recentStatements: Array<{
    id: string;
    fileName: string;
    status: string;
    transactionCount: number;
    createdAt: string;
  }>;
};

type PaginatedResponse<T> = {
  data: T[];
  meta: { nextCursor: string | null };
};

export type CreateAccountRequest = {
  name: string;
  institution: string;
  type: 'checking' | 'credit_card' | 'investment' | 'savings';
  currency?: string;
  expenseSign: 'negative' | 'positive';
};

export type UpdateAccountRequest = Partial<CreateAccountRequest>;

export type DriveFile = {
  id: string;
  name: string;
  mimeType: string;
  size: string;
  createdTime: string;
  webViewLink: string;
};

export const accountsApi = {
  list(params?: { limit?: number; cursor?: string }) {
    return api.get<PaginatedResponse<AccountListItem>>('/accounts', params);
  },
  get(id: string) {
    return api.get<{ data: AccountDetail }>(`/accounts/${id}`);
  },
  create(data: CreateAccountRequest) {
    return api.post<{ data: Account }>('/accounts', data);
  },
  update(id: string, data: UpdateAccountRequest) {
    return api.patch<{ data: Account }>(`/accounts/${id}`, data);
  },
  delete(id: string) {
    return api.delete<{ data: { deleted: boolean; driveFolderUrl: string } }>(`/accounts/${id}`);
  },
  listFiles(id: string) {
    return api.get<{ data: DriveFile[] }>(`/accounts/${id}/files`);
  },
  refreshWatch(id: string) {
    return api.post<{ data: unknown }>(`/accounts/${id}/refresh-watch`);
  },
};
