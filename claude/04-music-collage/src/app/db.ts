/**
 * 04's own storage: database `wild-composer-claude-04` (songs, the block library,
 * saved versions and, from version 2, the personal layout collection `blueprints`).
 * Upgrading 1 → 2 only adds the new store; songs, blocks and versions are not touched.
 * Settings in localStorage under its own key.
 *
 * Reading the other tools' works (01 / 02 / 03 today; 05 through the same adapter once it
 * exists — see SIBLING_SOURCES) is READ-ONLY and only works where the
 * apps share an origin (the deployed site). It never creates, upgrades or writes their
 * databases: if one does not exist the open is aborted, and the connection is closed
 * right after reading so their own upgrades are never blocked. Files are the guaranteed path.
 */
import type { Project } from '@core/domain/types';
import { parseWild } from '@core/storage/wmf';
import type { Blueprint } from '../model/blueprint';
import type { Block, SiblingTool, Song } from '../model/types';

const DB = 'wild-composer-claude-04';
const DB_VERSION = 2;
const SONGS = 'songs';
const BLOCKS = 'blocks';
const VERSIONS = 'versions';
const BLUEPRINTS = 'blueprints';
const SETTINGS = 'wild-composer-claude-04:settings';

export interface SongRecord { key: string; title: string; updatedAt: number; bars: number; song: Song }
export interface VersionRecord { id: string; songKey: string; savedAt: number; label: string; song: Song }

let dbp: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('此瀏覽器無法使用本機儲存（IndexedDB）')); return; }
    const req = indexedDB.open(DB, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(SONGS)) db.createObjectStore(SONGS, { keyPath: 'key' }).createIndex('updatedAt', 'updatedAt');
      if (!db.objectStoreNames.contains(BLOCKS)) db.createObjectStore(BLOCKS, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(VERSIONS)) db.createObjectStore(VERSIONS, { keyPath: 'id' }).createIndex('songKey', 'songKey');
      // v2 (P2): the personal layout collection
      if (!db.objectStoreNames.contains(BLUEPRINTS)) db.createObjectStore(BLUEPRINTS, { keyPath: 'id' });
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

export async function saveSong(key: string, song: Song, bars: number): Promise<void> {
  const rec: SongRecord = { key, title: song.title, updatedAt: Date.now(), bars, song };
  await tx(SONGS, 'readwrite', (s) => s.put(rec));
}
export async function loadSong(key: string): Promise<Song | null> {
  const r = await tx<SongRecord | undefined>(SONGS, 'readonly', (s) => s.get(key));
  return r?.song ?? null;
}
export async function listSongs(): Promise<Array<Omit<SongRecord, 'song'>>> {
  const all = await tx<SongRecord[]>(SONGS, 'readonly', (s) => s.getAll());
  return all.map(({ song: _s, ...rest }) => rest).sort((a, b) => b.updatedAt - a.updatedAt);
}
export async function deleteSong(key: string): Promise<void> { await tx(SONGS, 'readwrite', (s) => s.delete(key)); }

export async function listBlocks(): Promise<Block[]> {
  const all = await tx<Block[]>(BLOCKS, 'readonly', (s) => s.getAll());
  return all.sort((a, b) => a.createdAt - b.createdAt);
}
export async function saveBlock(b: Block): Promise<void> { await tx(BLOCKS, 'readwrite', (s) => s.put(b)); }
export async function deleteBlock(id: string): Promise<void> { await tx(BLOCKS, 'readwrite', (s) => s.delete(id)); }

export async function saveVersion(v: VersionRecord): Promise<void> { await tx(VERSIONS, 'readwrite', (s) => s.put(v)); }
export async function listVersions(songKey: string): Promise<VersionRecord[]> {
  const all = await tx<VersionRecord[]>(VERSIONS, 'readonly', (s) => s.index('songKey').getAll(songKey));
  return all.sort((a, b) => b.savedAt - a.savedAt);
}

export async function listBlueprints(): Promise<Blueprint[]> {
  const all = await tx<Blueprint[]>(BLUEPRINTS, 'readonly', (s) => s.getAll());
  return all.sort((a, b) => b.updatedAt - a.updatedAt);
}
export async function saveBlueprint(bp: Blueprint): Promise<void> { await tx(BLUEPRINTS, 'readwrite', (s) => s.put(bp)); }
export async function deleteBlueprint(id: string): Promise<void> { await tx(BLUEPRINTS, 'readwrite', (s) => s.delete(id)); }

