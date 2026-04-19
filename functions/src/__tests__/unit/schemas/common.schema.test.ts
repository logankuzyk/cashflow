import { describe, expect, it } from 'vitest';

import {
  apiErrorEnvelope,
  dateRangeParams,
  firestoreTimestamp,
  paginationParams,
  sortParam,
} from '../../../schemas/index.js';

describe('paginationParams', () => {
  it('applies default limit of 50', () => {
    const result = paginationParams.parse({});
    expect(result.limit).toBe(50);
    expect(result.cursor).toBeUndefined();
  });

  it('accepts custom limit', () => {
    const result = paginationParams.parse({ limit: '25' });
    expect(result.limit).toBe(25);
  });

  it('accepts cursor', () => {
    const result = paginationParams.parse({ cursor: 'abc123' });
    expect(result.cursor).toBe('abc123');
  });

  it('rejects limit of 0', () => {
    expect(paginationParams.safeParse({ limit: '0' }).success).toBe(false);
  });

  it('rejects limit greater than 200', () => {
    expect(paginationParams.safeParse({ limit: '201' }).success).toBe(false);
  });

  it('rejects negative limit', () => {
    expect(paginationParams.safeParse({ limit: '-1' }).success).toBe(false);
  });

  it('accepts limit at lower boundary (1)', () => {
    const result = paginationParams.parse({ limit: '1' });
    expect(result.limit).toBe(1);
  });

  it('accepts limit at upper boundary (200)', () => {
    const result = paginationParams.parse({ limit: '200' });
    expect(result.limit).toBe(200);
  });

  it('coerces string limit to number', () => {
    const result = paginationParams.parse({ limit: '100' });
    expect(result.limit).toBe(100);
    expect(typeof result.limit).toBe('number');
  });
});

describe('dateRangeParams', () => {
  it('accepts empty object', () => {
    const result = dateRangeParams.parse({});
    expect(result.dateFrom).toBeUndefined();
    expect(result.dateTo).toBeUndefined();
  });

  it('coerces date strings to Date objects', () => {
    const result = dateRangeParams.parse({
      dateFrom: '2025-01-01',
      dateTo: '2025-12-31',
    });
    expect(result.dateFrom).toBeInstanceOf(Date);
    expect(result.dateTo).toBeInstanceOf(Date);
  });

  it('accepts only dateFrom', () => {
    const result = dateRangeParams.parse({ dateFrom: '2025-06-01' });
    expect(result.dateFrom).toBeInstanceOf(Date);
    expect(result.dateTo).toBeUndefined();
  });

  it('accepts only dateTo', () => {
    const result = dateRangeParams.parse({ dateTo: '2025-06-30' });
    expect(result.dateTo).toBeInstanceOf(Date);
    expect(result.dateFrom).toBeUndefined();
  });
});

describe('sortParam', () => {
  it('defaults sortOrder to desc', () => {
    const result = sortParam.parse({});
    expect(result.sortOrder).toBe('desc');
    expect(result.sortBy).toBeUndefined();
  });

  it('accepts asc sort order', () => {
    const result = sortParam.parse({ sortOrder: 'asc' });
    expect(result.sortOrder).toBe('asc');
  });

  it('accepts sortBy field', () => {
    const result = sortParam.parse({ sortBy: 'date', sortOrder: 'asc' });
    expect(result.sortBy).toBe('date');
  });

  it('rejects invalid sort order', () => {
    expect(sortParam.safeParse({ sortOrder: 'random' }).success).toBe(false);
  });
});

describe('apiErrorEnvelope', () => {
  it('accepts a valid error envelope', () => {
    const result = apiErrorEnvelope.safeParse({
      error: { code: 'NOT_FOUND', message: 'Resource not found' },
    });
    expect(result.success).toBe(true);
  });

  it('accepts error with details', () => {
    const result = apiErrorEnvelope.safeParse({
      error: {
        code: 'VALIDATION_ERROR',
        details: { field: 'name', issue: 'required' },
        message: 'Validation failed',
      },
    });
    expect(result.success).toBe(true);
  });

  it('rejects missing error object', () => {
    expect(apiErrorEnvelope.safeParse({}).success).toBe(false);
  });

  it('rejects error missing code', () => {
    expect(
      apiErrorEnvelope.safeParse({ error: { message: 'Error' } }).success,
    ).toBe(false);
  });

  it('rejects error missing message', () => {
    expect(
      apiErrorEnvelope.safeParse({ error: { code: 'ERR' } }).success,
    ).toBe(false);
  });
});

describe('firestoreTimestamp', () => {
  it('accepts a native Date object', () => {
    const date = new Date('2025-01-01T00:00:00Z');
    const result = firestoreTimestamp.parse(date);
    expect(result).toBeInstanceOf(Date);
  });

  it('transforms Firestore object format to Date', () => {
    const result = firestoreTimestamp.parse({
      _nanoseconds: 0,
      _seconds: 1704067200,
    });
    expect(result).toBeInstanceOf(Date);
    expect(result.getTime()).toBe(1704067200 * 1000);
  });

  it('handles nanoseconds in Firestore object', () => {
    const result = firestoreTimestamp.parse({
      _nanoseconds: 500000000,
      _seconds: 1704067200,
    });
    expect(result).toBeInstanceOf(Date);
    expect(result.getTime()).toBe(1704067200 * 1000 + 500);
  });

  it('rejects plain string', () => {
    expect(firestoreTimestamp.safeParse('2025-01-01').success).toBe(false);
  });

  it('rejects number', () => {
    expect(firestoreTimestamp.safeParse(1704067200).success).toBe(false);
  });

  it('rejects object missing _seconds', () => {
    expect(firestoreTimestamp.safeParse({ _nanoseconds: 0 }).success).toBe(false);
  });
});
