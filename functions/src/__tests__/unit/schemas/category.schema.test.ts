import { describe, expect, it } from 'vitest';

import {
  categoryBase,
  categoryDoc,
  createCategoryRequest,
  updateCategoryRequest,
} from '../../../schemas/index.js';

const ts = new Date('2025-04-01T00:00:00Z');

describe('categoryBase', () => {
  it('accepts a valid root category', () => {
    const result = categoryBase.safeParse({ name: 'Groceries' });
    expect(result.success).toBe(true);
  });

  it('defaults parentId to null', () => {
    const result = categoryBase.parse({ name: 'Groceries' });
    expect(result.parentId).toBeNull();
  });

  it('accepts a child category with parentId', () => {
    const result = categoryBase.safeParse({ parentId: 'cat-1', name: 'Produce' });
    expect(result.success).toBe(true);
  });

  it('accepts explicit null parentId', () => {
    const result = categoryBase.parse({ parentId: null, name: 'Root' });
    expect(result.parentId).toBeNull();
  });

  it('rejects missing name', () => {
    expect(categoryBase.safeParse({}).success).toBe(false);
  });

  it('rejects empty name', () => {
    expect(categoryBase.safeParse({ name: '' }).success).toBe(false);
  });

  it('accepts 1-character name', () => {
    expect(categoryBase.safeParse({ name: 'A' }).success).toBe(true);
  });

  it('accepts 100-character name', () => {
    expect(categoryBase.safeParse({ name: 'x'.repeat(100) }).success).toBe(true);
  });

  it('rejects name longer than 100 characters', () => {
    expect(categoryBase.safeParse({ name: 'x'.repeat(101) }).success).toBe(false);
  });
});

describe('createCategoryRequest', () => {
  it('is the same schema as categoryBase', () => {
    expect(createCategoryRequest).toBe(categoryBase);
  });
});

describe('updateCategoryRequest', () => {
  it('accepts partial update with only name', () => {
    expect(updateCategoryRequest.safeParse({ name: 'Renamed' }).success).toBe(true);
  });

  it('accepts empty object', () => {
    expect(updateCategoryRequest.safeParse({}).success).toBe(true);
  });

  it('still validates name constraints', () => {
    expect(updateCategoryRequest.safeParse({ name: '' }).success).toBe(false);
    expect(updateCategoryRequest.safeParse({ name: 'x'.repeat(101) }).success).toBe(false);
  });

  it('accepts partial update with only parentId', () => {
    expect(updateCategoryRequest.safeParse({ parentId: 'cat-2' }).success).toBe(true);
    expect(updateCategoryRequest.safeParse({ parentId: null }).success).toBe(true);
  });
});

describe('categoryDoc', () => {
  const validDoc = {
    id: 'cat-1',
    parentId: null,
    userId: 'user-1',
    createdAt: ts,
    depth: 0,
    name: 'Groceries',
    path: [],
    updatedAt: ts,
  };

  it('accepts a complete root category document', () => {
    expect(categoryDoc.safeParse(validDoc).success).toBe(true);
  });

  it('accepts a child category with depth and path', () => {
    const child = {
      ...validDoc,
      id: 'cat-2',
      parentId: 'cat-1',
      depth: 1,
      path: ['cat-1'],
    };
    expect(categoryDoc.safeParse(child).success).toBe(true);
  });

  it('accepts depth 0 with empty path', () => {
    const result = categoryDoc.parse(validDoc);
    expect(result.depth).toBe(0);
    expect(result.path).toEqual([]);
  });

  it('rejects missing id', () => {
    const { id: _, ...input } = validDoc;
    expect(categoryDoc.safeParse(input).success).toBe(false);
  });

  it('rejects negative depth', () => {
    expect(categoryDoc.safeParse({ ...validDoc, depth: -1 }).success).toBe(false);
  });

  it('accepts Firestore-style timestamp objects', () => {
    const doc = {
      ...validDoc,
      createdAt: { _nanoseconds: 0, _seconds: 1704067200 },
      updatedAt: { _nanoseconds: 0, _seconds: 1704067200 },
    };
    const result = categoryDoc.parse(doc);
    expect(result.createdAt).toBeInstanceOf(Date);
  });
});
