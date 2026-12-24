/** LITE's own shelf in this browser. Nothing here is shared with 01–05 or with the first LITE. */
import type { Piece } from '../state/piece';

export const DB_NAME = 'wild-composer-claude-lite-2';
const STORE = 'pieces';
let opening: Promise<IDBDatabase> | null = null;
function open(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((ok, no) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore(STORE, { keyPath: 'id' }); };
    r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); opening = null; }; ok(r.result); };
    r.onerror = () => no(r.error); r.onblocked = () => no(new Error('blocked'));
  }).catch((e) => { opening = null; throw e; });
  return opening;
}
async function run<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise<T>((ok, no) => { const t = db.transaction(STORE, mode), r = f(t.objectStore(STORE)); t.oncomplete = () => ok(r.result); t.onerror = () => no(t.error); t.onabort = () => no(t.error); });
}
export const isPiece = (x: unknown): x is Piece => { const p = x as Piece; return !!p && p.format === 'claude-lite.piece' && p.schema === 2 && typeof p.id === 'string' && typeof p.picks === 'object'; };
export const savePiece = (p: Piece) => run('readwrite', (s) => s.put(p));
export const loadPiece = (id: string) => run('readonly', (s) => s.get(id) as IDBRequest<Piece | undefined>);
export const removePiece = (id: string) => run('readwrite', (s) => s.delete(id));
/** Newest first. An unreadable record is skipped, never deleted. */
export const listPieces = async () => (await run('readonly', (s) => s.getAll() as IDBRequest<unknown[]>)).filter(isPiece).sort((a, b) => b.updatedAt - a.updatedAt);
