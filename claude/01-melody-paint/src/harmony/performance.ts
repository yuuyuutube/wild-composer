/**
 * Performance patterns (pure): how a frozen chord (upper voices + bass) is
 * played across a region. Each pattern produces real onsets, lengths and
 * velocities — not an animation. Small timing/velocity variations come from the
 * region's seed, so a loop sounds the same every pass and on every device.
 *
 * All events stay inside [0, dur) of the region; shorter regions get a
 * truncated cycle (they are never stretched).
 */
import { makeRng } from '../domain/rng';
import { LIB01_PATTERNS, LIB01_PERFS, type ArpPath, type One, type PatternStyle, type Sel } from './patterns-lib01';

/** The seven original styles (hand-coded below, behaviour frozen). */
export type BasePerfId = 'held' | 'rain' | 'ripple' | 'swing' | 'sparse' | 'breath' | 'cut';
/**
 * Library styles are data (patterns-lib01.ts) with `l1-` ids. The template
 * keeps every existing `Record<PerfId, …>` valid (the base keys stay required)
 * while new ids type-check; unknown ids play as 'held'.
 */
export type PerfId = BasePerfId | `l1-${string}`;

export interface PerfDef {
  id: PerfId;
  name: string;
  hint: string;
}

export const PERFORMANCES: PerfDef[] = [
  { id: 'held', name: '平塗', hint: '一起響，撐滿整格' },
  { id: 'rain', name: '雨落', hint: '從低到高一個一個落下' },
  { id: 'ripple', name: '漣漪', hint: '每拍輕輕重複一部分' },
  { id: 'swing', name: '搖擺', hint: '低音和上方輪流出現' },
  { id: 'sparse', name: '留白', hint: '只在幾個點上發聲' },
  { id: 'breath', name: '呼吸', hint: '慢慢進來，慢慢離開' },
  { id: 'cut', name: '切光', hint: '短促、有切分的重音' },
  // Library Expansion Vol. 01 (pattern data in patterns-lib01.ts)
  ...LIB01_PERFS,
];

export const perfById = (id: string): PerfDef => PERFORMANCES.find((p) => p.id === id) ?? PERFORMANCES[0];

export interface PerfEvent {
  role: 'upper' | 'bass';
  pitch: number;
  /** Offset from the region start. */
  start: number;
  dur: number;
  /** 0–1, multiplied by the region velocity later. */
  vel: number;
}

export interface PerfOpts {
  /** 0 = sparser, 1 = busier (affects ripple / cut / sparse). */
  density?: number;
}

const BEAT = 960;
const BAR = BEAT * 4;
const MIN_DUR = 30;

/** Loudness balance: more voices → each one a little softer, so a thick chord isn't just louder. */
export const voiceScale = (n: number): number => Math.sqrt(3 / Math.max(3, n));

const BASE_IDS = new Set<string>(['held', 'rain', 'ripple', 'swing', 'sparse', 'breath', 'cut']);

