/**
 * 05's own storage: database `wild-composer-claude-05`.
 *  · `gardens`  — the whole garden (family tree, worlds, journeys, wizard), one record per garden.
 *  · `projects` — WMF snapshots of collected specimens and phrase journeys, in the convention 04
 *                 already reads (`{ key, title, updatedAt, project }`), so 04 can use them directly.
 * Settings in localStorage under its own key.
 *
 * Reading the other tools' works (01 / 02 / 03 / 04) is READ-ONLY, same origin only, exactly as
 * 04 does it: a database that does not exist is never created (the open is aborted), and the
 * connection is closed right after reading.
 */
import type { Project } from '@core/domain/types';
import { parseWild } from '@core/storage/wmf';
import type { Garden } from '../engine/types';

const DB = 'wild-composer-claude-05';
const DB_VERSION = 1;
const GARDENS = 'gardens';
const PROJECTS = 'projects';
const SETTINGS = 'wild-composer-claude-05:settings';

export interface GardenRecord { key: string; title: string; updatedAt: number; revisions: number; garden: Garden }
export interface ProjectRecord { key: string; title: string; updatedAt: number; project: Project; gardenKey: string }

let dbp: Promise<IDBDatabase> | null = null;
function open(): Promise<IDBDatabase> {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('此瀏覽器無法使用本機儲存（IndexedDB）')); return; }
    const req = indexedDB.open(DB, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(GARDENS)) db.createObjectStore(GARDENS, { keyPath: 'key' });
      if (!db.objectStoreNames.contains(PROJECTS)) db.createObjectStore(PROJECTS, { keyPath: 'key' });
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

export async function saveGarden(key: string, g: Garden): Promise<void> {
  const rec: GardenRecord = { key, title: g.title, updatedAt: Date.now(), revisions: g.revisions.length, garden: g };
  await tx(GARDENS, 'readwrite', (s) => s.put(rec));
}
export async function loadGarden(key: string): Promise<Garden | null> {
  const r = await tx<GardenRecord | undefined>(GARDENS, 'readonly', (s) => s.get(key));
  return r?.garden ?? null;
}
export async function listGardens(): Promise<Array<Omit<GardenRecord, 'garden'>>> {
  const all = await tx<GardenRecord[]>(GARDENS, 'readonly', (s) => s.getAll());
  return all.map(({ garden: _g, ...rest }) => rest).sort((a, b) => b.updatedAt - a.updatedAt);
}
export async function deleteGarden(key: string): Promise<void> {
  await tx(GARDENS, 'readwrite', (s) => s.delete(key));
  const all = await tx<ProjectRecord[]>(PROJECTS, 'readonly', (s) => s.getAll());
  for (const r of all) if (r.gardenKey === key) await tx(PROJECTS, 'readwrite', (s) => s.delete(r.key));
}

/** Replace this garden's published WMF snapshots (what 04 sees) with `recs`. */
export async function syncProjects(gardenKey: string, recs: ProjectRecord[]): Promise<void> {
  const all = await tx<ProjectRecord[]>(PROJECTS, 'readonly', (s) => s.getAll());
  const keep = new Set(recs.map((r) => r.key));
  for (const r of all) if (r.gardenKey === gardenKey && !keep.has(r.key)) await tx(PROJECTS, 'readwrite', (s) => s.delete(r.key));
  const old = new Map(all.map((r) => [r.key, r]));
  for (const r of recs) {
    const o = old.get(r.key);
    if (o && o.title === r.title && JSON.stringify(o.project) === JSON.stringify(r.project)) continue;
    await tx(PROJECTS, 'readwrite', (s) => s.put(r));
  }
}

export interface Settings { lastGarden?: string; portable?: boolean; master?: number; withWorld?: boolean; blind?: boolean; showNotes?: boolean; seenIntro?: boolean; loop?: boolean; hints?: boolean }
export function loadSettings(): Settings {
  try { return JSON.parse(localStorage.getItem(SETTINGS) ?? '{}') as Settings; } catch { return {}; }
}
export function saveSettings(s: Settings): void {
  try { localStorage.setItem(SETTINGS, JSON.stringify(s)); } catch { /* settings are a convenience */ }
}

// ── read-only access to the other tools' works (same origin only) ──────────

export type Sibling = '01' | '02' | '03' | '04';
export interface SiblingWork { tool: Sibling; key: string; title: string; updatedAt: number; project: Project }

/**
 * 01, 02, 03 keep `{ key, title, updatedAt, project }` in `projects`. 04 keeps songs (not WMF),
 * so 04 material comes by its 「帶去 05」 hand-over or a file instead.
 */
export const SIBLING_SOURCES: ReadonlyArray<{ tool: Sibling; db: string; store: string }> = [
  { tool: '01', db: 'wild-composer-claude-01', store: 'projects' },
  { tool: '02', db: 'wild-composer-claude-02', store: 'projects' },
  { tool: '03', db: 'wild-composer-claude-03', store: 'projects' },
];

async function exists(name: string): Promise<boolean> {
  const f = (indexedDB as IDBFactory & { databases?: () => Promise<Array<{ name?: string }>> }).databases;
  if (typeof f !== 'function') return true;
  try { return (await f.call(indexedDB)).some((d) => d.name === name); } catch { return true; }
}

function readOnly(name: string, store: string): Promise<unknown[]> {
  return new Promise((resolve) => {
    let req: IDBOpenDBRequest;
    try { req = indexedDB.open(name); } catch { resolve([]); return; }
    req.onupgradeneeded = () => { try { req.transaction?.abort(); } catch { /* */ } };
    req.onerror = () => resolve([]);
    req.onblocked = () => resolve([]);
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => db.close();
      if (!db.objectStoreNames.contains(store)) { db.close(); resolve([]); return; }
      try {
        const r = db.transaction(store, 'readonly').objectStore(store).getAll();
        r.onsuccess = () => { db.close(); resolve(r.result ?? []); };
        r.onerror = () => { db.close(); resolve([]); };
      } catch { db.close(); resolve([]); }
    };
  });
}

/** Strictly validated (full WMF contract); anything that fails is skipped. */
export function siblingRecord(tool: Sibling, r: unknown): SiblingWork | null {
  const x = r as { key?: unknown; title?: unknown; updatedAt?: unknown; project?: unknown } | null;
  if (!x || typeof x !== 'object' || typeof x.key !== 'string' || !x.project) return null;
  let text: string;
  try { text = JSON.stringify(x.project); } catch { return null; }
  if (text.length > 10 * 1024 * 1024) return null;
  const v = parseWild(text);
  if (!v.ok || !v.project) return null;
  const title = typeof x.title === 'string' && x.title ? x.title.slice(0, 80) : v.project.title.slice(0, 80) || `${tool} 的作品`;
  return { tool, key: x.key, title, updatedAt: typeof x.updatedAt === 'number' ? x.updatedAt : 0, project: v.project };
}

export async function siblingWorks(): Promise<SiblingWork[]> {
  if (typeof indexedDB === 'undefined') return [];
  const out: SiblingWork[] = [];
  for (const src of SIBLING_SOURCES) {
    if (!(await exists(src.db))) continue;
    for (const r of await readOnly(src.db, src.store)) { const w = siblingRecord(src.tool, r); if (w) out.push(w); }
  }
  return out.sort((a, b) => b.updatedAt - a.updatedAt);
}
