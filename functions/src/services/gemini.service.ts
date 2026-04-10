import { GoogleGenAI } from '@google/genai';
import * as logger from 'firebase-functions/logger';
import type { z } from 'zod';

import { AppError } from '@src/api/errors.js';
import {
  geminiBatchCategorySuggestions,
  geminiReceiptExtraction,
  geminiStatementExtraction,
} from '@src/schemas/index.js';

const GEMINI_MODEL = 'gemini-2.0-flash';
/** One initial Gemini call plus up to this many backoff retries after JSON/Zod parse failure. */
const MAX_PARSE_RETRIES = 3;
const MAX_PARSE_ATTEMPTS = 1 + MAX_PARSE_RETRIES;

let googleGenAiClient: GoogleGenAI | undefined;

export type CategorySuggestionInput = {
  id: string;
  name: string;
  path: string;
};

export type CategorySuggestionItemInput = {
  amount: number;
  description: string;
};

export type ParseReceiptParams = {
  fileContent: string;
  mimeType: string;
};

export type ParseStatementParams = {
  fileContent: string;
  mimeType: string;
};

export type SuggestCategoriesParams = {
  categories: CategorySuggestionInput[];
  items: CategorySuggestionItemInput[];
};

function extractJsonPayload(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = /^```(?:json)?\s*\n?([\s\S]*?)\n?```$/i.exec(trimmed);
  const fencedBody = fenceMatch?.[1];
  if (fencedBody !== undefined && fencedBody.length > 0) {
    return fencedBody.trim();
  }
  return trimmed;
}

function getGoogleGenAI(): GoogleGenAI {
  if (googleGenAiClient !== undefined) {
    return googleGenAiClient;
  }
  const apiKey = process.env.GEMINI_API_KEY;
  if (apiKey === undefined || apiKey === '') {
    throw AppError.geminiError('GEMINI_API_KEY is not set', {});
  }
  googleGenAiClient = new GoogleGenAI({ apiKey });
  return googleGenAiClient;
}

async function sleepMs(ms: number): Promise<void> {
  await new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function generateAndParseWithRetries<S extends z.ZodTypeAny>({
  contents,
  contextLabel,
  schema,
}: {
  contents: Parameters<GoogleGenAI['models']['generateContent']>[0]['contents'];
  contextLabel: string;
  schema: S;
}): Promise<z.infer<S>> {
  const generativeModel = getGoogleGenAI().models;
  let lastRawText: string | undefined;
  let lastZodError: z.ZodError | undefined;

  /* eslint-disable no-await-in-loop -- parse retries require sequential backoff */
  for (let attempt = 1; attempt <= MAX_PARSE_ATTEMPTS; attempt += 1) {
    if (attempt > 1) {
      const backoffMs = 2 ** (attempt - 2) * 500;
      await sleepMs(backoffMs);
    }

    let responseText: string;
    try {
      const response = await generativeModel.generateContent({
        config: {
          responseMimeType: 'application/json',
        },
        contents,
        model: GEMINI_MODEL,
      });
      responseText = response.text ?? '';
    } catch (error) {
      throw AppError.geminiError('Gemini request failed', {
        cause: error instanceof Error ? error.message : String(error),
        contextLabel,
      });
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(extractJsonPayload(responseText));
    } catch (error) {
      lastRawText = responseText;
      logger.warn('gemini_json_parse_failed', {
        contextLabel,
        error: error instanceof Error ? error.message : String(error),
        rawResponse: responseText,
      });
      continue;
    }

    const parsed = schema.safeParse(parsedJson);
    if (parsed.success) {
      return parsed.data as z.infer<S>;
    }

    lastRawText = responseText;
    lastZodError = parsed.error;
    logger.warn('gemini_zod_parse_failed', {
      contextLabel,
      rawResponse: responseText,
      zodError: parsed.error.flatten(),
    });
  }
  /* eslint-enable no-await-in-loop */

  throw AppError.geminiError('Failed to parse Gemini response after retries', {
    contextLabel,
    lastRawResponse: lastRawText,
    lastZodError: lastZodError?.flatten(),
    maxParseAttempts: MAX_PARSE_ATTEMPTS,
    maxParseRetries: MAX_PARSE_RETRIES,
  });
}

const RECEIPT_EXTRACTION_PROMPT = `You are a receipt extraction assistant. Analyze the attached receipt image or PDF (base64).

Return a single JSON object with this exact shape:
{
  "merchant": string (store or vendor name, empty string if unknown),
  "date": string in ISO 8601 date form (YYYY-MM-DD) or null if unknown,
  "total": number (grand total as a decimal number) or null if unknown,
  "lineItems": array of objects, each with:
    - "description": string (line description)
    - "quantity": positive integer or null if not shown
    - "totalPrice": number (line total)
    - "unitPrice": number or null if not shown
}

Use numbers for all monetary values (no currency symbols). If unsure about a field, use null or empty string as specified.`;

const STATEMENT_EXTRACTION_PROMPT = `You are a bank or card statement parser. Analyze the attached statement (PDF or image, base64-encoded).

Extract all posted transactions and return one JSON object:
{
  "periodStart": string (YYYY-MM-DD) or null if not found on the statement,
  "periodEnd": string (YYYY-MM-DD) or null if not found,
  "transactions": [
    {
      "date": string (YYYY-MM-DD),
      "description": string (memo or payee text as shown),
      "amount": number (absolute value, no currency symbols),
      "type": "debit" for money out, "credit" for money in,
      "merchant": string (normalized merchant if inferable, else empty string)
    }
  ]
}

Debits reduce the balance; credits increase it. Use ISO dates. Amounts must be positive numbers; use type to indicate direction.`;

export async function parseReceipt({
  fileContent,
  mimeType,
}: ParseReceiptParams) {
  return generateAndParseWithRetries({
    contents: {
      parts: [
        { text: RECEIPT_EXTRACTION_PROMPT },
        {
          inlineData: {
            data: fileContent,
            mimeType,
          },
        },
      ],
      role: 'user',
    },
    contextLabel: 'parseReceipt',
    schema: geminiReceiptExtraction,
  });
}

export async function parseStatement({
  fileContent,
  mimeType,
}: ParseStatementParams) {
  return generateAndParseWithRetries({
    contents: {
      parts: [
        { text: STATEMENT_EXTRACTION_PROMPT },
        {
          inlineData: {
            data: fileContent,
            mimeType,
          },
        },
      ],
      role: 'user',
    },
    contextLabel: 'parseStatement',
    schema: geminiStatementExtraction,
  });
}

export async function suggestCategories({
  categories,
  items,
}: SuggestCategoriesParams) {
  const categoryLines = categories
    .map((category) => `- id=${category.id} | name=${category.name} | path=${category.path}`)
    .join('\n');
  const itemLines = items
    .map((item, index) => `- index=${index} | description=${item.description} | amount=${item.amount}`)
    .join('\n');

  const prompt = `You categorize personal finance transactions.

Available categories (pick categoryId from the id values only):
${categoryLines}

Items to classify (use itemIndex matching the index shown):
${itemLines}

Return JSON:
{
  "suggestions": [
    {
      "itemIndex": nonnegative integer matching the item index,
      "categoryId": string id of the best category, or null if none fit,
      "confidence": number from 0 to 1
    }
  ]
}

Include one suggestion per item, in any order. Prefer the most specific category whose path matches the transaction.`;

  return generateAndParseWithRetries({
    contents: {
      parts: [{ text: prompt }],
      role: 'user',
    },
    contextLabel: 'suggestCategories',
    schema: geminiBatchCategorySuggestions,
  });
}
