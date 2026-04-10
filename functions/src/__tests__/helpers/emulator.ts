import { getFirestore } from 'firebase-admin/firestore';

export async function clearFirestore(): Promise<void> {
  const db = getFirestore();
  const collections = await db.listCollections();
  const docGroups = await Promise.all(
    collections.map((collection) => collection.listDocuments()),
  );
  const batch = db.batch();

  for (const docs of docGroups) {
    for (const doc of docs) {
      batch.delete(doc);
    }
  }

  await batch.commit();
}

export async function seedFirestore(data: {
  collection: string;
  docs: { id: string; data: Record<string, unknown> }[];
}[]): Promise<void> {
  const db = getFirestore();
  const batch = db.batch();

  for (const { collection, docs } of data) {
    for (const { data: docData, id } of docs) {
      batch.set(db.collection(collection).doc(id), docData);
    }
  }

  await batch.commit();
}

export async function assertDocExists(path: string): Promise<Record<string, unknown>> {
  const db = getFirestore();
  const doc = await db.doc(path).get();
  if (!doc.exists) {
    throw new Error(`Expected document at ${path} to exist`);
  }
  return doc.data() as Record<string, unknown>;
}

export async function assertDocNotExists(path: string): Promise<void> {
  const db = getFirestore();
  const doc = await db.doc(path).get();
  if (doc.exists) {
    throw new Error(`Expected document at ${path} to not exist`);
  }
}
