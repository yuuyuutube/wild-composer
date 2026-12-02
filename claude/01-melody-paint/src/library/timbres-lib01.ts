/**
 * LIBRARY EXPANSION VOL. 01 — timbres (design notes: claude/docs/library-01/timbres.md).
 *
 * 33 original synthesised voices, designed from how real instruments make sound
 * (envelope, harmonic / inharmonic spectrum, fixed body resonances, breath and
 * hammer noise, brightness that follows velocity, vibrato that arrives late…).
 * They are named for what they resemble and never claim to be recordings.
 *
 * Rules kept here:
 * - The 15 pre-lib-01 timbres (patches.ts) are untouched; TIMBRE_META only
 *   describes them.
 * - New engine features used below (tremolo, filterLfo, body, layer shape,
 *   keyDecay) are optional recipe fields; absent = the old voice graph exactly
 *   (tests/library-timbres.test.ts).
 * - Gains: matched by rendering a reference phrase (mid register; bass voices
 *   two octaves lower) against the median of the base timbres. See the doc.
 */
import type { Timbre } from '../audio/patches';
import { RECIPE_ENGINE } from '../audio/recipe';
import type { PortablePatch } from '../domain/types';
import { LIB_VOLUME, type MaterialMeta } from './meta';

const P = (partials: Array<[number, number]>, attackSec: number, decaySec: number, sustain: number, releaseSec: number, gain: number): PortablePatch => ({
  partials: partials.map(([ratio, amplitude]) => ({ ratio, amplitude })),
  attackSec, decaySec, sustain, releaseSec, gain,
});
const E = RECIPE_ENGINE;

