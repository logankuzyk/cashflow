import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { Plus, Wallet, ChevronRight, TrendingUp, TrendingDown } from 'lucide-react';
import * as Dialog from '@radix-ui/react-dialog';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Spinner } from '@/components/ui/Spinner';
import { EmptyState } from '@/components/ui/EmptyState';
import { AmountDisplay } from '@/components/domain/AmountDisplay';
import { budgetsApi, type Budget } from '@/api/budgets';
import { categoriesApi, type CategoryTreeNode } from '@/api/categories';
import { ApiError } from '@/api/client';
import { formatCurrency, formatPercent } from '@/lib/format';
import { cn } from '@/lib/cn';

const createBudgetSchema = z.object({
  amount: z.coerce.number().positive('Amount must be positive'),
  categoryId: z.string().min(1, 'Category is required'),
  period: z.enum(['monthly', 'weekly', 'yearly']),
  startDate: z.string().min(1, 'Start date is required'),
});

type CreateBudgetValues = z.infer<typeof createBudgetSchema>;

function flattenForSelect(
  nodes: CategoryTreeNode[],
  depth = 0,
): Array<{ value: string; label: string }> {
  const result: Array<{ value: string; label: string }> = [];
  for (const node of nodes) {
    result.push({ value: node.id, label: '—'.repeat(depth) + (depth ? ' ' : '') + node.name });
    if (node.children.length > 0) {
      result.push(...flattenForSelect(node.children, depth + 1));
    }
  }
  return result;
}

const periodLabels: Record<string, string> = {
  monthly: 'Monthly',
  weekly: 'Weekly',
  yearly: 'Yearly',
};

export default function BudgetsListPage() {
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);

  const budgetsQuery = useQuery({
    queryKey: ['budgets'],
    queryFn: () => budgetsApi.list(),
  });

  const categoriesQuery = useQuery({
    queryKey: ['categories'],
    queryFn: () => categoriesApi.list(),
  });

  const budgets = budgetsQuery.data?.data ?? [];
  const categories = categoriesQuery.data?.data ?? [];

  const form = useForm<CreateBudgetValues>({
    resolver: zodResolver(createBudgetSchema),
    defaultValues: {
      amount: 0,
      categoryId: '',
      period: 'monthly',
      startDate: new Date().toISOString().split('T')[0],
    },
  });

  const createMutation = useMutation({
    mutationFn: (data: CreateBudgetValues) => budgetsApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['budgets'] });
      toast.success('Budget created');
      setDialogOpen(false);
      form.reset();
    },
    onError: (error: Error) => {
      toast.error(error instanceof ApiError ? error.message : 'Failed to create budget');
    },
  });

  const categoryOptions = flattenForSelect(categories);
  const periodOptions = [
    { value: 'monthly', label: 'Monthly' },
    { value: 'weekly', label: 'Weekly' },
    { value: 'yearly', label: 'Yearly' },
  ];

  return (
    <div>
      <PageHeader
        title="Budgets"
        actions={
          <Button size="sm" onClick={() => setDialogOpen(true)}>
            <Plus size={16} /> Create Budget
          </Button>
        }
      />

      {budgetsQuery.isLoading ? (
        <div className="flex items-center justify-center py-16">
          <Spinner />
        </div>
      ) : budgets.length === 0 ? (
        <EmptyState
          icon={<Wallet size={40} />}
          title="No budgets yet"
          description="Create a budget to track spending against your goals."
          action={{ label: 'Create Budget', onClick: () => setDialogOpen(true) }}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {budgets.map((budget) => (
            <BudgetCard key={budget.id} budget={budget} />
          ))}
        </div>
      )}

      {/* Create Dialog */}
      <Dialog.Root open={dialogOpen} onOpenChange={(open) => {
        if (!open) form.reset();
        setDialogOpen(open);
      }}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 bg-black/60 z-50" />
          <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-md bg-bg-card border border-border rounded-xl p-6 z-50 shadow-xl">
            <Dialog.Title className="text-lg font-semibold text-text-primary mb-4">
              Create Budget
            </Dialog.Title>

            <form onSubmit={form.handleSubmit((v) => createMutation.mutate(v))} className="space-y-4">
              <div>
                <label className="text-xs text-text-secondary mb-1 block">Category</label>
                <Select
                  placeholder="Select a category"
                  options={categoryOptions}
                  error={form.formState.errors.categoryId?.message}
                  {...form.register('categoryId')}
                />
              </div>

              <div>
                <label className="text-xs text-text-secondary mb-1 block">Amount</label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="0.00"
                  error={form.formState.errors.amount?.message}
                  {...form.register('amount')}
                />
              </div>

              <div>
                <label className="text-xs text-text-secondary mb-1 block">Period</label>
                <Select
                  options={periodOptions}
                  error={form.formState.errors.period?.message}
                  {...form.register('period')}
                />
              </div>

              <div>
                <label className="text-xs text-text-secondary mb-1 block">Start Date</label>
                <Input
                  type="date"
                  error={form.formState.errors.startDate?.message}
                  {...form.register('startDate')}
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="ghost" size="sm" onClick={() => setDialogOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={createMutation.isPending}>
                  {createMutation.isPending && <Spinner size="sm" />}
                  Create
                </Button>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}

function BudgetCard({ budget }: { budget: Budget }) {
  const isOverBudget = budget.percentUsed > 100;

  return (
    <Link to="/budgets/$id" params={{ id: budget.id }} className="block">
      <Card className="hover:border-accent/40 transition-colors">
        <CardContent>
          <div className="flex items-start justify-between mb-3">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-text-primary truncate">
                {budget.categoryName}
              </h3>
              {budget.categoryPath.length > 1 && (
                <p className="text-xs text-text-secondary flex items-center gap-1 mt-0.5">
                  {budget.categoryPath.slice(0, -1).map((seg, i) => (
                    <span key={i} className="flex items-center gap-1">
                      {i > 0 && <ChevronRight size={10} />}
                      {seg}
                    </span>
                  ))}
                </p>
              )}
            </div>
            <Badge>{periodLabels[budget.period] ?? budget.period}</Badge>
          </div>

          {/* Progress bar */}
          <div className="mb-3">
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="text-text-secondary">
                {formatCurrency(budget.currentSpend)} / {formatCurrency(budget.amount)}
              </span>
              <span className={cn('font-medium', isOverBudget ? 'text-danger' : 'text-accent')}>
                {formatPercent(budget.percentUsed)}
              </span>
            </div>
            <div className="w-full h-2 bg-bg-elevated rounded-full overflow-hidden">
              <div
                className={cn(
                  'h-full rounded-full transition-all',
                  isOverBudget ? 'bg-danger' : 'bg-accent',
                )}
                style={{ width: `${Math.min(100, budget.percentUsed)}%` }}
              />
            </div>
          </div>

          <div className="flex items-center justify-between text-xs">
            <span className="text-text-secondary">
              Remaining: <AmountDisplay amount={budget.remaining} size="sm" colorize={false} className="text-text-primary" />
            </span>
            <div className="flex items-center gap-1">
              {budget.projectedTotal !== undefined && (
                <span className="text-text-secondary">
                  Proj: {formatCurrency(budget.projectedTotal)}
                </span>
              )}
              {budget.onTrack ? (
                <TrendingUp size={14} className="text-accent" />
              ) : (
                <TrendingDown size={14} className="text-danger" />
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}
