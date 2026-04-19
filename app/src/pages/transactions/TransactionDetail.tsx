import { zodResolver } from '@hookform/resolvers/zod';
import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useParams, Link } from '@tanstack/react-router';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  FileText,
  Package,
  Pencil,
  Plus,
  Receipt,
  Tags,
  Trash2,
  X,
} from 'lucide-react';
import { useState, useCallback } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';

import { categoriesApi, type CategoryTreeNode } from '@/api/categories';
import { itemsApi, type CreateItemRequest } from '@/api/items';
import {
  transactionsApi,
  type TransactionDetail,
  type TransactionStatus,
} from '@/api/transactions';
import { AmountDisplay } from '@/components/domain/AmountDisplay';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardTitle } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Spinner } from '@/components/ui/Spinner';
import { invalidateDashboardAndBudgets } from '@/lib/dashboardQueries';
import { formatCurrency, formatDate } from '@/lib/format';

// --- Helpers ---

function flattenCategories(
  nodes: CategoryTreeNode[],
  depth = 0,
): { value: string; label: string }[] {
  return nodes.flatMap((node) => [
    { label: '\u2003'.repeat(depth) + node.name, value: node.id },
    ...flattenCategories(node.children, depth + 1),
  ]);
}

const addItemSchema = z.object({
  amount: z.coerce.number({ required_error: 'Amount is required' }),
  categoryId: z.string().optional(),
  description: z.string().min(1, 'Description is required'),
  quantity: z.coerce.number().positive().optional(),
  unitPrice: z.coerce.number().optional(),
});

type AddItemFormValues = z.infer<typeof addItemSchema>;

// --- Component ---

