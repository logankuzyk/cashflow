import { describe, expect, it } from 'vitest';

/**
 * Amount normalization logic from statement.service.ts processStatement:
 *
 *   const rawAmount = raw.amount;
 *   const amount = account.expenseSign === 'positive' ? -rawAmount : rawAmount;
 *
 * Extracted here as a pure function so we can verify the math without emulators.
 */
function normalizeAmount(rawAmount: number, expenseSign: 'negative' | 'positive'): number {
  return expenseSign === 'positive' ? -rawAmount : rawAmount;
}

describe('Amount Normalization', () => {
  it('negates positive amounts when expenseSign is positive (expenses show as positive in statement)', () => {
    const result = normalizeAmount(42.5, 'positive');
    expect(result).toBe(-42.5);
  });

  it('keeps negative amounts as-is when expenseSign is negative', () => {
    const result = normalizeAmount(-42.5, 'negative');
    expect(result).toBe(-42.5);
  });

  it('handles credits (positive in both modes)', () => {
    const creditPositiveSign = normalizeAmount(-100, 'positive');
    expect(creditPositiveSign).toBe(100);

    const creditNegativeSign = normalizeAmount(100, 'negative');
    expect(creditNegativeSign).toBe(100);
  });

  it('handles zero amounts', () => {
    expect(normalizeAmount(0, 'positive')).toBe(-0);
    expect(normalizeAmount(0, 'negative')).toBe(0);

    expect(Object.is(normalizeAmount(0, 'positive'), 0)
      || normalizeAmount(0, 'positive') === 0).toBe(true);
  });

  it('preserves rawAmount regardless of normalization', () => {
    const rawAmount = 55.99;

    const normalizedPositive = normalizeAmount(rawAmount, 'positive');
    const normalizedNegative = normalizeAmount(rawAmount, 'negative');

    expect(normalizedPositive).toBe(-55.99);
    expect(normalizedNegative).toBe(55.99);
    expect(rawAmount).toBe(55.99);
  });

  it('handles amounts with many decimal places', () => {
    const rawAmount = 123.456789;

    const normalized = normalizeAmount(rawAmount, 'positive');
    expect(normalized).toBe(-123.456789);

    const kept = normalizeAmount(rawAmount, 'negative');
    expect(kept).toBe(123.456789);
  });
});
