/**
 * Personal library preferences (Curator Mode, §11). Ratings, hidden items,
 * private tags and lists, and simple play counts — the raw material for a
 * future MUSICAL DNA, recorded only from explicit actions (a play count is a
 * count, not a preference).
 *
 * Stored in localStorage under one key shared by 01 and 02 (same site → the
 * same marks in both tools). Never leaves the browser; exportable as JSON.
 */

export type Rating = 'love' | 'like' | 'curious' | 'unsure' | 'dislike';
export const RATINGS: Array<{ id: Rating; name: string }> = [
  { id: 'love', name: '最愛' },
  { id: 'like', name: '喜歡' },
  { id: 'curious', name: '有意思' },
  { id: 'unsure', name: '暫不確定' },
  { id: 'dislike', name: '不喜歡' },
];

export interface PrefList { id: string; name: string; keys: string[] }

export interface LibraryPrefs {
  version: 1;
  rating: Record<string, Rating>;
  hidden: string[];
  tags: Record<string, string[]>;
  lists: PrefList[];
  plays: Record<string, number>;
  updatedAt: number;
}

const KEY = 'wild-composer-claude:library-prefs';
const empty = (): LibraryPrefs => ({ version: 1, rating: {}, hidden: [], tags: {}, lists: [], plays: {}, updatedAt: 0 });

let cache: LibraryPrefs | null = null;
const listeners = new Set<() => void>();

export function prefs(): LibraryPrefs {
  if (cache) return cache;
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    const p = raw ? (JSON.parse(raw) as LibraryPrefs) : null;
    cache = p && p.version === 1 ? { ...empty(), ...p } : empty();
  } catch { cache = empty(); }
  return cache;
}

function save(next: LibraryPrefs) {
  cache = { ...next, updatedAt: Date.now() };
  try { localStorage.setItem(KEY, JSON.stringify(cache)); } catch { /* full or blocked: keep in memory */ }
  for (const l of listeners) l();
}
export function onPrefs(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; }

/** Item key across kinds: `${kind}:${id}`. */
export const itemKey = (kind: string, id: string) => `${kind}:${id}`;

export function setRating(key: string, r: Rating | null) {
  const p = prefs();
  const rating = { ...p.rating };
  if (r) rating[key] = r; else delete rating[key];
  save({ ...p, rating });
}
export function toggleHidden(key: string) {
  const p = prefs();
  save({ ...p, hidden: p.hidden.includes(key) ? p.hidden.filter((k) => k !== key) : [...p.hidden, key] });
}
export function restoreAllHidden(kind?: string) {
  const p = prefs();
  save({ ...p, hidden: kind ? p.hidden.filter((k) => !k.startsWith(`${kind}:`)) : [] });
}
export function setTags(key: string, tags: string[]) {
  const p = prefs();
  const clean = [...new Set(tags.map((t) => t.trim()).filter(Boolean))].slice(0, 12);
  const all = { ...p.tags };
  if (clean.length) all[key] = clean; else delete all[key];
  save({ ...p, tags: all });
}
export function addToList(name: string, key: string) {
  const p = prefs();
  const n = name.trim().slice(0, 24);
  if (!n) return;
  const lists = p.lists.some((l) => l.name === n)
    ? p.lists.map((l) => (l.name === n ? { ...l, keys: l.keys.includes(key) ? l.keys.filter((k) => k !== key) : [...l.keys, key] } : l))
    : [...p.lists, { id: `list-${Date.now().toString(36)}`, name: n, keys: [key] }];
  save({ ...p, lists: lists.filter((l) => l.keys.length) });
}
export function countPlay(key: string) {
  const p = prefs();
  save({ ...p, plays: { ...p.plays, [key]: (p.plays[key] ?? 0) + 1 } });
}
export const isHidden = (key: string) => prefs().hidden.includes(key);
export const ratingOf = (key: string): Rating | undefined => prefs().rating[key];

/** Backup / restore (this track's own format). */
export function exportPrefs(): string { return JSON.stringify({ format: 'claude.wild-composer/library-prefs', ...prefs() }, null, 2); }
export function importPrefs(text: string): number {
  const d = JSON.parse(text) as Partial<LibraryPrefs> & { format?: string };
  if (d.format !== 'claude.wild-composer/library-prefs' || d.version !== 1) throw new Error('不是素材偏好的備份檔');
  const p = prefs();
  // merge: the file wins for ratings and tags; hidden and lists are unions
  const merged: LibraryPrefs = {
    ...p,
    rating: { ...p.rating, ...(d.rating ?? {}) },
    hidden: [...new Set([...p.hidden, ...(d.hidden ?? [])])],
    tags: { ...p.tags, ...(d.tags ?? {}) },
    lists: [...p.lists, ...(d.lists ?? []).filter((l) => !p.lists.some((x) => x.name === l.name))],
    plays: { ...p.plays },
  };
  save(merged);
  return Object.keys(d.rating ?? {}).length;
}
/** Tests only. */
export function _resetPrefsCache() { cache = null; }