export function perform(upper: number[], bass: number | null, dur: number, perf: PerfId, seed: number, opts: PerfOpts = {}): PerfEvent[] {
  const out: PerfEvent[] = [];
  if (dur <= 0 || (!upper.length && bass === null)) return out;
  if (!BASE_IDS.has(perf)) {
    const pat = LIB01_PATTERNS[perf];
    if (pat) return playPattern(pat, upper, bass, dur, seed, opts.density ?? 0.5);
    perf = 'held';
  }
  const rng = makeRng(seed ^ 0x51f15e);
  const density = opts.density ?? 0.5;
  const up = [...upper].sort((a, b) => a - b);
  const vs = voiceScale(up.length);
  const add = (role: PerfEvent['role'], pitch: number, start: number, d: number, vel: number) => {
    const s = Math.max(0, Math.round(start));
    const e = Math.min(dur, Math.round(start + d));
    if (e - s < MIN_DUR) return;
    out.push({ role, pitch, start: s, dur: e - s, vel: Math.max(0.05, Math.min(1, Math.round(vel * 1000) / 1000)) });
  };
  const chord = (start: number, d: number, vel: number) => { for (const p of up) add('upper', p, start, d, vel * vs); };
  const jit = (amt: number) => Math.round((rng.next() - 0.5) * 2 * amt);
  const cycles = Math.max(1, Math.ceil(dur / BAR));

  switch (perf) {
    case 'held': {
      if (bass !== null) add('bass', bass, 0, dur, 0.74);
      chord(0, dur, 0.62);
      break;
    }
    case 'rain': {
      // low → high, each voice holds to the end of its bar; a bar repeats with a softer second pass
      const step = dur < BEAT * 2 ? 240 : 480;
      for (let c = 0; c < cycles; c++) {
        const t0 = c * BAR;
        const end = Math.min(dur, t0 + BAR);
        let t = t0;
        if (bass !== null) { add('bass', bass, t, end - t, 0.7); t += step; }
        up.forEach((p, i) => add('upper', p, t + i * step + jit(10), end - (t + i * step), (0.5 + 0.12 * (i / Math.max(1, up.length - 1)) + jit(4) / 100) * vs * 1.3));
      }
      break;
    }
    case 'ripple': {
      // bass holds the bar; on each beat a changing subset of the upper voices
      const hits = density > 0.66 ? 2 : 1; // per beat
      const sub = BEAT / hits;
      const accents = [0.62, 0.42, 0.54, 0.42];
      for (let c = 0; c < cycles; c++) {
        const t0 = c * BAR;
        if (bass !== null) add('bass', bass, t0, Math.min(BAR, dur - t0), 0.68);
        for (let b = 0; b < 4 * hits; b++) {
          const t = t0 + b * sub;
          if (t >= dur) break;
          const beat = Math.floor(b / hits);
          // alternate: upper half / lower half / all, decided by the seed
          const pick = rng.int(0, 2);
          const voices = pick === 0 ? up.slice(Math.floor(up.length / 2)) : pick === 1 ? up.slice(0, Math.ceil(up.length / 2)) : up;
          const v = accents[beat] * (b % hits === 0 ? 1 : 0.75) + jit(5) / 100;
          for (const p of voices) add('upper', p, t + jit(8), sub * 0.92, v * vs * 1.15);
        }
      }
      break;
    }
    case 'swing': {
      // bass on 1 and 3, the chord answers on 2 and 4, slightly behind the beat
      for (let c = 0; c < cycles; c++) {
        const t0 = c * BAR;
        for (let b = 0; b < 4; b++) {
          const t = t0 + b * BEAT;
          if (t >= dur) break;
          if (b % 2 === 0) { if (bass !== null) add('bass', bass, t, BEAT * 0.9, b === 0 ? 0.78 : 0.66); else chord(t, BEAT * 0.5, 0.4); }
          else chord(t + 28 + jit(10), BEAT * 0.72, (b === 3 ? 0.56 : 0.6) + jit(3) / 100);
        }
      }
      break;
    }
    case 'sparse': {
      // a few chosen moments per bar, the rest is silence
      const cells: Array<Array<[number, number]>> = [
        [[0, BEAT * 1.5]],
        [[0, BEAT * 0.75], [BEAT * 2.5, BEAT * 0.5]],
        [[BEAT * 0.5, BEAT * 1.5]],
        [[0, BEAT * 0.5], [BEAT * 1.5, BEAT * 0.5]],
        [[BEAT * 2, BEAT * 1.5]],
      ];
      const busy = density > 0.66;
      for (let c = 0; c < cycles; c++) {
        const t0 = c * BAR;
        const cell = cells[rng.int(0, cells.length - 1)];
        const hits = busy ? cell : cell.slice(0, 1);
        hits.forEach(([s, d], i) => {
          if (bass !== null && i === 0) add('bass', bass, t0 + s, d, 0.66);
          chord(t0 + s, d, i === 0 ? 0.58 : 0.46);
        });
      }
      break;
    }
    case 'breath': {
      // voices enter one by one and leave from the top down; quiet
      const n = up.length;
      const enter = Math.min(180, dur / (n + 3));
      const tail = Math.max(MIN_DUR * 2, Math.min(240, dur / (n + 3)));
      if (bass !== null) add('bass', bass, 0, dur - 40, 0.5);
      up.forEach((p, i) => {
        const s = i * enter + Math.abs(jit(20));
        const e = dur - 40 - (n - 1 - i) * tail;
        add('upper', p, s, e - s, (0.4 + jit(3) / 100) * vs * 1.2);
      });
      break;
    }
    case 'cut': {
      // short stabs on a syncopated 16th grid; a bass note under the first of each half bar
      const pats = density > 0.66
        ? ['x..x..x...x.x..x', 'x..x.x..x..x..x.', 'x.x..x...x.x.x..']
        : ['x..x..x.........', 'x.....x...x.....', '...x..x...x.....'];
      for (let c = 0; c < cycles; c++) {
        const t0 = c * BAR;
        const pat = pats[rng.int(0, pats.length - 1)];
        let lastBassHalf = -1;
        for (let k = 0; k < 16; k++) {
          if (pat[k] !== 'x') continue;
          const t = t0 + k * 240;
          if (t >= dur) break;
          const accent = k % 4 !== 0; // off-beat hits are the accented ones
          const half = Math.floor(k / 8);
          if (bass !== null && half !== lastBassHalf) { add('bass', bass, t, 220, 0.72); lastBassHalf = half; }
          chord(t, k % 4 === 3 ? 200 : 170, accent ? 0.7 : 0.54);
        }
      }
      break;
    }
  }
  return out.sort((a, b) => a.start - b.start || a.pitch - b.pitch);
}

