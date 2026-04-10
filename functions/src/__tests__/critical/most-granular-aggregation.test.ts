import { describe, it } from 'vitest';

/**
 * The "most granular data rule" lives in getTransactionSummary (transaction.service.ts).
 * When grouping by category:
 *   - If a transaction has items (itemCount > 0), each item's category is used.
 *   - If a transaction has no items, the transaction-level category is used.
 *
 * These tests validate that aggregation always uses the most granular source
 * available. All tests require Firestore emulators because the summary function
 * fetches items and categories from the database.
 */

describe('Most Granular Data Rule', () => {
  it.todo('uses item categories when transaction has items');

  it.todo('uses transaction category when no items exist');

  it.todo('handles mixed transactions (some with items, some without)');

  it.todo('correctly sums uncategorized spend from amount discrepancy');

  it.todo('includes descendant categories in parent spend');

  it.todo('reports sourceBreakdown (fromItems vs fromTransactions)');
});
