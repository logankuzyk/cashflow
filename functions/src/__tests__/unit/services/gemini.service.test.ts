import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockGenerateContent = vi.fn();

vi.mock('@google/genai', () => ({
  GoogleGenAI: vi.fn().mockImplementation(() => ({
    models: {
      generateContent: mockGenerateContent,
    },
  })),
}));

vi.mock('firebase-functions/logger', () => ({
  error: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
}));

import { AppError } from '../../../api/errors.js';
import {
  parseInvestmentStatement,
  parseReceipt,
  parseStatement,
  suggestCategories,
} from '../../../services/gemini.service.js';

function geminiResponse(json: unknown): { text: string } {
  return { text: JSON.stringify(json) };
}

describe('gemini.service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.GEMINI_API_KEY = 'test-key';
  });

  describe('parseStatement', () => {
    const params = { fileContent: 'base64data', mimeType: 'application/pdf' };

    it('returns parsed extraction on valid Gemini response', async () => {
      const payload = {
        periodEnd: '2025-01-31',
        periodStart: '2025-01-01',
        transactions: [
          { amount: 42.5, date: '2025-01-15', description: 'Coffee', merchant: 'Starbucks', type: 'debit' as const },
        ],
      };
      mockGenerateContent.mockResolvedValueOnce(geminiResponse(payload));

      const result = await parseStatement(params);

      expect(result).toEqual({
        closingBalance: null,
        openingBalance: null,
        ...payload,
      });
      expect(mockGenerateContent).toHaveBeenCalledTimes(1);
    });

    it('retries up to 3 times on malformed JSON then throws', async () => {
      mockGenerateContent.mockResolvedValue({ text: '<<<not json>>>' });

      await expect(parseStatement(params)).rejects.toThrow(AppError);
      expect(mockGenerateContent).toHaveBeenCalledTimes(4);
    });

    it('retries on invalid schema match then throws AppError after max retries', async () => {
      const badPayload = { periodStart: 123, transactions: 'not-an-array' };
      mockGenerateContent.mockResolvedValue(geminiResponse(badPayload));

      await expect(parseStatement(params)).rejects.toThrow(AppError);
      expect(mockGenerateContent).toHaveBeenCalledTimes(4);
    });

    it('accepts empty transactions array', async () => {
      const payload = { periodEnd: null, periodStart: null, transactions: [] };
      mockGenerateContent.mockResolvedValueOnce(geminiResponse(payload));

      const result = await parseStatement(params);

      expect(result.transactions).toEqual([]);
    });
  });

  describe('parseInvestmentStatement', () => {
    const params = { fileContent: 'base64pdf', mimeType: 'application/pdf' };

    it('returns parsed extraction on valid Gemini response', async () => {
      const payload = {
        cashBalance: 100,
        closingBalance: 5000,
        holdings: [
          {
            bookCostTotal: 2000,
            marketValue: null,
            quantity: 10,
            symbol: 'AAPL',
          },
        ],
        openingBalance: 4800,
        periodEnd: '2025-01-31',
        periodStart: '2025-01-01',
        transactions: [
          {
            amount: 50,
            date: '2025-01-10',
            description: 'Dividend',
            merchant: '',
            type: 'credit' as const,
          },
        ],
      };
      mockGenerateContent.mockResolvedValueOnce(geminiResponse(payload));

      const result = await parseInvestmentStatement(params);

      expect(result.holdings[0]?.marketValue).toBeNull();
      expect(result.holdings[0]?.bookCostTotal).toBe(2000);
      expect(mockGenerateContent).toHaveBeenCalledTimes(1);
    });
  });

  describe('parseReceipt', () => {
    const params = { fileContent: 'base64receipt', mimeType: 'image/png' };

    it('returns parsed receipt extraction on valid response', async () => {
      const payload = {
        date: '2025-03-10',
        lineItems: [{ description: 'Milk', quantity: 1, totalPrice: 3.99, unitPrice: 3.99 }],
        merchant: 'Grocery Store',
        total: 3.99,
      };
      mockGenerateContent.mockResolvedValueOnce(geminiResponse(payload));

      const result = await parseReceipt(params);

      expect(result).toEqual(payload);
    });

    it('allows null total when schema permits', async () => {
      const payload = {
        date: '2025-03-10',
        lineItems: [],
        merchant: 'Unknown',
        total: null,
      };
      mockGenerateContent.mockResolvedValueOnce(geminiResponse(payload));

      const result = await parseReceipt(params);

      expect(result.total).toBeNull();
    });

    it('retries on parse failure and eventually throws', async () => {
      mockGenerateContent.mockResolvedValue(geminiResponse({ bad: 'data' }));

      await expect(parseReceipt(params)).rejects.toThrow(AppError);
      expect(mockGenerateContent).toHaveBeenCalledTimes(4);
    });
  });

  describe('suggestCategories', () => {
    const params = {
      categories: [
        {
          id: 'cat-1',
          name: 'Food',
          path: 'Food',
          pathIds: ['cat-1'],
          pathNames: ['Food'],
        },
        {
          id: 'cat-2',
          name: 'Transport',
          path: 'Transport',
          pathIds: ['cat-2'],
          pathNames: ['Transport'],
        },
      ],
      items: [
        { amount: 12.5, description: 'Lunch burrito' },
      ],
    };

    it('returns matched suggestions on valid response', async () => {
      const payload = {
        suggestions: [{ categoryId: 'cat-1', confidence: 0.9, itemIndex: 0 }],
      };
      mockGenerateContent.mockResolvedValueOnce(geminiResponse(payload));

      const result = await suggestCategories(params);

      expect(result.suggestions).toHaveLength(1);
      expect(result.suggestions[0].categoryId).toBe('cat-1');
      /* eslint-disable @typescript-eslint/no-unsafe-assignment -- nested asymmetric matchers */
      expect(mockGenerateContent).toHaveBeenCalledWith(
        expect.objectContaining({
          config: expect.objectContaining({
            responseJsonSchema: expect.objectContaining({
              properties: expect.objectContaining({
                suggestions: expect.any(Object),
              }),
            }),
            responseMimeType: 'application/json',
          }),
        }),
      );
      /* eslint-enable @typescript-eslint/no-unsafe-assignment */
    });

    it('handles empty categories list gracefully', async () => {
      const payload = { suggestions: [] };
      mockGenerateContent.mockResolvedValueOnce(geminiResponse(payload));

      const result = await suggestCategories({ categories: [], items: [] });

      expect(result.suggestions).toEqual([]);
      const call = mockGenerateContent.mock.calls[0]?.[0] as {
        config?: { responseJsonSchema?: Record<string, unknown> };
      };
      expect(call?.config?.responseJsonSchema).toBeDefined();
    });
  });
});
