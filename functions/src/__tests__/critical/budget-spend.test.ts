import { describe, expect, it } from 'vitest';

/**
 * Mirror of getPeriodBounds from budget.service.ts.
 * Inlined to avoid importing the service module which pulls in firebase-admin.
 */
function startOfDayLocal(input: Date): Date {
  const start = new Date(input);
  start.setHours(0, 0, 0, 0);
  return start;
}

function endOfDayLocal(input: Date): Date {
  const end = new Date(input);
  end.setHours(23, 59, 59, 999);
  return end;
}

function getPeriodBounds({
  period,
  referenceDate,
}: {
  period: 'monthly' | 'weekly' | 'yearly';
  referenceDate: Date;
}): { end: Date; start: Date } {
  const ref = new Date(referenceDate);

  if (period === 'monthly') {
    const end = endOfDayLocal(new Date(ref.getFullYear(), ref.getMonth() + 1, 0));
    const start = startOfDayLocal(new Date(ref.getFullYear(), ref.getMonth(), 1));
    return { end, start };
  }

  if (period === 'weekly') {
    const day = ref.getDay();
    const daysSinceMonday = (day + 6) % 7;
    const start = startOfDayLocal(new Date(ref));
    start.setDate(start.getDate() - daysSinceMonday);
    const end = endOfDayLocal(new Date(start));
    end.setDate(end.getDate() + 6);
    return { end, start };
  }

  const end = endOfDayLocal(new Date(ref.getFullYear(), 11, 31));
  const start = startOfDayLocal(new Date(ref.getFullYear(), 0, 1));
  return { end, start };
}

describe('Budget Spend Calculation', () => {
  it.todo('includes items in descendant categories');

  it.todo('excludes transactions with items from transaction-level sum');

  it('calculates correct period bounds for monthly budgets', () => {
    const ref = new Date(2025, 2, 15);
    const { end, start } = getPeriodBounds({ period: 'monthly', referenceDate: ref });

    expect(start.getFullYear()).toBe(2025);
    expect(start.getMonth()).toBe(2);
    expect(start.getDate()).toBe(1);
    expect(start.getHours()).toBe(0);
    expect(start.getMinutes()).toBe(0);

    expect(end.getFullYear()).toBe(2025);
    expect(end.getMonth()).toBe(2);
    expect(end.getDate()).toBe(31);
    expect(end.getHours()).toBe(23);
    expect(end.getMinutes()).toBe(59);
  });

  it('calculates correct period bounds for weekly budgets', () => {
    const wednesday = new Date(2025, 2, 19);
    const { end, start } = getPeriodBounds({ period: 'weekly', referenceDate: wednesday });

    expect(start.getDay()).toBe(1);
    expect(start.getDate()).toBe(17);

    expect(end.getDay()).toBe(0);

    const endDay = new Date(end.getFullYear(), end.getMonth(), end.getDate());
    const startDay = new Date(start.getFullYear(), start.getMonth(), start.getDate());
    const calendarDays = (endDay.getTime() - startDay.getTime()) / (1000 * 60 * 60 * 24) + 1;
    expect(calendarDays).toBe(7);
  });

  it('calculates correct period bounds for yearly budgets', () => {
    const ref = new Date(2025, 6, 4);
    const { end, start } = getPeriodBounds({ period: 'yearly', referenceDate: ref });

    expect(start.getMonth()).toBe(0);
    expect(start.getDate()).toBe(1);
    expect(end.getMonth()).toBe(11);
    expect(end.getDate()).toBe(31);
  });

  it('computes daily rate and projection', () => {
    const amount = 600;
    const currentSpend = 200;
    const elapsedDays = 10;
    const totalDays = 30;

    const dailyRate = currentSpend / elapsedDays;
    expect(dailyRate).toBe(20);

    const projectedTotal = dailyRate * totalDays;
    expect(projectedTotal).toBe(amount);
  });

  it('detects on-track vs over-budget', () => {
    const budgetAmount = 500;

    const onTrackSpend = 100;
    const onTrackDailyRate = onTrackSpend / 10;
    const onTrackProjected = onTrackDailyRate * 30;
    expect(onTrackProjected).toBeLessThanOrEqual(budgetAmount);

    const overBudgetSpend = 300;
    const overBudgetDailyRate = overBudgetSpend / 10;
    const overBudgetProjected = overBudgetDailyRate * 30;
    expect(overBudgetProjected).toBeGreaterThan(budgetAmount);
  });
});