export default function TransactionDetailPage() {
  const { id } = useParams({ from: '/authenticated/transactions/$id' });
  const queryClient = useQueryClient();

  // Core data
  const detailQuery = useQuery({
    queryFn: () => transactionsApi.get(id),
    queryKey: ['transactions', id],
  });

  const categoriesQuery = useQuery({
    queryFn: () => categoriesApi.list(),
    queryKey: ['categories', 'list'],
  });

  const tx = detailQuery.data?.data;
  const categoryOptions = flattenCategories(categoriesQuery.data?.data ?? []);

  type UpdateTransactionMutationContext = {
    previous: { data: TransactionDetail } | undefined;
  };

  // Optimistic update mutation
  const updateMutation = useMutation<
    Awaited<ReturnType<typeof transactionsApi.update>>,
    unknown,
    Parameters<typeof transactionsApi.update>[1],
    UpdateTransactionMutationContext
  >({
    mutationFn: (data: Parameters<typeof transactionsApi.update>[1]) =>
      transactionsApi.update(id, data),
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(['transactions', id], context.previous);
      }
      toast.error('Failed to update transaction');
    },
    onMutate: async (data) => {
      await queryClient.cancelQueries({ queryKey: ['transactions', id] });
      const previous = queryClient.getQueryData<{ data: TransactionDetail }>([
        'transactions',
        id,
      ]);
      queryClient.setQueryData<{ data: TransactionDetail }>(
        ['transactions', id],
        (old) =>
          old
            ? { ...old, data: { ...old.data, ...data } as TransactionDetail }
            : old,
      );
      return { previous };
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['transactions', id] });
      queryClient.invalidateQueries({ queryKey: ['transactions', 'list'] });
      invalidateDashboardAndBudgets(queryClient);
    },
    onSuccess: () => {
      toast.success('Transaction updated');
    },
  });

  // Inline-edit state
  const [editingField, setEditingField] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');

  const startEdit = (field: string, value: string) => {
    setEditingField(field);
    setEditValue(value);
  };

  const cancelEdit = () => {
    setEditingField(null);
    setEditValue('');
  };

  const saveEdit = (field: string) => {
    updateMutation.mutate({ [field]: editValue });
    cancelEdit();
  };

  const handleStatusToggle = () => {
    if (!tx) return;
    const next: TransactionStatus = tx.status === 'confirmed' ? 'draft' : 'confirmed';
    updateMutation.mutate({ status: next });
  };

  const handleCategoryChange = (categoryId: string) => {
    updateMutation.mutate({ categoryId: categoryId || null });
  };

  // Items management
  const [showAddItem, setShowAddItem] = useState(false);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [showBulkCatItems, setShowBulkCatItems] = useState(false);

  const addItemForm = useForm<AddItemFormValues>({
    defaultValues: { amount: undefined, categoryId: '', description: '', quantity: undefined, unitPrice: undefined },
    resolver: zodResolver(addItemSchema),
  });

  const editItemForm = useForm<AddItemFormValues>({
    resolver: zodResolver(addItemSchema),
  });

  const addItemMutation = useMutation({
    mutationFn: (items: CreateItemRequest[]) => itemsApi.create(id, items),
    onError: () => toast.error('Failed to add item'),
    onSuccess: () => {
      toast.success('Item added');
      addItemForm.reset();
      setShowAddItem(false);
      queryClient.invalidateQueries({ queryKey: ['transactions', id] });
      invalidateDashboardAndBudgets(queryClient);
    },
  });

  const updateItemMutation = useMutation({
    mutationFn: ({ data, itemId }: { itemId: string; data: Partial<CreateItemRequest> }) =>
      itemsApi.update(id, itemId, data),
    onError: () => toast.error('Failed to update item'),
    onSuccess: () => {
      toast.success('Item updated');
      setEditingItemId(null);
      queryClient.invalidateQueries({ queryKey: ['transactions', id] });
      invalidateDashboardAndBudgets(queryClient);
    },
  });

  const deleteItemMutation = useMutation({
    mutationFn: (itemId: string) => itemsApi.delete(id, itemId),
    onError: () => toast.error('Failed to delete item'),
    onSuccess: () => {
      toast.success('Item deleted');
      queryClient.invalidateQueries({ queryKey: ['transactions', id] });
      invalidateDashboardAndBudgets(queryClient);
    },
  });

  const bulkCategorizeItemsMutation = useMutation({
    mutationFn: ({ categoryId, itemIds }: { categoryId: string; itemIds: string[] }) =>
      itemsApi.bulkCategorize(id, categoryId, itemIds),
    onError: () => toast.error('Failed to categorize items'),
    onSuccess: (result) => {
      toast.success(`Categorized ${result.data.updated.length} item(s)`);
      setShowBulkCatItems(false);
      queryClient.invalidateQueries({ queryKey: ['transactions', id] });
      invalidateDashboardAndBudgets(queryClient);
    },
  });

  const onAddItemSubmit = useCallback(
    (values: AddItemFormValues) => {
      addItemMutation.mutate([
        {
          amount: values.amount,
          categoryId: values.categoryId || undefined,
          description: values.description,
          quantity: values.quantity ?? null,
          unitPrice: values.unitPrice ?? null,
        },
      ]);
    },
    [addItemMutation],
  );

  const onEditItemSubmit = useCallback(
    (values: AddItemFormValues) => {
      if (!editingItemId) return;
      updateItemMutation.mutate({
        data: {
          amount: values.amount,
          categoryId: values.categoryId || undefined,
          description: values.description,
          quantity: values.quantity ?? null,
          unitPrice: values.unitPrice ?? null,
        },
        itemId: editingItemId,
      });
    },
    [editingItemId, updateItemMutation],
  );

  // Loading / error states
  if (detailQuery.isLoading) {
    return (
      <div className="flex justify-center py-16">
        <Spinner size="lg" />
      </div>
    );
  }

  if (!tx) {
    return (
      <div className="text-center py-16">
        <p className="text-text-secondary">Transaction not found</p>
      </div>
    );
  }

  const items = tx.items ?? [];

  return (
    <div>
      <PageHeader
        title="Transaction"
        actions={
          <Link
            to="/transactions"
            className="flex items-center gap-1 text-sm text-text-secondary hover:text-text-primary transition-colors"
          >
            <ArrowLeft size={16} />
            Back
          </Link>
        }
      />

      {/* Header card */}
      <Card className="mb-4">
        <CardContent>
          <div className="flex flex-col items-center gap-2 py-4">
            <AmountDisplay amount={tx.amount} size="lg" />
            <p className="text-lg font-semibold text-text-primary">
              {tx.merchant}
            </p>
            {tx.description && (
              <p className="text-sm text-text-secondary">{tx.description}</p>
            )}
            <p className="text-xs text-text-secondary">{formatDate(tx.date)}</p>
            <button onClick={handleStatusToggle} className="mt-1">
              <StatusBadge status={tx.status} className="cursor-pointer" />
            </button>
          </div>
        </CardContent>
      </Card>

      {/* Details card */}
      <Card className="mb-4">
        <CardTitle className="mb-3">Details</CardTitle>
        <CardContent className="space-y-4">
          {/* Account */}
          <div className="flex items-center justify-between">
            <span className="text-sm text-text-secondary">Account</span>
            <span className="text-sm font-medium">{tx.accountName ?? '—'}</span>
          </div>

          {/* Statement */}
          {tx.statementFileName && (
            <div className="flex items-center justify-between">
              <span className="text-sm text-text-secondary">Statement</span>
              <span className="text-sm font-medium flex items-center gap-1">
                <FileText size={12} />
                {tx.statementFileName}
              </span>
            </div>
          )}

          {/* Category — inline editable */}
          <div className="flex items-center justify-between">
            <span className="text-sm text-text-secondary">Category</span>
            <Select
              value={tx.categoryId ?? ''}
              onChange={(e) => handleCategoryChange(e.target.value)}
              options={categoryOptions}
              placeholder="Uncategorized"
              className="w-auto max-w-[200px] text-sm text-right border-b-0 bg-transparent py-0"
            />
          </div>

          {/* Merchant — inline editable */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm text-text-secondary">Merchant</span>
            {editingField === 'merchant' ? (
              <div className="flex items-center gap-1">
                <Input
                  value={editValue}
                  onChange={(e) => setEditValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') saveEdit('merchant');
                    if (e.key === 'Escape') cancelEdit();
                  }}
                  className="w-40 text-sm text-right"
                  autoFocus
                />
                <button onClick={() => saveEdit('merchant')} className="text-accent">
                  <Check size={14} />
                </button>
                <button onClick={cancelEdit} className="text-text-secondary">
                  <X size={14} />
                </button>
              </div>
            ) : (
              <button
                onClick={() => startEdit('merchant', tx.merchant)}
                className="text-sm font-medium flex items-center gap-1 hover:text-accent transition-colors"
              >
                {tx.merchant}
                <Pencil size={12} className="text-text-secondary" />
              </button>
            )}
          </div>

          {/* Notes — inline editable */}
          <div className="flex items-start justify-between gap-2">
            <span className="text-sm text-text-secondary pt-1">Notes</span>
            {editingField === 'notes' ? (
              <div className="flex items-start gap-1 flex-1 justify-end">
                <textarea
                  value={editValue}
                  onChange={(e) => setEditValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') cancelEdit();
                  }}
                  className="w-full max-w-[240px] bg-transparent border-b-2 border-accent px-0 py-1 text-sm text-text-primary text-right focus:outline-none resize-none"
                  rows={3}
                  autoFocus
                />
                <div className="flex flex-col gap-1 pt-1">
                  <button onClick={() => saveEdit('notes')} className="text-accent">
                    <Check size={14} />
                  </button>
                  <button onClick={cancelEdit} className="text-text-secondary">
                    <X size={14} />
                  </button>
                </div>
              </div>
            ) : (
              <button
                onClick={() => startEdit('notes', tx.notes ?? '')}
                className="text-sm text-right flex items-center gap-1 hover:text-accent transition-colors max-w-[240px]"
              >
                <span className={tx.notes ? 'text-text-primary' : 'text-text-secondary'}>
                  {tx.notes || 'Add notes…'}
                </span>
                <Pencil size={12} className="shrink-0 text-text-secondary" />
              </button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Items section */}
      <Card className="mb-4">
        <div className="flex items-center justify-between mb-3">
          <CardTitle className="flex items-center gap-2">
            Items
            {tx.itemCount > 0 && (
              <Badge variant="info">{tx.itemCount}</Badge>
            )}
          </CardTitle>
          <div className="flex items-center gap-2">
            {items.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowBulkCatItems((s) => !s)}
              >
                <Tags size={14} />
                Categorize All
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowAddItem((s) => !s)}
            >
              <Plus size={14} />
              Add Item
            </Button>
          </div>
        </div>

        {/* Bulk categorize items picker */}
        {showBulkCatItems && items.length > 0 && (
          <div className="mb-3 p-3 bg-bg-elevated rounded-lg">
            <p className="text-xs text-text-secondary mb-2">
              Categorize all {items.length} items
            </p>
            <Select
              value=""
              onChange={(e) => {
                if (e.target.value) {
                  bulkCategorizeItemsMutation.mutate({
                    categoryId: e.target.value,
                    itemIds: items.map((i) => i.id),
                  });
                }
              }}
              options={categoryOptions}
              placeholder="Select category…"
              className="text-sm"
            />
          </div>
        )}

        {/* Amount discrepancy warning */}
        {tx.amountDiscrepancy != null && tx.amountDiscrepancy !== 0 && (
          <div className="flex items-center gap-2 px-3 py-2 mb-3 bg-warning/10 text-warning rounded-lg text-sm">
            <AlertTriangle size={14} />
            Items total differs from transaction by{' '}
            {formatCurrency(tx.amountDiscrepancy)}
          </div>
        )}

        <CardContent>
          {/* Add item form */}
          {showAddItem && (
            <form
              onSubmit={addItemForm.handleSubmit(onAddItemSubmit)}
              className="p-3 mb-3 bg-bg-elevated rounded-lg space-y-3"
            >
              <Input
                {...addItemForm.register('description')}
                placeholder="Description"
                error={addItemForm.formState.errors.description?.message}
              />
              <div className="grid grid-cols-2 gap-3">
                <Input
                  {...addItemForm.register('amount')}
                  type="number"
                  step="0.01"
                  placeholder="Amount"
                  error={addItemForm.formState.errors.amount?.message}
                />
                <Select
                  {...addItemForm.register('categoryId')}
                  options={categoryOptions}
                  placeholder="Category"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Input
                  {...addItemForm.register('quantity')}
                  type="number"
                  step="1"
                  placeholder="Quantity"
                  error={addItemForm.formState.errors.quantity?.message}
                />
                <Input
                  {...addItemForm.register('unitPrice')}
                  type="number"
                  step="0.01"
                  placeholder="Unit Price"
                  error={addItemForm.formState.errors.unitPrice?.message}
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    addItemForm.reset();
                    setShowAddItem(false);
                  }}
                >
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={addItemMutation.isPending}>
                  Add
                </Button>
              </div>
            </form>
          )}

          {/* Item list */}
          {items.length > 0 ? (
            <div className="space-y-2">
              {items.map((item) =>
                editingItemId === item.id ? (
                  <form
                    key={item.id}
                    onSubmit={editItemForm.handleSubmit(onEditItemSubmit)}
                    className="p-3 bg-bg-elevated rounded-lg space-y-3"
                  >
                    <Input
                      {...editItemForm.register('description')}
                      placeholder="Description"
                      error={editItemForm.formState.errors.description?.message}
                    />
                    <div className="grid grid-cols-2 gap-3">
                      <Input
                        {...editItemForm.register('amount')}
                        type="number"
                        step="0.01"
                        placeholder="Amount"
                        error={editItemForm.formState.errors.amount?.message}
                      />
                      <Select
                        {...editItemForm.register('categoryId')}
                        options={categoryOptions}
                        placeholder="Category"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <Input
                        {...editItemForm.register('quantity')}
                        type="number"
                        step="1"
                        placeholder="Quantity"
                      />
                      <Input
                        {...editItemForm.register('unitPrice')}
                        type="number"
                        step="0.01"
                        placeholder="Unit Price"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setEditingItemId(null)}
                      >
                        Cancel
                      </Button>
                      <Button type="submit" size="sm" disabled={updateItemMutation.isPending}>
                        Save
                      </Button>
                    </div>
                  </form>
                ) : (
                  <div
                    key={item.id}
                    className="flex items-center gap-3 py-2 border-b border-border last:border-b-0"
                  >
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">
                        {item.description}
                      </p>
                      {item.quantity != null && item.unitPrice != null && (
                        <p className="text-xs text-text-secondary">
                          {item.quantity} × {formatCurrency(item.unitPrice)}
                        </p>
                      )}
                    </div>
                    {item.categoryName ? (
                      <Badge variant="default" className="shrink-0">
                        {item.categoryName}
                      </Badge>
                    ) : (
                      <Badge variant="warning" className="shrink-0">
                        Uncategorized
                      </Badge>
                    )}
                    <span className="shrink-0 font-mono text-sm">
                      {formatCurrency(item.amount)}
                    </span>
                    <button
                      onClick={() => {
                        setEditingItemId(item.id);
                        editItemForm.reset({
                          amount: item.amount,
                          categoryId: item.categoryId ?? '',
                          description: item.description,
                          quantity: item.quantity ?? undefined,
                          unitPrice: item.unitPrice ?? undefined,
                        });
                      }}
                      className="shrink-0 text-text-secondary hover:text-accent transition-colors"
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      onClick={() => deleteItemMutation.mutate(item.id)}
                      className="shrink-0 text-text-secondary hover:text-danger transition-colors"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ),
              )}
            </div>
          ) : !showAddItem ? (
            <EmptyState
              icon={<Package size={32} />}
              title="No items"
              description="Break this transaction down into individual items."
              action={{
                label: 'Add Items',
                onClick: () => setShowAddItem(true),
              }}
            />
          ) : null}
        </CardContent>
      </Card>

      {/* Receipt section */}
      {tx.receiptId && (
        <Card className="mb-4">
          <CardContent>
            <Link
              to="/receipts/$id"
              params={{ id: tx.receiptId }}
              className="flex items-center justify-between py-1 text-sm text-text-primary hover:text-accent transition-colors"
            >
              <span className="flex items-center gap-2">
                <Receipt size={16} />
                View Receipt
              </span>
              {tx.receiptStatus && <StatusBadge status={tx.receiptStatus} />}
            </Link>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
