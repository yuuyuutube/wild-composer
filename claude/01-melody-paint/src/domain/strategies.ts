/**
 * INSPIRATION DICE — generation STRATEGIES (LIBRARY EXPANSION VOL. 01).
 *
 * The 10 personalities and 6 uses in `phrase.ts` are unchanged. Each strategy
 * here is a separate, explainable algorithm (not the personality generator with
 * other numbers): it plans a phrase in an abstract space — onsets / lengths in
 * sixteenths, pitches as palette steps from the tonic ("degrees") or, for the
 * harmony strategies, as real pitches picked from the chord at that tick — and
 * then realises it in the current palette and register.
 *
 * Contract of `generate(input, seed)`:
 *  - pure and deterministic (same input + seed → same events);
 *  - events are absolute ticks, sorted, one onset per tick, monophonic (a note
 *    ends before the next one starts), all inside [start, start + bars·3840);
 *  - pitches are integer palette pitches inside [low, high]; the strategies
 *    marked `selfGuided` may also use the chord tones of a KNOWN guide region
 *    (exactly what `guideEvents` would do), never anything else;
 *  - `needsRef` strategies return [] without a reference.
 */
import { clamp } from './music';
import { makeRng, type Rng } from './rng';
import { scalePitches } from './scales';
import { degreeOf, phraseSignature, type PhraseContext, type PhraseEvent } from './phrase';
import type { Note } from './types';
import type { GuideProvider } from '../harmony/guide';

export const STRATEGY_VERSION = 1;
const S = 240; // ticks per sixteenth

export type StrategyFamily = 'motif' | 'form' | 'range' | 'rhythm' | 'harmony' | 'reference' | 'experimental';

export interface StrategyInput {
  /** Absolute start tick of the phrase. */
  start: number;
  /** Length in bars (0.5 … 8). */
  bars: number;
  /** Register bounds (inclusive, MIDI). */
  low: number;
  high: number;
  /** Register centre; defaults to the middle of [low, high]. */
  anchorPitch?: number;
  assistance: PhraseContext['assistance'];
  /** 0..1, default 0.5. */
  density?: number;
  /** 0..1, default 0.3. */
  surprise?: number;
  /** Selected notes (required by `needsRef` strategies, optional for `refUse: 'optional'`). */
  reference?: Note[];
  /** Phase 1.2 harmony guide; the harmony strategies read chord tones from it. */
  guide?: GuideProvider | null;
}

export interface StrategyDef {
  id: string;
  /** Plain Chinese name (UI). */
  name: string;
  /** Plain hint (UI). */
  hint: string;
  needsRef: boolean;
  /** 'optional': uses the selection's motif when there is one. */
  refUse: 'none' | 'optional' | 'required';
  family: StrategyFamily;
  /** Already places chord tones / tensions from the guide: skip `guideEvents` afterwards (it would iron out the tension). */
  selfGuided: boolean;
  /** Suggested register: the caller may pick a low register for 'low'. */
  register: 'any' | 'low';
  version: number;
  generate: (input: StrategyInput, seed: number) => PhraseEvent[];
}

// ── kit: palette, register, home ─────────────────────────────────────────

/** Abstract event: time in sixteenths from the phrase start; `deg` = palette steps from the tonic, or a real `pitch`. */
interface Abs { t: number; d: number; deg?: number; pitch?: number; v: number; art?: number }
type Cell = Array<[number, number]>;
interface Motif { cell: Cell; degs: number[] }

interface Kit {
  r: Rng;
  inp: StrategyInput;
  /** Phrase length in sixteenths. */
  T: number;
  density: number;
  surprise: number;
  /** Palette steps per octave. */
  N: number;
  pool: number[];
  loIdx: number;
  hiIdx: number;
  lo: number;
  hi: number;
  /** Pool index of the tonic nearest the anchor: degree 0. */
  home: number;
  root: number;
  pcs: Set<number>;
}

const m12 = (v: number) => ((Math.round(v) % 12) + 12) % 12;

function makeKit(inp: StrategyInput, seed: number): Kit {
  const a = inp.assistance;
  const pool = scalePitches(a.rootPitchClass, a.scaleIntervals, 0, 127);
  const lo = Math.max(0, Math.ceil(Math.min(inp.low, inp.high)));
  const hi = Math.min(127, Math.floor(Math.max(inp.low, inp.high)));
  let loIdx = pool.findIndex((p) => p >= lo);
  let hiIdx = -1;
  for (let i = 0; i < pool.length; i++) if (pool[i] <= hi) hiIdx = i;
  if (loIdx < 0 || hiIdx < loIdx) {
    // no palette pitch inside the register: use the nearest one (single-pitch register)
    const j = degreeOf(pool, (lo + hi) / 2);
    loIdx = j; hiIdx = j;
  }
  const anchor = inp.anchorPitch ?? (lo + hi) / 2;
  const root = m12(a.rootPitchClass);
  let home = -1;
  let best = Infinity;
  for (let i = loIdx; i <= hiIdx; i++) if (m12(pool[i]) === root && Math.abs(pool[i] - anchor) < best) { best = Math.abs(pool[i] - anchor); home = i; }
  if (home < 0) {
    for (let i = 0; i < pool.length; i++) if (m12(pool[i]) === root && Math.abs(pool[i] - anchor) < best) { best = Math.abs(pool[i] - anchor); home = i; }
    if (home < 0) home = degreeOf(pool, anchor);
  }
  return {
    r: makeRng(seed), inp, T: Math.max(4, Math.round(clamp(inp.bars, 0.25, 16) * 16)),
    density: clamp(inp.density ?? 0.5, 0, 1), surprise: clamp(inp.surprise ?? 0.3, 0, 1),
    N: Math.max(1, new Set(a.scaleIntervals.map(m12)).size), pool, loIdx, hiIdx, lo, hi, home, root,
    pcs: new Set(a.scaleIntervals.map((i) => m12(a.rootPitchClass + i))),
  };
}

/** Degrees → palette pitches (whole phrase moved by octaves to fit, single notes folded), sixteenths → ticks, cleaned. */
function realise(k: Kit, evs: Abs[]): PhraseEvent[] {
  const T = k.T;
  const list = evs
    .filter((e) => e.t >= 0 && e.t < T && Number.isFinite(e.t))
    .map((e) => ({ ...e, d: Math.min(e.d, T - e.t) }))
    .filter((e) => e.d > 0)
    .sort((x, y) => x.t - y.t);
  const idxs = list.filter((e) => e.deg !== undefined).map((e) => k.home + e.deg!);
  let shift = 0;
  if (idxs.length) {
    const mn = Math.min(...idxs);
    const mx = Math.max(...idxs);
    let bestCost = Infinity;
    for (let s = -3; s <= 3; s++) {
      const sh = s * k.N;
      const over = Math.max(0, k.loIdx - (mn + sh)) + Math.max(0, mx + sh - k.hiIdx);
      const cost = over * 10 + Math.abs(s);
      if (cost < bestCost) { bestCost = cost; shift = sh; }
    }
  }
  const start = k.inp.start;
  const end = start + T * S;
  const out: PhraseEvent[] = [];
  for (const e of list) {
    let pitch: number;
    if (e.deg !== undefined) {
      let idx = k.home + e.deg + shift;
      while (idx > k.hiIdx && idx - k.N >= k.loIdx) idx -= k.N;
      while (idx < k.loIdx && idx + k.N <= k.hiIdx) idx += k.N;
      idx = clamp(idx, Math.max(0, k.loIdx), Math.min(k.pool.length - 1, k.hiIdx));
      pitch = k.pool[idx];
    } else pitch = clamp(Math.round(e.pitch ?? k.pool[k.home]), k.lo, k.hi);
    const tick = start + Math.round(e.t * S);
    const dur = Math.max(60, Math.round(e.d * S * (e.art ?? 0.92)));
    out.push({ tick, dur: Math.min(dur, end - tick), pitch, vel: Math.round(clamp(e.v, 0.12, 1) * 1000) / 1000 });
  }
  const clean: PhraseEvent[] = [];
  for (const e of out) {
    const last = clean[clean.length - 1];
    if (last && e.tick <= last.tick) continue;
    if (last && last.tick + last.dur > e.tick) last.dur = Math.max(30, e.tick - last.tick);
    if (e.dur >= 30) clean.push(e);
  }
  return clean;
}

// ── rhythm / motif material ──────────────────────────────────────────────

