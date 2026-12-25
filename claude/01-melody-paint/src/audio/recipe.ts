/**
 * "Rich" voice recipe, stored in patch.extensions['claude.wild-composer'].
 * Plain JSON so it travels inside .wild.json; implementations that don't
 * understand it play patch.portable instead.
 */
export const RECIPE_ENGINE = 'claude-voice/1';

export interface RichPartial { ratio: number; amplitude: number; decay?: number }

/**
 * Per-layer amplitude shape (lib-01, optional). Lets one part of a sound speak
 * on its own time: a bow-noise layer that fades as the tone settles, upper
 * harmonics of a horn that grow in after the fundamental, a hammer layer that
 * dies faster than the body. Relative to the layer's `gain`:
 *   0 → gain over `a` s (linear; a = 0: starts at gain), then towards gain·s
 *   with time constant d/3 (s defaults to 1 = stay). Absent = constant gain,
 *   exactly as before lib-01.
 */
export interface LayerShape { a?: number; d?: number; s?: number }

export type Layer = (
  | { kind: 'partials'; partials: RichPartial[]; gain: number; detune?: number }
  | { kind: 'wave'; wave: 'sawtooth' | 'square' | 'triangle'; ratio?: number; detune?: number; gain: number }
  | { kind: 'fm'; ratio: number; index: number; indexSustain?: number; indexDecay?: number; carrier?: number; gain: number }
  | { kind: 'noise'; filter: 'bandpass' | 'highpass' | 'lowpass'; freqRatio: number; q: number; gain: number; decay?: number; floor?: number }
) & { shape?: LayerShape };

/** A fixed-frequency resonance (formant / instrument body), lib-01. */
export interface BodyResonance { hz: number; q: number; db: number }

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
  // ── lib-01 additions: all optional; absent = the voice is built exactly as before ──
  /** Amplitude LFO after the filter (vibraphone motor, organ rotor, pad breathing). depth 0..1 = how far it dips; delay: seconds before it fades in (0.3 s ramp). */
  tremolo?: { rate: number; depth: number; delay?: number };
  /** LFO on the main filter cutoff, in cents (slow wah / pad movement). Needs `filter`. */
  filterLfo?: { rate: number; depth: number; delay?: number };
  /** Fixed-frequency peaking resonances after the main filter: formants and instrument bodies do not move with the note. */
  body?: BodyResonance[];
  /** Higher notes decay faster (strings, mallets, piano): env.d, partial decays and layer-shape decays scale by 2^(-keyDecay·(pitch−60)/12), clamped 0.25…3. */
  keyDecay?: number;
  gain: number;
  /** General MIDI program used for .mid export. */
  gm?: number;
  // ── 06 SOUND SCULPTURE addition, optional; absent = one voice, built exactly as before ──
  /** Further complete voices that sound together with this one (a layered instrument). Older builds ignore them and play this voice alone. */
  stack?: StackVoice[];
  /** Where this voice itself sounds (only meaningful in a stack). */
  zone?: VoiceZone;
}

/** Pitch and velocity window (inclusive) in which a stacked voice sounds. */
export interface VoiceZone { lo?: number; hi?: number; velLo?: number; velHi?: number }
export interface StackVoice extends VoiceZone {
  /** Its own `stack` is ignored. */
  recipe: Recipe;
  /** Semitones (may be fractional) from the written note. */
  semis?: number;
  gain?: number;
  /** Seconds after the note starts. */
  delay?: number;
}
