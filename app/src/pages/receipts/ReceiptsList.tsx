import { useState, useCallback, useRef } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Upload, Receipt, ChevronDown, Image } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Select } from '@/components/ui/Select';
import { Input } from '@/components/ui/Input';
import { Spinner } from '@/components/ui/Spinner';
import { EmptyState } from '@/components/ui/EmptyState';
import { receiptsApi } from '@/api/receipts';
import { ApiError } from '@/api/client';
import { usePaginated } from '@/hooks/usePaginated';
import { formatDate, formatCurrency, formatPercent } from '@/lib/format';
import { cn } from '@/lib/cn';
import { PAGINATION_DEFAULT_LIMIT } from '@/lib/constants';

const STATUS_OPTIONS = [
  { value: '', label: 'All Statuses' },
  { value: 'draft', label: 'Draft' },
  { value: 'matched', label: 'Matched' },
  { value: 'unmatched', label: 'Unmatched' },
];

const ACCEPTED_FILE_TYPES = '.jpg,.jpeg,.png,.pdf';

function fileIcon(fileName: string) {
  const ext = fileName.split('.').pop()?.toLowerCase();
  if (ext === 'pdf') return <Receipt size={18} className="text-text-secondary shrink-0" />;
  return <Image size={18} className="text-text-secondary shrink-0" />;
}

export default function ReceiptsListPage() {
  const navigate = useNavigate();
  const search = useSearch({ strict: false }) as {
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

  const {
    data,
    isLoading,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
  } = usePaginated(
    ['receipts', 'list', { status: search.status, dateFrom: search.dateFrom, dateTo: search.dateTo }],
    (cursor) =>
      receiptsApi.list({
        limit: PAGINATION_DEFAULT_LIMIT,
        cursor,
        status: search.status,
        dateFrom: search.dateFrom,
        dateTo: search.dateTo,
      }),
  );

  const receipts = data?.pages.flatMap((p) => p.data) ?? [];

  const updateSearch = useCallback(
    (patch: Record<string, string | undefined>) => {
      navigate({
        to: '/receipts',
        search: { ...search, ...patch },
        replace: true,
      });
    },
    [navigate, search],
  );

  const handleUpload = async () => {
    if (!selectedFile) {
      toast.error('Please select a file');
      return;
    }

    setIsUploading(true);
    try {
      const base64 = await readFileAsBase64(selectedFile);
      const result = await receiptsApi.upload({
        fileName: selectedFile.name,
        mimeType: selectedFile.type,
        fileContent: base64,
      });

      toast.success('Receipt uploaded successfully');
      queryClient.invalidateQueries({ queryKey: ['receipts'] });
      setIsUploadOpen(false);
      setSelectedFile(null);
      navigate({ to: '/receipts/$id', params: { id: result.data.id } });
    } catch (err) {
      if (err instanceof ApiError) {
        toast.error(err.message);
      } else {
        toast.error('Failed to upload receipt');
      }
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Receipts"
        actions={
          <Button onClick={() => setIsUploadOpen(true)}>
            <Upload size={16} />
            Upload Receipt
          </Button>
        }
      />

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 mb-6">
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

      {/* Receipts List */}
      {isLoading ? (
        <div className="flex items-center justify-center py-16">
          <Spinner />
        </div>
      ) : receipts.length === 0 ? (
        <EmptyState
          icon={<Receipt size={40} />}
          title="No receipts yet"
          description="Upload a receipt to match it with a transaction."
          action={{ label: 'Upload Receipt', onClick: () => setIsUploadOpen(true) }}
        />
      ) : (
        <div className="space-y-2">
          {receipts.map((r) => (
            <Card
              key={r.id}
              className="flex items-center justify-between gap-4 cursor-pointer hover:bg-bg-elevated transition-colors"
              onClick={() => navigate({ to: '/receipts/$id', params: { id: r.id } })}
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                {fileIcon(r.fileName)}
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">{r.merchant || r.fileName}</p>
                  {r.date && (
                    <p className="text-xs text-text-secondary">{formatDate(r.date)}</p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-4 shrink-0">
                {r.total != null && (
                  <span className="text-sm font-mono font-medium">
                    {formatCurrency(r.total)}
                  </span>
                )}
                <StatusBadge status={r.status} />
                {r.matchConfidence > 0 && (
                  <span className="text-xs text-text-secondary tabular-nums">
                    {formatPercent(r.matchConfidence)}
                  </span>
                )}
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
              Upload Receipt
            </h2>

            <div className="space-y-4">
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
                        Image or PDF
                      </span>
                    </span>
                  )}
                </button>
              </div>

              <div className="flex gap-2 pt-2">
                <Button
                  variant="ghost"
                  className="flex-1"
                  onClick={() => {
                    setIsUploadOpen(false);
                    setSelectedFile(null);
                  }}
                  disabled={isUploading}
                >
                  Cancel
                </Button>
                <Button
                  className="flex-1"
                  onClick={handleUpload}
                  disabled={isUploading || !selectedFile}
                >
                  {isUploading ? <Spinner size="sm" /> : 'Upload'}
                </Button>
              </div>
            </div>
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
