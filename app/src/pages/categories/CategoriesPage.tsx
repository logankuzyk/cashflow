import { useState, useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import {
  ChevronRight,
  ChevronDown,
  Plus,
  MoreHorizontal,
  Pencil,
  Trash2,
  FolderTree,
} from 'lucide-react';
import * as Dialog from '@radix-ui/react-dialog';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Spinner } from '@/components/ui/Spinner';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { categoriesApi, type CategoryTreeNode } from '@/api/categories';
import { ApiError } from '@/api/client';
import { invalidateDashboardAndBudgets } from '@/lib/dashboardQueries';
import { cn } from '@/lib/cn';

const categoryFormSchema = z.object({
  name: z.string().min(1, 'Name is required').max(100),
  parentId: z.string().nullable(),
});

type CategoryFormValues = z.infer<typeof categoryFormSchema>;

function flattenCategories(
  nodes: CategoryTreeNode[],
  depth = 0,
): Array<{ value: string; label: string }> {
  const result: Array<{ value: string; label: string }> = [];
  for (const node of nodes) {
    result.push({ value: node.id, label: '—'.repeat(depth) + (depth ? ' ' : '') + node.name });
    if (node.children.length > 0) {
      result.push(...flattenCategories(node.children, depth + 1));
    }
  }
  return result;
}

type CategoryTreeNodeProps = {
  node: CategoryTreeNode;
  depth: number;
  expandedIds: Set<string>;
  onToggle: (id: string) => void;
  onEdit: (node: CategoryTreeNode) => void;
  onAddChild: (parentId: string) => void;
  onDelete: (node: CategoryTreeNode) => void;
};

function CategoryTreeNodeRow({
  node,
  depth,
  expandedIds,
  onToggle,
  onEdit,
  onAddChild,
  onDelete,
}: CategoryTreeNodeProps) {
  const navigate = useNavigate();
  const isExpanded = expandedIds.has(node.id);
  const hasChildren = node.children.length > 0;

  return (
    <>
      <div
        className="group flex items-center gap-2 py-2 px-3 rounded-lg hover:bg-bg-elevated transition-colors"
        style={{ paddingLeft: `${depth * 24 + 12}px` }}
      >
        {depth > 0 && (
          <div
            className="absolute left-0 border-l border-border"
            style={{ left: `${(depth - 1) * 24 + 22}px`, height: '100%' }}
          />
        )}

        <button
          onClick={() => hasChildren && onToggle(node.id)}
          className={cn(
            'flex-shrink-0 w-5 h-5 flex items-center justify-center rounded transition-colors',
            hasChildren
              ? 'text-text-secondary hover:text-text-primary hover:bg-bg-elevated'
              : 'text-transparent',
          )}
          disabled={!hasChildren}
        >
          {hasChildren &&
            (isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />)}
        </button>

        <button
          onClick={() => navigate({ to: '/categories/$id', params: { id: node.id } })}
          className="flex-1 flex items-center gap-2 text-left min-w-0"
        >
          <span className="text-sm font-medium text-text-primary truncate">{node.name}</span>
          {node.hasBudget && (
            <Badge variant="accent" className="flex-shrink-0">Budget</Badge>
          )}
        </button>

        <div className="flex items-center gap-3 flex-shrink-0">
          <span className="text-xs text-text-secondary hidden sm:inline">
            {node.transactionCount ?? 0} txns
          </span>
          <span className="text-xs text-text-secondary hidden sm:inline">
            {node.itemCount ?? 0} items
          </span>

          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <button className="p-1 rounded hover:bg-bg-elevated text-text-secondary hover:text-text-primary opacity-0 group-hover:opacity-100 transition-opacity">
                <MoreHorizontal size={16} />
              </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content
                className="min-w-[160px] bg-bg-card border border-border rounded-lg p-1 shadow-lg z-50"
                sideOffset={4}
                align="end"
              >
                <DropdownMenu.Item
                  className="flex items-center gap-2 px-3 py-2 text-sm text-text-primary rounded-md cursor-pointer hover:bg-bg-elevated outline-none"
                  onSelect={() => onEdit(node)}
                >
                  <Pencil size={14} /> Edit
                </DropdownMenu.Item>
                <DropdownMenu.Item
                  className="flex items-center gap-2 px-3 py-2 text-sm text-text-primary rounded-md cursor-pointer hover:bg-bg-elevated outline-none"
                  onSelect={() => onAddChild(node.id)}
                >
                  <Plus size={14} /> Add subcategory
                </DropdownMenu.Item>
                <DropdownMenu.Separator className="h-px bg-border my-1" />
                <DropdownMenu.Item
                  className="flex items-center gap-2 px-3 py-2 text-sm text-danger rounded-md cursor-pointer hover:bg-danger/10 outline-none"
                  onSelect={() => onDelete(node)}
                >
                  <Trash2 size={14} /> Delete
                </DropdownMenu.Item>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        </div>
      </div>

      {isExpanded &&
        node.children.map((child) => (
          <CategoryTreeNodeRow
            key={child.id}
            node={child}
            depth={depth + 1}
            expandedIds={expandedIds}
            onToggle={onToggle}
            onEdit={onEdit}
            onAddChild={onAddChild}
            onDelete={onDelete}
          />
        ))}
    </>
  );
}

