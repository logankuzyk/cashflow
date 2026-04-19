import { z } from 'zod';

// Pagination request params
export const paginationParams = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

export type PaginationParams = z.infer<typeof paginationParams>;

// Pagination metadata in response
export const paginationMeta = z.object({
  nextCursor: z.string().nullable(),
  totalEstimate: z.number().int().nonnegative().optional(),
});

export type PaginationMeta = z.infer<typeof paginationMeta>;

// Date range filter
export const dateRangeParams = z.object({
  dateFrom: z.coerce.date().optional(),
  dateTo: z.coerce.date().optional(),
});

export type DateRangeParams = z.infer<typeof dateRangeParams>;

/** Preserves bucket/accountId/categoryId; base validate() replaces req.query so all fields must be in schema. */
export const dashboardSpendingOverTimeQuery = dateRangeParams.extend({
  accountId: z.string().optional(),
  categoryId: z.string().optional(),
  bucket: z.enum(['day', 'month', 'week']).optional(),
});

export type DashboardSpendingOverTimeQuery = z.infer<typeof dashboardSpendingOverTimeQuery>;

// Sort parameter
export const sortParam = z.object({
  sortBy: z.string().optional(),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

export type SortParam = z.infer<typeof sortParam>;

// Standard success envelope
export const apiSuccessEnvelope = <T extends z.ZodTypeAny>(dataSchema: T) =>
  z.object({
    data: dataSchema,
    meta: z.record(z.unknown()).optional(),
  });

// Standard error envelope
export const apiErrorEnvelope = z.object({
  error: z.object({
    code: z.string(),
    details: z.unknown().optional(),
    message: z.string(),
  }),
});

export type ApiError = z.infer<typeof apiErrorEnvelope>;

// Firestore timestamp helper
export const firestoreTimestamp = z.union([
  z.date(),
  z.object({
    _nanoseconds: z.number(),
    _seconds: z.number(),
  }).transform((val) => new Date(val._seconds * 1000 + val._nanoseconds / 1000000)),
]);
