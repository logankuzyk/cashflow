import { describe, expect, it } from 'vitest';

import {
  createItemsRequest,
  itemBase,
  itemDoc,
  updateItemRequest,
} from '../../../schemas/index.js';

const ts = new Date('2025-03-01T00:00:00Z');

const validItem = {
  categoryId: null,
  amount: 5.99,
  description: 'Milk 2L',
  quantity: null,
  unitPrice: null,
};

describe('itemBase', () => {
  it('accepts a minimal valid item', () => {
    const result = itemBase.safeParse({ amount: 5.99, description: 'Milk' });
    expect(result.success).toBe(true);
  });

  it('applies defaults for nullable fields', () => {
    const result = itemBase.parse({ amount: 5.99, description: 'Milk' });
    expect(result.categoryId).toBeNull();
    expect(result.quantity).toBeNull();
    expect(result.unitPrice).toBeNull();
  });

  it('accepts item with all optional fields provided', () => {
    const result = itemBase.safeParse({
      categoryId: 'cat-1',
      amount: 11.98,
      description: 'Eggs',
      quantity: 2,
      unitPrice: 5.99,
    });
    expect(result.success).toBe(true);
  });

  it('rejects empty description', () => {
    expect(itemBase.safeParse({ ...validItem, description: '' }).success).toBe(false);
  });

  it('rejects missing amount', () => {
    expect(itemBase.safeParse({ description: 'Milk' }).success).toBe(false);
  });

  it('accepts zero amount', () => {
    expect(itemBase.safeParse({ ...validItem, amount: 0 }).success).toBe(true);
  });

  it('accepts negative amount', () => {
    expect(itemBase.safeParse({ ...validItem, amount: -1.5 }).success).toBe(true);
  });

  it('rejects non-positive integer for quantity', () => {
    expect(itemBase.safeParse({ ...validItem, quantity: 0 }).success).toBe(false);
    expect(itemBase.safeParse({ ...validItem, quantity: -1 }).success).toBe(false);
  });

  it('accepts null categoryId', () => {
    const result = itemBase.parse({ ...validItem, categoryId: null });
    expect(result.categoryId).toBeNull();
  });

  it('accepts string categoryId', () => {
    const result = itemBase.parse({ ...validItem, categoryId: 'cat-1' });
    expect(result.categoryId).toBe('cat-1');
  });
});

describe('createItemsRequest', () => {
  it('accepts a batch of one item', () => {
    const result = createItemsRequest.safeParse({ items: [validItem] });
    expect(result.success).toBe(true);
  });

  it('accepts a batch of multiple items', () => {
    const result = createItemsRequest.safeParse({
      items: [validItem, { ...validItem, description: 'Bread' }],
    });
    expect(result.success).toBe(true);
  });

  it('rejects empty items array', () => {
    expect(createItemsRequest.safeParse({ items: [] }).success).toBe(false);
  });

  it('rejects missing items field', () => {
    expect(createItemsRequest.safeParse({}).success).toBe(false);
  });

  it('validates each item in the array', () => {
    const result = createItemsRequest.safeParse({
      items: [validItem, { amount: 1, description: '' }],
    });
    expect(result.success).toBe(false);
  });
});

describe('updateItemRequest', () => {
  it('accepts partial update with only description', () => {
    expect(updateItemRequest.safeParse({ description: 'Updated' }).success).toBe(true);
  });

  it('accepts empty object', () => {
    expect(updateItemRequest.safeParse({}).success).toBe(true);
  });

  it('still validates description min length', () => {
    expect(updateItemRequest.safeParse({ description: '' }).success).toBe(false);
  });
});

describe('itemDoc', () => {
  const validDoc = {
    ...validItem,
    id: 'item-1',
    accountId: 'acc-1',
    receiptId: null,
    transactionId: 'txn-1',
    userId: 'user-1',
    categoryPath: [],
    createdAt: ts,
    date: ts,
    updatedAt: ts,
  };

  it('accepts a complete document', () => {
    expect(itemDoc.safeParse(validDoc).success).toBe(true);
  });

  it('rejects missing transactionId', () => {
    const { transactionId: _, ...input } = validDoc;
    expect(itemDoc.safeParse(input).success).toBe(false);
  });

  it('defaults receiptId to null', () => {
    const { receiptId: _, ...input } = validDoc;
    const result = itemDoc.parse(input);
    expect(result.receiptId).toBeNull();
  });

  it('accepts Firestore-style timestamp objects', () => {
    const doc = {
      ...validDoc,
      createdAt: { _nanoseconds: 0, _seconds: 1704067200 },
      date: { _nanoseconds: 0, _seconds: 1704067200 },
      updatedAt: { _nanoseconds: 0, _seconds: 1704067200 },
    };
    const result = itemDoc.parse(doc);
    expect(result.createdAt).toBeInstanceOf(Date);
  });
});