export interface Settings { lastSong?: string; portable?: boolean; master?: number; seamBars?: number; seenIntro?: boolean }
export function loadSettings(): Settings {
  try { return JSON.parse(localStorage.getItem(SETTINGS) ?? '{}') as Settings; } catch { return {}; }
}
export function saveSettings(s: Settings): void {
  try { localStorage.setItem(SETTINGS, JSON.stringify(s)); } catch { /* storage full or blocked */ }
}

// ── read-only access to the other tools' works (same origin only) ──────────

export interface SiblingWork { tool: SiblingTool; key: string; title: string; updatedAt: number; project: Project }

/**
 * Where the other Claude tools keep their works. 01, 02 and 03 exist (03 stores each rhythm work
 * with a WMF snapshot: its accompaniment, or a silent work, carrying the rhythm as the groove
 * extension). 05 is not built yet: its entry follows the same convention (database `wild-composer-claude-0N`, store
 * `projects`, records `{ key, title, updatedAt, project }` with a WMF project) and simply find
 * nothing until such a database exists. Their works are checked against the full WMF contract
 * (`strict`), because 04 has never seen what they write; anything that fails is skipped.
 */
export const SIBLING_SOURCES: ReadonlyArray<{ tool: SiblingTool; db: string; store: string; strict: boolean }> = [
  { tool: '02', db: 'wild-composer-claude-02', store: 'projects', strict: false },
  { tool: '01', db: 'wild-composer-claude-01', store: 'projects', strict: false },
  { tool: '03', db: 'wild-composer-claude-03', store: 'projects', strict: true },
  { tool: '05', db: 'wild-composer-claude-05', store: 'projects', strict: true },
  { tool: '07', db: 'wild-composer-claude-07', store: 'projects', strict: true },
  { tool: '08', db: 'wild-composer-claude-08', store: 'projects', strict: true },
];

async function exists(name: string): Promise<boolean> {
  const f = (indexedDB as IDBFactory & { databases?: () => Promise<Array<{ name?: string }>> }).databases;
  if (typeof f !== 'function') return true; // the abort below still protects it
  try { return (await f.call(indexedDB)).some((d) => d.name === name); } catch { return true; }
}

function readOnly(name: string, store: string): Promise<Array<{ key: string; title: string; updatedAt: number; project: Project }>> {
  return new Promise((resolve) => {
    let req: IDBOpenDBRequest;
    try { req = indexedDB.open(name); } catch { resolve([]); return; }
    // the database does not exist: abort so we never create it
    req.onupgradeneeded = () => { try { req.transaction?.abort(); } catch { /* */ } };
    req.onerror = () => resolve([]);
    req.onblocked = () => resolve([]);
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => db.close();
      if (!db.objectStoreNames.contains(store)) { db.close(); resolve([]); return; }
      try {
        const t = db.transaction(store, 'readonly');
        const r = t.objectStore(store).getAll();
        r.onsuccess = () => { db.close(); resolve((r.result ?? []) as Array<{ key: string; title: string; updatedAt: number; project: Project }>); };
        r.onerror = () => { db.close(); resolve([]); };
      } catch { db.close(); resolve([]); }
    };
  });
}

/** A record from another tool, or null when it is not a usable WMF work. */
export function siblingRecord(tool: SiblingTool, strict: boolean, r: unknown): SiblingWork | null {
  const x = r as { key?: unknown; title?: unknown; updatedAt?: unknown; project?: Project } | null;
  if (!x || typeof x !== 'object' || typeof x.key !== 'string') return null;
  let project = x.project;
  if (!project || project.format !== 'wild-music' || !Array.isArray(project.notes)) return null;
  if (strict) {
    let text: string;
    try { text = JSON.stringify(project); } catch { return null; }
    if (text.length > 10 * 1024 * 1024) return null;
    const v = parseWild(text);
    if (!v.ok || !v.project) return null;
    project = v.project;
  }
  const title = typeof x.title === 'string' && x.title ? x.title.slice(0, 80) : String(project.title ?? '').slice(0, 80) || `${tool} 的作品`;
  return { tool, key: x.key, title, updatedAt: typeof x.updatedAt === 'number' ? x.updatedAt : 0, project };
}

/** Other tools' works on this origin (empty when they live elsewhere, e.g. on dev servers). */
export async function siblingWorks(): Promise<SiblingWork[]> {
  if (typeof indexedDB === 'undefined') return [];
  const out: SiblingWork[] = [];
  for (const src of SIBLING_SOURCES) {
    if (!(await exists(src.db))) continue;
    for (const r of await readOnly(src.db, src.store)) {
      const w = siblingRecord(src.tool, src.strict, r);
      if (w) out.push(w);
    }
  }
  return out.sort((a, b) => b.updatedAt - a.updatedAt);
}
