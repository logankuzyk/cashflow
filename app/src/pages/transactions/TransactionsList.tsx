import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearch, Link } from '@tanstack/react-router';
import {
  ArrowLeftRight,
  BarChart3,
  CheckCircle2,
  Package,
  Receipt,
  Search,
  Tags,
  X,
} from 'lucide-react';
import { useState, useEffect, useRef, useCallback } from 'react';
import { toast } from 'sonner';

import { accountsApi } from '@/api/accounts';
import { categoriesApi, type CategoryTreeNode } from '@/api/categories';
import {
  transactionsApi,
  type TransactionFilters,
  type TransactionListItem,
} from '@/api/transactions';
import { AmountDisplay } from '@/components/domain/AmountDisplay';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Spinner } from '@/components/ui/Spinner';
import { usePaginated } from '@/hooks/usePaginated';
import { cn } from '@/lib/cn';
import { invalidateDashboardAndBudgets } from '@/lib/dashboardQueries';
import { formatCompactDate, formatCurrency } from '@/lib/format';

function flattenCategories(
  nodes: CategoryTreeNode[],
  depth = 0,
): { value: string; label: string }[] {
  return nodes.flatMap((node) => [
    { label: '\u2003'.repeat(depth) + node.name, value: node.id },
    ...flattenCategories(node.children, depth + 1),
  ]);
}

const STATUS_CHIPS = ['all', 'draft', 'confirmed'] as const;

const TOGGLE_FILTERS = [
  { key: 'hasItems' as const, label: 'Has Items' },
  { key: 'hasReceipt' as const, label: 'Has Receipt' },
  { key: 'uncategorized' as const, label: 'Uncategorized' },
];

