import { FieldValue, type DocumentReference, type WriteBatch } from 'firebase-admin/firestore';
import * as logger from 'firebase-functions/logger';
import { v4 } from 'uuid';

import { AppError } from '@src/api/errors.js';
import { db } from '@src/config/firebase.js';
import { createConverter } from '@src/converters/index.js';
import {
  budgetDoc,
  categoryDoc,
  type Category,
  type CategoryTreeNode,
  type CreateCategoryRequest,
  itemDoc,
  transactionDoc,
  type UpdateCategoryRequest,
} from '@src/schemas/index.js';

const BATCH_LIMIT = 500;
const IN_QUERY_LIMIT = 30;

function depthForCategoryPath(path: string[], parentId: string | null): number {
  if (parentId === null) {
    return 0;
  }
  return path.length;
}

const budgetConverter = createConverter(budgetDoc);
const categoryConverter = createConverter(categoryDoc);
const itemConverter = createConverter(itemDoc);
const transactionConverter = createConverter(transactionDoc);

function budgetsCollection(userId: string) {
  return db.collection('users').doc(userId).collection('budgets');
}

function categoriesCollection(userId: string) {
  return db.collection('users').doc(userId).collection('categories');
}

function itemsCollection(userId: string) {
  return db.collection('users').doc(userId).collection('items');
}

function transactionsCollection(userId: string) {
  return db.collection('users').doc(userId).collection('transactions');
}

function chunkIds<T>(ids: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < ids.length; i += size) {
    chunks.push(ids.slice(i, i + size));
  }
  return chunks;
}

async function fetchCategoriesForUser(userId: string): Promise<Category[]> {
  const snap = await categoriesCollection(userId).withConverter(categoryConverter).get();
  return snap.docs.map((docSnap) => docSnap.data() as Category);
}

function categoryMapById(categories: Category[]): Map<string, Category> {
  return new Map(categories.map((cat) => [cat.id, cat]));
}

function subtreeIdsIncludingRoot(rootId: string, categories: Category[]): Set<string> {
  const ids = new Set<string>();
  const queue = [rootId];
  while (queue.length > 0) {
    const id = queue.shift();
    if (id === undefined || ids.has(id)) {
      continue;
    }
    ids.add(id);
    for (const cat of categories) {
      if (cat.parentId === id) {
        queue.push(cat.id);
      }
    }
  }
  return ids;
}

function subtreeSortedShallowToDeep(rootId: string, categories: Category[]): Category[] {
  const ids = subtreeIdsIncludingRoot(rootId, categories);
  return categories.filter((cat) => ids.has(cat.id)).sort((a, b) => a.path.length - b.path.length);
}

function isDescendantOf(
  candidateId: string,
  ancestorId: string,
  byId: Map<string, Category>,
): boolean {
  let current: Category | undefined = byId.get(candidateId);
  const guard = new Set<string>();
  while (current !== undefined) {
    if (current.id === ancestorId) {
      return true;
    }
    if (current.parentId === null) {
      return false;
    }
    if (guard.has(current.id)) {
      return false;
    }
    guard.add(current.id);
    current = byId.get(current.parentId);
  }
  return false;
}

async function countTransactionsForCategoryUncategorized(userId: string, categoryId: string): Promise<number> {
  const snap = await transactionsCollection(userId)
    .where('categoryId', '==', categoryId)
    .where('itemCount', '==', 0)
    .count()
    .get();
  return snap.data().count;
}

async function countItemsForCategory(userId: string, categoryId: string): Promise<number> {
  const snap = await itemsCollection(userId).where('categoryId', '==', categoryId).count().get();
  return snap.data().count;
}

async function hasBudgetForCategory(userId: string, categoryId: string): Promise<boolean> {
  const snap = await budgetsCollection(userId)
    .where('categoryId', '==', categoryId)
    .limit(1)
    .withConverter(budgetConverter)
    .get();
  return !snap.empty;
}

async function countTransactionsForSubtree(userId: string, categoryIds: string[]): Promise<number> {
  const chunks = chunkIds(categoryIds, IN_QUERY_LIMIT).filter((chunk) => chunk.length > 0);
  const col = transactionsCollection(userId);
  const snaps = await Promise.all(
    chunks.map((chunk) => col.where('categoryId', 'in', chunk).count().get()),
  );
  return snaps.reduce((sum, snap) => sum + snap.data().count, 0);
}

