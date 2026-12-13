/**
 * Lite sound set. Most voices are the shared core library voices (01 MELODY PAINT, Library
 * Expansion Vol. 01), used exactly as they are. A few voices the core does not have — rock
 * guitar parts and two anime-pop leads — are added here as Lite-only recipes in the same
 * `claude-voice/1` format, so every Claude tool (01–05) can play them from a WMF / 04 file.
 *
 * Everything is synthesised. Names say what they imitate ("合成…"); nothing is a recording.
 */
import { RECIPE_ENGINE } from '@core/audio/recipe';
import { timbreById, type Timbre } from '@core/audio/patches';
import type { PortablePatch } from '@core/domain/types';

/** Portable fallback (WMF: partial amplitudes must sum to at most 1 — the balance is kept, the sum scaled). */
const P = (partials: Array<[number, number]>, a: number, d: number, s: number, r: number, gain: number): PortablePatch => {
  const sum = partials.reduce((x, [, amp]) => x + amp, 0);
  const k = sum > 0.98 ? 0.98 / sum : 1;
  return { partials: partials.map(([ratio, amplitude]) => ({ ratio, amplitude: Math.round(amplitude * k * 1000) / 1000 })), attackSec: a, decaySec: d, sustain: s, releaseSec: r, gain };
};