/** Half-bar cells (8 sixteenths): short-short-long, dotted, pickup, syncope … */
const HALF: Cell[] = [
  [[0, 2], [2, 2], [4, 4]],
  [[0, 3], [3, 1], [4, 4]],
  [[0, 1], [1, 1], [2, 2], [4, 4]],
  [[0, 2], [2, 1], [3, 1], [4, 2], [6, 2]],
  [[0, 4], [4, 2], [6, 2]],
  [[0, 2], [3, 1], [4, 4]],
  [[1, 1], [2, 2], [4, 3]],
  [[0, 2], [2, 2], [4, 2], [6, 2]],
];
/** One-bar rhythms (16 sixteenths). */
const BARS: Cell[] = [
  [[0, 4], [4, 2], [6, 2], [8, 6], [14, 2]],
  [[2, 2], [4, 2], [6, 4], [10, 2], [12, 4]],
  [[0, 2], [2, 2], [4, 4], [8, 2], [10, 2], [12, 4]],
  [[0, 2], [3, 1], [4, 2], [6, 4], [10, 2], [12, 4]],
  [[0, 3], [3, 1], [4, 2], [6, 2], [8, 3], [11, 1], [12, 4]],
  [[0, 2], [2, 2], [4, 2], [6, 2], [8, 2], [10, 2], [12, 2], [14, 2]],
  [[0, 1], [1, 1], [2, 2], [4, 2], [6, 2], [8, 4], [12, 2], [14, 2]],
];

/** Pick a cell whose note count follows the density wish (with a little randomness). */
function byDensity(cells: Cell[], k: Kit): Cell {
  const sorted = [...cells].sort((a, b) => a.length - b.length);
  const i = clamp(Math.round(k.density * (sorted.length - 1) + (k.r.next() - 0.5) * 2.2), 0, sorted.length - 1);
  return sorted[i].map(([a, b]) => [a, b] as [number, number]);
}

/** Scale a cell in time (u = factor); onsets stay distinct. */
function scaleCell(cell: Cell, u: number): Cell {
  const out: Cell = [];
  for (const [on, d] of cell) {
    const t = Math.round(on * u);
    if (out.length && t <= out[out.length - 1][0]) continue;
    out.push([t, Math.max(1, Math.round(d * u))]);
  }
  for (let i = 0; i + 1 < out.length; i++) out[i][1] = Math.min(out[i][1], out[i + 1][0] - out[i][0]);
  return out;
}

/** A motif contour: one characteristic leap, recovered by step in the other direction. */
function motifContour(n: number, k: Kit): number[] {
  const r = k.r;
  const out = [0];
  const leap = 2 + (r.next() < 0.3 + k.surprise * 0.4 ? 1 : 0) + (k.surprise > 0.7 && r.next() < 0.4 ? 1 : 0);
  const dir = r.next() < 0.6 ? 1 : -1;
  const at = n > 3 && r.next() < 0.4 ? 2 : 1;
  for (let i = 1; i < n; i++) {
    const prev = out[i - 1];
    if (i === at) out.push(prev + dir * leap);
    else if (i < at) out.push(prev + (r.next() < 0.5 ? 0 : -dir));
    else out.push(prev - dir * (r.next() < 0.78 ? 1 : 0));
  }
  return out;
}

/** The selection as a motif: rhythm in sixteenths from its first onset, degrees from the tonic. */
function refMotif(k: Kit, maxLen: number): Motif | null {
  const ref = [...(k.inp.reference ?? [])].sort((a, b) => a.startTick - b.startTick);
  if (!ref.length) return null;
  const t0 = ref[0].startTick;
  const cell: Cell = [];
  const degs: number[] = [];
  for (const n of ref) {
    const on = Math.round((n.startTick - t0) / S);
    if (on >= maxLen) break;
    if (cell.length && on <= cell[cell.length - 1][0]) continue;
    cell.push([on, Math.max(1, Math.round(n.durationTicks / S))]);
    degs.push(degreeOf(k.pool, n.pitch) - k.home);
  }
  for (let i = 0; i < cell.length; i++) cell[i][1] = Math.max(1, Math.min(cell[i][1], (i + 1 < cell.length ? cell[i + 1][0] : maxLen) - cell[i][0]));
  return cell.length >= 2 ? { cell, degs } : null;
}

/** A fresh motif of `len` sixteenths (8 = half bar, 16 = bar), or the selection's when allowed. */
function motif(k: Kit, len: number, useRef: boolean, startDeg = 0): Motif {
  if (useRef) { const m = refMotif(k, len); if (m) return m; }
  const base = len >= 16 ? byDensity(BARS, k) : byDensity(HALF, k);
  const cell = len === 8 || len === 16 ? base : scaleCell(base, len / (len >= 16 ? 16 : 8));
  return { cell, degs: motifContour(cell.length, k).map((d) => d + startDeg) };
}

/** Metric accent: downbeat > half bar > beat > off-beat. */
const metric = (t: number) => (t % 16 === 0 ? 0.12 : t % 8 === 0 ? 0.07 : t % 4 === 0 ? 0.04 : 0);

const place = (out: Abs[], m: Motif, at: number, shift: number, v: number, art = 0.92) =>
  m.cell.forEach(([on, d], i) => out.push({ t: at + on, d, deg: m.degs[i] + shift, v: v + metric(at + on) - (i ? 0.06 : 0), art }));

/** A path of degrees from a to b over n notes (stepwise where possible, last = b). */
function path(a: number, b: number, n: number, r: Rng): number[] {
  const out: number[] = [];
  for (let i = 1; i <= n; i++) {
    const u = i / n;
    let d = Math.round(a + (b - a) * u);
    if (i < n && r.next() < 0.25) d += r.pick([-1, 1]);
    out.push(d);
  }
  out[n - 1] = b;
  return out;
}

const shuffle = <T>(arr: T[], r: Rng): T[] => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r.next() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};

// ── harmony: the chord at a tick (guide, or an implied one) ─────────────

interface Chord { core: number[]; root: number; known: boolean }

function guessRoot(core: number[]): number {
  for (const c of core) if (core.includes((c + 7) % 12) && (core.includes((c + 3) % 12) || core.includes((c + 4) % 12))) return c;
  for (const c of core) if (core.includes((c + 7) % 12)) return c;
  return core[0];
}

const PROGS = [[0, 9, 5, 7], [0, 5, 7, 0], [0, 7, 9, 5], [0, 5, 0, 7], [0, 9, 0, 7], [0, 4, 5, 7]];

function impliedProg(k: Kit): number[][] {
  const iv = [...new Set(k.inp.assistance.scaleIntervals.map(m12))].sort((a, b) => a - b);
  const chromatic = iv.length >= 12;
  const has = (rel: number) => (chromatic ? [0, 2, 4, 5, 7, 9, 11].includes(m12(rel)) : iv.includes(m12(rel)));
  const nearestIv = (rel: number) => { let b = iv[0]; for (const x of iv) if (Math.abs(x - rel) < Math.abs(b - rel)) b = x; return b; };
  const triad = (rel: number) => {
    const third = has(rel + 4) ? rel + 4 : has(rel + 3) ? rel + 3 : null;
    const fifth = has(rel + 7) ? rel + 7 : has(rel + 6) ? rel + 6 : has(rel + 8) ? rel + 8 : null;
    return [rel, third, fifth].filter((x): x is number => x !== null).map((x) => m12(k.root + x));
  };
  return k.r.pick(PROGS).map((rel) => triad(chromatic ? rel : nearestIv(rel)));
}

function chordAt(k: Kit, prog: number[][], t16: number): Chord {
  const g = k.inp.guide?.at(k.inp.start + Math.round(t16 * S));
  if (g && g.confidence !== 'unknown' && g.core.length) return { core: g.core, root: g.bass ?? guessRoot(g.core), known: true };
  const len = k.T >= 32 ? 16 : 8;
  const core = prog[Math.floor(t16 / len) % prog.length];
  return { core, root: core[0], known: false };
}

/** Integer pitches in the register that may be used under this chord: palette, plus the chord's tones when known. */
function allowedUnder(k: Kit, c: Chord): number[] {
  const set = new Set(k.pcs);
  if (c.known) for (const pc of c.core) set.add(pc);
  const out: number[] = [];
  for (let p = k.lo; p <= k.hi; p++) if (set.has(m12(p))) out.push(p);
  return out.length ? out : [k.pool[k.home]];
}
const isCore = (c: Chord, p: number) => c.core.includes(m12(p));
function nearestCore(k: Kit, c: Chord, target: number): number {
  let best = -1;
  for (const p of allowedUnder(k, c)) if (isCore(c, p) && (best < 0 || Math.abs(p - target) < Math.abs(best - target))) best = p;
  return best < 0 ? clamp(Math.round(target), k.lo, k.hi) : best;
}

// ── the strategies ───────────────────────────────────────────────────────

type Gen = (k: Kit) => Abs[];

