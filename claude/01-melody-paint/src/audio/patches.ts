import { EXT, type Patch, type PortablePatch } from '../domain/types';
import { RECIPE_ENGINE, type Recipe } from './recipe';
import { LIB01_TIMBRES } from '../library/timbres-lib01';

export interface Timbre {
  id: string;
  name: string;
  /** What it sounds like, in plain words (shown on demand). */
  feel: string;
  portable: PortablePatch;
  recipe: Recipe;
}

const P = (partials: Array<[number, number]>, attackSec: number, decaySec: number, sustain: number, releaseSec: number, gain: number): PortablePatch => ({
  partials: partials.map(([ratio, amplitude]) => ({ ratio, amplitude })),
  attackSec, decaySec, sustain, releaseSec, gain,
});

/**
 * The house timbres. Gains were calibrated by rendering the same phrase through
 * every patch and matching RMS (see docs/TEST-REPORT.md, "loudness").
 */
const BASE_TIMBRES: Timbre[] = [
  {
    id: 'amber', name: '琥珀琴', feel: '溫和、有彈性的電鋼琴感，越用力越亮。',
    portable: P([[1, 0.6], [2, 0.22], [3, 0.08], [4, 0.04]], 0.005, 1.2, 0.32, 0.4, 0.36),
    recipe: {
      engine: RECIPE_ENGINE, gm: 4,
      layers: [
        { kind: 'partials', partials: [{ ratio: 1, amplitude: 0.7 }, { ratio: 2, amplitude: 0.16 }, { ratio: 4, amplitude: 0.04 }], gain: 0.55 },
        { kind: 'fm', ratio: 1, index: 2.4, indexSustain: 0.3, indexDecay: 0.8, gain: 0.38 },
        { kind: 'partials', partials: [{ ratio: 7.02, amplitude: 1, decay: 0.09 }], gain: 0.05 },
      ],
      env: { a: 0.004, d: 1.6, s: 0.34, r: 0.45 },
      filter: { type: 'lowpass', base: 7, q: 0.6, env: 2.2, envDecay: 0.45, keytrack: 1 },
      velToBright: 0.6, space: 0.18, gain: 0.57,
    },
  },
  {
    id: 'wood', name: '溫木', feel: '乾淨溫暖的敲擊，短而圓。',
    portable: P([[1, 0.75], [4, 0.15], [9.9, 0.05]], 0.002, 0.5, 0.02, 0.22, 0.46),
    recipe: {
      engine: RECIPE_ENGINE, gm: 12,
      layers: [
        { kind: 'partials', partials: [{ ratio: 1, amplitude: 0.85 }, { ratio: 4, amplitude: 0.22, decay: 0.09 }, { ratio: 9.9, amplitude: 0.08, decay: 0.03 }], gain: 0.8 },
        { kind: 'noise', filter: 'bandpass', freqRatio: 3, q: 2.2, gain: 0.22, decay: 0.018 },
      ],
      env: { a: 0.002, d: 0.6, s: 0, r: 0.25 },
      filter: { type: 'lowpass', base: 6, q: 0.7, env: 3, envDecay: 0.12, keytrack: 1 },
      velToBright: 0.5, space: 0.14, gain: 0.68,
    },
  },
  {
    id: 'glass', name: '玻璃微光', feel: '清透的鐘聲，帶細小的金屬泛音。',
    portable: P([[1, 0.55], [2.76, 0.22], [5.4, 0.1], [8.93, 0.05]], 0.002, 1.8, 0, 0.7, 0.36),
    recipe: {
      engine: RECIPE_ENGINE, gm: 14,
      layers: [
        { kind: 'partials', partials: [{ ratio: 1, amplitude: 0.55 }, { ratio: 2.76, amplitude: 0.25, decay: 0.9 }, { ratio: 5.4, amplitude: 0.12, decay: 0.4 }, { ratio: 8.93, amplitude: 0.06, decay: 0.18 }], gain: 0.8 },
        { kind: 'fm', ratio: 3.5, index: 0.7, indexSustain: 0, indexDecay: 0.3, gain: 0.16 },
      ],
      env: { a: 0.002, d: 2.4, s: 0, r: 0.9 },
      space: 0.32, gain: 0.52,
    },
  },
  {
    id: 'mist', name: '月霧', feel: '緩慢浮現、有空氣感的長音。',
    portable: P([[1, 0.45], [2, 0.2], [3, 0.12], [4, 0.07], [5, 0.04]], 0.8, 1.2, 0.8, 1.5, 0.62),
    recipe: {
      engine: RECIPE_ENGINE, gm: 89,
      layers: [
        { kind: 'wave', wave: 'sawtooth', detune: -9, gain: 0.3 },
        { kind: 'wave', wave: 'sawtooth', detune: 8, gain: 0.3 },
        { kind: 'wave', wave: 'triangle', ratio: 2, detune: 3, gain: 0.18 },
      ],
      env: { a: 0.9, d: 1.5, s: 0.8, r: 1.6 },
      filter: { type: 'lowpass', base: 2.4, q: 0.9, env: 0.7, envDecay: 1.4, keytrack: 0.6 },
      vibrato: { rate: 4.6, depth: 6, delay: 0.6 },
      space: 0.5, gain: 1.2,
    },
  },
  {
    id: 'whisper', name: '低語', feel: '貼近耳邊的氣聲，細細顫動，適合滑音。',
    portable: P([[1, 0.8], [2, 0.12], [3, 0.04]], 0.07, 0.3, 0.82, 0.32, 0.29),
    recipe: {
      engine: RECIPE_ENGINE, gm: 75,
      layers: [
        { kind: 'partials', partials: [{ ratio: 1, amplitude: 0.85 }, { ratio: 2, amplitude: 0.1 }, { ratio: 3, amplitude: 0.03 }], gain: 0.62 },
        { kind: 'noise', filter: 'bandpass', freqRatio: 1, q: 9, gain: 0.9 },
        { kind: 'noise', filter: 'highpass', freqRatio: 5, q: 0.5, gain: 0.05 },
      ],
      env: { a: 0.08, d: 0.3, s: 0.85, r: 0.35 },
      vibrato: { rate: 5.2, depth: 14, delay: 0.25 },
      space: 0.28, gain: 0.63,
    },
  },
  {
    id: 'breath', name: '竹息', feel: '有氣息的木管感，乾淨而持續。',
    portable: P([[1, 0.84], [2, 0.1], [3, 0.05]], 0.05, 0.2, 0.8, 0.22, 0.29),
    recipe: {
      engine: RECIPE_ENGINE, gm: 73,
      layers: [
        { kind: 'partials', partials: [{ ratio: 1, amplitude: 0.88 }, { ratio: 2, amplitude: 0.14 }, { ratio: 3, amplitude: 0.06 }], gain: 0.8 },
        { kind: 'noise', filter: 'bandpass', freqRatio: 1, q: 3, gain: 0.16 },
        { kind: 'noise', filter: 'bandpass', freqRatio: 2, q: 1.5, gain: 0.08, decay: 0.06, floor: 0.2 },
      ],
      env: { a: 0.06, d: 0.2, s: 0.8, r: 0.25 },
      filter: { type: 'lowpass', base: 6, q: 0.5, keytrack: 1 },
      pitchEnv: { semis: -0.35, decay: 0.05 },
      vibrato: { rate: 5, depth: 9, delay: 0.35 },
      space: 0.25, gain: 0.49,
    },
  },
  {
    id: 'reed', name: '夢中簧', feel: '不存在的簧片樂器：搖晃的音高、鼻音般的共鳴。',
    portable: P([[1, 0.5], [3, 0.28], [5, 0.14], [7, 0.07]], 0.15, 0.5, 0.72, 0.55, 0.38),
    recipe: {
      engine: RECIPE_ENGINE, gm: 68,
      layers: [
        { kind: 'partials', partials: [{ ratio: 1, amplitude: 0.6 }, { ratio: 3, amplitude: 0.35 }, { ratio: 5, amplitude: 0.2 }, { ratio: 7, amplitude: 0.12 }, { ratio: 9, amplitude: 0.06 }], gain: 0.7, detune: -4 },
        { kind: 'partials', partials: [{ ratio: 1, amplitude: 0.5 }, { ratio: 2, amplitude: 0.3 }], gain: 0.25, detune: 6 },
        { kind: 'noise', filter: 'bandpass', freqRatio: 2, q: 3, gain: 0.12 },
      ],
      env: { a: 0.18, d: 0.5, s: 0.75, r: 0.6 },
      filter: { type: 'bandpass', base: 3, q: 1.4, env: 1.6, envDecay: 0.5, keytrack: 0.4 },
      pitchEnv: { semis: -0.7, decay: 0.12 },
      vibrato: { rate: 3.1, depth: 24, delay: 0.4 },
      space: 0.4, gain: 1.35,
    },
  },
  {
    id: 'metal', name: '黑色金屬', feel: '冷硬、不尋常的共鳴，尾音很長。',
    portable: P([[1, 0.45], [2.32, 0.25], [4.25, 0.15], [6.63, 0.08]], 0.003, 2.5, 0.08, 1.2, 0.34),
    recipe: {
      engine: RECIPE_ENGINE, gm: 11,
      layers: [
        { kind: 'partials', partials: [{ ratio: 1, amplitude: 0.45 }, { ratio: 2.32, amplitude: 0.3, decay: 1.6 }, { ratio: 4.25, amplitude: 0.2, decay: 0.9 }, { ratio: 6.63, amplitude: 0.12, decay: 0.5 }, { ratio: 9.38, amplitude: 0.06, decay: 0.25 }], gain: 0.7 },
        { kind: 'fm', ratio: 1.414, index: 3, indexSustain: 0.2, indexDecay: 1.2, gain: 0.3 },
      ],
      env: { a: 0.003, d: 3, s: 0.1, r: 1.4 },
      filter: { type: 'lowpass', base: 10, q: 1.1, keytrack: 1 },
      drive: 0.35, space: 0.35, gain: 0.31,
    },
  },
  {
    id: 'gummy', name: '橡皮糖', feel: '彈跳、會變形的電子音。',
    portable: P([[1, 0.5], [2, 0.08], [3, 0.2], [5, 0.1], [7, 0.05]], 0.005, 0.3, 0.45, 0.2, 0.57),
    recipe: {
      engine: RECIPE_ENGINE, gm: 81,
      layers: [
        { kind: 'wave', wave: 'square', gain: 0.42 },
        { kind: 'wave', wave: 'sawtooth', detune: 7, gain: 0.25 },
      ],
      env: { a: 0.005, d: 0.35, s: 0.45, r: 0.2 },
      filter: { type: 'lowpass', base: 1.4, q: 6, env: 7, envDecay: 0.18, keytrack: 0.7 },
      pitchEnv: { semis: 4, decay: 0.05 },
      drive: 0.45, space: 0.1, gain: 0.35,
    },
  },
  {
    id: 'paper', name: '紙上顆粒', feel: '短促、粗糙的摩擦聲，像鉛筆刮過紙。',
    portable: P([[1, 0.5], [3.1, 0.23], [5.7, 0.15], [11.3, 0.09]], 0.002, 0.22, 0, 0.08, 1),
    recipe: {
      engine: RECIPE_ENGINE, gm: 115,
      layers: [
        { kind: 'noise', filter: 'bandpass', freqRatio: 1, q: 16, gain: 6 },
        { kind: 'noise', filter: 'highpass', freqRatio: 6, q: 0.7, gain: 0.12, decay: 0.03 },
        { kind: 'partials', partials: [{ ratio: 1, amplitude: 0.3 }], gain: 0.3 },
      ],
      env: { a: 0.002, d: 0.2, s: 0, r: 0.08 },
      space: 0.2, gain: 3.1,
    },
  },
  {
    id: 'deep', name: '深海', feel: '低沉有重量，但每個音都清楚。',
    portable: P([[1, 0.64], [2, 0.22], [3, 0.09], [4, 0.04]], 0.02, 0.7, 0.65, 0.45, 0.33),
    recipe: {
      engine: RECIPE_ENGINE, gm: 38,
      layers: [
        { kind: 'partials', partials: [{ ratio: 1, amplitude: 0.8 }, { ratio: 2, amplitude: 0.3 }, { ratio: 3, amplitude: 0.12 }, { ratio: 5, amplitude: 0.05 }], gain: 0.75 },
        { kind: 'wave', wave: 'sawtooth', gain: 0.12 },
      ],
      env: { a: 0.02, d: 0.8, s: 0.7, r: 0.5 },
      filter: { type: 'lowpass', base: 3, q: 1.2, env: 2, envDecay: 0.6, keytrack: 0.4 },
      drive: 0.2, space: 0.2, gain: 0.29,
    },
  },
];

