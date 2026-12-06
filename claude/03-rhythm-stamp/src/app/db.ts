/**
 * 03's own storage: database `wild-composer-claude-03`, store `projects`.
 *
 * Records follow the sibling convention 04 already reads ({ key, title, updatedAt, project }):
 * `project` is a WMF v0.1 work — the accompaniment as it was received (or a silent one-track work)
 * whose namespaced groove extension carries the active rhythm — so 04 can take a 03 work as a
 * block (music + your drums) without knowing 03's native model. The native work is in `work`.
 * Settings live in localStorage under 03's own key. Nothing leaves the browser.
 */
import { EXT as CORE_EXT, type Project } from '@core/domain/types';
import { newProject } from '@core/domain/project';
import { rhythmFromWrf } from '@core/storage/wrfBridge';
import { WORK_FORMAT, type Work } from '../model/types';
import { patternOf, toWrf } from '../model/pattern';

const DB = 'wild-composer-claude-03';
const DB_VERSION = 1;
const PROJECTS = 'projects';
const SETTINGS = 'wild-composer-claude-03:settings';

export interface WorkRecord { key: string; title: string; updatedAt: number; bars: number; project: Project; work: Work }
export type WorkInfo = Omit<WorkRecord, 'project' | 'work'> & { patterns: number; withMusic: boolean };

let dbp: Promise<IDBDatabase> | null = null;
function open(): Promise<IDBDatabase> {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('此瀏覽器無法使用本機儲存（IndexedDB）')); return; }
    const req = indexedDB.open(DB, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(PROJECTS)) db.createObjectStore(PROJECTS, { keyPath: 'key' }).createIndex('updatedAt', 'updatedAt');
    };
    req.onsuccess = () => { const db = req.result; db.onversionchange = () => db.close(); resolve(db); };
    req.onerror = () => reject(req.error ?? new Error('無法開啟本機儲存'));
    req.onblocked = () => reject(new Error('本機儲存被其他分頁占用'));
  });
  dbp.catch(() => { dbp = null; });
  return dbp;
}

function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T> {
  return open().then((db) => new Promise<T>((resolve, reject) => {
    const t = db.transaction(PROJECTS, mode);
    const r = fn(t.objectStore(PROJECTS));
    let result: T;
    if (r) r.onsuccess = () => { result = r.result; };
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error ?? new Error('儲存失敗'));
    t.onabort = () => reject(t.error ?? new Error('儲存被中止（可能是空間不足）'));
  }));
}

/** The WMF other tools read: the accompaniment (untouched notes) + the active rhythm as its groove. */
export function projectFor04(w: Work): Project {
  const p = patternOf(w);
  const base: Project = w.accompaniment ? structuredClone(w.accompaniment.wmf) : { ...newProject(w.title), notes: [], tracks: newProject(w.title).tracks.map((t) => ({ ...t, gain: 0 })) };
  const rhythm = rhythmFromWrf(toWrf(w, p), '03 RHYTHM STAMP');
  const own = (base.extensions?.[CORE_EXT] as Record<string, unknown> | undefined) ?? {};
  const prev = (own.groove as Record<string, unknown> | undefined) ?? {};
  return {
    ...base,
    title: w.title,
    tempoBpm: w.tempoBpm,
    lengthTicks: Math.max(base.lengthTicks, p.lengthTicks),
    extensions: { ...(base.extensions ?? {}), [CORE_EXT]: { ...own, groove: { preset: 'velvet', variant: 0, swing: null, density: 1, dynamics: 0.5, ...prev, on: true, volume: typeof prev.volume === 'number' ? prev.volume : 0.6, version: 1, rhythm } } },
  };
}

export async function saveWork(key: string, w: Work): Promise<void> {
  const rec: WorkRecord = { key, title: w.title, updatedAt: Date.now(), bars: patternOf(w).lengthTicks / 3840, project: projectFor04(w), work: w };
  await tx('readwrite', (s) => s.put(rec));
}

export async function loadWork(key: string): Promise<Work | null> {
  const r = await tx<WorkRecord | undefined>('readonly', (s) => s.get(key));
  return r?.work && r.work.format === WORK_FORMAT ? r.work : null;
}

export async function listWorks(): Promise<WorkInfo[]> {
  const all = await tx<WorkRecord[]>('readonly', (s) => s.getAll());
  return all
    .filter((r) => r.work?.format === WORK_FORMAT)
    .map((r) => ({ key: r.key, title: r.title, updatedAt: r.updatedAt, bars: r.bars, patterns: r.work.patterns.length, withMusic: !!r.work.accompaniment }))
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function deleteWork(key: string): Promise<void> { await tx('readwrite', (s) => s.delete(key)); }

export interface Settings { lastKey?: string; master?: number; favStamps?: string[]; seenIntro?: boolean; showAllRows?: boolean; /** 16 KeyboardEvent.code values, pad order (this device). */ keyMap?: string[]; /** 我的印章 (role-based, this device). */ myStamps?: unknown[]; /** MIDI note → pad index learned on this device. */ midiMap?: Record<string, number>; /** Measured on this device (校正延遲). */ latencyMs?: number; latencyOn?: boolean }
export function loadSettings(): Settings {
  try { return JSON.parse(localStorage.getItem(SETTINGS) ?? '{}') as Settings; } catch { return {}; }
}
export function saveSettings(s: Settings): void {
  try { localStorage.setItem(SETTINGS, JSON.stringify(s)); } catch { /* storage full or blocked */ }
}
