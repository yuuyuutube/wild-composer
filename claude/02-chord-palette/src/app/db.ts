/**
 * 02's own local storage. Database `wild-composer-claude-02` (never opens 01's
 * database or any other one). Stores: works, private swatches and (since 2.1,
 * DB version 2) saved progressions. Upgrading only adds the new store: works
 * and swatches are never cleared or rewritten. Version 3 (P2) adds `worlds`
 * (personal worlds) and `dna` (the optional log of accepted actions), again
 * without touching anything already there. Settings in localStorage under
 * its own key.
 */
import type { Project } from '@core/domain/types';
import type { Blueprint } from '../blueprint/blueprint';
import type { PersonalWorld } from '../blueprint/worldmix';
import type { DnaEvent } from '../blueprint/dna';

const DB = 'wild-composer-claude-02';
const DB_VERSION = 3;
const WORKS = 'projects';
const SWATCHES = 'swatches';
const PROGRESSIONS = 'progressions';
const WORLDS = 'worlds';
const DNA = 'dna';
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
      if (!db.objectStoreNames.contains(PROGRESSIONS)) db.createObjectStore(PROGRESSIONS, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(WORLDS)) db.createObjectStore(WORLDS, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(DNA)) db.createObjectStore(DNA, { keyPath: 'id' });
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

/**
 * A saved progression (私人收藏). A playable snapshot with exact events: it
 * never depends on the work it came from or on the recipe code. Saving the same
 * material again makes a new record in the same `family` (rev + 1), never an
 * overwrite.
 */
export interface SavedProgression {
  id: string;
  name: string;
  color: string;
  tags: string[];
  createdAt: number;
  updatedAt: number;
  /** Record schema version. */
  version: 1;
  /** Lineage of versions of the same material. */
  family: string;
  rev: number;
  /** 'skeleton': harmony only. 'full': also tempo, timbres, groove and playing style as they were. */
  scope: 'skeleton' | 'full';
  blueprint: Blueprint;
  world?: { tempoBpm: number; groove?: Record<string, unknown> | null };
  source: { kind: 'recipe' | 'work' | 'alchemy' | 'breed' | 'journey' | 'import'; title?: string; recipeId?: string; at: number };
  parents?: string[];
  starred?: boolean;
}

export async function listProgressions(): Promise<SavedProgression[]> {
  const all = await tx<SavedProgression[]>(PROGRESSIONS, 'readonly', (s) => s.getAll());
  return all.sort((a, b) => b.updatedAt - a.updatedAt);
}
export async function saveProgression(x: SavedProgression): Promise<void> {
  await tx(PROGRESSIONS, 'readwrite', (s) => s.put(x));
}
export async function deleteProgression(id: string): Promise<void> {
  await tx(PROGRESSIONS, 'readwrite', (s) => s.delete(id));
}

export async function listPersonalWorlds(): Promise<PersonalWorld[]> {
  const all = await tx<PersonalWorld[]>(WORLDS, 'readonly', (s) => s.getAll());
  return all.sort((a, b) => b.updatedAt - a.updatedAt);
}
export async function savePersonalWorld(w: PersonalWorld): Promise<void> { await tx(WORLDS, 'readwrite', (s) => s.put(w)); }
export async function deletePersonalWorld(id: string): Promise<void> { await tx(WORLDS, 'readwrite', (s) => s.delete(id)); }

export async function listDnaEvents(): Promise<DnaEvent[]> {
  const all = await tx<DnaEvent[]>(DNA, 'readonly', (s) => s.getAll());
  return all.sort((a, b) => a.at - b.at);
}
export async function addDnaEvent(e: DnaEvent): Promise<void> { await tx(DNA, 'readwrite', (s) => s.put(e)); }
export async function clearDnaEvents(): Promise<void> { await tx(DNA, 'readwrite', (s) => s.clear()); }

export interface Settings {
  lastWorkKey?: string;
  master?: number;
  metronome?: boolean;
  metronomeVolume?: number;
  metronomeSound?: string;
  showTheory?: boolean;
  wizardSeen?: boolean;
  /** Recipe previews at the work's tempo and timbre, played flat (fair comparison). */
  fixedCompare?: boolean;
  /** Left panel: swatches, recipes or the collection. */
  libTab?: 'chips' | 'recipes' | 'mine';
  /** P2: keep a local log of accepted actions for 和聲基因 (off = nothing is recorded). */
  dnaLog?: boolean;
  /** Resumable wizard sessions, per work. */
  wizardSessions?: Record<string, { entry: string; index: number; page: number; seed: number; at: number }>;
}
export function loadSettings(): Settings {
  try { const raw = localStorage.getItem(SETTINGS); return raw ? (JSON.parse(raw) as Settings) : {}; } catch { return {}; }
}
export function saveSettings(s: Settings): void {
  try { localStorage.setItem(SETTINGS, JSON.stringify(s)); } catch { /* convenience only */ }
}
