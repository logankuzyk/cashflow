import { describe, expect, it } from 'vitest';

import { amountFromGeminiStatementLine } from '../../services/transaction.service.js';

/**
 * Statement import uses Gemini rows with a positive magnitude and debit/credit.
 * Stored amounts follow the app convention: debits negative, credits positive.
 */
describe('Amount normalization (Gemini statement lines)', () => {
  it('maps debits to negative amounts', () => {
    expect(
      amountFromGeminiStatementLine({ amount: 42.5, type: 'debit' }),
    ).toBe(-42.5);
  });

  it('maps credits to positive amounts', () => {
    expect(
      amountFromGeminiStatementLine({ amount: 3204.95, type: 'credit' }),
    ).toBe(3204.95);
  });

  it('uses absolute value if the model returns a signed amount', () => {
    expect(
      amountFromGeminiStatementLine({ amount: -50, type: 'debit' }),
    ).toBe(-50);
    expect(
      amountFromGeminiStatementLine({ amount: -50, type: 'credit' }),
    ).toBe(50);
  });

  it('handles zero credit', () => {
    expect(amountFromGeminiStatementLine({ amount: 0, type: 'credit' })).toBe(0);
  });
});
