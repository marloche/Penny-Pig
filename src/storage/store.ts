// In-memory copy of all data, kept in step with IndexedDB. Every change returns its exact inverse,
// which is what the Undo toast applies.
import { useSyncExternalStore } from 'react';
import { TABLES, emptyData, type Data, type Settings, type TableName, type Tables } from '../logic/types';
import { loadAll, replaceAll, write } from './db';

export interface Change {
  put?: { [K in TableName]?: Tables[K] };
  del?: { [K in TableName]?: string[] };
  settings?: Partial<Settings>;
}

type Listener = () => void;

class Store {
  data: Data = emptyData();
  ready = false;
  /** Set when the phone refused to save; shown in Settings. */
  error: string | null = null;
  private listeners = new Set<Listener>();
  private queue: Promise<void> = Promise.resolve();

  subscribe = (l: Listener) => {
    this.listeners.add(l);
    return () => void this.listeners.delete(l);
  };
  getSnapshot = () => this.data;
  private emit() {
    for (const l of this.listeners) l();
  }

  async init() {
    try {
      this.data = await loadAll();
    } catch {
      this.error = 'This browser would not open storage. Changes will be lost when the app closes.';
    }
    this.ready = true;
    this.emit();
  }

  private persist(job: () => Promise<void>) {
    this.queue = this.queue.then(job).catch(() => {
      this.error = 'Could not save the last change. Export a backup to be safe.';
      this.emit();
    });
  }

  /** Applies a change and returns the change that undoes it. */
  apply(change: Change): Change {
    const inverse: Change = { put: {}, del: {} };
    const next: Data = { ...this.data };
    const put: Record<string, { id: string }[]> = {};
    const del: Record<string, string[]> = {};
    for (const t of TABLES) {
      const puts = (change.put?.[t] ?? []) as { id: string }[];
      const dels = change.del?.[t] ?? [];
      if (!puts.length && !dels.length) continue;
      const byId = new Map((this.data[t] as { id: string }[]).map((r) => [r.id, r]));
      const invPut: { id: string }[] = [];
      const invDel: string[] = [];
      for (const r of puts) {
        const old = byId.get(r.id);
        if (old) invPut.push(old);
        else invDel.push(r.id);
        byId.set(r.id, r);
      }
      for (const id of dels) {
        const old = byId.get(id);
        if (!old) continue;
        invPut.push(old);
        byId.delete(id);
      }
      (next as unknown as Record<string, unknown>)[t] = [...byId.values()];
      (inverse.put as Record<string, unknown>)[t] = invPut;
      (inverse.del as Record<string, unknown>)[t] = invDel;
      put[t] = puts;
      del[t] = dels;
    }
    if (change.settings) {
      const old: Partial<Settings> = {};
      for (const k of Object.keys(change.settings) as (keyof Settings)[]) (old as Record<string, unknown>)[k] = this.data.settings[k];
      inverse.settings = old;
      next.settings = { ...this.data.settings, ...change.settings };
    }
    this.data = next;
    this.emit();
    const settings = change.settings ? next.settings : undefined;
    this.persist(() => write({ put, del, settings }));
    return inverse;
  }

  /** Replaces everything (setup, demo, import, erase). Not undoable. */
  replace(data: Data) {
    this.data = data;
    this.emit();
    this.persist(() => replaceAll(data));
  }
}

export const store = new Store();
export const useData = () => useSyncExternalStore(store.subscribe, store.getSnapshot);
export const newId = () => crypto.randomUUID();

/** Asks the browser not to clear our storage when space runs low. Safe to call often. */
export async function askToKeepStorage(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}
