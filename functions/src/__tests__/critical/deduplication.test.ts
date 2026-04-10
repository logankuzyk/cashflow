import { createHash } from 'node:crypto';

import { describe, expect, it } from 'vitest';

/**
 * Mirror of generateDedupeHash from transaction.service.ts.
 * Inlined here to avoid importing the service module which pulls in firebase-admin.
 */
function generateDedupeHash({
  accountId,
  amount,
  date,
  description,
}: {
  accountId: string;
  amount: number;
  date: string;
  description: string;
}): string {
  const input = `${accountId}|${date}|${amount}|${description}`;
  return createHash('sha256').update(input).digest('hex');
}

describe('Transaction Deduplication', () => {
  const baseInput = {
    accountId: 'acc-1',
    amount: -42.5,
    date: '2025-03-15',
    description: 'GROCERY STORE #1234',
  };

  it('generates consistent hash for same inputs', () => {
    const hash1 = generateDedupeHash(baseInput);
    const hash2 = generateDedupeHash(baseInput);

    expect(hash1).toBe(hash2);
    expect(hash1).toMatch(/^[a-f0-9]{64}$/);
  });

  it('generates different hash for different inputs', () => {
    const hashA = generateDedupeHash(baseInput);

    const hashDifferentAmount = generateDedupeHash({ ...baseInput, amount: -42.51 });
    const hashDifferentDate = generateDedupeHash({ ...baseInput, date: '2025-03-16' });
    const hashDifferentAccount = generateDedupeHash({ ...baseInput, accountId: 'acc-2' });
    const hashDifferentDesc = generateDedupeHash({ ...baseInput, description: 'GROCERY STORE #5678' });

    expect(hashA).not.toBe(hashDifferentAmount);
    expect(hashA).not.toBe(hashDifferentDate);
    expect(hashA).not.toBe(hashDifferentAccount);
    expect(hashA).not.toBe(hashDifferentDesc);
  });

  it.todo('skips duplicate transactions during statement processing');

  it.todo('preserves confirmed transactions when reprocessing');

  it('handles identical-looking but genuinely different transactions', () => {
    const txnA = {
      accountId: 'acc-1',
      amount: -10.0,
      date: '2025-03-15',
      description: 'COFFEE SHOP',
    };

    const txnB = {
      accountId: 'acc-2',
      amount: -10.0,
      date: '2025-03-15',
      description: 'COFFEE SHOP',
    };

    expect(generateDedupeHash(txnA)).not.toBe(generateDedupeHash(txnB));

    const txnSameAccount = {
      accountId: 'acc-1',
      amount: -10.0,
      date: '2025-03-15',
      description: 'COFFEE SHOP',
    };
    expect(generateDedupeHash(txnA)).toBe(generateDedupeHash(txnSameAccount));
  });
});
