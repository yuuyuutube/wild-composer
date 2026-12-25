/** Where everything on the loom sits, and what a point on it means. Pure: numbers in, numbers out. */
import { BAR, BEAT, chordAt, mod, noteName, scaleOver, type Chord, type Key } from '@kit/theory';
import { nameIn } from '../../app/names';
import type { Ground, Note } from '@kit/types';
import type { Range } from '../../model/types';

/** What a height means: the real pitch, the place in the current chord's scale, the distance from its root, or just low / middle / high. */
export type View = 'pitch' | 'degree' | 'interval' | 'simple';
export interface Show { chords: boolean; drums: boolean; melody: boolean; backing: boolean }
export interface Strip { y: number; h: number }
export interface Frame { w: number; h: number; phone: boolean; /** Threads run from x0 to x1. */ x0: number; x1: number; ruler: Strip; top: Strip; melody: Strip; main: Strip; beam: Strip; stitch: Strip }
export interface Win { t0: number; /** Pixels per tick. */ per: number }
export interface Bounds { lo: number; hi: number }

export const LOW = 23, HIGH = 79;

export function frameOf(w: number, h: number, show: Show): Frame {
  const phone = w < 560, x0 = phone ? 30 : 38, x1 = w - (phone ? 8 : 16), ruler = { y: 0, h: phone ? 30 : 34 }, top = { y: ruler.h, h: phone ? 7 : 9 };
  const st = show.drums ? (phone ? 40 : 54) : 8, beam = { y: h - st - (phone ? 9 : 12), h: phone ? 9 : 12 }, peg = show.drums ? (phone ? 30 : 44) : 10;
  const my = top.y + top.h + 6, melody = { y: my, h: show.melody ? Math.round(Math.min(phone ? 46 : 74, h * 0.13)) : 0 }, a = my + melody.h + (phone ? 10 : 14);
  return { w, h, phone, x0, x1, ruler, top, melody, main: { y: a, h: Math.max(60, beam.y - peg - a) }, beam, stitch: { y: beam.y + beam.h, h: st } };
}

// ── time ──
export const X = (f: Frame, w: Win, t: number) => f.x0 + (t - w.t0) * w.per;
export const T = (f: Frame, w: Win, x: number) => w.t0 + (x - f.x0) / w.per;
/** Keep the window on the music: never before the start, never past the end, between one bar and everything. */
export function winOf(f: Frame, len: number, bars: number, t0: number): Win {
  const see = Math.min(Math.max(BAR / 2, bars * BAR), Math.max(BAR, len)), per = (f.x1 - f.x0) / see;
  return { t0: Math.min(Math.max(0, t0), Math.max(0, len - see)), per };
}
/** Zoom around a fixed screen point: the time under the fingers stays under them. */
export function zoomAt(f: Frame, w: Win, len: number, x: number, by: number): Win {
  const t = T(f, w, x), bars = (f.x1 - f.x0) / (w.per * by) / BAR, n = winOf(f, len, Math.min(16, Math.max(0.5, bars)), 0);
  return winOf(f, len, (f.x1 - f.x0) / n.per / BAR, t - (x - f.x0) / n.per);
}

