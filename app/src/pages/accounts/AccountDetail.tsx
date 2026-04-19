import { zodResolver } from '@hookform/resolvers/zod';
import { ResponsiveLine } from '@nivo/line';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useParams, useNavigate, Link } from '@tanstack/react-router';
import {
  ArrowLeft,
  Edit2,
  ExternalLink,
  FileText,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useState, useMemo } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';

import { accountsApi, type UpdateAccountRequest } from '@/api/accounts';
import { ApiError } from '@/api/client';
import { dashboardApi } from '@/api/dashboard';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Spinner } from '@/components/ui/Spinner';
import { cn } from '@/lib/cn';
import { formatDate, formatFileSize } from '@/lib/format';
import { cashflowNivoTheme, CHART_COLORS } from '@/lib/nivoTheme';

const editAccountSchema = z.object({
  currency: z.string().min(1, 'Currency is required'),
  expenseSign: z.enum(['negative', 'positive'], {
    required_error: 'Expense sign is required',
  }),
  institution: z.string().min(1, 'Institution is required'),
  name: z.string().min(1, 'Name is required'),
  type: z.enum(['checking', 'savings', 'credit_card', 'investment'], {
    required_error: 'Account type is required',
  }),
});

type EditAccountFormData = z.infer<typeof editAccountSchema>;

const typeOptions = [
  { label: 'Checking', value: 'checking' },
  { label: 'Savings', value: 'savings' },
  { label: 'Credit Card', value: 'credit_card' },
  { label: 'Investment', value: 'investment' },
];

