import { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { ResponsiveLine } from '@nivo/line';
import { ResponsivePie } from '@nivo/pie';
import { AlertTriangle, TrendingUp } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { MetricCard } from '@/components/domain/MetricCard';
import { Card, CardContent, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Spinner';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { MetricCardSkeleton } from '@/components/ui/Skeleton';
import { AmountDisplay } from '@/components/domain/AmountDisplay';
import { dashboardApi } from '@/api/dashboard';
import { budgetsApi } from '@/api/budgets';
import { formatCurrency } from '@/lib/format';
import { cashflowNivoTheme, CHART_COLORS } from '@/lib/nivoTheme';
import { cn } from '@/lib/cn';

function getMonthRange(offset = 0) {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const end = new Date(now.getFullYear(), now.getMonth() + offset + 1, 0);
  return {
    dateFrom: start.toISOString().split('T')[0]!,
    dateTo: end.toISOString().split('T')[0]!,
    label: start.toLocaleDateString('en-CA', { month: 'long', year: 'numeric' }),
  };
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const [monthOffset, setMonthOffset] = useState(0);
  const [bucket, setBucket] = useState<'day' | 'week' | 'month'>('day');

  const { dateFrom, dateTo, label: monthLabel } = useMemo(
    () => getMonthRange(monthOffset),
    [monthOffset],
  );

  const overviewQuery = useQuery({
    queryKey: ['dashboard', 'overview', { dateFrom, dateTo }],
    queryFn: () => dashboardApi.overview({ dateFrom, dateTo }),
  });

  const spendingOverTimeQuery = useQuery({
    queryKey: ['dashboard', 'spending-over-time', { dateFrom, dateTo, bucket }],
    queryFn: () => dashboardApi.spendingOverTime({ dateFrom, dateTo, bucket }),
  });

  const categoryQuery = useQuery({
    queryKey: ['dashboard', 'spending-by-category', { dateFrom, dateTo }],
    queryFn: () => dashboardApi.spendingByCategory({ dateFrom, dateTo }),
  });

  const accountsQuery = useQuery({
    queryKey: ['dashboard', 'accounts-overview'],
    queryFn: () => dashboardApi.accountsOverview(),
  });

  const budgetReportQuery = useQuery({
    queryKey: ['budgets', 'report'],
    queryFn: () => budgetsApi.report(),
  });

  const overview = overviewQuery.data?.data;
  const spendingData = spendingOverTimeQuery.data?.data;
  const categoryData = categoryQuery.data?.data;
  const accounts = accountsQuery.data?.data;
  const budgetReport = budgetReportQuery.data?.data;

  const lineData = useMemo(() => {
    if (!spendingData) return [];
    return [
      {
        id: 'Income',
        color: CHART_COLORS.income,
        data: spendingData.map((d) => ({ x: d.groupLabel, y: d.totalIncome })),
      },
      {
        id: 'Expenses',
        color: CHART_COLORS.expense,
        data: spendingData.map((d) => ({ x: d.groupLabel, y: Math.abs(d.totalExpenses) })),
      },
    ];
  }, [spendingData]);

  const pieData = useMemo(() => {
    if (!categoryData) return [];
    const sorted = [...categoryData]
      .sort((a, b) => Math.abs(b.totalExpenses) - Math.abs(a.totalExpenses))
      .slice(0, 8);
    return sorted.map((c, i) => ({
      id: c.categoryName || 'Uncategorized',
      label: c.categoryName || 'Uncategorized',
      value: Math.abs(c.totalExpenses),
      color: c.categoryId === 'uncategorized'
        ? CHART_COLORS.warning
        : CHART_COLORS.categories[i % CHART_COLORS.categories.length],
      categoryId: c.categoryId,
    }));
  }, [categoryData]);

  return (
    <div>
      <PageHeader
        title="Dashboard"
        actions={
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => setMonthOffset((o) => o - 1)}>
              ←
            </Button>
            <span className="text-sm font-medium min-w-[140px] text-center">
              {monthLabel}
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setMonthOffset((o) => o + 1)}
              disabled={monthOffset >= 0}
            >
              →
            </Button>
          </div>
        }
      />

      {/* Overview Cards */}
      <div className="flex gap-3 overflow-x-auto pb-2 mb-6 -mx-4 px-4 md:mx-0 md:px-0 md:grid md:grid-cols-5">
        {overviewQuery.isLoading ? (
          <>
            {Array.from({ length: 5 }).map((_, i) => (
              <MetricCardSkeleton key={i} />
            ))}
          </>
        ) : overview ? (
          <>
            <MetricCard
              label="Income"
              value={formatCurrency(overview.totalIncome)}
              valueColor="accent"
            />
            <MetricCard
              label="Expenses"
              value={formatCurrency(overview.totalExpenses)}
              valueColor="danger"
            />
            <MetricCard
              label="Net"
              value={formatCurrency(overview.net)}
              valueColor={overview.net >= 0 ? 'accent' : 'danger'}
            />
            <MetricCard
              label="Transactions"
              value={String(overview.transactionCount)}
              onClick={() => navigate({ to: '/transactions' })}
            />
            <MetricCard
              label="Avg Transaction"
              value={formatCurrency(overview.averageTransactionAmount)}
            />
          </>
        ) : null}
      </div>

      {/* Alert badges */}
      {overview && (overview.draftTransactionCount > 0 || overview.unmatchedReceiptCount > 0) && (
        <div className="flex flex-wrap gap-2 mb-6">
          {overview.draftTransactionCount > 0 && (
            <Badge
              variant="warning"
              className="cursor-pointer"
              onClick={() => navigate({ to: '/transactions', search: { status: 'draft' } })}
            >
              <AlertTriangle size={12} className="mr-1" />
              {overview.draftTransactionCount} transactions need review
            </Badge>
          )}
          {overview.unmatchedReceiptCount > 0 && (
            <Badge
              variant="danger"
              className="cursor-pointer"
              onClick={() => navigate({ to: '/receipts', search: { status: 'unmatched' } })}
            >
              {overview.unmatchedReceiptCount} receipts unmatched
            </Badge>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
        {/* Spending Over Time */}
        <ErrorBoundary level="widget">
        <Card>
          <div className="flex items-center justify-between mb-4">
            <CardTitle>Spending Over Time</CardTitle>
            <div className="flex gap-1">
              {(['day', 'week', 'month'] as const).map((b) => (
                <button
                  key={b}
                  onClick={() => setBucket(b)}
                  className={cn(
                    'px-3 py-1 text-xs rounded-pill transition-colors',
                    bucket === b
                      ? 'bg-accent text-text-on-accent'
                      : 'bg-bg-elevated text-text-secondary hover:text-text-primary',
                  )}
                >
                  {b.charAt(0).toUpperCase() + b.slice(1)}
                </button>
              ))}
            </div>
          </div>
          <CardContent>
            <div className="h-64">
              {spendingOverTimeQuery.isLoading ? (
                <div className="flex items-center justify-center h-full">
                  <Spinner />
                </div>
              ) : lineData.length > 0 ? (
                <ResponsiveLine
                  data={lineData}
                  theme={cashflowNivoTheme}
                  margin={{ top: 10, right: 20, bottom: 30, left: 60 }}
                  xScale={{ type: 'point' }}
                  yScale={{ type: 'linear', min: 0, max: 'auto' }}
                  colors={[CHART_COLORS.income, CHART_COLORS.expense]}
                  enableArea={true}
                  areaOpacity={0.1}
                  pointSize={6}
                  pointBorderWidth={2}
                  pointBorderColor={{ from: 'serieColor' }}
                  pointColor="#242424"
                  useMesh={true}
                  enableGridX={false}
                  axisBottom={{
                    tickRotation: -45,
                    tickSize: 0,
                    tickPadding: 8,
                  }}
                  axisLeft={{
                    tickSize: 0,
                    tickPadding: 8,
                    format: (v) => `$${Number(v) >= 1000 ? `${(Number(v) / 1000).toFixed(0)}k` : v}`,
                  }}
                />
              ) : (
                <p className="text-center text-text-secondary text-sm pt-20">No data</p>
              )}
            </div>
          </CardContent>
        </Card>
        </ErrorBoundary>

        {/* Spending by Category */}
        <ErrorBoundary level="widget">
        <Card>
          <CardTitle className="mb-4">Spending by Category</CardTitle>
          <CardContent>
            <div className="h-64">
              {categoryQuery.isLoading ? (
                <div className="flex items-center justify-center h-full">
                  <Spinner />
                </div>
              ) : pieData.length > 0 ? (
                <ResponsivePie
                  data={pieData}
                  theme={cashflowNivoTheme}
                  margin={{ top: 10, right: 80, bottom: 10, left: 80 }}
                  innerRadius={0.6}
                  padAngle={1}
                  cornerRadius={4}
                  activeOuterRadiusOffset={4}
                  colors={{ datum: 'data.color' }}
                  borderWidth={0}
                  arcLinkLabelsSkipAngle={10}
                  arcLinkLabelsTextColor="#A0A0A0"
                  arcLinkLabelsColor={{ from: 'color' }}
                  arcLabelsSkipAngle={10}
                  arcLabelsTextColor="#1A1A1A"
                  onClick={(node) => {
                    const d = node.data as { categoryId?: string };
                    if (d.categoryId && d.categoryId !== 'uncategorized') {
                      navigate({
                        to: '/transactions',
                        search: { categoryId: d.categoryId },
                      });
                    }
                  }}
                />
              ) : (
                <p className="text-center text-text-secondary text-sm pt-20">No data</p>
              )}
            </div>
          </CardContent>
        </Card>
        </ErrorBoundary>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Accounts Overview */}
        <Card>
          <CardTitle className="mb-4">Accounts</CardTitle>
          <CardContent>
            {accountsQuery.isLoading ? (
              <Spinner />
            ) : accounts && accounts.length > 0 ? (
              <div className="space-y-3">
                {accounts.map((a) => (
                  <div
                    key={a.accountId}
                    className="flex items-center justify-between py-2 cursor-pointer hover:bg-bg-elevated -mx-2 px-2 rounded-lg transition-colors"
                    onClick={() => navigate({ to: '/accounts/$id', params: { id: a.accountId } })}
                  >
                    <span className="text-sm font-medium">{a.accountName}</span>
                    <div className="text-right">
                      <AmountDisplay amount={a.net} size="sm" />
                      <p className="text-xs text-text-secondary">
                        {a.transactionCount} txns
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-text-secondary">No accounts yet</p>
            )}
          </CardContent>
        </Card>

        {/* Budget Summary */}
        <Card>
          <div className="flex items-center justify-between mb-4">
            <CardTitle>Budget Summary</CardTitle>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate({ to: '/budgets' })}
            >
              View All
            </Button>
          </div>
          <CardContent>
            {budgetReportQuery.isLoading ? (
              <Spinner />
            ) : budgetReport ? (
              <div>
                <div className="flex items-center justify-between text-sm mb-3">
                  <span className="text-text-secondary">Spent</span>
                  <span className="font-mono">
                    {formatCurrency(budgetReport.totals.totalActual)} / {formatCurrency(budgetReport.totals.budgetedAmount)}
                  </span>
                </div>
                <div className="w-full h-2 bg-bg-elevated rounded-full overflow-hidden mb-3">
                  <div
                    className={cn(
                      'h-full rounded-full transition-all',
                      budgetReport.totals.totalActual <= budgetReport.totals.budgetedAmount
                        ? 'bg-accent'
                        : 'bg-danger',
                    )}
                    style={{
                      width: `${Math.min(100, (budgetReport.totals.totalActual / Math.max(budgetReport.totals.budgetedAmount, 1)) * 100)}%`,
                    }}
                  />
                </div>
                <div className="flex items-center justify-between text-xs text-text-secondary">
                  <span>
                    <TrendingUp size={12} className="inline mr-1" />
                    {budgetReport.totals.onTrackCount}/{budgetReport.budgets.length} on track
                  </span>
                  {budgetReport.unbudgetedSpend > 0 && (
                    <span className="text-warning">
                      {formatCurrency(budgetReport.unbudgetedSpend)} unbudgeted
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-sm text-text-secondary">No budgets set</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Mixed currency disclaimer */}
      {accounts && accounts.length > 1 && (
        <p className="text-xs text-text-secondary text-center mt-6 opacity-60">
          Totals shown in CAD. Amounts from non-CAD accounts are not converted.
        </p>
      )}
    </div>
  );
}
