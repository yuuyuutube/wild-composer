/** What each gesture does to the notes. Pure; the input is never changed and a locked note never moves. */
import { BAR, BEAT, swing, type Feel } from '@kit/theory';
import { degreeIn, nameIn } from '../../app/names';
import type { Ground, Note } from '@kit/types';
import { chordFor, degreeName, HIGH, LOW } from './layout';

export type Phase = 'live' | 'done' | 'cancel';
/** `note` carries the raw time under the finger and a whole pitch; what comes back is where it goes. */
export interface SnapCtx { how: 'add' | 'move' | 'length' | 'slide' | 'key'; /** The note before the gesture, when there was one. */ from: Note | null; /** The other notes. */ line: Note[]; /** −1 / 1 when a key asks for the next allowed pitch below / above. */ dir?: -1 | 1 }
export type Snap = (note: Note, ctx: SnapCtx) => Note;
export interface Pt { t: number; p: number }

const LEAST = 60, sort = (ns: Note[]) => [...ns].sort((a, b) => a.t - b.t || a.p - b.p);
/** Sixteenths; in swing the two places a triplet leaves for an off-beat. */
export function gridAt(t: number, feel: Feel): number {
  if (feel === 'straight') return Math.round(t / 240) * 240;
  const b = Math.floor(t / BEAT); let best = b * BEAT; for (const x of [b, b + 1 / 3, b + 2 / 3, b + 1]) if (Math.abs(x * BEAT - t) < Math.abs(best - t)) best = Math.round(x * BEAT); return best;
}
/** Used when the caller has no magnet of its own: whole semitones, a plain grid. */
export const plainSnap = (feel: Feel): Snap => (n, c) => ({ ...n, p: Math.round(n.p), ...(c.how === 'add' || c.how === 'move' ? { t: gridAt(n.t, feel) } : {}), ...(c.how === 'length' ? { d: Math.max(120, gridAt(n.t + n.d, feel) - n.t) } : {}) });

/**
 * One string at a time: a note that lands on another takes its place. The earlier one is let go when the new one starts,
 * the new one ends where the next begins, and one starting at the same moment is replaced. A locked note always wins; null = no room.
 */
