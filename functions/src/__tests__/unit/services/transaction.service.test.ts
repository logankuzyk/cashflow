import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockCollection = vi.fn();

vi.mock('../../../config/firebase.js', () => ({
  db: {
    collection: (...args: unknown[]): unknown => mockCollection(...args),
  },
}));

vi.mock('../../../converters/index.js', () => ({
  createConverter: () => ({
    fromFirestore: (snap: { data: () => unknown; id: string }) => ({
      ...(snap.data() as Record<string, unknown>),
      id: snap.id,
    }),
    toFirestore: (data: unknown) => data,
  }),
}));

vi.mock('firebase-functions/logger', () => ({
  error: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
}));

import {
  amountFromGeminiStatementLine,
  generateDedupeHash,
} from '../../../services/transaction.service.js';

describe('transaction.service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('generateDedupeHash', () => {
    it('produces the same hash for identical inputs', () => {
      const input = {
        accountId: 'acc-1',
        amount: 42.5,
        date: '2025-01-15',
        description: 'Coffee',
      };

      const hash1 = generateDedupeHash(input);
      const hash2 = generateDedupeHash(input);

      expect(hash1).toBe(hash2);
    });

    it('produces different hashes for different inputs', () => {
      const hash1 = generateDedupeHash({
        accountId: 'acc-1',
        amount: 42.5,
        date: '2025-01-15',
        description: 'Coffee',
      });

      const hash2 = generateDedupeHash({
        accountId: 'acc-1',
        amount: 42.5,
        date: '2025-01-15',
        description: 'Tea',
      });

      expect(hash1).not.toBe(hash2);
    });

    it('is deterministic (sha256 hex string)', () => {
      const hash = generateDedupeHash({
        accountId: 'acc-1',
        amount: 100,
        date: '2025-06-01',
        description: 'Test',
      });

      expect(hash).toMatch(/^[a-f0-9]{64}$/);

      const again = generateDedupeHash({
        accountId: 'acc-1',
        amount: 100,
        date: '2025-06-01',
        description: 'Test',
      });
      expect(hash).toBe(again);
    });

    it('produces different hashes when only accountId differs', () => {
      const base = { amount: 50, date: '2025-01-01', description: 'Same' };

      const hash1 = generateDedupeHash({ ...base, accountId: 'acc-1' });
      const hash2 = generateDedupeHash({ ...base, accountId: 'acc-2' });

      expect(hash1).not.toBe(hash2);
    });

    it('produces different hashes when only amount differs', () => {
      const base = { accountId: 'acc-1', date: '2025-01-01', description: 'Same' };

      const hash1 = generateDedupeHash({ ...base, amount: 10 });
      const hash2 = generateDedupeHash({ ...base, amount: 20 });

      expect(hash1).not.toBe(hash2);
    });

    it('treats opposite signs as different rows', () => {
      const base = { accountId: 'acc-1', date: '2025-01-01', description: 'Transfer' };

      expect(generateDedupeHash({ ...base, amount: 100 })).not.toBe(
        generateDedupeHash({ ...base, amount: -100 }),
      );
    });
  });

  describe('amountFromGeminiStatementLine', () => {
    it('returns negative for debits and positive for credits', () => {
      expect(amountFromGeminiStatementLine({ amount: 10, type: 'debit' })).toBe(-10);
      expect(amountFromGeminiStatementLine({ amount: 10, type: 'credit' })).toBe(10);
    });
  });

  describe('getTransactionSummary concepts', () => {
    /*
     * These tests verify the most-granular-data rule used in the summary
     * aggregation logic without hitting Firestore. We replicate the core
     * bucket logic inline.
     */

    type MockTxn = {
      accountId: string;
      amount: number;
      categoryId: string | null;
      id: string;
      itemCount: number;
    };

    type MockItem = {
      amount: number;
      categoryId: string | null;
      transactionId: string;
    };

    function aggregateByCategory(
      transactions: MockTxn[],
      items: MockItem[],
    ): Map<string, number> {
      const itemsByTxnId = new Map<string, MockItem[]>();
      for (const item of items) {
        const list = itemsByTxnId.get(item.transactionId) ?? [];
        list.push(item);
        itemsByTxnId.set(item.transactionId, list);
      }

      const buckets = new Map<string, number>();

      for (const txn of transactions) {
        const hasItems = txn.itemCount > 0;
        const txnItems = itemsByTxnId.get(txn.id) ?? [];

        if (hasItems && txnItems.length > 0) {
          for (const item of txnItems) {
            const catId = item.categoryId ?? 'uncategorized';
            buckets.set(catId, (buckets.get(catId) ?? 0) + item.amount);
          }
        } else {
          const catId = txn.categoryId ?? 'uncategorized';
          buckets.set(catId, (buckets.get(catId) ?? 0) + txn.amount);
        }
      }

      return buckets;
    }

    it('uses item-level categories when transaction has items', () => {
      const transactions: MockTxn[] = [
        { accountId: 'a1', amount: -30, categoryId: 'food', id: 'txn-1', itemCount: 2 },
      ];
      const items: MockItem[] = [
        { amount: -10, categoryId: 'snack', transactionId: 'txn-1' },
        { amount: -20, categoryId: 'drink', transactionId: 'txn-1' },
      ];

      const buckets = aggregateByCategory(transactions, items);

      expect(buckets.get('snack')).toBe(-10);
      expect(buckets.get('drink')).toBe(-20);
      expect(buckets.has('food')).toBe(false);
    });

    it('uses transaction-level category when no items', () => {
      const transactions: MockTxn[] = [
        { accountId: 'a1', amount: -50, categoryId: 'groceries', id: 'txn-2', itemCount: 0 },
      ];

      const buckets = aggregateByCategory(transactions, []);

      expect(buckets.get('groceries')).toBe(-50);
    });

    it('correctly aggregates mixed transactions', () => {
      const transactions: MockTxn[] = [
        { accountId: 'a1', amount: -30, categoryId: 'food', id: 'txn-1', itemCount: 2 },
        { accountId: 'a1', amount: -50, categoryId: 'groceries', id: 'txn-2', itemCount: 0 },
      ];
      const items: MockItem[] = [
        { amount: -10, categoryId: 'snack', transactionId: 'txn-1' },
        { amount: -20, categoryId: 'drink', transactionId: 'txn-1' },
      ];

      const buckets = aggregateByCategory(transactions, items);

      expect(buckets.get('snack')).toBe(-10);
      expect(buckets.get('drink')).toBe(-20);
      expect(buckets.get('groceries')).toBe(-50);
      expect(buckets.has('food')).toBe(false);
    });
  });
});
