import { zodResolver } from '@hookform/resolvers/zod';
import * as Dialog from '@radix-ui/react-dialog';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams, Link } from '@tanstack/react-router';
import {
  ChevronRight,
  Pencil,
  Trash2,
  Tag,
  FolderOpen,
  ArrowUpRight,
} from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';

import { categoriesApi } from '@/api/categories';
import { ApiError } from '@/api/client';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardTitle } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { Spinner } from '@/components/ui/Spinner';
import { invalidateDashboardAndBudgets } from '@/lib/dashboardQueries';

const editSchema = z.object({
  name: z.string().min(1, 'Name is required').max(100),
});

type EditFormValues = z.infer<typeof editSchema>;

export default function CategoryDetailPage() {
  const { id } = useParams({ from: '/authenticated/categories/$id' });
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const detailQuery = useQuery({
    enabled: !!id,
    queryFn: () => categoriesApi.get(id),
    queryKey: ['categories', id],
  });

  const detail = detailQuery.data?.data;
  const category = detail?.category;
  const ancestors = detail?.ancestors ?? [];
  const children = detail?.children ?? [];

  const form = useForm<EditFormValues>({
    resolver: zodResolver(editSchema),
    values: category ? { name: category.name } : undefined,
  });

  const updateMutation = useMutation({
    mutationFn: (data: EditFormValues) => categoriesApi.update(id, data),
    onError: (error: Error) => {
      toast.error(error instanceof ApiError ? error.message : 'Failed to update category');
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      invalidateDashboardAndBudgets(queryClient);
      toast.success('Category updated');
      setEditOpen(false);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => categoriesApi.delete(id),
    onError: (error: Error) => {
      toast.error(error instanceof ApiError ? error.message : 'Failed to delete category');
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      invalidateDashboardAndBudgets(queryClient);
      toast.success('Category deleted');
      navigate({ to: '/categories' });
    },
  });

  if (detailQuery.isLoading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Spinner />
      </div>
    );
  }

  if (!category) {
    return (
      <EmptyState
        icon={<Tag size={40} />}
        title="Category not found"
        action={{ label: 'Back to Categories', onClick: () => navigate({ to: '/categories' }) }}
      />
    );
  }

  return (
    <div>
      {/* Breadcrumb */}
      <nav className="flex items-center gap-1 text-sm text-text-secondary mb-4 flex-wrap">
        <Link to="/categories" className="hover:text-text-primary transition-colors">
          Categories
        </Link>
        {ancestors.map((a) => (
          <span key={a.id} className="flex items-center gap-1">
            <ChevronRight size={14} />
            <Link
              to="/categories/$id"
              params={{ id: a.id }}
              className="hover:text-text-primary transition-colors"
            >
              {a.name}
            </Link>
          </span>
        ))}
        <ChevronRight size={14} />
        <span className="text-text-primary font-medium">{category.name}</span>
      </nav>

      <PageHeader
        title={category.name}
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
              <Pencil size={14} /> Edit
            </Button>
            <Button variant="destructive" size="sm" onClick={() => setDeleteOpen(true)}>
              <Trash2 size={14} /> Delete
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <Card>
          <CardContent>
            <p className="text-xs text-text-secondary mb-1">Transactions</p>
            <p className="text-2xl font-bold text-text-primary">{category.transactionCount ?? 0}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <p className="text-xs text-text-secondary mb-1">Items</p>
            <p className="text-2xl font-bold text-text-primary">{category.itemCount ?? 0}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <p className="text-xs text-text-secondary mb-1">Budget</p>
            <p className="text-2xl font-bold text-text-primary">
              {category.hasBudget ? (
                <Badge variant="accent">Active</Badge>
              ) : (
                <span className="text-sm text-text-secondary">None</span>
              )}
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="flex items-center mb-4">
        <Link
          to="/transactions"
          search={{ categoryId: id }}
          className="inline-flex items-center gap-1 text-sm text-accent hover:underline"
        >
          View filtered transactions <ArrowUpRight size={14} />
        </Link>
      </div>

      {/* Children */}
      <Card>
        <CardTitle className="mb-3">Subcategories</CardTitle>
        <CardContent>
          {children.length === 0 ? (
            <p className="text-sm text-text-secondary py-4 text-center">No subcategories</p>
          ) : (
            <div className="space-y-1">
              {children.map((child) => (
                <Link
                  key={child.id}
                  to="/categories/$id"
                  params={{ id: child.id }}
                  className="flex items-center justify-between py-2 px-3 rounded-lg hover:bg-bg-elevated transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <FolderOpen size={14} className="text-text-secondary" />
                    <span className="text-sm font-medium text-text-primary">{child.name}</span>
                    {child.hasBudget && <Badge variant="accent">Budget</Badge>}
                  </div>
                  <div className="flex items-center gap-3 text-xs text-text-secondary">
                    <span>{child.transactionCount ?? 0} txns</span>
                    <span>{child.childCount} children</span>
                    <ChevronRight size={14} />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Edit Dialog */}
      <Dialog.Root open={editOpen} onOpenChange={setEditOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 bg-black/60 z-50" />
          <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-md bg-bg-card border border-border rounded-xl p-6 z-50 shadow-xl">
            <Dialog.Title className="text-lg font-semibold text-text-primary mb-4">
              Edit Category
            </Dialog.Title>
            <form onSubmit={form.handleSubmit((v) => updateMutation.mutate(v))} className="space-y-4">
              <div>
                <label className="text-xs text-text-secondary mb-1 block">Name</label>
                <Input
                  placeholder="Category name"
                  error={form.formState.errors.name?.message}
                  {...form.register('name')}
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="ghost" size="sm" onClick={() => setEditOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={updateMutation.isPending}>
                  {updateMutation.isPending && <Spinner size="sm" />}
                  Save
                </Button>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* Delete Confirmation Dialog */}
      <Dialog.Root open={deleteOpen} onOpenChange={setDeleteOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 bg-black/60 z-50" />
          <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-sm bg-bg-card border border-border rounded-xl p-6 z-50 shadow-xl">
            <Dialog.Title className="text-lg font-semibold text-text-primary mb-2">
              Delete Category
            </Dialog.Title>
            <Dialog.Description className="text-sm text-text-secondary mb-6">
              Are you sure you want to delete <span className="font-medium text-text-primary">{category.name}</span>?
              This cannot be undone.
            </Dialog.Description>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setDeleteOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="destructive"
                size="sm"
                disabled={deleteMutation.isPending}
                onClick={() => deleteMutation.mutate()}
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
