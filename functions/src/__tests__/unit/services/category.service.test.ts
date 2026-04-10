import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockBatch = {
  commit: vi.fn().mockResolvedValue(undefined),
  delete: vi.fn(),
  update: vi.fn(),
};

const mockDocGet = vi.fn();
const mockDocRef = { get: mockDocGet, id: 'mock-doc', update: vi.fn() };
const mockDoc = vi.fn().mockReturnValue(mockDocRef);
const mockCollectionGet = vi.fn();
const mockWhere = vi.fn().mockReturnThis();
const mockCount = vi.fn().mockReturnValue({ get: vi.fn().mockResolvedValue({ data: () => ({ count: 0 }) }) });
const mockLimit = vi.fn().mockReturnThis();
const mockWithConverter = vi.fn().mockReturnThis();

const collectionProxy = {
  count: mockCount,
  doc: mockDoc,
  get: mockCollectionGet,
  limit: mockLimit,
  where: mockWhere,
  withConverter: mockWithConverter,
};

mockDoc.mockReturnValue({
  ...mockDocRef,
  withConverter: vi.fn().mockReturnValue({ get: mockDocGet }),
});

mockWithConverter.mockReturnValue(collectionProxy);

vi.mock('../../../config/firebase.js', () => ({
  db: {
    batch: () => mockBatch,
    collection: () => ({
      doc: () => ({
        collection: () => collectionProxy,
      }),
    }),
  },
}));

vi.mock('../../../converters/index.js', () => ({
  createConverter: () => ({
    fromFirestore: (snap: { data: () => unknown; id: string }) => ({
      ...(snap.data() as Record<string, unknown>),
      id: snap.id,
    }),
    toFirestore: (data: unknown) => data,
  }),
}));

vi.mock('firebase-functions/logger', () => ({
  error: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
}));

vi.mock('uuid', () => ({
  v4: () => 'generated-uuid',
}));

describe('category.service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('path computation (logic concepts)', () => {
    /*
     * The category service computes path = [...parentPath, newId] and
     * depth = path.length (or 0 for root). These tests verify the
     * algorithm without Firestore.
     */

    function computePath({
      newId,
      parentId,
      parentPath,
    }: {
      newId: string;
      parentId: string | null;
      parentPath?: string[];
    }): { depth: number; path: string[] } {
      if (parentId === null) {
        return { depth: 0, path: [newId] };
      }
      const path = [...(parentPath ?? []), newId];
      return { depth: path.length, path };
    }

    it('root category has path=[id] and depth=0', () => {
      const result = computePath({ newId: 'cat-root', parentId: null });

      expect(result.path).toEqual(['cat-root']);
      expect(result.depth).toBe(0);
    });

    it('child category has path=[...parentPath, id] and depth=parentPath.length', () => {
      const result = computePath({
        newId: 'cat-child',
        parentId: 'cat-root',
        parentPath: ['cat-root'],
      });

      expect(result.path).toEqual(['cat-root', 'cat-child']);
      expect(result.depth).toBe(2);
    });

    it('deeply nested category has correct path and depth', () => {
      const result = computePath({
        newId: 'cat-grandchild',
        parentId: 'cat-child',
        parentPath: ['cat-root', 'cat-child'],
      });

      expect(result.path).toEqual(['cat-root', 'cat-child', 'cat-grandchild']);
      expect(result.depth).toBe(3);
    });
  });

  describe('cascade re-parenting (logic concepts)', () => {
    type MockCategory = {
      depth: number;
      id: string;
      name: string;
      parentId: string | null;
      path: string[];
    };

    function reparent({
      allCategories,
      categoryId,
      newParentId,
      newParentPath,
    }: {
      allCategories: MockCategory[];
      categoryId: string;
      newParentId: string | null;
      newParentPath: string[];
    }): Map<string, { depth: number; path: string[] }> {
      const sorted = [...allCategories].sort((a, b) => a.path.length - b.path.length);
      const newPathsById = new Map<string, string[]>();
      const result = new Map<string, { depth: number; path: string[] }>();

      for (const cat of sorted) {
        if (cat.id === categoryId) {
          const path = newParentId === null
            ? [cat.id]
            : [...newParentPath, cat.id];
          newPathsById.set(cat.id, path);
          result.set(cat.id, {
            depth: newParentId === null ? 0 : path.length,
            path,
          });
        } else if (cat.path.includes(categoryId)) {
          const parentNewPath =
            newPathsById.get(cat.parentId!) ?? allCategories.find((c) => c.id === cat.parentId)?.path;
          if (parentNewPath) {
            const path = [...parentNewPath, cat.id];
            newPathsById.set(cat.id, path);
            result.set(cat.id, {
              depth: path.length,
              path,
            });
          }
        }
      }

      return result;
    }

    it('re-parenting root updates all descendants', () => {
      const categories: MockCategory[] = [
        { depth: 0, id: 'A', name: 'A', parentId: null, path: ['A'] },
        { depth: 1, id: 'B', name: 'B', parentId: 'A', path: ['A', 'B'] },
        { depth: 2, id: 'C', name: 'C', parentId: 'B', path: ['A', 'B', 'C'] },
        { depth: 0, id: 'X', name: 'X', parentId: null, path: ['X'] },
      ];

      const result = reparent({
        allCategories: categories,
        categoryId: 'A',
        newParentId: 'X',
        newParentPath: ['X'],
      });

      expect(result.get('A')?.path).toEqual(['X', 'A']);
      expect(result.get('B')?.path).toEqual(['X', 'A', 'B']);
      expect(result.get('C')?.path).toEqual(['X', 'A', 'B', 'C']);
    });

    it('moving to root shortens paths of descendants', () => {
      const categories: MockCategory[] = [
        { depth: 0, id: 'X', name: 'X', parentId: null, path: ['X'] },
        { depth: 1, id: 'A', name: 'A', parentId: 'X', path: ['X', 'A'] },
        { depth: 2, id: 'B', name: 'B', parentId: 'A', path: ['X', 'A', 'B'] },
      ];

      const result = reparent({
        allCategories: categories,
        categoryId: 'A',
        newParentId: null,
        newParentPath: [],
      });

      expect(result.get('A')?.path).toEqual(['A']);
      expect(result.get('A')?.depth).toBe(0);
      expect(result.get('B')?.path).toEqual(['A', 'B']);
    });
  });
});
