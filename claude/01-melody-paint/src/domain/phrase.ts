/**
 * Phrase generator (pure). A phrase is built from a short MOTIF — a rhythm cell
 * plus a contour in scale degrees — that is repeated, sequenced and given an
 * ending that fits its personality. Several candidates are generated from
 * independent sub-seeds and ranked internally (fit, collisions, direction);
 * the internal score is never shown as a judgement of quality.
 */
import { clamp, roundPitch } from './music';
import { makeRng, type Rng } from './rng';
import { scalePitches } from './scales';
import type { Assistance, CurvePoint, Note } from './types';

export const PHRASE_VERSION = 1;
const STEP = 240; // a sixteenth

export type Personality = 'hop' | 'sigh' | 'gaze' | 'wander' | 'wave' | 'hesitate' | 'run' | 'fall' | 'breathe' | 'unfinished';
export type DiceUse = 'inspire' | 'continue' | 'answer' | 'ornament' | 'vary' | 'wild';

export const PERSONALITIES: Array<{ id: Personality; name: string; hint: string }> = [
  { id: 'hop', name: '小跳步', hint: '短短的音、一步一步走，偶爾小跳一下' },
  { id: 'sigh', name: '嘆息', hint: '少少幾個長音往下走，中間留一口氣' },
  { id: 'gaze', name: '仰望', hint: '往上爬，最後停在高處' },
  { id: 'wander', name: '徘徊', hint: '在一個音附近繞來繞去' },
  { id: 'wave', name: '水波', hint: '慢慢起伏，像水面' },
  { id: 'hesitate', name: '猶豫', hint: '說一點、停一下、再說一點' },
  { id: 'run', name: '奔跑', hint: '密密的音朝一個方向衝' },
  { id: 'fall', name: '墜落', hint: '從高處突然掉下來，後面留下空間' },
  { id: 'breathe', name: '呼吸', hint: '長音和留白輪流出現' },
  { id: 'unfinished', name: '未完待續', hint: '停在還沒說完的地方，等下一句' },
];

export const DICE_USES: Array<{ id: DiceUse; name: string; needsRef: boolean; hint: string }> = [
  { id: 'inspire', name: '靈感', needsRef: false, hint: '一筆新的短句' },
  { id: 'continue', name: '接下一句', needsRef: true, hint: '延續選取的樂句：相似的節奏、新的結尾' },
  { id: 'answer', name: '回應我', needsRef: true, hint: '像對話一樣回答，優先放在空隙或另一個聲部' },
  { id: 'ornament', name: '裝飾', needsRef: true, hint: '在選取樂句旁邊點綴，不蓋過它' },
  { id: 'vary', name: '變奏', needsRef: true, hint: '保留原句的節奏或輪廓，改變其他部分' },
  { id: 'wild', name: '野生', needsRef: false, hint: '更意外的跳動與節奏' },
];

export interface PhraseOptions {
  personality: Personality | 'any';
  /** Phrase length in bars. */
  bars: number;
  /** 0..1 */
  density: number;
  direction: 'any' | 'up' | 'down' | 'level';
  /** 0..1 */
  surprise: number;
  /** Wild dice only, explicitly chosen: may use notes outside the palette. */
  allowOutside?: boolean;
}

export const DEFAULT_PHRASE_OPTIONS: PhraseOptions = { personality: 'any', bars: 2, density: 0.5, direction: 'any', surprise: 0.3, allowOutside: false };

export interface PhraseContext {
  assistance: Pick<Assistance, 'pitchSnap' | 'timeSnapTicks' | 'rootPitchClass' | 'scaleIntervals'>;
  /** Absolute start tick of the phrase. */
  start: number;
  /** Register centre and bounds (inclusive). */
  anchorPitch: number;
  low: number;
  high: number;
  /** Notes already on the target track near the phrase (avoid colliding). */
  avoid?: Note[];
  /** Reference phrase for continue / answer / ornament / vary. */
  reference?: Note[];
  /** Signature of the previous candidate, so a reroll is audibly different. */
  previous?: string;
}

export interface PhraseEvent {
  tick: number;
  dur: number;
  pitch: number;
  vel: number;
  curve?: CurvePoint[];
}