// ── pattern engine (Library Expansion Vol. 01) ──
// Plays the pattern language described in patterns-lib01.ts. Base styles above
// never pass through here.

/** Index of a single-voice selector in an ascending voicing of n notes; -1 = bass. */
function oneIndex(sel: One, n: number): number {
  switch (sel) {
    case 'B': return -1;
    case 'L': return 0;
    case 'L2': return Math.min(1, n - 1);
    case 'T2': return Math.max(0, n - 2);
    case 'T': return n - 1;
    case 'M': return Math.floor((n - 1) / 2);
  }
}

function arpPath(a: ArpPath, n: number): number[] {
  const upIdx = Array.from({ length: n }, (_, i) => i);
  if (Array.isArray(a)) return a.map((s) => oneIndex(s, n));
  switch (a) {
    case 'up': return upIdx;
    case 'down': return [...upIdx].reverse();
    case 'updown': return n <= 2 ? upIdx : [...upIdx, ...upIdx.slice(1, -1).reverse()];
    case 'downup': return n <= 2 ? [...upIdx].reverse() : [...[...upIdx].reverse(), ...upIdx.slice(1, -1)];
  }
}

/** Upper-voice indices (and whether the bass joins) for a selector. */
function selIndices(sel: Exclude<Sel, 'P'>, n: number): { idx: number[]; bass: boolean } {
  const range = (a: number, b: number) => Array.from({ length: Math.max(0, b - a) }, (_, i) => a + i);
  switch (sel) {
    case 'B': return { idx: [], bass: true };
    case 'L': case 'L2': case 'T2': case 'T': return { idx: [oneIndex(sel, n)], bass: false };
    case 'M': { const inner = range(1, n - 1); return { idx: inner.length ? inner : [oneIndex('M', n)], bass: false }; }
    case 'D': return { idx: range(0, Math.ceil(n / 2)), bass: false };
    case 'H': return { idx: range(Math.floor(n / 2), n), bass: false };
    case 'I': return { idx: n > 1 ? range(1, n) : [0], bass: false };
    case 'S': return { idx: n > 1 ? [0, n - 1] : [0], bass: false };
    case 'A': return { idx: range(0, n), bass: false };
    case 'X': return { idx: range(0, n), bass: true };
  }
}

interface RawEv { role: PerfEvent['role']; pitch: number; start: number; end: number; vel: number; tie: boolean; dead?: boolean }

/** Layer threshold shift across the strip: build = thirds (w0 → +w1 → +w2), fade = the reverse, swell = thick in the middle. */
const arcLayer = (arc: PatternStyle['arc'], p: number): number =>
  arc === 'build' ? -1 + 3 * p : arc === 'fade' ? 2 - 3 * p : arc === 'swell' ? -1 + 3 * (1 - Math.abs(2 * p - 1)) : 0;
const arcVel = (arc: PatternStyle['arc'], p: number): number =>
  arc === 'build' ? 0.72 + 0.33 * p : arc === 'fade' ? 1 - 0.45 * p : arc === 'swell' ? 0.78 + 0.27 * (1 - Math.abs(2 * p - 1)) : 1;

