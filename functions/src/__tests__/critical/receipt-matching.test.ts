import { describe, expect, it } from 'vitest';

/**
 * Scoring logic from receipt.service.ts computeMatchScore (private):
 *
 *   date component  (weight 0.35): linear decay over DATE_WINDOW_DAYS + 1
 *   amount component (weight 0.45): proportional closeness
 *   merchant component (weight 0.20): exact or substring match
 *
 * Matching filter from matchReceipt:
 *   - Date must be within ±3 days
 *   - Amount must be within 1% of receipt total
 *
 * Reproduced here as pure functions to test without emulators.
 */

const MS_PER_DAY = 1000 * 60 * 60 * 24;
const DATE_WINDOW_DAYS = 3;

type ReceiptLike = {
  date: Date | null;
  merchant: string;
  total: number | null;
};

type TransactionLike = {
  amount: number;
  date: Date;
  merchant: string;
};

function computeMatchScore(receipt: ReceiptLike, transaction: TransactionLike): number {
  let score = 0;

  if (receipt.date) {
    const daysDiff = Math.abs(
      (receipt.date.getTime() - transaction.date.getTime()) / MS_PER_DAY,
    );
    score += 0.35 * Math.max(0, 1 - daysDiff / (DATE_WINDOW_DAYS + 1));
  }

  if (receipt.total !== null && receipt.total !== undefined) {
    const diff = Math.abs(Math.abs(receipt.total) - Math.abs(transaction.amount));
    const base = Math.abs(receipt.total) || 1;
    score += 0.45 * Math.max(0, 1 - diff / base);
  }

  if (receipt.merchant && transaction.merchant) {
    const rm = receipt.merchant.toLowerCase();
    const tm = transaction.merchant.toLowerCase();
    if (rm === tm) {
      score += 0.2;
    } else if (rm.includes(tm) || tm.includes(rm)) {
      score += 0.15;
    }
  }

  return Math.round(score * 1000) / 1000;
}

function isWithinAmountTolerance(receiptTotal: number, transactionAmount: number): boolean {
  const tolerance = Math.abs(receiptTotal) * 0.01;
  return Math.abs(Math.abs(receiptTotal) - Math.abs(transactionAmount)) <= tolerance;
}

function isWithinDateWindow(receiptDate: Date, transactionDate: Date): boolean {
  const daysDiff = Math.abs(
    (receiptDate.getTime() - transactionDate.getTime()) / MS_PER_DAY,
  );
  return daysDiff <= DATE_WINDOW_DAYS;
}

describe('Receipt Matching', () => {
  const receiptDate = new Date('2025-03-15T12:00:00Z');

  it('matches exact amount and date with high confidence', () => {
    const receipt: ReceiptLike = { date: receiptDate, merchant: 'Costco', total: 87.42 };
    const txn: TransactionLike = { amount: -87.42, date: receiptDate, merchant: 'Costco' };

    const score = computeMatchScore(receipt, txn);
    expect(score).toBeGreaterThanOrEqual(0.95);
    expect(isWithinAmountTolerance(receipt.total!, txn.amount)).toBe(true);
    expect(isWithinDateWindow(receipt.date!, txn.date)).toBe(true);
  });

  it('matches within 1% amount tolerance', () => {
    const receipt: ReceiptLike = { date: receiptDate, merchant: '', total: 100.0 };
    const txn: TransactionLike = { amount: -100.99, date: receiptDate, merchant: '' };

    expect(computeMatchScore(receipt, txn)).toBeGreaterThan(0);
    expect(isWithinAmountTolerance(100.0, -100.99)).toBe(true);

    const txnOutside: TransactionLike = { amount: -101.01, date: receiptDate, merchant: '' };
    expect(isWithinAmountTolerance(100.0, txnOutside.amount)).toBe(false);
  });

  it('matches within +-3 day window', () => {
    const threeDaysLater = new Date(receiptDate.getTime() + 3 * MS_PER_DAY);
    expect(isWithinDateWindow(receiptDate, threeDaysLater)).toBe(true);

    const threeDaysBefore = new Date(receiptDate.getTime() - 3 * MS_PER_DAY);
    expect(isWithinDateWindow(receiptDate, threeDaysBefore)).toBe(true);

    const fourDaysLater = new Date(receiptDate.getTime() + 4 * MS_PER_DAY);
    expect(isWithinDateWindow(receiptDate, fourDaysLater)).toBe(false);
  });

  it('returns no match when amount differs by >1%', () => {
    expect(isWithinAmountTolerance(100.0, -105.0)).toBe(false);
    expect(isWithinAmountTolerance(50.0, -55.0)).toBe(false);
  });

  it('returns no match when date differs by >3 days', () => {
    const fiveDaysLater = new Date(receiptDate.getTime() + 5 * MS_PER_DAY);
    expect(isWithinDateWindow(receiptDate, fiveDaysLater)).toBe(false);

    const score = computeMatchScore(
      { date: receiptDate, merchant: 'Store', total: 50 },
      { amount: -50, date: fiveDaysLater, merchant: 'Store' },
    );
    expect(score).toBeLessThan(0.8);
  });

  it('ranks multiple candidates by confidence', () => {
    const receipt: ReceiptLike = { date: receiptDate, merchant: 'Store', total: 42.0 };

    const exactMatch: TransactionLike = { amount: -42.0, date: receiptDate, merchant: 'Store' };
    const fuzzyDate: TransactionLike = {
      amount: -42.0,
      date: new Date(receiptDate.getTime() + 2 * MS_PER_DAY),
      merchant: 'Store',
    };
    const fuzzyAmount: TransactionLike = { amount: -42.3, date: receiptDate, merchant: 'Store' };

    const scores = [
      { score: computeMatchScore(receipt, exactMatch), txn: 'exact' },
      { score: computeMatchScore(receipt, fuzzyDate), txn: 'fuzzyDate' },
      { score: computeMatchScore(receipt, fuzzyAmount), txn: 'fuzzyAmount' },
    ].sort((a, b) => b.score - a.score);

    expect(scores[0].txn).toBe('exact');
    expect(scores[0].score).toBeGreaterThan(scores[1].score);
  });

  it('prefers exact amount over fuzzy date match', () => {
    const receipt: ReceiptLike = { date: receiptDate, merchant: '', total: 50 };

    const exactAmountFuzzyDate: TransactionLike = {
      amount: -50,
      date: new Date(receiptDate.getTime() + 1 * MS_PER_DAY),
      merchant: '',
    };

    const farAmountExactDate: TransactionLike = {
      amount: -35,
      date: receiptDate,
      merchant: '',
    };

    const scoreExactAmount = computeMatchScore(receipt, exactAmountFuzzyDate);
    const scoreFarAmount = computeMatchScore(receipt, farAmountExactDate);

    expect(scoreExactAmount).toBeGreaterThan(scoreFarAmount);
  });
});
