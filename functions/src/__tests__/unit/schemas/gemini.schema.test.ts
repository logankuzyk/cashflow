import { describe, expect, it } from 'vitest';

import { buildCategorySuggestionsResponseJsonSchema } from '../../../schemas/gemini-category-response-json.schema.js';
import {
  geminiBatchCategorySuggestions,
  geminiInvestmentStatementExtraction,
  geminiReceiptExtraction,
  geminiStatementExtraction,
} from '../../../schemas/index.js';

describe('geminiInvestmentStatementExtraction', () => {
  it('accepts holdings and cash transactions', () => {
    const result = geminiInvestmentStatementExtraction.safeParse({
      cashBalance: 250.5,
      closingBalance: 10000,
      holdings: [
        {
          bookCostTotal: 5000,
          marketValue: 6000,
          quantity: 20,
          symbol: 'VTI',
        },
      ],
      openingBalance: 9000,
      periodEnd: '2025-01-31',
      periodStart: '2025-01-01',
      transactions: [
        {
          amount: 100,
          date: '2025-01-15',
          description: 'Dividend',
          merchant: '',
          type: 'credit',
        },
      ],
    });
    expect(result.success).toBe(true);
  });

  it('defaults holdings to empty array', () => {
    const result = geminiInvestmentStatementExtraction.parse({
      transactions: [],
    });
    expect(result.holdings).toEqual([]);
  });

  it('allows null marketValue on holdings (book-only rows)', () => {
    const result = geminiInvestmentStatementExtraction.safeParse({
      holdings: [
        {
          bookCostTotal: 1756.41,
          marketValue: null,
          quantity: 37.2198,
          symbol: 'VIU',
        },
      ],
      transactions: [],
    });
    expect(result.success).toBe(true);
  });
});

describe('geminiStatementExtraction', () => {
  it('accepts a complete extraction', () => {
    const result = geminiStatementExtraction.safeParse({
      periodEnd: '2025-01-31',
      periodStart: '2025-01-01',
      transactions: [
        { amount: 42.5, date: '2025-01-15', description: 'Coffee', type: 'debit' },
      ],
    });
    expect(result.success).toBe(true);
  });

  it('defaults periodStart and periodEnd to null', () => {
    const result = geminiStatementExtraction.parse({
      transactions: [
        { amount: 10, date: '2025-01-01', description: 'Test', type: 'credit' },
      ],
    });
    expect(result.periodStart).toBeNull();
    expect(result.periodEnd).toBeNull();
  });

  it('accepts null periodStart and periodEnd', () => {
    const result = geminiStatementExtraction.safeParse({
      periodEnd: null,
      periodStart: null,
      transactions: [],
    });
    expect(result.success).toBe(true);
  });

  it('accepts empty transactions array', () => {
    const result = geminiStatementExtraction.safeParse({
      transactions: [],
    });
    expect(result.success).toBe(true);
  });

  it('rejects missing transactions array', () => {
    expect(geminiStatementExtraction.safeParse({}).success).toBe(false);
  });

  it('rejects invalid transaction type', () => {
    const result = geminiStatementExtraction.safeParse({
      transactions: [
        { amount: 10, date: '2025-01-01', description: 'Test', type: 'refund' },
      ],
    });
    expect(result.success).toBe(false);
  });

  it('accepts both credit and debit types', () => {
    const result = geminiStatementExtraction.safeParse({
      transactions: [
        { amount: 10, date: '2025-01-01', description: 'Payment', type: 'credit' },
        { amount: 5, date: '2025-01-02', description: 'Purchase', type: 'debit' },
      ],
    });
    expect(result.success).toBe(true);
  });

  it('defaults merchant to empty string', () => {
    const result = geminiStatementExtraction.parse({
      transactions: [
        { amount: 10, date: '2025-01-01', description: 'Test', type: 'debit' },
      ],
    });
    expect(result.transactions[0].merchant).toBe('');
  });

  it('rejects transaction missing required fields', () => {
    expect(
      geminiStatementExtraction.safeParse({
        transactions: [{ amount: 10, type: 'debit' }],
      }).success,
    ).toBe(false);
  });
});