export default function CategoriesPage() {
  const queryClient = useQueryClient();
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<CategoryTreeNode | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CategoryTreeNode | null>(null);

  const categoriesQuery = useQuery({
    queryKey: ['categories'],
    queryFn: () => categoriesApi.list(),
  });

  const categories = categoriesQuery.data?.data ?? [];

  const form = useForm<CategoryFormValues>({
    resolver: zodResolver(categoryFormSchema),
    defaultValues: { name: '', parentId: null },
  });

  const createMutation = useMutation({
    mutationFn: (data: CategoryFormValues) =>
      categoriesApi.create({ name: data.name, parentId: data.parentId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      invalidateDashboardAndBudgets(queryClient);
      toast.success('Category created');
      closeDialog();
    },
    onError: (error: Error) => {
      toast.error(error instanceof ApiError ? error.message : 'Failed to create category');
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: CategoryFormValues }) =>
      categoriesApi.update(id, { name: data.name, parentId: data.parentId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      invalidateDashboardAndBudgets(queryClient);
      toast.success('Category updated');
      closeDialog();
    },
    onError: (error: Error) => {
      toast.error(error instanceof ApiError ? error.message : 'Failed to update category');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => categoriesApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      invalidateDashboardAndBudgets(queryClient);
      toast.success('Category deleted');
      setDeleteTarget(null);
    },
    onError: (error: Error) => {
      toast.error(error instanceof ApiError ? error.message : 'Failed to delete category');
    },
  });

  const toggleExpanded = useCallback((id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  function openCreateDialog(parentId: string | null = null) {
    setEditingCategory(null);
    form.reset({ name: '', parentId });
    setDialogOpen(true);
  }

  function openEditDialog(node: CategoryTreeNode) {
    setEditingCategory(node);
    form.reset({ name: node.name, parentId: node.parentId });
    setDialogOpen(true);
  }

  function closeDialog() {
    setDialogOpen(false);
    setEditingCategory(null);
    form.reset({ name: '', parentId: null });
  }

  function onSubmit(values: CategoryFormValues) {
    if (editingCategory) {
      updateMutation.mutate({ id: editingCategory.id, data: values });
    } else {
      createMutation.mutate(values);
    }
  }

  const parentOptions = flattenCategories(categories);
  const isMutating = createMutation.isPending || updateMutation.isPending;

  return (
    <div>
      <PageHeader
        title="Categories"
        actions={
          <Button size="sm" onClick={() => openCreateDialog()}>
            <Plus size={16} /> New Category
          </Button>
        }
      />

      {categoriesQuery.isLoading ? (
        <div className="flex items-center justify-center py-16">
          <Spinner />
        </div>
      ) : categories.length === 0 ? (
        <EmptyState
          icon={<FolderTree size={40} />}
          title="No categories yet"
          description="Create your first category to organize transactions."
          action={{ label: 'Create Category', onClick: () => openCreateDialog() }}
        />
      ) : (
        <div className="space-y-0.5">
          {categories.map((node) => (
            <CategoryTreeNodeRow
              key={node.id}
              node={node}
              depth={0}
              expandedIds={expandedIds}
              onToggle={toggleExpanded}
              onEdit={openEditDialog}
              onAddChild={(parentId) => openCreateDialog(parentId)}
              onDelete={setDeleteTarget}
            />
          ))}
        </div>
      )}

      {/* Create/Edit Dialog */}
      <Dialog.Root open={dialogOpen} onOpenChange={(open) => !open && closeDialog()}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 bg-black/60 z-50" />
          <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-md bg-bg-card border border-border rounded-xl p-6 z-50 shadow-xl">
            <Dialog.Title className="text-lg font-semibold text-text-primary mb-4">
              {editingCategory ? 'Edit Category' : 'New Category'}
            </Dialog.Title>

            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <div>
                <label className="text-xs text-text-secondary mb-1 block">Name</label>
                <Input
                  placeholder="Category name"
                  error={form.formState.errors.name?.message}
                  {...form.register('name')}
                />
              </div>

              <div>
                <label className="text-xs text-text-secondary mb-1 block">Parent</label>
                <Select
                  placeholder="None (top-level)"
                  options={parentOptions}
                  error={form.formState.errors.parentId?.message}
                  value={form.watch('parentId') ?? ''}
                  onChange={(e) =>
                    form.setValue('parentId', e.target.value || null, { shouldValidate: true })
                  }
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="ghost" size="sm" onClick={closeDialog}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={isMutating}>
                  {isMutating && <Spinner size="sm" />}
                  {editingCategory ? 'Save' : 'Create'}
                </Button>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* Delete Confirmation Dialog */}
      <Dialog.Root open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 bg-black/60 z-50" />
          <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-sm bg-bg-card border border-border rounded-xl p-6 z-50 shadow-xl">
            <Dialog.Title className="text-lg font-semibold text-text-primary mb-2">
              Delete Category
            </Dialog.Title>
            <Dialog.Description className="text-sm text-text-secondary mb-6">
              Are you sure you want to delete <span className="font-medium text-text-primary">{deleteTarget?.name}</span>?
              This cannot be undone.
            </Dialog.Description>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setDeleteTarget(null)}>
                Cancel
              </Button>
              <Button
                variant="destructive"
                size="sm"
                disabled={deleteMutation.isPending}
                onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
              >
                {deleteMutation.isPending && <Spinner size="sm" />}
                Delete
              </Button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