export interface Phrase {
  events: PhraseEvent[];
  personality: Personality;
  lengthTicks: number;
  signature: string;
}

// ── rhythm cells: [onset, length] in sixteenths within one bar ──
type Cell = Array<[number, number]>;
const CELLS: Record<Personality, Cell[]> = {
  hop: [[[0, 2], [2, 2], [4, 1], [6, 2], [8, 2], [10, 1], [12, 3]], [[0, 1], [2, 1], [3, 1], [4, 2], [8, 1], [10, 1], [11, 1], [12, 2]], [[0, 2], [3, 1], [4, 2], [6, 2], [9, 1], [10, 2], [12, 2]]],
  sigh: [[[0, 6], [6, 2], [12, 3]], [[0, 4], [4, 4], [10, 6]], [[2, 6], [8, 2], [12, 4]]],
  gaze: [[[0, 2], [2, 2], [4, 2], [6, 10]], [[0, 3], [3, 1], [4, 4], [8, 8]], [[0, 1], [1, 1], [2, 2], [4, 12]]],
  wander: [[[0, 2], [2, 2], [4, 2], [6, 2], [8, 2], [10, 2], [12, 4]], [[0, 3], [3, 1], [4, 2], [6, 2], [8, 3], [11, 1], [12, 4]], [[0, 2], [2, 1], [3, 1], [4, 4], [8, 2], [10, 2], [12, 4]]],
  wave: [[[0, 4], [4, 4], [8, 4], [12, 4]], [[0, 2], [2, 2], [4, 4], [8, 2], [10, 2], [12, 4]], [[0, 6], [6, 2], [8, 6], [14, 2]]],
  hesitate: [[[0, 1], [1, 1], [5, 2], [11, 1], [12, 3]], [[0, 2], [3, 1], [7, 1], [8, 2], [14, 2]], [[1, 1], [2, 2], [9, 1], [10, 1], [11, 3]]],
  run: [[[0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1], [7, 1], [8, 1], [9, 1], [10, 1], [11, 1], [12, 4]], [[0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1], [7, 1], [8, 2], [10, 1], [11, 1], [12, 4]], [[2, 1], [3, 1], [4, 1], [5, 1], [6, 1], [7, 1], [8, 1], [9, 1], [10, 6]]],
  fall: [[[0, 3], [3, 1], [4, 1], [5, 1], [6, 2], [14, 2]], [[0, 2], [2, 1], [3, 1], [4, 1], [5, 3]], [[0, 4], [4, 1], [5, 1], [6, 1], [7, 1], [12, 3]]],
  breathe: [[[0, 6], [10, 4]], [[0, 8], [12, 4]], [[2, 6], [12, 3]]],
  unfinished: [[[0, 2], [2, 2], [4, 2], [6, 2], [8, 4], [14, 2]], [[0, 3], [3, 1], [4, 2], [8, 2], [10, 2], [12, 2]], [[0, 2], [4, 2], [6, 2], [8, 6]]],
};

const BASE_VEL: Record<Personality, number> = { hop: 0.72, sigh: 0.56, gaze: 0.66, wander: 0.62, wave: 0.6, hesitate: 0.6, run: 0.7, fall: 0.68, breathe: 0.5, unfinished: 0.64 };
const ARTIC: Record<Personality, number> = { hop: 0.55, sigh: 0.97, gaze: 0.92, wander: 0.88, wave: 0.98, hesitate: 0.8, run: 0.85, fall: 0.9, breathe: 1, unfinished: 0.9 };