export const LIB01_TIMBRES: Timbre[] = [
  // ── piano ──
  {
    id: 'l1-bright-piano', name: '晴窗琴', feel: '明亮清楚的鋼琴感，下鍵有一點槌擊聲，高音收得比低音快。',
    portable: P([[1, 0.466], [2, 0.254], [3, 0.135], [4, 0.076], [5, 0.042], [6, 0.025]], 0.003, 2.6, 0.1, 0.45, 0.384),
    recipe: {
      engine: E, gm: 1,
      layers: [
        // slightly stretched partials (stiff string), upper ones die first
        { kind: 'partials', partials: [{ ratio: 1, amplitude: 0.62 }, { ratio: 2.002, amplitude: 0.34, decay: 2.6 }, { ratio: 3.006, amplitude: 0.2, decay: 1.6 }, { ratio: 4.012, amplitude: 0.12, decay: 1.1 }, { ratio: 5.02, amplitude: 0.07, decay: 0.7 }, { ratio: 6.03, amplitude: 0.05, decay: 0.45 }, { ratio: 8.05, amplitude: 0.025, decay: 0.25 }], gain: 0.7 },
        // second string of the unison, a few cents apart: slow beating
        { kind: 'partials', partials: [{ ratio: 1, amplitude: 0.6 }, { ratio: 2.002, amplitude: 0.2, decay: 1.8 }], gain: 0.22, detune: 3 },
        // hammer felt on string
        { kind: 'noise', filter: 'bandpass', freqRatio: 5, q: 0.9, gain: 0.16, decay: 0.022 },
      ],
      env: { a: 0.002, d: 3.4, s: 0.12, r: 0.42 },
      filter: { type: 'lowpass', base: 9, q: 0.5, env: 1.4, envDecay: 0.35, keytrack: 0.8 },
      body: [{ hz: 240, q: 0.9, db: 2 }],
      keyDecay: 0.5, velToBright: 0.7, space: 0.22, gain: 0.477,
    },
  },
  {
    id: 'l1-honky', name: '舊直立琴', feel: '走音一點點的老直立鋼琴，兩條弦互相搖晃，聲音帶木箱味。',
    portable: P([[1, 0.518], [2, 0.245], [3, 0.132], [4, 0.066], [5, 0.037]], 0.003, 2.0, 0.08, 0.35, 0.381),
    recipe: {
      engine: E, gm: 3,
      layers: [
        { kind: 'partials', partials: [{ ratio: 1, amplitude: 0.6 }, { ratio: 2.003, amplitude: 0.3, decay: 1.8 }, { ratio: 3.008, amplitude: 0.18, decay: 1.1 }, { ratio: 4.016, amplitude: 0.1, decay: 0.6 }, { ratio: 5.03, amplitude: 0.05, decay: 0.35 }], gain: 0.45, detune: -9 },
        { kind: 'partials', partials: [{ ratio: 1, amplitude: 0.6 }, { ratio: 2.003, amplitude: 0.3, decay: 1.8 }, { ratio: 3.008, amplitude: 0.18, decay: 1.1 }, { ratio: 4.016, amplitude: 0.1, decay: 0.6 }], gain: 0.45, detune: 10 },
        { kind: 'noise', filter: 'bandpass', freqRatio: 3, q: 1.2, gain: 0.22, decay: 0.03 },
      ],
      env: { a: 0.002, d: 2.4, s: 0.08, r: 0.32 },
      filter: { type: 'lowpass', base: 6, q: 0.6, env: 1.2, envDecay: 0.25, keytrack: 0.8 },
      body: [{ hz: 180, q: 1.4, db: 3 }, { hz: 900, q: 1.8, db: 2.5 }],
      keyDecay: 0.6, velToBright: 0.6, space: 0.16, gain: 0.692,
    },
  },
  // ── electric piano ──
  {
    id: 'l1-tine-ep', name: '鈴舌電琴', feel: '金屬簧舌的電鋼琴感：起音有一聲小鈴，之後是圓潤的長音，輕輕左右搖。',
    portable: P([[1, 0.7], [2, 0.12], [3, 0.04], [14, 0.02]], 0.003, 2.2, 0.25, 0.35, 0.307),
    recipe: {
      engine: E, gm: 4,
      layers: [
        { kind: 'partials', partials: [{ ratio: 1, amplitude: 0.75 }, { ratio: 2, amplitude: 0.1 }], gain: 0.5 },
        { kind: 'fm', ratio: 1, index: 1.5, indexSustain: 0.12, indexDecay: 0.5, gain: 0.32 },
        // the tine "ping": a high modulator that only lives for the attack
        { kind: 'fm', ratio: 14, index: 0.9, indexSustain: 0, indexDecay: 0.06, gain: 0.12 },
      ],
      env: { a: 0.002, d: 2.8, s: 0.24, r: 0.38 },
      filter: { type: 'lowpass', base: 8, q: 0.5, keytrack: 0.9 },
      tremolo: { rate: 4.6, depth: 0.32 },
      keyDecay: 0.4, velToBright: 0.7, space: 0.2, gain: 0.531,
    },
  },
  {
    id: 'l1-reed-ep', name: '簧片電琴', feel: '鋼片簧的電鋼琴感：帶鼻音，彈重時會「吠」一聲，聲音比較短。',
    portable: P([[1, 0.6], [2, 0.14], [3, 0.18], [5, 0.06]], 0.003, 1.4, 0.3, 0.25, 0.365),
    recipe: {
      engine: E, gm: 4,
      layers: [
        { kind: 'partials', partials: [{ ratio: 1, amplitude: 0.7 }, { ratio: 3, amplitude: 0.12 }, { ratio: 5, amplitude: 0.04 }], gain: 0.45 },
        // bark: index grows with velocity, dies fast
        { kind: 'fm', ratio: 1, index: 2.6, indexSustain: 0.15, indexDecay: 0.3, gain: 0.35 },
        { kind: 'fm', ratio: 3, index: 0.5, indexSustain: 0.1, indexDecay: 0.2, gain: 0.08 },
      ],
      env: { a: 0.003, d: 1.6, s: 0.3, r: 0.24 },
      filter: { type: 'lowpass', base: 6, q: 0.8, env: 1.5, envDecay: 0.2, keytrack: 0.9 },
      body: [{ hz: 1200, q: 1.6, db: 3.5 }],
      tremolo: { rate: 5.6, depth: 0.22 },
      keyDecay: 0.3, velToBright: 0.8, drive: 0.28, space: 0.16, gain: 0.352,
    },
  },
  // ── organ ──
  {
    id: 'l1-drawbar', name: '拉桿風琴', feel: '轉動喇叭的風琴感：持續不衰減，開頭一聲輕「喀」，聲音在空間裡打轉。',
    portable: P([[0.5, 0.228], [1, 0.326], [1.5, 0.196], [2, 0.13], [3, 0.078], [4, 0.039]], 0.005, 0.05, 1, 0.06, 0.465),
    recipe: {
      engine: E, gm: 17,
      layers: [
        // drawbars 16' 8' 5⅓' 4' 2⅔' 2' (sub, unison, fifth, octave, twelfth, fifteenth)
        { kind: 'partials', partials: [{ ratio: 0.5, amplitude: 0.42 }, { ratio: 1, amplitude: 0.55 }, { ratio: 1.5, amplitude: 0.34 }, { ratio: 2, amplitude: 0.2 }, { ratio: 3, amplitude: 0.1 }, { ratio: 4, amplitude: 0.08 }], gain: 0.6 },
        // percussion: a third harmonic that decays even while the key is held
        { kind: 'partials', partials: [{ ratio: 3, amplitude: 1, decay: 0.28 }], gain: 0.2 },
        // key click
        { kind: 'noise', filter: 'highpass', freqRatio: 8, q: 0.7, gain: 0.14, decay: 0.008 },
      ],
      env: { a: 0.004, d: 0.05, s: 1, r: 0.07 },
      tremolo: { rate: 6.4, depth: 0.2 },
      vibrato: { rate: 6.4, depth: 5, delay: 0 },
      drive: 0.22, space: 0.22, gain: 0.376,
    },
  },
  {
    id: 'l1-harmonium', name: '腳踏風琴', feel: '腳踩風箱的簧片風琴：起音慢半拍，聲音厚、帶一點空氣，輕輕起伏。',
    portable: P([[1, 0.39], [2, 0.234], [3, 0.156], [4, 0.101], [5, 0.07], [6, 0.046]], 0.06, 0.3, 0.88, 0.14, 0.477),
    recipe: {
      engine: E, gm: 20,
      layers: [
        // free reed: full series, close to 1/n
        { kind: 'partials', partials: [{ ratio: 1, amplitude: 0.5 }, { ratio: 2, amplitude: 0.32 }, { ratio: 3, amplitude: 0.24 }, { ratio: 4, amplitude: 0.17 }, { ratio: 5, amplitude: 0.13 }, { ratio: 6, amplitude: 0.1 }, { ratio: 7, amplitude: 0.07 }, { ratio: 8, amplitude: 0.05 }], gain: 0.45, detune: -4 },
        // a second rank a few cents sharp (celeste)
        { kind: 'partials', partials: [{ ratio: 1, amplitude: 0.5 }, { ratio: 2, amplitude: 0.3 }, { ratio: 3, amplitude: 0.2 }, { ratio: 4, amplitude: 0.12 }], gain: 0.3, detune: 5 },
        { kind: 'noise', filter: 'bandpass', freqRatio: 4, q: 1.5, gain: 0.05 },
      ],
      env: { a: 0.07, d: 0.3, s: 0.88, r: 0.14 },
      filter: { type: 'lowpass', base: 7, q: 0.5, keytrack: 0.8 },
      body: [{ hz: 800, q: 1.2, db: 2.5 }, { hz: 2500, q: 1.5, db: 2 }],
      // bellows: slow, shallow swell
      tremolo: { rate: 0.9, depth: 0.12 },
      space: 0.26, gain: 0.841,
    },
  },
  // ── bass ──
  {
    id: 'l1-upright-bass', name: '木身低音', feel: '撥奏的木頭低音提琴感：手指一「噗」，聲音圓而短，木箱共鳴。',
    portable: P([[1, 0.666], [2, 0.249], [3, 0.083]], 0.004, 1.2, 0.05, 0.16, 0.389),
    recipe: {
      engine: E, gm: 32,
      layers: [
        { kind: 'partials', partials: [{ ratio: 1, amplitude: 0.85 }, { ratio: 2, amplitude: 0.35, decay: 0.7 }, { ratio: 3, amplitude: 0.14, decay: 0.35 }, { ratio: 4, amplitude: 0.06, decay: 0.2 }], gain: 0.85 },
        // finger thump
        { kind: 'noise', filter: 'lowpass', freqRatio: 3, q: 0.8, gain: 0.3, decay: 0.035 },
      ],
      env: { a: 0.004, d: 1.6, s: 0.04, r: 0.16 },
      filter: { type: 'lowpass', base: 4, q: 0.7, env: 1.2, envDecay: 0.15, keytrack: 0.5 },
      // string pulled sharp for an instant
      pitchEnv: { semis: 0.25, decay: 0.03 },
      body: [{ hz: 110, q: 1.5, db: 4 }, { hz: 420, q: 1.6, db: 2 }],
      keyDecay: 0.3, velToBright: 0.5, space: 0.1, gain: 0.359,
    },
  },
  {
    id: 'l1-finger-bass', name: '指彈低音', feel: '指彈電貝斯感：穩定、有中頻的「咬勁」，用力時會微微低吼。',
    portable: P([[1, 0.546], [2, 0.234], [3, 0.125], [4, 0.062], [5, 0.031]], 0.005, 1.0, 0.45, 0.12, 0.43),
    recipe: {
      engine: E, gm: 33,
      layers: [
        { kind: 'partials', partials: [{ ratio: 1, amplitude: 0.8 }, { ratio: 2, amplitude: 0.36 }, { ratio: 3, amplitude: 0.2, decay: 1.2 }, { ratio: 4, amplitude: 0.1, decay: 0.6 }, { ratio: 5, amplitude: 0.06, decay: 0.3 }], gain: 0.6 },
        // growl that follows velocity (fm index)
        { kind: 'fm', ratio: 1, index: 1.3, indexSustain: 0.25, indexDecay: 0.25, gain: 0.25 },
        { kind: 'noise', filter: 'bandpass', freqRatio: 6, q: 1.4, gain: 0.08, decay: 0.012 },
      ],
      env: { a: 0.005, d: 1.2, s: 0.45, r: 0.12 },
      filter: { type: 'lowpass', base: 3, q: 1.4, env: 2, envDecay: 0.12, keytrack: 0.5 },
      body: [{ hz: 700, q: 1.3, db: 3 }],
      velToBright: 0.6, drive: 0.15, space: 0.08, gain: 0.335,
    },
  },
  {
    id: 'l1-filter-bass', name: '濾波低音', feel: '會「哇」一聲的電子低音：濾波器張開又合上，越用力越尖。',
    portable: P([[1, 0.461], [2, 0.23], [3, 0.153], [4, 0.092], [5, 0.061]], 0.003, 0.5, 0.55, 0.1, 0.525),
    recipe: {
      engine: E, gm: 39,
      layers: [
        { kind: 'wave', wave: 'sawtooth', gain: 0.45 },
        { kind: 'wave', wave: 'square', detune: -6, gain: 0.3 },
      ],
      env: { a: 0.003, d: 0.5, s: 0.6, r: 0.1 },
      filter: { type: 'lowpass', base: 1.2, q: 9, env: 6, envDecay: 0.22, keytrack: 0.6 },
      velToBright: 0.85, drive: 0.4, space: 0.06, gain: 0.315,
    },
  },
  // ── plucked strings ──
  {
    id: 'l1-nylon', name: '尼龍弦感', feel: '溫暖的尼龍弦撥奏：指尖撥下的柔軟起音，木箱共鳴，慢慢消失。',
    portable: P([[1, 0.487], [2, 0.243], [3, 0.146], [4, 0.081], [6, 0.04]], 0.002, 2.2, 0, 0.25, 0.406),
    recipe: {
      engine: E, gm: 24,
      layers: [
        // plucked about a fifth of the way along: the 5th harmonic is nearly missing
        { kind: 'partials', partials: [{ ratio: 1, amplitude: 0.7 }, { ratio: 2, amplitude: 0.38, decay: 2.2 }, { ratio: 3, amplitude: 0.24, decay: 1.4 }, { ratio: 4, amplitude: 0.13, decay: 0.9 }, { ratio: 5, amplitude: 0.015, decay: 0.6 }, { ratio: 6, amplitude: 0.07, decay: 0.45 }, { ratio: 7, amplitude: 0.04, decay: 0.3 }], gain: 0.75 },
        { kind: 'noise', filter: 'bandpass', freqRatio: 3, q: 1, gain: 0.12, decay: 0.012 },
      ],
      env: { a: 0.002, d: 3, s: 0, r: 0.25 },
      filter: { type: 'lowpass', base: 6, q: 0.5, env: 1.5, envDecay: 0.08, keytrack: 0.9 },
      pitchEnv: { semis: 0.12, decay: 0.03 },
      // guitar body: air mode and top plate
      body: [{ hz: 100, q: 1.6, db: 3 }, { hz: 210, q: 1.6, db: 3 }],
      keyDecay: 0.5, velToBright: 0.6, space: 0.2, gain: 0.474,
    },
  },
  {
    id: 'l1-harp', name: '豎琴感', feel: '純淨的撥弦，泛音少、餘韻長，鬆手後還會輕輕響一下。',
    portable: P([[1, 0.694], [2, 0.231], [3, 0.074]], 0.003, 3.0, 0, 1.0, 0.254),
    recipe: {
      engine: E, gm: 46,
      layers: [
        { kind: 'partials', partials: [{ ratio: 1, amplitude: 0.85 }, { ratio: 2, amplitude: 0.32, decay: 2.4 }, { ratio: 3, amplitude: 0.1, decay: 1.3 }, { ratio: 4, amplitude: 0.04, decay: 0.7 }], gain: 0.8 },
        { kind: 'noise', filter: 'bandpass', freqRatio: 2, q: 2, gain: 0.05, decay: 0.01 },
      ],
      env: { a: 0.003, d: 4, s: 0, r: 1.1 },
      filter: { type: 'lowpass', base: 7, q: 0.5, env: 1, envDecay: 0.05, keytrack: 1 },
      body: [{ hz: 300, q: 0.8, db: 2 }],
      keyDecay: 0.6, velToBright: 0.4, space: 0.36, gain: 0.337,
    },
  },
  {
    id: 'l1-zither', name: '絲弦撥', feel: '用指甲撥的長琴感：清脆帶鼻音，撥下時音高先略高再落定。',
    portable: P([[1, 0.362], [2, 0.231], [3, 0.173], [4, 0.115], [5, 0.072], [6, 0.043]], 0.001, 1.6, 0, 0.3, 0.495),
    recipe: {
      engine: E, gm: 107,
      layers: [
        // plucked near the bridge: a flat, bright series whose top dies quickly
        { kind: 'partials', partials: [{ ratio: 1, amplitude: 0.6 }, { ratio: 2, amplitude: 0.42, decay: 1.6 }, { ratio: 3, amplitude: 0.34, decay: 0.9 }, { ratio: 4, amplitude: 0.24, decay: 0.55 }, { ratio: 5, amplitude: 0.16, decay: 0.35 }, { ratio: 6, amplitude: 0.1, decay: 0.22 }, { ratio: 8, amplitude: 0.06, decay: 0.12 }], gain: 0.62 },
        // pick click
        { kind: 'noise', filter: 'highpass', freqRatio: 6, q: 0.8, gain: 0.12, decay: 0.006 },
      ],
      env: { a: 0.001, d: 2.2, s: 0, r: 0.3 },
      pitchEnv: { semis: 0.28, decay: 0.07 },
      body: [{ hz: 1400, q: 2, db: 5 }, { hz: 350, q: 1.2, db: 2 }],
      keyDecay: 0.5, space: 0.3, gain: 0.627,
    },
  },
  // ── mallets ──
  {
    id: 'l1-marimba', name: '深木琴', feel: '下方有共鳴管的木琴感：低音飽滿有「嗡」的尾巴，高音短而乾。',
    portable: P([[1, 0.809], [3.93, 0.152], [10.3, 0.038]], 0.002, 1.2, 0, 0.3, 0.312),
    recipe: {
      engine: E, gm: 12,
      layers: [
        // bar tuned near 1 : 4 : 10, overtones die much faster than the fundamental
        { kind: 'partials', partials: [{ ratio: 1, amplitude: 0.85, decay: 1.4 }, { ratio: 3.93, amplitude: 0.2, decay: 0.18 }, { ratio: 10.3, amplitude: 0.05, decay: 0.04 }], gain: 0.75 },
        // resonator tube: the fundamental builds a little after the strike
        { kind: 'partials', partials: [{ ratio: 1, amplitude: 1 }], gain: 0.3, shape: { a: 0.02, d: 1.2, s: 0 } },
        // yarn mallet
        { kind: 'noise', filter: 'lowpass', freqRatio: 2, q: 0.7, gain: 0.12, decay: 0.012 },
      ],
      env: { a: 0.002, d: 1.8, s: 0, r: 0.3 },
      keyDecay: 0.8, velToBright: 0.4, space: 0.2, gain: 0.597,
    },
  },
  {
    id: 'l1-vibes', name: '搖光鐵琴', feel: '金屬琴片加上轉動的扇葉：長長的餘音一閃一閃地搖晃。',
    portable: P([[1, 0.8], [4, 0.14], [10, 0.04]], 0.002, 3.0, 0, 0.6, 0.252),
    recipe: {
      engine: E, gm: 11,
      layers: [
        { kind: 'partials', partials: [{ ratio: 1, amplitude: 0.85 }, { ratio: 4, amplitude: 0.2, decay: 1.1 }, { ratio: 10, amplitude: 0.06, decay: 0.2 }], gain: 0.75 },
        { kind: 'noise', filter: 'bandpass', freqRatio: 4, q: 2, gain: 0.05, decay: 0.008 },
      ],
      env: { a: 0.002, d: 4.5, s: 0, r: 0.6 },
      filter: { type: 'lowpass', base: 10, q: 0.5, keytrack: 1 },
      // the motor-driven discs over the resonators
      tremolo: { rate: 5.4, depth: 0.45 },
      keyDecay: 0.4, velToBright: 0.5, space: 0.3, gain: 0.581,
    },
  },
  // ── bowed strings ──
  {
    id: 'l1-ensemble', name: '弦樂群', feel: '一群人一起拉的弦樂：慢慢進來，溫暖、寬，帶一點松香摩擦聲。',
    portable: P([[1, 0.413], [2, 0.231], [3, 0.148], [4, 0.099], [5, 0.066], [6, 0.041]], 0.28, 0.6, 0.85, 0.7, 0.43),
    recipe: {
      engine: E, gm: 48,
      layers: [
        // several players, slightly out of tune with each other
        { kind: 'wave', wave: 'sawtooth', detune: -11, gain: 0.26 },
        { kind: 'wave', wave: 'sawtooth', detune: 2, gain: 0.26 },
        { kind: 'wave', wave: 'sawtooth', detune: 13, gain: 0.26 },
        // rosin: scratchy at the start, a little stays
        { kind: 'noise', filter: 'bandpass', freqRatio: 6, q: 0.8, gain: 0.06, decay: 0.25, floor: 0.3 },
      ],
      env: { a: 0.3, d: 0.6, s: 0.85, r: 0.7 },
      filter: { type: 'lowpass', base: 5, q: 0.5, env: 0.4, envDecay: 0.8, keytrack: 0.5 },
      body: [{ hz: 500, q: 1.2, db: 2.5 }, { hz: 2600, q: 1.4, db: 3 }],
      vibrato: { rate: 5.2, depth: 7, delay: 0.35 },
      velToBright: 0.5, space: 0.42, gain: 0.977,
    },
  },
  {
    id: 'l1-solo-string', name: '獨奏弦', feel: '一把弦樂器獨奏：弓一拉音色慢慢變亮，音高稍微滑上來，然後揉弦。',
    portable: P([[1, 0.44], [2, 0.24], [3, 0.16], [4, 0.096], [5, 0.064]], 0.09, 0.4, 0.9, 0.3, 0.416),
    recipe: {
      engine: E, gm: 40,
      layers: [
        { kind: 'partials', partials: [{ ratio: 1, amplitude: 0.7 }, { ratio: 2, amplitude: 0.3 }], gain: 0.38 },
        // upper harmonics bloom as the bow grips the string
        { kind: 'wave', wave: 'sawtooth', gain: 0.4, shape: { a: 0.12 } },
        { kind: 'noise', filter: 'bandpass', freqRatio: 3, q: 2, gain: 0.1, decay: 0.12, floor: 0.15 },
      ],
      env: { a: 0.09, d: 0.4, s: 0.9, r: 0.3 },
      filter: { type: 'lowpass', base: 7, q: 0.5, keytrack: 0.6 },
      pitchEnv: { semis: -0.25, decay: 0.1 },
      // violin-family body: air resonance, wood resonance, bridge hill
      body: [{ hz: 280, q: 2, db: 3 }, { hz: 520, q: 2, db: 2 }, { hz: 2800, q: 1.2, db: 5 }],
      vibrato: { rate: 5.8, depth: 16, delay: 0.25 },
      velToBright: 0.7, space: 0.3, gain: 0.485,
    },
  },
  {
    id: 'l1-pizz', name: '指撥弦', feel: '弦樂團用手指撥：短、圓、有木頭味，好幾把一起所以稍微散開。',
    portable: P([[1, 0.675], [2, 0.234], [3, 0.09]], 0.002, 0.6, 0, 0.15, 0.461),
    recipe: {
      engine: E, gm: 45,
      layers: [
        { kind: 'partials', partials: [{ ratio: 1, amplitude: 0.8 }, { ratio: 2, amplitude: 0.3, decay: 0.5 }, { ratio: 3, amplitude: 0.12, decay: 0.25 }, { ratio: 4, amplitude: 0.05, decay: 0.12 }], gain: 0.6 },
        { kind: 'partials', partials: [{ ratio: 1, amplitude: 0.8 }, { ratio: 2, amplitude: 0.25, decay: 0.4 }], gain: 0.3, detune: 8 },
        { kind: 'noise', filter: 'bandpass', freqRatio: 2, q: 1.4, gain: 0.14, decay: 0.015 },
      ],
      env: { a: 0.002, d: 0.9, s: 0, r: 0.15 },
      body: [{ hz: 280, q: 1.8, db: 3 }, { hz: 520, q: 1.8, db: 2 }],
      keyDecay: 0.7, velToBright: 0.3, space: 0.32, gain: 0.536,
    },
  },
  // ── woodwind ──
  {
    id: 'l1-clarinet', name: '木簧', feel: '低音區溫暖、帶空心感的單簧木管：奇數泛音為主，幾乎不揉音。',
    portable: P([[1, 0.469], [3, 0.268], [5, 0.147], [7, 0.08], [9, 0.033]], 0.045, 0.2, 0.85, 0.12, 0.437),
    recipe: {
      engine: E, gm: 71,
      layers: [
        // cylindrical bore closed at the reed: odd harmonics strong, even ones weak
        { kind: 'partials', partials: [{ ratio: 1, amplitude: 0.75 }, { ratio: 2, amplitude: 0.04 }, { ratio: 3, amplitude: 0.45 }, { ratio: 4, amplitude: 0.05 }, { ratio: 5, amplitude: 0.26 }, { ratio: 6, amplitude: 0.04 }, { ratio: 7, amplitude: 0.15 }, { ratio: 9, amplitude: 0.07 }], gain: 0.55 },
        // tongue on reed, then a thin steady breath
        { kind: 'noise', filter: 'bandpass', freqRatio: 3, q: 2, gain: 0.1, decay: 0.04, floor: 0.25 },
      ],
      env: { a: 0.045, d: 0.2, s: 0.86, r: 0.12 },
      filter: { type: 'lowpass', base: 6, q: 0.5, env: 0.8, envDecay: 0.2, keytrack: 0.6 },
      vibrato: { rate: 5, depth: 3, delay: 0.6 },
      velToBright: 0.6, space: 0.24, gain: 0.635,
    },
  },
  {
    id: 'l1-double-reed', name: '雙簧', feel: '細細的雙簧木管：鼻音明顯、穿透，帶一點抖動的揉音。',
    portable: P([[1, 0.269], [2, 0.239], [3, 0.191], [4, 0.143], [5, 0.095], [6, 0.059]], 0.035, 0.2, 0.85, 0.12, 0.549),
    recipe: {
      engine: E, gm: 68,
      layers: [
        // conical bore: the full series
        { kind: 'partials', partials: [{ ratio: 1, amplitude: 0.45 }, { ratio: 2, amplitude: 0.42 }, { ratio: 3, amplitude: 0.36 }, { ratio: 4, amplitude: 0.28 }, { ratio: 5, amplitude: 0.2 }, { ratio: 6, amplitude: 0.14 }, { ratio: 7, amplitude: 0.1 }, { ratio: 8, amplitude: 0.06 }], gain: 0.5 },
        { kind: 'fm', ratio: 2, index: 0.4, indexSustain: 0.5, indexDecay: 0.1, gain: 0.1 },
        { kind: 'noise', filter: 'bandpass', freqRatio: 4, q: 2.5, gain: 0.05, decay: 0.03, floor: 0.3 },
      ],
      env: { a: 0.035, d: 0.2, s: 0.86, r: 0.12 },
      filter: { type: 'lowpass', base: 10, q: 0.5, keytrack: 0.7 },
      pitchEnv: { semis: -0.15, decay: 0.04 },
      // fixed formants: the nasal colour stays put whatever the note
      body: [{ hz: 1100, q: 2.5, db: 7 }, { hz: 2900, q: 3, db: 4 }],
      vibrato: { rate: 5.4, depth: 9, delay: 0.3 },
      velToBright: 0.5, space: 0.24, gain: 0.547,
    },
  },
  // ── brass ──
  {
    id: 'l1-horn', name: '柔號角', feel: '圓潤的號角：音量慢慢鼓起，高泛音跟著長出來，聲音溫暖不刺。',
    portable: P([[1, 0.507], [2, 0.253], [3, 0.13], [4, 0.072], [5, 0.036]], 0.08, 0.5, 0.85, 0.3, 0.385),
    recipe: {
      engine: E, gm: 60,
      layers: [
        { kind: 'partials', partials: [{ ratio: 1, amplitude: 0.8 }, { ratio: 2, amplitude: 0.4 }], gain: 0.55 },
        // brass gets brighter as it gets louder: upper harmonics grow in late
        { kind: 'partials', partials: [{ ratio: 3, amplitude: 0.3 }, { ratio: 4, amplitude: 0.2 }, { ratio: 5, amplitude: 0.12 }, { ratio: 6, amplitude: 0.07 }, { ratio: 7, amplitude: 0.04 }], gain: 0.5, shape: { a: 0.16 } },
        { kind: 'noise', filter: 'bandpass', freqRatio: 2, q: 1.5, gain: 0.04, decay: 0.05 },
      ],
      env: { a: 0.08, d: 0.5, s: 0.85, r: 0.3 },
      filter: { type: 'lowpass', base: 3.5, q: 0.6, keytrack: 0.6 },
      // lips find the note from slightly below
      pitchEnv: { semis: -0.4, decay: 0.06 },
      body: [{ hz: 450, q: 1.4, db: 3 }],
      vibrato: { rate: 4.8, depth: 4, delay: 0.5 },
      velToBright: 0.8, space: 0.34, gain: 0.489,
    },
  },
  {
    id: 'l1-brass', name: '銅管齊奏', feel: '明亮有力的銅管齊奏：起音帶一聲「叭」，之後穩住，適合短而有力的句子。',
    portable: P([[1, 0.314], [2, 0.238], [3, 0.176], [4, 0.125], [5, 0.088], [6, 0.056]], 0.03, 0.3, 0.8, 0.2, 0.525),
    recipe: {
      engine: E, gm: 61,
      layers: [
        { kind: 'wave', wave: 'sawtooth', detune: -7, gain: 0.3 },
        { kind: 'wave', wave: 'sawtooth', detune: 8, gain: 0.3 },
        // the "blat": a bright upper band that flares at the attack and settles
        { kind: 'partials', partials: [{ ratio: 4, amplitude: 0.3 }, { ratio: 5, amplitude: 0.25 }, { ratio: 6, amplitude: 0.2 }, { ratio: 8, amplitude: 0.1 }], gain: 0.3, shape: { a: 0.03, d: 0.4, s: 0.4 } },
      ],
      env: { a: 0.03, d: 0.3, s: 0.8, r: 0.2 },
      filter: { type: 'lowpass', base: 2.2, q: 1.1, env: 2.5, envDecay: 0.35, keytrack: 0.7 },
      pitchEnv: { semis: -0.3, decay: 0.05 },
      body: [{ hz: 1200, q: 1.5, db: 4 }],
      velToBright: 0.9, drive: 0.22, space: 0.28, gain: 0.482,
    },
  },
  // ── synth lead ──
  {
    id: 'l1-soft-lead', name: '柔光主奏', feel: '像在唱歌的柔和電子主奏：圓圓的，音色慢慢呼吸，長音會揉起來。',
    portable: P([[1, 0.776], [2, 0.145], [3, 0.077]], 0.02, 0.3, 0.8, 0.25, 0.301),
    recipe: {
      engine: E, gm: 82,
      layers: [
        { kind: 'wave', wave: 'triangle', gain: 0.55 },
        { kind: 'partials', partials: [{ ratio: 1, amplitude: 0.6 }, { ratio: 2, amplitude: 0.2 }], gain: 0.3, detune: 6 },
        { kind: 'wave', wave: 'sawtooth', detune: -5, gain: 0.1 },
      ],
      env: { a: 0.02, d: 0.3, s: 0.8, r: 0.25 },
      filter: { type: 'lowpass', base: 3, q: 1.5, keytrack: 0.8 },
      filterLfo: { rate: 0.35, depth: 350 },
      vibrato: { rate: 5.5, depth: 12, delay: 0.3 },
      velToBright: 0.5, space: 0.3, gain: 0.644,
    },
  },
  {
    id: 'l1-chip', name: '像素方波', feel: '老遊戲機的方波主奏：乾、直接，起音一個小跳音，長音延遲後才顫動。',
    portable: P([[1, 0.6], [3, 0.2], [5, 0.12], [7, 0.08]], 0.001, 0.12, 0.7, 0.04, 0.456),
    recipe: {
      engine: E, gm: 80,
      layers: [
        { kind: 'wave', wave: 'square', gain: 0.4 },
        // a quiet square an octave up thins the pulse (narrower duty feel)
        { kind: 'wave', wave: 'square', ratio: 2, gain: 0.14 },
      ],
      env: { a: 0.001, d: 0.12, s: 0.7, r: 0.04 },
      pitchEnv: { semis: 12, decay: 0.012 },
      vibrato: { rate: 6, depth: 20, delay: 0.3 },
      space: 0.08, gain: 0.795,
    },
  },
  // ── synth pad ──
  {
    id: 'l1-choir', name: '遠方合唱', feel: '遠處一群人唱「啊」的電子合唱：母音的色彩固定不動，慢慢浮現。',
    portable: P([[1, 0.409], [2, 0.245], [3, 0.18], [4, 0.098], [5, 0.065]], 0.35, 0.8, 0.85, 0.9, 0.426),
    recipe: {
      engine: E, gm: 52,
      layers: [
        { kind: 'wave', wave: 'sawtooth', detune: -8, gain: 0.24 },
        { kind: 'wave', wave: 'sawtooth', detune: 7, gain: 0.24 },
        { kind: 'partials', partials: [{ ratio: 1, amplitude: 0.7 }, { ratio: 2, amplitude: 0.2 }], gain: 0.3, detune: -2 },
        { kind: 'noise', filter: 'bandpass', freqRatio: 4, q: 1.5, gain: 0.04 },
      ],
      env: { a: 0.35, d: 0.8, s: 0.85, r: 0.9 },
      filter: { type: 'lowpass', base: 5, q: 0.4, keytrack: 0.3 },
      // vowel "ah": three fixed formants
      body: [{ hz: 750, q: 4, db: 9 }, { hz: 1200, q: 5, db: 7 }, { hz: 2600, q: 6, db: 5 }],
      vibrato: { rate: 5, depth: 10, delay: 0.4 },
      space: 0.5, gain: 0.962,
    },
  },
  {
    id: 'l1-sweep-pad', name: '流光鋪底', feel: '寬闊的電子鋪底，亮度像潮水一樣慢慢來回。',
    portable: P([[1, 0.5], [2, 0.25], [3, 0.15], [4, 0.08]], 0.6, 1.5, 0.8, 1.8, 0.422),
    recipe: {
      engine: E, gm: 95,
      layers: [
        { kind: 'wave', wave: 'sawtooth', detune: -12, gain: 0.3 },
        { kind: 'wave', wave: 'sawtooth', detune: 11, gain: 0.3 },
        { kind: 'wave', wave: 'square', ratio: 0.5, detune: 3, gain: 0.14 },
      ],
      env: { a: 0.6, d: 1.5, s: 0.8, r: 1.8 },
      filter: { type: 'lowpass', base: 1.6, q: 3, keytrack: 0.5 },
      filterLfo: { rate: 0.13, depth: 1400 },
      space: 0.55, gain: 1.16,
    },
  },
  // ── pluck ──
  {
    id: 'l1-drop-pluck', name: '水滴撥', feel: '短短的電子撥奏，像水滴落下：一下很亮，馬上變暗。',
    portable: P([[1, 0.582], [2, 0.242], [3, 0.116], [4, 0.058]], 0.001, 0.4, 0, 0.18, 0.615),
    recipe: {
      engine: E, gm: 98,
      layers: [
        { kind: 'wave', wave: 'sawtooth', gain: 0.4 },
        { kind: 'wave', wave: 'triangle', ratio: 2, detune: 4, gain: 0.25 },
      ],
      env: { a: 0.001, d: 0.45, s: 0, r: 0.2 },
      filter: { type: 'lowpass', base: 1.2, q: 5, env: 9, envDecay: 0.12, keytrack: 0.8 },
      pitchEnv: { semis: 0.6, decay: 0.02 },
      keyDecay: 0.3, velToBright: 0.6, space: 0.32, gain: 1.52,
    },
  },
  {
    id: 'l1-muted-pluck', name: '悶音撥', feel: '用手掌壓住弦的悶音撥奏：很短、很乾、有顆粒，適合節奏。',
    portable: P([[1, 0.666], [2, 0.238], [3, 0.095]], 0.001, 0.2, 0, 0.06, 0.786),
    recipe: {
      engine: E, gm: 28,
      layers: [
        { kind: 'partials', partials: [{ ratio: 1, amplitude: 0.8, decay: 0.3 }, { ratio: 2, amplitude: 0.35, decay: 0.12 }, { ratio: 3, amplitude: 0.18, decay: 0.07 }, { ratio: 4, amplitude: 0.08, decay: 0.04 }], gain: 0.75 },
        { kind: 'noise', filter: 'bandpass', freqRatio: 2, q: 1.2, gain: 0.2, decay: 0.02 },
      ],
      env: { a: 0.001, d: 0.28, s: 0, r: 0.06 },
      filter: { type: 'lowpass', base: 4, q: 1, env: 1.5, envDecay: 0.05, keytrack: 0.8 },
      body: [{ hz: 150, q: 1.4, db: 3 }],
      velToBright: 0.5, space: 0.12, gain: 1.571,
    },
  },
  // ── pitched percussion ──
  {
    id: 'l1-kalimba', name: '拇指琴感', feel: '拇指撥金屬片的小琴：起音有一聲高高的「叮」，主音溫和、會漸漸消失。',
    portable: P([[1, 0.85], [6.27, 0.14]], 0.001, 1.8, 0, 0.4, 0.268),
    recipe: {
      engine: E, gm: 108,
      layers: [
        // a tine clamped at one end: overtones at about 6.3× and 17.5×
        { kind: 'partials', partials: [{ ratio: 1, amplitude: 0.85, decay: 2.2 }, { ratio: 6.27, amplitude: 0.25, decay: 0.12 }, { ratio: 17.55, amplitude: 0.06, decay: 0.03 }], gain: 0.8 },
        { kind: 'noise', filter: 'lowpass', freqRatio: 2, q: 0.8, gain: 0.08, decay: 0.01 },
      ],
      env: { a: 0.001, d: 2.4, s: 0, r: 0.5 },
      body: [{ hz: 220, q: 1.4, db: 3 }],
      keyDecay: 0.5, velToBright: 0.3, space: 0.26, gain: 0.571,
    },
  },
  {
    id: 'l1-steel-pan', name: '鋼鼓感', feel: '油桶做的鋼鼓感：敲下去後高八度的聲音會「綻開」，明亮又圓。',
    portable: P([[1, 0.546], [2, 0.273], [3, 0.117], [4, 0.062]], 0.001, 1.4, 0, 0.35, 0.39),
    recipe: {
      engine: E, gm: 114,
      layers: [
        { kind: 'partials', partials: [{ ratio: 1, amplitude: 0.8, decay: 1.6 }, { ratio: 3, amplitude: 0.18, decay: 0.3 }, { ratio: 4, amplitude: 0.1, decay: 0.2 }], gain: 0.7 },
        // the tuned octave blooms just after the strike, then fades
        { kind: 'partials', partials: [{ ratio: 2, amplitude: 1 }], gain: 0.3, shape: { a: 0.018, d: 0.7, s: 0.2 } },
        { kind: 'noise', filter: 'bandpass', freqRatio: 3, q: 1.5, gain: 0.08, decay: 0.01 },
      ],
      env: { a: 0.001, d: 1.8, s: 0, r: 0.4 },
      filter: { type: 'lowpass', base: 9, q: 0.6, keytrack: 1 },
      keyDecay: 0.4, velToBright: 0.6, space: 0.3, gain: 0.819,
    },
  },
  // ── ambient texture ──
  {
    id: 'l1-bowl', name: '頌缽', feel: '被摩擦的金屬缽：聲音緩緩升起，幾個不和諧的泛音一起慢慢「哇哇」地搏動。',
    portable: P([[1, 0.6], [2.71, 0.25], [5.15, 0.1], [8.17, 0.04]], 0.6, 5, 0.3, 2.5, 0.346),
    recipe: {
      engine: E, gm: 14,
      layers: [
        // bowl modes (inharmonic); every mode is a near-degenerate pair → slow beating
        { kind: 'partials', partials: [{ ratio: 1, amplitude: 0.6 }, { ratio: 2.71, amplitude: 0.28, decay: 6 }, { ratio: 5.15, amplitude: 0.12, decay: 3 }, { ratio: 8.17, amplitude: 0.05, decay: 1.5 }], gain: 0.45, detune: -4 },
        { kind: 'partials', partials: [{ ratio: 1, amplitude: 0.6 }, { ratio: 2.71, amplitude: 0.28, decay: 6 }, { ratio: 5.15, amplitude: 0.12, decay: 3 }], gain: 0.45, detune: 4 },
        { kind: 'noise', filter: 'bandpass', freqRatio: 2.71, q: 12, gain: 0.12 },
      ],
      env: { a: 0.6, d: 6, s: 0.3, r: 2.8 },
      space: 0.5, gain: 1.022,
    },
  },
  {
    id: 'l1-tape', name: '舊磁帶', feel: '放了很多次的錄音帶：音高慢慢飄，高音被磨掉，底下有細細的嘶聲。',
    portable: P([[1, 0.666], [2, 0.238], [3, 0.095]], 0.02, 1.6, 0.5, 0.7, 0.279),
    recipe: {
      engine: E, gm: 4,
      layers: [
        { kind: 'partials', partials: [{ ratio: 1, amplitude: 0.7 }, { ratio: 2, amplitude: 0.26, decay: 1.4 }, { ratio: 3, amplitude: 0.12, decay: 0.7 }, { ratio: 5, amplitude: 0.04, decay: 0.3 }], gain: 0.7 },
        { kind: 'fm', ratio: 1, index: 0.8, indexSustain: 0.2, indexDecay: 0.6, gain: 0.2 },
        // hiss (tracks the note only loosely: high and wide)
        { kind: 'noise', filter: 'highpass', freqRatio: 12, q: 0.5, gain: 0.04 },
      ],
      env: { a: 0.02, d: 1.8, s: 0.5, r: 0.8 },
      filter: { type: 'lowpass', base: 3, q: 0.4, keytrack: 0.6 },
      // wow (slow pitch drift) and a slow wobble of the worn-out top end
      vibrato: { rate: 0.7, depth: 14, delay: 0 },
      filterLfo: { rate: 0.5, depth: 250 },
      drive: 0.3, space: 0.3, gain: 0.259,
    },
  },
  // ── experimental ──
  {
    id: 'l1-bottle', name: '空瓶', feel: '對著瓶口吹氣：幾乎是純音，大量的風聲被瓶子濾成音高，氣息一起一伏。',
    portable: P([[1, 0.9], [2, 0.05]], 0.12, 0.3, 0.8, 0.2, 0.281),
    recipe: {
      engine: E, gm: 76,
      layers: [
        // Helmholtz resonator: close to a sine
        { kind: 'partials', partials: [{ ratio: 1, amplitude: 0.9 }, { ratio: 2, amplitude: 0.05 }], gain: 0.5 },
        // turbulence filtered by the bottle's own resonance
        { kind: 'noise', filter: 'bandpass', freqRatio: 1, q: 25, gain: 2.2 },
        { kind: 'noise', filter: 'highpass', freqRatio: 3, q: 0.5, gain: 0.05, decay: 0.15, floor: 0.4 },
      ],
      env: { a: 0.12, d: 0.3, s: 0.8, r: 0.2 },
      pitchEnv: { semis: -0.3, decay: 0.12 },
      tremolo: { rate: 3.8, depth: 0.18, delay: 0.4 },
      space: 0.3, gain: 0.882,
    },
  },
  {
    id: 'l1-ring', name: '錯頻環', feel: '金屬環互相干擾的電子聲：泛音不在常見的位置，聲音一顫一顫地斷續。',
    portable: P([[1, 0.5], [1.37, 0.25], [3.37, 0.166], [4.74, 0.083]], 0.01, 0.8, 0.6, 0.5, 0.376),
    recipe: {
      engine: E, gm: 98,
      layers: [
        // steady sidebands at non-integer distances (ring-modulator-like)
        { kind: 'fm', ratio: 2.37, index: 1.1, indexSustain: 1, indexDecay: 1, gain: 0.5 },
        { kind: 'partials', partials: [{ ratio: 1, amplitude: 0.6 }], gain: 0.3 },
      ],
      env: { a: 0.01, d: 0.8, s: 0.6, r: 0.5 },
      filter: { type: 'bandpass', base: 2.5, q: 1.2, keytrack: 0.8 },
      filterLfo: { rate: 0.6, depth: 900 },
      // fast amplitude chop
      tremolo: { rate: 11, depth: 0.65 },
      space: 0.36, gain: 1.781,
    },
  },
];

