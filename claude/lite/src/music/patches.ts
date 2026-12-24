/**
 * Sounds. House timbres are used as they are; the ones below are LITE's own snapshots, carried inside every exported
 * file, so 01–05 play them without knowing LITE and no shared timbre was changed. All are synthesised.
 * Lead sounds have no partial near 1.5× the note (it would be heard as a second, wrong note in parallel fifths).
 */
import { patchFromTimbre, timbreById } from '@core/audio/patches';
import { RECIPE_ENGINE as E, type Recipe } from '@core/audio/recipe';
import { EXT, type Patch, type PortablePatch } from '@core/domain/types';

const P = (partials: Array<[number, number]>, attackSec: number, decaySec: number, sustain: number, releaseSec: number, gain: number): PortablePatch => ({ partials: partials.map(([ratio, amplitude]) => ({ ratio, amplitude })), attackSec, decaySec, sustain, releaseSec, gain });
interface Own { name: string; portable: PortablePatch; recipe: Recipe }

export const OWN: Record<string, Own> = {
  // a breathy reed: strong low harmonics, air at the start, vibrato that arrives late
  'lite-reed': {
    name: '合成簧管', portable: P([[1, 0.5], [2, 0.26], [3, 0.14], [4, 0.07], [5, 0.03]], 0.04, 0.3, 0.8, 0.16, 0.3),
    recipe: {
      engine: E, gm: 66,
      layers: [
        { kind: 'partials', partials: [{ ratio: 1, amplitude: 0.62 }, { ratio: 2, amplitude: 0.34 }, { ratio: 3, amplitude: 0.2 }, { ratio: 4, amplitude: 0.1 }, { ratio: 5, amplitude: 0.05 }], gain: 0.7 },
        { kind: 'wave', wave: 'sawtooth', gain: 0.1, shape: { a: 0.12 } },
        { kind: 'noise', filter: 'bandpass', freqRatio: 2, q: 1.4, gain: 0.1, decay: 0.12, floor: 0.35 },
      ],
      env: { a: 0.035, d: 0.35, s: 0.82, r: 0.14 }, filter: { type: 'lowpass', base: 4.2, q: 0.6, env: 0.8, envDecay: 0.25, keytrack: 0.7 },
      body: [{ hz: 620, q: 1.3, db: 3 }, { hz: 1350, q: 1.6, db: 2 }], pitchEnv: { semis: -0.5, decay: 0.07 }, vibrato: { rate: 5, depth: 13, delay: 0.32 },
      velToBright: 0.55, space: 0.24, gain: 0.62,
    },
  },
  // a horn with a mute in it: thin low end, nasal middle, short
  'lite-mutehorn': {
    name: '合成弱音號', portable: P([[1, 0.34], [2, 0.3], [3, 0.2], [4, 0.1], [5, 0.06]], 0.03, 0.3, 0.75, 0.14, 0.3),
    recipe: {
      engine: E, gm: 59,
      layers: [
        { kind: 'partials', partials: [{ ratio: 1, amplitude: 0.4 }, { ratio: 2, amplitude: 0.38 }, { ratio: 3, amplitude: 0.3 }, { ratio: 4, amplitude: 0.2 }, { ratio: 5, amplitude: 0.12 }, { ratio: 6, amplitude: 0.06 }], gain: 0.72 },
        { kind: 'noise', filter: 'bandpass', freqRatio: 3, q: 1.6, gain: 0.05, decay: 0.08, floor: 0.25 },
      ],
      env: { a: 0.028, d: 0.25, s: 0.78, r: 0.13 }, filter: { type: 'lowpass', base: 5, q: 0.6, env: 1, envDecay: 0.18, keytrack: 0.6 },
      body: [{ hz: 1500, q: 2.2, db: 5 }], pitchEnv: { semis: -0.35, decay: 0.05 }, vibrato: { rate: 5.4, depth: 9, delay: 0.36 }, velToBright: 0.5, space: 0.28, gain: 0.55,
    },
  },
  // an overdriven guitar holding a chord: three saws into a soft clipper and a speaker-like low-pass
  'lite-grit': {
    name: '合成破音吉他', portable: P([[1, 0.4], [2, 0.26], [3, 0.18], [4, 0.1], [5, 0.06]], 0.004, 1.6, 0.6, 0.12, 0.3),
    recipe: {
      engine: E, gm: 30,
      layers: [
        { kind: 'wave', wave: 'sawtooth', detune: -5, gain: 0.34 }, { kind: 'wave', wave: 'sawtooth', detune: 6, gain: 0.34 },
        { kind: 'noise', filter: 'bandpass', freqRatio: 5, q: 0.9, gain: 0.2, decay: 0.014 },
      ],
      env: { a: 0.004, d: 2.2, s: 0.55, r: 0.1 }, filter: { type: 'lowpass', base: 8, q: 0.7, env: 3, envDecay: 0.25, keytrack: 0.3 },
      body: [{ hz: 420, q: 1, db: 2 }, { hz: 2300, q: 1.6, db: 3 }], drive: 0.6, velToBright: 0.5, space: 0.1, gain: 0.3,
    },
  },
  // the same guitar with the palm on the strings
  'lite-palm': {
    name: '合成悶音吉他', portable: P([[1, 0.6], [2, 0.26], [3, 0.12]], 0.002, 0.16, 0, 0.05, 0.6),
    recipe: {
      engine: E, gm: 28,
      layers: [
        { kind: 'wave', wave: 'sawtooth', detune: -4, gain: 0.4 }, { kind: 'wave', wave: 'sawtooth', detune: 4, gain: 0.3 },
        { kind: 'noise', filter: 'bandpass', freqRatio: 4, q: 1, gain: 0.24, decay: 0.012 },
      ],
      env: { a: 0.002, d: 0.24, s: 0, r: 0.045 }, filter: { type: 'lowpass', base: 3, q: 0.9, env: 3, envDecay: 0.04, keytrack: 0.3 },
      body: [{ hz: 160, q: 1.2, db: 3 }], drive: 0.45, velToBright: 0.5, space: 0.06, gain: 0.55,
    },
  },
  // a clean electric guitar, for broken chords and off-beat cuts
  'lite-clean': {
    name: '合成清音吉他', portable: P([[1, 0.5], [2, 0.26], [3, 0.12], [4, 0.07]], 0.002, 1.3, 0.05, 0.18, 0.36),
    recipe: {
      engine: E, gm: 27,
      layers: [
        { kind: 'partials', partials: [{ ratio: 1, amplitude: 0.6 }, { ratio: 2, amplitude: 0.36, decay: 1.1 }, { ratio: 3, amplitude: 0.2, decay: 0.6 }, { ratio: 4, amplitude: 0.13, decay: 0.4 }, { ratio: 5, amplitude: 0.07, decay: 0.25 }], gain: 0.7 },
        { kind: 'partials', partials: [{ ratio: 1, amplitude: 0.5 }, { ratio: 2, amplitude: 0.3, decay: 0.9 }], gain: 0.24, detune: 7 },
        { kind: 'noise', filter: 'bandpass', freqRatio: 6, q: 1, gain: 0.14, decay: 0.008 },
      ],
      env: { a: 0.002, d: 1.9, s: 0.04, r: 0.16 }, filter: { type: 'lowpass', base: 9, q: 0.5, env: 1.4, envDecay: 0.2, keytrack: 0.7 },
      body: [{ hz: 900, q: 1.2, db: 2 }], keyDecay: 0.4, velToBright: 0.6, space: 0.24, gain: 0.48,
    },
  },
  // a singing, sustained lead guitar: driven, then rounded, with slow vibrato
  'lite-sing': {
    name: '合成主奏吉他', portable: P([[1, 0.52], [2, 0.24], [3, 0.14], [4, 0.06]], 0.01, 0.6, 0.78, 0.16, 0.28),
    recipe: {
      engine: E, gm: 29,
      layers: [
        { kind: 'wave', wave: 'sawtooth', gain: 0.42 }, { kind: 'wave', wave: 'triangle', detune: 4, gain: 0.4 },
        { kind: 'noise', filter: 'bandpass', freqRatio: 5, q: 1, gain: 0.12, decay: 0.012 },
      ],
      env: { a: 0.008, d: 0.9, s: 0.76, r: 0.14 }, filter: { type: 'lowpass', base: 5, q: 0.8, env: 2, envDecay: 0.3, keytrack: 0.5 },
      body: [{ hz: 1100, q: 1.4, db: 3 }], drive: 0.5, pitchEnv: { semis: -0.6, decay: 0.05 }, vibrato: { rate: 5.3, depth: 16, delay: 0.3 }, velToBright: 0.4, space: 0.26, gain: 0.36,
    },
  },
  // a bright wind-and-wire lead: nearly pure low partials with a small bell at the front
  'lite-wind': {
    name: '合成風笛', portable: P([[1, 0.66], [2, 0.22], [4, 0.07]], 0.02, 0.4, 0.8, 0.16, 0.29),
    recipe: {
      engine: E, gm: 75,
      layers: [
        { kind: 'partials', partials: [{ ratio: 1, amplitude: 0.72 }, { ratio: 2, amplitude: 0.26 }, { ratio: 3, amplitude: 0.07 }, { ratio: 4, amplitude: 0.05 }], gain: 0.7 },
        { kind: 'wave', wave: 'triangle', detune: 6, gain: 0.2 },
        { kind: 'partials', partials: [{ ratio: 4, amplitude: 1, decay: 0.18 }], gain: 0.08 },
        { kind: 'noise', filter: 'bandpass', freqRatio: 2, q: 2, gain: 0.06, decay: 0.05, floor: 0.3 },
      ],
      env: { a: 0.016, d: 0.4, s: 0.8, r: 0.16 }, filter: { type: 'lowpass', base: 7, q: 0.5, keytrack: 0.8 },
      vibrato: { rate: 5.6, depth: 11, delay: 0.3 }, velToBright: 0.4, space: 0.3, gain: 0.52,
    },
  },
  // a plucked electronic arpeggio, short and clear
  'lite-spark': {
    name: '合成撥點', portable: P([[1, 0.6], [2, 0.25], [4, 0.1]], 0.002, 0.45, 0, 0.12, 0.42),
    recipe: {
      engine: E, gm: 88,
      layers: [{ kind: 'wave', wave: 'square', gain: 0.26 }, { kind: 'wave', wave: 'triangle', detune: 6, gain: 0.5 }, { kind: 'partials', partials: [{ ratio: 4, amplitude: 1, decay: 0.09 }], gain: 0.1 }],
      env: { a: 0.002, d: 0.55, s: 0, r: 0.12 }, filter: { type: 'lowpass', base: 3, q: 1.2, env: 5, envDecay: 0.12, keytrack: 0.7 }, velToBright: 0.5, space: 0.3, gain: 0.5,
    },
  },
};

/** Level trim per sound, found by rendering the same phrase through each and matching loudness (scripts/calibrate.mjs). */
export const patchName = (id: string) => OWN[id]?.name ?? timbreById(id)?.name ?? id;
const cache = new Map<string, Patch>();
export function patchOf(id: string): Patch {
  let p = cache.get(id);
  if (!p) {
    const o = OWN[id];
    if (o) p = { id: `cw-${id}`, name: o.name, portable: o.portable, extensions: { [EXT]: { timbre: id, recipe: o.recipe } } };
    else { const t = timbreById(id); if (!t) throw new Error(`no timbre ${id}`); p = patchFromTimbre(t); }
    cache.set(id, p);
  }
  return p;
}