/** Contour (scale-degree offsets, first = 0) for n notes. */
function contour(p: Personality, n: number, r: Rng, surprise: number): number[] {
  const out: number[] = [];
  const leap = () => (r.next() < 0.25 + surprise * 0.4 ? (r.next() < 0.5 ? 2 : 3) : 1);
  switch (p) {
    case 'hop': {
      let d = 0; const dir = r.next() < 0.5 ? 1 : -1;
      for (let i = 0; i < n; i++) { out.push(d); d += (r.next() < 0.7 ? dir : -dir) * leap(); }
      break;
    }
    case 'sigh': {
      let d = r.int(3, 5);
      for (let i = 0; i < n; i++) { out.push(d); d -= r.next() < 0.8 ? 1 : 2; }
      break;
    }
    case 'gaze': {
      let d = 0;
      for (let i = 0; i < n; i++) { out.push(d); d += r.next() < 0.6 ? 1 : 2; }
      break;
    }
    case 'wander': {
      const pat = r.pick([[0, 1, 0, -1], [0, -1, 0, 1, 2, 1], [0, 1, 2, 1, 0, -1]]);
      for (let i = 0; i < n; i++) out.push(pat[i % pat.length] + (i >= pat.length && r.next() < surprise ? r.pick([-1, 1]) : 0));
      break;
    }
    case 'wave': {
      const A = 2 + Math.round(surprise * 2);
      const ph = r.next() * Math.PI;
      const cyc = r.pick([1, 1.5]);
      for (let i = 0; i < n; i++) out.push(Math.round(A * Math.sin(ph + (i / Math.max(1, n - 1)) * Math.PI * 2 * cyc)));
      break;
    }
    case 'hesitate': {
      let d = 0;
      for (let i = 0; i < n; i++) { out.push(d); if (r.next() < 0.45) d += r.pick([-1, 1, 2]); }
      break;
    }
    case 'run': {
      const dir = r.next() < 0.55 ? 1 : -1;
      for (let i = 0; i < n; i++) out.push(i * dir + (i === n - 1 ? dir : 0));
      break;
    }
    case 'fall': {
      let d = r.int(5, 7);
      for (let i = 0; i < n; i++) { out.push(d); d -= i < n - 2 ? r.pick([1, 2, 2]) : 1; }
      break;
    }
    case 'breathe': {
      let d = 0;
      for (let i = 0; i < n; i++) { out.push(d); d += r.pick([-2, -1, 1, 1, 2]); d = clamp(d, -2, 3); }
      break;
    }
    case 'unfinished': {
      let d = 0;
      for (let i = 0; i < n - 1; i++) { out.push(d); d += r.pick([1, 1, -1, 2]); }
      out.push(r.pick([1, 4])); // ends away from home
      break;
    }
  }
  const base = out[0] ?? 0;
  return out.map((x) => x - base);
}

interface AbsEv { t: number; d: number; deg: number; acc: number; out?: number }

/** Thin or split a cell according to density. */
function shapeDensity(cell: Cell, density: number, r: Rng): Cell {
  let c = cell.map(([a, b]) => [a, b] as [number, number]);
  if (density < 0.4 && c.length > 2) {
    const drop = Math.round((0.4 - density) * 2.5 * (c.length - 2));
    for (let k = 0; k < drop && c.length > 2; k++) {
      const i = 1 + Math.floor(r.next() * (c.length - 2));
      c[i - 1][1] += c[i][1];
      c.splice(i, 1);
    }
  } else if (density > 0.6) {
    const out: Cell = [];
    for (const [a, b] of c) {
      if (b >= 4 && r.next() < (density - 0.6) * 2.2) { const h = Math.floor(b / 2); out.push([a, h], [a + h, b - h]); } else out.push([a, b]);
    }
    c = out;
  }
  return c;
}

function buildMotif(p: Personality, o: PhraseOptions, r: Rng): { cell: Cell; cont: number[] } {
  let cell = shapeDensity(r.pick(CELLS[p]), o.density, r);
  if (o.surprise > 0.5 && cell.length > 2 && r.next() < o.surprise - 0.3) {
    // syncopate one onset a sixteenth earlier
    const i = 1 + Math.floor(r.next() * (cell.length - 1));
    if (cell[i][0] - 1 > cell[i - 1][0]) { cell = cell.map((x) => [...x] as [number, number]); cell[i][0] -= 1; cell[i][1] += 1; }
  }
  return { cell, cont: contour(p, cell.length, r, o.surprise) };
}

function applyDirection(evs: AbsEv[], dir: PhraseOptions['direction'], total: number) {
  if (dir === 'any') return;
  for (const e of evs) {
    const u = e.t / Math.max(1, total);
    if (dir === 'up') e.deg += Math.round(u * 4);
    else if (dir === 'down') e.deg -= Math.round(u * 4);
    else e.deg = Math.round(e.deg * 0.5);
  }
}