/** 1. A short, strong motif (with one leap), then sequenced a step at a time; the last statement lands home. */
const strongMotif: Gen = (k) => {
  const r = k.r;
  const m = motif(k, 8, true);
  const dir = r.pick([-1, -1, 1]);
  const slots = Math.max(1, Math.floor(k.T / 8));
  const out: Abs[] = [];
  for (let s = 0; s < slots; s++) {
    const at = s * 8;
    const shift = dir * (s % 4);
    if (s === slots - 1 && slots > 1) {
      // head of the motif, then a long home note
      const [c0, c1] = m.cell;
      out.push({ t: at + c0[0], d: c0[1], deg: m.degs[0] + shift, v: 0.74 + metric(at) });
      if (c1) out.push({ t: at + c1[0], d: c1[1], deg: m.degs[1] + shift, v: 0.66 });
      const tEnd = at + (c1 ? c1[0] + c1[1] : c0[0] + c0[1]);
      out.push({ t: tEnd, d: k.T - tEnd, deg: 0, v: 0.62, art: 1 });
    } else place(out, m, at, shift, 0.74, 0.82);
  }
  return out;
};

/** 2. One short idea said again and again at the same height: the head stays, only the last note(s) go somewhere new each time; the last time it lands home. */
const tailChange: Gen = (k) => {
  const r = k.r;
  const unit = k.T >= 16 ? 8 : Math.max(4, Math.floor(k.T / 2));
  const m = motif(k, unit, true);
  const n = m.cell.length;
  const tailN = n >= 4 ? 2 : 1;
  const head = Math.max(1, n - tailN);
  const reps = Math.max(1, Math.floor(k.T / unit));
  const targets = shuffle([4, 1, -1, 2, 5, -2, 3], r).filter((x) => x !== m.degs[head - 1]);
  const out: Abs[] = [];
  for (let b = 0; b < reps; b++) {
    const last = b === reps - 1 && reps > 1;
    const target = last ? 0 : b === 0 ? m.degs[n - 1] : targets[b % targets.length];
    const tail = path(m.degs[head - 1], target, n - head, r);
    m.cell.forEach(([on, d], i) => {
      const t = b * unit + on;
      const isLast = i === n - 1;
      out.push({ t, d: isLast && last ? k.T - t : d, deg: i < head ? m.degs[i] : tail[i - head], v: 0.66 + metric(t) + (i >= head ? 0.06 : 0), art: isLast ? 1 : 0.88 });
    });
  }
  return out;
};

/** 3. One rhythm kept in every bar; each bar draws a different pitch shape over it (rise, fall, arch, valley, zigzag). */
const sameRhythm: Gen = (k) => {
  const r = k.r;
  const m = motif(k, 16, true);
  const n = m.cell.length;
  const shapes = shuffle(['rise', 'fall', 'arch', 'valley', 'zig'], r);
  const bars = Math.max(1, Math.ceil(k.T / 16));
  const out: Abs[] = [];
  let startDeg = k.inp.reference?.length ? m.degs[0] : 0;
  for (let b = 0; b < bars; b++) {
    const sh = shapes[b % shapes.length];
    const amp = Math.min(4, n - 1);
    m.cell.forEach(([on, d], i) => {
      const u = n > 1 ? i / (n - 1) : 0;
      const off = sh === 'rise' ? Math.round(u * amp) : sh === 'fall' ? -Math.round(u * amp) : sh === 'arch' ? Math.round(Math.sin(u * Math.PI) * 3) : sh === 'valley' ? -Math.round(Math.sin(u * Math.PI) * 3) : (i % 2 ? 2 : 0) + Math.floor(i / 2) * (b % 2 ? -1 : 1);
      let deg = startDeg + off;
      const t = b * 16 + on;
      if (b === bars - 1 && i === n - 1 && bars > 1) deg = 0;
      out.push({ t, d, deg, v: 0.64 + metric(t), art: 0.9 });
    });
    const lastDeg = out[out.length - 1].deg!;
    startDeg = clamp(lastDeg + r.pick([-2, -1, 1, 2]), -3, 5);
  }
  return out;
};

/** Durations (sixteenths, summing to `len`) for n notes in a named rhythm. */
function rhythmFor(kind: string, n: number, len: number): Cell {
  let w: number[];
  switch (kind) {
    case 'dotted': w = Array.from({ length: n }, (_, i) => (i === n - 1 ? 4 : i % 2 ? 1 : 3)); break;
    case 'rush': w = Array.from({ length: n }, (_, i) => (i === n - 1 ? n + 2 : 1)); break;
    case 'lazy': w = Array.from({ length: n }, (_, i) => (i === 0 ? n + 1 : i === n - 1 ? 3 : 1)); break;
    case 'late': w = [len / 4, ...Array.from({ length: n }, (_, i) => (i === n - 1 ? 3 : 1))]; break;
    default: w = Array.from({ length: n }, () => 1);
  }
  const sum = w.reduce((a, b) => a + b, 0);
  const lead = kind === 'late' ? 1 : 0;
  const cell: Cell = [];
  let acc = 0;
  w.forEach((x, i) => {
    const on = Math.round((acc / sum) * len);
    acc += x;
    const off = Math.round((acc / sum) * len);
    if (i >= lead) cell.push([on, Math.max(1, off - on)]);
  });
  // distinct onsets
  const out: Cell = [];
  for (const c of cell) { if (out.length && c[0] <= out[out.length - 1][0]) c[0] = out[out.length - 1][0] + 1; if (c[0] < len) out.push(c); }
  for (let i = 0; i + 1 < out.length; i++) out[i][1] = Math.min(out[i][1], out[i + 1][0] - out[i][0]);
  if (out.length) out[out.length - 1][1] = Math.max(1, len - out[out.length - 1][0]);
  return out;
}

/** 4. The same row of pitches in every bar; only the rhythm changes (even, dotted, rushing, lazy, late). */
const samePitches: Gen = (k) => {
  const r = k.r;
  const ref = refMotif(k, 16);
  const row = ref ? ref.degs.slice(0, 6) : motifContour(r.pick([4, 5, 5, 6]), k);
  if (row.length < 3) row.push(row[row.length - 1] + 1, row[0]);
  const kinds = shuffle(['even', 'dotted', 'rush', 'lazy', 'late'], r);
  const bars = Math.max(1, Math.ceil(k.T / 16));
  const out: Abs[] = [];
  for (let b = 0; b < bars; b++) {
    const len = Math.min(16, k.T - b * 16);
    const cell = rhythmFor(kinds[b % kinds.length], row.length, len);
    cell.forEach(([on, d], i) => { const t = b * 16 + on; out.push({ t, d, deg: row[i], v: 0.64 + metric(t) + (d >= 4 ? 0.05 : 0), art: 0.9 }); });
  }
  return out;
};

/** 5. A half-bar motif and its mirrors: upside down, backwards, backwards-upside-down. */
const mirror: Gen = (k) => {
  const r = k.r;
  const m = motif(k, 8, true);
  const d0 = m.degs[0];
  const inv: Motif = { cell: m.cell, degs: m.degs.map((d) => d0 - (d - d0)) };
  const len = 8;
  const retroCell: Cell = [...m.cell].reverse().map(([on, d]) => [len - (on + d), d] as [number, number]).sort((a, b) => a[0] - b[0]);
  const retro: Motif = { cell: retroCell, degs: [...m.degs].reverse() };
  const ri: Motif = { cell: retroCell, degs: [...inv.degs].reverse() };
  const order = r.next() < 0.5 ? [m, inv, retro, ri] : [m, inv, m, ri];
  const slots = Math.max(1, Math.floor(k.T / 8));
  const out: Abs[] = [];
  for (let s = 0; s < slots; s++) {
    const mm = order[s % order.length];
    const shift = s >= 4 ? r.pick([-1, 1]) : 0;
    place(out, mm, s * 8, shift, 0.68, 0.88);
  }
  return out;
};

/** 6. A one-beat (or two-beat) cell repeated like a machine; only every second bar's last cell changes a note. */
const ostinato: Gen = (k) => {
  const r = k.r;
  const shapes = [[0, 2, 4, 2], [0, 0, 4, 0], [0, 4, 3, 4], [0, -1, 0, 2], [0, 3, 1, 3], [0, 2, 1, 2]];
  const shape = r.pick(shapes);
  const slow = k.density < 0.4;
  const step = slow ? 2 : 1;
  const cellLen = shape.length * step;
  const out: Abs[] = [];
  const startDeg = r.pick([-2, 0, 0, 2]);
  for (let t = 0, c = 0; t < k.T; t += cellLen, c++) {
    const barEnd = Math.floor(t / 16) * 16 + 16;
    const lastInBar = t + cellLen >= barEnd;
    const bar = Math.floor(t / 16);
    shape.forEach((d, i) => {
      let deg = startDeg + d;
      if (lastInBar && bar % 2 === 1 && i === shape.length - 1) deg += r.pick([1, -1, 2]);
      out.push({ t: t + i * step, d: step, deg, v: i === 0 ? 0.76 + metric(t) * 0.5 : 0.52 + (c % 2 ? 0 : 0.03), art: 0.62 });
    });
  }
  return out;
};

