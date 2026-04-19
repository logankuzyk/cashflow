import { FieldValue } from 'firebase-admin/firestore';
import { v4 } from 'uuid';

import { db } from '@src/config/firebase.js';
import { createConverter } from '@src/converters/index.js';
import { type Transaction, transactionDoc } from '@src/schemas/index.js';

const transactionConverter = createConverter(transactionDoc);

/** Minimum allowed |a + b| for a transfer pair (covers penny drift). */
const AMOUNT_TOLERANCE_FLOOR = 0.05;
/** Allowed |a + b| as a fraction of max(|a|, |b|) (fees / rounding on large transfers). */
const AMOUNT_TOLERANCE_RELATIVE = 0.001;
/** Bank / brokerage settlement often spans more than a few calendar days. */
const DAY_WINDOW_MS = 14 * 86_400_000;

/** Exported for unit tests — true if two signed amounts are opposite legs of a transfer. */
export function amountsAreOppositeTransferLegs(a: number, b: number): boolean {
  const sumAbs = Math.abs(a + b);
  const scale = Math.max(Math.abs(a), Math.abs(b));
  const allowed = Math.max(AMOUNT_TOLERANCE_FLOOR, scale * AMOUNT_TOLERANCE_RELATIVE);
  return sumAbs <= allowed;
}

function transactionsCollection(userId: string) {
  return db.collection('users').doc(userId).collection('transactions');
}

type TransactionsCol = ReturnType<typeof transactionsCollection>;

async function linkTransferPairsForPool(
  col: TransactionsCol,
  pool: Transaction[],
): Promise<number> {
  if (pool.length < 2) {
    return 0;
  }

  let pairsLinked = 0;
  const used = new Set<string>();
  const sorted = [...pool].sort((a, b) => {
    const byMag = Math.abs(b.amount) - Math.abs(a.amount);
    if (byMag !== 0) {
      return byMag;
    }
    return a.date.getTime() - b.date.getTime();
  });

  function findBestPartner(forTxn: Transaction): Transaction | undefined {
    let best: Transaction | undefined;
    let bestScore = Number.POSITIVE_INFINITY;
    for (const cand of sorted) {
      if (cand.id === forTxn.id || used.has(cand.id)) {
        continue;
      }
      if (cand.accountId === forTxn.accountId) {
        continue;
      }
      const dateGap = Math.abs(forTxn.date.getTime() - cand.date.getTime());
      if (dateGap > DAY_WINDOW_MS) {
        continue;
      }
      if (!amountsAreOppositeTransferLegs(forTxn.amount, cand.amount)) {
        continue;
      }
      const sumAbs = Math.abs(forTxn.amount + cand.amount);
      const score = sumAbs * 1e12 + dateGap;
      if (score < bestScore) {
        bestScore = score;
        best = cand;
      }
    }
    return best;
  }

  for (const a of sorted) {
    if (used.has(a.id)) {
      continue;
    }
    const b = findBestPartner(a);
    if (b === undefined) {
      continue;
    }

    const groupId = v4();
    const batch = db.batch();
    batch.update(col.doc(a.id), {
      counterpartTransactionId: b.id,
      isTransfer: true,
      transferGroupId: groupId,
      updatedAt: FieldValue.serverTimestamp(),
    });
    batch.update(col.doc(b.id), {
      counterpartTransactionId: a.id,
      isTransfer: true,
      transferGroupId: groupId,
      updatedAt: FieldValue.serverTimestamp(),
    });
    // eslint-disable-next-line no-await-in-loop -- sequential commits keep pairing consistent
    await batch.commit();
    used.add(a.id);
    used.add(b.id);
    pairsLinked += 1;
  }

  return pairsLinked;
}

/**
 * Re-scan transactions in a date range (expanded by the transfer day window) and link cross-account
 * pairs that are not already marked as transfers.
 */
export async function detectAndLinkTransfersForDateRange({
  dateFrom,
  dateTo,
  userId,
}: {
  dateFrom: Date;
  dateTo: Date;
  userId: string;
}): Promise<{ pairsLinked: number }> {
  const col = transactionsCollection(userId).withConverter(transactionConverter);
  const queryFrom = new Date(dateFrom.getTime() - DAY_WINDOW_MS);
  const queryTo = new Date(dateTo.getTime() + DAY_WINDOW_MS);
  const snap = await col
    .where('date', '>=', queryFrom)
    .where('date', '<=', queryTo)
    .get();
  const pool = snap.docs.map((d) => d.data()).filter((t) => !t.isTransfer);
  const pairsLinked = await linkTransferPairsForPool(col, pool);
  return { pairsLinked };
}

/** Resolves whether each transaction id is marked as a transfer (missing doc → false). */
export async function loadIsTransferFlags({
  transactionIds,
  userId,
}: {
  transactionIds: string[];
  userId: string;
}): Promise<Map<string, boolean>> {
  const uniq = [...new Set(transactionIds)];
  if (uniq.length === 0) {
    return new Map();
  }
  const col = transactionsCollection(userId).withConverter(transactionConverter);
  const snaps = await Promise.all(uniq.map((id) => col.doc(id).get()));
  const m = new Map<string, boolean>();
  for (const s of snaps) {
    if (s.exists) {
      m.set(s.id, (s.data() as Transaction).isTransfer);
    }
  }
  return m;
}

/**
 * Links pairs of transactions across accounts with opposite amounts as transfers.
 * Call after importing new rows (e.g. statement processing).
 */
export async function detectAndLinkTransfers({
  seedTransactionIds,
  userId,
}: {
  seedTransactionIds: string[];
  userId: string;
}): Promise<void> {
  if (seedTransactionIds.length === 0) {
    return;
  }

  const col = transactionsCollection(userId).withConverter(transactionConverter);
  const seeds = await Promise.all(seedTransactionIds.map((id) => col.doc(id).get()));
  const seedTxns = seeds.filter((s) => s.exists).map((s) => s.data() as Transaction);
  if (seedTxns.length === 0) {
    return;
  }

  let minT = Math.min(...seedTxns.map((t) => t.date.getTime()));
  let maxT = Math.max(...seedTxns.map((t) => t.date.getTime()));
  minT -= DAY_WINDOW_MS;
  maxT += DAY_WINDOW_MS;

  const windowSnap = await col
    .where('date', '>=', new Date(minT))
    .where('date', '<=', new Date(maxT))
    .get();

  const pool = windowSnap.docs
    .map((d) => d.data())
    .filter((t) => !t.isTransfer);

  await linkTransferPairsForPool(col, pool);
}
