/**
 * Progression sketches (底稿): compositional directions, not fixed songs.
 * Each slot says what *kind* of colour it wants (family, tension direction, root
 * rule); the real chords are found by the context engine for this melody, this
 * palette and this seed, so the same sketch gives different real candidates.
 * A sketch is only a preview until the user accepts it.
 */
import { makeRng } from '../domain/rng';
import { LIB01_HSKETCHES } from './sketches-lib01';
import type { Mode, Note } from '../domain/types';
import { TICKS_PER_BAR } from '../domain/types';
import { suggest, type Category, type Neighbour } from './context';
import { SWATCHES, swatchById, type SwatchDef, type SwatchFamily } from './swatches';
import type { PerfId } from './performance';
import { DEFAULT_REGION_VOICING, type RegionVoicing } from './model';
import { voice } from './voicing';

export interface RootCtx { home: number; prev: number | null; first: number | null; i: number; n: number; rng: () => number }

export interface Slot {
  cat: Category;
  families?: SwatchFamily[];
  ids?: string[];
  roots?: (c: RootCtx) => number[];
  voicing?: Partial<RegionVoicing>;
  rest?: boolean;
  /** Re-use the chord of an earlier slot (index), optionally re-voiced. */
  same?: number;
  revoice?: Partial<RegionVoicing>;
}

export interface SketchDef {
  id: string;
  name: string;
  hint: string;
  slots: Slot[];
  perf?: PerfId;
}

const m12 = (v: number) => ((v % 12) + 12) % 12;
const home = (c: RootCtx) => [c.home];
const away = (c: RootCtx) => [m12(c.home + 5), m12(c.home + 9), m12(c.home + 2), m12(c.home + 7), m12(c.home + 4)];
const far = (c: RootCtx) => [m12(c.home + 8), m12(c.home + 3), m12(c.home + 10), m12(c.home + 6), m12(c.home + 1)];

const BASE_SKETCHES: SketchDef[] = [
  {
    id: 'qa', name: '一問一答', hint: '前半懸著，後半回應',
    slots: [
      { cat: 'continue', roots: home, families: ['bright', 'soft', 'still'] },
      { cat: 'turn', families: ['bright', 'soft', 'dream'] },
      { cat: 'suspend', families: ['tension', 'dream'] },
      { cat: 'settle', roots: home, families: ['bright', 'soft', 'still'] },
    ],
  },
  {
    id: 'roundtrip', name: '繞一圈回家', hint: '出發、走遠、再回來',
    slots: [
      { cat: 'settle', roots: home, families: ['bright', 'soft', 'still'] },
      { cat: 'continue', roots: away, families: ['bright', 'soft', 'dream'] },
      { cat: 'turn', roots: far, families: ['soft', 'dream', 'tension'] },
      { cat: 'settle', roots: home, families: ['bright', 'soft', 'still'] },
    ],
  },
  {
    id: 'float', name: '一直漂浮', hint: '不急著找到句點', perf: 'breath',
    slots: [
      { cat: 'continue', roots: home, families: ['dream'], voicing: { bass: 'pedal', spread: 'open' } },
      { cat: 'continue', families: ['dream', 'bright'], ids: ['water', 'thinice', 'farhills'], voicing: { bass: 'pedal', spread: 'open' } },
      { cat: 'turn', families: ['dream'], voicing: { bass: 'pedal', spread: 'open' } },
      { cat: 'suspend', families: ['dream'], ids: ['thinice', 'water', 'astral'], voicing: { bass: 'pedal', spread: 'open' } },
    ],
  },
  {
    id: 'shadow', name: '日光下的陰影', hint: '明亮裡藏著複雜的顏色',
    slots: [
      { cat: 'continue', roots: home, families: ['bright'] },
      { cat: 'turn', roots: (c) => [c.home, m12(c.home + 8), m12(c.home + 10), m12(c.home + 5)], ids: ['rain', 'letter', 'darkdoor', 'dusk', 'amber', 'bluepane'] },
      { cat: 'continue', families: ['bright', 'soft'] },
      { cat: 'turn', roots: (c) => [m12(c.home + 5), m12(c.home + 8), c.home], ids: ['rain', 'dusk', 'letter', 'frosted', 'otherworld'] },
    ],
  },
  {
    id: 'sink', name: '慢慢下沉', hint: '低音像地景一樣往下走',
    slots: [
      { cat: 'continue', roots: home, families: ['bright', 'soft', 'dream'] },
      { cat: 'continue', roots: (c) => [m12((c.prev ?? c.home) - 2), m12((c.prev ?? c.home) - 1)], families: ['soft', 'dream', 'bright'] },
      { cat: 'continue', roots: (c) => [m12((c.prev ?? c.home) - 2), m12((c.prev ?? c.home) - 1)], families: ['soft', 'dream', 'tension'] },
      { cat: 'continue', roots: (c) => [m12((c.prev ?? c.home) - 2), m12((c.prev ?? c.home) - 1)], families: ['soft', 'dream', 'tension', 'bright'] },
    ],
  },
  {
    id: 'twocolor', name: '只有兩種顏色', hint: '兩個顏色，換排列、換底色',
    slots: [
      { cat: 'continue', roots: home, families: ['bright', 'soft', 'dream'] },
      { cat: 'turn', families: ['soft', 'dream', 'tension'] },
      { cat: 'continue', same: 0, revoice: { spread: 'open' } },
      { cat: 'continue', same: 1, revoice: { bass: 'third' } },
    ],
  },
  {
    id: 'swerve', name: '突然轉身', hint: '規律走著，忽然拐彎',
    slots: [
      { cat: 'continue', roots: home, families: ['bright', 'soft'] },
      { cat: 'continue', families: ['bright', 'soft'] },
      { cat: 'continue', same: 0, revoice: { spread: 'wide' } },
      { cat: 'turn', roots: (c) => [m12(c.home + 6), m12(c.home + 3), m12(c.home + 8), m12(c.home + 1)], families: ['tension', 'dream'] },
    ],
  },
  {
    id: 'unsaid', name: '不說完', hint: '結尾留下一個問題',
    slots: [
      { cat: 'continue', roots: home, families: ['soft', 'bright'] },
      { cat: 'turn', families: ['soft', 'dream'] },
      { cat: 'continue', families: ['dream', 'soft'] },
      { cat: 'suspend', ids: ['unsaid', 'thinice', 'astral', 'question', 'moonedge', 'water'] },
    ],
  },
];

