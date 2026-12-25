/** The nine small experiments as plain functions: what the hand set → a whole bass line. Every result is an ordinary line that can be kept. */
import { note } from '@kit/ground';
import { BAR, BEAT, mod } from '@kit/theory';
import type { Ground, Note } from '@kit/types';
import { clock, harmAt } from '../model/core';
import type { Range } from '../model/types';
import { guard, splice, within, type Work } from './work';

export const S16 = BEAT / 4;
/** Where a bass player's hand would find this chord's root: from low E up. */
export const low = (pc: number, from = 28) => from + mod(pc - from);
const put = (w: Work, r: Range, ns: Note[]) => splice(w, ns, r);
/** The same note, given an id that stays put while the hand is still changing its mind. */
const at = (k: string, t: number, d: number, p: number, v: number, x: Partial<Note> = {}): Note => ({ ...note(t, d, p, v, x), id: `toy-${k}-${t}` });

/** 有跟沒有: whole bars of bass come and go. */
export const gate = (w: Work, r: Range, off: ReadonlySet<number>): Note[] => put(w, r, w.line.filter((n) => within(n.t, r) && !off.has(Math.floor(n.t / BAR))));

/** One chord, another floor under it: the same two-beat pulse on whichever chord note is chosen. */
export function floor(w: Work, r: Range, deg: number, up: boolean): Note[] { const h = harmAt(w.ground, r.a), pc = mod(h.root + deg), p = low(pc) + (up ? 12 : 0), out: Note[] = []; for (let t = r.a; t < r.b; t += BEAT * 2) out.push(at('floor', t, Math.min(BEAT * 1.85, r.b - t), p, t === r.a ? 0.85 : 0.72)); return put(w, r, out); }

/** One bar of sixteen places: 0 rest, 1 soft, 2 full, 3 ghost. The pattern repeats; the pitch is each chord's root. */
export function grid(w: Work, r: Range, cells: number[], long: boolean, k: string, one?: number): Note[] {
  const out: Note[] = [], g = w.ground; for (let b = r.a; b < r.b; b += BAR) for (let i = 0; i < 16; i++) { const c = cells[i]; if (!c) continue; let j = i + 1; while (j < 16 && !cells[j]) j++; const t = clock(b + i * S16, g.feel); if (t >= r.b) continue; const room = clock(b + j * S16, g.feel) - t; out.push(at(k, t, c === 3 ? S16 * 0.6 : Math.min(r.b - t, long ? room * 0.94 : Math.min(room, BEAT / 2) * 0.7), one ?? low(harmAt(g, t).root), c === 2 ? 0.88 : c === 1 ? 0.62 : 0.4, c === 3 ? { art: 'ghost' } : {})); } return put(w, r, out);
}
/** Which of the sixteen places the big drum uses in most bars. */
export function kickCells(g: Ground): number[] { const n = Math.max(1, Math.round(g.len / BAR)), count = Array(16).fill(0) as number[]; for (const h of g.drums) if (/kick|taiko/i.test(h.s)) count[Math.round(((h.t % BAR) + BAR) % BAR / S16) % 16]++; return count.map((c) => (c >= n * 0.4 ? 1 : 0)); }

/** One rhythm, other pitches: the heights of one bar of notes, read as steps of whatever chord is sounding. */
export const STEPS = ['低八度', '根音', '三音', '五音', '七音', '高八度'];
const height = (g: Ground, t: number, s: number) => { const h = harmAt(g, t), root = low(h.root, 31), ints = [...h.c.ints].map((i) => mod(i)).sort((a, b) => a - b), pick = (lo: number, hi: number, d: number) => ints.find((i) => i >= lo && i <= hi) ?? d; return s === 0 ? root - 12 >= 28 ? root - 12 : root : s === 1 ? root : s === 2 ? root + pick(2, 5, 4) : s === 3 ? root + pick(6, 8, 7) : s === 4 ? root + pick(9, 11, 9) : root + 12; };
/** The rhythm to play with: the first bar of the stretch, or a plain one when it is empty. */
export function onsets(w: Work, r: Range): Array<{ t: number; d: number; v: number }> { const ns = w.line.filter((n) => n.t >= r.a - 60 && n.t < r.a + BAR - 60 && n.art !== 'ghost').slice(0, 8); return ns.length > 1 ? ns.map((n) => ({ t: n.t - r.a, d: n.d, v: n.v })) : [0, 1.5, 2, 3, 3.5].map((b) => ({ t: clock(b * BEAT, w.ground.feel), d: BEAT * 0.45, v: b % 2 ? 0.68 : 0.82 })); }
export const heights = (w: Work, r: Range, on: ReturnType<typeof onsets>, hs: number[]): Note[] => { const out: Note[] = []; for (let b = r.a; b < r.b; b += BAR) on.forEach((o, i) => { const t = Math.max(0, b + o.t); if (t < r.b) out.push(at(`h${i}`, t, Math.min(o.d, r.b - t), height(w.ground, t + 40, hs[i] ?? 1), o.v)); }); return put(w, r, out); };