async function countItemsForSubtree(userId: string, categoryIds: string[]): Promise<number> {
  const chunks = chunkIds(categoryIds, IN_QUERY_LIMIT).filter((chunk) => chunk.length > 0);
  const col = itemsCollection(userId);
  const snaps = await Promise.all(
    chunks.map((chunk) => col.where('categoryId', 'in', chunk).count().get()),
  );
  return snaps.reduce((sum, snap) => sum + snap.data().count, 0);
}

async function countBudgetsForSubtree(userId: string, categoryIds: string[]): Promise<number> {
  const chunks = chunkIds(categoryIds, IN_QUERY_LIMIT).filter((chunk) => chunk.length > 0);
  const col = budgetsCollection(userId);
  const snaps = await Promise.all(
    chunks.map((chunk) => col.where('categoryId', 'in', chunk).count().get()),
  );
  return snaps.reduce((sum, snap) => sum + snap.data().count, 0);
}

type CategoryWithUsage = Category & {
  childCount: number;
  hasBudget: boolean;
  itemCount: number;
  transactionCount: number;
};

async function attachUsageStats(userId: string, category: Category): Promise<CategoryWithUsage> {
  const [hasBudget, itemCount, transactionCount] = await Promise.all([
    hasBudgetForCategory(userId, category.id),
    countItemsForCategory(userId, category.id),
    countTransactionsForCategoryUncategorized(userId, category.id),
  ]);
  return {
    ...category,
    childCount: 0,
    hasBudget,
    itemCount,
    transactionCount,
  };
}

function buildNamePathForCategoryId(
  categoryId: string,
  byId: Map<string, Category>,
): string[] {
  const cat = byId.get(categoryId);
  if (cat === undefined) {
    return [];
  }
  return cat.path.map((pathId) => byId.get(pathId)?.name ?? 'Unknown');
}

async function commitBatches(mutators: ((batch: WriteBatch) => void)[]): Promise<void> {
  let offset = 0;
  while (offset < mutators.length) {
    const batch = db.batch();
    const end = Math.min(offset + BATCH_LIMIT, mutators.length);
    for (let idx = offset; idx < end; idx += 1) {
      mutators[idx](batch);
    }
    // Firestore requires sequential commits when chaining >500 writes.
    // eslint-disable-next-line no-await-in-loop -- batch commits must run in order
    await batch.commit();
    offset = end;
  }
}

async function queryItemsByCategoryIds(
  userId: string,
  categoryIds: string[],
): Promise<{ categoryId: string | null; id: string; ref: DocumentReference }[]> {
  const col = itemsCollection(userId);
  const chunks = chunkIds(categoryIds, IN_QUERY_LIMIT).filter((chunk) => chunk.length > 0);
  const snaps = await Promise.all(
    chunks.map((chunk) => col.where('categoryId', 'in', chunk).withConverter(itemConverter).get()),
  );
  const results: { categoryId: string | null; id: string; ref: DocumentReference }[] = [];
  for (const snap of snaps) {
    for (const doc of snap.docs) {
      const data = doc.data();
      results.push({
        categoryId: data.categoryId ?? null,
        id: doc.id,
        ref: doc.ref,
      });
    }
  }
  return results;
}

async function queryTransactionsByCategoryIds(
  userId: string,
  categoryIds: string[],
): Promise<{ categoryId: string | null; id: string; ref: DocumentReference }[]> {
  const col = transactionsCollection(userId);
  const chunks = chunkIds(categoryIds, IN_QUERY_LIMIT).filter((chunk) => chunk.length > 0);
  const snaps = await Promise.all(
    chunks.map((chunk) =>
      col.where('categoryId', 'in', chunk).withConverter(transactionConverter).get(),
    ),
  );
  const results: { categoryId: string | null; id: string; ref: DocumentReference }[] = [];
  for (const snap of snaps) {
    for (const doc of snap.docs) {
      const data = doc.data();
      results.push({
        categoryId: data.categoryId ?? null,
        id: doc.id,
        ref: doc.ref,
      });
    }
  }
  return results;
}

