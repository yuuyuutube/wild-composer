/**
 * What the ground is made of at a given moment: chord tones, the scale around them, and how sure we are.
 * An unknown ground stays unknown: nothing here invents a chord.
 */
import { BAR, BEAT, pc, type Leaf } from './model';

export type Sure = 'known' | 'estimated' | 'unknown';
export interface Span { a: number; b: number; core: number[]; scale: number[]; bass?: number; sure: Sure; label: string }
export interface Ground {
  /** Length of the loop the spans describe; phrases longer than this wrap around. */
  len: number;
  spans: Span[];
  /** Home, for endings. */
  tonic: number;
  /** Fallback scale where no span is known. */
  scale: number[];
  /** No fixed scale at all (無重力花園). */
  free: boolean;
}
export const MAJOR = [0, 2, 4, 5, 7, 9, 11];
export const CHROMA = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
export const pcs = (root: number, iv: number[]) => [...new Set(iv.map((i) => pc(root + i)))].sort((a, b) => a - b);
export const OPEN: Ground = { len: BAR * 4, spans: [], tonic: 0, scale: MAJOR, free: false };

export function spanAt(g: Ground, t: number): Span | null {
  if (!g.spans.length) return null;
  const x = ((t % g.len) + g.len) % g.len;
  const s = g.spans.find((q) => x >= q.a && x < q.b);
  return s && s.sure !== 'unknown' && s.core.length ? s : null;
}
export const coreAt = (g: Ground, t: number): number[] => spanAt(g, t)?.core ?? [];
export const scaleAt = (g: Ground, t: number): number[] => (g.free ? CHROMA : spanAt(g, t)?.scale ?? g.scale);

/** The pitches a melody may step on around tick t, low to high. */
export function rungs(g: Ground, t: number, lo: number, hi: number): number[] {
  const set = new Set([...scaleAt(g, t), ...coreAt(g, t)]);
  const out: number[] = [];
  for (let p = Math.ceil(lo); p <= hi; p++) if (set.has(pc(p))) out.push(p);
  return out;
}
/** Move n rungs up or down from p (a pitch between rungs first lands on the nearest one in that direction). */
export function climb(g: Ground, t: number, p: number, n: number): number {
  const r = rungs(g, t, p - 30, p + 30);
  let i = r.findIndex((x) => x >= p - 1e-6);
  if (i < 0) i = r.length - 1;
  if (Math.abs(r[i] - p) > 1e-6 && (n < 0 || p - r[i - 1] < r[i] - p)) i--;
  return r[Math.max(0, Math.min(r.length - 1, i + n))];
}
export function nearest(list: number[], p: number): number {
  let best = p, d = Infinity;
  for (const x of list) if (Math.abs(x - p) < d) { d = Math.abs(x - p); best = x; }
  return best;
}
/** Where a chord tone sits closest to p. */
export function landing(g: Ground, t: number, p: number, want?: number[]): number {
  const core = want ?? coreAt(g, t);
  if (!core.length) return p;
  const list: number[] = [];
  for (let x = Math.floor(p) - 13; x <= p + 13; x++) if (core.includes(pc(x))) list.push(x);
  return nearest(list, p);
}

/** 0–1: how much a beat position carries (a note held over a strong beat inherits its weight). */
export function weight(t: number): number {
  const x = ((t % BAR) + BAR) % BAR;
  if (x === 0) return 1;
  if (x === BEAT * 2) return 0.8;
  if (x % BEAT === 0) return 0.55;
  if (x % (BEAT / 2) === 0) return 0.28;
  return 0.12;
}
export function stress(n: Pick<Leaf, 's' | 'd'>): number {
  let w = weight(n.s);
  for (let t = Math.ceil((n.s + 1) / BEAT) * BEAT; t < n.s + n.d - 60; t += BEAT) w = Math.max(w, weight(t) * 0.85);
  return w * (0.55 + 0.45 * Math.min(1, n.d / BEAT));
}

const KK = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const KM = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
/** Best major/minor key for a bag of notes (used only for imported music without its own scale; shown as an estimate). */
export function guessKey(notes: Array<{ p: number; d: number }>): { tonic: number; scale: number[]; minor: boolean } | null {
  const w = new Array(12).fill(0);
  for (const n of notes) if (Math.abs(n.p - Math.round(n.p)) < 0.2) w[pc(n.p)] += n.d;
  if (w.every((x) => !x)) return null;
  const corr = (prof: number[], r: number) => {
    const mw = w.reduce((a, b) => a + b, 0) / 12, mp = prof.reduce((a, b) => a + b, 0) / 12;
    let n = 0, a = 0, b = 0;
    for (let i = 0; i < 12; i++) { const x = w[(i + r) % 12] - mw, y = prof[i] - mp; n += x * y; a += x * x; b += y * y; }
    return n / Math.sqrt(a * b || 1);
  };
  let best = { v: -2, r: 0, minor: false };
  for (let r = 0; r < 12; r++) for (const minor of [false, true]) { const v = corr(minor ? KM : KK, r); if (v > best.v) best = { v, r, minor }; }
  return { tonic: best.r, minor: best.minor, scale: pcs(best.r, best.minor ? [0, 2, 3, 5, 7, 8, 10] : MAJOR) };
}
