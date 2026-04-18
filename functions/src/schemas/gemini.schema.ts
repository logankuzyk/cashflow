import { z } from 'zod';

export const geminiTransactionExtraction = z.object({
  amount: z.number(),
  date: z.string(),
  description: z.string(),
  merchant: z.string().default(''),
  type: z.enum(['credit', 'debit']),
});

export type GeminiTransactionExtraction = z.infer<typeof geminiTransactionExtraction>;

export const geminiStatementExtraction = z.object({
  closingBalance: z.number().nullable().default(null),
  openingBalance: z.number().nullable().default(null),
  periodEnd: z.string().nullable().default(null),
  periodStart: z.string().nullable().default(null),
  transactions: z.array(geminiTransactionExtraction),
});

export type GeminiStatementExtraction = z.infer<typeof geminiStatementExtraction>;

export const geminiInvestmentHoldingRow = z.object({
  bookCostTotal: z.number().nullable().default(null),
  currency: z.string().length(3).optional(),
  marketValue: z.number().nullable().default(null),
  quantity: z.number(),
  symbol: z.string(),
});

export const geminiInvestmentStatementExtraction = z.object({
  cashBalance: z.number().nullable().default(null),
  closingBalance: z.number().nullable().default(null),
  holdings: z.array(geminiInvestmentHoldingRow).default([]),
  openingBalance: z.number().nullable().default(null),
  periodEnd: z.string().nullable().default(null),
  periodStart: z.string().nullable().default(null),
  transactions: z.array(geminiTransactionExtraction),
});

export type GeminiInvestmentStatementExtraction = z.infer<
  typeof geminiInvestmentStatementExtraction
>;

export const geminiReceiptExtraction = z.object({
  date: z.string().nullable().default(null),
  lineItems: z.array(z.object({
    description: z.string(),
    quantity: z.number().int().positive().nullable().default(null),
    totalPrice: z.number(),
    unitPrice: z.number().nullable().default(null),
  })),
  merchant: z.string().default(''),
  total: z.number().nullable().default(null),
});

export type GeminiReceiptExtraction = z.infer<typeof geminiReceiptExtraction>;

export const geminiPayStubLine = z.object({
  amount: z.number(),
  description: z.string(),
  kind: z.enum(['deduction', 'income', 'other']),
});

export const geminiPayStubExtraction = z.object({
  employer: z.string().default(''),
  lineItems: z.array(geminiPayStubLine),
  periodEnd: z.string().nullable().default(null),
  periodStart: z.string().nullable().default(null),
});

export type GeminiPayStubExtraction = z.infer<typeof geminiPayStubExtraction>;

export const geminiCategorySuggestion = z.object({
  categoryId: z.string(),
  confidence: z.number().min(0).max(1),
  description: z.string(),
});

export type GeminiCategorySuggestion = z.infer<typeof geminiCategorySuggestion>;

export const geminiBatchCategorySuggestions = z.object({
  suggestions: z.array(z.object({
    categoryId: z.string().nullable(),
    confidence: z.number().min(0).max(1),
    itemIndex: z.number().int().nonnegative(),
  })),
});

export type GeminiBatchCategorySuggestions = z.infer<typeof geminiBatchCategorySuggestions>;
