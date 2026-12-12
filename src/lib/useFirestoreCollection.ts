import { useEffect, useState, useCallback } from 'react';
import {
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  orderBy,
  limit,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';

export interface UseFirestoreCollectionOptions {
  orderField?: string;
  max?: number;
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) {
      clean[key] = value;
    }
  }
  return clean;
}

export function useFirestoreCollection<T extends { id: string }>(
  collectionName: string,
  options: UseFirestoreCollectionOptions = {}
) {
  const { orderField = 'createdAt', max = 300 } = options;
  const [items, setItems] = useState<T[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    setLoading(true);
    const q = query(
      collection(db, collectionName),
      orderBy(orderField, 'desc'),
      limit(max)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const docs: T[] = [];
        snapshot.forEach((docSnap) => {
          docs.push({ id: docSnap.id, ...docSnap.data() } as T);
        });
        setItems(docs);
        setLoading(false);
      },
      (error) => {
        setLoading(false);
        handleFirestoreError(error, OperationType.GET, collectionName);
      }
    );

    return () => unsubscribe();
  }, [collectionName, orderField, max]);

  const add = useCallback(
    async (data: Omit<T, 'id'>): Promise<string> => {
      try {
        const raw = stripUndefined(data as Record<string, unknown>);
        const payload = {
          ...raw,
          createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : Date.now(),
        };
        const docRef = await addDoc(collection(db, collectionName), payload);
        return docRef.id;
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, collectionName);
        throw error;
      }
    },
    [collectionName]
  );

  const update = useCallback(
    async (id: string, data: Partial<T>): Promise<void> => {
      try {
        const raw = stripUndefined(data as Record<string, unknown>);
        delete raw.id;
        await updateDoc(doc(db, collectionName, id), raw);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `${collectionName}/${id}`);
        throw error;
      }
    },
    [collectionName]
  );

  const remove = useCallback(
    async (id: string): Promise<void> => {
      try {
        await deleteDoc(doc(db, collectionName, id));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `${collectionName}/${id}`);
        throw error;
      }
    },
    [collectionName]
  );

  return { items, loading, add, update, remove };
}
