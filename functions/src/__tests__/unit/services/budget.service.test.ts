import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../config/firebase.js', () => ({
  db: {
    collection: vi.fn().mockReturnValue({
      doc: vi.fn().mockReturnValue({
        get: vi.fn().mockResolvedValue({ data: () => undefined, exists: false }),
      }),
      get: vi.fn().mockResolvedValue({ docs: [] }),
      where: vi.fn().mockReturnThis(),
      withConverter: vi.fn().mockReturnThis(),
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

import { getPeriodBounds } from '../../../services/budget.service.js';

describe('budget.service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('getPeriodBounds', () => {
    describe('monthly', () => {
      it('returns correct calendar month boundaries for January', () => {
        const ref = new Date(2025, 0, 15);
        const { end, start } = getPeriodBounds({ period: 'monthly', referenceDate: ref });

        expect(start.getFullYear()).toBe(2025);
        expect(start.getMonth()).toBe(0);
        expect(start.getDate()).toBe(1);
        expect(start.getHours()).toBe(0);
        expect(start.getMinutes()).toBe(0);

        expect(end.getFullYear()).toBe(2025);
        expect(end.getMonth()).toBe(0);
        expect(end.getDate()).toBe(31);
        expect(end.getHours()).toBe(23);
        expect(end.getMinutes()).toBe(59);
      });

      it('returns correct bounds for February in a leap year', () => {
        const ref = new Date(2024, 1, 10);
        const { end, start } = getPeriodBounds({ period: 'monthly', referenceDate: ref });

        expect(start.getMonth()).toBe(1);
        expect(start.getDate()).toBe(1);
        expect(end.getMonth()).toBe(1);
        expect(end.getDate()).toBe(29);
      });

      it('returns correct bounds for December', () => {
        const ref = new Date(2025, 11, 25);
        const { end, start } = getPeriodBounds({ period: 'monthly', referenceDate: ref });

        expect(start.getMonth()).toBe(11);
        expect(start.getDate()).toBe(1);
        expect(end.getMonth()).toBe(11);
        expect(end.getDate()).toBe(31);
      });
    });

    describe('weekly', () => {
      it('returns Monday to Sunday for a mid-week date', () => {
        const wednesday = new Date(2025, 3, 9);
        const { end, start } = getPeriodBounds({ period: 'weekly', referenceDate: wednesday });

        expect(start.getDay()).toBe(1);
        expect(end.getDay()).toBe(0);

        const startDay = new Date(start.getFullYear(), start.getMonth(), start.getDate());
        const endDay = new Date(end.getFullYear(), end.getMonth(), end.getDate());
        const daysDiff = (endDay.getTime() - startDay.getTime()) / 86_400_000;
        expect(daysDiff).toBe(6);
      });

      it('returns correct bounds when reference is Monday', () => {
        const monday = new Date(2025, 3, 7);
        const { end, start } = getPeriodBounds({ period: 'weekly', referenceDate: monday });

        expect(start.getDay()).toBe(1);
        expect(start.getDate()).toBe(7);
        expect(end.getDay()).toBe(0);
        expect(end.getDate()).toBe(13);
      });

      it('returns correct bounds when reference is Sunday', () => {
        const sunday = new Date(2025, 3, 13);
        const { end, start } = getPeriodBounds({ period: 'weekly', referenceDate: sunday });

        expect(start.getDay()).toBe(1);
        expect(end.getDay()).toBe(0);
        expect(start.getDate()).toBe(7);
        expect(end.getDate()).toBe(13);
      });
    });

    describe('yearly', () => {
      it('returns Jan 1 to Dec 31', () => {
        const ref = new Date(2025, 5, 15);
        const { end, start } = getPeriodBounds({ period: 'yearly', referenceDate: ref });

        expect(start.getFullYear()).toBe(2025);
        expect(start.getMonth()).toBe(0);
        expect(start.getDate()).toBe(1);

        expect(end.getFullYear()).toBe(2025);
        expect(end.getMonth()).toBe(11);
        expect(end.getDate()).toBe(31);
      });

      it('works for different years', () => {
        const ref = new Date(2030, 0, 1);
        const { end, start } = getPeriodBounds({ period: 'yearly', referenceDate: ref });

        expect(start.getFullYear()).toBe(2030);
        expect(end.getFullYear()).toBe(2030);
      });
    });

    describe('different reference dates', () => {
      it('first of month is within monthly bounds', () => {
        const ref = new Date(2025, 2, 1);
        const { end, start } = getPeriodBounds({ period: 'monthly', referenceDate: ref });

        expect(start.getTime()).toBeLessThanOrEqual(ref.getTime());
        expect(end.getTime()).toBeGreaterThanOrEqual(ref.getTime());
      });

      it('last of month is within monthly bounds', () => {
        const ref = new Date(2025, 2, 31);
        const { end, start } = getPeriodBounds({ period: 'monthly', referenceDate: ref });

        expect(start.getTime()).toBeLessThanOrEqual(ref.getTime());
        expect(end.getTime()).toBeGreaterThanOrEqual(ref.getTime());
      });
    });
  });

  describe('computeCategorySpend concepts', () => {
    /*
     * Verify the counting rules without Firestore:
     *  - Items in range are counted
     *  - Transactions without items (itemCount == 0) are counted
     *  - Transactions WITH items are NOT counted at the transaction level
     */

    type MockRecord = {
      amount: number;
      categoryId: string;
      isItem: boolean;
      parentItemCount?: number;
    };

    function computeSpend(records: MockRecord[]): number {
      let total = 0;
      for (const r of records) {
        if (r.isItem) {
          total += r.amount;
        } else if ((r.parentItemCount ?? 0) === 0) {
          total += r.amount;
        }
      }
      return Math.abs(total);
    }

    it('counts items in range', () => {
      const records: MockRecord[] = [
        { amount: -10, categoryId: 'food', isItem: true },
        { amount: -20, categoryId: 'food', isItem: true },
      ];

      expect(computeSpend(records)).toBe(30);
    });

    it('counts transactions without items', () => {
      const records: MockRecord[] = [
        { amount: -50, categoryId: 'food', isItem: false, parentItemCount: 0 },
      ];

      expect(computeSpend(records)).toBe(50);
    });

    it('does NOT count transactions with items at transaction level', () => {
      const records: MockRecord[] = [
        { amount: -100, categoryId: 'food', isItem: false, parentItemCount: 3 },
        { amount: -10, categoryId: 'food', isItem: true },
        { amount: -20, categoryId: 'food', isItem: true },
        { amount: -30, categoryId: 'food', isItem: true },
      ];

      expect(computeSpend(records)).toBe(60);
    });
  });
});
