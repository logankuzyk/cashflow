import { describe, expect, it } from 'vitest';

import {
  accountBase,
  accountDoc,
  createAccountRequest,
  updateAccountRequest,
} from '../../../schemas/index.js';

const validBase = {
  currency: 'CAD',
  expenseSign: 'negative' as const,
  institution: 'TD Bank',
  name: 'Chequing',
  type: 'checking' as const,
};

const ts = new Date('2025-01-01T00:00:00Z');

describe('accountBase', () => {
  it('accepts valid input with all fields', () => {
    const result = accountBase.safeParse(validBase);
    expect(result.success).toBe(true);
  });

  it('defaults currency to CAD when omitted', () => {
    const { currency: _, ...noCurrency } = validBase;
    const result = accountBase.parse(noCurrency);
    expect(result.currency).toBe('CAD');
  });

  it('rejects missing name', () => {
    const { name: _, ...input } = validBase;
    expect(accountBase.safeParse(input).success).toBe(false);
  });

  it('rejects empty string name', () => {
    expect(accountBase.safeParse({ ...validBase, name: '' }).success).toBe(false);
  });

  it('rejects institution longer than 100 characters', () => {
    const long = 'a'.repeat(101);
    expect(accountBase.safeParse({ ...validBase, institution: long }).success).toBe(false);
  });

  it('rejects invalid type value', () => {
    expect(accountBase.safeParse({ ...validBase, type: 'crypto' }).success).toBe(false);
  });

  it('rejects invalid expenseSign value', () => {
    expect(accountBase.safeParse({ ...validBase, expenseSign: 'zero' }).success).toBe(false);
  });

  it('accepts 1-character name', () => {
    expect(accountBase.safeParse({ ...validBase, name: 'A' }).success).toBe(true);
  });

  it('accepts 100-character name', () => {
    const maxName = 'x'.repeat(100);
    expect(accountBase.safeParse({ ...validBase, name: maxName }).success).toBe(true);
  });

  it('rejects 101-character name', () => {
    const overName = 'x'.repeat(101);
    expect(accountBase.safeParse({ ...validBase, name: overName }).success).toBe(false);
  });

  it('requires currency to be exactly 3 characters', () => {
    expect(accountBase.safeParse({ ...validBase, currency: 'US' }).success).toBe(false);
    expect(accountBase.safeParse({ ...validBase, currency: 'USDX' }).success).toBe(false);
    expect(accountBase.safeParse({ ...validBase, currency: 'USD' }).success).toBe(true);
  });

  it('accepts all valid type values', () => {
    for (const type of ['checking', 'credit_card', 'investment', 'savings'] as const) {
      expect(accountBase.safeParse({ ...validBase, type }).success).toBe(true);
    }
  });
});

describe('createAccountRequest', () => {
  it('is the same schema as accountBase', () => {
    expect(createAccountRequest).toBe(accountBase);
  });
});

describe('updateAccountRequest', () => {
  it('accepts a partial update with only name', () => {
    expect(updateAccountRequest.safeParse({ name: 'New' }).success).toBe(true);
  });

  it('accepts an empty object', () => {
    expect(updateAccountRequest.safeParse({}).success).toBe(true);
  });

  it('still validates field constraints on provided fields', () => {
    expect(updateAccountRequest.safeParse({ name: '' }).success).toBe(false);
    expect(updateAccountRequest.safeParse({ institution: 'x'.repeat(101) }).success).toBe(false);
  });
});

describe('accountDoc', () => {
  const validDoc = {
    ...validBase,
    id: 'acc-1',
    driveFolderId: 'folder-1',
    userId: 'user-1',
    createdAt: ts,
    updatedAt: ts,
  };

  it('accepts a complete document', () => {
    expect(accountDoc.safeParse(validDoc).success).toBe(true);
  });

  it('rejects missing id', () => {
    const { id: _, ...input } = validDoc;
    expect(accountDoc.safeParse(input).success).toBe(false);
  });

  it('rejects missing userId', () => {
    const { userId: _, ...input } = validDoc;
    expect(accountDoc.safeParse(input).success).toBe(false);
  });

  it('accepts Firestore-style timestamp objects', () => {
    const doc = {
      ...validDoc,
      createdAt: { _nanoseconds: 0, _seconds: 1704067200 },
      updatedAt: { _nanoseconds: 0, _seconds: 1704067200 },
    };
    const result = accountDoc.parse(doc);
    expect(result.createdAt).toBeInstanceOf(Date);
    expect(result.updatedAt).toBeInstanceOf(Date);
  });
});
