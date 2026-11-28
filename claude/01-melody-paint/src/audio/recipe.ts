/**
 * "Rich" voice recipe, stored in patch.extensions['claude.wild-composer'].
 * Plain JSON so it travels inside .wild.json; implementations that don't
 * understand it play patch.portable instead.
 */
export const RECIPE_ENGINE = 'claude-voice/1';

export interface RichPartial { ratio: number; amplitude: number; decay?: number }

export type Layer =
  | { kind: 'partials'; partials: RichPartial[]; gain: number; detune?: number }
  | { kind: 'wave'; wave: 'sawtooth' | 'square' | 'triangle'; ratio?: number; detune?: number; gain: number }
  | { kind: 'fm'; ratio: number; index: number; indexSustain?: number; indexDecay?: number; carrier?: number; gain: number }
  | { kind: 'noise'; filter: 'bandpass' | 'highpass' | 'lowpass'; freqRatio: number; q: number; gain: number; decay?: number; floor?: number };

export interface Recipe {
  engine: typeof RECIPE_ENGINE;
  layers: Layer[];
  env: { a: number; d: number; s: number; r: number };
  filter?: { type: 'lowpass' | 'bandpass' | 'highpass'; base: number; q: number; env?: number; envDecay?: number; keytrack?: number };
  pitchEnv?: { semis: number; decay: number };
  vibrato?: { rate: number; depth: number; delay: number };
  drive?: number;
  space?: number;
  velToBright?: number;
  gain: number;
  /** General MIDI program used for .mid export. */
  gm?: number;
}