// ── metadata (every timbre, base ones too) ──

type M = Omit<MaterialMeta, 'id' | 'version' | 'kind' | 'added' | 'source'>;
const meta = (id: string, added: MaterialMeta['added'], m: M): MaterialMeta => ({ id, version: 1, kind: 'timbre', added, source: 'claude-original', ...m });
const base = (id: string, m: M) => meta(id, 'base', m);
const lib = (id: string, m: M) => meta(id, LIB_VOLUME, m);

const ALL_META: MaterialMeta[] = [
  // base (pre-lib-01, unchanged sound; metadata only)
  base('amber', { family: 'epiano', styles: ['citypop', 'neosoul', 'jpop'], moods: ['warm', 'tender'], uses: ['main', 'background'], character: 'familiar', register: [48, 84], role: 'any', harmony: 'any', note: 'FM 1:1 with decaying index + small 7.02 bell partial; velocity opens the filter.' }),
  base('wood', { family: 'mallet', styles: ['game', 'minimalism', 'folk'], moods: ['playful', 'warm'], uses: ['main', 'color'], character: 'familiar', register: [55, 91], role: 'lead', harmony: 'any', note: 'Short bar: 1 / 4 / 9.9 partials with fast upper decay, bandpass mallet noise.' }),
  base('glass', { family: 'percussion', styles: ['ambient', 'cinematic', 'game'], moods: ['dreamy', 'bright'], uses: ['color', 'answer'], character: 'refined', register: [60, 96], role: 'deco', harmony: 'any', note: 'Free bar / bell modes 1, 2.76, 5.4, 8.93.' }),
  base('mist', { family: 'pad', styles: ['ambient', 'cinematic'], moods: ['dreamy', 'calm'], uses: ['background'], character: 'refined', register: [48, 84], role: 'bg', harmony: 'any', note: 'Detuned saws, slow attack, late vibrato.' }),
  base('whisper', { family: 'texture', styles: ['ambient', 'experimental', 'artpop'], moods: ['tender', 'mysterious'], uses: ['color', 'experiment'], character: 'strange', register: [55, 88], role: 'lead', harmony: 'free', note: 'Narrow pitched-noise band over a near-sine: suited to glides.' }),
  base('breath', { family: 'woodwind', styles: ['folk', 'cinematic', 'jpop'], moods: ['calm', 'tender'], uses: ['main', 'answer'], character: 'familiar', register: [60, 96], role: 'lead', harmony: 'any', note: 'Flute-like: near-sine + breath noise, chiff, late vibrato.' }),
  base('reed', { family: 'woodwind', styles: ['experimental', 'artpop', 'folk'], moods: ['strange', 'nostalgic'], uses: ['main', 'contrast'], character: 'strange', register: [55, 84], role: 'lead', harmony: 'any', note: 'Invented reed: odd partials, bandpass formant, slow wide vibrato.' }),
  base('metal', { family: 'experimental', styles: ['experimental', 'electronic', 'cinematic'], moods: ['dark', 'strange'], uses: ['color', 'experiment'], character: 'bold', register: [43, 84], role: 'deco', harmony: 'free', note: 'Inharmonic partials + FM at √2, driven.' }),
  base('gummy', { family: 'lead', styles: ['electronic', 'game', 'funk'], moods: ['playful', 'energetic'], uses: ['main', 'groove'], character: 'bold', register: [48, 84], role: 'lead', harmony: 'any', note: 'Square + saw, resonant filter snap, upward pitch blip.' }),
  base('paper', { family: 'experimental', styles: ['experimental', 'minimalism'], moods: ['strange', 'playful'], uses: ['experiment', 'groove'], character: 'strange', register: [55, 96], role: 'deco', harmony: 'free', note: 'Very narrow noise band at the pitch, short.' }),
  base('deep', { family: 'bass', styles: ['pop', 'rnb', 'electronic'], moods: ['dark', 'warm'], uses: ['groove', 'background'], character: 'familiar', register: [28, 60], role: 'bass', harmony: 'any', note: 'Additive low partials + a little saw, lowpass with envelope.' }),
  base('felt', { family: 'piano', styles: ['ambient', 'classical', 'jpop', 'cinematic'], moods: ['tender', 'calm', 'nostalgic'], uses: ['background', 'main'], character: 'refined', register: [36, 96], role: 'chords', harmony: 'any', note: 'Felt piano: soft partials with decays, small detuned unison, hammer noise.' }),
  base('velvet', { family: 'pad', styles: ['rnb', 'neosoul', 'ambient'], moods: ['warm', 'calm'], uses: ['background'], character: 'familiar', register: [43, 84], role: 'chords', harmony: 'any', note: 'Two detuned triangles + a whisper of saw.' }),
  base('roundbass', { family: 'bass', styles: ['pop', 'jpop', 'citypop'], moods: ['warm'], uses: ['groove', 'background'], character: 'familiar', register: [28, 60], role: 'bass', harmony: 'any', note: 'Round additive bass, small thump.' }),
  base('lantern', { family: 'organ', styles: ['folk', 'artpop', 'gospel'], moods: ['nostalgic', 'warm'], uses: ['background', 'main'], character: 'refined', register: [48, 84], role: 'chords', harmony: 'any', note: 'Organ-like additive series + a 5.4 glass partial.' }),

  // lib-01
  lib('l1-bright-piano', { family: 'piano', styles: ['pop', 'jpop', 'classical', 'rock'], moods: ['bright', 'hopeful'], uses: ['main', 'background'], character: 'familiar', register: [36, 96], role: 'any', harmony: 'any', note: 'Stretched partials (stiff string), per-partial decay, 3-cent unison, hammer noise, keyDecay 0.5, soundboard bump 240 Hz.' }),
  lib('l1-honky', { family: 'piano', styles: ['folk', 'rock', 'game'], moods: ['nostalgic', 'playful'], uses: ['main', 'color'], character: 'bold', register: [40, 88], role: 'any', harmony: 'any', note: 'Two string sets ±9–10 cents (fast beating), boxy body peaks 180 / 900 Hz.' }),
  lib('l1-tine-ep', { family: 'epiano', styles: ['neosoul', 'rnb', 'citypop', 'jazz'], moods: ['warm', 'dreamy'], uses: ['background', 'main'], character: 'refined', register: [40, 88], role: 'chords', harmony: 'any', note: 'FM 1:1 body + 14:1 modulator living ~60 ms (tine ping); tremolo 4.6 Hz.' }),
  lib('l1-reed-ep', { family: 'epiano', styles: ['funk', 'rnb', 'pop', 'rock'], moods: ['warm', 'energetic'], uses: ['groove', 'main'], character: 'bold', register: [40, 84], role: 'chords', harmony: 'any', note: 'Odd-leaning partials, FM bark scaled by velocity, nasal peak 1.2 kHz, light drive.' }),
  lib('l1-drawbar', { family: 'organ', styles: ['gospel', 'jazz', 'funk', 'rock'], moods: ['warm', 'energetic'], uses: ['background', 'groove'], character: 'familiar', register: [36, 88], role: 'chords', harmony: 'any', note: 'Drawbar footages 16-8-5⅓-4-2⅔-2, decaying 3rd-harmonic percussion, key click, rotor as tremolo + vibrato 6.4 Hz.' }),
  lib('l1-harmonium', { family: 'organ', styles: ['folk', 'chamber', 'artpop'], moods: ['nostalgic', 'melancholy'], uses: ['background', 'main'], character: 'refined', register: [43, 84], role: 'chords', harmony: 'any', note: 'Free-reed 1/n series, two ranks ±4–5 cents, reed formants 800 / 2500 Hz, bellows swell 0.9 Hz.' }),
  lib('l1-upright-bass', { family: 'bass', styles: ['jazz', 'bossa', 'folk', 'chamber'], moods: ['warm', 'calm'], uses: ['groove', 'background'], character: 'refined', register: [28, 55], role: 'bass', harmony: 'any', note: 'Pizzicato: thump noise, fast upper decay, sharp onset (+0.25 st), body 110 / 420 Hz.' }),
  lib('l1-finger-bass', { family: 'bass', styles: ['funk', 'citypop', 'rnb', 'pop'], moods: ['energetic', 'warm'], uses: ['groove'], character: 'familiar', register: [28, 60], role: 'bass', harmony: 'any', note: 'Additive + velocity-scaled FM growl, mid punch 700 Hz, resonant lowpass with short envelope.' }),
  lib('l1-filter-bass', { family: 'bass', styles: ['electronic', 'funk', 'game'], moods: ['energetic', 'tense'], uses: ['groove', 'contrast'], character: 'bold', register: [28, 55], role: 'bass', harmony: 'any', note: 'Saw + square, q 9 lowpass swept by envelope × velocity, drive 0.4. Loudness depends a lot on velocity.' }),
  lib('l1-nylon', { family: 'guitar', styles: ['bossa', 'folk', 'latin', 'jpop'], moods: ['warm', 'tender'], uses: ['background', 'main'], character: 'familiar', register: [40, 84], role: 'any', harmony: 'any', note: 'Pluck at ~1/5 length (5th harmonic missing), body air / top modes 100 / 210 Hz, keyDecay 0.5.' }),
  lib('l1-harp', { family: 'guitar', styles: ['classical', 'cinematic', 'ambient', 'impressionism'], moods: ['dreamy', 'elegant'], uses: ['background', 'color'], character: 'refined', register: [36, 96], role: 'any', harmony: 'any', note: 'Few partials, long ring, undamped release 1.1 s.' }),
  lib('l1-zither', { family: 'guitar', styles: ['folk', 'cinematic', 'game'], moods: ['elegant', 'mysterious'], uses: ['main', 'color'], character: 'strange', register: [48, 91], role: 'lead', harmony: 'any', note: 'Near-bridge pluck (flat bright series), pick click, +0.28 st pitch settle, nasal body 1.4 kHz.' }),
  lib('l1-marimba', { family: 'mallet', styles: ['minimalism', 'latin', 'game', 'cinematic'], moods: ['warm', 'calm'], uses: ['main', 'loop', 'background'], character: 'refined', register: [40, 88], role: 'any', harmony: 'any', note: 'Bar 1 : 3.93 : 10.3, resonator fundamental via layer shape (20 ms bloom), strong keyDecay 0.8.' }),
  lib('l1-vibes', { family: 'mallet', styles: ['jazz', 'citypop', 'ambient'], moods: ['dreamy', 'nostalgic'], uses: ['color', 'background'], character: 'refined', register: [53, 89], role: 'any', harmony: 'any', note: 'Bars 1 : 4 : 10, long decay, motor tremolo 5.4 Hz depth 0.45.' }),
  lib('l1-ensemble', { family: 'strings', styles: ['cinematic', 'classical', 'pop', 'jpop'], moods: ['warm', 'hopeful'], uses: ['background', 'climax'], character: 'familiar', register: [36, 91], role: 'chords', harmony: 'any', note: 'Three detuned saws, rosin noise, violin-family body peaks 500 / 2600 Hz, late vibrato.' }),
  lib('l1-solo-string', { family: 'strings', styles: ['classical', 'cinematic', 'chamber'], moods: ['melancholy', 'tender'], uses: ['main', 'climax'], character: 'refined', register: [55, 93], role: 'lead', harmony: 'any', note: 'Harmonics bloom (layer shape a 0.12), scoop −0.25 st, bow noise, body 280 / 520 / 2800 Hz, vibrato 5.8 Hz 16 c.' }),
  lib('l1-pizz', { family: 'strings', styles: ['classical', 'cinematic', 'game'], moods: ['playful', 'elegant'], uses: ['groove', 'answer', 'background'], character: 'familiar', register: [40, 84], role: 'any', harmony: 'any', note: 'Short body-dominated decay, two detuned sections, keyDecay 0.7.' }),
  lib('l1-clarinet', { family: 'woodwind', styles: ['jazz', 'chamber', 'classical', 'folk'], moods: ['warm', 'melancholy'], uses: ['main', 'answer'], character: 'refined', register: [50, 86], role: 'lead', harmony: 'any', note: 'Odd harmonics (closed cylinder), weak evens, tongue noise, almost no vibrato.' }),
  lib('l1-double-reed', { family: 'woodwind', styles: ['classical', 'chamber', 'cinematic'], moods: ['lonely', 'elegant'], uses: ['main', 'question'], character: 'refined', register: [58, 91], role: 'lead', harmony: 'any', note: 'Full series (conical), fixed formants 1.1 / 2.9 kHz, vibrato 5.4 Hz.' }),
  lib('l1-horn', { family: 'brass', styles: ['cinematic', 'classical', 'chamber'], moods: ['warm', 'hopeful'], uses: ['main', 'background', 'climax'], character: 'refined', register: [41, 77], role: 'any', harmony: 'any', note: 'Upper harmonics grow in (layer shape a 0.16), lip scoop −0.4 st, formant 450 Hz.' }),
  lib('l1-brass', { family: 'brass', styles: ['funk', 'pop', 'cinematic', 'latin'], moods: ['energetic', 'bright'], uses: ['climax', 'groove', 'contrast'], character: 'bold', register: [48, 84], role: 'any', harmony: 'any', note: 'Detuned saws + attack "blat" band (shape a 0.03 d 0.4 s 0.4), formant 1.2 kHz, velocity → brightness 0.9.' }),
  lib('l1-soft-lead', { family: 'lead', styles: ['electronic', 'jpop', 'game', 'artpop'], moods: ['tender', 'dreamy'], uses: ['main'], character: 'familiar', register: [55, 91], role: 'lead', harmony: 'any', note: 'Triangle + sine pair, slow filter LFO 0.35 Hz, vocal-rate vibrato.' }),
  lib('l1-chip', { family: 'lead', styles: ['game', 'electronic'], moods: ['playful', 'energetic'], uses: ['main', 'groove'], character: 'bold', register: [55, 96], role: 'lead', harmony: 'any', note: 'Squares (1× + quiet 2×), +12 st 12 ms blip, delayed wide vibrato, dry.' }),
  lib('l1-choir', { family: 'pad', styles: ['cinematic', 'ambient', 'gospel'], moods: ['calm', 'hopeful', 'dreamy'], uses: ['background', 'climax'], character: 'refined', register: [48, 84], role: 'chords', harmony: 'any', note: 'Detuned saws through fixed "ah" formants 750 / 1200 / 2600 Hz.' }),
  lib('l1-sweep-pad', { family: 'pad', styles: ['electronic', 'ambient', 'cinematic'], moods: ['dreamy', 'mysterious'], uses: ['background', 'transition'], character: 'bold', register: [40, 84], role: 'bg', harmony: 'any', note: 'Detuned saws + sub square, q 3 lowpass swept by 0.13 Hz LFO (±14 semitones).' }),
  lib('l1-drop-pluck', { family: 'pluck', styles: ['electronic', 'jpop', 'game'], moods: ['bright', 'playful'], uses: ['groove', 'loop', 'color'], character: 'familiar', register: [52, 91], role: 'any', harmony: 'any', note: 'Saw + octave triangle, q 5 lowpass with big fast envelope, tiny downward pitch drop.' }),
  lib('l1-muted-pluck', { family: 'pluck', styles: ['funk', 'rock', 'citypop'], moods: ['energetic', 'playful'], uses: ['groove', 'loop'], character: 'familiar', register: [40, 79], role: 'any', harmony: 'any', note: 'Very short partial decays, thump, body 150 Hz.' }),
  lib('l1-kalimba', { family: 'percussion', styles: ['folk', 'ambient', 'game', 'minimalism'], moods: ['tender', 'playful'], uses: ['color', 'loop', 'main'], character: 'familiar', register: [55, 91], role: 'any', harmony: 'any', note: 'Clamped tine: 1, 6.27, 17.55; box resonance 220 Hz.' }),
  lib('l1-steel-pan', { family: 'percussion', styles: ['latin', 'pop', 'game'], moods: ['bright', 'playful'], uses: ['main', 'color'], character: 'bold', register: [55, 88], role: 'lead', harmony: 'any', note: 'Harmonically tuned 1/2/3/4 with a blooming octave (layer shape a 18 ms).' }),
  lib('l1-bowl', { family: 'texture', styles: ['ambient', 'experimental', 'minimalism'], moods: ['calm', 'mysterious'], uses: ['background', 'color', 'opening'], character: 'strange', register: [43, 76], role: 'bg', harmony: 'free', note: 'Bowl modes 1 / 2.71 / 5.15 / 8.17 in ±4-cent pairs (slow beating), resonant noise at mode 2.' }),
  lib('l1-tape', { family: 'texture', styles: ['ambient', 'artpop', 'experimental'], moods: ['nostalgic', 'lonely'], uses: ['background', 'color'], character: 'strange', register: [43, 84], role: 'any', harmony: 'any', note: 'Wow 0.7 Hz 14 c, rolled-off top with 0.5 Hz filter wobble, hiss, saturation.' }),
  lib('l1-bottle', { family: 'experimental', styles: ['experimental', 'folk', 'ambient'], moods: ['strange', 'calm'], uses: ['color', 'experiment'], character: 'strange', register: [55, 84], role: 'lead', harmony: 'any', note: 'Near-sine + q 25 resonant noise at the pitch, breath tremolo 3.8 Hz. Loudness swings with pitch (narrow noise band).' }),
  lib('l1-ring', { family: 'experimental', styles: ['experimental', 'electronic'], moods: ['strange', 'tense'], uses: ['experiment', 'contrast'], character: 'strange', register: [48, 84], role: 'deco', harmony: 'free', note: 'Constant FM at 2.37 (inharmonic sidebands), bandpass with LFO, 11 Hz amplitude chop.' }),
];

export const TIMBRE_META: Record<string, MaterialMeta> = Object.fromEntries(ALL_META.map((m) => [m.id, m]));