export default function AccountDetailPage() {
  const { id } = useParams({ from: '/authenticated/accounts/$id' });
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);

  const accountQuery = useQuery({
    queryFn: () => accountsApi.get(id),
    queryKey: ['accounts', id],
  });

  const filesQuery = useQuery({
    queryFn: () => accountsApi.listFiles(id),
    queryKey: ['accounts', id, 'files'],
  });

  const spendingQuery = useQuery({
    queryFn: () => dashboardApi.spendingOverTime({ accountId: id }),
    queryKey: ['dashboard', 'spending-over-time', { accountId: id }],
  });

  const account = accountQuery.data?.data;
  const files = filesQuery.data?.data ?? [];
  const spendingData = spendingQuery.data?.data;

  const refreshWatchMutation = useMutation({
    mutationFn: () => accountsApi.refreshWatch(id),
    onError: (error) => {
      if (error instanceof ApiError) {
        toast.error(error.message);
      } else {
        toast.error('Failed to refresh watch');
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['accounts', id] });
      toast.success('Drive watch refreshed');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => accountsApi.delete(id),
    onError: (error) => {
      if (error instanceof ApiError) {
        toast.error(error.message);
      } else {
        toast.error('Failed to delete account');
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
      toast.success('Account deleted');
      navigate({ to: '/accounts' });
    },
  });

  const updateMutation = useMutation({
    mutationFn: (data: UpdateAccountRequest) => accountsApi.update(id, data),
    onError: (error) => {
      if (error instanceof ApiError) {
        toast.error(error.message);
      } else {
        toast.error('Failed to update account');
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['accounts', id] });
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
      toast.success('Account updated');
      setIsEditOpen(false);
    },
  });

  const {
    control,
    formState: { errors },
    handleSubmit,
    register,
    reset,
  } = useForm<EditAccountFormData>({
    resolver: zodResolver(editAccountSchema),
  });

  const handleOpenEdit = () => {
    if (!account) return;
    reset({
      currency: account.currency,
      expenseSign: account.expenseSign,
      institution: account.institution,
      name: account.name,
      type: account.type,
    });
    setIsEditOpen(true);
  };

  const onEditSubmit = (data: EditAccountFormData) => {
    updateMutation.mutate(data);
  };

  const lineData = useMemo(() => {
    if (!spendingData) return [];
    return [
      {
        color: CHART_COLORS.income,
        data: spendingData.map((d) => ({ x: d.groupLabel, y: d.totalIncome })),
        id: 'Income',
      },
      {
        color: CHART_COLORS.expense,
        data: spendingData.map((d) => ({
          x: d.groupLabel,
          y: Math.abs(d.totalExpenses),
        })),
        id: 'Expenses',
      },
    ];
  }, [spendingData]);

  if (accountQuery.isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Spinner size="lg" />
      </div>
    );
  }

  if (!account) {
    return (
      <div className="text-center py-20">
        <p className="text-text-secondary">Account not found</p>
        <Button
          variant="link"
          className="mt-4"
          onClick={() => navigate({ to: '/accounts' })}
        >
          Back to Accounts
        </Button>
      </div>
    );
  }

  const isWatchActive = account.driveWatch?.active ?? false;

  return (
    <div>
      <PageHeader
        title={account.name}
        description={account.institution}
        actions={
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={handleOpenEdit}>
              <Edit2 size={14} />
              Edit
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsDeleteConfirmOpen(true)}
              className="text-danger hover:text-danger"
            >
              <Trash2 size={14} />
              Delete
            </Button>
          </div>
        }
      />

      <div className="mb-6">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate({ to: '/accounts' })}
        >
          <ArrowLeft size={14} />
          All Accounts
        </Button>
      </div>

      {/* Account Info */}
      <div className="flex items-center gap-2 flex-wrap mb-6">
        <StatusBadge status={account.type} />
        <Badge>{account.currency}</Badge>
        {account.driveFolderUrl && (
          <a
            href={account.driveFolderUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs text-accent hover:underline"
          >
            <ExternalLink size={12} />
            Drive Folder
          </a>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
        {/* Drive Watch Status */}
        <Card>
          <div className="flex items-center justify-between mb-3">
            <CardTitle>Drive Watch</CardTitle>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => refreshWatchMutation.mutate()}
              disabled={refreshWatchMutation.isPending}
            >
              {refreshWatchMutation.isPending ? (
                <Spinner size="sm" />
              ) : (
                <RefreshCw size={14} />
              )}
              Refresh
            </Button>
          </div>
          <CardContent>
            <div className="flex items-center gap-2">
              <span
                className={cn(
                  'h-2.5 w-2.5 rounded-full shrink-0',
                  isWatchActive ? 'bg-accent' : 'bg-danger',
                )}
              />
              <span className="text-sm text-text-primary">
                {isWatchActive ? 'Active' : 'Inactive'}
              </span>
            </div>
            {account.driveWatch?.expiresAt && (
              <p className="text-xs text-text-secondary mt-1">
                Expires: {formatDate(account.driveWatch.expiresAt)}
              </p>
            )}
          </CardContent>
        </Card>

        {/* Quick Actions */}
        <Card>
          <CardTitle className="mb-3">Quick Actions</CardTitle>
          <CardContent className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                navigate({
                  search: { accountId: id, upload: true },
                  to: '/statements',
                })
              }
            >
              <Upload size={14} />
              Upload Statement
            </Button>
            <Link to="/transactions" search={{ accountId: id }}>
              <Button variant="outline" size="sm">
                <ArrowLeft size={14} className="rotate-180" />
                View Transactions
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>

      {/* Spending Trend */}
      <Card className="mb-4">
        <CardTitle className="mb-4">Spending Trend</CardTitle>
        <CardContent>
          <div className="h-64">
            {spendingQuery.isLoading ? (
              <div className="flex items-center justify-center h-full">
                <Spinner />
              </div>
            ) : lineData.length > 0 &&
              lineData[0]!.data.length > 0 ? (
              <ResponsiveLine
                data={lineData}
                theme={cashflowNivoTheme}
                margin={{ bottom: 30, left: 60, right: 20, top: 10 }}
                xScale={{ type: 'point' }}
                yScale={{ max: 'auto', min: 0, type: 'linear' }}
                colors={[CHART_COLORS.income, CHART_COLORS.expense]}
                enableArea
                areaOpacity={0.1}
                pointSize={6}
                pointBorderWidth={2}
                pointBorderColor={{ from: 'serieColor' }}
                pointColor="#242424"
                useMesh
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
              />
            ) : (
              <p className="text-center text-text-secondary text-sm pt-20">
                No spending data yet
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Recent Statements */}
      <Card className="mb-4">
        <CardTitle className="mb-4">Recent Statements</CardTitle>
        <CardContent>
          {account.recentStatements.length === 0 ? (
            <p className="text-sm text-text-secondary">No statements yet</p>
          ) : (
            <div className="space-y-2">
              {account.recentStatements.map((stmt) => (
                <div
                  key={stmt.id}
                  className="flex items-center justify-between py-2 -mx-2 px-2 rounded-lg hover:bg-bg-elevated transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <FileText
                      size={16}
                      className="text-text-secondary shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-text-primary truncate">
                        {stmt.fileName}
                      </p>
                      <p className="text-xs text-text-secondary">
                        {formatDate(stmt.createdAt)} ·{' '}
                        {stmt.transactionCount} txns
                      </p>
                    </div>
                  </div>
                  <StatusBadge status={stmt.status} />
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Drive Files */}
      <Card className="mb-4">
        <CardTitle className="mb-4">Drive Files</CardTitle>
        <CardContent>
          {filesQuery.isLoading ? (
            <Spinner />
          ) : files.length === 0 ? (
            <p className="text-sm text-text-secondary">No files in Drive</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left">
                    <th className="pb-2 font-medium text-text-secondary">
                      Name
                    </th>
                    <th className="pb-2 font-medium text-text-secondary">
                      Type
                    </th>
                    <th className="pb-2 font-medium text-text-secondary">
                      Size
                    </th>
                    <th className="pb-2 font-medium text-text-secondary">
                      Created
                    </th>
                    <th className="pb-2" />
                  </tr>
                </thead>
                <tbody>
                  {files.map((file) => (
                    <tr
                      key={file.id}
                      className="border-b border-border/50 last:border-0"
                    >
                      <td className="py-2 text-text-primary max-w-[200px] truncate">
                        {file.name}
                      </td>
                      <td className="py-2 text-text-secondary">
                        {file.mimeType.split('/').pop()}
                      </td>
                      <td className="py-2 text-text-secondary">
                        {formatFileSize(file.size)}
                      </td>
                      <td className="py-2 text-text-secondary">
                        {formatDate(file.createdTime)}
                      </td>
                      <td className="py-2 text-right">
                        <a
                          href={file.webViewLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-accent hover:underline text-xs"
                        >
                          Open
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Edit Dialog */}
      {isEditOpen && (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/50"
            onClick={() => setIsEditOpen(false)}
          />
          <div className="fixed inset-x-4 top-1/2 -translate-y-1/2 z-50 mx-auto max-w-md rounded-xl border border-border bg-bg-card p-6 shadow-xl">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-lg font-semibold text-text-primary">
                Edit Account
              </h2>
              <button
                onClick={() => setIsEditOpen(false)}
                className="text-text-secondary hover:text-text-primary transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            <form
              onSubmit={handleSubmit(onEditSubmit)}
              className="space-y-5"
            >
              <div>
                <label className="text-xs font-medium text-text-secondary mb-1 block">
                  Name
                </label>
                <Input
                  error={errors.name?.message}
                  {...register('name')}
                />
              </div>

              <div>
                <label className="text-xs font-medium text-text-secondary mb-1 block">
                  Institution
                </label>
                <Input
                  error={errors.institution?.message}
                  {...register('institution')}
                />
              </div>

              <div>
                <label className="text-xs font-medium text-text-secondary mb-1 block">
                  Type
                </label>
                <Controller
                  name="type"
                  control={control}
                  render={({ field, fieldState }) => (
                    <Select
                      options={typeOptions}
                      placeholder="Select type"
                      error={fieldState.error?.message}
                      {...field}
                    />
                  )}
                />
              </div>

              <div>
                <label className="text-xs font-medium text-text-secondary mb-1 block">
                  Currency
                </label>
                <Input
                  error={errors.currency?.message}
                  {...register('currency')}
                />
              </div>

              <div>
                <label className="text-xs font-medium text-text-secondary mb-2 block">
                  Expense Sign
                </label>
                <Controller
                  name="expenseSign"
                  control={control}
                  render={({ field, fieldState }) => (
                    <div>
                      <div className="flex gap-4">
                        <label
                          className={cn(
                            'flex items-center gap-2 cursor-pointer rounded-lg border px-4 py-2.5 text-sm transition-colors',
                            field.value === 'negative'
                              ? 'border-accent text-accent bg-accent-muted'
                              : 'border-border text-text-secondary hover:border-text-secondary',
                          )}
                        >
                          <input
                            type="radio"
                            value="negative"
                            checked={field.value === 'negative'}
                            onChange={field.onChange}
                            className="sr-only"
                          />
                          Negative
                        </label>
                        <label
                          className={cn(
                            'flex items-center gap-2 cursor-pointer rounded-lg border px-4 py-2.5 text-sm transition-colors',
                            field.value === 'positive'
                              ? 'border-accent text-accent bg-accent-muted'
                              : 'border-border text-text-secondary hover:border-text-secondary',
                          )}
                        >
                          <input
                            type="radio"
                            value="positive"
                            checked={field.value === 'positive'}
                            onChange={field.onChange}
                            className="sr-only"
                          />
                          Positive
                        </label>
                      </div>
                      {fieldState.error?.message && (
                        <p className="mt-1 text-xs text-danger">
                          {fieldState.error.message}
                        </p>
                      )}
                    </div>
                  )}
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setIsEditOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={updateMutation.isPending}>
                  {updateMutation.isPending ? (
                    <Spinner size="sm" />
                  ) : (
                    'Save'
                  )}
                </Button>
              </div>
            </form>
          </div>
        </>
      )}

      {/* Delete Confirmation */}
      {isDeleteConfirmOpen && (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/50"
            onClick={() => setIsDeleteConfirmOpen(false)}
          />
          <div className="fixed inset-x-4 top-1/2 -translate-y-1/2 z-50 mx-auto max-w-sm rounded-xl border border-border bg-bg-card p-6 shadow-xl">
            <h2 className="text-lg font-semibold text-text-primary mb-2">
              Delete Account
            </h2>
            <p className="text-sm text-text-secondary mb-6">
              Are you sure you want to delete{' '}
              <span className="font-medium text-text-primary">
                {account.name}
              </span>
              ? This action cannot be undone.
            </p>
            <div className="flex justify-end gap-2">
              <Button
                variant="ghost"
                onClick={() => setIsDeleteConfirmOpen(false)}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                onClick={() => deleteMutation.mutate()}
                disabled={deleteMutation.isPending}
              >
                {deleteMutation.isPending ? (
                  <Spinner size="sm" />
                ) : (
                  'Delete'
                )}
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
