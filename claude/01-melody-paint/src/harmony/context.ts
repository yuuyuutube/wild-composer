/**
 * Harmonic magnetism (pure, no side effects): suggestions for one time span,
 * given the melody that really sounds there, the neighbouring regions, the
 * palette and the mode.
 *
 * Not a fixed progression and not a single consonance score: every swatch × root
 * is voiced for real (with voice leading from the previous region) and scored on
 * several separate axes; each category weighs them differently, and the final
 * pick among the top few is seeded (so a reroll differs, and a seed reproduces).
 */
import { makeRng } from '../domain/rng';
import { notePitchAt } from '../domain/music';
import type { Mode, Note } from '../domain/types';
import { SWATCHES, homeIntervals, pcsOf, type SwatchDef, type SwatchFamily } from './swatches';
import { voice, movement, commonTones } from './voicing';
import type { RegionVoicing } from './model';

export type Category = 'continue' | 'turn' | 'suspend' | 'settle' | 'free';

export const CATEGORY_NAMES: Record<Category, string> = {
  continue: '自然延續',
  turn: '換個方向',
  suspend: '保留懸念',
  settle: '安定下來',
  free: '隨手抽',
};

export interface Neighbour {
  upper: number[];
  bass: number | null;
  root: number;
  swatchId: string;
  family?: SwatchFamily;
  intervals: number[];
}

export interface ContextInput {
  start: number;
  end: number;
  /** Melody (reference) notes; harmony notes must not be passed here. */
  melody: Note[];
  prev?: Neighbour | null;
  next?: Neighbour | null;
  /** This span ends the piece. */
  isLast: boolean;
  mode: Mode;
  magnet: boolean;
  root: number;
  scale: number[];
  voicing: RegionVoicing;
  seed: number;
  /** Swatches available (built-ins by default; private ones may be added). */
  swatches?: SwatchDef[];
  /** Pitch signatures to avoid (e.g. what is there now). */
  avoid?: string[];
  /** Only these categories, in this order. */
  want?: Category[];
  /** Restrict roots (pitch classes). */
  roots?: number[];
}

export interface HarmonyCandidate {
  swatch: SwatchDef;
  intervals: number[];
  root: number;
  upper: number[];
  bass: number | null;
  category: Category;
  reason: string;
  seed: number;
}

export const signature = (upper: number[], bass: number | null) => `${bass ?? '-'}|${[...upper].sort((a, b) => a - b).join(',')}`;

/** How much tension a swatch carries (0 = at rest, 1 = very unstable). Engineering notes, not shown. */
export const TENSION: Record<string, number> = {
  dawn: 0.08, window: 0.18, clear: 0.15, water: 0.32, breeze: 0.2,
  photo: 0.3, rain: 0.22, letter: 0.32, amber: 0.38, afternoon: 0.26,
  float: 0.36, frosted: 0.42, astral: 0.5, moonedge: 0.55, thinice: 0.48,
  question: 0.72, unsaid: 0.6, darkdoor: 0.78, otherworld: 0.82, crack: 0.92, shards: 0.95,
  home: 0, horizon: 0.1, breath: 0,
  farhills: 0.35, dusk: 0.3, bluepane: 0.8, glow: 0.2,
};
export const tensionOf = (s: { id: string; family?: SwatchFamily }) =>
  TENSION[s.id] ?? ({ bright: 0.2, soft: 0.3, dream: 0.45, tension: 0.8, still: 0.1 } as Record<SwatchFamily, number>)[s.family ?? 'soft'];

export interface MelodyProfile {
  /** weight per pitch class */
  w: number[];
  total: number;
  /** weight of notes that are clearly between semitones */
  micro: number;
  /** weighted mean fractional offset of the melody (for zero gravity) */
  frac: number;
  /** highest and lowest sounding pitch */
  lo: number;
  hi: number;
}

/**
 * Melody that really sounds in [start, end): long notes, notes on the beat and
 * the note that opens the span weigh more; quick passing notes weigh less.
 * Slides are sampled along their curve; between-semitone pitches add to `micro`
 * instead of being forced onto a pitch class.
 */
