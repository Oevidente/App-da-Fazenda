import { doc, setDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';

function stripUndefined(obj: Record<string, unknown>): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) {
      clean[key] = value;
    }
  }
  return clean;
}

export async function migrateLocalKey(localKey: string, collectionName: string): Promise<void> {
  if (typeof window === 'undefined') return;

  const migratedFlagKey = `agro_migrated_${localKey}`;
  if (localStorage.getItem(migratedFlagKey)) {
    return;
  }

  const raw = localStorage.getItem(localKey);
  if (!raw) {
    return;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    console.error(`Erro ao interpretar ${localKey} para migração:`, err);
    return;
  }

  if (!Array.isArray(parsed)) {
    return;
  }

  try {
    const baseTime = Date.now();
    for (let index = 0; index < parsed.length; index++) {
      const entry = parsed[index];
      if (!entry || typeof entry !== 'object') continue;

      const record = entry as Record<string, unknown>;
      const docId =
        record.id !== undefined && record.id !== null && String(record.id).trim() !== ''
          ? String(record.id).trim()
          : `${localKey}_${index}_${baseTime}`;

      const clean = stripUndefined(record);
      delete clean.id;

      const payload = {
        ...clean,
        createdAt: typeof clean.createdAt === 'number' ? clean.createdAt : baseTime - index,
      };

      await setDoc(doc(db, collectionName, docId), payload, { merge: true });
    }

    localStorage.setItem(migratedFlagKey, '1');
    localStorage.setItem(`agro_backup_${localKey}`, raw);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, collectionName);
  }
}