describe('geminiReceiptExtraction', () => {
  it('accepts a complete receipt extraction', () => {
    const result = geminiReceiptExtraction.safeParse({
      date: '2025-03-15',
      lineItems: [
        { description: 'Item A', quantity: 2, totalPrice: 9.98, unitPrice: 4.99 },
      ],
      merchant: 'Walmart',
      total: 9.98,
    });
    expect(result.success).toBe(true);
  });

  it('defaults optional fields', () => {
    const result = geminiReceiptExtraction.parse({
      lineItems: [{ description: 'Item', totalPrice: 5 }],
    });
    expect(result.date).toBeNull();
    expect(result.merchant).toBe('');
    expect(result.total).toBeNull();
    expect(result.lineItems[0].quantity).toBeNull();
    expect(result.lineItems[0].unitPrice).toBeNull();
  });

  it('accepts null date', () => {
    const result = geminiReceiptExtraction.parse({
      date: null,
      lineItems: [],
    });
    expect(result.date).toBeNull();
  });

  it('accepts empty lineItems', () => {
    const result = geminiReceiptExtraction.safeParse({ lineItems: [] });
    expect(result.success).toBe(true);
  });

  it('rejects missing lineItems', () => {
    expect(geminiReceiptExtraction.safeParse({}).success).toBe(false);
  });

  it('rejects line item missing totalPrice', () => {
    expect(
      geminiReceiptExtraction.safeParse({
        lineItems: [{ description: 'X' }],
      }).success,
    ).toBe(false);
  });
});

describe('geminiBatchCategorySuggestions', () => {
  it('accepts valid batch suggestions', () => {
    const result = geminiBatchCategorySuggestions.safeParse({
      suggestions: [
        { categoryId: 'cat-1', confidence: 0.95, itemIndex: 0 },
        { categoryId: null, confidence: 0.3, itemIndex: 1 },
      ],
    });
    expect(result.success).toBe(true);
  });

  it('accepts empty suggestions array', () => {
    expect(
      geminiBatchCategorySuggestions.safeParse({ suggestions: [] }).success,
    ).toBe(true);
  });

  it('rejects missing suggestions', () => {
    expect(geminiBatchCategorySuggestions.safeParse({}).success).toBe(false);
  });

  it('rejects confidence > 1', () => {
    expect(
      geminiBatchCategorySuggestions.safeParse({
        suggestions: [{ categoryId: 'cat-1', confidence: 1.5, itemIndex: 0 }],
      }).success,
    ).toBe(false);
  });

  it('rejects confidence < 0', () => {
    expect(
      geminiBatchCategorySuggestions.safeParse({
        suggestions: [{ categoryId: 'cat-1', confidence: -0.1, itemIndex: 0 }],
      }).success,
    ).toBe(false);
  });

  it('accepts confidence at boundaries (0 and 1)', () => {
    const result = geminiBatchCategorySuggestions.safeParse({
      suggestions: [
        { categoryId: 'cat-1', confidence: 0, itemIndex: 0 },
        { categoryId: 'cat-2', confidence: 1, itemIndex: 1 },
      ],
    });
    expect(result.success).toBe(true);
  });

  it('accepts nullable categoryId', () => {
    const result = geminiBatchCategorySuggestions.parse({
      suggestions: [{ categoryId: null, confidence: 0.5, itemIndex: 0 }],
    });
    expect(result.suggestions[0].categoryId).toBeNull();
  });

  it('rejects negative itemIndex', () => {
    expect(
      geminiBatchCategorySuggestions.safeParse({
        suggestions: [{ categoryId: 'cat-1', confidence: 0.5, itemIndex: -1 }],
      }).success,
    ).toBe(false);
  });
});

describe('buildCategorySuggestionsResponseJsonSchema', () => {
  it('restricts categoryId to null or an allowed id', () => {
    const schema = buildCategorySuggestionsResponseJsonSchema(['a', 'b']);
    const properties = schema.properties as Record<string, unknown>;
    const suggestionList = properties.suggestions as Record<string, unknown>;
    const items = suggestionList.items as Record<string, unknown>;
    const itemProperties = items.properties as Record<string, unknown>;
    expect(itemProperties.categoryId).toEqual({
      oneOf: [{ type: 'null' }, { enum: ['a', 'b'], type: 'string' }],
    });
  });

  it('uses only null when no categories exist', () => {
    const schema = buildCategorySuggestionsResponseJsonSchema([]);
    const properties = schema.properties as Record<string, unknown>;
    const suggestionList = properties.suggestions as Record<string, unknown>;
    const items = suggestionList.items as Record<string, unknown>;
    const itemProperties = items.properties as Record<string, unknown>;
    expect(itemProperties.categoryId).toEqual({ type: 'null' });
  });

  it('deduplicates allowed ids for the enum', () => {
    const schema = buildCategorySuggestionsResponseJsonSchema(['x', 'x']);
    const properties = schema.properties as Record<string, unknown>;
    const suggestionList = properties.suggestions as Record<string, unknown>;
    const items = suggestionList.items as Record<string, unknown>;
    const itemProperties = items.properties as Record<string, unknown>;
    const categoryId = itemProperties.categoryId as {
      oneOf: [{ type: 'null' }, { type: 'string'; enum: string[] }];
    };
    expect(categoryId.oneOf[1].enum).toEqual(['x']);
  });
});