export function settle(line: Note[], ids: ReadonlySet<string>): Note[] | null {
  let rest = line.filter((n) => !ids.has(n.id)); const out: Note[] = [];
  for (const m0 of sort(line.filter((n) => ids.has(n.id)))) {
    let m = m0;
    for (const o of sort(rest)) {
      if (o.t >= m.t + m.d || o.t + o.d <= m.t || m.lock) continue;
      if (o.lock) { if (o.t - m.t >= LEAST) m = { ...m, d: o.t - m.t }; else { const t = o.t + o.d, d = m.t + m.d - t; if (d < LEAST) return null; m = { ...m, t, d }; } }
      else if (o.t < m.t - 15) { const d = m.t - o.t; rest = d < LEAST ? rest.filter((x) => x !== o) : rest.map((x) => (x === o ? { ...o, d } : x)); }
      else if (o.t - m.t >= LEAST) m = { ...m, d: o.t - m.t };
      else rest = rest.filter((x) => x !== o);
    }
    out.push(m === m0 ? m0 : { ...m, ...(m.c && m.d < m0.d ? { c: m.c.filter(([t]) => t <= m.d) } : {}) });
  }
  const s = sort(out); for (let i = 0; i + 1 < s.length; i++) if (s[i].t + s[i].d > s[i + 1].t && !s[i].lock && s[i + 1].t - s[i].t >= LEAST && !(line.find((n) => n.id === s[i].id)!.t + line.find((n) => n.id === s[i].id)!.d > line.find((n) => n.id === s[i + 1].id)!.t)) s[i] = { ...s[i], d: s[i + 1].t - s[i].t };
  return sort([...rest, ...s]);
}
/** Move the chosen notes together. The group stops as one at the edges. */
export function move(line: Note[], ids: ReadonlySet<string>, dt: number, dp: number, len: number): Note[] | null {
  const m = line.filter((n) => ids.has(n.id) && !n.lock); if (!m.length || (!dt && !dp)) return line;
  const t = Math.round(Math.min(Math.max(dt, -Math.min(...m.map((n) => n.t))), len - Math.max(...m.map((n) => n.t + Math.min(n.d, 240))))), p = Math.min(Math.max(dp, LOW - Math.min(...m.map((n) => n.p))), HIGH - Math.max(...m.map((n) => n.p))), go = new Set(m.map((n) => n.id));
  return settle(line.map((n) => (go.has(n.id) ? { ...n, t: n.t + t, p: n.p + p, d: Math.min(n.d, len - n.t - t) } : n)), go);
}
/** Change where notes end. A note never grows over the next one. */
export function stretch(line: Note[], ids: ReadonlySet<string>, by: number, len: number): Note[] {
  const s = sort(line); return s.map((n, i) => { if (!ids.has(n.id) || n.lock) return n; const next = s.slice(i + 1).find((x) => x.t > n.t + 15)?.t ?? len, d = Math.round(Math.min(next - n.t, Math.max(120, n.d + by))); return d === n.d ? n : { ...n, d, ...(n.c ? { c: n.c.filter(([t]) => t <= d) } : {}) }; });
}
export const press = (line: Note[], ids: ReadonlySet<string>, by: number) => line.map((n) => (ids.has(n.id) && !n.lock ? { ...n, v: Math.round(Math.min(1, Math.max(0.05, n.v + by)) * 100) / 100 } : n));
export const erase = (line: Note[], ids: ReadonlySet<string>) => line.filter((n) => !ids.has(n.id) || n.lock);
export const add = (line: Note[], n: Note, len: number): Note[] | null => (n.t < 0 || n.t >= len ? null : settle([...line, { ...n, d: Math.min(n.d, len - n.t) }], new Set([n.id])));
/** All locked → let go; otherwise lock all. */
export function pin(line: Note[], ids: ReadonlySet<string>): Note[] { const on = !line.filter((n) => ids.has(n.id)).every((n) => n.lock); return line.map((n) => { if (!ids.has(n.id)) return n; const { lock: _, ...r } = n; return on ? { ...r, lock: true } : r; }); }
/** Slide into a note: from the one before it (or from just under it). Again = without. */
export const slideInto = (line: Note[], id: string) => line.map((n): Note => { if (n.id !== id || n.lock) return n; const { art, c: _, ...r } = n; return art === 'slide' ? r : { ...r, art: 'slide' as const }; });
/** Bend a note from the place it was held to another pitch at its end. Pulling it back to where it was takes the bend away. */
export function bend(line: Note[], id: string, at: number, by: number): Note[] {
  return line.map((n) => { if (n.id !== id || n.lock) return n; const { c: _, ...r } = n; if (!by) return r; const a = Math.round(Math.min(Math.max(0, at - n.t), n.d * 0.7)), b = Math.round(Math.min(n.d, a + Math.max(120, (n.d - a) * 0.7))); return { ...r, c: [...(a > 0 ? [[0, 0] as [number, number]] : []), [a, 0], [b, by]] }; });
}
/** A copy right after the chosen notes, moved by whole beats so it keeps its place in the bar. Null when a locked note is in the way. */
export function copy(line: Note[], ids: ReadonlySet<string>, len: number, id: (n: Note) => string): { line: Note[]; ids: string[] } | null {
  const m = line.filter((n) => ids.has(n.id)); if (!m.length) return null; const a = Math.floor(Math.min(...m.map((n) => n.t)) / BEAT + 0.02) * BEAT, b = Math.max(...m.map((n) => n.t + n.d)), by = Math.max(BEAT, Math.ceil((b - a) / BEAT - 0.05) * BEAT);
  const made = m.filter((n) => n.t + by < len).map((n) => { const { lock: _, ...r } = n; return { ...r, id: id(n), t: n.t + by, d: Math.min(n.d, len - n.t - by) }; }); if (!made.length) return null;
  const out = settle([...line, ...made], new Set(made.map((n) => n.id))); return out && { line: out, ids: made.map((n) => n.id) };
}
/** A drawn stroke replaces what it passes over. Locked notes stay, and the new line leaves them their room. */
export function over(line: Note[], made: Note[], a: number, b: number): Note[] {
  const stay = line.flatMap((n) => { if (n.lock || n.t >= b || n.t + n.d <= a) return [n]; return n.t < a - 15 && a - n.t >= LEAST ? [{ ...n, d: a - n.t }] : []; }), locks = stay.filter((n) => n.lock);
  const fit = made.flatMap((m) => { let n: Note | null = m; for (const l of locks) { if (!n || l.t >= n.t + n.d || l.t + l.d <= n.t) continue; if (l.t - n.t >= 120) n = { ...n, d: l.t - n.t }; else { const t: number = l.t + l.d, d: number = n.t + n.d - t; n = d >= 120 ? { ...n, t, d } : null; } } return n ? [n] : []; });
  return sort([...stay, ...fit]);
}
/** A stroke drawn backwards reads forwards; each moment keeps its last height. */
export function tidy(pts: Pt[]): Pt[] { const m = new Map<number, number>(); for (const q of pts) m.set(Math.round(q.t / 30) * 30, q.p); return [...m].sort((a, b) => a[0] - b[0]).map(([t, p]) => ({ t, p })); }
/** Without a sketcher: eighths under the stroke, equal neighbours joined. */
export function plainSketch(pts: Pt[], feel: Feel, id: (i: number) => string): Note[] {
  const s = tidy(pts); if (!s.length) return []; const a = Math.floor(s[0].t / 480), b = Math.max(a + 1, Math.ceil(s.at(-1)!.t / 480)), out: Note[] = [];
  for (let i = a; i < b; i++) { const m = (i + 0.5) * 480, p = Math.round(s.reduce((x, y) => (Math.abs(y.t - m) < Math.abs(x.t - m) ? y : x)).p), t = swing(i * 480, feel), e = swing((i + 1) * 480, feel), l = out.at(-1); if (l && l.p === p) l.d = Math.round((e - l.t) * 0.96); else out.push({ id: id(i - a), t, d: Math.round((e - t) * 0.92), p, v: i % 2 ? 0.68 : 0.8 }); }
  return out;
}
/** The next note in time, or null past either end (so Tab can leave). */
export function step(line: Note[], id: string | null, dir: 1 | -1): string | null { const s = sort(line), i = s.findIndex((n) => n.id === id); return (id === null || i < 0 ? s[dir > 0 ? 0 : s.length - 1] : s[i + dir])?.id ?? null; }

const ARTS: Record<string, string> = { legato: '連著', staccato: '短', accent: '重', ghost: '死音', mute: '悶', slap: '拍弦', slide: '滑進來', fall: '往下掉' };
const beats = (d: number) => { const b = Math.round((d / BEAT) * 4) / 4; return b < 0.25 ? '不到四分之一拍' : `${b} 拍`; };
/** One note, for people who listen to the screen. */
export function describe(g: Ground, n: Note): string {
  const c = g.chords.length ? chordFor(g, n.t) : null, bt = (n.t % BAR) / BEAT + 1;
  return `第 ${Math.floor(n.t / BAR) + 1} 小節第 ${Math.round(bt * 100) / 100} 拍，${nameIn(n.p, g.key)}${c ? `，${c.sym} 的${degreeIn(degreeName(c, n.p), n.p, g.key)}${degreeName(c, n.p) === '根' ? '音' : ''}` : ''}，${beats(n.d)}，力度 ${Math.round(n.v * 100)}${n.art ? `，${ARTS[n.art]}` : ''}${n.lock ? '，鎖住' : ''}`;
}
