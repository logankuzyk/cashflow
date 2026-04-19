import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams, useNavigate, Link } from '@tanstack/react-router';
import {
  ArrowLeft,
  AlertTriangle,
  Check,
  X,
  RefreshCw,
  ExternalLink,
  Link2,
} from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';

import { ApiError } from '@/api/client';
import {
  receiptsApi,
  type ReceiptDetail,
  type SuggestedTransaction,
} from '@/api/receipts';
import { AmountDisplay } from '@/components/domain/AmountDisplay';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Spinner } from '@/components/ui/Spinner';
import { POLL_INTERVAL_MS } from '@/lib/constants';
import { formatDate, formatCurrency, formatPercent } from '@/lib/format';

const editSchema = z.object({
  date: z.string().min(1, 'Date is required'),
  merchant: z.string().min(1, 'Merchant is required'),
  total: z.coerce.number().min(0, 'Total must be positive'),
});

type EditFormValues = z.infer<typeof editSchema>;

export default function ReceiptDetailPage() {
  const { id } = useParams({ from: '/authenticated/receipts/$id' });
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [isEditing, setIsEditing] = useState(false);
  const [isRematching, setIsRematching] = useState(false);
  const [isAccepting, setIsAccepting] = useState<string | null>(null);
  const [isRejecting, setIsRejecting] = useState(false);
  const [isReprocessing, setIsReprocessing] = useState(false);

  const { data, error, isLoading } = useQuery({
    queryFn: () => receiptsApi.get(id),
    queryKey: ['receipts', id],
    refetchInterval: (query) => {
      const status = query.state.data?.data?.status;
      if (status === 'draft') return POLL_INTERVAL_MS;
      return false;
    },
  });

  const receipt: ReceiptDetail | undefined = data?.data;

  const form = useForm<EditFormValues>({
    resolver: zodResolver(editSchema),
    values: receipt
      ? {
          date: receipt.date ?? '',
          merchant: receipt.merchant ?? '',
          total: receipt.total ?? 0,
        }
      : undefined,
  });

  const handleSaveEdit = async (values: EditFormValues) => {
    try {
      await receiptsApi.update(id, {
        date: values.date,
        merchant: values.merchant,
        total: values.total,
      });
      toast.success('Receipt updated');
      queryClient.invalidateQueries({ queryKey: ['receipts', id] });
      setIsEditing(false);
    } catch (err) {
      if (err instanceof ApiError) toast.error(err.message);
      else toast.error('Failed to update receipt');
    }
  };

  const handleAcceptMatch = async (transactionId: string) => {
    setIsAccepting(transactionId);
    try {
      await receiptsApi.acceptMatch(id, transactionId);
      toast.success('Match accepted');
      queryClient.invalidateQueries({ queryKey: ['receipts', id] });
    } catch (err) {
      if (err instanceof ApiError) toast.error(err.message);
      else toast.error('Failed to accept match');
    } finally {
      setIsAccepting(null);
    }
  };

  const handleRejectMatch = async () => {
    setIsRejecting(true);
    try {
      await receiptsApi.rejectMatch(id);
      toast.success('Match rejected');
      queryClient.invalidateQueries({ queryKey: ['receipts', id] });
    } catch (err) {
      if (err instanceof ApiError) toast.error(err.message);
      else toast.error('Failed to reject match');
    } finally {
      setIsRejecting(false);
    }
  };

  const handleRematch = async () => {
    setIsRematching(true);
    try {
      await receiptsApi.rematch(id);
      toast.success('Rematching started');
      queryClient.invalidateQueries({ queryKey: ['receipts', id] });
    } catch (err) {
      if (err instanceof ApiError) toast.error(err.message);
      else toast.error('Failed to rematch');
    } finally {
      setIsRematching(false);
    }
  };

  const handleReprocess = async () => {
    setIsReprocessing(true);
    try {
      await receiptsApi.reprocess(id);
      toast.success('Analysis restarted');
      queryClient.invalidateQueries({ queryKey: ['receipts', id] });
    } catch (err) {
      if (err instanceof ApiError) toast.error(err.message);
      else toast.error('Failed to reprocess receipt');
    } finally {
      setIsReprocessing(false);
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
    const message = error instanceof ApiError ? error.message : 'Failed to load receipt';
    return (
      <div className="text-center py-32">
        <AlertTriangle size={32} className="mx-auto mb-3 text-danger" />
        <p className="text-sm text-danger">{message}</p>
        <Button variant="ghost" size="sm" className="mt-4" onClick={() => navigate({ to: '/receipts' })}>
          Back to Receipts
        </Button>
      </div>
    );
  }

  if (!receipt) return null;

  return (
    <div>
      <PageHeader
        title={receipt.merchant || receipt.fileName}
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate({ to: '/receipts' })}
            >
              <ArrowLeft size={16} />
              Back
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleReprocess}
              disabled={isReprocessing}
            >
              Analyze
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsEditing(true)}
              disabled={receipt.status === 'draft'}
            >
              Edit
            </Button>
          </div>
        }
      />

      {/* Header Info */}
      <div className="flex flex-wrap items-center gap-4 mb-6">
        <StatusBadge status={receipt.status} />
        {receipt.date && (
          <span className="text-sm text-text-secondary">{formatDate(receipt.date)}</span>
        )}
        {receipt.total != null && (
          <span className="text-2xl font-mono font-bold text-text-primary">
            {formatCurrency(receipt.total)}
          </span>
        )}
        {receipt.status === 'draft' && <Spinner size="sm" />}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
        {/* Details / Edit Card */}
        <Card>
          <div className="flex items-center justify-between mb-3">
            <CardTitle>Details</CardTitle>
            {isEditing && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setIsEditing(false);
                  form.reset();
                }}
              >
                <X size={14} />
                Cancel
              </Button>
            )}
          </div>
          <CardContent>
            {isEditing ? (
              <form onSubmit={form.handleSubmit(handleSaveEdit)} className="space-y-3">
                <div>
                  <label className="text-xs text-text-secondary block mb-1">Merchant</label>
                  <Input
                    error={form.formState.errors.merchant?.message}
                    {...form.register('merchant')}
                  />
                </div>
                <div>
                  <label className="text-xs text-text-secondary block mb-1">Date</label>
                  <Input
                    type="date"
                    error={form.formState.errors.date?.message}
                    {...form.register('date')}
                  />
                </div>
                <div>
                  <label className="text-xs text-text-secondary block mb-1">Total</label>
                  <Input
                    type="number"
                    step="0.01"
                    error={form.formState.errors.total?.message}
                    {...form.register('total')}
                  />
                </div>
                <Button type="submit" size="sm" disabled={form.formState.isSubmitting}>
                  {form.formState.isSubmitting ? <Spinner size="sm" /> : <Check size={14} />}
                  Save
                </Button>
              </form>
            ) : (
              <dl className="space-y-3">
                <DetailRow label="Merchant" value={receipt.merchant || '—'} />
                <DetailRow label="Date" value={receipt.date ? formatDate(receipt.date) : '—'} />
                <DetailRow
                  label="Total"
                  value={receipt.total != null ? formatCurrency(receipt.total) : '—'}
                />
                <DetailRow label="File" value={receipt.fileName} />
                <DetailRow label="Confidence" value={formatPercent(receipt.matchConfidence)} />
              </dl>
            )}
          </CardContent>
        </Card>

        {/* Line Items */}
        {receipt.rawLineItems.length > 0 && (
          <Card>
            <CardTitle className="mb-3">Line Items</CardTitle>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-text-secondary">
                      <th className="text-left py-2 pr-3 font-medium">Description</th>
                      <th className="text-right py-2 px-3 font-medium">Qty</th>
                      <th className="text-right py-2 px-3 font-medium">Unit</th>
                      <th className="text-right py-2 pl-3 font-medium">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {receipt.rawLineItems.map((item, i) => (
                      <tr key={i} className="border-b border-border/50 last:border-0">
                        <td className="py-2 pr-3">{item.description}</td>
                        <td className="py-2 px-3 text-right tabular-nums text-text-secondary">
                          {item.quantity ?? '—'}
                        </td>
                        <td className="py-2 px-3 text-right tabular-nums text-text-secondary">
                          {item.unitPrice != null ? formatCurrency(item.unitPrice) : '—'}
                        </td>
                        <td className="py-2 pl-3 text-right font-mono font-medium tabular-nums">
                          {formatCurrency(item.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Match Section */}
      <MatchSection
        receipt={receipt}
        isAccepting={isAccepting}
        isRejecting={isRejecting}
        isRematching={isRematching}
        onAcceptMatch={handleAcceptMatch}
        onRejectMatch={handleRejectMatch}
        onRematch={handleRematch}
      />
    </div>
  );
}

function MatchSection({
  isAccepting,
  isRejecting,
  isRematching,
  onAcceptMatch,
  onRejectMatch,
  onRematch,
  receipt,
}: {
  receipt: ReceiptDetail;
  isAccepting: string | null;
  isRejecting: boolean;
  isRematching: boolean;
  onAcceptMatch: (txId: string) => void;
  onRejectMatch: () => void;
  onRematch: () => void;
}) {
  if (receipt.status === 'draft') {
    return (
      <Card>
        <CardContent>
          <div className="flex items-center gap-3 py-4 justify-center">
            <Spinner size="sm" />
            <span className="text-sm text-text-secondary">Analyzing receipt…</span>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (receipt.status === 'unmatched') {
    const suggestions = receipt.suggestedTransactions ?? [];

    return (
      <Card>
        <div className="flex items-center justify-between mb-3">
          <CardTitle>Transaction Match</CardTitle>
          <Button
            variant="outline"
            size="sm"
            onClick={onRematch}
            disabled={isRematching}
          >
            {isRematching ? <Spinner size="sm" /> : <RefreshCw size={14} />}
            Rematch
          </Button>
        </div>
        <CardContent>
          <div className="flex items-center gap-2 mb-4 p-3 rounded-lg bg-warning/10">
            <AlertTriangle size={16} className="text-warning shrink-0" />
            <p className="text-sm text-warning">No matching transaction found</p>
          </div>

          {suggestions.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs text-text-secondary uppercase tracking-wide font-medium mb-2">
                Suggested Transactions
              </p>
              {suggestions.map((s) => (
                <SuggestedTransactionRow
                  key={s.transactionId}
                  suggestion={s}
                  isAccepting={isAccepting === s.transactionId}
                  onAccept={() => onAcceptMatch(s.transactionId)}
                />
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    );
  }

  if (receipt.status === 'matched') {
    return (
      <Card>
        <div className="flex items-center justify-between mb-3">
          <CardTitle>Matched Transaction</CardTitle>
          <Button
            variant="outline"
            size="sm"
            onClick={onRejectMatch}
            disabled={isRejecting}
          >
            {isRejecting ? <Spinner size="sm" /> : <X size={14} />}
            Reject Match
          </Button>
        </div>
        <CardContent>
          {receipt.matchedTransactionId && (
            <Link
              to="/transactions/$id"
              params={{ id: receipt.matchedTransactionId }}
              className="flex items-center gap-3 p-3 rounded-lg bg-bg-elevated hover:bg-bg-elevated/80 transition-colors"
            >
              <Link2 size={16} className="text-accent shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium">
                  Transaction {receipt.matchedTransactionId.slice(0, 8)}…
                </p>
                <p className="text-xs text-text-secondary">
                  Confidence: {formatPercent(receipt.matchConfidence)}
                </p>
              </div>
              <ExternalLink size={14} className="text-text-secondary" />
            </Link>
          )}

          {receipt.itemsPromoted && (
            <div className="mt-3 flex items-center gap-2 p-2 rounded-lg bg-accent/5">
              <Check size={14} className="text-accent" />
              <span className="text-xs text-accent">Line items promoted to transaction</span>
            </div>
          )}
        </CardContent>
      </Card>
    );
  }

  return null;
}

function SuggestedTransactionRow({
  isAccepting,
  onAccept,
  suggestion,
}: {
  suggestion: SuggestedTransaction;
  isAccepting: boolean;
  onAccept: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 p-3 rounded-lg bg-bg-elevated">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium truncate">{suggestion.merchant}</p>
        <div className="flex items-center gap-3 text-xs text-text-secondary mt-0.5">
          <span>{formatDate(suggestion.date)}</span>
          <AmountDisplay amount={suggestion.amount} size="sm" />
          <span className="tabular-nums">{formatPercent(suggestion.confidence)} match</span>
        </div>
      </div>
      <Button
        size="sm"
        onClick={(e) => {
          e.stopPropagation();
          onAccept();
        }}
        disabled={isAccepting}
      >
        {isAccepting ? <Spinner size="sm" /> : <Check size={14} />}
        Accept
      </Button>
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between">
      <dt className="text-sm text-text-secondary">{label}</dt>
      <dd className="text-sm font-medium">{value}</dd>
    </div>
  );
}