/** Base progression sketches (unchanged) + Library Expansion Vol. 01 (see harmony/sketches-lib01.ts). */
export const SKETCHES: SketchDef[] = [...BASE_SKETCHES, ...LIB01_HSKETCHES];
export { BASE_SKETCHES };

export const sketchById = (id: string) => SKETCHES.find((s) => s.id === id);

export interface SketchCtx {
  lengthTicks: number;
  melody: Note[];
  root: number;
  scale: number[];
  mode: Mode;
  voicing?: RegionVoicing;
  seed: number;
  perf?: PerfId;
  /** Bars per colour (default 1). */
  barsPer?: number;
  privateSwatches?: SwatchDef[];
}

export interface SketchChord {
  start: number;
  dur: number;
  swatch: SwatchDef;
  intervals: number[];
  root: number;
  upper: number[];
  bass: number | null;
  voicing: RegionVoicing;
  perf: PerfId;
  reason: string;
}

/** Which slot of a 4-slot sketch drives bar i of n. */
export function slotIndex(i: number, n: number): number {
  if (n <= 1) return 0;
  if (n === 2) return i === 0 ? 0 : 3;
  if (n === 3) return [0, 2, 3][i];
  if (i === n - 1) return 3;
  return i % 4 === 3 ? 2 : i % 4;
}

export function buildSketch(def: SketchDef, ctx: SketchCtx): SketchChord[] {
  const rng = makeRng(ctx.seed ^ 0xa11ce);
  const span = (ctx.barsPer ?? 1) * TICKS_PER_BAR;
  const n = Math.max(1, Math.floor(ctx.lengthTicks / span));
  const out: SketchChord[] = [];
  const bySlot = new Map<number, SketchChord>();
  let prev: Neighbour | null = null;
  const baseV = ctx.voicing ?? DEFAULT_REGION_VOICING;
  for (let i = 0; i < n; i++) {
    const start = i * span;
    const dur = i === n - 1 ? ctx.lengthTicks - start : span;
    const si = slotIndex(i, n);
    const slot = def.slots[si];
    const voicingI: RegionVoicing = { ...baseV, ...(slot.voicing ?? {}) };
    if (slot.rest) continue;
    if (slot.same !== undefined && bySlot.has(slot.same)) {
      const src = bySlot.get(slot.same)!;
      const v2: RegionVoicing = { ...src.voicing, ...(slot.revoice ?? {}) };
      const vv = voice(src.intervals, src.root, { ...v2, bassCenter: 43, prev: prev?.upper, pedalPc: ctx.root });
      const c: SketchChord = { ...src, start, dur, voicing: v2, upper: vv.upper, bass: vv.bass, reason: '同一個顏色，換個排列' };
      out.push(c);
      prev = { upper: c.upper, bass: c.bass, root: c.root, swatchId: c.swatch.id, family: c.swatch.family, intervals: c.intervals };
      continue;
    }
    const pool = [...SWATCHES, ...(ctx.privateSwatches ?? [])].filter((s) =>
      s.kind !== 'rest' && s.intervals.length && ((slot.ids && slot.ids.includes(s.id)) || (slot.families && slot.families.includes(s.family)) || (!slot.ids && !slot.families)));
    const roots = slot.roots?.({ home: ctx.root, prev: prev?.root ?? null, first: out[0]?.root ?? null, i, n, rng: rng.next });
    const cands = suggest({
      start, end: start + dur, melody: ctx.melody, prev, next: null, isLast: i === n - 1,
      mode: ctx.mode, magnet: true, root: ctx.root, scale: ctx.scale, voicing: voicingI,
      seed: Math.floor(rng.next() * 1e9), swatches: pool, want: [slot.cat], roots,
    });
    const c0 = cands[0];
    if (!c0) continue;
    const c: SketchChord = {
      start, dur, swatch: c0.swatch, intervals: c0.intervals, root: c0.root, upper: c0.upper, bass: c0.bass,
      voicing: voicingI, perf: def.perf ?? ctx.perf ?? 'held', reason: c0.reason,
    };
    out.push(c);
    if (!bySlot.has(si)) bySlot.set(si, c);
    prev = { upper: c.upper, bass: c.bass, root: c.root, swatchId: c.swatch.id, family: c.swatch.family, intervals: c.intervals };
  }
  return out;
}

export { swatchById };
