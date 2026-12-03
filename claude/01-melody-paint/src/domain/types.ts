/**
 * Music model. The internal project IS a WMF v0.1 melody asset: every common
 * field keeps its exact WMF meaning, and editor-only state lives under the
 * namespaced extension key below. Unknown extensions are carried untouched.
 */

export const PPQ = 960;
export const EXT = 'claude.wild-composer';

export type Extensions = Record<string, unknown>;

export interface CurvePoint {
  tickOffset: number;
  semitones: number;
}

export interface Note {
  id: string;
  trackId: string;
  startTick: number;
  durationTicks: number;
  pitch: number;
  velocity: number;
  pitchCurve?: CurvePoint[];
  sourceStrokeId?: string;
  extensions?: Extensions;
}

export interface StrokePoint {
  x: number;
  y: number;
  pressure?: number;
}

export interface Stroke {
  id: string;
  trackId: string;
  brushId: string;
  startTick: number;
  endTick: number;
  pitchLow: number;
  pitchHigh: number;
  points: StrokePoint[];
  extensions?: Extensions;
}

export interface Harmonic {
  ratio: number;
  amplitude: number;
}

export interface PortablePatch {
  partials: Harmonic[];
  attackSec: number;
  decaySec: number;
  sustain: number;
  releaseSec: number;
  gain: number;
}

export interface Patch {
  id: string;
  name: string;
  portable: PortablePatch;
  extensions?: Extensions;
}

export interface Track {
  id: string;
  name: string;
  patchId: string;
  gain: number;
  extensions?: Extensions;
}

export type Mode = 'greenhouse' | 'wild' | 'zero-gravity';
export type PitchSnap = 'scale' | 'chromatic' | 'off';

export interface Assistance {
  mode: Mode;
  pitchSnap: PitchSnap;
  timeSnapTicks: number;
  rootPitchClass: number;
  scaleIntervals: number[];
}

export interface Project {
  format: 'wild-music';
  version: '0.1.0';
  kind: 'melody';
  id: string;
  title: string;
  ppq: 960;
  tempoBpm: number;
  meter: [4, 4];
  lengthTicks: number;
  tracks: Track[];
  patches: Patch[];
  notes: Note[];
  strokes?: Stroke[];
  assistance: Assistance;
  seed?: number;
  extensions?: Extensions;
}

/** Editor-only per-track state, stored in track.extensions[EXT]. */
export interface TrackExt {
  mute?: boolean;
  solo?: boolean;
  color?: number;
  /** P2 reversible tone tweak on top of the timbre (each −1..1, 0 = as designed). Not portable. */
  tone?: ToneTweak;
}

export interface ToneTweak { bright: number; attack: number; release: number }

export const TICKS_PER_BAR = PPQ * 4;