// ── height ──
/** With unknown harmony everything is read from the key's first note. */
export const homeOf = (k: Key): Chord => ({ sym: '', root: k.root, bass: k.root, ints: [0, k.scale.includes(3) && !k.scale.includes(4) ? 3 : 4, 7], start: 0, dur: Infinity });
/** A note a hair before the barline already belongs to the next chord. */
export const chordFor = (g: Ground, t: number): Chord => (g.chords.length ? chordAt(g.chords, Math.min(g.len - 1, Math.max(0, t + 40))) : homeOf(g.key));
/** The chord's root where a bass would play it (E1–E♭2). */
const ref = (c: Chord) => 28 + mod(c.root - 28);
/** Scale step above the root: whole numbers are the seven places 1–7, halves are the notes between them. Monotonic. */
export function stepOf(k: Key, c: Chord, semis: number): number {
  const s = Math.round(semis), o = Math.floor(s / 12), r = mod(s), has = (i: number) => c.ints.some((x) => mod(x) === i), over = scaleOver(k, c).map((p) => mod(p - c.root)), minor = has(3) && !has(4), flat5 = has(6) && !has(7), dim = flat5 && has(9), low6 = !has(9) && over.includes(8) && !over.includes(9), major7 = has(11) || (!has(10) && over.includes(11));
  const at = [0, 0.5, 1, minor ? 2 : 1.5, minor ? 2.5 : 2, 3, flat5 ? 4 : 3.5, flat5 ? 4.5 : 4, low6 ? 5 : 4.6, dim ? 6 : low6 ? 5.5 : 5, dim ? 6.4 : major7 ? 5.6 : 6, dim ? 6.7 : major7 ? 6 : 6.5][r];
  return o * 7 + at;
}
/** Low below C2, middle C2–B2, high from C3; inside a zone the real order still shows, gently. */
const zone = (p: number) => { const z = p < 36 ? 0 : p < 48 ? 1 : 2, lo = [24, 36, 48][z], span = z === 2 ? 24 : 12; return z + 0.24 + 0.52 * Math.min(1, Math.max(0, (p - lo) / span)); };
/** Height of a pitch in the units of a view. Fractions of a semitone (slides) are drawn between the whole ones. */
export function unit(view: View, g: Ground, p: number, t: number): number {
  if (view === 'pitch') return p;
  const c = chordFor(g, t), a = Math.floor(p), f = p - a, one = (q: number) => (view === 'interval' ? q - ref(c) : view === 'degree' ? stepOf(g.key, c, q - ref(c)) : zone(q));
  return f ? one(a) * (1 - f) + one(a + 1) * f : one(a);
}
/** The visible heights: everything that sounds plus room to pull a note further, and stable while it still fits. */
export function boundsOf(view: View, g: Ground, sets: Note[][], prev?: Bounds): Bounds {
  if (view === 'simple') return { lo: 0, hi: 3 };
  const us = sets.flat().flatMap((n) => { const u = unit(view, g, n.p, n.t); return n.art === 'fall' ? [u, unit(view, g, n.p - 4, n.t)] : n.c?.length ? [u, ...n.c.map((c) => unit(view, g, n.p + c[1], n.t))] : [u]; }), least = view === 'degree' ? 12.5 : 21, pad = view === 'degree' ? 1.5 : 2.6;
  const a = us.length ? Math.min(...us) : unit(view, g, 28, 0), b = us.length ? Math.max(...us) : unit(view, g, 28, 0) + least - 2 * pad;
  if (prev && a - prev.lo >= pad * 0.6 && prev.hi - b >= pad * 0.6 && prev.hi - prev.lo <= Math.max(least, b - a + 2 * pad) + pad * 2.5) return prev;
  const more = Math.max(0, least - (b - a + 2 * pad));
  return { lo: a - pad - more * 0.4, hi: b + pad + more * 0.6 };
}
export const yOf = (f: Frame, b: Bounds, u: number) => f.main.y + f.main.h * (1 - (u - b.lo) / (b.hi - b.lo));
export const uOf = (f: Frame, b: Bounds, y: number) => b.lo + (b.hi - b.lo) * (1 - (y - f.main.y) / f.main.h);
/** One step of the view in pixels. */
export const rowH = (f: Frame, b: Bounds, view: View) => (view === 'simple' ? f.main.h / 24 : f.main.h / (b.hi - b.lo));
/** The whole pitch whose height is nearest to a point. */
export function pitchAt(view: View, g: Ground, f: Frame, b: Bounds, y: number, t: number): number {
  const u = uOf(f, b, y); if (view === 'pitch') return Math.min(HIGH, Math.max(LOW, Math.round(u)));
  let best = LOW, d = Infinity; for (let p = LOW; p <= HIGH; p++) { const e = Math.abs(unit(view, g, p, t) - u); if (e < d - 1e-6) { d = e; best = p; } } return best;
}

