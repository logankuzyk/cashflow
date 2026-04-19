import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams, useNavigate } from '@tanstack/react-router';
import {
  FileText,
  ExternalLink,
  RefreshCw,
  ArrowLeft,
  AlertTriangle,
  Clock,
  CheckCircle2,
  Ban,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { ApiError } from '@/api/client';
import { statementsApi, type StatementDetail } from '@/api/statements';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardTitle } from '@/components/ui/Card';
import { Spinner } from '@/components/ui/Spinner';
import { cn } from '@/lib/cn';
import { POLL_INTERVAL_MS } from '@/lib/constants';
import { invalidateDashboardAndBudgets } from '@/lib/dashboardQueries';
import { formatDate, formatDateTime } from '@/lib/format';

const STATUS_ICON: Record<string, typeof CheckCircle2> = {
  error: AlertTriangle,
  pending: Clock,
  processed: CheckCircle2,
  processing: RefreshCw,
};

export default function StatementDetailPage() {
  const { id } = useParams({ from: '/authenticated/statements/$id' });
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [isReprocessing, setIsReprocessing] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [showReprocessConfirm, setShowReprocessConfirm] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteAlsoTransactions, setDeleteAlsoTransactions] = useState(true);
  const [isDeleting, setIsDeleting] = useState(false);

  const { data, error, isLoading } = useQuery({
    queryFn: () => statementsApi.get(id),
    queryKey: ['statements', id],
    refetchInterval: (query) => {
      const status = query.state.data?.data?.status;
      if (status === 'pending' || status === 'processing') return POLL_INTERVAL_MS;
      return false;
    },
  });

  const statement: StatementDetail | undefined = data?.data;

  const handleReprocess = async () => {
    setShowReprocessConfirm(false);
    setIsReprocessing(true);
    try {
      await statementsApi.reprocess(id);
      toast.success('Reprocessing started');
      queryClient.invalidateQueries({ queryKey: ['statements', id] });
      queryClient.invalidateQueries({ queryKey: ['statements'] });
      invalidateDashboardAndBudgets(queryClient);
    } catch (err) {
      if (err instanceof ApiError) {
        toast.error(err.message);
      } else {
        toast.error('Failed to reprocess statement');
      }
    } finally {
      setIsReprocessing(false);
    }
  };

  const handleDeleteStatement = async () => {
    setShowDeleteConfirm(false);
    setIsDeleting(true);
    try {
      await statementsApi.remove(id, { deleteTransactions: deleteAlsoTransactions });
      toast.success(
        deleteAlsoTransactions
          ? 'Statement and imported transactions removed'
          : 'Statement removed; transactions kept',
      );
      queryClient.invalidateQueries({ queryKey: ['statements'] });
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      invalidateDashboardAndBudgets(queryClient);
      navigate({ to: '/statements' });
    } catch (err) {
      if (err instanceof ApiError) {
        toast.error(err.message);
      } else {
        toast.error('Failed to delete statement');
      }
    } finally {
      setIsDeleting(false);
    }
  };

  const handleCancelProcessing = async () => {
    setShowCancelConfirm(false);
    setIsCancelling(true);
    try {
      await statementsApi.cancelProcessing(id);
      toast.success('Processing will stop shortly');
      queryClient.invalidateQueries({ queryKey: ['statements', id] });
      queryClient.invalidateQueries({ queryKey: ['statements'] });
      invalidateDashboardAndBudgets(queryClient);
    } catch (err) {
      if (err instanceof ApiError) {
        toast.error(err.message);
      } else {
        toast.error('Failed to cancel processing');
      }
    } finally {
      setIsCancelling(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-32">
        <Spinner size="lg" />
      </div>
    );
  }

  if (error) {
    const message = error instanceof ApiError ? error.message : 'Failed to load statement';
    return (
      <div className="text-center py-32">
        <AlertTriangle size={32} className="mx-auto mb-3 text-danger" />
        <p className="text-sm text-danger">{message}</p>
        <Button variant="ghost" size="sm" className="mt-4" onClick={() => navigate({ to: '/statements' })}>
          Back to Statements
        </Button>
      </div>
    );
  }

  if (!statement) return null;

  const isProcessing = statement.status === 'pending' || statement.status === 'processing';

  return (
    <div>
      <PageHeader
        title={statement.fileName}
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate({ to: '/statements' })}
            >
              <ArrowLeft size={16} />
              Back
            </Button>
            {statement.driveFileUrl && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => window.open(statement.driveFileUrl, '_blank')}
              >
                <ExternalLink size={16} />
                View in Drive
              </Button>
            )}
            {isProcessing && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowCancelConfirm(true)}
                disabled={isCancelling}
              >
                {isCancelling ? <Spinner size="sm" /> : <Ban size={16} />}
                Cancel processing
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowReprocessConfirm(true)}
              disabled={isReprocessing || isProcessing}
            >
              {isReprocessing ? <Spinner size="sm" /> : <RefreshCw size={16} />}
              Reprocess
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="text-danger border-danger/40 hover:bg-danger/10"
              onClick={() => {
                setDeleteAlsoTransactions(statement.transactionCount > 0);
                setShowDeleteConfirm(true);
              }}
              disabled={isDeleting || isProcessing}
            >
              {isDeleting ? <Spinner size="sm" /> : <Trash2 size={16} />}
              Delete
            </Button>
          </div>
        }
      />

      {/* Header Info */}
      <div className="flex flex-wrap items-center gap-3 mb-6">
        <FileText size={20} className="text-text-secondary" />
        {statement.accountName && (
          <span className="text-sm text-text-secondary">{statement.accountName}</span>
        )}
        <StatusBadge status={statement.status} />
        {isProcessing && <Spinner size="sm" />}
      </div>

      {/* Error Callout */}
      {statement.status === 'error' && statement.errorMessage && (
        <Card className="border-danger/30 bg-danger/5 mb-4">
          <div className="flex items-start gap-3">
            <AlertTriangle size={18} className="text-danger shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-medium text-danger">Processing Error</p>
              <p className="text-sm text-danger/80 mt-1">{statement.errorMessage}</p>
            </div>
          </div>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Details Card */}
        <Card>
          <CardTitle className="mb-3">Details</CardTitle>
          <CardContent>
            <dl className="space-y-3">
              <DetailRow label="Transaction Count" value={String(statement.transactionCount)} />
              {statement.duplicatesSkipped != null && statement.duplicatesSkipped > 0 && (
                <DetailRow label="Duplicates Skipped" value={String(statement.duplicatesSkipped)} />
              )}
              {statement.periodStart && statement.periodEnd && (
                <DetailRow
                  label="Period"
                  value={`${formatDate(statement.periodStart)} – ${formatDate(statement.periodEnd)}`}
                />
              )}
              <DetailRow label="Uploaded" value={formatDateTime(statement.createdAt)} />
              {statement.processingDurationMs != null && (
                <DetailRow
                  label="Processing Duration"
                  value={formatDuration(statement.processingDurationMs)}
                />
              )}
            </dl>
          </CardContent>
        </Card>

        {/* Processing Timeline */}
        {statement.processingLog && statement.processingLog.length > 0 && (
          <Card>
            <CardTitle className="mb-3">Processing Log</CardTitle>
            <CardContent>
              <ol className="relative border-l border-border ml-2">
                {statement.processingLog.map((entry, i) => {
                  const EntryIcon = STATUS_ICON[entry.status] ?? Clock;
                  const isLast = i === statement.processingLog!.length - 1;
                  return (
                    <li key={i} className="mb-4 last:mb-0 ml-6">
                      <span
                        className={cn(
                          'absolute -left-2 flex items-center justify-center w-4 h-4 rounded-full',
                          isLast ? 'bg-accent' : 'bg-bg-elevated',
                        )}
                      >
                        <EntryIcon size={10} className={isLast ? 'text-text-on-accent' : 'text-text-secondary'} />
                      </span>
                      <p className="text-sm font-medium capitalize">{entry.status}</p>
                      <time className="text-xs text-text-secondary">
                        {formatDateTime(entry.timestamp)}
                      </time>
                    </li>
                  );
                })}
              </ol>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Reprocess Confirmation */}
      {showReprocessConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div
            className="absolute inset-0 bg-black/60"
            onClick={() => setShowReprocessConfirm(false)}
          />
          <div className="relative bg-bg-card border border-border rounded-2xl w-full max-w-sm p-6 z-10">
            <h2 className="text-lg font-semibold text-text-primary mb-2">
              Reprocess Statement?
            </h2>
            <p className="text-sm text-text-secondary mb-4">
              This will re-extract transactions from the statement. Existing transactions from
              this statement may be duplicated.
            </p>
            <div className="flex gap-2">
              <Button
                variant="ghost"
                className="flex-1"
                onClick={() => setShowReprocessConfirm(false)}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                className="flex-1"
                onClick={handleReprocess}
              >
                Reprocess
              </Button>
            </div>
          </div>
        </div>
      )}

      {showCancelConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div
            className="absolute inset-0 bg-black/60"
            onClick={() => setShowCancelConfirm(false)}
          />
          <div className="relative bg-bg-card border border-border rounded-2xl w-full max-w-sm p-6 z-10">
            <h2 className="text-lg font-semibold text-text-primary mb-2">
              Cancel processing?
            </h2>
            <p className="text-sm text-text-secondary mb-4">
              Import will stop after the current step. The statement will be marked as an error;
              you can reprocess it when you are ready.
            </p>
            <div className="flex gap-2">
              <Button
                variant="ghost"
                className="flex-1"
                onClick={() => setShowCancelConfirm(false)}
              >
                Keep processing
              </Button>
              <Button
                variant="destructive"
                className="flex-1"
                onClick={handleCancelProcessing}
              >
                Stop processing
              </Button>
            </div>
          </div>
        </div>
      )}

      {showDeleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div
            className="absolute inset-0 bg-black/60"
            onClick={() => setShowDeleteConfirm(false)}
          />
          <div className="relative bg-bg-card border border-border rounded-2xl w-full max-w-md p-6 z-10">
            <h2 className="text-lg font-semibold text-text-primary mb-2">Delete statement?</h2>
            <p className="text-sm text-text-secondary mb-4">
              This removes the statement record from Cashflow. The file stays in Google Drive unless
              you delete it there manually.
            </p>
            {statement.transactionCount > 0 && (
              <label className="flex items-start gap-2 text-sm text-text-primary mb-4 cursor-pointer">
                <input
                  type="checkbox"
                  className="mt-1 rounded border-border"
                  checked={deleteAlsoTransactions}
                  onChange={(e) => setDeleteAlsoTransactions(e.target.checked)}
                />
                <span>
                  Also delete {statement.transactionCount} transaction
                  {statement.transactionCount === 1 ? '' : 's'} imported from this statement
                  (line items and receipt matches to those transactions are cleared).
                </span>
              </label>
            )}
            <div className="flex gap-2">
              <Button
                variant="ghost"
                className="flex-1"
                onClick={() => setShowDeleteConfirm(false)}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                className="flex-1"
                onClick={handleDeleteStatement}
              >
                Delete
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between">
      <dt className="text-sm text-text-secondary">{label}</dt>
      <dd className="text-sm font-medium tabular-nums">{value}</dd>
    </div>
  );
}

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  const seconds = ms / 1000;
  if (seconds < 60) return `${seconds.toFixed(1)}s`;
  const minutes = Math.floor(seconds / 60);
  const remaining = Math.round(seconds % 60);
  return `${minutes}m ${remaining}s`;
}
