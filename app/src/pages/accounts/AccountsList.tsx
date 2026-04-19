import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate, Link } from '@tanstack/react-router';
import { Plus, X, Building2 } from 'lucide-react';
import { useState } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';

import { accountsApi, type CreateAccountRequest } from '@/api/accounts';
import { ApiError } from '@/api/client';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Spinner } from '@/components/ui/Spinner';
import { cn } from '@/lib/cn';
import { formatDate } from '@/lib/format';

const createAccountSchema = z.object({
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

type CreateAccountFormData = z.infer<typeof createAccountSchema>;

const typeOptions = [
  { label: 'Checking', value: 'checking' },
  { label: 'Savings', value: 'savings' },
  { label: 'Credit Card', value: 'credit_card' },
  { label: 'Investment', value: 'investment' },
];

export default function AccountsListPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  const accountsQuery = useQuery({
    queryFn: () => accountsApi.list(),
    queryKey: ['accounts'],
  });

  const accounts = accountsQuery.data?.data ?? [];

  const createMutation = useMutation({
    mutationFn: (data: CreateAccountRequest) => accountsApi.create(data),
    onError: (error) => {
      if (error instanceof ApiError) {
        toast.error(error.message);
      } else {
        toast.error('Failed to create account');
      }
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
      toast.success('Account created');
      setIsCreateOpen(false);
      navigate({ params: { id: result.data.id }, to: '/accounts/$id' });
    },
  });

  const {
    control,
    formState: { errors },
    handleSubmit,
    register,
    reset,
  } = useForm<CreateAccountFormData>({
    defaultValues: {
      currency: 'CAD',
      expenseSign: 'negative',
      institution: '',
      name: '',
      type: undefined,
    },
    resolver: zodResolver(createAccountSchema),
  });

  const onSubmit = (data: CreateAccountFormData) => {
    createMutation.mutate(data);
  };

  const handleOpenCreate = () => {
    reset();
    setIsCreateOpen(true);
  };

  return (
    <div>
      <PageHeader
        title="Accounts"
        actions={
          <Button onClick={handleOpenCreate}>
            <Plus size={16} />
            Add Account
          </Button>
        }
      />

      {accountsQuery.isLoading ? (
        <div className="flex items-center justify-center py-20">
          <Spinner size="lg" />
        </div>
      ) : accounts.length === 0 ? (
        <EmptyState
          icon={<Building2 size={40} />}
          title="No accounts yet"
          description="Add your first bank account to start tracking transactions."
          action={{ label: 'Add Account', onClick: handleOpenCreate }}
        />
      ) : (
        <div className="space-y-3">
          {accounts.map((account) => (
            <Link
              key={account.id}
              to="/accounts/$id"
              params={{ id: account.id }}
              className="block"
            >
              <Card className="hover:border-accent/40 transition-colors cursor-pointer">
                <CardContent>
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-text-primary truncate">
                        {account.name}
                      </p>
                      <p className="text-sm text-text-secondary mt-0.5">
                        {account.institution}
                      </p>
                      <div className="flex items-center gap-2 mt-2 flex-wrap">
                        <StatusBadge status={account.type} />
                        <Badge>{account.currency}</Badge>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-xs text-text-secondary">
                        {account.statementCount} statements
                        {account.transactionCount != null && (
                          <> · {account.transactionCount} txns</>
                        )}
                      </p>
                      {account.latestStatementDate && (
                        <p className="text-xs text-text-secondary mt-1">
                          Latest: {formatDate(account.latestStatementDate)}
                        </p>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}

      {/* Create Account Dialog */}
      {isCreateOpen && (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/50"
            onClick={() => setIsCreateOpen(false)}
          />
          <div className="fixed inset-x-4 top-1/2 -translate-y-1/2 z-50 mx-auto max-w-md rounded-xl border border-border bg-bg-card p-6 shadow-xl">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-lg font-semibold text-text-primary">
                Create Account
              </h2>
              <button
                onClick={() => setIsCreateOpen(false)}
                className="text-text-secondary hover:text-text-primary transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
              <div>
                <label className="text-xs font-medium text-text-secondary mb-1 block">
                  Name
                </label>
                <Input
                  placeholder="e.g. Main Checking"
                  error={errors.name?.message}
                  {...register('name')}
                />
              </div>

              <div>
                <label className="text-xs font-medium text-text-secondary mb-1 block">
                  Institution
                </label>
                <Input
                  placeholder="e.g. TD Bank"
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
                  placeholder="CAD"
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
                  onClick={() => setIsCreateOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={createMutation.isPending}>
                  {createMutation.isPending ? (
                    <Spinner size="sm" />
                  ) : (
                    'Create'
                  )}
                </Button>
              </div>
            </form>
          </div>
        </>
      )}
    </div>
  );
}
