import { describe, expect, it } from 'vitest';

import {
  buildMergedTransferListRow,
  mergeTransferPairsForTransactionList,
} from '../../../services/transaction.service.js';
import { makeTransaction } from '../../helpers/fixtures.js';

describe('buildMergedTransferListRow', () => {
  it('uses outflow account as from and formats description with amount', () => {
    const anchor = makeTransaction({
      id: 'out',
      accountId: 'acc-checking',
      amount: -500,
      counterpartTransactionId: 'in',
      description: ' xfer ',
      isTransfer: true,
      merchant: 'Old',
      rawAmount: 500,
      transferGroupId: 'group-1',
    }) as Parameters<typeof buildMergedTransferListRow>[0];
    const other = makeTransaction({
      id: 'in',
      accountId: 'acc-savings',
      amount: 500,
      counterpartTransactionId: 'out',
      isTransfer: true,
      rawAmount: 500,
      transferGroupId: 'group-1',
    }) as Parameters<typeof buildMergedTransferListRow>[1];
    const names = new Map<string, string>([
      ['acc-checking', 'Checking'],
      ['acc-savings', 'Savings'],
    ]);
    const row = buildMergedTransferListRow(anchor, other, names);
    expect(row.id).toBe('out');
    expect(row.amount).toBe(500);
    expect(row.merchant).toBe('Transfer');
    expect(row.description).toContain('Checking');
    expect(row.description).toContain('Savings');
    expect(row.description).toContain('→');
    expect(row.isListTransferAggregate).toBe(true);
  });

  it('preserves anchor date for list ordering', () => {
    const older = new Date('2025-01-10');
    const newer = new Date('2025-01-12');
    const anchor = makeTransaction({
      id: 'a',
      accountId: 'a1',
      amount: -100,
      counterpartTransactionId: 'b',
      date: newer,
      isTransfer: true,
      transferGroupId: 'g',
    }) as Parameters<typeof buildMergedTransferListRow>[0];
    const other = makeTransaction({
      id: 'b',
      accountId: 'a2',
      amount: 100,
      counterpartTransactionId: 'a',
      date: older,
      isTransfer: true,
      transferGroupId: 'g',
    }) as Parameters<typeof buildMergedTransferListRow>[1];
    const row = buildMergedTransferListRow(anchor, other, new Map());
    expect(row.date).toEqual(newer);
  });
});

describe('mergeTransferPairsForTransactionList', () => {
  it('collapses a pair into one row and drops the second leg', () => {
    const groupId = 'pair-1';
    const legOut = makeTransaction({
      id: 't-out',
      accountId: 'a1',
      amount: -200,
      counterpartTransactionId: 't-in',
      isTransfer: true,
      transferGroupId: groupId,
    }) as Parameters<typeof mergeTransferPairsForTransactionList>[0][number];
    const legIn = makeTransaction({
      id: 't-in',
      accountId: 'a2',
      amount: 200,
      counterpartTransactionId: 't-out',
      isTransfer: true,
      transferGroupId: groupId,
    }) as Parameters<typeof mergeTransferPairsForTransactionList>[0][number];
    const plain = makeTransaction({
      id: 'plain',
      isTransfer: false,
    }) as Parameters<typeof mergeTransferPairsForTransactionList>[0][number];
    const ordered = [legOut, legIn, plain];
    const byId = new Map(ordered.map((transaction) => [transaction.id, transaction]));
    const names = new Map<string, string>([
      ['a1', 'One'],
      ['a2', 'Two'],
    ]);
    const merged = mergeTransferPairsForTransactionList(ordered, byId, names);
    expect(merged).toHaveLength(2);
    const first = merged[0];
    expect(
      first &&
        'isListTransferAggregate' in first &&
        first.isListTransferAggregate === true,
    ).toBe(true);
    expect(merged[1]?.id).toBe('plain');
  });
});
