/** Small IndexedDB helper, and read-only looks at the works other WILD COMPOSER tools saved on the same site (never creates, upgrades or writes theirs). */
import type { Project } from '@core/domain/types';
import { parseWild } from '@core/storage/wmf';
import { readInstrument, type Instrument } from './instrument';

export class Shelf {
  private p: Promise<IDBDatabase> | null = null;
  /** Stores use `key` as their key path. Raise the version when adding a store; never remove one. */
  constructor(readonly name: string, readonly version: number, readonly stores: string[]) {}
  private open() {
    if (!this.p) { this.p = new Promise((ok, no) => { if (typeof indexedDB === 'undefined') return no(new Error('這個瀏覽器不能存檔')); const r = indexedDB.open(this.name, this.version); r.onupgradeneeded = () => { for (const s of this.stores) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, { keyPath: 'key' }); }; r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); this.p = null; }; ok(r.result); }; r.onerror = () => no(r.error ?? new Error('打不開本機儲存')); r.onblocked = () => no(new Error('另一個分頁正在使用')); }); this.p.catch(() => { this.p = null; }); }
    return this.p;
  }
  private async tx<T>(store: string, mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> { const db = await this.open(); return new Promise((ok, no) => { const t = db.transaction(store, mode), r = f(t.objectStore(store)); if (mode === 'readonly') { r.onsuccess = () => ok(r.result); } else t.oncomplete = () => ok(r.result); t.onerror = () => no(t.error ?? r.error ?? new Error('沒有存成功')); t.onabort = () => no(t.error ?? new Error('沒有存成功，空間可能不夠')); }); }
  put<T extends { key: string }>(store: string, v: T) { return this.tx(store, 'readwrite', (s) => s.put(structuredClone(v))); }
  get<T>(store: string, key: string) { return this.tx<T | undefined>(store, 'readonly', (s) => s.get(key) as IDBRequest<T | undefined>); }
  all<T>(store: string) { return this.tx<T[]>(store, 'readonly', (s) => s.getAll() as IDBRequest<T[]>); }
  del(store: string, key: string) { return this.tx(store, 'readwrite', (s) => s.delete(key)); }
}

async function peek(name: string, store: string): Promise<unknown[]> {
  if (typeof indexedDB === 'undefined') return [];
  try { const f = (indexedDB as IDBFactory & { databases?: () => Promise<Array<{ name?: string }>> }).databases; if (typeof f === 'function' && !(await f.call(indexedDB)).some((d) => d.name === name)) return []; } catch { /* the abort below protects it */ }
  return new Promise((ok) => { let r: IDBOpenDBRequest; try { r = indexedDB.open(name); } catch { return ok([]); } r.onupgradeneeded = () => { try { r.transaction?.abort(); } catch { /* */ } }; r.onerror = r.onblocked = () => ok([]); r.onsuccess = () => { const d = r.result; d.onversionchange = () => d.close(); if (!d.objectStoreNames.contains(store)) { d.close(); return ok([]); } const q = d.transaction(store, 'readonly').objectStore(store).getAll(); q.onsuccess = () => { d.close(); ok(q.result ?? []); }; q.onerror = () => { d.close(); ok([]); }; }; });
}
export interface Work { tool: string; key: string; title: string; updatedAt: number; project: Project }
const TOOLS: Array<[string, string]> = [['01', 'wild-composer-claude-01'], ['02', 'wild-composer-claude-02'], ['05', 'wild-composer-claude-05'], ['07', 'wild-composer-claude-07'], ['08', 'wild-composer-claude-08']];
/** Works made in 01, 02, 05, 07 and 08 on this site, newest first. */
export async function siblingWorks(except?: string): Promise<Work[]> {
  const out: Work[] = [];
  for (const [tool, db] of TOOLS) if (tool !== except) for (const r of (await peek(db, 'projects')) as Array<{ key?: unknown; title?: unknown; updatedAt?: unknown; project?: unknown }>) { if (typeof r?.key !== 'string' || !(r.project as Project | undefined)?.notes?.length) continue; const p = parseWild(r.project); if (p.ok && p.project) out.push({ tool, key: r.key, title: String(r.title || p.project.title || '沒有名字'), updatedAt: Number(r.updatedAt) || 0, project: p.project }); }
  return out.sort((a, b) => b.updatedAt - a.updatedAt);
}
/** Instruments kept in 06 on this site. */
export async function siblingInstruments(): Promise<Instrument[]> { return ((await peek('wild-composer-claude-06', 'instruments')) as Array<{ inst?: unknown; updatedAt?: number }>).sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0)).flatMap((r) => { const x = readInstrument(r?.inst); return x.ok ? [x.inst] : []; }); }
