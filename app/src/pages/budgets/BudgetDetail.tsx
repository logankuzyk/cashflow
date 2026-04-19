import { zodResolver } from '@hookform/resolvers/zod';
import { ResponsiveBar } from '@nivo/bar';
import { ResponsiveRadialBar } from '@nivo/radial-bar';
import * as Dialog from '@radix-ui/react-dialog';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams } from '@tanstack/react-router';
import {
  Pencil,
  Plus,
  Trash2,
  ChevronRight,
  TrendingUp,
  TrendingDown,
  Wallet,
} from 'lucide-react';
import { useState, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';

import { budgetsApi, type BudgetPlannedItem } from '@/api/budgets';
import { ApiError } from '@/api/client';
import { AmountDisplay } from '@/components/domain/AmountDisplay';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardTitle } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Spinner } from '@/components/ui/Spinner';
import { cn } from '@/lib/cn';
import { formatCurrency, formatPercent, formatCompactDate } from '@/lib/format';
import { cashflowNivoTheme, CHART_COLORS } from '@/lib/nivoTheme';

const editBudgetSchema = z.object({
  amount: z.coerce.number().positive('Amount must be positive'),
  period: z.enum(['monthly', 'weekly', 'yearly']),
  startDate: z.string().min(1, 'Start date is required'),
});

type EditBudgetValues = z.infer<typeof editBudgetSchema>;

const plannedItemSchema = z.object({
  amount: z.coerce.number().positive('Amount must be positive'),
  dueDay: z.string().optional(),
  label: z.string().min(1, 'Label is required'),
});

type PlannedItemFormValues = z.infer<typeof plannedItemSchema>;

function parseDueDay(raw: string | undefined): number | undefined {
  if (raw === undefined || raw.trim() === '') {
    return undefined;
  }
  const n = Number(raw);
  if (!Number.isFinite(n)) {
    return undefined;
  }
  const d = Math.floor(n);
  if (d < 1 || d > 31) {
    return undefined;
  }
  return d;
}

/** For PATCH: empty input clears due day in Firestore. */
function parseDueDayForUpdate(raw: string | undefined): number | null | undefined {
  if (raw === undefined || raw.trim() === '') {
    return null;
  }
  return parseDueDay(raw) ?? null;
}

const periodLabels: Record<string, string> = {
  monthly: 'Monthly',
  weekly: 'Weekly',
  yearly: 'Yearly',
};