/** Abstract phrase: motif, then sequenced repeats, then an ending. */
function abstractPhrase(p: Personality, o: PhraseOptions, r: Rng): AbsEv[] {
  const barSteps = 16;
  const bars = Math.max(0.5, o.bars);
  const totalSteps = Math.round(bars * barSteps);
  const { cell, cont } = buildMotif(p, o, r);
  const evs: AbsEv[] = [];
  const nBars = Math.ceil(bars);
  const seqStep = p === 'gaze' || p === 'run' ? (cont[cont.length - 1] >= 0 ? 1 : -1) : p === 'sigh' || p === 'fall' ? -1 : r.pick([-1, 1, 2, 0]);
  const contrast = nBars >= 4 ? buildMotif(p, { ...o, density: clamp(o.density + (r.next() < 0.5 ? -0.3 : 0.3), 0, 1) }, r) : null;
  for (let b = 0; b < nBars; b++) {
    const useContrast = contrast && b === 2;
    const c = useContrast ? contrast!.cell : cell;
    const k = useContrast ? contrast!.cont : cont;
    const shift = useContrast ? seqStep * 2 : b === 0 ? 0 : b === nBars - 1 && nBars > 1 ? seqStep : seqStep * b;
    c.forEach(([on, len], i) => {
      const t = b * barSteps + on;
      if (t >= totalSteps) return;
      evs.push({ t, d: Math.min(len, totalSteps - t), deg: (k[i] ?? 0) + shift, acc: on % 4 === 0 ? (on === 0 ? 1 : 0.6) : 0.25 });
    });
  }
  // ending by personality (last note of the phrase)
  const last = evs[evs.length - 1];
  if (last) {
    if (p === 'sigh' || p === 'breathe') last.d = Math.max(last.d, 4);
    if (p === 'gaze') { last.deg = Math.max(...evs.map((e) => e.deg)) + (r.next() < 0.5 ? 1 : 0); last.d = Math.max(last.d, 6); }
    if (p === 'unfinished') { last.deg = (evs[0]?.deg ?? 0) + r.pick([1, 4]); }
    if (p === 'fall') last.deg = Math.min(...evs.map((e) => e.deg)) - 1;
    if (p === 'hop' || p === 'wander' || p === 'wave') {
      // land on a stable step (home or a fifth above) unless the user wants surprise
      if (r.next() > o.surprise) last.deg = r.pick([0, 0, 4, -3]);
    }
  }
  applyDirection(evs, o.direction, totalSteps);
  return evs;
}

