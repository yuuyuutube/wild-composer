/**
 * LIBRARY EXPANSION VOL. 01 — harmony playing styles as DATA (pattern
 * language; the small engine that plays it lives in performance.ts).
 *
 * A style describes, bar by bar, WHO plays WHEN, for HOW LONG and HOW HARD.
 * It never names a pitch: every step selects voices of the frozen chord
 * (bass / lowest / inner / top / halves / all / next arpeggio note), so a
 * style can only ever play the chord's own pitches, in the chord's own octave.
 *
 *   Step  = [at, sel, len, vel, opts?]
 *     at    step index on the style's grid (16 = sixteenths, 12 = eighth-note
 *           triplets, 8 = eighths, 24 = sixteenth triplets, 32 = 32nds, 4 = beats)
 *     sel   B bass · L lowest upper · L2 second lowest · M inner voices ·
 *           T2 second highest · T top · D lower half · H upper half ·
 *           I all but the lowest · S lowest + top · A all upper · X all + bass ·
 *           P next note of the arpeggio path
 *     len   length in steps (may cross the bar line; the strip end always cuts)
 *     vel   0–1 before the loudness balance (more voices → each one softer)
 *     opts  off   designed offset in ticks (late > 0, early < 0)
 *           roll  ticks between voices: > 0 low→high, < 0 high→low (strum / rolled chord)
 *           w     layer 0/1/2 — layer 0 always plays; 1 and 2 need more density
 *                 (or a later moment in a build / an earlier one in a fade)
 *           tie   an anticipation: while it still sounds, the same pitch is not
 *                 struck again (the next bar's downbeat is "already played")
 *
 *   Style = grid · bars (cycled, or picked by the seed) · optional first / last
 *           bar · swing · pedal (notes ring to the next pedal change) · arpeggio
 *           path · arc (build / fade / swell across the whole strip) · human
 *           (seeded looseness in ticks).
 *
 * Re-striking a pitch that is still sounding cuts the older note (a real
 * re-articulation, never a doubled note). Everything is deterministic per seed.
 */
import type { MaterialMeta, Style, Mood, Use, Character } from '../library/meta';
import type { PerfDef } from './performance';

export type Sel = 'B' | 'L' | 'L2' | 'M' | 'T2' | 'T' | 'D' | 'H' | 'I' | 'S' | 'A' | 'X' | 'P';
export type One = 'B' | 'L' | 'L2' | 'M' | 'T2' | 'T';

export interface StepOpts {
  off?: number;
  roll?: number;
  w?: 0 | 1 | 2;
  tie?: boolean;
}

export type Step = [at: number, sel: Sel, len: number, vel: number, opts?: StepOpts];
export type BarPat = Step[];

export type ArpPath = 'up' | 'down' | 'updown' | 'downup' | One[];

export interface PatternStyle {
  /** Steps per bar. */
  grid: number;
  bars: BarPat[];
  /** 'cycle' (default): bar i uses bars[i % n]; 'seed': each bar is picked by the seed. */
  pick?: 'cycle' | 'seed';
  /** Opening bar of the strip (instead of bars[0]). */
  first?: BarPat;
  /** Closing bar of the strip (only when the strip has two bars or more). */
  last?: BarPat;
  /** 0–0.5: odd steps are played this fraction of a step late. */
  swing?: number;
  /** Pedal period in steps: every note rings until the next pedal change. */
  pedal?: number;
  arp?: ArpPath;
  /** When the arpeggio path starts over (default 'bar'). */
  arpReset?: 'bar' | 'never';
  arc?: 'build' | 'fade' | 'swell';
  /** Seeded timing looseness (± ticks), applied per hit, never per note. */
  human?: number;
}

// ── small builders (keep the data readable) ──