/** 7. Question then answer (a period): the first half ends open, the second repeats its beginning and comes home. */
const questionAnswer: Gen = (k) => {
  const r = k.r;
  const half = Math.max(4, Math.floor(k.T / 2));
  const m = motif(k, half >= 16 ? 16 : 8, true);
  const cell = half === 8 || half === 16 ? m.cell : scaleCell(m.cell, half / (half >= 16 ? 16 : 8));
  const n = cell.length;
  const degsA = [...m.degs];
  // the question rises at its end (to an open step above the line) and is followed by a breath
  const open = [1, 2, 4].map((x) => x).find((x) => x > degsA[Math.max(0, n - 2)] && x % k.N !== 0) ?? degsA[Math.max(0, n - 2)] + r.pick([1, 2]);
  degsA[n - 1] = open % k.N === 0 ? open + 1 : open;
  const headN = Math.max(1, Math.ceil(n / 2));
  const tailB = path(degsA[headN - 1], 0, n - headN, r);
  const degsB = [...degsA.slice(0, headN), ...tailB];
  const out: Abs[] = [];
  cell.forEach(([on, d], i) => out.push({ t: on, d: i === n - 1 ? Math.max(d, half - on) : d, deg: degsA[i], v: 0.68 + metric(on) + (i === n - 1 ? 0.06 : 0), art: i === n - 1 ? 0.6 : 0.9 }));
  cell.forEach(([on, d], i) => { const t = half + on; out.push({ t, d: i === n - 1 ? k.T - t : d, deg: degsB[i], v: 0.62 + metric(t) - (i === n - 1 ? 0.06 : 0), art: i === n - 1 ? 1 : 0.9 }); });
  return out;
};

/** 8. A short question, a deliberately long silence, then a late answer in the same rhythm, upside down, ending home. */
const delayedAnswer: Gen = (k) => {
  const r = k.r;
  const u = k.T >= 32 ? k.T / 32 : k.T / 16;
  const q = scaleCell(byDensity(HALF, k).slice(0, 4), k.T >= 32 ? u : u * 0.5);
  const n = q.length;
  const degsQ = motifContour(n, k);
  degsQ[n - 1] = r.pick([1, 4, 2]);
  const qEnd = q[n - 1][0] + q[n - 1][1];
  const aStart = Math.min(k.T - qEnd, Math.ceil((k.T * r.pick([0.55, 0.6, 0.625])) / 4) * 4);
  const out: Abs[] = [];
  q.forEach(([on, d], i) => out.push({ t: on, d, deg: degsQ[i], v: 0.7 + metric(on), art: 0.88 }));
  const d0 = degsQ[0];
  const ans = degsQ.map((d) => d0 - (d - d0));
  ans[n - 1] = 0;
  q.forEach(([on, d], i) => { const t = aStart + on; out.push({ t, d: i === n - 1 ? k.T - t : d, deg: ans[i], v: 0.6 + metric(t), art: i === n - 1 ? 1 : 0.88 }); });
  return out;
};

/** 9. Call and echo: a short call in the first half of each bar, its softer, shorter echo in the second half. */
const callEcho: Gen = (k) => {
  const r = k.r;
  const unit = k.T >= 16 ? 16 : k.T;
  const half = unit / 2;
  const out: Abs[] = [];
  const wide = k.hiIdx - k.loIdx >= k.N + 4;
  let callDegs: number[] | null = null;
  let cell: Cell = scaleCell(r.pick([[[0, 1], [1, 1], [2, 2]], [[0, 2], [2, 2]], [[0, 1], [1, 1], [2, 1], [3, 1]], [[0, 3], [3, 1]], [[0, 1], [2, 2]]] as Cell[]), half / 4 >= 2 ? 1.5 : 1);
  const units = Math.max(1, Math.floor(k.T / unit));
  for (let b = 0; b < units; b++) {
    const at = b * unit;
    if (b > 0 && r.next() < 0.4) cell = scaleCell(byDensity(HALF, k).slice(0, 4), half / 8).filter(([on]) => on < half - 1);
    if (!callDegs || callDegs.length !== cell.length || r.next() < 0.5) callDegs = motifContour(cell.length, k).map((d) => d + r.pick([0, 1, 2, -1]));
    else callDegs = callDegs.map((d) => d - 1);
    const echoShift = wide && r.next() < 0.35 ? k.N : 0;
    const fade = b === units - 1 ? 0.75 : 1;
    cell.forEach(([on, d], i) => out.push({ t: at + on, d, deg: callDegs![i], v: 0.76 + metric(at + on), art: 0.85 }));
    cell.forEach(([on, d], i) => out.push({ t: at + half + on, d, deg: callDegs![i] + echoShift, v: (0.42 - i * 0.03) * fade, art: 0.55 }));
  }
  return out;
};

/** 10. Contrast but related (needs a selection): opposite density and register, built from the selection's own intervals turned upside down. */
const contrast: Gen = (k) => {
  const r = k.r;
  const ref = [...(k.inp.reference ?? [])].sort((a, b) => a.startTick - b.startTick);
  if (ref.length < 2) return [];
  const span = Math.max(240, ref[ref.length - 1].startTick + ref[ref.length - 1].durationTicks - ref[0].startTick);
  const perBeat = ref.length / (span / 960);
  const degs = ref.map((n) => degreeOf(k.pool, n.pitch) - k.home);
  const ivs = degs.slice(1).map((d, i) => d - degs[i]).filter((x) => x !== 0);
  const rot = Math.floor(r.next() * Math.max(1, Math.min(3, ivs.length)));
  const cellIv = [...(ivs.length ? ivs : [1, 2]).slice(rot), ...(ivs.length ? ivs : [1, 2]).slice(0, rot)].slice(0, 3).map((x) => -x);
  const meanRef = ref.reduce((a, n) => a + n.pitch, 0) / ref.length;
  const mid = (k.lo + k.hi) / 2;
  const regShift = meanRef >= mid ? -Math.round(k.N * 0.7) : Math.round(k.N * 0.7);
  const dense = perBeat < 1.6;
  const out: Abs[] = [];
  let deg = degs[degs.length - 1] + regShift + r.pick([0, 0, 1, -1]);
  let t = 0;
  let i = 0;
  let dir = r.pick([1, -1]);
  // dense: one-beat cells of sixteenths and eighths; sparse: long values
  const BEAT_CELLS = k.density > 0.5 ? [[1, 1, 1, 1], [2, 1, 1], [1, 1, 2], [1, 2, 1]] : [[2, 2], [1, 1, 2], [2, 1, 1], [1, 1, 1, 1]];
  const durs = dense ? Array.from({ length: Math.ceil(k.T / 4) }, () => r.pick(BEAT_CELLS)).flat() : Array.from({ length: k.T }, () => r.pick([4, 6, 8, 6]));
  while (t < k.T) {
    const d = durs[i % durs.length];
    out.push({ t, d, deg, v: dense ? 0.6 + metric(t) + (i % 4 === 0 ? 0.08 : 0) : 0.58 + metric(t), art: dense ? 0.7 : 0.97 });
    t += d;
    const step = cellIv[i % cellIv.length] * dir;
    const next = deg + step;
    if (Math.abs(next - regShift) > k.N + 1) dir = -dir;
    deg = deg + cellIv[i % cellIv.length] * dir;
    i++;
  }
  const last = out[out.length - 1];
  if (last) { last.deg = r.next() < 0.6 ? 0 + (regShift > 0 ? k.N : 0) : last.deg; last.art = 1; }
  return out;
};

