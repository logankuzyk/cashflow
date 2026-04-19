import { ResponsiveBar } from '@nivo/bar';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import {
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  ChevronRight,
  BarChart3,
} from 'lucide-react';
import { useMemo } from 'react';

import { budgetsApi } from '@/api/budgets';
import { AmountDisplay } from '@/components/domain/AmountDisplay';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Card, CardContent, CardTitle } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Spinner } from '@/components/ui/Spinner';
import { cn } from '@/lib/cn';
import { formatCurrency, formatPercent } from '@/lib/format';
import { cashflowNivoTheme, CHART_COLORS } from '@/lib/nivoTheme';

const periodLabels: Record<string, string> = {
  monthly: 'Monthly',
  weekly: 'Weekly',
  yearly: 'Yearly',
};

export default function BudgetReportPage() {
  const reportQuery = useQuery({
    queryFn: () => budgetsApi.report(),
    queryKey: ['budgets', 'report'],
  });

  const report = reportQuery.data?.data;

  const barData = useMemo(() => {
    if (!report) return [];
    return report.budgets.map((b) => ({
      actual: b.currentSpend,
      budgeted: b.amount,
      category: b.categoryName,
    }));
  }, [report]);

  if (reportQuery.isLoading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Spinner />
      </div>
    );
  }

  if (!report) {
    return (
      <EmptyState
        icon={<BarChart3 size={40} />}
        title="No budget data"
        description="Create budgets to see your spending report."
      />
    );
  }

  const { budgets, totals, unbudgetedSpend } = report;

  return (
    <div>
      <PageHeader title="Budget Report" />

      {/* Summary Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        <Card>
          <CardContent>
            <p className="text-xs text-text-secondary mb-1">Budgeted</p>
            <p className="text-lg font-bold font-mono text-text-primary">
              {formatCurrency(totals.budgetedAmount)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <p className="text-xs text-text-secondary mb-1">Actual Spend</p>
            <AmountDisplay amount={-totals.totalActual} size="lg" />
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <p className="text-xs text-text-secondary mb-1">Projected</p>
            <p className="text-lg font-bold font-mono text-text-primary">
              {formatCurrency(totals.projectedTotal)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <p className="text-xs text-text-secondary mb-1">On Track</p>
            <div className="flex items-center gap-2">
              <span className="text-lg font-bold text-text-primary">
                {totals.onTrackCount}/{budgets.length}
              </span>
              <TrendingUp size={16} className="text-accent" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Budgeted vs Actual Chart */}
      {barData.length > 0 && (
        <Card className="mb-6">
          <CardTitle className="mb-4">Budgeted vs Actual by Category</CardTitle>
          <CardContent>
            <div className="h-72">
              <ResponsiveBar
                data={barData}
                keys={['budgeted', 'actual']}
                indexBy="category"
                groupMode="grouped"
                theme={cashflowNivoTheme}
                margin={{ bottom: 50, left: 60, right: 20, top: 10 }}
                padding={0.3}
                colors={[CHART_COLORS.accentMuted, CHART_COLORS.accent]}
                borderRadius={4}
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
                labelSkipWidth={32}
                labelSkipHeight={16}
                labelTextColor="#1A1A1A"
                legends={[
                  {
                    anchor: 'top-right',
                    dataFrom: 'keys',
                    direction: 'row',
                    itemHeight: 20,
                    itemTextColor: '#A0A0A0',
                    itemWidth: 80,
                    symbolShape: 'circle',
                    symbolSize: 10,
                    translateY: -5,
                  },
                ]}
              />
            </div>
          </CardContent>
        </Card>
      )}

      {/* Unbudgeted Spend Callout */}
      {unbudgetedSpend > 0 && (
        <Card className="mb-6 border-warning/30">
          <CardContent>
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-full bg-warning/15">
                <AlertTriangle size={20} className="text-warning" />
              </div>
              <div>
                <p className="text-sm font-semibold text-text-primary">Unbudgeted Spending</p>
                <p className="text-xs text-text-secondary">
                  <span className="font-mono font-medium text-warning">
                    {formatCurrency(unbudgetedSpend)}
                  </span>{' '}
                  spent in categories without a budget
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* All Budgets Table */}
      <Card>
        <CardTitle className="mb-4">All Budgets</CardTitle>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left">
                  <th className="py-2 pr-4 text-xs font-medium text-text-secondary">Category</th>
                  <th className="py-2 pr-4 text-xs font-medium text-text-secondary text-right">Budget</th>
                  <th className="py-2 pr-4 text-xs font-medium text-text-secondary text-right">Actual</th>
                  <th className="py-2 pr-4 text-xs font-medium text-text-secondary text-right">%</th>
                  <th className="py-2 pr-4 text-xs font-medium text-text-secondary">Period</th>
                  <th className="py-2 text-xs font-medium text-text-secondary text-center">Status</th>
                </tr>
              </thead>
              <tbody>
                {budgets.map((b) => {
                  const isOver = b.percentUsed > 100;
                  return (
                    <tr
                      key={b.id}
                      className="border-b border-border/50 hover:bg-bg-elevated transition-colors"
                    >
                      <td className="py-3 pr-4">
                        <Link
                          to="/budgets/$id"
                          params={{ id: b.id }}
                          className="text-text-primary hover:text-accent transition-colors font-medium"
                        >
                          {b.categoryName}
                        </Link>
                        {b.categoryPath.length > 1 && (
                          <p className="text-xs text-text-secondary flex items-center gap-0.5 mt-0.5">
                            {b.categoryPath.slice(0, -1).map((seg, i) => (
                              <span key={i} className="flex items-center gap-0.5">
                                {i > 0 && <ChevronRight size={10} />}
                                {seg}
                              </span>
                            ))}
                          </p>
                        )}
                      </td>
                      <td className="py-3 pr-4 text-right font-mono text-text-primary">
                        {formatCurrency(b.amount)}
                      </td>
                      <td className="py-3 pr-4 text-right">
                        <AmountDisplay amount={-b.currentSpend} size="sm" />
                      </td>
                      <td className={cn(
                        'py-3 pr-4 text-right font-mono font-medium',
                        isOver ? 'text-danger' : 'text-accent',
                      )}>
                        {formatPercent(b.percentUsed)}
                      </td>
                      <td className="py-3 pr-4">
                        <Badge>{periodLabels[b.period] ?? b.period}</Badge>
                      </td>
                      <td className="py-3 text-center">
                        {b.onTrack ? (
                          <TrendingUp size={16} className="text-accent inline-block" />
                        ) : (
                          <TrendingDown size={16} className="text-danger inline-block" />
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
