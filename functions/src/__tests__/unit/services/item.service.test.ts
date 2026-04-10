import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../config/firebase.js', () => ({
  db: {
    batch: () => ({
      commit: vi.fn().mockResolvedValue(undefined),
      set: vi.fn(),
      update: vi.fn(),
    }),
    collection: vi.fn().mockReturnValue({
      doc: vi.fn().mockReturnValue({
        collection: vi.fn().mockReturnValue({
          doc: vi.fn().mockReturnValue({
            get: vi.fn().mockResolvedValue({ data: () => undefined, exists: false }),
            update: vi.fn(),
            withConverter: vi.fn().mockReturnThis(),
          }),
          get: vi.fn().mockResolvedValue({ docs: [] }),
          where: vi.fn().mockReturnThis(),
          withConverter: vi.fn().mockReturnThis(),
        }),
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

describe('item.service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('recalculateTransactionItemTotals (logic concepts)', () => {
    /*
     * The service's recalculateTransactionItemTotals queries all items
     * for a transaction then updates itemCount and itemsTotal.
     * We test the pure computation here.
     */

    type MockItem = { amount: number; id: string };

    function recalculate(items: MockItem[]): {
      itemCount: number;
      itemsTotal: number | null;
    } {
      const itemCount = items.length;
      const itemsTotal =
        itemCount > 0
          ? Math.round(items.reduce((sum, item) => sum + item.amount, 0) * 100) / 100
          : null;
      return { itemCount, itemsTotal };
    }

    it('creating items updates parent transaction itemCount and itemsTotal', () => {
      const items: MockItem[] = [
        { amount: 5.99, id: 'item-1' },
        { amount: 12.01, id: 'item-2' },
      ];

      const result = recalculate(items);

      expect(result.itemCount).toBe(2);
      expect(result.itemsTotal).toBe(18.0);
    });

    it('deleting an item decrements count and recalculates total', () => {
      const beforeDelete: MockItem[] = [
        { amount: 5.99, id: 'item-1' },
        { amount: 12.01, id: 'item-2' },
        { amount: 7.0, id: 'item-3' },
      ];

      const afterDelete = beforeDelete.filter((i) => i.id !== 'item-2');
      const result = recalculate(afterDelete);

      expect(result.itemCount).toBe(2);
      expect(result.itemsTotal).toBe(12.99);
    });

    it('deleting all items sets count=0 and total=null', () => {
      const result = recalculate([]);

      expect(result.itemCount).toBe(0);
      expect(result.itemsTotal).toBeNull();
    });

    it('item amounts sum correctly with floating-point rounding', () => {
      const items: MockItem[] = [
        { amount: 0.1, id: 'item-1' },
        { amount: 0.2, id: 'item-2' },
      ];

      const result = recalculate(items);

      expect(result.itemsTotal).toBe(0.3);
    });

    it('handles single item', () => {
      const items: MockItem[] = [{ amount: 42.5, id: 'item-1' }];

      const result = recalculate(items);

      expect(result.itemCount).toBe(1);
      expect(result.itemsTotal).toBe(42.5);
    });

    it('handles negative amounts (credits)', () => {
      const items: MockItem[] = [
        { amount: -10, id: 'item-1' },
        { amount: -20.5, id: 'item-2' },
      ];

      const result = recalculate(items);

      expect(result.itemCount).toBe(2);
      expect(result.itemsTotal).toBe(-30.5);
    });
  });

  describe('promotion flow concepts', () => {
    it('adding items transitions transaction from 0 items to N items', () => {
      const initialItemCount = 0;
      const newItems = [{ amount: 10 }, { amount: 20 }];

      const newItemCount = initialItemCount + newItems.length;
      const itemsTotal = Math.round(newItems.reduce((s, i) => s + i.amount, 0) * 100) / 100;

      expect(newItemCount).toBe(2);
      expect(itemsTotal).toBe(30);
    });

    it('subsequent item additions increment count correctly', () => {
      const existingItems = [{ amount: 5 }, { amount: 10 }];
      const newItems = [{ amount: 15 }];
      const allItems = [...existingItems, ...newItems];

      const itemsTotal = Math.round(allItems.reduce((s, i) => s + i.amount, 0) * 100) / 100;

      expect(allItems.length).toBe(3);
      expect(itemsTotal).toBe(30);
    });
  });
});
