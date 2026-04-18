import { describe, expect, it } from 'vitest';

import { statementDoc, statementHoldingRow } from '../../../schemas/index.js';

const ts = new Date('2025-01-01T00:00:00Z');

describe('statementHoldingRow', () => {
  it('accepts a valid holding', () => {
    const result = statementHoldingRow.safeParse({
      marketValue: 1500,
      quantity: 5,
      symbol: 'XIC',
    });
    expect(result.success).toBe(true);
  });
});

describe('statementDoc', () => {
  it('defaults holdings to empty when omitted', () => {
    const result = statementDoc.safeParse({
      accountId: 'a1',
      balanceCheck: 'unknown',
      createdAt: ts,
      driveFileId: 'd1',
      fileName: 'stmt.pdf',
      id: 's1',
      status: 'processed',
      transactionCount: 0,
      updatedAt: ts,
      userId: 'u1',
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.holdings).toEqual([]);
    }
  });

  it('accepts holdings and cashBalance', () => {
    const result = statementDoc.safeParse({
      accountId: 'a1',
      balanceCheck: 'ok',
      cashBalance: 100,
      closingBalance: 10000,
      createdAt: ts,
      driveFileId: 'd1',
      fileName: 'stmt.pdf',
      holdings: [
        {
          bookCostTotal: 4000,
          marketValue: 4500,
          quantity: 10,
          symbol: 'VTI',
        },
      ],
      id: 's1',
      status: 'processed',
      transactionCount: 1,
      updatedAt: ts,
      userId: 'u1',
    });
    expect(result.success).toBe(true);
  });
});
