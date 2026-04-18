import { type QueryClient } from '@tanstack/react-query';

/** Call after changes that affect dashboard aggregates (transactions, items, categories). */
export function invalidateDashboardAndBudgets(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  void queryClient.invalidateQueries({ queryKey: ['budgets'] });
}