// ── what the heights are called ──
export interface Row { u: number; name: string; /** 2 = the root (or an octave line), 1 = a chord note. */ w: 0 | 1 | 2 }
const DEG = ['根', '♭2', '2', '♭3', '3', '4', '♭5', '5', '♯5', '6', '♭7', '7'];
export const degreeName = (c: Chord, p: number) => { const i = mod(Math.round(p) - c.root); return i === 8 && !c.ints.some((x) => mod(x) === 8) ? '♭6' : DEG[i]; };
/** Names at the left edge. In pitch view only the notes this line really uses, the most used first, as many as fit. */
export function rowsOf(view: View, line: Note[], f: Frame, b: Bounds, key?: Key): Row[] {
  const call = (p: number) => (key ? nameIn(p, key) : noteName(p));
  if (view === 'simple') return ['低', '中', '高'].map((name, i) => ({ u: i + 0.5, name, w: 1 as const }));
  const out: Row[] = [], gap = f.phone ? 13 : 14, put = (r: Row) => { if (r.u > b.lo + 0.4 && r.u < b.hi - 0.4 && out.every((x) => Math.abs(x.u - r.u) * (f.main.h / (b.hi - b.lo)) >= gap)) out.push(r); };
  if (view === 'pitch') { const use = new Map<number, number>(); for (const n of line) use.set(Math.round(n.p), (use.get(Math.round(n.p)) ?? 0) + n.d); for (const [p] of [...use].sort((x, y) => y[1] - x[1] || x[0] - y[0])) put({ u: p, name: call(p), w: 1 }); if (!line.length) for (let p = 24; p < HIGH; p += 12) put({ u: p, name: call(p), w: 1 }); return out; }
  for (let o = -3; o < 5; o++) if (view === 'degree') { put({ u: o * 7, name: '根', w: 2 }); for (const [i, n] of [[2, '三'], [4, '五'], [6, '七']] as const) put({ u: o * 7 + i, name: n, w: 1 }); } else { put({ u: o * 12, name: '根', w: 2 }); for (const i of [7, 4, 10, 3, 11]) put({ u: o * 12 + i, name: DEG[i], w: i === 7 ? 1 : 0 }); }
  return out;
}
/** The chord's own heights inside its band, for the faint guide threads. */
export function guides(view: View, g: Ground, c: Chord, b: Bounds): Row[] {
  if (view === 'simple') return [];
  const out: Row[] = []; for (let p = LOW - 6; p <= HIGH + 6; p++) { const i = mod(p - c.root); if (!c.ints.some((x) => x < 12 && mod(x) === i)) continue; const u = unit(view, g, p, c.start); if (u > b.lo && u < b.hi) out.push({ u, name: '', w: i === 0 ? 2 : 1 }); } return out;
}
/** What a chord does in the key: home, away, or pulling back. Only used to pick between close shades of paper. */
export function jobOf(k: Key, c: Chord): 0 | 1 | 2 | 3 { const i = mod(c.root - k.root); return ([0, 3, 4, 9, 8].includes(i) ? 0 : [2, 5].includes(i) ? 1 : [7, 11, 10].includes(i) ? 2 : 3) as 0 | 1 | 2 | 3; }

// ── touching ──
export type Zone = 'ruler' | 'edgeA' | 'edgeB' | 'drums' | 'main';
export function zoneAt(f: Frame, w: Win, range: Range | null, x: number, y: number, touch: boolean): Zone {
  if (y < f.ruler.h + f.top.h + (touch ? 6 : 0)) { if (range) { const r = touch ? 22 : 9, a = Math.abs(x - X(f, w, range.a)), b = Math.abs(x - X(f, w, range.b)); if (Math.min(a, b) <= r) return a < b ? 'edgeA' : 'edgeB'; } return 'ruler'; }
  return y > f.beam.y - 2 && f.stitch.h > 20 ? 'drums' : 'main';
}
export interface Hit { id: string; part: 'body' | 'tail' }
/** Which note is under the finger. Generous above and below, strict sideways so that empty time stays writable. */
export function hitNote(line: Note[], sel: ReadonlySet<string>, at: { f: Frame; w: Win; yOf: (n: Note) => number }, x: number, y: number, touch: boolean): Hit | null {
  const ry = touch ? 22 : 12; let best: Hit | null = null, d = Infinity;
  for (const n of line) {
    const a = X(at.f, at.w, n.t), b = Math.max(a + 9, X(at.f, at.w, n.t + n.d)), dy = Math.abs(at.yOf(n) - y); if (dy > ry) continue;
    const one = sel.size === 1 && sel.has(n.id), out = one ? (touch ? 34 : 18) : 5; if (x < a - 6 || x > b + out) continue;
    const grip = b - a >= (touch ? 44 : 22) ? Math.min(touch ? 22 : 10, (b - a) * 0.35) : 0, part = x > b - grip && (one || grip > 0) && (x > b - grip) ? 'tail' : 'body', e = dy + (x > b ? (x - b) * 0.6 + 6 : 0) + (x < a ? a - x : 0);
    if (e < d) { d = e; best = { id: n.id, part: one && x > b ? 'tail' : part }; }
  }
  return best;
}
export const inBox = (line: Note[], at: { f: Frame; w: Win; yOf: (n: Note) => number }, x0: number, y0: number, x1: number, y1: number): string[] => { const [a, b] = x0 < x1 ? [x0, x1] : [x1, x0], [c, d] = y0 < y1 ? [y0, y1] : [y1, y0]; return line.filter((n) => { const y = at.yOf(n); return X(at.f, at.w, n.t + n.d) >= a && X(at.f, at.w, n.t) <= b && y >= c - 3 && y <= d + 3; }).map((n) => n.id); };
export const beatAt = (t: number, len: number, step = BEAT) => Math.min(len, Math.max(0, Math.round(t / step) * step));