/** The same step shape at every `every` steps from `from` (exclusive `to`). */
const every = (from: number, to: number, step: number, f: (at: number, i: number) => Step | Step[] | null): Step[] => {
  const out: Step[] = [];
  for (let at = from, i = 0; at < to; at += step, i++) {
    const r = f(at, i);
    if (!r) continue;
    if (Array.isArray(r[0])) out.push(...(r as Step[])); else out.push(r as Step);
  }
  return out;
};

/** Beat accents for a bar of `per`-step beats: strong 1, medium 3, weaker 2 and 4. */
const accent = (at: number, per: number, base: number, strong = 0.1): number => {
  if (at % per !== 0) return base;
  const beat = Math.floor(at / per);
  return base + (beat === 0 ? strong : beat === 2 ? strong * 0.6 : strong * 0.25);
};

// ── the styles ──

export const LIB01_PATTERNS: Record<string, PatternStyle> = {
  // ─ 分解 broken ─
  'l1-pedal-broken': {
    grid: 8, pedal: 8, human: 8,
    bars: [
      [[0, 'B', 8, 0.62], [1, 'L', 1, 0.4], [2, 'L2', 1, 0.44], [3, 'T', 1, 0.5], [4, 'T2', 1, 0.44], [5, 'L2', 1, 0.4], [6, 'T2', 1, 0.42], [7, 'T', 1, 0.38]],
      [[0, 'B', 8, 0.58], [1, 'L', 1, 0.4], [2, 'T2', 1, 0.45], [3, 'L2', 1, 0.42], [4, 'T', 1, 0.5], [5, 'T2', 1, 0.42], [6, 'L2', 1, 0.38], [7, 'L', 1, 0.34]],
    ],
  },
  'l1-alberti': {
    grid: 16, human: 4,
    bars: [[[0, 'B', 16, 0.5], ...every(0, 16, 4, (at) => [[at, 'L', 1, accent(at, 4, 0.42)], [at + 1, 'T', 1, 0.34], [at + 2, 'L2', 1, 0.38], [at + 3, 'T', 1, 0.33]] as Step[])]],
    last: [[0, 'B', 16, 0.5], ...every(0, 8, 4, (at) => [[at, 'L', 1, accent(at, 4, 0.42)], [at + 1, 'T', 1, 0.34], [at + 2, 'L2', 1, 0.38], [at + 3, 'T', 1, 0.33]] as Step[]), [8, 'A', 8, 0.5, { roll: 14 }]],
  },
  'l1-fingerpick': {
    grid: 16, swing: 0.08, human: 6,
    bars: [
      [[0, 'B', 4, 0.64], [0, 'T', 2, 0.44], [2, 'T2', 2, 0.36], [4, 'L', 4, 0.5], [6, 'T', 2, 0.4], [8, 'B', 4, 0.6], [10, 'T2', 2, 0.38], [12, 'L', 4, 0.48], [14, 'L2', 2, 0.36]],
      [[0, 'B', 4, 0.64], [2, 'T', 2, 0.42], [4, 'L', 4, 0.5], [6, 'T2', 1, 0.36], [7, 'T', 2, 0.42], [8, 'B', 4, 0.6], [10, 'L2', 2, 0.36], [12, 'L', 4, 0.48], [13, 'T', 3, 0.42]],
    ],
  },

  // ─ 琶音 arpeggio ─
  'l1-arp-up': {
    grid: 16, pedal: 8, arp: 'up', human: 5,
    bars: [[[0, 'B', 8, 0.62], [8, 'B', 8, 0.54], ...every(0, 16, 1, (at) => [at, 'P', 1, 0.36 + (at % 4) * 0.03 + (at % 8 === 0 ? 0.06 : 0)] as Step)]],
  },
  'l1-arp-down': {
    grid: 12, pedal: 12, arp: 'down', human: 6,
    bars: [[[0, 'B', 12, 0.62], [6, 'B', 6, 0.46, { w: 1 }], ...every(0, 12, 1, (at) => [at, 'P', 1, at % 3 === 0 ? 0.48 : 0.36] as Step)]],
  },
  'l1-arp-wave': {
    grid: 24, pedal: 12, arp: 'updown', arpReset: 'never', human: 4,
    bars: [[[0, 'B', 12, 0.6], [12, 'B', 12, 0.5], ...every(0, 24, 1, (at) => [at, 'P', 1, 0.3 + 0.16 * Math.sin((at / 24) * Math.PI)] as Step)]],
  },
  'l1-arp-wide': {
    grid: 6, pedal: 3, arp: ['B', 'L', 'T', 'L2', 'T2', 'T'], human: 10,
    bars: [
      every(0, 6, 1, (at) => [at, 'P', 1, at === 0 ? 0.58 : at === 2 ? 0.5 : 0.4] as Step),
      // second bar turns the path around after the leap: bass, high, low, top, mid, high
      [[0, 'B', 1, 0.54], [1, 'T2', 1, 0.4], [2, 'L', 1, 0.42], [3, 'T', 1, 0.48], [4, 'L2', 1, 0.38], [5, 'T2', 1, 0.4]],
    ],
  },

  // ─ 切分 syncopated ─
  'l1-charleston': {
    grid: 12, human: 10,
    bars: [
      [[0, 'B', 5, 0.7], [6, 'B', 5, 0.6], [0, 'I', 2, 0.58], [5, 'I', 2, 0.5]],
      [[0, 'B', 5, 0.68], [6, 'B', 5, 0.58], [0, 'I', 2, 0.56], [5, 'I', 1.5, 0.46], [11, 'I', 4, 0.54, { tie: true }]],
      [[0, 'B', 5, 0.68], [6, 'B', 5, 0.6], [2, 'I', 2, 0.46], [5, 'I', 2, 0.52], [9, 'I', 1.5, 0.44, { w: 1 }]],
      [[0, 'B', 5, 0.68], [6, 'B', 5, 0.58], [0, 'I', 2, 0.56], [8, 'I', 2, 0.5]],
    ],
  },
  'l1-push': {
    grid: 16, human: 6,
    bars: [
      [[0, 'B', 6, 0.7], [10, 'B', 4, 0.58], [0, 'A', 5, 0.56], [6, 'A', 3, 0.48], [14, 'A', 6, 0.54, { tie: true }]],
      [[0, 'B', 6, 0.66], [11, 'B', 3, 0.56], [0, 'A', 5, 0.54], [6, 'A', 2, 0.46], [10, 'A', 3, 0.5], [14, 'A', 6, 0.52, { tie: true }]],
    ],
  },
  'l1-gospel': {
    grid: 12, human: 8,
    bars: [
      [[0, 'X', 2, 0.72, { roll: 12 }], [3, 'H', 1, 0.4, { w: 1 }], [5, 'A', 1.5, 0.6], [6, 'B', 2, 0.6], [8, 'A', 1, 0.48], [9, 'A', 2, 0.66], [11, 'H', 1, 0.46]],
      [[0, 'X', 3, 0.7, { roll: 12 }], [4, 'A', 1, 0.5], [6, 'X', 2, 0.66, { roll: 10 }], [10, 'D', 1, 0.42, { w: 1 }], [11, 'A', 1, 0.56]],
    ],
  },

  // ─ 節奏型 rhythm ─
  'l1-pop8': {
    grid: 8, human: 5,
    bars: [[[0, 'B', 3, 0.72], [3, 'B', 1, 0.56], [4, 'B', 2, 0.66], [6, 'B', 2, 0.58], ...[0.6, 0.38, 0.46, 0.52, 0.58, 0.38, 0.46, 0.44].map((v, at) => [at, 'A', 0.85, v] as Step)]],
    last: [[0, 'B', 3, 0.72], [3, 'B', 1, 0.56], [4, 'B', 4, 0.64], ...[0.6, 0.38, 0.46, 0.52].map((v, at) => [at, 'A', 0.85, v] as Step), [4, 'A', 4, 0.56]],
  },
  'l1-offbeat': {
    grid: 16, human: 4,
    bars: [
      [[0, 'B', 5, 0.7], [8, 'B', 3, 0.64], [11, 'B', 1.5, 0.5, { w: 1 }], ...[2, 6, 10, 14].map((at) => [at, 'H', 0.8, at === 6 || at === 14 ? 0.58 : 0.52] as Step)],
      [[0, 'B', 5, 0.7], [8, 'B', 4, 0.62], ...[2, 6, 10, 14].map((at) => [at, 'H', 0.8, at === 6 || at === 14 ? 0.58 : 0.52] as Step), [15, 'H', 0.7, 0.4, { w: 1 }]],
    ],
  },
  'l1-strum': {
    grid: 16, human: 7,
    bars: [[[0, 'X', 4, 0.62, { roll: 28 }], [4, 'A', 2, 0.52, { roll: 24 }], [6, 'H', 4, 0.4, { roll: -22 }], [8, 'B', 4, 0.56], [10, 'H', 2, 0.42, { roll: -22 }], [12, 'A', 2, 0.54, { roll: 24 }], [14, 'H', 2, 0.42, { roll: -22 }]]],
  },
  'l1-long-short': {
    grid: 8, human: 6,
    bars: [
      [[0, 'X', 4, 0.58, { roll: 6 }], [5, 'A', 0.6, 0.5], [6, 'A', 0.6, 0.44], [7, 'H', 0.6, 0.42]],
      [[0, 'B', 1, 0.64], [0, 'A', 0.6, 0.54], [1, 'A', 0.6, 0.44], [3, 'A', 0.6, 0.5], [4, 'X', 4, 0.56, { roll: 6 }]],
    ],
  },

  // ─ 長音 held ─
  'l1-chorale': {
    grid: 4,
    bars: [
      [[0, 'X', 2, 0.56, { roll: 8 }], [2, 'X', 2, 0.5, { roll: 8 }]],
      [[0, 'X', 3, 0.56, { roll: 8 }], [3, 'A', 1, 0.44, { roll: 8 }]],
    ],
    last: [[0, 'X', 4, 0.54, { roll: 10 }]],
  },
  'l1-slow-breath': {
    grid: 8, human: 12,
    bars: [
      [[0, 'B', 12, 0.5], [1, 'A', 11, 0.44, { roll: 90 }]],
      [[6, 'T', 2, 0.3, { w: 1 }]],
    ],
  },

  // ─ 高低對話 dialogue ─
  'l1-call-answer': {
    grid: 8, human: 10,
    bars: [
      [[0, 'B', 1.5, 0.7], [2, 'B', 0.8, 0.56], [3, 'B', 1, 0.62], [0, 'M', 8, 0.26, { w: 1 }], [5, 'T', 1, 0.5], [6, 'T2', 1, 0.44], [7, 'T', 1, 0.48]],
      [[0, 'T', 1.5, 0.52], [2, 'T2', 1, 0.44], [3, 'L2', 1, 0.42], [0, 'M', 8, 0.24, { w: 1 }], [5, 'B', 1, 0.62], [6, 'B', 0.8, 0.52], [7, 'B', 1, 0.6]],
    ],
  },
  'l1-staggered': {
    grid: 16, human: 10,
    bars: [
      [[0, 'B', 16, 0.6], [1, 'L', 7, 0.42], [4, 'L2', 8, 0.4], [6, 'T', 5, 0.46], [11, 'T2', 5, 0.4], [12, 'L', 4, 0.38]],
      [[0, 'B', 10, 0.58], [2, 'T2', 6, 0.42], [5, 'L', 6, 0.4], [8, 'T', 8, 0.48], [10, 'B', 6, 0.5], [13, 'L2', 3, 0.36]],
    ],
  },

  // ─ 漸強漸弱 dynamic ─
  'l1-build': {
    grid: 16, arc: 'build', human: 5,
    bars: [[
      [0, 'B', 8, 0.66], [0, 'T', 4, 0.5], [8, 'B', 8, 0.6], [8, 'S', 4, 0.46],
      ...[2, 6, 10, 14].map((at) => [at, 'D', 1.5, 0.44, { w: 1 }] as Step), [4, 'A', 2, 0.5, { w: 1 }], [12, 'A', 2, 0.5, { w: 1 }],
      ...every(1, 16, 2, (at) => [at, 'H', 0.8, 0.34, { w: 2 }] as Step), [14, 'A', 2, 0.56, { w: 2 }],
    ]],
  },
  'l1-fade': {
    grid: 8, arc: 'fade', human: 8,
    bars: [[
      [0, 'B', 8, 0.6], [0, 'T', 8, 0.44],
      [2, 'D', 2, 0.5, { w: 1 }], [4, 'M', 2, 0.44, { w: 1 }], [6, 'D', 2, 0.46, { w: 1 }],
      ...every(1, 8, 2, (at) => [at, 'H', 1, 0.38 - at * 0.005, { w: 2 }] as Step),
    ]],
  },
  'l1-tremolo': {
    grid: 32, arc: 'swell', human: 3,
    bars: [[[0, 'B', 32, 0.56], ...every(0, 32, 1, (at) => [at, at % 2 === 0 ? 'D' : 'H', 1, at % 8 === 0 ? 0.42 : 0.34] as Step)]],
  },

  // ─ 空間與留白 space ─
  'l1-distant': {
    grid: 16, pedal: 16, human: 24,
    bars: [
      [[0, 'T', 6, 0.4], [7, 'B', 9, 0.46], [12, 'L2', 4, 0.3]],
      [[3, 'L', 8, 0.34], [10, 'T2', 6, 0.36]],
    ],
  },

  // ─ 不規則 irregular ─
  'l1-332': {
    grid: 16, human: 6,
    bars: [
      [[0, 'B', 5, 0.72], [6, 'B', 5, 0.62], [0, 'A', 5, 0.58], [6, 'A', 5, 0.54], [12, 'A', 3, 0.5], [12, 'T', 3, 0.4, { w: 1 }]],
      [[0, 'B', 3, 0.68], [9, 'B', 3, 0.6], ...[0, 3, 6, 9, 12].map((at, i) => [at, i % 2 ? 'H' : 'A', 2.5, i === 0 ? 0.58 : 0.46 + (i % 2) * 0.04] as Step)],
    ],
  },
  'l1-limp': {
    grid: 16, pick: 'seed', human: 14,
    first: [[0, 'B', 5, 0.7], [0, 'A', 2, 0.56], [5, 'D', 2, 0.48, { off: 18 }], [10, 'H', 2, 0.5], [10, 'B', 3, 0.56], [15, 'A', 1, 0.44, { off: -14 }]],
    bars: [
      [[0, 'B', 5, 0.7], [0, 'A', 2, 0.56], [5, 'D', 2, 0.48, { off: 18 }], [10, 'H', 2, 0.5], [10, 'B', 3, 0.56], [15, 'A', 1, 0.44, { off: -14 }]],
      [[0, 'X', 3, 0.64], [3, 'H', 1, 0.42, { off: 20 }], [7, 'A', 2, 0.5], [12, 'D', 3, 0.48], [12, 'B', 4, 0.58]],
      [[2, 'A', 3, 0.52, { off: -10 }], [0, 'B', 7, 0.66], [5, 'T', 1, 0.4], [9, 'A', 2, 0.54, { off: 16 }], [14, 'S', 2, 0.46]],
    ],
  },
};