export async function createCategory({
  data,
  userId,
}: {
  data: CreateCategoryRequest;
  userId: string;
}): Promise<Category> {
  const newId = v4();
  const parentId = data.parentId ?? null;
  let path: string[];
  let depth: number;

  if (parentId !== null) {
    const parentRef = categoriesCollection(userId).doc(parentId).withConverter(categoryConverter);
    const parentSnap = await parentRef.get();
    if (!parentSnap.exists) {
      throw AppError.notFound('Parent category not found');
    }
    const parent = parentSnap.data()!;
    path = [...parent.path, newId];
    depth = depthForCategoryPath(path, parentId);
  } else {
    path = [newId];
    depth = depthForCategoryPath(path, null);
  }

  const ref = categoriesCollection(userId).doc(newId);
  await ref.set({
    createdAt: FieldValue.serverTimestamp(),
    depth,
    name: data.name,
    parentId,
    path,
    updatedAt: FieldValue.serverTimestamp(),
    userId,
  });

  const createdSnap = await ref.withConverter(categoryConverter).get();
  const created = createdSnap.data();
  if (created === undefined) {
    throw AppError.internal('Failed to load category after create');
  }
  return created as Category;
}

export async function getCategoriesForSuggestionPrompt(userId: string): Promise<{
  byId: Map<string, Category>;
  forGemini: { id: string; name: string; path: string; pathIds: string[]; pathNames: string[] }[];
}> {
  const categories = await fetchCategoriesForUser(userId);
  const byId = categoryMapById(categories);
  const forGemini = categories.map((cat) => ({
    id: cat.id,
    name: cat.name,
    path: cat.path.map((pathId) => byId.get(pathId)?.name ?? '?').join(' > '),
    pathIds: cat.path,
    pathNames: cat.path.map((pathId) => byId.get(pathId)?.name ?? '?'),
  }));
  return { byId, forGemini };
}

export async function getCategories({ userId }: { userId: string }): Promise<CategoryTreeNode[]> {
  const categories = await fetchCategoriesForUser(userId);
  if (categories.length === 0) {
    return [];
  }

  const usageList = await Promise.all(categories.map((cat) => attachUsageStats(userId, cat)));

  const childrenByParent = new Map<string | null, CategoryWithUsage[]>();
  for (const cat of usageList) {
    const key = cat.parentId;
    const list = childrenByParent.get(key) ?? [];
    list.push(cat);
    childrenByParent.set(key, list);
  }

  const buildNode = (cat: CategoryWithUsage): CategoryTreeNode => {
    const rawChildren = childrenByParent.get(cat.id) ?? [];
    const children = rawChildren.map((child) => buildNode(child));
    return {
      ...cat,
      childCount: children.length,
      children,
    };
  };

  const roots = (childrenByParent.get(null) ?? []).map((rootCat) => buildNode(rootCat));
  return roots;
}

export async function getCategoryById({
  categoryId,
  userId,
}: {
  categoryId: string;
  userId: string;
}): Promise<{
  ancestors: CategoryWithUsage[];
  category: CategoryWithUsage;
  children: CategoryWithUsage[];
}> {
  const ref = categoriesCollection(userId).doc(categoryId).withConverter(categoryConverter);
  const snap = await ref.get();
  if (!snap.exists) {
    throw AppError.notFound('Category not found');
  }
  const category = snap.data()!;

  const all = await fetchCategoriesForUser(userId);
  const byId = categoryMapById(all);

  const ancestorIds = category.path.slice(0, -1);
  const ancestors = await Promise.all(
    ancestorIds.map(async (ancestorId) => {
      const ancestor = byId.get(ancestorId);
      if (ancestor === undefined) {
        logger.warn('category.service.getCategoryById.missing_ancestor', {
          ancestorId,
          categoryId,
          userId,
        });
        throw AppError.internal('Category path references a missing ancestor');
      }
      return attachUsageStats(userId, ancestor);
    }),
  );

  const childrenRaw = all.filter((cat) => cat.parentId === categoryId);
  const children = await Promise.all(
    childrenRaw.map((child) => attachUsageStats(userId, child)),
  );

  const withStats = await attachUsageStats(userId, category as Category);
  const childCount = children.length;

  return {
    ancestors,
    category: { ...withStats, childCount },
    children,
  };
}

