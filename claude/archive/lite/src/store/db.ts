/**
 * Lite's own IndexedDB ("wild-composer-claude-lite"): never the databases of 01–05.
 * Works are saved whole (concrete music). A site update never rewrites a stored work.
 */
import { GENRES } from '../music/genres';
import { STEPS } from '../music/types';
import { WORK_FORMAT, WORK_SCHEMA, newId, refreshScore, type Work } from './work';

export const DB_NAME = 'wild-composer-claude-lite';
const STORE = 'works';
let dbp: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => { dbp = null; reject(req.error); };
  });
  return dbp;
}

function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then((db) => new Promise<T>((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const r = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(r.result);
    t.onerror = () => reject(t.error ?? r.error);
    t.onabort = () => reject(t.error ?? new Error('aborted'));
  }));
}

export const saveWork = (w: Work): Promise<IDBValidKey> => tx('readwrite', (s) => s.put(structuredClone(w)));
export const loadWork = (id: string): Promise<Work | undefined> => tx('readonly', (s) => s.get(id) as IDBRequest<Work | undefined>);
export const deleteWork = (id: string): Promise<undefined> => tx('readwrite', (s) => s.delete(id) as IDBRequest<undefined>);
export async function listWorks(): Promise<Work[]> {
  const all = await tx('readonly', (s) => s.getAll() as IDBRequest<Work[]>);
  return all.filter((w) => checkWork(w).length === 0).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

// ── validation & backup ─────────────────────────────────────────────────

const isNum = (x: unknown) => typeof x === 'number' && Number.isFinite(x);
const notesOk = (ns: unknown) => Array.isArray(ns) && ns.length <= 20000 && ns.every((n) => n && isNum(n.t) && isNum(n.d) && isNum(n.p) && isNum(n.v) && n.d > 0 && n.p >= 0 && n.p <= 127);

/** Problems with a stored / imported work (empty = fine). Never throws. */
export function checkWork(w: unknown): string[] {
  const e: string[] = [];
  const x = w as Partial<Work> | null;
  if (!x || typeof x !== 'object') return ['不是作品'];
  if (x.format !== WORK_FORMAT) return ['格式不對'];
  if (x.schema !== WORK_SCHEMA) return [`第 ${String(x.schema)} 版的作品，這個版本只能讀第 ${WORK_SCHEMA} 版`];
  if (typeof x.id !== 'string' || !x.id) e.push('缺少編號');
  if (!x.genre || !(x.genre in GENRES)) e.push('不認得的場景');
  if (!x.picks || typeof x.picks !== 'object') e.push('缺少選擇');
  else {
    const p = x.picks;
    if (p.harmony && (!Array.isArray(p.harmony.chords) || !notesOk(p.harmony.comp))) e.push('伴奏資料不完整');
    if (p.melodyA && !notesOk(p.melodyA.notes)) e.push('主旋律資料不完整');
    if (p.melodyB && !notesOk(p.melodyB.notes)) e.push('第二段旋律資料不完整');
    if (p.rhythm && (!isNum(p.rhythm.tempo) || p.rhythm.tempo < 40 || p.rhythm.tempo > 240 || !Array.isArray(p.rhythm.main))) e.push('節奏資料不完整');
    if (p.arrange && (!Array.isArray(p.arrange.sections) || p.arrange.sections.length !== 8)) e.push('整首安排不完整');
  }
  if (x.score) {
    const s = x.score;
    if (!Array.isArray(s.notes) || !Array.isArray(s.hits) || !isNum(s.tempo) || !isNum(s.lengthTicks)) e.push('整首資料不完整');
    else if (s.notes.length > 40000 || !s.notes.every((n) => isNum(n.t) && isNum(n.d) && isNum(n.p) && isNum(n.v))) e.push('整首資料有錯誤的音符');
  }
  if (typeof x.step !== 'number' || x.step < 0 || x.step > STEPS.length) e.push('步驟不對');
  return e;
}

export const BACKUP_FORMAT = 'claude.wild-composer.lite-backup';
export const BACKUP_VERSION = 1;
export const BACKUP_MAX_BYTES = 30 * 1024 * 1024;
export const BACKUP_MAX_WORKS = 500;

export interface LiteBackup { format: typeof BACKUP_FORMAT; version: 1; savedAt: string; app: string; works: Work[] }

export function makeLiteBackup(works: Work[], app: string): string {
  const b: LiteBackup = { format: BACKUP_FORMAT, version: BACKUP_VERSION, savedAt: new Date().toISOString(), app, works };
  return JSON.stringify(b);
}

export interface BackupRead { ok: boolean; works: Work[]; skipped: number; errors: string[] }

/** Read a backup. Every work comes back as a NEW copy (new id): nothing already saved is overwritten. */
export function readLiteBackup(text: string): BackupRead {
  if (new TextEncoder().encode(text).length > BACKUP_MAX_BYTES) return { ok: false, works: [], skipped: 0, errors: ['檔案太大（上限 30 MB）'] };
  let d: Partial<LiteBackup>;
  try { d = JSON.parse(text); } catch { return { ok: false, works: [], skipped: 0, errors: ['這不是有效的備份檔，檔案可能已損毀'] }; }
  if (!d || d.format !== BACKUP_FORMAT) return { ok: false, works: [], skipped: 0, errors: ['這不是 CLAUDE LITE 的備份檔'] };
  if (d.version !== BACKUP_VERSION) return { ok: false, works: [], skipped: 0, errors: [`備份是第 ${String(d.version)} 版，這個版本只能讀第 ${BACKUP_VERSION} 版`] };
  if (!Array.isArray(d.works)) return { ok: false, works: [], skipped: 0, errors: ['備份裡沒有作品'] };
  if (d.works.length > BACKUP_MAX_WORKS) return { ok: false, works: [], skipped: 0, errors: [`作品太多（上限 ${BACKUP_MAX_WORKS} 首）`] };
  const out: Work[] = [];
  let skipped = 0;
  const idMap = new Map<string, string>();
  for (const raw of d.works) {
    if (checkWork(raw).length) { skipped++; continue; }
    const w = structuredClone(raw) as Work;
    const nid = newId();
    idMap.set(w.id, nid);
    w.provenance = { ...w.provenance, importedFrom: w.id };
    w.id = nid;
    out.push(w);
  }
  // keep version chains inside the imported set
  for (const w of out) {
    w.rootId = idMap.get(w.rootId) ?? w.id;
    if (w.parentId) w.parentId = idMap.get(w.parentId);
  }
  if (!out.length) return { ok: false, works: [], skipped, errors: ['沒有可以讀取的作品'] };
  return { ok: true, works: out, skipped, errors: [] };
}

/** A stored work that lost its finished score (e.g. an interrupted save) is repaired as ONE copy. */
export function repairCopy(w: Work, existing: Work[]): Work | null {
  if (w.status !== 'done' || w.score) return null;
  if (existing.some((x) => x.provenance?.repairedFrom === w.id)) return null;
  const c = structuredClone(w);
  c.id = newId();
  c.provenance = { ...c.provenance, repairedFrom: w.id };
  refreshScore(c);
  return c.score ? c : null;
}