/** Map degrees to real pitches inside [low, high]; compresses the contour if the register is too narrow. */
function realize(evs: AbsEv[], ctx: PhraseContext, o: PhraseOptions, p: Personality, r: Rng): { events: PhraseEvent[]; compressed: boolean } {
  const a = ctx.assistance;
  const pool = scalePitches(a.rootPitchClass, a.scaleIntervals, 0, 127);
  let lo = Math.max(0, Math.ceil(ctx.low));
  let hi = Math.min(127, Math.floor(ctx.high));
  if (hi < lo) [lo, hi] = [hi, lo];
  const inRange = pool.filter((x) => x >= lo && x <= hi);
  let degs = evs.map((e) => e.deg);
  let span = Math.max(...degs) - Math.min(...degs);
  let compressed = false;
  const avail = Math.max(0, inRange.length - 1);
  if (span > avail) {
    // squeeze proportionally; a single-pitch register still yields legal notes
    const f = avail / Math.max(1, span);
    degs = degs.map((d) => Math.round(d * f));
    span = Math.max(...degs) - Math.min(...degs);
    compressed = true;
  }
  const minD = Math.min(...degs);
  // place anchor so the phrase centres near anchorPitch
  let anchorIdx = pool.findIndex((x) => x >= ctx.anchorPitch);
  if (anchorIdx < 0) anchorIdx = pool.length - 1;
  const midOffset = minD + Math.round(span / 2);
  let baseIdx = anchorIdx - midOffset;
  const loIdx = pool.findIndex((x) => x >= lo);
  const hiIdx = (() => { let k = -1; for (let i = 0; i < pool.length; i++) if (pool[i] <= hi) k = i; return k; })();
  if (loIdx >= 0 && hiIdx >= 0) {
    if (baseIdx + minD < loIdx) baseIdx = loIdx - minD;
    if (baseIdx + minD + span > hiIdx) baseIdx = hiIdx - minD - span;
  }
  const free = a.pitchSnap === 'off';
  const outside = !!o.allowOutside;
  const artic = ARTIC[p];
  const events: PhraseEvent[] = [];
  let prevPitch: number | null = null;
  let prevEnd = -Infinity;
  evs.forEach((e, i) => {
    const idx = clamp(baseIdx + degs[i], 0, pool.length - 1);
    let pitch = pool[idx];
    if (outside && e.acc < 0.5 && r.next() < 0.18 + o.surprise * 0.35) pitch += r.pick([-1, 1]); // chromatic neighbour (wild, opted in)
    if (free && r.next() < o.surprise * 0.45) pitch = roundPitch(pitch + r.range(-0.45, 0.45)); // a little microtonal colour
    pitch = clamp(pitch, Math.min(lo, hi), Math.max(lo, hi));
    let tick = ctx.start + e.t * STEP;
    if (free && a.timeSnapTicks === 0) tick += Math.round(r.range(-1, 1) * (12 + o.surprise * 36));
    if (!free && a.timeSnapTicks > STEP) tick = ctx.start + Math.round((e.t * STEP) / a.timeSnapTicks) * a.timeSnapTicks;
    tick = Math.max(ctx.start, tick);
    const dur = Math.max(60, Math.round(e.d * STEP * artic));
    const shape = p === 'wave' ? 0.85 + 0.25 * Math.sin((i / Math.max(1, evs.length - 1)) * Math.PI) : 1;
    const vel = clamp(BASE_VEL[p] * shape + e.acc * 0.12 + r.range(-0.04, 0.04), 0.12, 1);
    const ev: PhraseEvent = { tick, dur, pitch, vel: Math.round(vel * 1000) / 1000 };
    // zero gravity: slide into legato notes from the previous pitch
    if (free && prevPitch !== null && tick - prevEnd < 40 && Math.abs(prevPitch - pitch) > 0.4 && r.next() < 0.5 + o.surprise * 0.4) {
      const g = Math.min(Math.round(dur * 0.35), 160);
      if (g >= 20) ev.curve = [{ tickOffset: 0, semitones: roundPitch(prevPitch - pitch) }, { tickOffset: g, semitones: 0 }];
    }
    events.push(ev);
    prevPitch = pitch;
    prevEnd = tick + dur;
  });
  // keep onsets strictly increasing after any snapping
  events.sort((x, y) => x.tick - y.tick);
  const dedup: PhraseEvent[] = [];
  for (const e of events) {
    const last = dedup[dedup.length - 1];
    if (last && e.tick <= last.tick) continue;
    if (last && last.tick + last.dur > e.tick && e.tick - last.tick >= 60) last.dur = Math.max(60, e.tick - last.tick);
    dedup.push(e);
  }
  return { events: dedup, compressed };
}

const signature = (ev: PhraseEvent[]) => ev.map((e) => `${e.tick % 3840}:${Math.round(e.pitch)}`).join(',');
/** Same reroll signature the dice use (exported for the lib-01 strategies). */
export const phraseSignature = signature;

function score(ph: { events: PhraseEvent[]; compressed: boolean }, p: Personality, ctx: PhraseContext, o: PhraseOptions): number {
  const ev = ph.events;
  if (!ev.length) return -1e9;
  let s = 0;
  if (ph.compressed) s -= 2;
  // collisions with notes already on the target track
  for (const n of ctx.avoid ?? []) for (const e of ev) if (e.tick < n.startTick + n.durationTicks && n.startTick < e.tick + e.dur) s -= 1.5;
  // direction wish
  const slope = ev[ev.length - 1].pitch - ev[0].pitch;
  if (o.direction === 'up') s += slope > 0 ? 2 : -2;
  if (o.direction === 'down') s += slope < 0 ? 2 : -2;
  // personality traits
  const pcs = ev.map((e) => ((Math.round(e.pitch) - ctx.assistance.rootPitchClass) % 12 + 12) % 12);
  if (p === 'unfinished' && pcs[pcs.length - 1] === 0) s -= 3;
  if (p === 'gaze' && slope <= 0) s -= 3;
  if ((p === 'sigh' || p === 'fall') && slope >= 0) s -= 3;
  // a memorable phrase uses more than two pitches but not a huge spread
  const distinct = new Set(ev.map((e) => Math.round(e.pitch))).size;
  if (distinct < 3 && ev.length > 3 && p !== 'hesitate' && p !== 'breathe') s -= 1.5;
  const spread = Math.max(...ev.map((e) => e.pitch)) - Math.min(...ev.map((e) => e.pitch));
  if (spread > 14 && o.surprise < 0.6) s -= (spread - 14) * 0.3;
  // be audibly different from the previous candidate
  if (ctx.previous && signature(ev) === ctx.previous) s -= 10;
  return s;
}

