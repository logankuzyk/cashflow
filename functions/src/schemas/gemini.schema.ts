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
  periodEnd: z.string().nullable().default(null),
  periodStart: z.string().nullable().default(null),
  transactions: z.array(geminiTransactionExtraction),
});

export type GeminiStatementExtraction = z.infer<typeof geminiStatementExtraction>;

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