export function profile(melody: Note[], start: number, end: number): MelodyProfile {
  const w = new Array(12).fill(0);
  let total = 0;
  let micro = 0;
  let fracSum = 0;
  let fracW = 0;
  let lo = Infinity;
  let hi = -Infinity;
  for (const n of melody) {
    const s = Math.max(start, n.startTick);
    const e = Math.min(end, n.startTick + n.durationTicks);
    if (e <= s) continue;
    let weight = (e - s) / 480;
    if (n.startTick % 960 === 0) weight *= 1.5;
    if (n.startTick <= start && n.startTick + n.durationTicks > start) weight *= 1.3;
    if (n.durationTicks >= 960) weight *= 1.3;
    if (n.durationTicks < 240) weight *= 0.45;
    weight *= 0.5 + n.velocity * 0.5;
    const samples = n.pitchCurve?.length ? 6 : 1;
    for (let k = 0; k < samples; k++) {
      const t = samples === 1 ? Math.max(s, n.startTick) : s + ((e - s) * (k + 0.5)) / samples;
      const p = notePitchAt(n, t);
      const near = Math.round(p);
      const f = Math.abs(p - near);
      const share = weight / samples;
      w[((near % 12) + 12) % 12] += share * Math.max(0, 1 - 2 * f);
      micro += share * Math.min(1, 2 * f);
      fracSum += (p - near) * share;
      fracW += share;
      total += share;
      lo = Math.min(lo, p);
      hi = Math.max(hi, p);
    }
  }
  return { w, total, micro, frac: fracW ? fracSum / fracW : 0, lo: isFinite(lo) ? lo : 60, hi: isFinite(hi) ? hi : 72 };
}

interface Scored {
  swatch: SwatchDef;
  intervals: number[];
  root: number;
  upper: number[];
  bass: number | null;
  fit: number;
  clash: number;
  scaleFit: number;
  common: number;
  move: number;
  motion: number;
  tension: number;
  isHome: boolean;
  famDiff: number;
}

const mod12 = (v: number) => ((Math.round(v) % 12) + 12) % 12;

function rootMotion(from: number, to: number): number {
  const d = mod12(to - from);
  if (d === 0) return 0.1;
  if (d === 5 || d === 7) return 1;
  if (d === 3 || d === 4 || d === 8 || d === 9) return 0.75;
  if (d === 2 || d === 10) return 0.6;
  return 0.35;
}

function score(s: SwatchDef, intervals: number[], root: number, input: ContextInput, mel: MelodyProfile): Scored {
  const pcs = pcsOf(intervals, root);
  const set = new Set(pcs);
  const scalePcs = new Set(input.scale.map((i) => mod12(input.root + i)));
  let fit = 0;
  let clash = 0;
  if (mel.total > 0) {
    for (let pc = 0; pc < 12; pc++) {
      if (!mel.w[pc]) continue;
      if (set.has(pc)) fit += mel.w[pc];
      // a melody note a semitone above a chord tone that is not itself in the chord rubs hardest
      else if (set.has(mod12(pc - 1))) clash += mel.w[pc];
      else if (set.has(mod12(pc + 1))) clash += mel.w[pc] * 0.4;
    }
    fit /= mel.total;
    clash /= mel.total;
  }
  const scaleFit = pcs.length ? pcs.filter((pc) => scalePcs.has(pc)).length / pcs.length : 1;
  // keep the chord under the melody: centre a little below its lowest sounding note
  const center = mel.total > 0 ? Math.min(input.voicing.center, Math.max(56, mel.lo - 5)) : input.voicing.center;
  const v = voice(intervals, root, { ...input.voicing, center, bassCenter: 43, prev: input.prev?.upper, pedalPc: input.root });
  const prev = input.prev;
  const common = prev && prev.upper.length ? commonTones(prev.upper, v.upper) / Math.max(1, v.upper.length) : 0;
  const move = prev && prev.upper.length ? movement(prev.upper, v.upper) / Math.max(1, v.upper.length) : 0;
  const motion = prev ? rootMotion(prev.root, root) : 0.5;
  const famDiff = prev && prev.family && s.family !== prev.family ? 1 : 0;
  return {
    swatch: s, intervals, root, upper: v.upper, bass: v.bass,
    fit, clash, scaleFit, common, move, motion, tension: tensionOf(s),
    isHome: mod12(root) === mod12(input.root) && tensionOf(s) < 0.3, famDiff,
  };
}