/** 11. The theme returns: A, a different B (higher, other rhythm), B again a step away, then A exactly, ending home. */
const returnTheme: Gen = (k) => {
  const r = k.r;
  const q = Math.max(4, Math.floor(k.T / 4));
  const A = motif(k, q >= 16 ? 16 : 8, true);
  const aCell = q === 8 || q === 16 ? A.cell : scaleCell(A.cell, q / (q >= 16 ? 16 : 8));
  const key = (c: Cell) => c.map((x) => x.join(':')).join(' ');
  const options = shuffle(HALF, r).map((c) => (q === 8 ? c.map(([a, b]) => [a, b] as [number, number]) : scaleCell(c, q / 8)));
  // B: a rhythm with a different number of notes than A when possible, at least a different rhythm
  const bCell = options.find((c) => c.length !== aCell.length) ?? options.find((c) => key(c) !== key(aCell)) ?? options[0];
  const lift = r.pick([3, 4, 2]);
  const bDegs = motifContour(bCell.length, k).map((d) => d + A.degs[0] + lift);
  const out: Abs[] = [];
  aCell.forEach(([on, d], i) => out.push({ t: on, d, deg: A.degs[i], v: 0.68 + metric(on), art: 0.9 }));
  bCell.forEach(([on, d], i) => out.push({ t: q + on, d, deg: bDegs[i], v: 0.6 + metric(q + on), art: 0.85 }));
  bCell.forEach(([on, d], i) => out.push({ t: 2 * q + on, d, deg: bDegs[i] - 1, v: 0.6 + metric(2 * q + on), art: 0.85 }));
  aCell.forEach(([on, d], i) => {
    const t = 3 * q + on;
    const lastOne = i === aCell.length - 1;
    out.push({ t, d: lastOne ? k.T - t : d, deg: lastOne ? 0 : A.degs[i], v: 0.66 + metric(t), art: lastOne ? 1 : 0.9 });
  });
  return out;
};

/** 12. An ending: a stepwise descent home whose notes get longer and softer; the last note is the longest. */
const cadence: Gen = (k) => {
  const r = k.r;
  const lastDur = k.T >= 32 ? r.pick([8, 8, 12, 6]) : k.T >= 16 ? r.pick([4, 6]) : Math.max(2, Math.floor(k.T / 3));
  const PATTERNS = k.density > 0.6 ? [[4, 2, 2, 1, 1, 1, 1], [3, 3, 2, 1, 1], [4, 2, 1, 1, 1, 1]] : k.density < 0.3 ? [[4, 4, 3, 3], [6, 4, 4], [4, 4, 4, 2]] : [[4, 3, 2, 2, 2], [4, 2, 2, 2, 1, 1], [6, 2, 2, 2], [3, 3, 2, 2, 2]];
  const pattern = r.pick(PATTERNS);
  const rev: number[] = [lastDur];
  let rem = k.T - lastDur;
  let i = 0;
  while (rem > 0) { const d = Math.min(pattern[Math.min(i, pattern.length - 1)], rem); rev.push(d); rem -= d; i++; }
  const D = rev.reverse();
  const n = D.length;
  const lt = k.inp.assistance.scaleIntervals.map(m12).includes(11);
  const top = Math.max(1, Math.min(n - 1, r.pick([k.N - 1, k.N, k.N + 1])));
  const before = r.pick(['turn', 'repeat', 'leap']);
  const degs: number[] = [];
  for (let j = 0; j < n; j++) {
    const fromEnd = n - 1 - j;
    if (fromEnd <= top) degs.push(fromEnd);
    else if (before === 'turn') degs.push(top + ((fromEnd - top) % 2)); // circle the top note
    else if (before === 'repeat') degs.push(top);
    else degs.push(j === 0 ? 0 : top - ((fromEnd - top) % 2) * 2); // start home, leap up, then descend
  }
  if (lt && n >= 3 && r.next() < 0.45) degs[n - 2] = -1; // leading note from below
  const out: Abs[] = [];
  let t = 0;
  D.forEach((d, j) => { const u = j / Math.max(1, n - 1); out.push({ t, d, deg: degs[j], v: 0.74 - u * 0.24 + metric(t) * 0.5, art: j === n - 1 ? 1 : 0.94 }); t += d; });
  return out;
};

/** 13. A sentence (1 + 1 + 2): an idea, the idea again a step away, then its first notes broken off, quicker, down to the end. */
const sentence: Gen = (k) => {
  const r = k.r;
  const q = Math.max(4, Math.floor(k.T / 4));
  const m = motif(k, q >= 16 ? 16 : 8, true);
  const cell = q === 8 || q === 16 ? m.cell : scaleCell(m.cell, q / (q >= 16 ? 16 : 8));
  const t2 = r.pick([1, -1, 2]);
  const out: Abs[] = [];
  cell.forEach(([on, d], i) => out.push({ t: on, d, deg: m.degs[i], v: 0.7 + metric(on), art: 0.9 }));
  cell.forEach(([on, d], i) => out.push({ t: q + on, d, deg: m.degs[i] + t2, v: 0.68 + metric(q + on), art: 0.9 }));
  // continuation: fragment = first two notes in diminution, sequenced
  const frag = cell.slice(0, 2).map(([on, d]) => [Math.max(0, Math.floor(on / 2)), Math.max(1, Math.floor(d / 2))] as [number, number]);
  const fragLen = Math.max(2, frag[frag.length - 1][0] + frag[frag.length - 1][1]);
  const seqDir = r.pick([-1, 1]);
  let t = 2 * q;
  let s = 0;
  const contEnd = 2 * q + Math.floor(q * 1.25);
  while (t + fragLen <= contEnd) {
    frag.forEach(([on, d], i) => out.push({ t: t + on, d, deg: m.degs[i] + t2 + seqDir * (s + 1), v: 0.66 + s * 0.03 + metric(t + on), art: 0.85 }));
    t += fragLen; s++;
  }
  // cadence
  const lastDeg = m.degs[1] + t2 + seqDir * s;
  const steps = path(lastDeg, 0, 3, r);
  const rem = k.T - t;
  const dA = Math.max(1, Math.floor(rem / 4));
  const times = [t, t + dA, t + 2 * dA];
  steps.forEach((d, i) => out.push({ t: times[i], d: i === 2 ? k.T - times[i] : dA, deg: d, v: 0.66 - i * 0.05 + metric(times[i]), art: i === 2 ? 1 : 0.92 }));
  return out;
};

/** A pulse for the range strategies: mostly even, with a few long-short pairs; the last note is long. */
function pulse(k: Kit): Cell {
  const r = k.r;
  const unit = k.density > 0.65 ? 1 : k.density < 0.3 ? 4 : 2;
  const lastLen = Math.min(Math.max(unit * 2, 4), Math.floor(k.T / 2));
  const out: Cell = [];
  let t = 0;
  while (t < k.T - lastLen) {
    const room = k.T - lastLen - t;
    const pair = unit >= 2 && room >= unit * 2 && r.next() < 0.22;
    if (pair) { const a = Math.round(unit * 1.5); out.push([t, a], [t + a, unit * 2 - a]); t += unit * 2; } else { const d = Math.min(unit, room); out.push([t, d]); t += d; }
  }
  out.push([t, k.T - t]);
  return out;
}

/** Wedge: alternate around a centre, amplitude growing (opening) or shrinking (closing). */
function wedge(k: Kit, opening: boolean): Abs[] {
  const r = k.r;
  const cell = pulse(k);
  const n = cell.length;
  const room = Math.floor((k.hiIdx - k.loIdx) / 2);
  const A = Math.max(2, Math.min(k.N + r.pick([1, 2, 2]), room));
  const centre = opening ? r.pick([0, 0, 2, -1]) : 0;
  const sign0 = r.pick([1, -1]);
  const paired = r.next() < 0.4; // + + − − instead of + − + −
  return cell.map(([t, d], i) => {
    const u = n > 1 ? (opening ? i : n - 1 - i) / (n - 1) : 0;
    const amp = u === 0 ? 0 : Math.max(1, Math.round(A * u));
    const side = paired ? (Math.floor((i + 1) / 2) % 2 ? sign0 : -sign0) : i % 2 ? sign0 : -sign0;
    const lastOne = i === n - 1;
    const v = opening ? 0.5 + 0.3 * (i / Math.max(1, n - 1)) : 0.78 - 0.3 * (i / Math.max(1, n - 1));
    return { t, d, deg: centre + side * amp, v: v + metric(t) * 0.5, art: lastOne ? 1 : 0.86 };
  });
}

/** 14. Opens out like a fan: notes alternate above and below a centre, each pair a little further apart. */
const expand: Gen = (k) => wedge(k, true);

/** 15. Closes in: starts wide, above and below, and narrows onto the home note. */
const contract: Gen = (k) => wedge(k, false);

