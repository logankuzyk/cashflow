import { ResponsiveBar } from '@nivo/bar';
import { ResponsiveLine } from '@nivo/line';
import { ResponsivePie } from '@nivo/pie';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { AlertTriangle, TrendingUp } from 'lucide-react';
import { useState, useMemo } from 'react';

import { budgetsApi } from '@/api/budgets';
import { dashboardApi } from '@/api/dashboard';
import { AmountDisplay } from '@/components/domain/AmountDisplay';
import { MetricCard } from '@/components/domain/MetricCard';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardTitle } from '@/components/ui/Card';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { MetricCardSkeleton } from '@/components/ui/Skeleton';
import { Spinner } from '@/components/ui/Spinner';
import { cn } from '@/lib/cn';
import { formatCurrency } from '@/lib/format';
import { cashflowNivoTheme, CHART_COLORS } from '@/lib/nivoTheme';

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
    queryFn: () => dashboardApi.overview({ dateFrom, dateTo }),
    queryKey: ['dashboard', 'overview', { dateFrom, dateTo }],
  });

  const spendingOverTimeQuery = useQuery({
    queryFn: () => dashboardApi.spendingOverTime({ bucket, dateFrom, dateTo }),
    queryKey: ['dashboard', 'spending-over-time', { bucket, dateFrom, dateTo }],
  });

  const categoryQuery = useQuery({
    queryFn: () => dashboardApi.spendingByCategory({ dateFrom, dateTo }),
    queryKey: ['dashboard', 'spending-by-category', { dateFrom, dateTo }],
  });

  const accountsQuery = useQuery({
    queryFn: () => dashboardApi.accountsOverview(),
    queryKey: ['dashboard', 'accounts-overview'],
  });

  const budgetReportQuery = useQuery({
    queryFn: () => budgetsApi.report(),
    queryKey: ['budgets', 'report'],
  });

  const monthEndBalancesQuery = useQuery({
    queryFn: () => dashboardApi.monthEndBalances({ dateFrom, dateTo }),
    queryKey: ['dashboard', 'month-end-balances', { dateFrom, dateTo }],
  });

  const netWorthQuery = useQuery({
    queryFn: () => dashboardApi.netWorth({ dateFrom, dateTo }),
    queryKey: ['dashboard', 'net-worth', { dateFrom, dateTo }],
  });

  const overview = overviewQuery.data?.data;
  const spendingData = spendingOverTimeQuery.data?.data;
  const categoryData = categoryQuery.data?.data;
  const accounts = accountsQuery.data?.data;
  const budgetReport = budgetReportQuery.data?.data;
  const monthEndBalances = monthEndBalancesQuery.data?.data;
  const netWorthPeriod = netWorthQuery.data?.data;

  const barData = useMemo(() => {
    if (!spendingData) return [];
    return spendingData.map((d) => ({
      expenses: Math.abs(d.totalExpenses),
      groupLabel: d.groupLabel,
      income: d.totalIncome,
    }));
  }, [spendingData]);

  const balanceLineData = useMemo(() => {
    if (!spendingData?.length) return [];
    const hasAllBalances = spendingData.every((d) => d.endPeriodBalance != null);
    if (!hasAllBalances) return [];
    return [
      {
        color: '#9CA3AF',
        data: spendingData.map((d) => ({
          x: d.groupLabel,
          y: d.endPeriodBalance as number,
        })),
        id: 'Balance',
      },
    ];
  }, [spendingData]);

  const pieData = useMemo(() => {
    if (!categoryData) return [];
    const sorted = [...categoryData]
      .sort(
        (a, b) =>
          Math.abs(b.totalExpenses) +
          Math.abs(b.totalIncome) -
          (Math.abs(a.totalExpenses) + Math.abs(a.totalIncome)),
      )
      .slice(0, 8);
    return sorted.map((c, i) => ({
      categoryId: c.categoryId,
      color: c.categoryId === 'uncategorized'
        ? CHART_COLORS.warning
        : CHART_COLORS.categories[i % CHART_COLORS.categories.length],
      id: c.categoryName || 'Uncategorized',
      label: c.categoryName || 'Uncategorized',
      value: Math.abs(c.totalExpenses) + Math.abs(c.totalIncome),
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
              onClick={() => navigate({ search: { status: 'draft' }, to: '/transactions' })}
            >
              <AlertTriangle size={12} className="mr-1" />
              {overview.draftTransactionCount} transactions need review
            </Badge>
          )}
          {overview.unmatchedReceiptCount > 0 && (
            <Badge
              variant="danger"
              className="cursor-pointer"
              onClick={() => navigate({ search: { status: 'unmatched' }, to: '/receipts' })}
            >
              {overview.unmatchedReceiptCount} receipts unmatched
            </Badge>
          )}
        </div>
      )}

      <ErrorBoundary level="widget">
        <Card className="mb-4">
          <CardTitle className="mb-2">Net worth</CardTitle>
          <CardContent>
            <p className="text-xs text-text-secondary mb-4">
              From imported statement balances and brokerage holdings (statement values only—not live market data).
            </p>
            {netWorthQuery.isLoading ? (
              <div className="flex justify-center py-8">
                <Spinner />
              </div>
            ) : netWorthPeriod ? (
              <div className="space-y-4">
                {(netWorthPeriod.periodStart.isPartial || netWorthPeriod.periodEnd.isPartial) && (
                  <p className="text-xs text-amber-500 flex items-center gap-1">
                    <AlertTriangle size={14} />
                    Some accounts lack a processed statement on or before these dates—totals may be incomplete.
                  </p>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <p className="text-xs text-text-secondary mb-1">Start ({netWorthPeriod.periodStart.asOf})</p>
                    <p className="text-lg font-semibold font-mono text-text-primary">
                      {formatCurrency(netWorthPeriod.periodStart.total)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-text-secondary mb-1">End ({netWorthPeriod.periodEnd.asOf})</p>
                    <p className="text-lg font-semibold font-mono text-text-primary">
                      {formatCurrency(netWorthPeriod.periodEnd.total)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-text-secondary mb-1">Change</p>
                    <p
                      className={cn(
                        'text-lg font-semibold font-mono',
                        netWorthPeriod.deltaTotal >= 0 ? 'text-accent' : 'text-danger',
                      )}
                    >
                      {netWorthPeriod.deltaTotal >= 0 ? '+' : ''}
                      {formatCurrency(netWorthPeriod.deltaTotal)}
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm border-t border-border-subtle pt-4">
                  <div>
                    <p className="font-medium text-text-primary mb-2">End of period — cash (bank &amp; savings)</p>
                    <AmountDisplay amount={netWorthPeriod.periodEnd.bankAndSavingsTotal} colorize={false} />
                    <p className="font-medium text-text-primary mt-3 mb-1">Credit cards (owed)</p>
                    <AmountDisplay amount={-netWorthPeriod.periodEnd.creditCardDebt} colorize={false} />
                    <p className="font-medium text-text-primary mt-3 mb-1">Investments total</p>
                    <p className="text-text-secondary text-xs mb-1">
                      Cash in brokerage: {formatCurrency(netWorthPeriod.periodEnd.investmentsCashTotal)} ·
                      Positions: {formatCurrency(netWorthPeriod.periodEnd.investmentsPositionsTotal)}
                    </p>
                    <AmountDisplay amount={netWorthPeriod.periodEnd.investmentsTotal} colorize={false} />
                  </div>
                  <div>
                    <p className="font-medium text-text-primary mb-2">Holdings at end (by symbol)</p>
                    {netWorthPeriod.periodEnd.holdings.length === 0 ? (
                      <p className="text-text-secondary text-xs">
                        No symbol-level holdings on statements for this date. Upload an investment statement with a
                        positions table, or totals may appear only in investments total.
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="text-left text-text-secondary border-b border-border-subtle">
                              <th className="py-1 pr-2">Symbol</th>
                              <th className="py-1 pr-2">Qty</th>
                              <th className="py-1 pr-2">Value</th>
                              <th className="py-1">Avg book</th>
                            </tr>
                          </thead>
                          <tbody>
                            {netWorthPeriod.periodEnd.holdings.map((row) => (
                              <tr key={row.symbol} className="border-b border-border-subtle/50">
                                <td className="py-1.5 pr-2 font-mono">{row.symbol}</td>
                                <td className="py-1.5 pr-2 font-mono">{row.quantity}</td>
                                <td className="py-1.5 pr-2 font-mono">{formatCurrency(row.marketValue)}</td>
                                <td className="py-1.5 font-mono text-text-secondary">
                                  {row.avgBookCost != null ? formatCurrency(row.avgBookCost) : '—'}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-text-secondary text-sm">Unable to load net worth.</p>
            )}
          </CardContent>
        </Card>
      </ErrorBoundary>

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
            <div className="space-y-2">
              <div className="h-52">
                {spendingOverTimeQuery.isLoading ? (
                  <div className="flex items-center justify-center h-full">
                    <Spinner />
                  </div>
                ) : barData.length > 0 ? (
                  <ResponsiveBar
                    data={barData}
                    theme={cashflowNivoTheme}
                    indexBy="groupLabel"
                    keys={['income', 'expenses']}
                    margin={{ bottom: 28, left: 52, right: 12, top: 10 }}
                    padding={0.35}
                    groupMode="stacked"
                    colors={[CHART_COLORS.income, CHART_COLORS.expense]}
                    axisBottom={{
                      tickPadding: 6,
                      tickRotation: -45,
                      tickSize: 0,
                    }}
                    axisLeft={{
                      format: (v) =>
                        `$${Number(v) >= 1000 ? `${(Number(v) / 1000).toFixed(0)}k` : v}`,
                      tickPadding: 8,
                      tickSize: 0,
                    }}
                    enableGridX={false}
                    labelSkipWidth={20}
                    labelSkipHeight={16}
                    enableLabel={false}
                  />
                ) : (
                  <p className="text-center text-text-secondary text-sm pt-16">No data</p>
                )}
              </div>
              {balanceLineData.length > 0 ? (
                <div className="h-36">
                  <p className="text-xs text-text-secondary mb-1">End-of-period balance (all accounts)</p>
                  <ResponsiveLine
                    data={balanceLineData}
                    theme={cashflowNivoTheme}
                    margin={{ bottom: 24, left: 52, right: 12, top: 8 }}
                    xScale={{ type: 'point' }}
                    yScale={{ max: 'auto', min: 'auto', type: 'linear' }}
                    colors={['#9CA3AF']}
                    pointSize={4}
                    pointBorderWidth={1}
                    enableArea={false}
                    useMesh={true}
                    enableGridX={false}
                    axisBottom={{
                      tickPadding: 4,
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
                </div>
              ) : spendingData && spendingData.length > 0 ? (
                <p className="text-xs text-text-secondary px-1">
                  Balance line appears when each account has a processed statement with closing balance before this range.
                </p>
              ) : null}
              {monthEndBalances && monthEndBalances.length > 0 && (
                <div className="text-xs text-text-secondary border-t border-border-subtle pt-2 mt-1">
                  <span className="font-medium text-text-primary">Month-end totals: </span>
                  {monthEndBalances
                    .filter((m) => m.totalBalance != null)
                    .map((m) => `${m.monthLabel}: ${formatCurrency(m.totalBalance!)}`)
                    .join(' · ') || 'Add statement closing balances to see month-end totals.'}
                </div>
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
                  margin={{ bottom: 10, left: 80, right: 80, top: 10 }}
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
                        search: { categoryId: d.categoryId },
                        to: '/transactions',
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
                    onClick={() => navigate({ params: { id: a.accountId }, to: '/accounts/$id' })}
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