function objective(c: Scored, cat: Category, input: ContextInput, hasMelody: boolean): number {
  const scaleW = input.mode === 'greenhouse' ? 1.2 : input.mode === 'wild' ? 0.35 : 0;
  const clashW = input.mode === 'greenhouse' ? 1.3 : input.mode === 'wild' ? 0.45 : 0.25;
  const melW = hasMelody ? 1 : 0;
  const prevT = input.prev ? tensionOf({ id: input.prev.swatchId, family: input.prev.family }) : 0.25;
  const borrowed = 1 - c.scaleFit;
  switch (cat) {
    case 'continue':
      return melW * (1.7 * c.fit - clashW * c.clash) + scaleW * c.scaleFit + 0.9 * c.common - 0.12 * c.move
        + 0.3 * c.motion - 0.7 * Math.abs(c.tension - Math.min(0.45, prevT + 0.1)) - (c.swatch.id === 'shards' ? 0.6 : 0);
    case 'turn':
      return melW * (1.4 * c.fit - clashW * c.clash) + scaleW * 0.6 * c.scaleFit + 0.7 * (1 - c.common) + 0.45 * c.famDiff
        + (input.prev && mod12(c.root - input.prev.root) >= 3 && mod12(c.root - input.prev.root) <= 9 ? 0.35 : 0)
        + (input.mode === 'wild' ? 0.5 * borrowed : 0) - 0.05 * c.move;
    case 'suspend':
      return melW * (1.2 * c.fit - clashW * 0.7 * c.clash) + scaleW * 0.5 * c.scaleFit
        + 1.1 * Math.min(c.tension, input.mode === 'greenhouse' ? 0.8 : 1) - (c.isHome ? 0.8 : 0)
        + (input.next ? 0.35 * rootMotion(c.root, input.next.root) : 0) + 0.2 * c.common;
    case 'settle':
      return melW * (1.4 * c.fit - clashW * c.clash) + scaleW * c.scaleFit + (mod12(c.root) === mod12(input.root) ? 1.2 : 0)
        + 0.9 * (1 - c.tension) + 0.35 * c.common - 0.08 * c.move;
    case 'free':
      return 0;
  }
}

const NUM_REASONS = ['', '一個', '兩個', '三個', '四個', '五個'];

function reasonFor(c: Scored, cat: Category, input: ContextInput, hasMelody: boolean): string {
  const parts: string[] = [];
  const nCommon = input.prev ? commonTones(input.prev.upper, c.upper) : 0;
  if (cat === 'continue') {
    if (nCommon >= 2) parts.push(`留住${NUM_REASONS[Math.min(5, nCommon)]}聲音，其他輕輕移動`);
    else if (input.prev) parts.push('順著前一格往下走');
    else parts.push('一個好開始的顏色');
  } else if (cat === 'turn') {
    if (input.prev && c.bass !== null && input.prev.bass !== null) parts.push(c.bass > input.prev.bass ? '低音往上走，換一個方向' : '低音往下沉，換一個方向');
    else parts.push('換一個方向');
    if (c.scaleFit < 1) parts.push('借一點色票外的顏色');
  } else if (cat === 'suspend') {
    parts.push(input.isLast ? '結尾不急著回家' : '讓這裡懸著，等下一格');
  } else if (cat === 'settle') {
    parts.push(input.isLast ? '在這裡落腳' : '先在這裡站穩');
  }
  if (hasMelody && c.fit >= 0.6 && parts.length < 2) parts.push('接住旋律的長音');
  if (hasMelody && c.clash > 0.25 && input.mode !== 'greenhouse' && parts.length < 2) parts.push('保留一點摩擦');
  return parts.join('，');
}

/** Candidate pool: every usable swatch at every root (rests and the contextual home handled separately). */
function pool(input: ContextInput, mel: MelodyProfile): Scored[] {
  const list = (input.swatches ?? SWATCHES).filter((s) => s.kind !== 'rest' && s.intervals.length > 0);
  const micro = input.mode === 'zero-gravity' && mel.total > 0 && mel.micro / mel.total > 0.25;
  const fracOff = micro ? Math.round(mel.frac * 100) / 100 : 0;
  const out: Scored[] = [];
  for (const s of list) {
    const intervals = s.kind === 'home' ? homeIntervals(input.scale) : s.intervals;
    const roots = s.kind === 'home' ? [input.root] : input.roots ?? (s.kind === 'pedal' ? [input.root, mod12(input.root + 7)] : Array.from({ length: 12 }, (_, i) => i));
    for (const r of roots) out.push(score(s, intervals, r + fracOff, input, mel));
  }
  return out;
}

/**
 * Three (or `want.length`) suggestions that really differ: different categories,
 * different sounding pitches, and different from `avoid`.
 */