/** 16. A big leap, then the gap is filled back by steps; the next gesture leaps the other way. */
const gapFill: Gen = (k) => {
  const r = k.r;
  const unit = k.T >= 16 ? 16 : k.T;
  const gestures = Math.max(1, Math.floor(k.T / unit));
  const out: Abs[] = [];
  let base = r.pick([-1, 0, 0, 1]);
  let dir = r.next() < 0.7 ? 1 : -1;
  for (let g = 0; g < gestures; g++) {
    const at = g * unit;
    const L = clamp(r.pick([4, 5, 5, 6]) + (k.surprise > 0.6 ? 1 : 0), 3, Math.max(3, k.hiIdx - k.loIdx));
    const top = base + dir * L;
    const longD = unit >= 16 ? 4 : 2;
    const stepD = unit >= 16 ? 2 : 1;
    out.push({ t: at, d: unit >= 16 ? 2 : 1, deg: base, v: 0.62 + metric(at) });
    out.push({ t: at + (unit >= 16 ? 2 : 1), d: longD, deg: top, v: 0.8 });
    let t = at + (unit >= 16 ? 2 : 1) + longD;
    let d = top;
    const lastGesture = g === gestures - 1;
    const goal = lastGesture ? 0 : base + dir; // fill the gap back (almost) to where it started
    while (t < at + unit && d !== goal) {
      d -= dir;
      const isEnd = d === goal || t + stepD >= at + unit;
      out.push({ t, d: isEnd ? at + unit - t : stepD, deg: d, v: 0.6 + metric(t), art: isEnd ? 1 : 0.9 });
      t += stepD;
    }
    base = d;
    dir = -dir;
  }
  return out;
};

/** 17. Moving accent: a steady figure in which one loud, longer, higher note moves one place later each bar. */
const accentShift: Gen = (k) => {
  const r = k.r;
  const step = k.density > 0.7 ? 1 : 2;
  const fig = r.pick([[0, 1, 2, 1], [0, 2, 1, 3], [0, -1, 1, 0], [2, 1, 0, 1]]);
  const group = 4;
  const out: Abs[] = [];
  const startDeg = r.pick([0, 0, 2, -2]);
  for (let t = 0, i = 0; t < k.T; t += step, i++) {
    const bar = Math.floor(t / 16);
    const pos = i % group;
    const accented = pos === bar % group;
    out.push({ t, d: step, deg: startDeg + fig[pos] + (accented ? 2 : 0), v: accented ? 0.9 : 0.46, art: accented ? 1 : 0.5 });
  }
  return out;
};

/** 18. Three against four: notes every three sixteenths over a four-beat bar, with a four-note pitch cycle. */
const hemiola: Gen = (k) => {
  const r = k.r;
  const cyc = r.pick([[0, 2, 1, 4], [4, 2, 3, 0], [0, 3, 2, 1], [0, -1, 2, 1]]);
  const split = k.density > 0.6;
  const out: Abs[] = [];
  let i = 0;
  for (let t = 0; t + 3 <= k.T; t += 3, i++) {
    const deg = cyc[i % cyc.length] + (Math.floor(i / 8) % 2 ? r.pick([0, 1]) : 0);
    if (split) {
      out.push({ t, d: 1, deg, v: 0.82, art: 0.7 });
      out.push({ t: t + 1, d: 2, deg: deg + 1, v: 0.5, art: 0.8 });
    } else out.push({ t, d: 3, deg, v: i % 2 ? 0.62 : 0.84, art: 0.78 });
  }
  const used = i * 3;
  if (k.T - used >= 1) out.push({ t: used, d: k.T - used, deg: 0, v: 0.6, art: 1 });
  return out;
};

/** 19. Odd groupings (5+5+6, 7+9, 5+3+5+3 …): each group starts loud with a jump and runs one way; the next runs back. */
const oddGroups: Gen = (k) => {
  const r = k.r;
  const GROUPS = [[5, 5, 6], [7, 9], [5, 3, 5, 3], [3, 5, 3, 5], [7, 4, 5], [5, 7, 4]];
  const INNER: Record<number, number[]> = { 3: [1, 2], 4: [2, 2], 5: [2, 1, 2], 6: [2, 1, 3], 7: [2, 1, 1, 3], 9: [2, 2, 2, 3] };
  const out: Abs[] = [];
  const order = shuffle(GROUPS, r);
  let deg = 0;
  let dir = r.pick([1, -1]);
  for (let bar = 0; bar * 16 < k.T; bar++) {
    const grp = order[bar % order.length];
    let t = bar * 16;
    for (const len of grp) {
      const inner = INNER[len] ?? [len];
      const jump = r.pick([3, 4, 2]) + (k.surprise > 0.6 ? 1 : 0);
      deg = clamp(deg - dir * jump, -k.N, k.N + 2);
      inner.forEach((d, j) => {
        out.push({ t, d, deg: deg + dir * j, v: j === 0 ? 0.88 : 0.5, art: j === inner.length - 1 ? 0.7 : 0.85 });
        t += d;
      });
      deg += dir * (inner.length - 1);
      dir = -dir;
    }
  }
  return out;
};

/** 20. Like speaking: most syllables on one reciting note, a stressed syllable a step up, each sentence ending up (asking) or down (telling). */
const speech: Gen = (k) => {
  const r = k.r;
  const WORDS: number[][] = [[1, 1], [1, 1, 2], [2, 1, 1], [1, 1, 1, 1], [3, 1], [2], [1, 2]];
  const reciting = r.pick([0, 1, 2, 4]);
  const out: Abs[] = [];
  let t = r.next() < 0.4 ? 1 : 0;
  while (t < k.T - 2) {
    const sentLen = r.pick([8, 10, 12]);
    const sEnd = Math.min(k.T, t + sentLen);
    const syl: Array<[number, number]> = [];
    while (t < sEnd) { const w = r.pick(WORDS); for (const d of w) { if (t >= sEnd) break; syl.push([t, Math.min(d, sEnd - t)]); t += d; } }
    const stress = Math.floor(r.next() * Math.max(1, syl.length - 1));
    const asking = r.next() < 0.5;
    syl.forEach(([on, d], i) => {
      const lastSyl = i === syl.length - 1;
      const deg = lastSyl ? reciting + (asking ? r.pick([1, 2]) : r.pick([-1, -2])) : i === stress ? reciting + 1 : reciting;
      out.push({ t: on, d: lastSyl ? Math.max(d, 2) : d, deg, v: (i === stress ? 0.74 : 0.56) + (r.next() - 0.5) * 0.08 + metric(on) * 0.4, art: 0.72 });
    });
    t += r.pick([2, 3, 4]); // breath between sentences
  }
  return out;
};

/** 21. Silence on the downbeat: every bar starts with a rest; a small gesture enters late and is followed by silence. */
const rests: Gen = (k) => {
  const r = k.r;
  const out: Abs[] = [];
  let deg = r.pick([0, 2, 4]);
  const bars = Math.max(1, Math.ceil(k.T / 16));
  for (let b = 0; b < bars; b++) {
    const at = b * 16;
    const room = Math.min(16, k.T - at);
    const entry = Math.min(room - 2, r.pick([2, 3, 4, 6]));
    if (entry < 1) continue;
    const notes = r.pick(k.density > 0.6 ? [2, 3, 3] : [1, 2, 2]);
    const lastBar = b === bars - 1;
    let t = at + entry;
    for (let i = 0; i < notes; i++) {
      const long = i === notes - 1;
      const d = long ? r.pick([3, 4]) : r.pick([1, 2]);
      if (t + d > at + room - (lastBar ? 0 : 3)) break;
      deg += i === 0 ? r.pick([-1, 1, 2]) : r.pick([-1, 1]);
      if (lastBar && long) deg = 0;
      out.push({ t, d, deg, v: 0.6 + (long ? 0.04 : 0), art: long ? 1 : 0.85 });
      t += d;
    }
    // a second, shorter gesture after the half bar when lively (still never on a downbeat)
    if (k.density > 0.55 && room >= 16 && t <= at + 9) {
      const t2 = at + r.pick([10, 11]);
      deg += r.pick([-1, 1]);
      out.push({ t: t2, d: 2, deg: lastBar ? 0 : deg, v: 0.52, art: 0.9 });
    }
  }
  return out;
};