/** Names and hints (plain Chinese) of the new styles, in the order they appear in the menu. */
export const LIB01_PERFS: PerfDef[] = [
  { id: 'l1-pedal-broken', name: '踏板分解', hint: '一個一個彈開，踩著踏板讓聲音連在一起' },
  { id: 'l1-alberti', name: '古典分解', hint: '低、高、中、高，輕快地轉圈' },
  { id: 'l1-fingerpick', name: '指彈', hint: '低音左右換，上面的音穿插在空隙裡' },
  { id: 'l1-arp-up', name: '上行流水', hint: '細碎的音一路往上爬，半小節換一口氣' },
  { id: 'l1-arp-down', name: '下行瀑布', hint: '三連音從高處往下流' },
  { id: 'l1-arp-wave', name: '起伏波浪', hint: '上去又下來，像水波一直滾動' },
  { id: 'l1-arp-wide', name: '寬廣展開', hint: '慢慢地從最低跳到最高，跨很大的距離' },
  { id: 'l1-charleston', name: '搖擺切分', hint: '搖擺的節奏，重音落在拍子之間' },
  { id: 'l1-push', name: '搶拍', hint: '和弦提早半拍進來，往前推' },
  { id: 'l1-gospel', name: '福音重擊', hint: '厚實的重擊，中間夾著輕輕的回應' },
  { id: 'l1-pop8', name: '流行八分', hint: '穩定的八分音符，低音一步一步走' },
  { id: 'l1-offbeat', name: '反拍', hint: '和弦只在拍子後面輕輕一點' },
  { id: 'l1-strum', name: '刷弦', hint: '像吉他一樣上下刷' },
  { id: 'l1-long-short', name: '長短交替', hint: '一個長音，接幾個短音，再反過來' },
  { id: 'l1-chorale', name: '聖詠', hint: '一起唱的長音，兩拍換一口氣' },
  { id: 'l1-slow-breath', name: '慢慢吸吐', hint: '慢慢展開、停很久，再安靜下來' },
  { id: 'l1-call-answer', name: '一呼一應', hint: '低音先說，高音回答，再交換' },
  { id: 'l1-staggered', name: '錯落聲部', hint: '每個聲部在不同的時間進來' },
  { id: 'l1-build', name: '漸漸累積', hint: '從很少的音開始，越來越滿' },
  { id: 'l1-fade', name: '漸漸消失', hint: '一開始很滿，慢慢只剩下兩個音' },
  { id: 'l1-tremolo', name: '顫動', hint: '快速地來回抖動，聲音漲起又退下' },
  { id: 'l1-distant', name: '遠方', hint: '很久才出現一個音，讓它慢慢散開' },
  { id: 'l1-332', name: '三三二', hint: '三、三、二的長短，不照四拍走' },
  { id: 'l1-limp', name: '跛行', hint: '五步一組，有時早一點、有時晚一點' },
];

