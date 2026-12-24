import type { DrumVoice } from '@core/domain/grooves';
import type { Chord, Feel, Key } from './theory';

export type SceneId = 'bistro' | 'fest' | 'isekai';
export type Step = 'comp' | 'rhythm' | 'melody' | 'second' | 'form' | 'ending';
export const STEPS: Step[] = ['comp', 'rhythm', 'melody', 'second', 'form', 'ending'];

/** One concrete note / hit, in ticks from the start of its section. */
export interface N { t: number; d: number; p: number; v: number; c?: Array<[number, number]> }
export interface H { t: number; s: DrumVoice; v: number }

/** What every card has: a stable id, a plain name, one audible difference, and why it is built this way. */
export interface Mat { id: string; name: string; desc: string; why: string }

export interface LayerDef {
  patch: string;
  gain: number;
  pan?: number;
  /** Pattern text, "beat:length:what[:velocity]" with bars split by "|"; repeats over the four bars. */
  play: string;
  /** Quieter / thinner way of playing the same part (arrangement). */
  soft?: string;
  voicing?: { center: number; spread?: 'close' | 'open' | 'wide'; thick?: number; rootless?: boolean };
}
export interface CompDef extends Mat {
  bpm: number; key: number; scale: number[]; feel: Feel;
  /** Four bars for the first melody, four for the second, and the way home. */
  a: string; b: string; z: string;
  layers: LayerDef[];
  bass: LayerDef;
}
export interface RhythmDef extends Mat { feel: Feel; steps: Partial<Record<DrumVoice, string>>; bars: 1 | 2; triplet?: boolean }

/** A melody idea before it meets a harmony: when, how long, how high (scale steps from the key note). */
export interface Tok { b: number; d: number; h: number; k: '' | 'c' | 'x' | 't'; v?: number }
export interface MelodyDef extends Mat { idea: string; anchor?: number }

export interface Part { notes: N[]; patch: string; gain: number; pan: number; name: string; role: 'melody' | 'response' | 'harmony' | 'bass' }
/** Four bars of accompaniment, made concrete. */
export interface Bed { chords: Chord[]; key: Key; layers: Part[]; bass: Part }

export type LeadUse = 'A' | 'A2' | 'B' | 'B2' | 'C' | 'head' | 'tail' | '-';
export type ChordUse = 'full' | 'soft' | 'hold' | 'one' | '-';
export type BassUse = 'full' | 'two' | 'root' | '-';
export type DrumUse = 'full' | 'light' | 'top' | 'kick' | '-';
export interface SecDef {
  name: string; on: 'A' | 'B'; lead: LeadUse; by?: 'lead' | 'second'; oct?: number;
  chords: ChordUse; bass: BassUse; drums: DrumUse; fill?: 0 | 1 | 2 | 4;
  /** What the other melody player does meanwhile. */
  other?: 'answer' | 'third' | 'long' | 'octave'; gain?: number;
}
export interface SecondDef extends Mat { dev: string }
export interface FormDef extends Mat { secs: SecDef[] }
export interface EndingDef extends Mat { how: string }

export interface SectionMusic {
  name: string; chords: Chord[];
  parts: Array<Part & { lane: LaneId }>;
  drums: H[];
  /** Linear gain, and an optional fade to silence over the last beats. */
  gain: number; fade?: number;
}
export type LaneId = 'lead' | 'second' | 'chords' | 'chords2' | 'chords3' | 'bass' | 'drums';
