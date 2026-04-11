import { api } from './client';
import type { ItemResponse } from './transactions';

export type CreateItemRequest = {
  description: string;
  amount: number;
  quantity?: number | null;
  unitPrice?: number | null;
  categoryId?: string | null;
};

export type UpdateItemRequest = Partial<CreateItemRequest>;

export const itemsApi = {
  listByTransaction(transactionId: string) {
    return api.get<{ data: ItemResponse[] }>(`/transactions/${transactionId}/items`);
  },
  create(transactionId: string, items: CreateItemRequest[]) {
    return api.post<{ data: { createdItems: ItemResponse[]; transaction: unknown } }>(
      `/transactions/${transactionId}/items`,
      { items },
    );
  },
  update(transactionId: string, itemId: string, data: UpdateItemRequest) {
    return api.patch<{ data: ItemResponse }>(
      `/transactions/${transactionId}/items/${itemId}`,
      data,
    );
  },
  delete(transactionId: string, itemId: string) {
    return api.delete<{ data: unknown }>(
      `/transactions/${transactionId}/items/${itemId}`,
    );
  },
  bulkCategorize(transactionId: string, categoryId: string, itemIds: string[]) {
    return api.post<{ data: { updated: string[]; notFound: string[] } }>(
      `/transactions/${transactionId}/items/bulk-categorize`,
      { categoryId, itemIds },
    );
  },
};