export async function updateCategory({
  categoryId,
  data,
  userId,
}: {
  categoryId: string;
  data: UpdateCategoryRequest;
  userId: string;
}): Promise<Category> {
  const ref = categoriesCollection(userId).doc(categoryId).withConverter(categoryConverter);
  const snap = await ref.get();
  if (!snap.exists) {
    throw AppError.notFound('Category not found');
  }
  const current = snap.data()!;

  const hasNameUpdate = data.name !== undefined;
  const hasParentUpdate = data.parentId !== undefined;
  const nextName = data.name ?? current.name;
  const nextParentId: string | null =
    data.parentId !== undefined ? (data.parentId ?? null) : (current.parentId ?? null);

  if (hasParentUpdate && nextParentId !== null) {
    if (nextParentId === categoryId) {
      throw AppError.badRequest('Category cannot be its own parent');
    }
    const parentRef = categoriesCollection(userId).doc(nextParentId).withConverter(categoryConverter);
    const parentSnap = await parentRef.get();
    if (!parentSnap.exists) {
      throw AppError.notFound('Parent category not found');
    }
  }

  const allCategories = await fetchCategoriesForUser(userId);
  const byId = categoryMapById(allCategories);

  const isReparent = hasParentUpdate && nextParentId !== current.parentId;

  if (isReparent && nextParentId !== null) {
    if (isDescendantOf(nextParentId, categoryId, byId)) {
      throw AppError.badRequest('Cannot move a category under one of its descendants');
    }
  }

  const subtree = subtreeSortedShallowToDeep(categoryId, allCategories);
  const subtreeIdSet = subtreeIdsIncludingRoot(categoryId, allCategories);

  const newPathsById = new Map<string, string[]>();
  if (isReparent) {
    for (const cat of subtree) {
      if (cat.id === categoryId) {
        if (nextParentId === null) {
          newPathsById.set(cat.id, [cat.id]);
        } else {
          const parentCat = byId.get(nextParentId);
          if (parentCat === undefined) {
            throw AppError.notFound('Parent category not found');
          }
          newPathsById.set(cat.id, [...parentCat.path, cat.id]);
        }
      } else {
        const parentIdForCat = cat.parentId;
        if (parentIdForCat === null) {
          throw AppError.internal('Invalid category tree: missing parent');
        }
        const parentNewPath = newPathsById.get(parentIdForCat) ?? byId.get(parentIdForCat)?.path;
        if (parentNewPath === undefined) {
          throw AppError.internal('Invalid category tree while reparenting');
        }
        newPathsById.set(cat.id, [...parentNewPath, cat.id]);
      }
    }
  }

  const patchedById = new Map<string, Category>(
    allCategories.map((cat) => [cat.id, { ...cat }]),
  );
  const patchedRoot = patchedById.get(categoryId);
  if (patchedRoot === undefined) {
    throw AppError.internal('Category missing from collection');
  }
  if (hasNameUpdate) {
    patchedRoot.name = nextName;
  }
  if (isReparent) {
    for (const [id, pathIds] of newPathsById) {
      const node = patchedById.get(id);
      if (node !== undefined) {
        const nextParentForNode: string | null =
          id === categoryId ? nextParentId : (node.parentId ?? null);
        node.depth = depthForCategoryPath(pathIds, nextParentForNode);
        node.parentId = nextParentForNode;
        node.path = pathIds;
      }
    }
    patchedRoot.parentId = nextParentId ?? null;
  }

  const shouldRefreshCategoryPaths = isReparent || hasNameUpdate;
  const txMutations: ((batch: WriteBatch) => void)[] = [];
  const itemMutations: ((batch: WriteBatch) => void)[] = [];

  if (shouldRefreshCategoryPaths) {
    const subtreeIds = [...subtreeIdSet];
    const [txHits, itemHits] = await Promise.all([
      queryTransactionsByCategoryIds(userId, subtreeIds),
      queryItemsByCategoryIds(userId, subtreeIds),
    ]);

    for (const row of txHits) {
      if (row.categoryId === null) {
        continue;
      }
      const namePath = buildNamePathForCategoryId(row.categoryId, patchedById);
      txMutations.push((batch) => {
        batch.update(row.ref, { categoryPath: namePath, updatedAt: FieldValue.serverTimestamp() });
      });
    }
    for (const row of itemHits) {
      if (row.categoryId === null) {
        continue;
      }
      const namePath = buildNamePathForCategoryId(row.categoryId, patchedById);
      itemMutations.push((batch) => {
        batch.update(row.ref, { categoryPath: namePath, updatedAt: FieldValue.serverTimestamp() });
      });
    }
  }

  const categoryMutations: ((batch: WriteBatch) => void)[] = [];

  if (isReparent) {
    for (const cat of subtree) {
      const pathIds = newPathsById.get(cat.id);
      if (pathIds === undefined) {
        continue;
      }
      const parentIdForWrite: string | null =
        cat.id === categoryId ? nextParentId : (cat.parentId ?? null);
      const depth = depthForCategoryPath(pathIds, parentIdForWrite);
      const nameForWrite = cat.id === categoryId ? nextName : cat.name;
      const catRef = categoriesCollection(userId).doc(cat.id);
      categoryMutations.push((batch) => {
        batch.update(catRef, {
          depth,
          name: nameForWrite,
          parentId: parentIdForWrite,
          path: pathIds,
          updatedAt: FieldValue.serverTimestamp(),
        });
      });
    }
  } else if (hasNameUpdate) {
    categoryMutations.push((batch) => {
      batch.update(ref, { name: nextName, updatedAt: FieldValue.serverTimestamp() });
    });
  } else {
    categoryMutations.push((batch) => {
      batch.update(ref, { updatedAt: FieldValue.serverTimestamp() });
    });
  }

  await commitBatches([...categoryMutations, ...txMutations, ...itemMutations]);

  const updatedSnap = await ref.get();
  const updated = updatedSnap.data();
  if (updated === undefined) {
    throw AppError.internal('Failed to load category after update');
  }
  return updated as Category;
}

