/**
 * Two databases on purpose.
 *  - `wild-composer-claude-05-vine`: this garden's own store (family, worlds, everything).
 *  - `wild-composer-claude-05` / `projects`: the shelf 04 reads from. The first 05 keeps its works there too, so this
 *    one is only ever opened as it is: never upgraded, never emptied; we only write our own keys (`vine:…`).
 */
import type { Project } from '@core/domain/types';
import type { Garden } from '../music/garden';

const NAME = 'wild-composer-claude-05-vine', SHELF = 'wild-composer-claude-05';
const wrap = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
let opened: Promise<IDBDatabase> | null = null;
function open(): Promise<IDBDatabase> {
  opened ??= new Promise((ok, no) => {
    const r = indexedDB.open(NAME, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('gardens', { keyPath: 'id' }); };
    r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); opened = null; }; ok(r.result); };
    r.onerror = () => { opened = null; no(r.error); };
    r.onblocked = () => no(new Error('blocked'));
  });
  return opened;
}
export interface GardenCard { id: string; title: string; updated: number; count: number }
export async function saveGarden(g: Garden): Promise<void> {
  const db = await open();
  await new Promise<void>((ok, no) => { const t = db.transaction('gardens', 'readwrite'); t.objectStore('gardens').put(g); t.oncomplete = () => ok(); t.onerror = () => no(t.error); t.onabort = () => no(t.error); });
}
export async function loadGarden(id: string): Promise<Garden | null> { return (await wrap((await open()).transaction('gardens').objectStore('gardens').get(id))) ?? null; }
export async function listGardens(): Promise<Garden[]> { return ((await wrap((await open()).transaction('gardens').objectStore('gardens').getAll())) as Garden[]).sort((a, b) => b.updated - a.updated); }
export async function dropGarden(id: string): Promise<void> { await wrap((await open()).transaction('gardens', 'readwrite').objectStore('gardens').delete(id)); }

/** Put the chosen melody where 04 can find it. Failure here never matters to the garden itself. */
export function shelve(key: string, title: string, project: Project): Promise<boolean> {
  return new Promise((done) => {
    let r: IDBOpenDBRequest;
    try { r = indexedDB.open(SHELF); } catch { done(false); return; }
    r.onupgradeneeded = () => { const s = r.result.createObjectStore('projects', { keyPath: 'key' }); s.createIndex('updatedAt', 'updatedAt'); };
    r.onerror = r.onblocked = () => done(false);
    r.onsuccess = () => {
      const db = r.result;
      try {
        const t = db.transaction('projects', 'readwrite');
        t.objectStore('projects').put({ key: `vine:${key}`, title, updatedAt: Date.now(), project });
        t.oncomplete = () => { db.close(); done(true); };
        t.onerror = t.onabort = () => { db.close(); done(false); };
      } catch { db.close(); done(false); }
    };
  });
}
