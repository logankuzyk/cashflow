import { useState, useCallback, useRef } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Upload, FileText, ChevronDown, AlertTriangle } from 'lucide-react';
import { z } from 'zod';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { PageHeader } from '@/components/layout/PageHeader';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Select } from '@/components/ui/Select';
import { Input } from '@/components/ui/Input';
import { Spinner } from '@/components/ui/Spinner';
import { EmptyState } from '@/components/ui/EmptyState';
import { statementsApi } from '@/api/statements';
import { accountsApi, type AccountListItem } from '@/api/accounts';
import { ApiError } from '@/api/client';
import { usePaginated } from '@/hooks/usePaginated';
import { formatDate, formatCompactDate } from '@/lib/format';
import { cn } from '@/lib/cn';
import { PAGINATION_DEFAULT_LIMIT, POLL_INTERVAL_MS } from '@/lib/constants';
import { invalidateDashboardAndBudgets } from '@/lib/dashboardQueries';

const STATUS_OPTIONS = [
  { value: '', label: 'All Statuses' },
  { value: 'pending', label: 'Pending' },
  { value: 'processing', label: 'Processing' },
  { value: 'processed', label: 'Processed' },
  { value: 'error', label: 'Error' },
];

const ACCEPTED_FILE_TYPES = '.pdf,.csv,.jpg,.jpeg,.png';

const uploadSchema = z.object({
  accountId: z.string().min(1, 'Account is required'),
});

type UploadFormValues = z.infer<typeof uploadSchema>;

function truncateFileName(name: string, maxLen = 32): string {
  if (name.length <= maxLen) return name;
  const ext = name.lastIndexOf('.') !== -1 ? name.slice(name.lastIndexOf('.')) : '';
  return `${name.slice(0, maxLen - ext.length - 1)}…${ext}`;
}

