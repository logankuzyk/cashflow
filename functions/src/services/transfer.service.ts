import { FieldValue } from 'firebase-admin/firestore';
import { v4 } from 'uuid';

import { db } from '@src/config/firebase.js';
import { createConverter } from '@src/converters/index.js';
import { type Transaction, transactionDoc } from '@src/schemas/index.js';

const transactionConverter = createConverter(transactionDoc);

const AMOUNT_TOLERANCE = 0.02;
const DAY_WINDOW_MS = 4 * 86_400_000;

function transactionsCollection(userId: string) {
  return db.collection('users').doc(userId).collection('transactions');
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
    .map((d) => d.data() as Transaction)
    .filter((t) => !t.isTransfer);

  const used = new Set<string>();
  const sorted = [...pool].sort((a, b) => a.date.getTime() - b.date.getTime());

  for (let i = 0; i < sorted.length; i += 1) {
    const a = sorted[i];
    if (a === undefined || used.has(a.id)) {
      continue;
    }
    for (let j = i + 1; j < sorted.length; j += 1) {
      const b = sorted[j];
      if (b === undefined || used.has(b.id)) {
        continue;
      }
      if (a.accountId === b.accountId) {
        continue;
      }
      if (Math.abs(a.date.getTime() - b.date.getTime()) > DAY_WINDOW_MS) {
        continue;
      }
      if (Math.abs(a.amount + b.amount) > AMOUNT_TOLERANCE) {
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
      break;
    }
  }
}