/** Base timbres (unchanged) + Library Expansion Vol. 01 (see library/timbres-lib01.ts). */
export const TIMBRES: Timbre[] = [...BASE_TIMBRES, ...LIB01_TIMBRES];
export { BASE_TIMBRES };

/**
 * Voices made for chords (02 CHORD PALETTE). Kept out of `TIMBRES` so 01's
 * timbre list is unchanged, but resolvable everywhere (a work made in 02 opens
 * in 01 with its rich sound).
 */
export const HARMONY_TIMBRES: Timbre[] = [
  {
    id: 'felt', name: '氈毯琴', feel: '蓋著毛氈的鋼琴：柔軟、圓潤，和弦疊起來不刺耳。',
    portable: P([[1, 0.62], [2, 0.24], [3, 0.08], [4, 0.04]], 0.006, 2.0, 0.2, 0.6, 0.34),
    recipe: {
      engine: RECIPE_ENGINE, gm: 0,
      layers: [
        { kind: 'partials', partials: [{ ratio: 1, amplitude: 0.72 }, { ratio: 2, amplitude: 0.22, decay: 1.4 }, { ratio: 3, amplitude: 0.07, decay: 0.7 }, { ratio: 4.01, amplitude: 0.03, decay: 0.35 }], gain: 0.78 },
        { kind: 'partials', partials: [{ ratio: 1, amplitude: 1 }], gain: 0.16, detune: 4 },
        { kind: 'noise', filter: 'bandpass', freqRatio: 2, q: 1.5, gain: 0.05, decay: 0.03 },
      ],
      env: { a: 0.006, d: 2.6, s: 0.16, r: 0.65 },
      filter: { type: 'lowpass', base: 4, q: 0.5, env: 2, envDecay: 0.5, keytrack: 1 },
      velToBright: 0.5, space: 0.26, gain: 0.5,
    },
  },
  {
    id: 'velvet', name: '絲絨', feel: '溫暖的持續音，像一層柔軟的布鋪在下面。',
    portable: P([[1, 0.6], [2, 0.22], [3, 0.1], [4, 0.05]], 0.35, 1.0, 0.75, 1.1, 0.4),
    recipe: {
      engine: RECIPE_ENGINE, gm: 89,
      layers: [
        { kind: 'wave', wave: 'triangle', detune: -6, gain: 0.42 },
        { kind: 'wave', wave: 'triangle', detune: 6, gain: 0.42 },
        { kind: 'wave', wave: 'sawtooth', ratio: 1, detune: 2, gain: 0.08 },
      ],
      env: { a: 0.35, d: 1.2, s: 0.78, r: 1.2 },
      filter: { type: 'lowpass', base: 3, q: 0.7, env: 0.6, envDecay: 1.2, keytrack: 0.7 },
      vibrato: { rate: 4.2, depth: 3, delay: 0.8 },
      space: 0.42, gain: 0.73,
    },
  },
  {
    id: 'roundbass', name: '圓木低音', feel: '圓潤有重量的低音，不搶上面的聲音。',
    portable: P([[1, 0.78], [2, 0.16], [3, 0.05]], 0.012, 0.9, 0.55, 0.3, 0.42),
    recipe: {
      engine: RECIPE_ENGINE, gm: 33,
      layers: [
        { kind: 'partials', partials: [{ ratio: 1, amplitude: 0.85 }, { ratio: 2, amplitude: 0.2, decay: 0.5 }, { ratio: 3, amplitude: 0.06, decay: 0.2 }], gain: 0.85 },
        { kind: 'wave', wave: 'triangle', gain: 0.18 },
        { kind: 'noise', filter: 'lowpass', freqRatio: 4, q: 0.7, gain: 0.04, decay: 0.02 },
      ],
      env: { a: 0.01, d: 1.0, s: 0.58, r: 0.32 },
      filter: { type: 'lowpass', base: 2.6, q: 0.8, env: 1.6, envDecay: 0.25, keytrack: 0.3 },
      drive: 0.08, space: 0.1, gain: 0.48,
    },
  },
  {
    id: 'lantern', name: '紙燈籠', feel: '本軌自創：像風琴，又帶一點玻璃的亮光，在空氣裡輕輕晃。',
    portable: P([[1, 0.5], [2, 0.26], [3, 0.12], [4, 0.08], [6, 0.04]], 0.04, 0.8, 0.7, 0.5, 0.3),
    recipe: {
      engine: RECIPE_ENGINE, gm: 16,
      layers: [
        { kind: 'partials', partials: [{ ratio: 1, amplitude: 0.6 }, { ratio: 2, amplitude: 0.3 }, { ratio: 3, amplitude: 0.14 }, { ratio: 4, amplitude: 0.08 }, { ratio: 6, amplitude: 0.04 }], gain: 0.62 },
        { kind: 'partials', partials: [{ ratio: 5.4, amplitude: 1, decay: 0.5 }], gain: 0.05 },
        { kind: 'noise', filter: 'bandpass', freqRatio: 1, q: 6, gain: 0.12 },
      ],
      env: { a: 0.04, d: 0.9, s: 0.72, r: 0.55 },
      filter: { type: 'lowpass', base: 5, q: 0.6, keytrack: 0.8 },
      vibrato: { rate: 5.6, depth: 4, delay: 0.3 },
      space: 0.34, gain: 0.74,
    },
  },
];

export const DEFAULT_TIMBRE = 'amber';
export const timbreById = (id: string): Timbre | undefined => TIMBRES.find((t) => t.id === id) ?? HARMONY_TIMBRES.find((t) => t.id === id);

/** Patch object for a house timbre (portable + rich extension). */
export function patchFromTimbre(t: Timbre, id = `cw-${t.id}`): Patch {
  return {
    id,
    name: t.name,
    portable: structuredClone(t.portable),
    extensions: { [EXT]: { timbre: t.id, recipe: structuredClone(t.recipe) } },
  };
}

/** Rich recipe carried by a patch, if it is one this implementation understands. */
export function recipeOf(p: Patch): Recipe | null {
  const ext = p.extensions?.[EXT] as { recipe?: Recipe } | undefined;
  if (ext?.recipe && ext.recipe.engine === RECIPE_ENGINE && Array.isArray(ext.recipe.layers)) return ext.recipe;
  return null;
}

export function timbreIdOf(p: Patch): string | null {
  const ext = p.extensions?.[EXT] as { timbre?: string } | undefined;
  return ext?.timbre ?? null;
}
