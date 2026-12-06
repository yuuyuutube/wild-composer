/**
 * Groove patterns (pure data + pure expansion). A pattern is a set of step
 * strings per drum voice; '.' is a rest, '1'..'9' a hit with that velocity.
 * 16 chars = one bar of sixteenths, 32 chars = two bars.
 *
 * All patterns are original, written for this tool.
 */

import { LIB01_GROOVES } from '../library/grooves-lib01';

export type DrumVoice =
  | 'kick' | 'kickSoft' | 'chipKick' | 'taiko'
  | 'snare' | 'snareSoft' | 'brush' | 'clap' | 'rim' | 'chipSnare'
  | 'hatC' | 'hatO' | 'hatSoft' | 'chipHat' | 'ride' | 'shaker'
  | 'tomLow' | 'conga' | 'woodLow' | 'woodHigh' | 'knock'
  // Library Expansion Vol. 01 (synthesised in audio/drums.ts, listed in EXTRA_DRUM_VOICES)
  | 'tomMid' | 'tomHigh' | 'cowbell' | 'tambourine' | 'clave' | 'bongo' | 'snap' | 'crash' | 'guiro' | 'triangle';

export interface GrooveVariant {
  name: string;
  steps: Partial<Record<DrumVoice, string>>;
}

export interface GroovePreset {
  id: string;
  name: string;
  /** What to listen for, in plain words. */
  feel: string;
  suggestedBpm: number;
  bars: 1 | 2 | 4;
  /** Swing as a fraction of the swing grid (0 = straight; 0.33 ≈ triplet feel on 8ths). */
  swing: number;
  swingGrid: 240 | 480;
  /** Max deterministic per-hit drift in ticks (a hand, not a machine). */
  humanize: number;
  /** Fixed per-voice timing offsets in ticks (laid back > 0). */
  offsets?: Partial<Record<DrumVoice, number>>;
  /**
   * Lib-01: a timing feel in ticks per sixteenth position (cycled), applied to
   * every hit that falls on that sixteenth — e.g. late "and"s, a rushed 4. A
   * designed push and pull, not randomness. Absent = straight (base grooves).
   */
  micro?: number[];
  variants: GrooveVariant[];
}

const twice = (s: string) => s + s;