export default function BudgetDetailPage() {
  const { id } = useParams({ from: '/authenticated/budgets/$id' });
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [plannedAddOpen, setPlannedAddOpen] = useState(false);
  const [plannedEditItem, setPlannedEditItem] = useState<BudgetPlannedItem | null>(null);
  const [plannedDeleteItem, setPlannedDeleteItem] = useState<BudgetPlannedItem | null>(null);

  const budgetQuery = useQuery({
    enabled: !!id,
    queryFn: () => budgetsApi.get(id),
    queryKey: ['budgets', id],
  });

  const budget = budgetQuery.data?.data;

  const plannedItemsQuery = useQuery({
    enabled: !!id,
    queryFn: () => budgetsApi.listPlannedItems(id),
    queryKey: ['budgets', id, 'planned-items'],
  });

  const plannedItems = plannedItemsQuery.data?.data ?? [];

  const form = useForm<EditBudgetValues>({
    resolver: zodResolver(editBudgetSchema),
    values: budget
      ? { amount: budget.amount, period: budget.period, startDate: budget.startDate }
      : undefined,
  });

  const updateMutation = useMutation({
    mutationFn: (data: EditBudgetValues) => budgetsApi.update(id, data),
    onError: (error: Error) => {
      toast.error(error instanceof ApiError ? error.message : 'Failed to update budget');
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['budgets'] });
      toast.success('Budget updated');
      setEditOpen(false);
    },
  });

  const plannedForm = useForm<PlannedItemFormValues>({
    defaultValues: { amount: 0, dueDay: '', label: '' },
    resolver: zodResolver(plannedItemSchema),
  });

  const plannedEditForm = useForm<PlannedItemFormValues>({
    resolver: zodResolver(plannedItemSchema),
  });

  const createPlannedMutation = useMutation({
    mutationFn: (values: PlannedItemFormValues) => {
      const dueDay = parseDueDay(values.dueDay);
      return budgetsApi.createPlannedItem(id, {
        amount: values.amount,
        dueDay: dueDay === undefined ? undefined : dueDay,
        label: values.label,
      });
    },
    onError: (error: Error) => {
      toast.error(error instanceof ApiError ? error.message : 'Failed to add planned item');
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['budgets', id, 'planned-items'] });
      toast.success('Planned item added');
      setPlannedAddOpen(false);
      plannedForm.reset({ amount: 0, dueDay: '', label: '' });
    },
  });

  const updatePlannedMutation = useMutation({
    mutationFn: ({
      itemId,
      values,
    }: {
      itemId: string;
      values: PlannedItemFormValues;
    }) => {
      const dueDay = parseDueDayForUpdate(values.dueDay);
      return budgetsApi.updatePlannedItem(id, itemId, {
        amount: values.amount,
        dueDay,
        label: values.label,
      });
    },
    onError: (error: Error) => {
      toast.error(error instanceof ApiError ? error.message : 'Failed to update planned item');
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['budgets', id, 'planned-items'] });
      toast.success('Planned item updated');
      setPlannedEditItem(null);
    },
  });

  const deletePlannedMutation = useMutation({
    mutationFn: (itemId: string) => budgetsApi.deletePlannedItem(id, itemId),
    onError: (error: Error) => {
      toast.error(error instanceof ApiError ? error.message : 'Failed to remove planned item');
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['budgets', id, 'planned-items'] });
      toast.success('Planned item removed');
      setPlannedDeleteItem(null);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => budgetsApi.delete(id),
    onError: (error: Error) => {
      toast.error(error instanceof ApiError ? error.message : 'Failed to delete budget');
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['budgets'] });
      toast.success('Budget deleted');
      navigate({ to: '/budgets' });
    },
  });

  const radialData = useMemo(() => {
    if (!budget) return [];
    return [
      {
        data: [{ x: 'usage', y: Math.min(budget.percentUsed, 100) }],
        id: 'Spent',
      },
    ];
  }, [budget]);

  const historyData = useMemo(() => {
    if (!budget?.spendingHistory) return [];
    return budget.spendingHistory.slice(-6).map((h) => ({
      budget: budget.amount,
      period: `${formatCompactDate(h.start)}`,
      spend: h.spend,
    }));
  }, [budget]);

  const periodOptions = [
    { label: 'Monthly', value: 'monthly' },
    { label: 'Weekly', value: 'weekly' },
    { label: 'Yearly', value: 'yearly' },
  ];

  if (budgetQuery.isLoading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Spinner />
      </div>
    );
  }

  if (!budget) {
    return (
      <EmptyState
        icon={<Wallet size={40} />}
        title="Budget not found"
        action={{ label: 'Back to Budgets', onClick: () => navigate({ to: '/budgets' }) }}
      />
    );
  }

  const isOverBudget = budget.percentUsed > 100;

  return (
    <div>
      {/* Category path breadcrumb */}
      {budget.categoryPath.length > 0 && (
        <nav className="flex items-center gap-1 text-sm text-text-secondary mb-4 flex-wrap">
          {budget.categoryPath.map((seg, i) => (
            <span key={i} className="flex items-center gap-1">
              {i > 0 && <ChevronRight size={14} />}
              {seg}
            </span>
          ))}
        </nav>
      )}

      <PageHeader
        title={budget.categoryName}
        actions={
          <div className="flex items-center gap-2">
            <Badge>{periodLabels[budget.period] ?? budget.period}</Badge>
            <AmountDisplay amount={-budget.amount} colorize={false} className="text-text-primary font-bold" />
            <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
              <Pencil size={14} /> Edit
            </Button>
            <Button variant="destructive" size="sm" onClick={() => setDeleteOpen(true)}>
              <Trash2 size={14} /> Delete
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-6">
        {/* Circular progress */}
        <Card className="flex flex-col items-center justify-center">
          <CardContent className="w-full">
            <div className="h-48 relative">
              <ResponsiveRadialBar
                data={radialData}
                theme={cashflowNivoTheme}
                maxValue={100}
                valueFormat={(v) => `${Math.round(v)}%`}
                startAngle={-90}
                endAngle={270}
                innerRadius={0.65}
                padding={0.3}
                colors={[isOverBudget ? CHART_COLORS.danger : CHART_COLORS.accent]}
                tracksColor="rgba(255,255,255,0.08)"
                enableRadialGrid={false}
                enableCircularGrid={false}
                radialAxisStart={null}
                circularAxisOuter={null}
              />
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className={cn('text-2xl font-bold', isOverBudget ? 'text-danger' : 'text-accent')}>
                  {formatPercent(budget.percentUsed)}
                </span>
                <span className="text-xs text-text-secondary">used</span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Stats */}
        <Card className="lg:col-span-2">
          <CardTitle className="mb-4">Budget Details</CardTitle>
          <CardContent>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-xs text-text-secondary mb-1">Current Spend</p>
                <AmountDisplay amount={-budget.currentSpend} size="md" />
              </div>
              <div>
                <p className="text-xs text-text-secondary mb-1">Budget Amount</p>
                <p className="text-base font-mono font-medium text-text-primary">
                  {formatCurrency(budget.amount)}
                </p>
              </div>
              <div>
                <p className="text-xs text-text-secondary mb-1">Remaining</p>
                <AmountDisplay
                  amount={budget.remaining}
                  size="md"
                  colorize
                />
              </div>
              <div>
                <p className="text-xs text-text-secondary mb-1">Daily Rate</p>
                <p className="text-base font-mono font-medium text-text-primary">
                  {budget.dailyRate !== undefined ? formatCurrency(budget.dailyRate) : '—'}/day
                </p>
              </div>
              <div>
                <p className="text-xs text-text-secondary mb-1">Projected Total</p>
                <p className="text-base font-mono font-medium text-text-primary">
                  {budget.projectedTotal !== undefined ? formatCurrency(budget.projectedTotal) : '—'}
                </p>
              </div>
              <div>
                <p className="text-xs text-text-secondary mb-1">Status</p>
                <div className="flex items-center gap-1">
                  {budget.onTrack ? (
                    <>
                      <TrendingUp size={16} className="text-accent" />
                      <span className="text-sm font-medium text-accent">On Track</span>
                    </>
                  ) : (
                    <>
                      <TrendingDown size={16} className="text-danger" />
                      <span className="text-sm font-medium text-danger">Over Budget</span>
                    </>
                  )}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Spending History Chart */}
      <Card className="mt-6">
        <div className="flex items-center justify-between mb-4 gap-2 flex-wrap">
          <CardTitle>Planned line items</CardTitle>
          <Button type="button" variant="outline" size="sm" onClick={() => setPlannedAddOpen(true)}>
            <Plus size={14} /> Add
          </Button>
        </div>
        <CardContent>
          {plannedItemsQuery.isLoading ? (
            <div className="flex justify-center py-8">
              <Spinner />
            </div>
          ) : plannedItems.length === 0 ? (
            <p className="text-sm text-text-secondary">
              No planned items yet. Add recurring or expected costs to track progress against actual
              spend in this budget period (matches use memo text when possible).
            </p>
          ) : (
            <div className="space-y-3">
              {plannedItems.map((item) => {
                const pct =
                  item.amount > 0 ? Math.min(100, (item.actualSpend / item.amount) * 100) : 0;
                const over = item.actualSpend > item.amount;
                return (
                  <div
                    key={item.id}
                    className="rounded-lg border border-border p-3 flex flex-col sm:flex-row sm:items-center gap-3 justify-between"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-text-primary truncate">{item.label}</p>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-text-secondary mt-1">
                        <span>
                          Planned:{' '}
                          <span className="font-mono text-text-primary">{formatCurrency(item.amount)}</span>
                        </span>
                        <span>
                          Actual:{' '}
                          <span
                            className={cn(
                              'font-mono',
                              over ? 'text-danger' : 'text-text-primary',
                            )}
                          >
                            {formatCurrency(item.actualSpend)}
                          </span>
                        </span>
                        {item.dueDay != null && <span>Due day: {item.dueDay}</span>}
                      </div>
                      <div className="mt-2 h-1.5 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className={cn(
                            'h-full rounded-full transition-all',
                            over ? 'bg-danger' : 'bg-accent',
                          )}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setPlannedEditItem(item);
                          plannedEditForm.reset({
                            amount: item.amount,
                            dueDay: item.dueDay != null ? String(item.dueDay) : '',
                            label: item.label,
                          });
                        }}
                      >
                        <Pencil size={14} />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setPlannedDeleteItem(item)}
                      >
                        <Trash2 size={14} />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {historyData.length > 0 && (
        <Card>
          <CardTitle className="mb-4">Spending History</CardTitle>
          <CardContent>
            <div className="h-64">
              <ResponsiveBar
                data={historyData}
                keys={['spend']}
                indexBy="period"
                theme={cashflowNivoTheme}
                margin={{ bottom: 40, left: 60, right: 20, top: 20 }}
                padding={0.4}
                colors={[CHART_COLORS.accent]}
                borderRadius={4}
                enableGridX={false}
                axisBottom={{
                  tickPadding: 8,
                  tickRotation: -45,
                  tickSize: 0,
                }}
                axisLeft={{
                  format: (v) =>
                    `$${Number(v) >= 1000 ? `${(Number(v) / 1000).toFixed(0)}k` : v}`,
                  tickPadding: 8,
                  tickSize: 0,
                }}
                labelSkipWidth={32}
                labelSkipHeight={16}
                labelTextColor="#1A1A1A"
                markers={[
                  {
                    axis: 'y',
                    legend: 'Budget',
                    legendPosition: 'top-right',
                    lineStyle: {
                      stroke: CHART_COLORS.danger,
                      strokeDasharray: '6 4',
                      strokeWidth: 2,
                    },
                    textStyle: {
                      fill: CHART_COLORS.danger,
                      fontSize: 12,
                    },
                    value: budget.amount,
                  },
                ]}
              />
            </div>
          </CardContent>
        </Card>
      )}

      {/* Edit Dialog */}
      <Dialog.Root open={editOpen} onOpenChange={setEditOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 bg-black/60 z-50" />
          <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-md bg-bg-card border border-border rounded-xl p-6 z-50 shadow-xl">
            <Dialog.Title className="text-lg font-semibold text-text-primary mb-4">
              Edit Budget
            </Dialog.Title>
            <form onSubmit={form.handleSubmit((v) => updateMutation.mutate(v))} className="space-y-4">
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

      {/* Add planned item */}
      <Dialog.Root open={plannedAddOpen} onOpenChange={setPlannedAddOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 bg-black/60 z-50" />
          <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-md bg-bg-card border border-border rounded-xl p-6 z-50 shadow-xl">
            <Dialog.Title className="text-lg font-semibold text-text-primary mb-4">
              Add planned item
            </Dialog.Title>
            <form
              onSubmit={plannedForm.handleSubmit((v) => createPlannedMutation.mutate(v))}
              className="space-y-4"
            >
              <div>
                <label className="text-xs text-text-secondary mb-1 block">Label</label>
                <Input
                  placeholder="e.g. Rent, Subscription"
                  error={plannedForm.formState.errors.label?.message}
                  {...plannedForm.register('label')}
                />
              </div>
              <div>
                <label className="text-xs text-text-secondary mb-1 block">Amount</label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  error={plannedForm.formState.errors.amount?.message}
                  {...plannedForm.register('amount')}
                />
              </div>
              <div>
                <label className="text-xs text-text-secondary mb-1 block">
                  Due day of month (optional)
                </label>
                <Input
                  type="number"
                  min={1}
                  max={31}
                  placeholder="1–31"
                  error={plannedForm.formState.errors.dueDay?.message}
                  {...plannedForm.register('dueDay')}
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="ghost" size="sm" onClick={() => setPlannedAddOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={createPlannedMutation.isPending}>
                  {createPlannedMutation.isPending && <Spinner size="sm" />}
                  Add
                </Button>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* Edit planned item */}
      <Dialog.Root
        open={!!plannedEditItem}
        onOpenChange={(open) => {
          if (!open) {
            setPlannedEditItem(null);
          }
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 bg-black/60 z-50" />
          <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-md bg-bg-card border border-border rounded-xl p-6 z-50 shadow-xl">
            <Dialog.Title className="text-lg font-semibold text-text-primary mb-4">
              Edit planned item
            </Dialog.Title>
            {plannedEditItem && (
              <form
                onSubmit={plannedEditForm.handleSubmit((v) =>
                  updatePlannedMutation.mutate({ itemId: plannedEditItem.id, values: v }),
                )}
                className="space-y-4"
              >
                <div>
                  <label className="text-xs text-text-secondary mb-1 block">Label</label>
                  <Input
                    error={plannedEditForm.formState.errors.label?.message}
                    {...plannedEditForm.register('label')}
                  />
                </div>
                <div>
                  <label className="text-xs text-text-secondary mb-1 block">Amount</label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    error={plannedEditForm.formState.errors.amount?.message}
                    {...plannedEditForm.register('amount')}
                  />
                </div>
                <div>
                  <label className="text-xs text-text-secondary mb-1 block">
                    Due day of month (optional)
                  </label>
                  <Input
                    type="number"
                    min={1}
                    max={31}
                    placeholder="1–31"
                    error={plannedEditForm.formState.errors.dueDay?.message}
                    {...plannedEditForm.register('dueDay')}
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="ghost" size="sm" onClick={() => setPlannedEditItem(null)}>
                    Cancel
                  </Button>
                  <Button type="submit" size="sm" disabled={updatePlannedMutation.isPending}>
                    {updatePlannedMutation.isPending && <Spinner size="sm" />}
                    Save
                  </Button>
                </div>
              </form>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* Delete planned item */}
      <Dialog.Root
        open={!!plannedDeleteItem}
        onOpenChange={(open) => {
          if (!open) {
            setPlannedDeleteItem(null);
          }
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 bg-black/60 z-50" />
          <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-sm bg-bg-card border border-border rounded-xl p-6 z-50 shadow-xl">
            <Dialog.Title className="text-lg font-semibold text-text-primary mb-2">
              Remove planned item
            </Dialog.Title>
            <Dialog.Description className="text-sm text-text-secondary mb-6">
              Remove{' '}
              <span className="font-medium text-text-primary">{plannedDeleteItem?.label}</span> from
              this budget?
            </Dialog.Description>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setPlannedDeleteItem(null)}>
                Cancel
              </Button>
              <Button
                variant="destructive"
                size="sm"
                disabled={deletePlannedMutation.isPending}
                onClick={() => {
                  if (plannedDeleteItem) {
                    deletePlannedMutation.mutate(plannedDeleteItem.id);
                  }
                }}
              >
                {deletePlannedMutation.isPending && <Spinner size="sm" />}
                Remove
              </Button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* Delete Confirmation Dialog */}
      <Dialog.Root open={deleteOpen} onOpenChange={setDeleteOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 bg-black/60 z-50" />
          <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-sm bg-bg-card border border-border rounded-xl p-6 z-50 shadow-xl">
            <Dialog.Title className="text-lg font-semibold text-text-primary mb-2">
              Delete Budget
            </Dialog.Title>
            <Dialog.Description className="text-sm text-text-secondary mb-6">
              Are you sure you want to delete the budget for{' '}
              <span className="font-medium text-text-primary">{budget.categoryName}</span>?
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