/** Generate one inspiration phrase. Deterministic for a given seed + options + context. */
export function generatePhrase(o: PhraseOptions, ctx: PhraseContext, seed: number): Phrase {
  const top = makeRng(seed);
  const p: Personality = o.personality === 'any' ? top.pick(PERSONALITIES).id : o.personality;
  const lengthTicks = Math.round(Math.max(0.5, o.bars) * 3840);
  let best: { events: PhraseEvent[]; compressed: boolean } | null = null;
  let bestScore = -Infinity;
  const N = 12; // bounded search
  for (let k = 0; k < N; k++) {
    const r = makeRng((seed ^ Math.imul(k + 1, 0x9e3779b1)) >>> 0);
    const ph = realize(abstractPhrase(p, o, r), ctx, o, p, r);
    const sc = score(ph, p, ctx, o);
    if (sc > bestScore) { bestScore = sc; best = ph; } // ties keep the earlier k
  }
  const events = best!.events;
  return { events, personality: p, lengthTicks, signature: signature(events) };
}

// ── context uses (continue / answer / ornament / vary) ─────────────────

/** Scale-degree index of a pitch in the pool (nearest, fractional remainder kept separately). */
export function degreeOf(pool: number[], pitch: number): number {
  let best = 0;
  for (let i = 0; i < pool.length; i++) if (Math.abs(pool[i] - pitch) < Math.abs(pool[best] - pitch)) best = i;
  return best;
}

export interface ContextPhraseInput {
  use: Exclude<DiceUse, 'inspire' | 'wild'>;
  reference: Note[];
  start: number;
  low: number;
  high: number;
  assistance: PhraseContext['assistance'];
  surprise: number;
  personality: Personality | 'any';
}

/**
 * Phrases that grow out of a reference phrase. The reference is never modified;
 * the result is a new candidate that keeps something recognisable from it.
 */