const BASE_GROOVES: GroovePreset[] = [
  {
    id: 'velvet', name: 'Velvet Groove', feel: '細膩有彈性：慵懶落後一點的小鼓、輕輕的鬼音，接近 Neo Soul。',
    suggestedBpm: 86, bars: 1, swing: 0.16, swingGrid: 240, humanize: 6, offsets: { snare: 22, rim: 14 },
    variants: [
      { name: '基本', steps: { kick: '9..3..6...7.....', snare: '..2.9..2.2..9.2.', hatC: '5.3.5.3.5.3.5...', hatO: '..............5.' } },
      { name: '多一點', steps: { kick: '9..3..6..57...3.', snare: '..2.9..2.2..9.23', hatC: '5.325.3.5.325...', hatO: '..............5.', rim: '......3.........' } },
    ],
  },
  {
    id: 'jazz', name: 'Midnight Jazz', feel: '深夜酒吧：搖擺的 ride、刷子小鼓、腳踩 hi-hat 在二四拍。',
    suggestedBpm: 132, bars: 1, swing: 0.33, swingGrid: 480, humanize: 8,
    variants: [
      { name: '基本', steps: { ride: '8...7.5.8...7.5.', hatSoft: '....5.......5...', brush: '..........3.....', kickSoft: '2...2...2...2...' } },
      { name: '多一點', steps: { ride: '8...7.5.8...7.5.', hatSoft: '....5.......5...', brush: '......4...3...5.', kickSoft: '2...2..42...2...' } },
    ],
  },
  {
    id: 'funk', name: 'Funky Steps', feel: '活潑的十六分音符、切分的大鼓、清楚的重音。',
    suggestedBpm: 102, bars: 1, swing: 0, swingGrid: 240, humanize: 4,
    variants: [
      { name: '基本', steps: { kick: '9.....7.9.5...6.', snare: '....9..3....9.4.', hatC: '7363736373637.63', hatO: '.............7..', clap: '............6...' } },
      { name: '多一點', steps: { kick: '9..6..7.9.5..6..', snare: '..3.9..3.3..9.4.', hatC: '7363736373637.63', hatO: '.............7..', clap: '............6...' } },
    ],
  },
  {
    id: 'lazy', name: 'Lazy Afternoon', feel: '慵懶柔軟的 Lo-fi：悶悶的鼓、晃動的節拍。',
    suggestedBpm: 78, bars: 1, swing: 0.28, swingGrid: 240, humanize: 10, offsets: { snareSoft: 30 },
    variants: [
      { name: '基本', steps: { kickSoft: '8......5..6.....', snareSoft: '....8.......8...', hatSoft: '4.3.4.3.4.3.4.33' } },
      { name: '多一點', steps: { kickSoft: '8..4...5..6.....', snareSoft: '....8.......8...', hatSoft: '4.3.4.334.3.4.33', rim: '...........3....' } },
    ],
  },
  {
    id: 'dream', name: 'Dream Pop', feel: '輕盈漂浮：半速感的小鼓、沙沙的搖鈴、很多空間。',
    suggestedBpm: 92, bars: 2, swing: 0, swingGrid: 240, humanize: 5,
    variants: [
      { name: '基本', steps: { kickSoft: '8.........5.....8...............', snare: twice('........7.......'), shaker: twice('3.2.3.2.3.2.3.2.'), conga: '..............................4.' } },
      { name: '多一點', steps: { kickSoft: '8.........5.....8.....4.........', snare: twice('........7.......'), shaker: twice('3232323232323232'), conga: '..............................4.' } },
    ],
  },
  {
    id: 'bossa', name: 'Bossa Breeze', feel: '輕巧悠閒：交錯的邊擊、搖擺的低音大鼓。',
    suggestedBpm: 118, bars: 2, swing: 0.06, swingGrid: 240, humanize: 5,
    variants: [
      { name: '基本', steps: { rim: '6.....5.....6.......5.....6.....', kickSoft: twice('7.....4.6.....4.'), shaker: twice('4232423242324232'), hatSoft: twice('....3.......3...') } },
      { name: '多一點', steps: { rim: '6.....5.....6.......5.....6...4.', kickSoft: twice('7.....4.6.....4.'), shaker: twice('4232423242324232'), brush: twice('....4.......4...') } },
    ],
  },
  {
    id: 'arcade', name: 'Arcade', feel: '復古電玩：方波大鼓、雜訊小鼓，精準地踩在格子上。',
    suggestedBpm: 140, bars: 1, swing: 0, swingGrid: 240, humanize: 0,
    variants: [
      { name: '基本', steps: { chipKick: '9...9...9...9.9.', chipSnare: '....9.......9...', chipHat: '5.5.5.5.5.5.5.5.' } },
      { name: '多一點', steps: { chipKick: '9..9..9.9...9.9.', chipSnare: '....9.......9..5', chipHat: '5.555.5.5.555.55' } },
    ],
  },
  {
    id: 'ritual', name: 'Ritual', feel: '厚實的手鼓與低鼓循環，原始的推進感。',
    suggestedBpm: 96, bars: 2, swing: 0.08, swingGrid: 240, humanize: 7,
    variants: [
      { name: '基本', steps: { taiko: '9.....................6.........', tomLow: twice('9..6..8.9..6..7.'), conga: twice('..5...4..5..4.5.'), shaker: twice('3.3.3.3.3.3.3.3.') } },
      { name: '多一點', steps: { taiko: '9.....................6.........', tomLow: twice('9..6..8.9..6..7.'), conga: twice('..5...4..5..4.5.'), shaker: twice('3.3.3.3.3.3.3.3.'), clap: twice('....7.......7...') } },
    ],
  },
  {
    id: 'broken', name: 'Broken Machine', feel: '破碎的機器：三拍一組的重音、少掉的拍子、偏離的時間。',
    suggestedBpm: 110, bars: 1, swing: 0, swingGrid: 240, humanize: 26,
    variants: [
      { name: '基本', steps: { kick: '9..7.....8.7....', chipSnare: '.......9.....4.9', hatC: '9..6..9..6..9.6.', rim: '..5........5....' } },
      { name: '多一點', steps: { kick: '9.7......8.7..5.', chipSnare: '.......9.....4.9', hatC: '9..6..9..6..9.6.', rim: '..5........5....', clap: '......5........7' } },
    ],
  },
  {
    id: 'floating', name: 'Floating', feel: '幾乎沒有拍子：遠方的敲擊、大片的留白。',
    suggestedBpm: 72, bars: 2, swing: 0, swingGrid: 240, humanize: 12,
    variants: [
      { name: '基本', steps: { knock: '......5...............4........6', kickSoft: '5...............................', ride: '........................3.......' } },
      { name: '多一點', steps: { knock: '......5.......3.......4........6', kickSoft: '5...............4...............', ride: '........................3.......', conga: '...........3....................' } },
    ],
  },
  {
    id: 'cinematic', name: 'Cinematic', feel: '有張力的打擊：厚重的大鼓、第二小節漸強的過門。',
    suggestedBpm: 88, bars: 2, swing: 0, swingGrid: 240, humanize: 4,
    variants: [
      { name: '基本', steps: { taiko: '9.........6.....9.....7.8.......', tomLow: '............................4568', snareSoft: '........................23345567' } },
      { name: '多一點', steps: { taiko: '9.....5...6.....9.....7.8...7...', tomLow: '........4...........4.......4568', snareSoft: '........................23345567' } },
    ],
  },
  {
    id: 'minimal', name: 'Minimal', feel: '極簡：一高一低兩種木頭聲，只標出時間，不搶旋律。',
    suggestedBpm: 100, bars: 1, swing: 0, swingGrid: 240, humanize: 0,
    variants: [
      { name: '基本', steps: { woodLow: '9.......6.......', woodHigh: '..5...5...5...5.' } },
      { name: '多一點', steps: { woodLow: '9.......6.......', woodHigh: '..5...5...5...5.', shaker: '3.3.3.3.3.3.3.3.', kickSoft: '6...............' } },
    ],
  },
];

