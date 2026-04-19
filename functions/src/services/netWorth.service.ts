import { db } from '@src/config/firebase.js';
import { createConverter } from '@src/converters/index.js';
import { accountDoc, statementDoc, type Statement } from '@src/schemas/index.js';

const accountConverter = createConverter(accountDoc);
const statementConverter = createConverter(statementDoc);

function endOfCalendarDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
}

function latestStatementForAccountBeforeOrOn({
  accountId,
  asOfDate,
  statements,
}: {
  accountId: string;
  asOfDate: Date;
  statements: Statement[];
}): Statement | null {
  const cutoff = endOfCalendarDay(asOfDate);
  const candidates = statements.filter(
    (s) =>
      s.accountId === accountId &&
      s.status === 'processed' &&
      s.periodEnd !== null &&
      s.periodEnd !== undefined &&
      s.periodEnd.getTime() <= cutoff.getTime(),
  );
  if (candidates.length === 0) {
    return null;
  }
  return candidates.sort((a, b) => b.periodEnd!.getTime() - a.periodEnd!.getTime())[0];
}

export type NetWorthSymbolBreakdown = {
  avgBookCost: number | null;
  marketValue: number;
  quantity: number;
  symbol: string;
};

export type NetWorthSnapshot = {
  asOf: string;
  bankAndSavingsTotal: number;
  creditCardDebt: number;
  holdings: NetWorthSymbolBreakdown[];
  investmentsCashTotal: number;
  investmentsPositionsTotal: number;
  investmentsTotal: number;
  isPartial: boolean;
  total: number;
};

export async function getNetWorthSnapshot({
  asOfDate,
  userId,
}: {
  asOfDate: Date;
  userId: string;
}): Promise<NetWorthSnapshot> {
  const [accountSnap, statementSnap] = await Promise.all([
    db.collection(`users/${userId}/accounts`).withConverter(accountConverter).get(),
    db.collection(`users/${userId}/statements`).withConverter(statementConverter).get(),
  ]);

  const accounts = accountSnap.docs
    .map((d) => d.data())
    .filter((a) => a.isDeleted !== true);

  const statements = statementSnap.docs.map((d) => d.data());

  let bankAndSavingsTotal = 0;
  let creditCardDebt = 0;
  let investmentsCashTotal = 0;
  let investmentsPositionsTotal = 0;
  let isPartial = false;

  const symbolTotals = new Map<
    string,
    { bookCost: number; marketValue: number; quantity: number }
  >();

  for (const account of accounts) {
    const latest = latestStatementForAccountBeforeOrOn({
      accountId: account.id,
      asOfDate,
      statements,
    });
    if (latest === null) {
      isPartial = true;
      continue;
    }

    if (account.type === 'investment') {
      const hasHoldingsDetail =
        latest.holdings.length > 0 ||
        (latest.cashBalance !== null && latest.cashBalance !== undefined);
      if (hasHoldingsDetail) {
        const cash = latest.cashBalance ?? 0;
        const pos = latest.holdings.reduce((sum, h) => sum + h.marketValue, 0);
        investmentsCashTotal += cash;
        investmentsPositionsTotal += pos;
        for (const h of latest.holdings) {
          const cur = symbolTotals.get(h.symbol) ?? { bookCost: 0, marketValue: 0, quantity: 0 };
          cur.marketValue += h.marketValue;
          cur.quantity += h.quantity;
          if (h.bookCostTotal !== null && h.bookCostTotal !== undefined) {
            cur.bookCost += h.bookCostTotal;
          }
          symbolTotals.set(h.symbol, cur);
        }
      } else if (latest.closingBalance !== null && latest.closingBalance !== undefined) {
        investmentsPositionsTotal += latest.closingBalance;
      } else {
        isPartial = true;
      }
    } else if (account.type === 'credit_card') {
      if (latest.closingBalance === null || latest.closingBalance === undefined) {
        isPartial = true;
      } else {
        creditCardDebt += Math.abs(latest.closingBalance);
      }
    } else if (latest.closingBalance === null || latest.closingBalance === undefined) {
      isPartial = true;
    } else {
      bankAndSavingsTotal += latest.closingBalance;
    }
  }

  const holdings: NetWorthSymbolBreakdown[] = [...symbolTotals.entries()]
    .map(([symbol, value]) => ({
      avgBookCost:
        value.quantity > 0 && value.bookCost > 0
          ? Math.round((value.bookCost / value.quantity) * 100) / 100
          : null,
      marketValue: Math.round(value.marketValue * 100) / 100,
      quantity: Math.round(value.quantity * 100_000) / 100_000,
      symbol,
    }))
    .sort((a, b) => a.symbol.localeCompare(b.symbol));

  const investmentsTotal = Math.round((investmentsCashTotal + investmentsPositionsTotal) * 100) / 100;
  const total = Math.round((bankAndSavingsTotal - creditCardDebt + investmentsTotal) * 100) / 100;

  const y = asOfDate.getFullYear();
  const mo = String(asOfDate.getMonth() + 1).padStart(2, '0');
  const day = String(asOfDate.getDate()).padStart(2, '0');

  return {
    asOf: `${y}-${mo}-${day}`,
    bankAndSavingsTotal: Math.round(bankAndSavingsTotal * 100) / 100,
    creditCardDebt: Math.round(creditCardDebt * 100) / 100,
    holdings,
    investmentsCashTotal: Math.round(investmentsCashTotal * 100) / 100,
    investmentsPositionsTotal: Math.round(investmentsPositionsTotal * 100) / 100,
    investmentsTotal,
    isPartial,
    total,
  };
}

export async function getNetWorthForPeriod({
  dateFrom,
  dateTo,
  userId,
}: {
  dateFrom: Date;
  dateTo: Date;
  userId: string;
}): Promise<{
  deltaTotal: number;
  periodEnd: NetWorthSnapshot;
  periodStart: NetWorthSnapshot;
}> {
  const periodStart = await getNetWorthSnapshot({ asOfDate: dateFrom, userId });
  const periodEnd = await getNetWorthSnapshot({ asOfDate: dateTo, userId });
  const deltaTotal = Math.round((periodEnd.total - periodStart.total) * 100) / 100;
  return { deltaTotal, periodEnd, periodStart };
}
