export interface OfflineMutation {
  id: string;
  userId: string;
  method: 'POST' | 'PATCH' | 'DELETE';
  path: string;
  body?: Record<string, unknown>;
  updatedAt: string;
}

const DB_NAME = 'rewind-offline-db';
const STORE_NAME = 'mutation_queue';
const DB_VERSION = 2;

function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function enqueueOfflineMutation(
  mutation: Omit<OfflineMutation, 'id' | 'updatedAt' | 'userId'>,
  userId?: string | null
): Promise<void> {
  if (!userId) return;
  try {
    const db = await openOfflineDb();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const id =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `mut-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const entry: OfflineMutation = {
      ...mutation,
      id,
      userId,
      updatedAt: new Date().toISOString(),
    };
    store.put(entry);
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore if browser blocks IndexedDB in restricted contexts
  }
}

export async function listOfflineMutations(userId?: string | null): Promise<OfflineMutation[]> {
  if (!userId) return [];
  try {
    const db = await openOfflineDb();
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.getAll();
    return await new Promise<OfflineMutation[]>((resolve, reject) => {
      req.onsuccess = () => {
        const items = ((req.result as OfflineMutation[]) || []).filter(
          (item) => item.userId === userId
        );
        items.sort((a, b) => a.updatedAt.localeCompare(b.updatedAt));
        resolve(items);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function removeOfflineMutation(id: string): Promise<void> {
  try {
    const db = await openOfflineDb();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
}

export async function clearOfflineMutations(userId?: string | null): Promise<void> {
  try {
    const db = await openOfflineDb();
    if (!userId) {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      return;
    }

    const items = await listOfflineMutations(userId);
    if (items.length === 0) return;
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    for (const item of items) {
      store.delete(item.id);
    }
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
}

export interface LegacyLocalBundle {
  pomodoroSettings?: Record<string, unknown>;
  activeTimerSession?: Record<string, unknown>;
}

const LEGACY_KEYS = ['rewind:timer-session:v1', 'rewind:timer-settings:v1'];

export function readLegacyLocalBundle(): LegacyLocalBundle | null {
  if (typeof window === 'undefined') return null;
  try {
    const rawSettings = window.localStorage.getItem('rewind:timer-settings:v1');
    const rawSession = window.localStorage.getItem('rewind:timer-session:v1');
    if (!rawSettings && !rawSession) return null;
    return {
      pomodoroSettings: rawSettings ? (JSON.parse(rawSettings) as Record<string, unknown>) : undefined,
      activeTimerSession: rawSession ? (JSON.parse(rawSession) as Record<string, unknown>) : undefined,
    };
  } catch {
    return null;
  }
}

export function clearLegacyLocalBundle(): void {
  if (typeof window === 'undefined') return;
  try {
    for (const key of LEGACY_KEYS) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore
  }
}