export function generateFromReference(inp: ContextPhraseInput, seed: number): Phrase {
  const r = makeRng(seed);
  const a = inp.assistance;
  const ref = [...inp.reference].sort((x, y) => x.startTick - y.startTick);
  const pool = scalePitches(a.rootPitchClass, a.scaleIntervals, 0, 127);
  const t0 = ref[0].startTick;
  const refEnd = Math.max(...ref.map((n) => n.startTick + n.durationTicks));
  const len = Math.max(960, Math.ceil((refEnd - t0) / 960) * 960);
  const degs = ref.map((n) => degreeOf(pool, n.pitch));
  const d0 = degs[0];
  const rel = degs.map((d) => d - d0);
  const free = a.pitchSnap === 'off';
  const events: PhraseEvent[] = [];
  const P = (idx: number) => pool[clamp(idx, 0, pool.length - 1)];
  const fit = (p: number) => {
    let x = p;
    while (x > inp.high && x - 12 >= 0) x -= 12;
    while (x < inp.low && x + 12 <= 127) x += 12;
    return x;
  };
  const lastDeg = degs[degs.length - 1];
  switch (inp.use) {
    case 'continue': {
      // same rhythm, contour starts a step from where the reference ended, new tail
      const dir = rel[rel.length - 1] >= 0 ? 1 : -1;
      const startDeg = lastDeg + r.pick([dir, dir, -dir, 2 * dir]);
      ref.forEach((n, i) => {
        let d = startDeg + rel[i];
        if (i >= ref.length - 2) d = startDeg + rel[i] + r.pick([-2, -1, 1, 2]);
        if (i === ref.length - 1) d = r.next() < 0.5 ? d0 : d0 + r.pick([2, 4, -3]);
        events.push({ tick: inp.start + (n.startTick - t0), dur: n.durationTicks, pitch: fit(P(d)), vel: n.velocity });
      });
      break;
    }
    case 'answer': {
      // sparser, mirrored contour, a little softer
      const keep = ref.filter((_, i) => i === 0 || i === ref.length - 1 || r.next() < 0.68);
      const inv = r.next() < 0.6;
      keep.forEach((n) => {
        const i = ref.indexOf(n);
        const d = inv ? d0 - rel[i] : d0 + rel[i] - 2;
        events.push({ tick: inp.start + (n.startTick - t0), dur: n.durationTicks, pitch: fit(P(d)), vel: Math.max(0.15, n.velocity * 0.85) });
      });
      // answers come home more often than questions
      if (events.length) events[events.length - 1].pitch = fit(P(d0 + r.pick([0, 0, -3, 4])));
      break;
    }
    case 'ornament': {
      // petals around the longest notes, an octave up, quiet; sparkles in long rests
      const longest = [...ref].sort((x, y) => y.durationTicks - x.durationTicks).slice(0, Math.min(3, ref.length));
      for (const n of longest) {
        if (n.durationTicks < 480) continue;
        const d = degreeOf(pool, n.pitch) + 7;
        const at = n.startTick + Math.round(n.durationTicks * 0.5 / 240) * 240;
        const fig = r.next() < 0.5 ? [1, 0, -1, 0] : [2, 1, 0];
        fig.forEach((o, k) => events.push({ tick: at + k * 120, dur: 110, pitch: fit(P(d + o)), vel: 0.36 - k * 0.03 }));
      }
      if (!events.length) {
        const n = ref[Math.floor(r.next() * ref.length)];
        events.push({ tick: n.startTick + 240, dur: 140, pitch: fit(P(degreeOf(pool, n.pitch) + 7)), vel: 0.34 });
      }
      break;
    }
    case 'vary': {
      const keepRhythm = r.next() < 0.6;
      if (keepRhythm) {
        // same rhythm, first & last kept, middle sequenced or inverted
        const mode = r.pick(['seq', 'inv', 'shuffle']);
        ref.forEach((n, i) => {
          let d = degs[i];
          if (i > 0 && i < ref.length - 1) d = mode === 'seq' ? degs[i] + r.pick([1, -1]) : mode === 'inv' ? d0 - rel[i] : degs[Math.min(ref.length - 1, i + (i % 2 ? 1 : -1))];
          events.push({ tick: inp.start + (n.startTick - t0), dur: n.durationTicks, pitch: fit(P(d)), vel: n.velocity });
        });
      } else {
        // same contour, new rhythm: long notes split, pairs of short notes merged
        let t = inp.start;
        for (let i = 0; i < ref.length; i++) {
          const n = ref[i];
          const gap = i + 1 < ref.length ? ref[i + 1].startTick - n.startTick : n.durationTicks;
          if (gap >= 960 && r.next() < 0.7) {
            const h = Math.round(gap / 2 / 240) * 240;
            events.push({ tick: t, dur: Math.round(h * 0.9), pitch: fit(P(degs[i])), vel: n.velocity });
            events.push({ tick: t + h, dur: Math.round((gap - h) * 0.9), pitch: fit(P(degs[i] + r.pick([1, -1]))), vel: n.velocity * 0.85 });
          } else events.push({ tick: t, dur: Math.round(Math.min(n.durationTicks, gap) * (r.next() < 0.3 ? 0.55 : 1)), pitch: fit(P(degs[i])), vel: n.velocity });
          t += gap;
        }
      }
      break;
    }
  }
  // zero gravity keeps reference pitches' fractional colour when copying contour
  if (free) for (const e of events) e.pitch = roundPitch(e.pitch);
  const out = events.filter((e) => e.dur >= 30).sort((x, y) => x.tick - y.tick);
  const pers: Personality = inp.personality === 'any' ? 'wander' : inp.personality;
  return { events: out, personality: pers, lengthTicks: inp.use === 'ornament' ? refEnd - t0 : len, signature: signature(out) };
}