/** The places where the tune breathes for at least half a beat. */
export function breaths(g: Ground, r: Range): Range[] { const m = g.melody?.notes ?? []; if (!m.length) return []; const out: Range[] = []; let end = r.a; for (const n of [...m].sort((a, b) => a.t - b.t)) { if (n.t + n.d <= r.a) continue; if (n.t >= r.b) break; if (n.t - end >= BEAT * 0.45) out.push({ a: end, b: n.t }); end = Math.max(end, n.t + n.d); } if (r.b - end >= BEAT * 0.45) out.push({ a: end, b: r.b }); return out; }
/** Long roots while the tune sings; in the chosen breaths a small figure that climbs to the next root. */
export function answers(w: Work, r: Range, on: ReadonlySet<number>): Note[] {
  const g = w.ground, gaps = breaths(g, r).filter((_, i) => on.has(i)), out: Note[] = []; for (let b = r.a; b < r.b; b += BAR) for (const t of harmonies(g, b, Math.min(r.b, b + BAR))) { const wall = gaps.find((q) => q.b > t.a && q.a < t.b), z = wall ? Math.max(t.a, Math.ceil(wall.a / (BEAT / 2)) * (BEAT / 2)) : t.b; if (z - t.a > BEAT / 3) out.push(at('long', t.a, (z - t.a) * 0.92, low(harmAt(g, t.a).root), 0.74)); }
  for (const q of gaps) { const a = Math.ceil(q.a / (BEAT / 2)) * (BEAT / 2), n = Math.min(6, Math.floor((q.b - a) / (BEAT / 2))); if (n < 1) continue; const goal = low(harmAt(g, Math.min(g.len - 1, q.b)).root), shape = [1, 2, 3, 5, 3, 2]; for (let i = 0; i < n; i++) { const t = clock(a + i * (BEAT / 2), g.feel), last = i === n - 1 && n > 1; out.push(at('ans', t, BEAT * 0.42, last ? goal + (goal > 30 ? -1 : 1) : height(g, t, shape[i]), i ? 0.7 : 0.8)); } }
  return put(w, r, out.sort((x, y) => x.t - y.t).filter((n, i, l) => !i || n.t - l[i - 1].t > 40).map((n, i, l) => ({ ...n, d: Math.min(n.d, (l[i + 1]?.t ?? r.b) - n.t) })));
}
const harmonies = (g: Ground, a: number, b: number): Range[] => { const cs = g.chords.filter((c) => c.start < b && c.start + c.dur > a); return cs.length ? cs.map((c) => ({ a: Math.max(a, c.start), b: Math.min(b, c.start + c.dur) })) : [{ a, b }]; };

/** Fewer and fewer: what carries the least goes first, and what stays may ring a little longer into the room it was given. */
export function fewer(w: Work, r: Range, share: number): Note[] {
  const ns = w.line.filter((n) => within(n.t, r)), g = w.ground, load = (n: Note) => { const x = ((n.t % BAR) + BAR) % BAR, near = (s: number) => Math.min(x % s, s - (x % s)) < 90, turn = g.chords.some((c) => Math.abs(c.start - n.t) < 130), kick = g.drums.some((h) => /kick|taiko/i.test(h.s) && Math.abs(h.t - n.t) < 75); return (turn ? 6 : 0) + (near(BAR) ? 3 : near(BAR / 2) ? 2 : near(BEAT) ? 1 : 0) + (kick ? 1.500 : 0) + n.v + Math.min(1, n.d / BEAT) + (n.art === 'ghost' ? -3 : 0); };
  const keep = new Set([...ns].sort((a, b) => load(b) - load(a) || a.t - b.t).slice(0, Math.max(1, Math.round(ns.length * share))).map((n) => n.id)); return guard(w.line, w.line.filter((n) => !within(n.t, r) || keep.has(n.id) || n.lock), w.regions);
}