export async function deleteCategory({
  categoryId,
  userId,
}: {
  categoryId: string;
  userId: string;
}): Promise<void> {
  const ref = categoriesCollection(userId).doc(categoryId).withConverter(categoryConverter);
  const snap = await ref.get();
  if (!snap.exists) {
    throw AppError.notFound('Category not found');
  }

  const all = await fetchCategoriesForUser(userId);
  const ids = [...subtreeIdsIncludingRoot(categoryId, all)];

  const [budgetCount, itemCount, transactionCount] = await Promise.all([
    countBudgetsForSubtree(userId, ids),
    countItemsForSubtree(userId, ids),
    countTransactionsForSubtree(userId, ids),
  ]);

  if (transactionCount > 0 || itemCount > 0 || budgetCount > 0) {
    throw AppError.conflict('Cannot delete category while it is still in use', {
      budgetCount,
      itemCount,
      transactionCount,
    });
  }

  const batchDeletes: ((batch: WriteBatch) => void)[] = ids.map((id) => (batch) => {
    batch.delete(categoriesCollection(userId).doc(id));
  });
  await commitBatches(batchDeletes);
}

export async function getCategoryPath({
  categoryId,
  userId,
}: {
  categoryId: string;
  userId: string;
}): Promise<string[]> {
  const ref = categoriesCollection(userId).doc(categoryId).withConverter(categoryConverter);
  const snap = await ref.get();
  if (!snap.exists) {
    throw AppError.notFound('Category not found');
  }
  const cat = snap.data()!;
  const snaps = await Promise.all(
    cat.path.map((pathId) =>
      categoriesCollection(userId).doc(pathId).withConverter(categoryConverter).get(),
    ),
  );
  return snaps.map((docSnap, index) => {
    const pathId = cat.path[index];
    const name = docSnap.data()?.name;
    if (name === undefined) {
      logger.warn('category.service.getCategoryPath.missing_segment', { pathId, userId });
      return 'Unknown';
    }
    return name;
  });
}
