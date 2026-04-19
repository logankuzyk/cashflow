import { describe, expect, it } from 'vitest';

import {
  budgetBase,
  budgetDoc,
  createBudgetRequest,
  updateBudgetRequest,
} from '../../../schemas/index.js';

const ts = new Date('2025-02-01T00:00:00Z');

const validBudget = {
  categoryId: 'cat-1',
  amount: 500,
  period: 'monthly' as const,
  startDate: new Date('2025-01-01'),
};

describe('budgetBase', () => {
  it('accepts a valid monthly budget', () => {
    expect(budgetBase.safeParse(validBudget).success).toBe(true);
  });

  it('accepts weekly period', () => {
    expect(budgetBase.safeParse({ ...validBudget, period: 'weekly' }).success).toBe(true);
  });

  it('accepts yearly period', () => {
    expect(budgetBase.safeParse({ ...validBudget, period: 'yearly' }).success).toBe(true);
  });

  it('rejects invalid period', () => {
    expect(budgetBase.safeParse({ ...validBudget, period: 'daily' }).success).toBe(false);
  });

  it('rejects negative amount', () => {
    expect(budgetBase.safeParse({ ...validBudget, amount: -100 }).success).toBe(false);
  });

  it('rejects zero amount', () => {
    expect(budgetBase.safeParse({ ...validBudget, amount: 0 }).success).toBe(false);
  });

  it('accepts very small positive amount', () => {
    expect(budgetBase.safeParse({ ...validBudget, amount: 0.01 }).success).toBe(true);
  });

  it('rejects missing categoryId', () => {
    const { categoryId: _, ...input } = validBudget;
    expect(budgetBase.safeParse(input).success).toBe(false);
  });

  it('coerces date from string', () => {
    const result = budgetBase.parse({ ...validBudget, startDate: '2025-06-01' });
    expect(result.startDate).toBeInstanceOf(Date);
  });

  it('accepts a Date object for startDate', () => {
    const result = budgetBase.parse(validBudget);
    expect(result.startDate).toBeInstanceOf(Date);
  });
});

describe('createBudgetRequest', () => {
  it('is the same schema as budgetBase', () => {
    expect(createBudgetRequest).toBe(budgetBase);
  });
});

describe('updateBudgetRequest', () => {
  it('accepts partial update with only amount', () => {
    expect(updateBudgetRequest.safeParse({ amount: 750 }).success).toBe(true);
  });

  it('accepts empty object', () => {
    expect(updateBudgetRequest.safeParse({}).success).toBe(true);
  });

  it('still validates amount when provided', () => {
    expect(updateBudgetRequest.safeParse({ amount: -50 }).success).toBe(false);
    expect(updateBudgetRequest.safeParse({ amount: 0 }).success).toBe(false);
  });

  it('accepts partial with period only', () => {
    expect(updateBudgetRequest.safeParse({ period: 'weekly' }).success).toBe(true);
  });
});

describe('budgetDoc', () => {
  const validDoc = {
    ...validBudget,
    id: 'budget-1',
    userId: 'user-1',
    createdAt: ts,
    updatedAt: ts,
  };

  it('accepts a complete document', () => {
    expect(budgetDoc.safeParse(validDoc).success).toBe(true);
  });

  it('rejects missing id', () => {
    const { id: _, ...input } = validDoc;
    expect(budgetDoc.safeParse(input).success).toBe(false);
  });

  it('rejects missing userId', () => {
    const { userId: _, ...input } = validDoc;
    expect(budgetDoc.safeParse(input).success).toBe(false);
  });

  it('accepts Firestore-style timestamp objects', () => {
    const doc = {
      ...validDoc,
      createdAt: { _nanoseconds: 0, _seconds: 1738368000 },
      updatedAt: { _nanoseconds: 0, _seconds: 1738368000 },
    };
    const result = budgetDoc.parse(doc);
    expect(result.createdAt).toBeInstanceOf(Date);
    expect(result.updatedAt).toBeInstanceOf(Date);
  });
});
