/**
 * One-click hand-over between 01 MELODY PAINT and 02 CHORD PALETTE (same track,
 * same site). The work travels as an ordinary WMF file in localStorage; the
 * other app is opened at `#handoff=<id>`, reads it once and removes it. Nothing
 * leaves the browser.
 *
 * Only works where both apps share an origin (the deployed site:
 * …/claude/ and …/claude/02-chord-palette/). Anywhere else — the two dev
 * servers, a full storage — the caller falls back to downloading the file.
 */

const KEY = 'wild-composer-claude:handoff';
/** A hand-over left behind (e.g. the other page never opened) is ignored after this. */
const TTL_MS = 10 * 60 * 1000;

export type HandoffIntent = 'free' | 'guide';

export interface Handoff {
  id: string;
  from: Tool;
  at: number;
  title: string;
  /** The work as WMF text ('' when only a rhythm travels). */
  wmf: string;
  intent: HandoffIntent;
  /** A rhythm (WRF text), to or from 03 RHYTHM STAMP. */
  wrf?: string;
  /** An instrument (`.wild-instrument.json` text), from 06 SOUND SCULPTURE. */
  wif?: string;
  /** Where to land in the receiving tool (e.g. which journey); unknown values are ignored. */
  aim?: string;
  /** Where the result should go back to (the tool, and which work / clip there). */
  back?: { tool: Exclude<Tool, '03'>; key?: string; workId?: string; songId?: string; clipId?: string | null; sectionId?: string | null; title?: string };
}

/** Where the other app lives, if it can be reached with the same storage; null otherwise. */
export function siblingUrl(to: '01' | '02', href: string = typeof location !== 'undefined' ? location.href : ''): string | null {
  if (!href) return null;
  const u = new URL(href);
  u.hash = '';
  u.search = '';
  const path = u.pathname.replace(/index\.html$/, '');
  if (to === '01') {
    // 02 is deployed inside 01's folder: …/claude/02-chord-palette/
    const m = /^(.*\/)02-chord-palette\/$/.exec(path);
    if (!m) return null;
    u.pathname = m[1];
    return u.toString();
  }
  // a dev server or bare preview at the site root has no 02 inside it
  if (path === '/' || /\/02-chord-palette\/$/.test(path) || !path.endsWith('/')) return null;
  u.pathname = `${path}02-chord-palette/`;
  return u.toString();
}

export type Tool = '01' | '02' | '03' | '04' | '05' | '06' | '07' | '08';
const SUB: Record<Exclude<Tool, '01'>, string> = { '02': '02-chord-palette/', '03': '03-rhythm-stamp/', '04': '04-music-collage/', '05': '05-melody-garden/', '06': '06-sound-sculpture/', '07': '07-bass-weaver/', '08': '08-melodic-dialogue/' };

/**
 * Where another tool lives on the deployed site (01 at …/claude/, the others in sub-folders of it),
 * or null when it cannot be reached with the same storage (dev servers, a bare preview).
 * `siblingUrl` above is kept as it was for 01 ↔ 02.
 */
export function toolUrl(to: Tool, href: string = typeof location !== 'undefined' ? location.href : ''): string | null {
  if (!href) return null;
  const u = new URL(href);
  u.hash = '';
  u.search = '';
  const path = u.pathname.replace(/index\.html$/, '');
  if (!path.endsWith('/') || path === '/') return null;
  // the 01 folder: strip a known sub-folder, otherwise this page IS 01
  const m = /^(.*\/)(02-chord-palette|03-rhythm-stamp|04-music-collage|05-melody-garden|06-sound-sculpture|07-bass-weaver|08-melodic-dialogue)\/$/.exec(path);
  const base = m ? m[1] : path;
  if (base === '/' && !m) return null;
  u.pathname = to === '01' ? base : `${base}${SUB[to]}`;
  if (u.pathname === path) return null;
  return u.toString();
}

/** Store a hand-over. Throws when storage is unavailable or full (the caller downloads instead). */
export function putHandoff(h: Omit<Handoff, 'id' | 'at'>): Handoff {
  const full: Handoff = { ...h, id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`, at: Date.now() };
  localStorage.setItem(KEY, JSON.stringify(full));
  return full;
}

/** Take the hand-over this page was opened for (read once, then removed). */
export function takeHandoff(id: string): Handoff | null {
  let raw: string | null = null;
  try { raw = localStorage.getItem(KEY); } catch { return null; }
  if (!raw) return null;
  let h: Handoff | null = null;
  try { h = JSON.parse(raw) as Handoff; } catch { h = null; }
  if (!h || h.id !== id) return null;
  try { localStorage.removeItem(KEY); } catch { /* already gone */ }
  if (Date.now() - h.at > TTL_MS || typeof h.wmf !== 'string') return null;
  return h;
}

/** `#handoff=<id>` or `#handoff=<id>&guide` → what to open. */
export function handoffFromHash(hash: string = typeof location !== 'undefined' ? location.hash : ''): { id: string; intent: HandoffIntent } | null {
  const m = /^#handoff=([a-z0-9]+)(&guide)?$/.exec(hash);
  return m ? { id: m[1], intent: m[2] ? 'guide' : 'free' } : null;
}

/** Remove the hash so a reload does not try again. */
export function clearHandoffHash() {
  if (typeof history !== 'undefined' && location.hash.startsWith('#handoff=')) history.replaceState(null, '', location.pathname + location.search);
}
