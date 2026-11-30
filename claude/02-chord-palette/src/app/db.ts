/**
 * 02's own local storage. Database `wild-composer-claude-02` (never opens 01's
 * database or any other one). Stores: works and private swatches. Settings in
 * localStorage under its own key.
 */
import type { Project } from '@core/domain/types';

const DB = 'wild-composer-claude-02';
const DB_VERSION = 1;
const WORKS = 'projects';
const SWATCHES = 'swatches';
const SETTINGS = 'wild-composer-claude-02:settings';

export interface WorkRecord {
  key: string;
  title: string;
  updatedAt: number;
  regionCount: number;
  project: Project;
}

/**
 * A private swatch: an exact snapshot that never depends on the work it came from.
 * - `template`: intervals above a root, follows wherever it is placed.
 * - `fixed`: the exact pitches (upper + bass), placed as they are.
 */
export interface PrivateSwatch {
  id: string;
  name: string;
  color: string;
  tags: string[];
  mode: 'template' | 'fixed';
  intervals: number[];
  root: number;
  upper: number[];
  bass: number | null;
  createdAt: number;
  source?: { title: string; swatch?: string; at: number };
  version: 1;
}

let dbp: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('此瀏覽器無法使用本機儲存（IndexedDB）')); return; }
    const req = indexedDB.open(DB, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(WORKS)) db.createObjectStore(WORKS, { keyPath: 'key' }).createIndex('updatedAt', 'updatedAt');
      if (!db.objectStoreNames.contains(SWATCHES)) db.createObjectStore(SWATCHES, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('無法開啟本機儲存'));
    req.onblocked = () => reject(new Error('本機儲存被其他分頁占用'));
  });
  dbp.catch(() => { dbp = null; });
  return dbp;
}

function tx<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T> {
  return open().then((db) => new Promise<T>((resolve, reject) => {
    const t = db.transaction(store, mode);
    const s = t.objectStore(store);
    const r = fn(s);
    let result: T;
    if (r) r.onsuccess = () => { result = r.result; };
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error ?? new Error('儲存失敗'));
    t.onabort = () => reject(t.error ?? new Error('儲存被中止（可能是空間不足）'));
  }));
}

export async function saveWork(key: string, p: Project, regionCount: number): Promise<void> {
  const rec: WorkRecord = { key, title: p.title, updatedAt: Date.now(), regionCount, project: p };
  await tx(WORKS, 'readwrite', (s) => s.put(rec));
}
export async function loadWork(key: string): Promise<Project | null> {
  const rec = await tx<WorkRecord | undefined>(WORKS, 'readonly', (s) => s.get(key));
  return rec?.project ?? null;
}
export async function listWorks(): Promise<Array<Omit<WorkRecord, 'project'>>> {
  const all = await tx<WorkRecord[]>(WORKS, 'readonly', (s) => s.getAll());
  return all.map(({ key, title, updatedAt, regionCount }) => ({ key, title, updatedAt, regionCount })).sort((a, b) => b.updatedAt - a.updatedAt);
}
export async function deleteWork(key: string): Promise<void> {
  await tx(WORKS, 'readwrite', (s) => s.delete(key));
}

export async function listSwatches(): Promise<PrivateSwatch[]> {
  const all = await tx<PrivateSwatch[]>(SWATCHES, 'readonly', (s) => s.getAll());
  return all.sort((a, b) => b.createdAt - a.createdAt);
}
export async function saveSwatch(sw: PrivateSwatch): Promise<void> {
  await tx(SWATCHES, 'readwrite', (s) => s.put(sw));
}
export async function deleteSwatch(id: string): Promise<void> {
  await tx(SWATCHES, 'readwrite', (s) => s.delete(id));
}

export interface Settings {
  lastWorkKey?: string;
  master?: number;
  metronome?: boolean;
  metronomeVolume?: number;
  metronomeSound?: string;
  showTheory?: boolean;
  wizardSeen?: boolean;
}
export function loadSettings(): Settings {
  try { const raw = localStorage.getItem(SETTINGS); return raw ? (JSON.parse(raw) as Settings) : {}; } catch { return {}; }
}
export function saveSettings(s: Settings): void {
  try { localStorage.setItem(SETTINGS, JSON.stringify(s)); } catch { /* convenience only */ }
}
