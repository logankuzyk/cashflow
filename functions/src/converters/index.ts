import {
  type DocumentData,
  type FirestoreDataConverter,
  type QueryDocumentSnapshot,
  Timestamp,
} from 'firebase-admin/firestore';
import { type z } from 'zod';

function convertTimestamps(data: DocumentData): DocumentData {
  const converted: DocumentData = {};

  for (const [key, value] of Object.entries(data)) {
    if (value instanceof Timestamp) {
      converted[key] = value.toDate();
    } else if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      converted[key] = convertTimestamps(value as DocumentData);
    } else if (Array.isArray(value)) {
      converted[key] = value.map((item: unknown) =>
        item instanceof Timestamp
          ? item.toDate()
          : item !== null && typeof item === 'object'
            ? convertTimestamps(item as DocumentData)
            : item,
      );
    } else {
      // Primitives pass through; DocumentData values are loosely typed by Firestore.
      // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment -- DocumentData leaf
      converted[key] = value;
    }
  }

  return converted;
}

export function createConverter<S extends z.ZodTypeAny>(schema: S): FirestoreDataConverter<z.output<S>> {
  return {
    fromFirestore(snapshot: QueryDocumentSnapshot): z.output<S> {
      const raw = snapshot.data();
      const withId = { ...convertTimestamps(raw), id: snapshot.id };
      return schema.parse(withId) as z.output<S>;
    },

    toFirestore(data: z.output<S>): DocumentData {
      const { id: _id, ...rest } = data as DocumentData & { id?: string };
      return rest;
    },
  };
}
