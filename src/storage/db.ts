// Thin IndexedDB wrapper. One database, "penny-pig", one object store per table plus "meta" for settings.
// The name is prefixed because every app on marloche.github.io shares one origin.
import { DEFAULT_SETTINGS, TABLES, emptyData, type Data, type Settings, type TableName } from '../logic/types';

const DB_NAME = 'penny-pig';
const DB_VERSION = 1;
const META = 'meta';

let opening: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  opening ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const t of TABLES) if (!db.objectStoreNames.contains(t)) db.createObjectStore(t, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(META)) db.createObjectStore(META, { keyPath: 'key' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return opening;
}

const finished = (tx: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('Write was cancelled'));
  });

const request = <T>(req: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

export async function loadAll(): Promise<Data> {
  const db = await open();
  const tx = db.transaction([...TABLES, META], 'readonly');
  const data = emptyData();
  await Promise.all(
    TABLES.map(async (t) => {
      (data as unknown as Record<string, unknown[]>)[t] = await request(tx.objectStore(t).getAll());
    }),
  );
  const meta = (await request(tx.objectStore(META).get('settings'))) as { value?: Partial<Settings> } | undefined;
  data.settings = { ...DEFAULT_SETTINGS, ...(meta?.value ?? {}) };
  return data;
}

export interface Write {
  put: Partial<Record<TableName, { id: string }[]>>;
  del: Partial<Record<TableName, string[]>>;
  settings?: Settings;
}

/** Applies puts, deletes and settings in one transaction: all of it lands, or none of it. */
export async function write(w: Write): Promise<void> {
  const tables = TABLES.filter((t) => (w.put[t]?.length ?? 0) + (w.del[t]?.length ?? 0) > 0);
  const stores = w.settings ? [...tables, META] : tables;
  if (!stores.length) return;
  const db = await open();
  const tx = db.transaction(stores, 'readwrite');
  for (const t of tables) {
    const store = tx.objectStore(t);
    for (const r of w.put[t] ?? []) store.put(r);
    for (const id of w.del[t] ?? []) store.delete(id);
  }
  if (w.settings) tx.objectStore(META).put({ key: 'settings', value: w.settings });
  await finished(tx);
}

/** Wipes every table and writes `data` instead (import, demo, erase). */
export async function replaceAll(data: Data): Promise<void> {
  const db = await open();
  const tx = db.transaction([...TABLES, META], 'readwrite');
  for (const t of TABLES) {
    const store = tx.objectStore(t);
    store.clear();
    for (const r of data[t]) store.put(r);
  }
  tx.objectStore(META).put({ key: 'settings', value: data.settings });
  await finished(tx);
}
