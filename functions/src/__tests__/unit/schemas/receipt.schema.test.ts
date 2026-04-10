import { describe, expect, it } from 'vitest';

import {
  acceptMatchRequest,
  rawLineItem,
  receiptDoc,
  updateReceiptRequest,
} from '../../../schemas/index.js';

const ts = new Date('2025-05-01T00:00:00Z');

describe('rawLineItem', () => {
  it('accepts a line item with amount and description', () => {
    const result = rawLineItem.safeParse({ amount: 3.99, description: 'Bananas' });
    expect(result.success).toBe(true);
  });

  it('defaults quantity and unitPrice to null', () => {
    const result = rawLineItem.parse({ amount: 3.99, description: 'Bananas' });
    expect(result.quantity).toBeNull();
    expect(result.unitPrice).toBeNull();
  });

  it('accepts line item with quantity and unitPrice', () => {
    const result = rawLineItem.safeParse({
      amount: 7.98,
      description: 'Apples',
      quantity: 6,
      unitPrice: 1.33,
    });
    expect(result.success).toBe(true);
  });

  it('rejects missing description', () => {
    expect(rawLineItem.safeParse({ amount: 1 }).success).toBe(false);
  });

  it('rejects missing amount', () => {
    expect(rawLineItem.safeParse({ description: 'Item' }).success).toBe(false);
  });

  it('rejects non-positive quantity', () => {
    expect(
      rawLineItem.safeParse({ amount: 1, description: 'X', quantity: 0 }).success,
    ).toBe(false);
    expect(
      rawLineItem.safeParse({ amount: 1, description: 'X', quantity: -1 }).success,
    ).toBe(false);
  });
});

describe('receiptDoc', () => {
  const validReceipt = {
    id: 'rec-1',
    matchedTransactionId: null,
    userId: 'user-1',
    createdAt: ts,
    date: null,
    fileName: 'receipt.jpg',
    itemsPromoted: false,
    matchConfidence: 0,
    merchant: '',
    rawLineItems: [],
    status: 'draft' as const,
    storageUrl: 'gs://bucket/receipt.jpg',
    suggestedTransactionIds: [],
    total: null,
    updatedAt: ts,
  };

  it('accepts a complete receipt document', () => {
    expect(receiptDoc.safeParse(validReceipt).success).toBe(true);
  });

  it('applies defaults for optional fields', () => {
    const minimal = {
      id: 'rec-1',
      userId: 'user-1',
      createdAt: ts,
      fileName: 'receipt.jpg',
      storageUrl: 'gs://bucket/receipt.jpg',
      updatedAt: ts,
    };
    const result = receiptDoc.parse(minimal);
    expect(result.matchedTransactionId).toBeNull();
    expect(result.date).toBeNull();
    expect(result.itemsPromoted).toBe(false);
    expect(result.matchConfidence).toBe(0);
    expect(result.merchant).toBe('');
    expect(result.rawLineItems).toEqual([]);
    expect(result.status).toBe('draft');
    expect(result.suggestedTransactionIds).toEqual([]);
    expect(result.total).toBeNull();
  });

  it('rejects missing storageUrl', () => {
    const { storageUrl: _, ...input } = validReceipt;
    expect(receiptDoc.safeParse(input).success).toBe(false);
  });

  it('rejects invalid status', () => {
    expect(
      receiptDoc.safeParse({ ...validReceipt, status: 'processing' }).success,
    ).toBe(false);
  });

  it('accepts all valid status values', () => {
    for (const status of ['draft', 'matched', 'unmatched'] as const) {
      expect(receiptDoc.safeParse({ ...validReceipt, status }).success).toBe(true);
    }
  });

  it('rejects matchConfidence > 1', () => {
    expect(
      receiptDoc.safeParse({ ...validReceipt, matchConfidence: 1.1 }).success,
    ).toBe(false);
  });

  it('rejects matchConfidence < 0', () => {
    expect(
      receiptDoc.safeParse({ ...validReceipt, matchConfidence: -0.1 }).success,
    ).toBe(false);
  });

  it('accepts matchConfidence at boundaries', () => {
    expect(receiptDoc.safeParse({ ...validReceipt, matchConfidence: 0 }).success).toBe(true);
    expect(receiptDoc.safeParse({ ...validReceipt, matchConfidence: 1 }).success).toBe(true);
    expect(receiptDoc.safeParse({ ...validReceipt, matchConfidence: 0.5 }).success).toBe(true);
  });

  it('accepts null date and null total', () => {
    const result = receiptDoc.parse(validReceipt);
    expect(result.date).toBeNull();
    expect(result.total).toBeNull();
  });

  it('accepts receipt with rawLineItems', () => {
    const withItems = {
      ...validReceipt,
      rawLineItems: [
        { amount: 3.99, description: 'Milk' },
        { amount: 2.49, description: 'Bread', quantity: 1, unitPrice: 2.49 },
      ],
    };
    const result = receiptDoc.parse(withItems);
    expect(result.rawLineItems).toHaveLength(2);
  });

  it('accepts empty rawLineItems array', () => {
    const result = receiptDoc.parse(validReceipt);
    expect(result.rawLineItems).toEqual([]);
  });
});

describe('updateReceiptRequest', () => {
  it('accepts partial update with merchant only', () => {
    expect(updateReceiptRequest.safeParse({ merchant: 'Costco' }).success).toBe(true);
  });

  it('accepts empty object', () => {
    expect(updateReceiptRequest.safeParse({}).success).toBe(true);
  });

  it('accepts setting matchedTransactionId to null', () => {
    const result = updateReceiptRequest.parse({ matchedTransactionId: null });
    expect(result.matchedTransactionId).toBeNull();
  });

  it('coerces date from string', () => {
    const result = updateReceiptRequest.parse({ date: '2025-06-15' });
    expect(result.date).toBeInstanceOf(Date);
  });
});

describe('acceptMatchRequest', () => {
  it('accepts valid transactionId', () => {
    expect(acceptMatchRequest.safeParse({ transactionId: 'txn-1' }).success).toBe(true);
  });

  it('rejects missing transactionId', () => {
    expect(acceptMatchRequest.safeParse({}).success).toBe(false);
  });
});