export function suggest(input: ContextInput): HarmonyCandidate[] {
  const rng = makeRng(input.seed);
  const mel = profile(input.melody, input.start, input.end);
  const hasMelody = mel.total > 0;
  const avoid = new Set(input.avoid ?? []);
  if (input.prev) avoid.add(signature(input.prev.upper, input.prev.bass));
  const all = pool(input, mel);
  const used = new Set<string>();
  const usedSwatch = new Set<string>();
  const out: HarmonyCandidate[] = [];

  if (!input.magnet) {
    // magnetism off: any colour at any root, voiced plainly (no melody / neighbour influence)
    for (let i = 0; i < 3 && all.length; i++) {
      let c = rng.pick(all);
      for (let k = 0; k < 12 && (usedSwatch.has(c.swatch.id) || used.has(signature(c.upper, c.bass))); k++) c = rng.pick(all);
      used.add(signature(c.upper, c.bass));
      usedSwatch.add(c.swatch.id);
      out.push({ swatch: c.swatch, intervals: c.intervals, root: c.root, upper: c.upper, bass: c.bass, category: 'free', reason: '磁力關閉：隨手抽', seed: input.seed + i });
    }
    return out;
  }

  const firstT = (() => {
    const best = [...all].sort((a, b) => objective(b, 'continue', input, hasMelody) - objective(a, 'continue', input, hasMelody))[0];
    return best ? best.tension : 0.3;
  })();
  const want: Category[] = input.want ?? ['continue', 'turn', input.isLast || firstT > 0.5 ? 'settle' : 'suspend'];

  for (const cat of want) {
    const ranked = all
      .map((c) => ({ c, v: objective(c, cat, input, hasMelody) }))
      .sort((a, b) => b.v - a.v)
      .filter(({ c }) => !avoid.has(signature(c.upper, c.bass)) && !used.has(signature(c.upper, c.bass)));
    // prefer a different swatch from the ones already suggested
    const fresh = ranked.filter(({ c }) => !usedSwatch.has(c.swatch.id));
    const top = (fresh.length ? fresh : ranked).slice(0, 5);
    if (!top.length) continue;
    // seeded pick biased toward the best
    const idx = Math.min(top.length - 1, Math.floor(rng.next() ** 2.2 * top.length));
    const c = top[idx].c;
    used.add(signature(c.upper, c.bass));
    usedSwatch.add(c.swatch.id);
    out.push({ swatch: c.swatch, intervals: c.intervals, root: c.root, upper: c.upper, bass: c.bass, category: cat, reason: reasonFor(c, cat, input, hasMelody), seed: input.seed });
  }
  return out;
}

/** 「抽一張色票」: a random colour, placed at the root that suits this spot best. */
export function drawOne(input: ContextInput): HarmonyCandidate | null {
  const rng = makeRng(input.seed ^ 0x9e3779b9);
  const mel = profile(input.melody, input.start, input.end);
  const list = (input.swatches ?? SWATCHES).filter((s) => s.kind !== 'rest' && s.intervals.length && !(input.avoid ?? []).includes(s.id));
  const s = rng.pick(list);
  if (!s) return null;
  const intervals = s.kind === 'home' ? homeIntervals(input.scale) : s.intervals;
  const roots = s.kind === 'home' ? [input.root] : Array.from({ length: 12 }, (_, i) => i);
  const scored = roots.map((r) => score(s, intervals, r, input, mel));
  const best = input.magnet
    ? scored.sort((a, b) => objective(b, 'continue', input, mel.total > 0) - objective(a, 'continue', input, mel.total > 0))[Math.floor(rng.next() * 2)] ?? scored[0]
    : rng.pick(scored);
  return { swatch: s, intervals, root: best.root, upper: best.upper, bass: best.bass, category: 'free', reason: input.magnet ? '隨機抽到的顏色，放在最合適的高度' : '隨手抽', seed: input.seed };
}

/** Best root for a chosen swatch at this spot (used when the user drops a chip). */
export function bestRoot(s: SwatchDef, input: ContextInput): { root: number; intervals: number[] } {
  const intervals = s.kind === 'home' ? homeIntervals(input.scale) : s.intervals;
  if (s.kind === 'home' || s.kind === 'pedal' || !input.magnet) return { root: input.root, intervals };
  const mel = profile(input.melody, input.start, input.end);
  const hasMelody = mel.total > 0;
  if (!hasMelody && !input.prev) return { root: input.root, intervals };
  // the first colour leans toward the palette's home; later ones avoid standing still on the previous root
  const bias = (c: Scored) => (!input.prev && mod12(c.root) === mod12(input.root) ? 0.25 : 0) - (input.prev && mod12(c.root) === mod12(input.prev.root) ? 0.45 : 0);
  const scored = Array.from({ length: 12 }, (_, r) => score(s, intervals, r, input, mel));
  scored.sort((a, b) => objective(b, 'continue', input, hasMelody) + bias(b) - (objective(a, 'continue', input, hasMelody) + bias(a)));
  return { root: scored[0].root, intervals };
}