// ── metadata for every style (base 7 + lib-01) ──

const M = (
  id: string, family: string, styles: Style[], moods: Mood[], uses: Use[], character: Character,
  tempo: [number, number], note: string, added: 'base' | 'lib-01' = 'lib-01',
): MaterialMeta => ({
  id, version: 1, kind: 'perf', family, styles, moods, uses, character, tempo, role: 'chords', harmony: 'any', added, source: 'claude-original', note,
});

const META_LIST: MaterialMeta[] = [
  // base (unchanged behaviour; metadata only)
  M('held', 'held', ['ambient', 'cinematic', 'pop'], ['calm', 'warm'], ['background', 'loop'], 'familiar', [50, 140], 'Block chord held for the whole strip.', 'base'),
  M('rain', 'broken', ['jpop', 'cinematic', 'classical'], ['tender', 'nostalgic'], ['background', 'opening'], 'familiar', [60, 130], 'Rolled entry low→high, each voice held to the bar end; softer second pass.', 'base'),
  M('ripple', 'rhythm', ['pop', 'jpop', 'folk'], ['bright', 'playful'], ['groove', 'loop'], 'familiar', [80, 150], 'Changing subsets on each beat (seeded), bass holds the bar.', 'base'),
  M('swing', 'dialogue', ['jazz', 'bossa'], ['warm', 'playful'], ['groove', 'loop'], 'familiar', [70, 140], 'Bass on 1/3, chord answers on 2/4 slightly late.', 'base'),
  M('sparse', 'space', ['ambient', 'minimalism', 'artpop'], ['lonely', 'calm'], ['background', 'contrast'], 'refined', [50, 120], 'One or two seeded cells per bar, the rest silence.', 'base'),
  M('breath', 'held', ['ambient', 'cinematic'], ['dreamy', 'calm'], ['background', 'opening', 'ending'], 'refined', [50, 110], 'Voices enter one by one and leave from the top down.', 'base'),
  M('cut', 'syncopated', ['funk', 'neosoul', 'electronic'], ['energetic', 'playful'], ['groove', 'climax'], 'bold', [85, 130], 'Short stabs on a syncopated 16th grid; density picks the cell set.', 'base'),
  // lib-01
  M('l1-pedal-broken', 'broken', ['jpop', 'pop', 'classical'], ['tender', 'nostalgic'], ['background', 'loop'], 'familiar', [60, 120], 'Eighth-note broken chord, pedal held through the bar; second bar turns the contour downward.'),
  M('l1-alberti', 'broken', ['classical', 'chamber'], ['elegant', 'playful'], ['background', 'loop', 'ending'], 'familiar', [70, 120], 'Alberti figure (low-top-mid-top) in 16ths over a held bass; last bar of a strip cadences on a rolled half-bar chord.'),
  M('l1-fingerpick', 'broken', ['folk', 'pop'], ['warm', 'nostalgic'], ['groove', 'loop'], 'familiar', [80, 130], 'Travis-style alternating thumb (bass / lowest voice on the beats), fingers in the gaps, light 16th swing; two bars vary the treble.'),
  M('l1-arp-up', 'arpeggio', ['cinematic', 'jpop', 'electronic'], ['hopeful', 'bright'], ['background', 'climax', 'transition'], 'familiar', [70, 130], '16th ascending arpeggio, pedal changes every half bar, bass on 1 and 3.'),
  M('l1-arp-down', 'arpeggio', ['classical', 'cinematic'], ['melancholy', 'tender'], ['background', 'ending'], 'refined', [60, 110], 'Descending eighth-note triplets, pedal per bar; a second bass on beat 3 only at normal density or more.'),
  M('l1-arp-wave', 'arpeggio', ['impressionism', 'ambient'], ['dreamy', 'calm'], ['background', 'color'], 'refined', [50, 100], '16th-triplet up-down wave that does not restart at the bar line (it drifts across bars); sine-shaped velocity crest per bar.'),
  M('l1-arp-wide', 'arpeggio', ['classical', 'cinematic', 'artpop'], ['lonely', 'elegant'], ['background', 'opening'], 'refined', [55, 100], 'Quarter-note triplets (3 against the 4 beats) on a six-note path bass-low-top-mid-high-top (second bar: bass-high-low-top-mid-high), pedal per half bar: slow, leaping across the whole voicing.'),
  M('l1-charleston', 'syncopated', ['jazz'], ['playful', 'warm'], ['groove', 'loop'], 'familiar', [90, 180], 'Swing comping on a triplet grid with rootless upper voices: Charleston (1, and-of-2), an and-of-4 anticipation tied over the bar, displaced hits; bass in two.'),
  M('l1-push', 'syncopated', ['neosoul', 'rnb', 'citypop'], ['warm', 'hopeful'], ['groove', 'loop'], 'familiar', [70, 110], 'Straight 16ths; the chord is anticipated on the and-of-4 and tied, so later bars never re-strike the downbeat.'),
  M('l1-gospel', 'syncopated', ['gospel', 'rnb'], ['energetic', 'warm'], ['groove', 'climax'], 'bold', [65, 110], 'Shuffle-grid stabs with a quick upward roll on the heavy hits, softer upper-half answers in between.'),
  M('l1-pop8', 'rhythm', ['pop', 'rock', 'jpop'], ['bright', 'energetic'], ['groove', 'loop'], 'familiar', [90, 150], 'Straight eighths of the full chord with a 1-&-3 accent shape; bass dotted-quarter / eighth / quarter / quarter; strip ends on a held half.'),
  M('l1-offbeat', 'rhythm', ['latin', 'pop'], ['playful', 'calm'], ['groove', 'loop'], 'bold', [70, 100], 'Island-style offbeat chops (upper half only, very short) on every and; bass leans on 1 and 3 (generic offbeat style, not a copy of any record).'),
  M('l1-strum', 'rhythm', ['folk', 'pop', 'rock'], ['warm', 'bright'], ['groove', 'loop'], 'familiar', [80, 140], 'Strum pattern D-D-U-U-D-U: down strums roll low→high over the whole chord, up strums roll high→low over the upper half only.'),
  M('l1-long-short', 'rhythm', ['artpop', 'pop', 'cinematic'], ['hopeful', 'playful'], ['contrast', 'groove'], 'refined', [70, 130], 'Bar A: long half-bar chord then three short eighths; bar B: the reverse. Two-bar long/short dialogue.'),
  M('l1-chorale', 'held', ['classical', 'gospel', 'chamber'], ['calm', 'elegant'], ['ending', 'background'], 'familiar', [50, 90], 'Half-note chords with bass, voices a few ticks apart like singers; second bar dotted-half + quarter; last bar a whole-note fermata.'),
  M('l1-slow-breath', 'held', ['ambient', 'cinematic'], ['dreamy', 'lonely'], ['background', 'opening'], 'refined', [50, 90], 'Two-bar breath: a very slowly rolled chord lasting a bar and a half, then half a bar of silence with one optional sigh on top.'),
  M('l1-call-answer', 'dialogue', ['jazz', 'chamber', 'game'], ['playful', 'tender'], ['groove', 'contrast'], 'bold', [80, 130], 'Bass rhythm motif answered by the top voices; second bar swaps who asks. Inner voices hum underneath only at normal density.'),
  M('l1-staggered', 'dialogue', ['chamber', 'minimalism', 'impressionism'], ['elegant', 'mysterious'], ['background', 'color'], 'refined', [60, 110], 'Each voice with its own entry points and lengths (no common attack after the downbeat) — independent lines in a fixed chord.'),
  M('l1-build', 'dynamic', ['cinematic', 'pop', 'electronic'], ['hopeful', 'energetic'], ['transition', 'climax'], 'bold', [80, 140], 'Three layers: bass+top / eighth pulses / sixteenth pulses; the layer threshold and velocity rise across the strip (density shifts it).'),
  M('l1-fade', 'dynamic', ['ambient', 'cinematic', 'artpop'], ['melancholy', 'calm'], ['ending', 'transition'], 'refined', [60, 120], 'Starts full (chord eighths + upper-half offbeats) and thins to bass + top only, velocity falling to ~55%.'),
  M('l1-tremolo', 'dynamic', ['cinematic', 'classical', 'experimental'], ['tense', 'mysterious'], ['transition', 'climax'], 'bold', [50, 100], '32nd-note alternation lower half / upper half (bowed-tremolo idea) with a swell in the middle of the strip.'),
  M('l1-distant', 'space', ['ambient', 'minimalism', 'impressionism'], ['lonely', 'calm'], ['background', 'opening', 'ending'], 'strange', [50, 100], 'Two to three single notes per bar, pedal held, loose timing — the chord is only implied.'),
  M('l1-332', 'irregular', ['latin', 'pop', 'electronic'], ['energetic', 'playful'], ['groove', 'contrast'], 'bold', [85, 130], '3+3+2 (tresillo) bar answered by a 3+3+3+3+4 sixteenth bar.'),
  M('l1-limp', 'irregular', ['experimental', 'artpop', 'game'], ['strange', 'playful'], ['experiment', 'contrast'], 'strange', [70, 120], 'Five-sixteenth groups across the bar with designed early/late offsets; later bars picked by the seed from three cells.'),
];

export const PERF_META: Record<string, MaterialMeta> = Object.fromEntries(META_LIST.map((m) => [m.id, m]));
