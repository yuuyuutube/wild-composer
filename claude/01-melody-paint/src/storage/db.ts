/**
 * Local projects in IndexedDB. Own namespace (`wild-composer-claude-01`);
 * never opens or scans other databases. Settings live in localStorage separately.
 */
import type { Project } from '../domain/types';

const DB = 'wild-composer-claude-01';
const STORE = 'projects';
const SETTINGS = 'wild-composer-claude-01:settings';

/** `key` is the local record key; it is NOT the WMF asset id (imports keep their id). */
export interface ProjectRecord {
  key: string;
  title: string;
  updatedAt: number;
  noteCount: number;
  project: Project;
}

let dbp: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('此瀏覽器無法使用本機儲存（IndexedDB）')); return; }
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'key' }).createIndex('updatedAt', 'updatedAt');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('無法開啟本機儲存'));
    req.onblocked = () => reject(new Error('本機儲存被其他分頁占用'));
  });
  dbp.catch(() => { dbp = null; });
  return dbp;
}

function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T> {
  return open().then((db) => new Promise<T>((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const s = t.objectStore(STORE);
    const r = fn(s);
    let result: T;
    if (r) r.onsuccess = () => { result = r.result; };
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error ?? new Error('儲存失敗'));
    t.onabort = () => reject(t.error ?? new Error('儲存被中止（可能是空間不足）'));
  }));
}

export async function saveProject(key: string, p: Project): Promise<void> {
  const rec: ProjectRecord = { key, title: p.title, updatedAt: Date.now(), noteCount: p.notes.length, project: p };
  await tx('readwrite', (s) => s.put(rec));
}

export async function loadProject(key: string): Promise<Project | null> {
  const rec = await tx<ProjectRecord | undefined>('readonly', (s) => s.get(key));
  return rec?.project ?? null;
}

export async function listProjects(): Promise<Array<Omit<ProjectRecord, 'project'>>> {
  const all = await tx<ProjectRecord[]>('readonly', (s) => s.getAll());
  return all
    .map(({ key, title, updatedAt, noteCount }) => ({ key, title, updatedAt, noteCount }))
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function deleteProject(key: string): Promise<void> {
  await tx('readwrite', (s) => s.delete(key));
}

export interface Settings {
  lastProjectKey?: string;
  master?: number;
  portable?: boolean;
  showStrokes?: boolean;
  auditionAfterDraw?: boolean;
  livePreview?: boolean;
  showBpm?: boolean;
  metronome?: boolean;
  metronomeVolume?: number;
  brushParams?: Record<string, Record<string, number>>;
  brush?: string;
  layer?: boolean;
  hintDismissed?: boolean;
  proScale?: boolean;
}

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS);
    return raw ? (JSON.parse(raw) as Settings) : {};
  } catch {
    return {};
  }
}

export function saveSettings(s: Settings): void {
  try { localStorage.setItem(SETTINGS, JSON.stringify(s)); } catch { /* settings are a convenience */ }
}
