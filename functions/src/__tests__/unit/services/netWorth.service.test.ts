import { beforeEach, describe, expect, it, vi } from 'vitest';

const accountGet = vi.fn();
const statementGet = vi.fn();

vi.mock('@src/config/firebase.js', () => ({
  db: {
    collection: vi.fn((path: string) => ({
      withConverter: vi.fn(() => ({
        get: path.includes('/accounts') ? accountGet : statementGet,
      })),
    })),
  },
}));

import { getNetWorthSnapshot } from '../../../services/netWorth.service.js';

describe('netWorth.service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    accountGet.mockReset();
    statementGet.mockReset();
  });

  it('aggregates bank balances, subtracts credit cards, and sums investment cash and positions', async () => {
    accountGet.mockResolvedValue({
      docs: [
        {
          data: () => ({
            createdAt: new Date(),
            currency: 'CAD',
            driveFolderId: 'd1',
            expenseSign: 'negative',
            id: 'acc-check',
            institution: 'Bank',
            isDeleted: false,
            name: 'Checking',
            type: 'checking',
            updatedAt: new Date(),
            userId: 'u1',
          }),
        },
        {
          data: () => ({
            createdAt: new Date(),
            currency: 'CAD',
            driveFolderId: 'd2',
            expenseSign: 'negative',
            id: 'acc-card',
            institution: 'Bank',
            isDeleted: false,
            name: 'Visa',
            type: 'credit_card',
            updatedAt: new Date(),
            userId: 'u1',
          }),
        },
        {
          data: () => ({
            createdAt: new Date(),
            currency: 'CAD',
            driveFolderId: 'd3',
            expenseSign: 'negative',
            id: 'acc-inv',
            institution: 'Broker',
            isDeleted: false,
            name: 'RRSP',
            type: 'investment',
            updatedAt: new Date(),
            userId: 'u1',
          }),
        },
      ],
    });

    const periodEnd = new Date(2025, 0, 31, 12, 0, 0);
    statementGet.mockResolvedValue({
      docs: [
        {
          data: () => ({
            accountId: 'acc-check',
            balanceCheck: 'unknown',
            cashBalance: null,
            closingBalance: 2000,
            createdAt: new Date(),
            driveFileId: 'f1',
            fileName: 'a.pdf',
            holdings: [],
            id: 's1',
            openingBalance: null,
            periodEnd,
            periodStart: null,
            status: 'processed',
            transactionCount: 0,
            updatedAt: new Date(),
            userId: 'u1',
          }),
        },
        {
          data: () => ({
            accountId: 'acc-card',
            balanceCheck: 'unknown',
            cashBalance: null,
            closingBalance: 500,
            createdAt: new Date(),
            driveFileId: 'f2',
            fileName: 'c.pdf',
            holdings: [],
            id: 's2',
            openingBalance: null,
            periodEnd,
            periodStart: null,
            status: 'processed',
            transactionCount: 0,
            updatedAt: new Date(),
            userId: 'u1',
          }),
        },
        {
          data: () => ({
            accountId: 'acc-inv',
            balanceCheck: 'ok',
            cashBalance: 100,
            closingBalance: 5100,
            createdAt: new Date(),
            driveFileId: 'f3',
            fileName: 'i.pdf',
            holdings: [
              {
                bookCostTotal: 3500,
                marketValue: 4000,
                quantity: 10,
                symbol: 'AAPL',
              },
            ],
            id: 's3',
            openingBalance: null,
            periodEnd,
            periodStart: null,
            status: 'processed',
            transactionCount: 1,
            updatedAt: new Date(),
            userId: 'u1',
          }),
        },
      ],
    });

    const snap = await getNetWorthSnapshot({
      asOfDate: new Date(2025, 0, 31),
      userId: 'u1',
    });

    expect(snap.bankAndSavingsTotal).toBe(2000);
    expect(snap.creditCardDebt).toBe(500);
    expect(snap.investmentsCashTotal).toBe(100);
    expect(snap.investmentsPositionsTotal).toBe(4000);
    expect(snap.investmentsTotal).toBe(4100);
    expect(snap.total).toBe(5600);
    expect(snap.isPartial).toBe(false);
    expect(snap.holdings).toEqual([
      {
        avgBookCost: 350,
        marketValue: 4000,
        quantity: 10,
        symbol: 'AAPL',
      },
    ]);
  });

  it('uses closing balance for investment when no holdings detail exists', async () => {
    accountGet.mockResolvedValue({
      docs: [
        {
          data: () => ({
            createdAt: new Date(),
            currency: 'CAD',
            driveFolderId: 'd3',
            expenseSign: 'negative',
            id: 'acc-inv',
            institution: 'Broker',
            isDeleted: false,
            name: 'RRSP',
            type: 'investment',
            updatedAt: new Date(),
            userId: 'u1',
          }),
        },
      ],
    });

    const periodEnd = new Date(2025, 1, 28, 12, 0, 0);
    statementGet.mockResolvedValue({
      docs: [
        {
          data: () => ({
            accountId: 'acc-inv',
            balanceCheck: 'unknown',
            cashBalance: null,
            closingBalance: 7777,
            createdAt: new Date(),
            driveFileId: 'f3',
            fileName: 'i.pdf',
            holdings: [],
            id: 's3',
            openingBalance: null,
            periodEnd,
            periodStart: null,
            status: 'processed',
            transactionCount: 0,
            updatedAt: new Date(),
            userId: 'u1',
          }),
        },
      ],
    });

    const snap = await getNetWorthSnapshot({
      asOfDate: new Date(2025, 1, 28),
      userId: 'u1',
    });

    expect(snap.investmentsPositionsTotal).toBe(7777);
    expect(snap.investmentsCashTotal).toBe(0);
    expect(snap.investmentsTotal).toBe(7777);
    expect(snap.holdings).toEqual([]);
  });
});
