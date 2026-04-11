import { zodToJsonSchema } from 'zod-to-json-schema';

import { geminiBatchCategorySuggestions } from './gemini.schema.js';

/** JSON Schema for Gemini constrained decoding; `categoryId` is null or one of the user's ids. */
export function buildCategorySuggestionsResponseJsonSchema(
  allowedCategoryIds: string[],
): Record<string, unknown> {
  const uniqueIds = [...new Set(allowedCategoryIds)];
  const raw = zodToJsonSchema(geminiBatchCategorySuggestions, {
    $refStrategy: 'none',
  }) as Record<string, unknown>;
  delete raw.$schema;

  const categoryIdSchema =
    uniqueIds.length === 0
      ? { type: 'null' }
      : {
          oneOf: [
            { type: 'null' },
            { type: 'string', enum: uniqueIds },
          ],
        };

  const properties = raw.properties as Record<string, unknown> | undefined;
  const suggestions = properties?.suggestions as Record<string, unknown> | undefined;
  const items = suggestions?.items as Record<string, unknown> | undefined;
  const itemProperties = items?.properties as Record<string, unknown> | undefined;
  if (itemProperties === undefined) {
    throw new Error('Unexpected zodToJsonSchema shape for geminiBatchCategorySuggestions');
  }
  itemProperties.categoryId = categoryIdSchema;
  return raw;
}