export const LITE_TIMBRES: Timbre[] = [
  {
    // two slightly detuned saws through a soft clipper: only ever used for root + fifth (+ octave)
    // power chords, never full triads, so the distortion adds no muddy intermodulation (Guitar World:
    // a power chord is root and 5th only)
    id: 'lite-drive', name: '合成破音吉他', feel: '破音電吉他的感覺，只彈根音和五度。',
    portable: P([[1, 0.5], [2, 0.28], [3, 0.18], [4, 0.1], [5, 0.06], [6, 0.04]], 0.004, 0.9, 0.62, 0.16, 0.34),
    recipe: {
      engine: RECIPE_ENGINE, gm: 29,
      layers: [
        { kind: 'wave', wave: 'sawtooth', detune: -7, gain: 0.36 },
        { kind: 'wave', wave: 'sawtooth', detune: 7, gain: 0.36 },
        { kind: 'wave', wave: 'square', ratio: 1, detune: 0, gain: 0.12 },
      ],
      env: { a: 0.004, d: 1.0, s: 0.66, r: 0.16 },
      filter: { type: 'lowpass', base: 3.2, q: 0.9, env: 1.6, envDecay: 0.3, keytrack: 0.55 },
      body: [{ hz: 1600, q: 1.1, db: 3 }, { hz: 420, q: 0.9, db: -2 }],
      drive: 0.85, space: 0.1, gain: 0.3,
    },
  },
  {
    // palm mute: the same guitar with the hand on the bridge — short, dark, tight (Guitar World:
    // "tighter attack and less sustain")
    id: 'lite-mute', name: '合成悶音吉他', feel: '手掌壓住弦的短促破音，聲音緊、偏低。',
    portable: P([[1, 0.62], [2, 0.24], [3, 0.1], [4, 0.04]], 0.002, 0.14, 0, 0.05, 0.42),
    recipe: {
      engine: RECIPE_ENGINE, gm: 28,
      layers: [
        { kind: 'wave', wave: 'sawtooth', detune: -5, gain: 0.4 },
        { kind: 'wave', wave: 'sawtooth', detune: 5, gain: 0.4 },
      ],
      env: { a: 0.002, d: 0.16, s: 0.0, r: 0.05 },
      filter: { type: 'lowpass', base: 1.5, q: 1.2, env: 2.2, envDecay: 0.05, keytrack: 0.5 },
      drive: 0.8, space: 0.06, gain: 0.5,
    },
  },
  {
    id: 'lite-clean', name: '合成清音吉他', feel: '乾淨的電吉他撥弦，適合分解和弦。',
    portable: P([[1, 0.62], [2, 0.3], [3, 0.16], [4, 0.08], [5, 0.04]], 0.003, 1.1, 0.12, 0.28, 0.4),
    recipe: {
      engine: RECIPE_ENGINE, gm: 27,
      layers: [
        { kind: 'partials', partials: [{ ratio: 1, amplitude: 0.7 }, { ratio: 2, amplitude: 0.34, decay: 0.9 }, { ratio: 3, amplitude: 0.18, decay: 0.5 }, { ratio: 4, amplitude: 0.09, decay: 0.3 }, { ratio: 5, amplitude: 0.05, decay: 0.2 }], gain: 0.75 },
        { kind: 'noise', filter: 'bandpass', freqRatio: 4, q: 2, gain: 0.08, decay: 0.012 },
      ],
      env: { a: 0.003, d: 1.3, s: 0.12, r: 0.3 },
      filter: { type: 'lowpass', base: 6, q: 0.6, env: 2, envDecay: 0.2, keytrack: 1 },
      keyDecay: 0.4, space: 0.22, gain: 0.62,
    },
  },
  {
    // a singing lead guitar: drive + delayed vibrato. Only harmonic partials (no 1.5× component)
    id: 'lite-lead', name: '合成主奏吉他', feel: '會唱歌的破音主奏，長音慢慢揉起來。',
    portable: P([[1, 0.62], [2, 0.26], [3, 0.12], [4, 0.06]], 0.01, 0.4, 0.78, 0.22, 0.34),
    recipe: {
      engine: RECIPE_ENGINE, gm: 30,
      layers: [
        { kind: 'wave', wave: 'sawtooth', detune: -3, gain: 0.34 },
        { kind: 'wave', wave: 'triangle', ratio: 1, detune: 3, gain: 0.4 },
      ],
      env: { a: 0.01, d: 0.4, s: 0.8, r: 0.22 },
      filter: { type: 'lowpass', base: 3.4, q: 1.3, env: 1.4, envDecay: 0.25, keytrack: 0.7 },
      body: [{ hz: 2200, q: 1.2, db: 2.5 }],
      vibrato: { rate: 5.4, depth: 16, delay: 0.32 },
      drive: 0.55, space: 0.22, gain: 0.42,
    },
  },
  {
    // anime-pop synth lead: hollow square + soft saw, clear and singing (harmonics 1,2,3,4,5 only)
    id: 'lite-spark', name: '合成亮光主奏', feel: '清楚明亮的電子主奏，像在唱旋律。',
    portable: P([[1, 0.6], [2, 0.12], [3, 0.2], [4, 0.04], [5, 0.08]], 0.008, 0.3, 0.8, 0.2, 0.36),
    recipe: {
      engine: RECIPE_ENGINE, gm: 80,
      layers: [
        { kind: 'wave', wave: 'square', gain: 0.3 },
        { kind: 'wave', wave: 'sawtooth', detune: 6, gain: 0.16 },
        { kind: 'partials', partials: [{ ratio: 1, amplitude: 1 }], gain: 0.3 },
      ],
      env: { a: 0.008, d: 0.3, s: 0.82, r: 0.2 },
      filter: { type: 'lowpass', base: 4.5, q: 0.8, env: 1.2, envDecay: 0.2, keytrack: 0.8 },
      vibrato: { rate: 5.8, depth: 9, delay: 0.38 },
      space: 0.26, gain: 0.5,
    },
  },
  {
    // glockenspiel-like bell that doubles a melody an octave up in big sections (integer partials
    // plus one inharmonic shimmer that dies in 60 ms, so it never reads as a second pitch)
    id: 'lite-bell', name: '合成鐵琴', feel: '小鐵琴般清脆的敲擊，常疊在旋律高八度。',
    portable: P([[1, 0.7], [4, 0.18], [2, 0.08]], 0.002, 1.2, 0, 0.6, 0.3),
    recipe: {
      engine: RECIPE_ENGINE, gm: 9,
      layers: [
        { kind: 'partials', partials: [{ ratio: 1, amplitude: 0.8 }, { ratio: 2, amplitude: 0.08, decay: 0.5 }, { ratio: 4, amplitude: 0.2, decay: 0.25 }, { ratio: 6.27, amplitude: 0.08, decay: 0.06 }], gain: 0.8 },
      ],
      env: { a: 0.002, d: 1.4, s: 0, r: 0.6 },
      keyDecay: 0.5, space: 0.32, gain: 0.42,
    },
  },
];

/** Core voices the Lite scenes use (ids from 01's library; they are never changed here). */
export const CORE_IDS = ['l1-tine-ep', 'felt', 'l1-upright-bass', 'l1-vibes', 'l1-nylon', 'l1-finger-bass', 'l1-bright-piano', 'l1-ensemble', 'velvet', 'l1-brass', 'l1-soft-lead', 'roundbass', 'l1-clarinet', 'l1-horn', 'l1-muted-pluck'];

export function liteTimbre(id: string): Timbre {
  const t = LITE_TIMBRES.find((x) => x.id === id) ?? timbreById(id);
  if (!t) throw new Error(`unknown timbre ${id}`);
  return t;
}