/** 22. Tension that resolves: on strong beats a neighbour note leans on the chord tone (or is held over from before) and then steps into it. */
const tension: Gen = (k) => {
  const r = k.r;
  const prog = impliedProg(k);
  const out: Abs[] = [];
  const units = Math.max(1, Math.floor(k.T / 8));
  let line = k.pool[k.home] + r.pick([0, 2, 4, 5]);
  let pendingSus: { t: number; pitch: number; target: number } | null = null;
  for (let u = 0; u < units; u++) {
    const at = u * 8;
    const c = chordAt(k, prog, at);
    const target = pendingSus ? pendingSus.target : nearestCore(k, c, line + r.pick([-2, 0, 2]));
    const allowed = allowedUnder(k, c);
    const above = allowed.find((p) => p > target && !isCore(c, p));
    const below = [...allowed].reverse().find((p) => p < target && !isCore(c, p));
    const nct = pendingSus ? pendingSus.pitch : above !== undefined && above - target <= 2 ? above : below !== undefined && target - below <= 2 ? below : above ?? below;
    const lastUnit = u === units - 1;
    if (lastUnit || nct === undefined) {
      out.push({ t: at, d: k.T - at, pitch: target, v: 0.6 + metric(at), art: 1 });
      break;
    }
    if (pendingSus) {
      // suspension: the tension note was struck before the beat and is held across it
      out.push({ t: pendingSus.t, d: at + 3 - pendingSus.t, pitch: nct, v: 0.74 });
    } else out.push({ t: at, d: 3, pitch: nct, v: 0.82 + metric(at) * 0.5 }); // appoggiatura on the beat
    out.push({ t: at + 3, d: 3, pitch: target, v: 0.54, art: 0.95 });
    // link note: prepares the next tension; sometimes it IS the next tension, struck early (suspension)
    const nextC = chordAt(k, prog, at + 8);
    const nextT = nearestCore(k, nextC, target + r.pick([-2, -1, 1, 2]));
    const nAllowed = allowedUnder(k, nextC);
    const nextNct = nAllowed.find((p) => p > nextT && !isCore(nextC, p));
    if (nextNct !== undefined && nextNct - nextT <= 2 && r.next() < 0.45 && u + 1 < units - 1) {
      pendingSus = { t: at + 6, pitch: nextNct, target: nextT };
    } else {
      pendingSus = null;
      out.push({ t: at + 6, d: 2, pitch: nearestCore(k, c, (target + nextT) / 2 + r.pick([-1, 1])), v: 0.5, art: 0.85 });
    }
    line = nextT;
  }
  return out;
};

/** 23. Chord tones on every beat, joined by passing notes (between) and neighbour notes (step away and back) off the beat. */
const passing: Gen = (k) => {
  const r = k.r;
  const prog = impliedProg(k);
  const out: Abs[] = [];
  const beats = Math.max(1, Math.floor(k.T / 4));
  const c0 = chordAt(k, prog, 0);
  let cur = nearestCore(k, c0, k.pool[k.home] + r.pick([0, 3, 5]));
  let dir = r.pick([1, -1]);
  for (let b = 0; b < beats; b++) {
    const at = b * 4;
    const c = chordAt(k, prog, at);
    if (!isCore(c, cur)) cur = nearestCore(k, c, cur);
    const lastBeat = b === beats - 1;
    if (lastBeat) { out.push({ t: at, d: k.T - at, pitch: cur, v: 0.6 + metric(at), art: 1 }); break; }
    const nc = chordAt(k, prog, at + 4);
    const nAllowed = allowedUnder(k, nc);
    // next chord tone in the running direction (turn at the edges of the register)
    const cands = nAllowed.filter((p) => isCore(nc, p) && (dir > 0 ? p > cur : p < cur));
    let next = dir > 0 ? cands[0] : cands[cands.length - 1];
    if (next === undefined || Math.abs(next - k.pool[k.home]) > 12) { dir = -dir; const c2 = nAllowed.filter((p) => isCore(nc, p) && (dir > 0 ? p > cur : p < cur)); next = dir > 0 ? c2[0] : c2[c2.length - 1]; }
    if (next === undefined) next = cur;
    if (r.next() < 0.18) next = cur; // stay → neighbour figure
    const allowed = allowedUnder(k, c);
    const between = allowed.filter((p) => p > Math.min(cur, next!) && p < Math.max(cur, next!));
    out.push({ t: at, d: between.length ? 2 : next === cur ? 2 : 4, pitch: cur, v: 0.66 + metric(at), art: 0.92 });
    if (next === cur) {
      const up = r.next() < 0.6;
      const nb = up ? allowed.find((p) => p > cur) : [...allowed].reverse().find((p) => p < cur);
      if (nb !== undefined) out.push({ t: at + 2, d: 2, pitch: nb, v: 0.5, art: 0.9 });
    } else if (between.length === 1) out.push({ t: at + 2, d: 2, pitch: between[0], v: 0.5, art: 0.9 });
    else if (between.length >= 2) {
      const seq = next > cur ? between.slice(0, 2) : [...between].reverse().slice(0, 2);
      out.push({ t: at + 2, d: 1, pitch: seq[0], v: 0.5, art: 0.9 });
      out.push({ t: at + 3, d: 1, pitch: seq[1], v: 0.48, art: 0.9 });
    }
    cur = next;
  }
  return out;
};

/** 24. Walking line (bass): a steady beat; the chord's root on the downbeat, chord / scale tones in between, a step into the next root on beat four. */
const walking: Gen = (k) => {
  const r = k.r;
  const prog = impliedProg(k);
  const out: Abs[] = [];
  const top = Math.min(k.hi, k.lo + 16);
  const inBand = (pc: number, near: number) => {
    let best = -1;
    for (let p = k.lo; p <= top; p++) if (m12(p) === pc && (best < 0 || Math.abs(p - near) < Math.abs(best - near))) best = p;
    if (best >= 0) return best;
    const any = allowedUnder(k, { core: [], root: pc, known: false });
    return any.reduce((b, p) => (Math.abs(p - near) < Math.abs(b - near) ? p : b), any[0]);
  };
  const beats = Math.max(1, Math.floor(k.T / 4));
  let prev = k.lo + 5;
  for (let b = 0; b < beats; b++) {
    const at = b * 4;
    const c = chordAt(k, prog, at);
    const nc = chordAt(k, prog, at + 4);
    const allowed = allowedUnder(k, c).filter((p) => p <= top);
    const beatInBar = b % 4;
    const changeNext = nc.root !== c.root || (b + 1) % 4 === 0;
    let p: number;
    if (beatInBar === 0 || (at > 0 && chordAt(k, prog, at - 4).root !== c.root)) p = inBand(c.root, prev); // root when the chord arrives
    else if (changeNext && b < beats - 1) {
      // approach: one step above or below the next root
      const nr = inBand(nc.root, prev);
      const nAllowed = allowedUnder(k, nc).filter((x) => x <= top);
      const above = nAllowed.find((x) => x > nr);
      const below = [...nAllowed].reverse().find((x) => x < nr);
      const opts = [below, above].filter((x): x is number => x !== undefined && x !== prev);
      p = opts.length ? (r.next() < 0.5 ? opts[0] : opts[opts.length - 1]) : nr;
    } else {
      const chordTones = allowed.filter((x) => isCore(c, x) && x !== prev && Math.abs(x - prev) <= 7);
      const steps = allowed.filter((x) => x !== prev && Math.abs(x - prev) <= 3);
      const src = chordTones.length && r.next() < 0.6 ? chordTones : steps.length ? steps : allowed;
      p = r.pick(src);
    }
    out.push({ t: at, d: b === beats - 1 ? k.T - at : 4, pitch: p, v: (beatInBar === 0 ? 0.72 : beatInBar === 2 ? 0.62 : 0.56) + (r.next() - 0.5) * 0.06, art: b === beats - 1 ? 1 : 0.86 });
    prev = p;
  }
  return out;
};

/** 25. Fragment of the selection (needs a selection): its most characteristic 3–4 notes, sequenced downwards, broken smaller, then settled. */
const fragment: Gen = (k) => {
  const r = k.r;
  const ref = [...(k.inp.reference ?? [])].sort((a, b) => a.startTick - b.startTick);
  if (ref.length < 2) return [];
  const degs = ref.map((n) => degreeOf(k.pool, n.pitch) - k.home);
  let bestI = 0; let bestW = Math.min(3, ref.length); let bestScore = -Infinity;
  for (const w of [3, 4]) for (let i = 0; i + w <= ref.length; i++) {
    const iv = degs.slice(i + 1, i + w).map((d, j) => d - degs[i + j]);
    const durs = ref.slice(i, i + w).map((n) => Math.round(n.durationTicks / 120));
    const sc = new Set(iv).size + iv.reduce((a, x) => a + Math.abs(x), 0) * 0.5 + new Set(durs).size + r.next() * 2.5 - (w === 4 ? 0.5 : 0);
    if (sc > bestScore) { bestScore = sc; bestI = i; bestW = w; }
  }
  const fr = ref.slice(bestI, bestI + bestW);
  const t0 = fr[0].startTick;
  const raw = fr.map((n, i) => ({ on: (n.startTick - t0) / S, d: n.durationTicks / S, deg: degs[bestI + i] }));
  const rawLen = Math.max(...raw.map((x) => x.on + x.d));
  const u = rawLen > Math.max(4, k.T / 3) ? 0.5 : 1;
  const cell: Cell = [];
  const fd: number[] = [];
  for (const x of raw) {
    const on = Math.round(x.on * u);
    if (cell.length && on <= cell[cell.length - 1][0]) continue;
    cell.push([on, Math.max(1, Math.round(x.d * u))]);
    fd.push(x.deg);
  }
  for (let i = 0; i + 1 < cell.length; i++) cell[i][1] = Math.max(1, Math.min(cell[i][1], cell[i + 1][0] - cell[i][0]));
  if (cell.length < 2) return [];
  const len = Math.ceil(Math.max(2, cell[cell.length - 1][0] + cell[cell.length - 1][1]) / 2) * 2;
  const out: Abs[] = [];
  const seqStep = r.pick([1, 1, -1, 2]); // mostly downwards, a step at a time
  const gap = r.pick([0, 0, 2]); // sometimes a breath between statements
  let t = 0;
  let s = 0;
  const seqEnd = k.T * 0.6;
  while (t + len <= seqEnd || s === 0) {
    cell.forEach(([on, d], i) => out.push({ t: t + on, d, deg: fd[i] - s * seqStep, v: 0.7 - s * 0.03 + metric(t + on), art: 0.9 }));
    t += len + gap; s++;
    if (t >= k.T) break;
  }
  // liquidation: two notes of the fragment (its tail, or its head), twice as fast, twice
  const useHead = r.next() < 0.35;
  const pick2 = useHead ? cell.slice(0, 2) : cell.slice(-2);
  const pickDeg = useHead ? fd.slice(0, 2) : fd.slice(-2);
  const tail = pick2.map(([on, d]) => [Math.floor(on / 2), Math.max(1, Math.floor(d / 2))] as [number, number]);
  const tailBase = tail[0][0];
  const tailLen = Math.max(1, tail[tail.length - 1][0] + tail[tail.length - 1][1] - tailBase);
  for (let rep = 0; rep < 2 && t + tailLen < k.T - 2; rep++) {
    tail.forEach(([on, d], i) => out.push({ t: t + on - tailBase, d, deg: pickDeg[i] - s * seqStep - rep, v: 0.6 + metric(t), art: 0.8 }));
    t += tailLen;
  }
  if (t < k.T) out.push({ t, d: k.T - t, deg: r.next() < 0.5 ? fd[0] - s * seqStep : 0, v: 0.58 + metric(t), art: 1 });
  return out;
};

