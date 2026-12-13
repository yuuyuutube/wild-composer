/**
 * Lite data model (pure). Music is written on a straight grid ("grid ticks", 960 per quarter);
 * the rhythm's FEEL (straight / swing / 16th swing) is applied once, at the end, to every part
 * at the same time — so drums, bass, comping and melody always agree on long-short or even
 * eighths (a straight bossa never gets a swung melody).
 */
import type { DrumVoice } from '@core/domain/grooves';
import type { Chord } from './theory';

export type GenreId = 'jazz' | 'fest' | 'isekai' | 'citypop';
export type StepId = 'harmony' | 'rhythm' | 'melodyA' | 'melodyB' | 'arrange' | 'ending';
export const STEPS: StepId[] = ['harmony', 'rhythm', 'melodyA', 'melodyB', 'arrange', 'ending'];

export type PartId = 'lead' | 'double' | 'comp' | 'pad' | 'bass';
export const PARTS: PartId[] = ['lead', 'double', 'comp', 'pad', 'bass'];

/** A note on the straight grid. `t` is relative to whatever it belongs to (a loop, a section). */
export interface GNote { t: number; d: number; p: number; v: number }
export interface GHit { t: number; voice: DrumVoice; v: number }

export type FeelKind = 'straight' | 'swing8' | 'swing16';
/** ratio = share of the beat (swing8) / of the eighth (swing16) taken by the first note. 0.5 = straight. */
export interface Feel { kind: FeelKind; ratio: number }

/** Bass playing modes (who decides: the accompaniment, unless the rhythm overrides it). */
export type BassMode =
  | 'two' // jazz two-feel: half notes on 1 and 3, approach on 4 sometimes
  | 'walk' // walking quarters with chromatic approach to the next root
  | 'bossa' // root on 1, fifth on the and-of-2 tied to 3 (dotted), steady floor
  | 'kick' // rock: the bass plays where the kick drum plays (root, octave on accents)
  | 'eighths' // rock: steady root eighths
  | 'pedal' // long roots
  | 'pop' // pop: root on 1 + syncopated push, fifth/octave fills
  | 'octave' // octave jumps on eighths (disco / city pop)
  | 'synco'; // 16th syncopated city-pop line

/** One accompaniment candidate, made concrete (stored in the work). */
export interface HarmonyPick {
  materialId: string;
  seed: number;
  key: number;
  /** 0 = major-centred, 9 = centred on the relative minor (where melodies come home). */
  home: 0 | 9;
  chords: Chord[];
  /** Comping on the grid, 4 bars, absolute pitches. */
  comp: GNote[];
  /** A sustained layer for big sections (absolute pitches, 4 bars). */
  pad: GNote[];
  bassMode: BassMode;
  compTimbre: string;
  /** Alternate 4-bar progression for contrast sections (optional), with its comping. */
  alt?: { chords: Chord[]; comp: GNote[]; pad: GNote[] };
}

export interface RhythmPick {
  materialId: string;
  seed: number;
  tempo: number;
  feel: Feel;
  /** 2-bar main pattern on the grid. */
  main: GHit[];
  /** Overrides the accompaniment's bass mode (jazz two-feel / walking / bossa are rhythm-section decisions). */
  bassMode?: BassMode;
  /** One-bar fill used before section changes. */
  fill: GHit[];
  /** Half-time: the backbeat moves to beat 3 (affects how sections thin out). */
  half?: boolean;
}

export interface MelodyPick {
  materialId: string;
  seed: number;
  /** 4 bars on the grid, absolute pitches. */
  notes: GNote[];
}

/** One section of the arrangement (4 bars). */
export interface SectionPlan {
  label: string;
  /** Which melody: A, B, C (sparse version), A8 (A an octave up), Aecho (A answered by the bell), or none. */
  mel: 'A' | 'B' | 'C' | 'A8' | 'B8' | '-';
  /** Drums: 0 off, 1 light, 2 main, 3 big. */
  drums: 0 | 1 | 2 | 3;
  bass: 0 | 1;
  /** Comping: 0 off, 1 sparse (first hit of each chord, held), 2 as written. */
  comp: 0 | 1 | 2;
  pad: 0 | 1;
  /** Melody doubled an octave up by a second voice. */
  double: 0 | 1;
  /** Drum fill in the last bar (into the next section). */
  fill: boolean;
  /** Use the accompaniment's alternate progression (contrast). */
  alt?: boolean;
  /** Overall level of the section, 0..1 (1 = full). */
  level: number;
  /** Lead enters late in the section (beats). */
  enterBeats?: number;
  /** Who plays the melody here: the lead, or the second voice (question / answer between two players). */
  voice?: 'lead' | 'double';
  /** Half-time drums here (backbeat on 3). */
  half?: boolean;
  /** Bass mode for this section only (e.g. jazz: two-feel first, walking later). */
  bassMode?: BassMode;
}

export interface ArrangePick { materialId: string; seed: number; sections: SectionPlan[] }
export type EndingKind = 'resolve' | 'fade' | 'stop' | 'echo' | 'long' | 'solo' | 'reprise' | 'pause' | 'tag';
export interface EndingPick { materialId: string; seed: number; kind: EndingKind }

export interface ScoreNote extends GNote { part: PartId }
export interface ScoreHit extends GHit {}

export interface PartMix { timbre: string; gain: number; pan: number }

/** A whole piece, fully concrete, ticks after the feel. This is what plays and exports. */
export interface Score {
  tempo: number;
  key: number;
  lengthTicks: number;
  notes: ScoreNote[];
  hits: ScoreHit[];
  mix: Record<PartId, PartMix>;
  drumGain: number;
  sections: Array<{ at: number; len: number; label: string; level: number }>;
  /** Linear fade applied to the whole mix over the last ticks (fade-out ending). */
  fade?: { from: number; to: number };
  /** Seconds of tail after lengthTicks (reverb / ring). */
  tailSec: number;
}