/** Base grooves (unchanged) + Library Expansion Vol. 01 (see library/grooves-lib01.ts). */
export const GROOVES: GroovePreset[] = [...BASE_GROOVES, ...LIB01_GROOVES];
export { BASE_GROOVES };

export const grooveById = (id: string): GroovePreset | undefined => GROOVES.find((g) => g.id === id);

export interface GrooveSettings {
  preset: string;
  variant: number;
  /** null = use the preset's own swing. */
  swing: number | null;
  /** 0..1, drops the quietest hits as it lowers (1 = all hits). */
  density: number;
  /** 0..1, 0.5 = as written; lower flattens, higher exaggerates accents. */
  dynamics: number;
  /** P2 可選自適應節奏: give the melody room (see domain/adaptive.ts). */
  adaptive?: boolean;
  /**
   * A rhythm of your own (from 03 RHYTHM STAMP / a WRF file), played exactly as it is instead of
   * the preset. `preset` stays as the fallback. Must be passed again on every engine.setGroove.
   */
  rhythm?: CustomRhythm | null;
}

export interface CustomRhythm {
  title: string;
  lengthTicks: number;
  hits: Hit[];
  /** The WRF document it came from (kept so 「匯出為 WRF」 gives it back exactly). */
  wrf?: unknown;
  /** Where it came from, in plain words. */
  source?: string;
}

export function isCustomRhythm(x: unknown): x is CustomRhythm {
  const r = x as CustomRhythm | null;
  return !!r && typeof r === 'object' && Number.isInteger(r.lengthTicks) && r.lengthTicks > 0 && r.lengthTicks % 3840 === 0 && Array.isArray(r.hits);
}

export interface Hit { tick: number; voice: DrumVoice; vel: number }

/** Small integer hash → 0..1, deterministic everywhere. */
function hash01(a: number, b: number, c: number): number {
  let h = Math.imul(a ^ 0x9e3779b1, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35) ^ Math.imul(c + 7, 0x27d4eb2f);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return (h >>> 0) / 4294967296;
}

/**
 * Fixed per-voice index for the deterministic hand-drift hash. It used to be
 * filled in the order voices were first played in a session, so the same groove
 * could drift differently depending on what was played before. Now it is fixed:
 * the order the base grooves introduce their voices (exactly the order the frozen
 * fingerprints were made in, so base grooves keep their timing), then any other
 * voice in first-use order.
 */
const VOICE_INDEX = new Map<string, number>();
function seedVoiceIndex() {
  for (const g of BASE_GROOVES) for (const v of g.variants) for (const voice of Object.keys(v.steps)) if (!VOICE_INDEX.has(voice)) VOICE_INDEX.set(voice, VOICE_INDEX.size + 1);
}

/**
 * Concrete hits of one pattern cycle, ticks in [0, lengthTicks).
 * Deterministic: same settings → same hits.
 */
