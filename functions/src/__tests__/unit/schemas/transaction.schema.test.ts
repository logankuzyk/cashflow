import { describe, expect, it } from 'vitest';

import {
  bulkCategorizeRequest,
  bulkConfirmRequest,
  transactionDoc,
  transactionFilters,
  updateTransactionRequest,
} from '../../../schemas/index.js';

const ts = new Date('2025-01-15T00:00:00Z');

const validTransaction = {
  id: 'txn-1',
  accountId: 'acc-1',
  categoryId: null,
  counterpartTransactionId: null,
  receiptId: null,
  statementId: 'stmt-1',
  transferGroupId: null,
  userId: 'user-1',
  amount: -42.5,
  categoryPath: [],
  createdAt: ts,
  date: ts,
  dedupeHash: 'abc123',
  description: 'Coffee shop',
  isTransfer: false,
  itemCount: 0,
  itemsTotal: null,
  merchant: 'Starbucks',
  notes: '',
  processingPhase: 'idle' as const,
  rawAmount: 42.5,
  status: 'draft' as const,
  updatedAt: ts,
};

describe('transactionDoc', () => {
  it('accepts a complete transaction', () => {
    expect(transactionDoc.safeParse(validTransaction).success).toBe(true);
  });

  it('applies defaults for optional fields', () => {
    const minimal = {
      id: 'txn-1',
      accountId: 'acc-1',
      statementId: 'stmt-1',
      userId: 'user-1',
      amount: -10,
      createdAt: ts,
      date: ts,
      dedupeHash: 'hash',
      description: 'Test',
      rawAmount: 10,
      updatedAt: ts,
    };
    const result = transactionDoc.parse(minimal);
    expect(result.categoryId).toBeNull();
    expect(result.receiptId).toBeNull();
    expect(result.status).toBe('draft');
    expect(result.merchant).toBe('');
    expect(result.notes).toBe('');
    expect(result.itemCount).toBe(0);
    expect(result.categoryPath).toEqual([]);
    expect(result.isTransfer).toBe(false);
    expect(result.counterpartTransactionId).toBeNull();
    expect(result.transferGroupId).toBeNull();
    expect(result.processingPhase).toBe('idle');
  });

  it('rejects missing required fields', () => {
    expect(transactionDoc.safeParse({}).success).toBe(false);
    const { id: _, ...noId } = validTransaction;
    expect(transactionDoc.safeParse(noId).success).toBe(false);
  });

  it('rejects invalid status', () => {
    expect(
      transactionDoc.safeParse({ ...validTransaction, status: 'pending' }).success,
    ).toBe(false);
  });

  it('accepts null statementId', () => {
    const result = transactionDoc.parse({ ...validTransaction, statementId: null });
    expect(result.statementId).toBeNull();
  });

  it('accepts zero amount', () => {
    expect(
      transactionDoc.safeParse({ ...validTransaction, amount: 0 }).success,
    ).toBe(true);
  });

  it('accepts negative amount', () => {
    expect(
      transactionDoc.safeParse({ ...validTransaction, amount: -999.99 }).success,
    ).toBe(true);
  });

  it('accepts nullable categoryId and receiptId', () => {
    const result = transactionDoc.parse({
      ...validTransaction,
      categoryId: 'cat-1',
      receiptId: 'rec-1',
    });
    expect(result.categoryId).toBe('cat-1');
    expect(result.receiptId).toBe('rec-1');
  });

  it('coerces Firestore timestamp objects', () => {
    const result = transactionDoc.parse({
      ...validTransaction,
      createdAt: { _nanoseconds: 500000, _seconds: 1704067200 },
      date: { _nanoseconds: 0, _seconds: 1704067200 },
      updatedAt: { _nanoseconds: 0, _seconds: 1704067200 },
    });
    expect(result.createdAt).toBeInstanceOf(Date);
  });
});

describe('updateTransactionRequest', () => {
  it('accepts a partial update', () => {
    expect(updateTransactionRequest.safeParse({ merchant: 'New' }).success).toBe(true);
  });

  it('accepts empty object', () => {
    expect(updateTransactionRequest.safeParse({}).success).toBe(true);
  });

  it('accepts setting categoryId to null', () => {
    const result = updateTransactionRequest.parse({ categoryId: null });
    expect(result.categoryId).toBeNull();
  });

  it('rejects invalid status in update', () => {
    expect(
      updateTransactionRequest.safeParse({ status: 'archived' }).success,
    ).toBe(false);
  });
});

describe('transactionFilters', () => {
  it('accepts empty filters', () => {
    expect(transactionFilters.safeParse({}).success).toBe(true);
  });

  it('accepts all filter combinations', () => {
    const result = transactionFilters.safeParse({
      accountId: 'acc-1',
      categoryId: 'cat-1',
      dateFrom: '2025-01-01',
      dateTo: '2025-12-31',
      hasItems: 'true',
      hasReceipt: 'false',
      search: 'coffee',
      status: 'confirmed',
      uncategorized: 'true',
    });
    expect(result.success).toBe(true);
  });

  it('coerces date strings to Date objects', () => {
    const result = transactionFilters.parse({ dateFrom: '2025-06-15' });
    expect(result.dateFrom).toBeInstanceOf(Date);
  });

  it('coerces boolean strings', () => {
    const result = transactionFilters.parse({ hasItems: 'true', uncategorized: '' });
    expect(result.hasItems).toBe(true);
    expect(result.uncategorized).toBe(false);
  });
});

describe('bulkConfirmRequest', () => {
  it('accepts an array with one or more ids', () => {
    expect(bulkConfirmRequest.safeParse({ transactionIds: ['txn-1'] }).success).toBe(true);
    expect(
      bulkConfirmRequest.safeParse({ transactionIds: ['txn-1', 'txn-2'] }).success,
    ).toBe(true);
  });

  it('rejects empty transactionIds array', () => {
    expect(bulkConfirmRequest.safeParse({ transactionIds: [] }).success).toBe(false);
  });

  it('rejects missing transactionIds', () => {
    expect(bulkConfirmRequest.safeParse({}).success).toBe(false);
  });
});

describe('bulkCategorizeRequest', () => {
  it('accepts valid input', () => {
    const result = bulkCategorizeRequest.safeParse({
      categoryId: 'cat-1',
      transactionIds: ['txn-1'],
    });
    expect(result.success).toBe(true);
  });

  it('rejects empty transactionIds array', () => {
    expect(
      bulkCategorizeRequest.safeParse({ categoryId: 'cat-1', transactionIds: [] }).success,
    ).toBe(false);
  });

  it('rejects missing categoryId', () => {
    expect(
      bulkCategorizeRequest.safeParse({ transactionIds: ['txn-1'] }).success,
    ).toBe(false);
  });
});
