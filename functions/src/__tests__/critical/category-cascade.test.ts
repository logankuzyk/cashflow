import { describe, it } from 'vitest';

/**
 * Category cascade operations (category.service.ts updateCategory / deleteCategory):
 *
 * When a category is re-parented:
 *   1. The `path` array for the category and all descendants is recomputed.
 *   2. The `categoryPath` (human-readable name path) on all transactions
 *      referencing any moved category is updated.
 *   3. The `categoryPath` on all items referencing any moved category is updated.
 *
 * When a category is deleted:
 *   4. Deletion is blocked if any transactions reference the category (or descendants).
 *   5. Deletion is blocked if any items reference the category (or descendants).
 *   6. Deletion is blocked if any budgets reference the category (or descendants).
 *
 * All tests require Firestore emulators because they involve multi-collection
 * batch writes and cross-document queries.
 */

describe('Category Cascade', () => {
  it.todo('updates path for all descendants when re-parenting');

  it.todo('updates categoryPath on transactions referencing moved category');

  it.todo('updates categoryPath on items referencing moved category');

  it.todo('prevents deletion when transactions reference the category');

  it.todo('prevents deletion when items reference the category');

  it.todo('prevents deletion when budgets reference the category');
});