export function expandGroove(preset: GroovePreset, s: Pick<GrooveSettings, 'variant' | 'swing' | 'density' | 'dynamics'>): { lengthTicks: number; hits: Hit[] } {
  const v = preset.variants[Math.max(0, Math.min(preset.variants.length - 1, s.variant))];
  const lengthTicks = preset.bars * 3840;
  const swing = Math.max(0, Math.min(0.6, s.swing ?? preset.swing));
  const g = preset.swingGrid;
  const hits: Hit[] = [];
  const threshold = (1 - Math.max(0, Math.min(1, s.density))) * 0.6; // density 1 keeps everything
  const dyn = Math.max(0, Math.min(1, s.dynamics));
  for (const [voice, str] of Object.entries(v.steps) as Array<[DrumVoice, string]>) {
    if (!VOICE_INDEX.size) seedVoiceIndex();
    if (!VOICE_INDEX.has(voice)) VOICE_INDEX.set(voice, VOICE_INDEX.size + 1);
    const vi = VOICE_INDEX.get(voice)!;
    const steps = str.length;
    const stepTicks = lengthTicks / steps;
    for (let i = 0; i < steps; i++) {
      const ch = str[i];
      if (ch < '1' || ch > '9') continue;
      let vel = Number(ch) / 9;
      if (vel < threshold) continue;
      // dynamics: 0.5 neutral; push velocities toward/away from 0.6
      const k = (dyn - 0.5) * 2; // -1..1
      vel = Math.max(0.05, Math.min(1, 0.6 + (vel - 0.6) * (1 + k * 0.9)));
      let tick = i * stepTicks;
      // swing: every odd subdivision of the swing grid moves later
      if (swing > 0 && Math.round(tick / g) % 2 === 1 && Math.abs(tick % g) < 1e-6) tick += swing * g;
      tick += preset.offsets?.[voice] ?? 0;
      if (preset.micro?.length) {
        const k = i * stepTicks / 240;
        if (Math.abs(k - Math.round(k)) < 1e-6) tick += preset.micro[Math.round(k) % preset.micro.length];
      }
      if (preset.humanize) tick += Math.round((hash01(i, vi, preset.id.length) * 2 - 1) * preset.humanize);
      tick = Math.max(0, Math.min(lengthTicks - 1, Math.round(tick)));
      hits.push({ tick, voice, vel: Math.round(vel * 1000) / 1000 });
    }
  }
  hits.sort((a, b) => a.tick - b.tick || a.voice.localeCompare(b.voice));
  return { lengthTicks, hits };
}

/**
 * Hits whose absolute clip tick lies in [a, b). The pattern phase is locked to
 * the clip's bar grid (tick 0 = pattern start), so drums always agree with the
 * bar lines the melody is drawn on. A loop that ends mid-bar simply cuts the
 * pattern at the loop end; the next pass resumes at the loop start's phase.
 */
export function hitsInRange(exp: { lengthTicks: number; hits: Hit[] }, a: number, b: number): Array<Hit & { at: number }> {
  const out: Array<Hit & { at: number }> = [];
  if (b <= a) return out;
  const L = exp.lengthTicks;
  for (let base = Math.floor(a / L) * L; base < b; base += L) {
    for (const h of exp.hits) {
      const at = base + h.tick;
      if (at >= a && at < b) out.push({ ...h, at });
    }
  }
  return out;
}

/** What a groove setting plays: your own rhythm exactly, or the preset expanded with its controls. */
export function expandSettings(s: Pick<GrooveSettings, 'preset' | 'variant' | 'swing' | 'density' | 'dynamics' | 'rhythm'>): { lengthTicks: number; hits: Hit[] } | null {
  if (s.rhythm && isCustomRhythm(s.rhythm)) return { lengthTicks: s.rhythm.lengthTicks, hits: s.rhythm.hits };
  const preset = grooveById(s.preset);
  return preset ? expandGroove(preset, s) : null;
}

export const DEFAULT_GROOVE: GrooveSettings = { preset: 'velvet', variant: 0, swing: null, density: 1, dynamics: 0.5 };

export type MetronomeSound = 'click' | 'wood' | 'heart' | 'snap' | 'visual';
export const METRONOME_SOUNDS: Array<{ id: MetronomeSound; name: string }> = [
  { id: 'click', name: '電子' },
  { id: 'wood', name: '木魚' },
  { id: 'heart', name: '心跳' },
  { id: 'snap', name: '彈指' },
  { id: 'visual', name: '只看' },
];
