import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams } from '@tanstack/react-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { ResponsiveRadialBar } from '@nivo/radial-bar';
import { ResponsiveBar } from '@nivo/bar';
import {
  Pencil,
  Trash2,
  ChevronRight,
  TrendingUp,
  TrendingDown,
  Wallet,
} from 'lucide-react';
import * as Dialog from '@radix-ui/react-dialog';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card, CardContent, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Spinner } from '@/components/ui/Spinner';
import { EmptyState } from '@/components/ui/EmptyState';
import { AmountDisplay } from '@/components/domain/AmountDisplay';
import { budgetsApi } from '@/api/budgets';
import { ApiError } from '@/api/client';
import { formatCurrency, formatPercent, formatCompactDate } from '@/lib/format';
import { cashflowNivoTheme, CHART_COLORS } from '@/lib/nivoTheme';
import { cn } from '@/lib/cn';

const editBudgetSchema = z.object({
  amount: z.coerce.number().positive('Amount must be positive'),
  period: z.enum(['monthly', 'weekly', 'yearly']),
  startDate: z.string().min(1, 'Start date is required'),
});

type EditBudgetValues = z.infer<typeof editBudgetSchema>;

const periodLabels: Record<string, string> = {
  monthly: 'Monthly',
  weekly: 'Weekly',
  yearly: 'Yearly',
};

export default function BudgetDetailPage() {
  const { id } = useParams({ strict: false }) as { id: string };
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const budgetQuery = useQuery({
    queryKey: ['budgets', id],
    queryFn: () => budgetsApi.get(id),
    enabled: !!id,
  });

  const budget = budgetQuery.data?.data;

  const form = useForm<EditBudgetValues>({
    resolver: zodResolver(editBudgetSchema),
    values: budget
      ? { amount: budget.amount, period: budget.period, startDate: budget.startDate }
      : undefined,
  });

  const updateMutation = useMutation({
    mutationFn: (data: EditBudgetValues) => budgetsApi.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['budgets'] });
      toast.success('Budget updated');
      setEditOpen(false);
    },
    onError: (error: Error) => {
      toast.error(error instanceof ApiError ? error.message : 'Failed to update budget');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => budgetsApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['budgets'] });
      toast.success('Budget deleted');
      navigate({ to: '/budgets' });
    },
    onError: (error: Error) => {
      toast.error(error instanceof ApiError ? error.message : 'Failed to delete budget');
    },
  });

  const radialData = useMemo(() => {
    if (!budget) return [];
    return [
      {
        id: 'Spent',
        data: [{ x: 'usage', y: Math.min(budget.percentUsed, 100) }],
      },
    ];
  }, [budget]);

  const historyData = useMemo(() => {
    if (!budget?.spendingHistory) return [];
    return budget.spendingHistory.slice(-6).map((h) => ({
      period: `${formatCompactDate(h.start)}`,
      spend: h.spend,
      budget: budget.amount,
    }));
  }, [budget]);

  const periodOptions = [
    { value: 'monthly', label: 'Monthly' },
    { value: 'weekly', label: 'Weekly' },
    { value: 'yearly', label: 'Yearly' },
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
                margin={{ top: 20, right: 20, bottom: 40, left: 60 }}
                padding={0.4}
                colors={[CHART_COLORS.accent]}
                borderRadius={4}
                enableGridX={false}
                axisBottom={{
                  tickSize: 0,
                  tickPadding: 8,
                  tickRotation: -45,
                }}
                axisLeft={{
                  tickSize: 0,
                  tickPadding: 8,
                  format: (v) =>
                    `$${Number(v) >= 1000 ? `${(Number(v) / 1000).toFixed(0)}k` : v}`,
                }}
                labelSkipWidth={32}
                labelSkipHeight={16}
                labelTextColor="#1A1A1A"
                markers={[
                  {
                    axis: 'y',
                    value: budget.amount,
                    lineStyle: {
                      stroke: CHART_COLORS.danger,
                      strokeWidth: 2,
                      strokeDasharray: '6 4',
                    },
                    legend: 'Budget',
                    legendPosition: 'top-right',
                    textStyle: {
                      fill: CHART_COLORS.danger,
                      fontSize: 12,
                    },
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