export default function StatementsListPage() {
  const navigate = useNavigate();
  const search = useSearch({ strict: false }) as {
    accountId?: string;
    status?: string;
    dateFrom?: string;
    dateTo?: string;
    upload?: boolean;
  };
  const queryClient = useQueryClient();

  const [isUploadOpen, setIsUploadOpen] = useState(search.upload ?? false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const form = useForm<UploadFormValues>({
    resolver: zodResolver(uploadSchema),
    defaultValues: { accountId: '' },
  });

  const accountsQuery = useQuery({
    queryKey: ['accounts', 'list'],
    queryFn: () => accountsApi.list({ limit: 200 }),
  });

  const accounts: AccountListItem[] = accountsQuery.data?.data ?? [];

  const accountOptions = accounts.map((a) => ({
    value: a.id,
    label: `${a.name} (${a.institution})`,
  }));

  const {
    data,
    isLoading,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
  } = usePaginated(
    ['statements', 'list', { accountId: search.accountId, status: search.status, dateFrom: search.dateFrom, dateTo: search.dateTo }],
    (cursor) =>
      statementsApi.list({
        limit: PAGINATION_DEFAULT_LIMIT,
        cursor,
        accountId: search.accountId,
        status: search.status,
        dateFrom: search.dateFrom,
        dateTo: search.dateTo,
      }),
    {
      refetchInterval: (query) => {
        const pages = query.state.data?.pages;
        if (!pages?.length) {
          return false;
        }
        const rows = pages.flatMap((p) => p.data);
        return rows.some((s) => s.status === 'pending' || s.status === 'processing')
          ? POLL_INTERVAL_MS
          : false;
      },
    },
  );

  const statements = data?.pages.flatMap((p) => p.data) ?? [];

  const accountNameMap = new Map(accounts.map((a) => [a.id, a.name]));

  const updateSearch = useCallback(
    (patch: Record<string, string | undefined>) => {
      navigate({
        to: '/statements',
        search: { ...search, ...patch },
        replace: true,
      });
    },
    [navigate, search],
  );

  const handleUpload = async (values: UploadFormValues) => {
    if (!selectedFile) {
      toast.error('Please select a file');
      return;
    }

    setIsUploading(true);
    try {
      const base64 = await readFileAsBase64(selectedFile);
      const result = await statementsApi.upload({
        accountId: values.accountId,
        fileName: selectedFile.name,
        fileContent: base64,
      });

      toast.success('Statement uploaded successfully');
      queryClient.invalidateQueries({ queryKey: ['statements'] });
      invalidateDashboardAndBudgets(queryClient);
      setIsUploadOpen(false);
      setSelectedFile(null);
      form.reset();
      navigate({ to: '/statements/$id', params: { id: result.data.id } });
    } catch (err) {
      if (err instanceof ApiError) {
        toast.error(err.message);
      } else {
        toast.error('Failed to upload statement');
      }
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Statements"
        actions={
          <Button onClick={() => setIsUploadOpen(true)}>
            <Upload size={16} />
            Upload Statement
          </Button>
        }
      />

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 mb-6">
        <Select
          options={[{ value: '', label: 'All Accounts' }, ...accountOptions]}
          value={search.accountId ?? ''}
          onChange={(e) => updateSearch({ accountId: e.target.value || undefined })}
          className="w-48"
        />
        <Select
          options={STATUS_OPTIONS}
          value={search.status ?? ''}
          onChange={(e) => updateSearch({ status: e.target.value || undefined })}
          className="w-40"
        />
        <Input
          type="date"
          placeholder="From"
          value={search.dateFrom ?? ''}
          onChange={(e) => updateSearch({ dateFrom: e.target.value || undefined })}
          className="w-36"
        />
        <Input
          type="date"
          placeholder="To"
          value={search.dateTo ?? ''}
          onChange={(e) => updateSearch({ dateTo: e.target.value || undefined })}
          className="w-36"
        />
      </div>

      {/* Statements List */}
      {isLoading ? (
        <div className="flex items-center justify-center py-16">
          <Spinner />
        </div>
      ) : statements.length === 0 ? (
        <EmptyState
          icon={<FileText size={40} />}
          title="No statements yet"
          description="Upload a bank statement to get started."
          action={{ label: 'Upload Statement', onClick: () => setIsUploadOpen(true) }}
        />
      ) : (
        <div className="space-y-2">
          {statements.map((s) => (
            <Card
              key={s.id}
              className="flex items-center justify-between gap-4 cursor-pointer hover:bg-bg-elevated transition-colors"
              onClick={() => navigate({ to: '/statements/$id', params: { id: s.id } })}
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <FileText size={18} className="text-text-secondary shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">
                    {truncateFileName(s.fileName)}
                  </p>
                  <p className="text-xs text-text-secondary">
                    {accountNameMap.get(s.accountId) ?? 'Unknown Account'}
                  </p>
                  {s.status === 'error' && s.errorMessage && (
                    <p className="text-xs text-danger mt-1 flex items-start gap-1">
                      <AlertTriangle size={12} className="shrink-0 mt-0.5" />
                      <span className="line-clamp-2">{s.errorMessage}</span>
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-4 shrink-0">
                <StatusBadge status={s.status} />
                <span className="text-xs text-text-secondary tabular-nums">
                  {s.transactionCount} txns
                </span>
                {s.periodStart && s.periodEnd && (
                  <span className="text-xs text-text-secondary hidden sm:inline">
                    {formatCompactDate(s.periodStart)} – {formatCompactDate(s.periodEnd)}
                  </span>
                )}
                <span className="text-xs text-text-secondary hidden md:inline">
                  {formatDate(s.createdAt)}
                </span>
              </div>
            </Card>
          ))}

          {hasNextPage && (
            <div className="flex justify-center pt-4">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => fetchNextPage()}
                disabled={isFetchingNextPage}
              >
                {isFetchingNextPage ? <Spinner size="sm" /> : <ChevronDown size={16} />}
                Load More
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Upload Dialog */}
      {isUploadOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
          <div
            className="absolute inset-0 bg-black/60"
            onClick={() => !isUploading && setIsUploadOpen(false)}
          />
          <div className="relative bg-bg-card border border-border rounded-t-2xl sm:rounded-2xl w-full sm:max-w-md p-6 z-10">
            <h2 className="text-lg font-semibold text-text-primary mb-4">
              Upload Statement
            </h2>

            <form onSubmit={form.handleSubmit(handleUpload)} className="space-y-4">
              <div>
                <label className="text-sm text-text-secondary mb-1 block">Account</label>
                <Select
                  options={accountOptions}
                  placeholder="Select account…"
                  error={form.formState.errors.accountId?.message}
                  {...form.register('accountId')}
                />
              </div>

              <div>
                <label className="text-sm text-text-secondary mb-1 block">File</label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={ACCEPTED_FILE_TYPES}
                  onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className={cn(
                    'w-full border-2 border-dashed rounded-xl px-4 py-6 text-center transition-colors',
                    selectedFile
                      ? 'border-accent bg-accent/5 text-accent'
                      : 'border-border text-text-secondary hover:border-accent/50',
                  )}
                >
                  {selectedFile ? (
                    <span className="text-sm font-medium">{selectedFile.name}</span>
                  ) : (
                    <span className="text-sm">
                      Click to select a file
                      <br />
                      <span className="text-xs text-text-secondary">
                        PDF, CSV, JPG, or PNG
                      </span>
                    </span>
                  )}
                </button>
              </div>

              <div className="flex gap-2 pt-2">
                <Button
                  type="button"
                  variant="ghost"
                  className="flex-1"
                  onClick={() => {
                    setIsUploadOpen(false);
                    setSelectedFile(null);
                    form.reset();
                  }}
                  disabled={isUploading}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  className="flex-1"
                  disabled={isUploading || !selectedFile}
                >
                  {isUploading ? <Spinner size="sm" /> : 'Upload'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      const base64 = result.split(',')[1];
      if (base64) resolve(base64);
      else reject(new Error('Failed to read file'));
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