export default function TransactionsListPage() {
  const navigate = useNavigate();
  const search = useSearch({ from: '/authenticated/transactions' });
  const queryClient = useQueryClient();

  // Debounced search input
  const [searchInput, setSearchInput] = useState(search.search ?? '');

  const updateSearch = useCallback(
    (updates: Record<string, unknown>) => {
      navigate({
        replace: true,
        search: { ...search, ...updates } as Record<string, string>,
        to: '/transactions',
      });
    },
    [navigate, search],
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      updateSearch({ search: searchInput || undefined });
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput, updateSearch]);

  useEffect(() => {
    setSearchInput(search.search ?? '');
  }, [search.search]);

  // Filters derived from URL
  const filters: TransactionFilters = {
    accountId: search.accountId,
    categoryId: search.categoryId,
    dateFrom: search.dateFrom,
    dateTo: search.dateTo,
    hasItems: search.hasItems,
    hasReceipt: search.hasReceipt,
    search: search.search,
    status: search.status,
    uncategorized: search.uncategorized,
  };

  const setFilter = useCallback(
    (key: string, value: unknown) => {
      updateSearch({ [key]: value || undefined });
    },
    [updateSearch],
  );

  const hasActiveFilters = !!(
    search.status ||
    search.accountId ||
    search.categoryId ||
    search.dateFrom ||
    search.dateTo ||
    search.hasItems ||
    search.hasReceipt ||
    search.uncategorized
  );

  const clearFilters = () => {
    navigate({
      replace: true,
      search: search.search ? { search: search.search } : {},
      to: '/transactions',
    });
  };

  // Reference data for filter dropdowns
  const accountsQuery = useQuery({
    queryFn: () => accountsApi.list({ limit: 100 }),
    queryKey: ['accounts', 'list-all'],
  });
  const accountOptions = (accountsQuery.data?.data ?? []).map((a) => ({
    label: a.name,
    value: a.id,
  }));

  const categoriesQuery = useQuery({
    queryFn: () => categoriesApi.list(),
    queryKey: ['categories', 'list'],
  });
  const categoryOptions = flattenCategories(categoriesQuery.data?.data ?? []);

  // Paginated transaction list
  const txQuery = usePaginated<TransactionListItem>(
    ['transactions', 'list', filters],
    (cursor) => transactionsApi.list({ ...filters, cursor, limit: 25 }),
  );
  const transactions = txQuery.data?.pages.flatMap((p) => p.data) ?? [];

  // Infinite scroll sentinel
  const sentinelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && txQuery.hasNextPage && !txQuery.isFetchingNextPage) {
          txQuery.fetchNextPage();
        }
      },
      { threshold: 0.1 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [txQuery.hasNextPage, txQuery.isFetchingNextPage, txQuery.fetchNextPage]);

  // Selection state
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const isAllSelected = transactions.length > 0 && selectedIds.size === transactions.length;

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    setSelectedIds(
      isAllSelected ? new Set() : new Set(transactions.map((t) => t.id)),
    );
  };

  // Summary toggle
  const [showSummary, setShowSummary] = useState(false);
  const summaryQuery = useQuery({
    enabled: showSummary,
    queryFn: () =>
      transactionsApi.summary({
        accountId: filters.accountId,
        dateFrom: filters.dateFrom,
        dateTo: filters.dateTo,
        groupBy: 'month',
        status: filters.status,
      }),
    queryKey: [
      'transactions',
      'summary',
      {
        accountId: filters.accountId,
        dateFrom: filters.dateFrom,
        dateTo: filters.dateTo,
        status: filters.status,
      },
    ],
  });

  // Bulk actions
  const [isBulkLoading, setIsBulkLoading] = useState(false);
  const [isDetectTransfersLoading, setIsDetectTransfersLoading] = useState(false);
  const [showCategoryPicker, setShowCategoryPicker] = useState(false);

  const handleBulkConfirm = async () => {
    setIsBulkLoading(true);
    try {
      const result = await transactionsApi.bulkConfirm([...selectedIds]);
      const { alreadyConfirmed, confirmed } = result.data;
      toast.success(
        `Confirmed ${confirmed.length} transaction${confirmed.length !== 1 ? 's' : ''}.` +
          (alreadyConfirmed.length > 0
            ? ` ${alreadyConfirmed.length} already confirmed.`
            : ''),
      );
      setSelectedIds(new Set());
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      invalidateDashboardAndBudgets(queryClient);
    } catch {
      toast.error('Failed to confirm transactions');
    } finally {
      setIsBulkLoading(false);
    }
  };

  const handleBulkCategorize = async (categoryId: string) => {
    setIsBulkLoading(true);
    try {
      const result = await transactionsApi.bulkCategorize(categoryId, [...selectedIds]);
      const { skippedHasItems, updated } = result.data;
      toast.success(
        `Categorized ${updated.length} transaction${updated.length !== 1 ? 's' : ''}.` +
          (skippedHasItems.length > 0
            ? ` ${skippedHasItems.length} skipped (has items).`
            : ''),
      );
      setSelectedIds(new Set());
      setShowCategoryPicker(false);
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      invalidateDashboardAndBudgets(queryClient);
    } catch {
      toast.error('Failed to categorize transactions');
    } finally {
      setIsBulkLoading(false);
    }
  };

  const handleDetectTransfers = async () => {
    setIsDetectTransfersLoading(true);
    try {
      const range: { dateFrom?: string; dateTo?: string } = {};
      if (filters.dateFrom) range.dateFrom = filters.dateFrom;
      if (filters.dateTo) range.dateTo = filters.dateTo;
      const result = await transactionsApi.detectTransfers(
        Object.keys(range).length > 0 ? range : undefined,
      );
      const n = result.data.pairsLinked;
      toast.success(
        n === 0
          ? 'No new transfer pairs found.'
          : `Linked ${n} transfer pair${n !== 1 ? 's' : ''}.`,
      );
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      invalidateDashboardAndBudgets(queryClient);
    } catch {
      toast.error('Failed to detect transfers');
    } finally {
      setIsDetectTransfersLoading(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Transactions"
        actions={
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              disabled={isDetectTransfersLoading}
              onClick={() => void handleDetectTransfers()}
            >
              {isDetectTransfersLoading ? (
                <Spinner size="sm" />
              ) : (
                <ArrowLeftRight size={16} />
              )}
              Link transfers
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowSummary((s) => !s)}
            >
              <BarChart3 size={16} />
              Summary
            </Button>
          </div>
        }
      />

      {/* Search */}
      <div className="relative mb-4">
        <Search
          size={16}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary"
        />
        <Input
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder="Search transactions…"
          className="pl-9 border-b-0 bg-bg-elevated rounded-pill border border-border px-9 py-2"
        />
        {searchInput && (
          <button
            onClick={() => setSearchInput('')}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-text-secondary hover:text-text-primary"
          >
            <X size={14} />
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="flex gap-2 overflow-x-auto pb-3 mb-4 -mx-4 px-4 md:mx-0 md:px-0 md:flex-wrap">
        {STATUS_CHIPS.map((s) => {
          const isActive = s === 'all' ? !search.status : search.status === s;
          return (
            <button
              key={s}
              onClick={() => setFilter('status', s === 'all' ? undefined : s)}
              className={cn(
                'shrink-0 px-3 py-1.5 text-xs font-medium rounded-pill transition-colors',
                isActive
                  ? 'bg-accent text-text-on-accent'
                  : 'bg-bg-elevated text-text-secondary hover:text-text-primary',
              )}
            >
              {s.charAt(0).toUpperCase() + s.slice(1)}
            </button>
          );
        })}

        <Select
          value={search.accountId ?? ''}
          onChange={(e) => setFilter('accountId', e.target.value)}
          options={accountOptions}
          placeholder="All Accounts"
          className="shrink-0 w-auto min-w-[140px] border-b-0 bg-bg-elevated rounded-pill border border-border px-3 py-1.5 text-xs"
        />

        <Select
          value={search.categoryId ?? ''}
          onChange={(e) => setFilter('categoryId', e.target.value)}
          options={categoryOptions}
          placeholder="All Categories"
          className="shrink-0 w-auto min-w-[140px] border-b-0 bg-bg-elevated rounded-pill border border-border px-3 py-1.5 text-xs"
        />

        <input
          type="date"
          value={search.dateFrom ?? ''}
          onChange={(e) => setFilter('dateFrom', e.target.value)}
          className="shrink-0 bg-bg-elevated rounded-pill border border-border px-3 py-1.5 text-xs text-text-primary"
        />
        <input
          type="date"
          value={search.dateTo ?? ''}
          onChange={(e) => setFilter('dateTo', e.target.value)}
          className="shrink-0 bg-bg-elevated rounded-pill border border-border px-3 py-1.5 text-xs text-text-primary"
        />

        {TOGGLE_FILTERS.map(({ key, label }) => (
          <button
            key={key}
            onClick={() => setFilter(key, search[key] ? undefined : true)}
            className={cn(
              'shrink-0 px-3 py-1.5 text-xs font-medium rounded-pill transition-colors',
              search[key]
                ? 'bg-accent text-text-on-accent'
                : 'bg-bg-elevated text-text-secondary hover:text-text-primary',
            )}
          >
            {label}
          </button>
        ))}

        {hasActiveFilters && (
          <button
            onClick={clearFilters}
            className="shrink-0 px-3 py-1.5 text-xs font-medium rounded-pill text-danger hover:bg-danger/10 transition-colors"
          >
            Clear
          </button>
        )}
      </div>

      {/* Summary panel */}
      {showSummary && (
        <Card className="mb-4">
          <CardContent>
            {summaryQuery.isLoading ? (
              <div className="flex justify-center py-4">
                <Spinner />
              </div>
            ) : summaryQuery.data?.data && summaryQuery.data.data.length > 0 ? (
              <div className="space-y-2">
                {summaryQuery.data.data.map((s) => (
                  <div
                    key={s.groupKey}
                    className="flex items-center justify-between text-sm"
                  >
                    <span className="text-text-secondary">{s.groupLabel}</span>
                    <div className="flex items-center gap-4">
                      <span className="font-mono text-accent">
                        +{formatCurrency(s.totalIncome)}
                      </span>
                      <span className="font-mono text-danger">
                        {formatCurrency(s.totalExpenses)}
                      </span>
                      <span className="font-mono font-medium">
                        {formatCurrency(s.net)}
                      </span>
                      <span className="text-text-secondary text-xs">
                        {s.transactionCount} txns
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-text-secondary text-center py-4">
                No summary data
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {/* Transaction list */}
      {txQuery.isLoading ? (
        <div className="flex justify-center py-16">
          <Spinner size="lg" />
        </div>
      ) : transactions.length === 0 ? (
        <div className="text-center py-16">
          <p className="text-text-secondary">No transactions found</p>
        </div>
      ) : (
        <div className="space-y-1">
          {transactions.map((tx) => (
            <Link
              key={tx.id}
              to="/transactions/$id"
              params={{ id: tx.id }}
              className="flex items-center gap-3 px-3 py-3 -mx-3 rounded-lg hover:bg-bg-elevated transition-colors group"
              onClick={(e) => {
                if ((e.target as HTMLElement).closest('[data-checkbox]')) {
                  e.preventDefault();
                }
              }}
            >
              <button
                data-checkbox
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  toggleSelect(tx.id);
                }}
                className={cn(
                  'shrink-0 w-5 h-5 rounded border-2 flex items-center justify-center transition-colors',
                  selectedIds.has(tx.id)
                    ? 'bg-accent border-accent text-text-on-accent'
                    : 'border-border group-hover:border-text-secondary',
                )}
              >
                {selectedIds.has(tx.id) && <CheckCircle2 size={12} />}
              </button>

              <span className="shrink-0 w-14 text-xs text-text-secondary">
                {formatCompactDate(tx.date)}
              </span>

              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-text-primary truncate">
                  {tx.isListTransferAggregate ? tx.description : tx.merchant}
                </p>
                {!tx.isListTransferAggregate && tx.description && (
                  <p className="text-xs text-text-secondary truncate">
                    {tx.description}
                  </p>
                )}
              </div>

              {tx.categoryName ? (
                <Badge variant="default" className="shrink-0 hidden sm:inline-flex">
                  {tx.categoryName}
                </Badge>
              ) : (
                <Badge variant="warning" className="shrink-0 hidden sm:inline-flex">
                  Uncategorized
                </Badge>
              )}

              <AmountDisplay
                amount={tx.amount}
                colorize={!tx.isListTransferAggregate}
                size="sm"
                className={cn(
                  'shrink-0 w-24 text-right',
                  tx.isListTransferAggregate && 'text-text-primary',
                )}
              />

              <span
                className={cn(
                  'shrink-0 w-2 h-2 rounded-full',
                  tx.status === 'confirmed' ? 'bg-accent' : 'bg-warning',
                )}
                title={tx.status}
              />

              {tx.itemCount > 0 && (
                <Badge variant="info" className="shrink-0">
                  <Package size={10} className="mr-1" />
                  {tx.itemCount}
                </Badge>
              )}

              {tx.receiptId && (
                <Receipt size={14} className="shrink-0 text-text-secondary" />
              )}
            </Link>
          ))}

          <div ref={sentinelRef} className="h-1" />
          {txQuery.isFetchingNextPage && (
            <div className="flex justify-center py-4">
              <Spinner />
            </div>
          )}
        </div>
      )}

      {/* Bulk actions bar */}
      {selectedIds.size > 0 && (
        <div className="fixed bottom-0 left-0 right-0 z-40 bg-bg-card border-t border-border px-4 py-3 safe-area-bottom md:left-64">
          <div className="flex items-center justify-between max-w-3xl mx-auto">
            <div className="flex items-center gap-3">
              <span className="text-sm font-medium">
                {selectedIds.size} selected
              </span>
              <Button variant="ghost" size="sm" onClick={toggleSelectAll}>
                {isAllSelected ? 'Deselect All' : 'Select All'}
              </Button>
            </div>
            <div className="flex items-center gap-2 relative">
              <Button
                size="sm"
                onClick={handleBulkConfirm}
                disabled={isBulkLoading}
              >
                <CheckCircle2 size={14} />
                Confirm
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowCategoryPicker((s) => !s)}
                disabled={isBulkLoading}
              >
                <Tags size={14} />
                Categorize
              </Button>

              {showCategoryPicker && (
                <div className="absolute bottom-full right-0 mb-2 w-64 bg-bg-card border border-border rounded-xl p-3 shadow-xl">
                  <p className="text-xs text-text-secondary mb-2">
                    Pick a category
                  </p>
                  <Select
                    value=""
                    onChange={(e) => {
                      if (e.target.value) handleBulkCategorize(e.target.value);
                    }}
                    options={categoryOptions}
                    placeholder="Select category…"
                    className="text-sm"
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
