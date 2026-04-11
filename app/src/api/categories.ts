import { api } from './client';

export type Category = {
  id: string;
  name: string;
  parentId: string | null;
  userId: string;
  depth: number;
  path: string[];
  createdAt: string;
  updatedAt: string;
};

export type CategoryTreeNode = Category & {
  childCount: number;
  transactionCount?: number;
  itemCount?: number;
  hasBudget?: boolean;
  children: CategoryTreeNode[];
};

export type CategoryDetail = {
  category: CategoryTreeNode;
  ancestors: Category[];
  children: CategoryTreeNode[];
};

export const categoriesApi = {
  list() {
    return api.get<{ data: CategoryTreeNode[] }>('/categories');
  },
  get(id: string) {
    return api.get<{ data: CategoryDetail }>(`/categories/${id}`);
  },
  create(data: { name: string; parentId?: string | null }) {
    return api.post<{ data: Category }>('/categories', data);
  },
  update(id: string, data: { name?: string; parentId?: string | null }) {
    return api.patch<{ data: Category }>(`/categories/${id}`, data);
  },
  delete(id: string) {
    return api.delete<{ data: { deleted: boolean } }>(`/categories/${id}`);
  },
};
