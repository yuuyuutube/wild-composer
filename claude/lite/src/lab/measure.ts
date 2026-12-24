/** Numbers for telling two materials apart. Read from the finished notes, not from the names. Pure. */
import { BAR, BEAT, mod, type Feel } from '../music/theory';
import type { H, N, SecDef, SectionMusic } from '../music/types';

/** Undo the swing clock, so patterns are compared on paper positions. */
export function written(t: number, feel: Feel): number {
  if (feel === 'straight') return t;
  const b = Math.floor(t / BEAT), f = t / BEAT - b;
  return (b + (f <= 2 / 3 ? f * 0.75 : 0.5 + (f - 2 / 3) * 1.5)) * BEAT;
}
/** Sixteenth-note cell of a sound (a strummed chord counts once). */
export const cell = (t: number, feel: Feel) => Math.round(written(t, feel) / 240);
export const cells = (ts: number[], feel: Feel) => [...new Set(ts.map((t) => cell(t, feel)))].sort((a, b) => a - b);
/** "x..x…" for the given bars, one group per bar. */
export function grid(ts: number[], feel: Feel, bars: number): string {
  const s = new Set(cells(ts, feel));
  return Array.from({ length: bars }, (_, b) => Array.from({ length: 16 }, (_x, i) => (s.has(b * 16 + i) ? 'x' : '.')).join('')).join(' ');
}
/** 0 = the same places, 1 = nothing shared. */
export function far(a: Iterable<number | string>, b: Iterable<number | string>): number {
  const A = new Set(a), B = new Set(b), both = [...A].filter((x) => B.has(x)).length, any = new Set([...A, ...B]).size;
  return any ? 1 - both / any : 0;
}
export const barsIn = (s: SectionMusic) => Math.round(s.chords.reduce((m, c) => Math.max(m, c.start + c.dur), 0) / BAR);
export const notesOf = (s: SectionMusic, role: string): N[] => s.parts.filter((p) => p.role === role).flatMap((p) => p.notes).sort((a, b) => a.t - b.t || a.p - b.p);

/** Contour: the direction and size class of each move. */
export const moves = (ns: N[]) => ns.slice(1).map((n, i) => n.p - ns[i].p);
export const contour = (ns: N[]) => moves(ns).map((g) => (g === 0 ? '→' : g > 0 ? (g > 4 ? '⇑' : '↑') : g < -4 ? '⇓' : '↓')).join('');
/** Pitch heard at every half beat relative to the phrase's own middle; null in silence. */
export function curve(ns: N[], bars = 4): Array<number | null> {
  return Array.from({ length: bars * 8 }, (_, i) => { const t = i * 480 + 200; const n = ns.find((x) => t >= x.t && t < x.t + x.d); return n ? n.p : null; });
}
/** Average distance in semitones between two lines after moving one onto the other's average (transposition does not count). */
export function shapeGap(a: N[], b: N[], bars = 4): number {
  const A = curve(a, bars), B = curve(b, bars), idx = A.map((_, i) => i).filter((i) => A[i] !== null && B[i] !== null);
  if (!idx.length) return 12;
  const ma = idx.reduce((m, i) => m + A[i]!, 0) / idx.length, mb = idx.reduce((m, i) => m + B[i]!, 0) / idx.length;
  return idx.reduce((m, i) => m + Math.abs(A[i]! - ma - B[i]! + mb), 0) / idx.length;
}
export interface LineFacts { count: number; mean: number; rest: number; lo: number; hi: number; leaps: number; steps: number; grid: string; contour: string }
export function line(ns: N[], feel: Feel, bars = 4): LineFacts {
  const g = moves(ns), len = ns.reduce((m, n) => m + n.d, 0);
  return { count: ns.length, mean: ns.length ? len / ns.length / BEAT : 0, rest: Math.max(0, 1 - len / (bars * BAR)), lo: Math.min(...ns.map((n) => n.p)), hi: Math.max(...ns.map((n) => n.p)), leaps: g.filter((x) => Math.abs(x) > 4).length, steps: g.filter((x) => x && Math.abs(x) <= 2).length, grid: grid(ns.map((n) => n.t), feel, bars), contour: contour(ns) };
}

/** What a drum does in the pattern, whatever it is made of: low, backbeat, or time-keeping. */
export const band = (s: string): 'low' | 'mid' | 'top' => (/^(kick|kickSoft|chipKick|taiko|tomLow|conga|woodLow)$/.test(s) ? 'low' : /^(snare|snareSoft|chipSnare|clap|rim|snap|tomMid|tomHigh|bongo|clave|woodHigh|cowbell)$/.test(s) ? 'mid' : 'top');
export const drumMap = (hs: H[], feel: Feel) => new Set(hs.map((h) => `${band(h.s)}${cell(h.t, feel)}`));
/** Strokes that carry the beat, without quiet ghost notes. */
export const accents = (hs: H[], feel: Feel) => new Set(hs.filter((h) => h.v >= 0.5).map((h) => `${band(h.s)}${cell(h.t, feel)}`));
export const drumOnsets = (hs: H[], feel: Feel) => cells(hs.map((h) => h.t), feel);

export const chordPath = (s: SectionMusic, root: number) => s.chords.map((c) => `${mod(c.root - root)}:${c.ints.filter((i) => i < 12).join('.')}@${c.start}`);
/** Everything one section does to the ear, as plain facts (no names, no patches, no levels). */
export const secKey = (d: SecDef) => `${d.on}|${d.lead}|${d.by ?? 'lead'}|${d.other ?? ''}|${d.oct ?? 0}|${d.chords}|${d.bass}|${d.drums}`;
export const amount = (s: SectionMusic) => s.parts.reduce((m, p) => m + p.notes.length, 0) + s.drums.length;
/** The last moment at which something starts, and the last moment at which something still sounds. */
export const lastStart = (s: SectionMusic) => Math.max(0, ...s.parts.flatMap((p) => p.notes.map((n) => n.t)), ...s.drums.map((h) => h.t));
export const lastSound = (s: SectionMusic) => Math.max(0, ...s.parts.flatMap((p) => p.notes.map((n) => n.t + n.d)), ...s.drums.map((h) => h.t));
/** Only the events: pitch, start, length. Names, patches and velocities are left out. */
export const events = (s: SectionMusic) => [...s.parts.flatMap((p) => p.notes.map((n) => `${p.lane}:${n.t}:${n.d}:${n.p}`)), ...s.drums.map((h) => `d:${h.t}:${h.s}`)].sort();
export const pos = (t: number) => `第 ${Math.floor(t / BAR) + 1} 小節第 ${Math.round(((t % BAR) / BEAT + 1) * 100) / 100} 拍`;
