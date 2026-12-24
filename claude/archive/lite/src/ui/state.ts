/** App state: the open work, autosave status, routing, toasts and dialogs (tiny store, no library). */
import { useEffect, useState } from 'preact/hooks';
import { saveWork } from '../store/db';
import type { Work } from '../store/work';
import { player, type PlayerSnapshot } from '../audio/player';

type Listener = () => void;
function store<T>(init: T) {
  let v = init;
  const ls = new Set<Listener>();
  return {
    get: () => v,
    set: (n: T) => { v = n; for (const l of ls) l(); },
    use(): T {
      const [, force] = useState(0);
      useEffect(() => { const l = () => force((x) => x + 1); ls.add(l); return () => { ls.delete(l); }; }, []);
      return v;
    },
  };
}

// ── route ───────────────────────────────────────────────────────────────
export interface Route { path: string[]; query: URLSearchParams }
const parse = (): Route => {
  const h = (typeof location !== 'undefined' ? location.hash : '').replace(/^#\/?/, '');
  const [p, q] = h.split('?');
  return { path: p ? p.split('/').filter(Boolean) : [], query: new URLSearchParams(q ?? '') };
};
export const route = store<Route>(parse());
if (typeof window !== 'undefined') window.addEventListener('hashchange', () => { route.set(parse()); });
export function go(hash: string) {
  if (location.hash === hash) { route.set(parse()); return; }
  location.hash = hash;
}

// ── work + autosave ─────────────────────────────────────────────────────
export type SaveState = 'idle' | 'saving' | 'saved' | 'failed';
export const current = store<Work | null>(null);
export const saveState = store<SaveState>('idle');
let saveTimer = 0;
let saveSeq = 0;

/** Every change to the open work goes through here: new object for the UI, saved shortly after. */
export function commit(w: Work, save = true) {
  const next = { ...w };
  current.set(next);
  if (!save) return;
  clearTimeout(saveTimer);
  saveState.set('saving');
  const my = ++saveSeq;
  saveTimer = window.setTimeout(() => {
    saveWork(next).then(
      () => { if (my === saveSeq) saveState.set('saved'); },
      () => { if (my === saveSeq) saveState.set('failed'); },
    );
  }, 250);
}

// ── player snapshot hook ────────────────────────────────────────────────
export function usePlayer(): PlayerSnapshot {
  const [s, set] = useState(player.snap);
  useEffect(() => player.subscribe(set), []);
  return s;
}

// ── toasts & dialogs ────────────────────────────────────────────────────
export const toast = store<{ text: string; id: number } | null>(null);
let toastTimer = 0;
export function say(text: string) {
  toast.set({ text, id: Date.now() });
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.set(null), 4200);
}

export interface DialogSpec { title: string; body: string; ok: string; cancel?: string; danger?: boolean; resolve: (ok: boolean) => void }
export const dialog = store<DialogSpec | null>(null);
/** Custom confirm (never the browser's). */
export function ask(title: string, body: string, ok: string, cancel = '取消', danger = false): Promise<boolean> {
  return new Promise((resolve) => dialog.set({ title, body, ok, cancel, danger, resolve: (v) => { dialog.set(null); resolve(v); } }));
}

export const reducedMotion = (): boolean => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
