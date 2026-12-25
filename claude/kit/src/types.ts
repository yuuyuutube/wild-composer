/** Music as 06–08 pass it around. Ticks: 960 per quarter, 4/4, one tempo. Every value is plain JSON. */
import type { DrumVoice } from '@core/domain/grooves';
import type { Instrument } from './instrument';
import type { Chord, Feel, Key } from './theory';

/** How a note is played. Absent = plainly. Each one changes the sound in kit/play.ts, not just a label. */
export type Art = 'legato' | 'staccato' | 'accent' | 'ghost' | 'mute' | 'slap' | 'slide' | 'fall';
export interface Note {
  id: string;
  /** Start and length in ticks, pitch in MIDI semitones (may be fractional), velocity 0…1. */
  t: number; d: number; p: number; v: number;
  /** Pitch curve: [ticks from the start, semitones], linear between points. */
  c?: Array<[number, number]>;
  art?: Art;
  /** Kept through every generator and edit: a locked note never changes. */
  lock?: boolean;
  /** Foreign data that came with the note (WMF extensions), carried untouched. */
  x?: Record<string, unknown>;
}
export interface Hit { t: number; s: DrumVoice; v: number }

export type LaneRole = 'melody' | 'answer' | 'harmony' | 'bass' | 'pad' | 'rhythm' | 'fx';
/** One player: notes + the sound that plays them. */
export interface Lane { id: string; name: string; role: LaneRole; inst: Instrument; notes: Note[]; gain: number; pan: number }

/** The musical surroundings: what a new line is written against. Generators read it and never change it. */
export interface Ground {
  id: string; title: string;
  bpm: number; len: number; feel: Feel;
  key: Key;
  /** Covers [0, len) without gaps when known; empty when the harmony is unknown. */
  chords: Chord[];
  /** How the chords were known: written, read from 02's data, guessed from sounding notes, or not at all. */
  chordsFrom: 'written' | 'work' | 'guess' | 'none';
  drums: Hit[];
  /** The main melody, or null. */
  melody: Lane | null;
  /** Accompaniment (chords, pads…), without bass. */
  backing: Lane[];
  /** A bass line that came with the music (never thrown away silently). */
  bass: Lane | null;
  /** Where it came from. `src` is the untouched WMF text when it came from a file or another tool. */
  from: { kind: 'song' | 'file' | 'tool' | 'none'; tool?: string; key?: string; src?: string };
}