export function playPattern(st: PatternStyle, upper: number[], bass: number | null, dur: number, seed: number, density: number): PerfEvent[] {
  const rng = makeRng(seed ^ 0x11b01);
  const up = [...upper].sort((a, b) => a - b);
  const n = up.length;
  const stepT = BAR / st.grid;
  const nBars = Math.max(1, Math.ceil(dur / BAR));
  const theta0 = 1 + (Math.max(0, Math.min(1, density)) - 0.5) * 2;
  const path = n ? arpPath(st.arp ?? 'up', n) : [-1];
  let arpI = 0;
  const raw: RawEv[] = [];

  for (let c = 0; c < nBars; c++) {
    const t0 = c * BAR;
    const bar = c === nBars - 1 && nBars > 1 && st.last ? st.last
      : c === 0 && st.first ? st.first
      : st.pick === 'seed' ? st.bars[rng.int(0, st.bars.length - 1)]
      : st.bars[c % st.bars.length];
    if (st.arpReset !== 'never') arpI = 0;
    const steps = bar.map((s, i) => [s, i] as const).sort((a, b) => a[0][0] - b[0][0] || a[1] - b[1]).map(([s]) => s);
    for (const [at, sel, len, vel, o = {}] of steps) {
      // rng is consumed for every step, so density / bass changes never shift the timing of other hits
      const loose = st.human ? Math.round((rng.next() - 0.5) * 2 * st.human) : 0;
      const vj = 1 + (rng.next() - 0.5) * 0.06;
      const grid0 = t0 + at * stepT;
      const p = Math.max(0, Math.min(1, grid0 / dur));
      const w = o.w ?? 0;
      let pIdx: number | null = null;
      if (sel === 'P') { pIdx = path[arpI % path.length]; arpI++; }
      if (w > 0 && w > theta0 + arcLayer(st.arc, p) + 1e-9) continue;
      const swing = Number.isInteger(at) && at % 2 === 1 ? (st.swing ?? 0) * stepT : 0;
      const s0 = Math.max(0, grid0 + swing + (o.off ?? 0) + loose);
      if (s0 >= dur) continue;
      let end = grid0 + swing + (o.off ?? 0) + loose + len * stepT;
      if (st.pedal) {
        const P = st.pedal * stepT;
        end = Math.max(end, t0 + (Math.floor((s0 - t0) / P) + 1) * P - 24);
      }
      const aVel = arcVel(st.arc, p) * vj;
      // who sounds
      let idx: number[]; let withBass: boolean;
      if (pIdx !== null) { idx = pIdx >= 0 ? [pIdx] : []; withBass = pIdx < 0; } else ({ idx, bass: withBass } = selIndices(sel as Exclude<Sel, 'P'>, n));
      idx = [...new Set(idx)].filter((i) => i >= 0 && i < n);
      const m = idx.length;
      const roll = o.roll ?? 0;
      if (withBass && bass !== null) {
        const bStart = roll < 0 ? s0 + m * -roll : s0;
        raw.push({ role: 'bass', pitch: bass, start: bStart, end, vel: vel * (sel === 'X' ? 1.08 : 1) * aVel, tie: !!o.tie });
      }
      const vsU = voiceScale(m);
      idx.forEach((i, k) => {
        const order = roll >= 0 ? k + (withBass && bass !== null && roll > 0 ? 1 : 0) : m - 1 - k;
        raw.push({ role: 'upper', pitch: up[i], start: s0 + order * Math.abs(roll), end, vel: vel * vsU * aVel, tie: !!o.tie });
      });
    }
  }

  // re-articulation: a pitch struck again while it still sounds cuts the older note,
  // unless the older one is a tied anticipation (then the new strike is absorbed)
  raw.sort((a, b) => a.start - b.start || a.pitch - b.pitch);
  const sounding = new Map<string, RawEv>();
  for (const e of raw) {
    const key = `${e.role}:${e.pitch}`;
    const prev = sounding.get(key);
    if (prev && !prev.dead && prev.end > e.start) {
      if (prev.tie) { e.dead = true; continue; }
      prev.end = e.start;
      if (prev.end - prev.start < MIN_DUR) prev.dead = true;
    }
    sounding.set(key, e);
  }

  const out: PerfEvent[] = [];
  for (const e of raw) {
    if (e.dead) continue;
    const s = Math.max(0, Math.round(e.start));
    const t = Math.min(dur, Math.round(e.end));
    if (t - s < MIN_DUR) continue;
    out.push({ role: e.role, pitch: e.pitch, start: s, dur: t - s, vel: Math.max(0.05, Math.min(1, Math.round(e.vel * 1000) / 1000)) });
  }
  if (!out.length) {
    // a strip shorter than the pattern's first hit still sounds: one soft held chord
    if (bass !== null) out.push({ role: 'bass', pitch: bass, start: 0, dur, vel: 0.6 });
    for (const p of up) out.push({ role: 'upper', pitch: p, start: 0, dur, vel: Math.round(0.5 * voiceScale(n) * 1000) / 1000 });
    if (dur < MIN_DUR) return [];
  }
  return out.sort((a, b) => a.start - b.start || a.pitch - b.pitch);
}
