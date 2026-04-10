import { describe, it } from 'vitest';

/**
 * Item promotion from receipt (receipt.service.ts acceptMatch):
 *
 * When a receipt match is accepted:
 *   1. Each rawLineItem from the receipt becomes an Item document.
 *   2. The transaction's itemCount and itemsTotal are updated.
 *   3. amountDiscrepancy = transaction.amount - itemsTotal (captures tax/tips).
 *   4. The receipt status is set to 'matched', itemsPromoted to true.
 *   5. Re-accepting should be idempotent (already matched receipts should not re-promote).
 *
 * All tests require Firestore emulators since acceptMatch performs batch writes
 * across receipts, transactions, and items collections.
 */

describe('Item Promotion from Receipt', () => {
  it.todo('creates items from rawLineItems on match acceptance');

  it.todo('updates transaction itemCount and itemsTotal');

  it.todo('calculates amount discrepancy (tax/tips)');

  it.todo('sets receipt status to matched and itemsPromoted to true');

  it.todo('is idempotent (cannot promote twice)');
});
