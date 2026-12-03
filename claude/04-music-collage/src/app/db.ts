/**
 * 04's own storage: database `wild-composer-claude-04` (songs, the block library,
 * saved versions). Settings in localStorage under its own key.
 *
 * Reading 01 / 02 works (the 「從 02 挑」 shortcut) is READ-ONLY and only works where the
 * apps share an origin (the deployed site). It never creates, upgrades or writes their
 * databases: if one does not exist the open is aborted, and the connection is closed
 * right after reading so their own upgrades are never blocked. Files are the guaranteed path.
 */
import type { Project } from '@core/domain/types';
import type { Block, Song } from '../model/types';

const DB = 'wild-composer-claude-04';
const DB_VERSION = 1;
const SONGS = 'songs';
const BLOCKS = 'blocks';
const VERSIONS = 'versions';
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

export interface Settings { lastSong?: string; portable?: boolean; master?: number; seamBars?: number; seenIntro?: boolean }
export function loadSettings(): Settings {
  try { return JSON.parse(localStorage.getItem(SETTINGS) ?? '{}') as Settings; } catch { return {}; }
}
export function saveSettings(s: Settings): void {
  try { localStorage.setItem(SETTINGS, JSON.stringify(s)); } catch { /* storage full or blocked */ }
}

// ── read-only access to 01 / 02 works (same origin only) ───────────────────

export interface SiblingWork { tool: '01' | '02'; key: string; title: string; updatedAt: number; project: Project }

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

/** 01 and 02 works on this origin (empty when they live elsewhere, e.g. on dev servers). */
export async function siblingWorks(): Promise<SiblingWork[]> {
  if (typeof indexedDB === 'undefined') return [];
  const out: SiblingWork[] = [];
  for (const [tool, name] of [['02', 'wild-composer-claude-02'], ['01', 'wild-composer-claude-01']] as const) {
    if (!(await exists(name))) continue;
    for (const r of await readOnly(name, 'projects')) {
      if (r?.project?.format === 'wild-music' && Array.isArray(r.project.notes)) out.push({ tool, key: r.key, title: r.title || r.project.title, updatedAt: r.updatedAt, project: r.project });
    }
  }
  return out.sort((a, b) => b.updatedAt - a.updatedAt);
}