// ── registry ─────────────────────────────────────────────────────────────

type DefIn = Omit<StrategyDef, 'generate' | 'version' | 'needsRef' | 'selfGuided' | 'register'> & { gen: Gen; selfGuided?: boolean; register?: 'any' | 'low' };

const def = (d: DefIn): StrategyDef => ({
  id: d.id, name: d.name, hint: d.hint, refUse: d.refUse, needsRef: d.refUse === 'required', family: d.family,
  selfGuided: !!d.selfGuided, register: d.register ?? 'any', version: STRATEGY_VERSION,
  generate: (input, seed) => {
    if (d.refUse === 'required' && !(input.reference && input.reference.length >= 2)) return [];
    const k = makeKit(input, seed);
    return realise(k, d.gen(k));
  },
});

export const STRATEGIES: StrategyDef[] = [
  def({ id: 'l1-strong-motif', name: '一個好記的動機', hint: '三四個音的短動機，一步一步往下（或往上）重複，最後回家', refUse: 'optional', family: 'motif', gen: strongMotif }),
  def({ id: 'l1-tail-change', name: '換個尾巴', hint: '同一句話說好幾次，開頭不變，結尾每次去不同的地方', refUse: 'optional', family: 'motif', gen: tailChange }),
  def({ id: 'l1-same-rhythm', name: '同節奏新音高', hint: '每小節節奏一樣，音的高低每次換個形狀', refUse: 'optional', family: 'motif', gen: sameRhythm }),
  def({ id: 'l1-same-pitches', name: '同音高新節奏', hint: '同一串音，每小節換一種節奏說出來', refUse: 'optional', family: 'motif', gen: samePitches }),
  def({ id: 'l1-mirror', name: '照鏡子', hint: '一個小動機，接著上下顛倒、前後倒轉', refUse: 'optional', family: 'motif', gen: mirror }),
  def({ id: 'l1-ostinato', name: '固執的小循環', hint: '一拍長的小音型一直重複，偶爾改一個音', refUse: 'none', family: 'motif', gen: ostinato }),
  def({ id: 'l1-question-answer', name: '先問再答', hint: '前半句停在沒說完的地方，後半句用同樣的開頭回家', refUse: 'optional', family: 'form', gen: questionAnswer }),
  def({ id: 'l1-delayed-answer', name: '慢半拍的回答', hint: '短短問一句，安靜很久，回答才出現', refUse: 'none', family: 'form', gen: delayedAnswer }),
  def({ id: 'l1-call-echo', name: '呼喚與回聲', hint: '每小節前半喊一聲，後半有個小聲的回音', refUse: 'none', family: 'form', gen: callEcho }),
  def({ id: 'l1-contrast', name: '唱反調', hint: '和選取的樂句相反：快變慢、低變高，但用它自己的音程', refUse: 'required', family: 'reference', gen: contrast }),
  def({ id: 'l1-return', name: '主題回來了', hint: '先說主題，岔出去走走，最後原封不動回來', refUse: 'optional', family: 'form', gen: returnTheme }),
  def({ id: 'l1-cadence', name: '慢慢收尾', hint: '一步一步走回家，越走越慢、越來越輕', refUse: 'none', family: 'form', gen: cadence }),
  def({ id: 'l1-sentence', name: '說一句完整的話', hint: '一個想法、再說一次，然後拆成小塊加快，走到句尾', refUse: 'optional', family: 'form', gen: sentence }),
  def({ id: 'l1-expand', name: '越張越開', hint: '在一個音上下來回，幅度越來越大', refUse: 'none', family: 'range', gen: expand }),
  def({ id: 'l1-contract', name: '慢慢收攏', hint: '一開始上下很遠，越來越近，最後落在家', refUse: 'none', family: 'range', gen: contract }),
  def({ id: 'l1-gap-fill', name: '大跳再補回來', hint: '先大大跳上去，再一步一步走回來填滿空隙', refUse: 'none', family: 'range', gen: gapFill }),
  def({ id: 'l1-accent-shift', name: '移動的重音', hint: '同樣的音型一直走，最大聲的那個音每小節往後挪一格', refUse: 'none', family: 'rhythm', gen: accentShift }),
  def({ id: 'l1-hemiola', name: '三對四', hint: '每三格一個音，跨過四拍的小節，像在拍子上滑動', refUse: 'none', family: 'rhythm', gen: hemiola }),
  def({ id: 'l1-odd-groups', name: '五加三、七加九', hint: '不規則的分組，每組開頭用力一跳，方向輪流', refUse: 'none', family: 'experimental', gen: oddGroups }),
  def({ id: 'l1-speech', name: '像在說話', hint: '大多停在同一個音上念，句尾往上問或往下說', refUse: 'none', family: 'rhythm', gen: speech }),
  def({ id: 'l1-rests', name: '把第一拍空下來', hint: '每小節開頭都安靜，聲音晚一點進來，再留白', refUse: 'none', family: 'rhythm', gen: rests }),
  def({ id: 'l1-tension', name: '靠過去再落下', hint: '重拍先停在和聲旁邊的音，再一步落進和聲', refUse: 'none', family: 'harmony', gen: tension, selfGuided: true }),
  def({ id: 'l1-passing', name: '和弦音之間散步', hint: '每拍踩在和聲上，中間用經過的音和鄰近的音連起來', refUse: 'none', family: 'harmony', gen: passing, selfGuided: true }),
  def({ id: 'l1-walking', name: '走路的低音', hint: '穩穩的每拍一個音，第一拍踩根音，第四拍走向下一個和弦', refUse: 'none', family: 'harmony', gen: walking, selfGuided: true, register: 'low' }),
  def({ id: 'l1-fragment', name: '撿一小段來發展', hint: '從選取的樂句撿最有特色的三四個音，往下重複、拆小、收尾', refUse: 'required', family: 'reference', gen: fragment }),
];

export const strategyById = (id: string | null | undefined) => STRATEGIES.find((s) => s.id === id);

export interface StrategyPhrase {
  strategy: string;
  events: PhraseEvent[];
  lengthTicks: number;
  signature: string;
}

/**
 * Convenience wrapper for the UI: runs one strategy; when `previous` (the last
 * candidate's signature) is given and the result is identical, it tries a few
 * derived seeds so a reroll is audibly different. Deterministic.
 */
export function generateStrategy(id: string, input: StrategyInput, seed: number, previous?: string): StrategyPhrase {
  const s = strategyById(id);
  const lengthTicks = Math.max(4, Math.round(clamp(input.bars, 0.25, 16) * 16)) * S;
  if (!s) return { strategy: id, events: [], lengthTicks, signature: '' };
  let events = s.generate(input, seed);
  for (let k = 1; k <= 4 && previous !== undefined && phraseSignature(events) === previous; k++) events = s.generate(input, (seed ^ Math.imul(k, 0x9e3779b1)) >>> 0);
  return { strategy: id, events, lengthTicks, signature: phraseSignature(events) };
}
