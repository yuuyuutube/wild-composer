/** BASS WEAVER's own words for a bass line. Notes, song, sound and player are the shared kit formats. */
import type { Instrument } from '@kit/instrument';
import type { LockMode } from '@kit/profile';
import type { Art, Ground, Note } from '@kit/types';
import type { Feel } from '@kit/theory';

/** The leading weights: 0…1, 0.5 = as written. Each one is a musical behaviour (model/gravity.ts), not a volume knob. */
export type GravityId = 'heavy' | 'moving' | 'pushing' | 'tight' | 'dense' | 'singing' | 'bouncing' | 'tense';
export type Gravity = Record<GravityId, number>;
export interface GravityDef { id: GravityId; name: string; lo: string; hi: string; how: string }

export type MethodId = 'root' | 'octave' | 'fifth' | 'third' | 'inversion' | 'arpeggio' | 'passing' | 'chromatic' | 'neighbor' | 'pedal' | 'ostinato' | 'descend' | 'ascend' | 'song' | 'free';
export interface MethodDef { id: MethodId; name: string; use: string; needs: string; limits: string }

export interface Magnet {
  harmony: 'root' | 'chord' | 'scale' | 'chromatic' | 'free';
  rhythm: 'beat' | 'kick' | 'answer' | 'sync' | 'keep' | 'free';
  line: 'step' | 'repeat' | 'leap' | 'direction' | 'target' | 'free';
  reach: 'low' | 'range' | 'octaves' | 'high';
  /** Used by reach 'range' and line 'target'. */
  range: [number, number]; target: number | null;
}
/** Independent bass (§16). */
export type MelodyWay = 'follow' | 'oppose' | 'fill' | 'motif' | 'distance' | 'free';

export interface Range { a: number; b: number }
/** A request to the engine. Notes with `lock` inside the range always survive unchanged. */
export interface Ask { ground: Ground; line: Note[]; range: Range; gravity: Gravity; magnet: Magnet; seed: number }
export interface Take { id: string; name: string; /** What it tries, one sentence, true of the notes. */ why: string; notes: Note[]; /** Suggested sound (06 library id), never applied without asking. */ sound?: string }

export type PathId = 'short' | 'smooth' | 'chromatic' | 'chord' | 'away' | 'octaves' | 'pause' | 'motif';
export interface PathAsk { ground: Ground; from: { t: number; p: number }; to: { t: number; p: number }; dir: 'up' | 'down' | 'any'; /** Notes per beat. */ density: number; range: [number, number]; guide: Magnet['harmony']; seed: number }

export type DiceId = 'base' | 'weight' | 'groove' | 'space' | 'drums' | 'sing' | 'hook' | 'lead' | 'contrast' | 'pitches' | 'rhythm' | 'strange';
export type BreedLock = 'rhythm' | 'contour' | 'accents' | 'targets' | 'rests';
export type CrossId = 'rhythm×contour' | 'start×end' | 'support×fills' | 'motif×touch';

// ── the library ──
export type CellRole = 'support' | 'groove' | 'hook' | 'ostinato' | 'walking' | 'pedal' | 'fill' | 'turn' | 'melodic' | 'answer' | 'sync' | 'wild';
export type StyleId = 'pop' | 'jpop' | 'citypop' | 'funk' | 'soul' | 'rnb' | 'neosoul' | 'jazz' | 'gospel' | 'disco' | 'rock' | 'bossa' | 'reggae' | 'latin' | 'hiphop' | 'house' | 'electronic' | 'classical' | 'ambient' | 'experimental';
/**
 * How a figure follows the chords:
 * chord = every degree is read from the current chord; key = degrees of the key (melody stays, the chords pass);
 * root = the shape moves with the root, thirds and sevenths corrected to the chord; hold = first note's pitch stays (pedal);
 * walk = only strong beats are given, the steps between are found on the way to the next chord.
 */
export type Adapt = 'chord' | 'key' | 'root' | 'hold' | 'walk';
/**
 * [beat, length in beats, what, loudness 0…1, articulation?]. `what`:
 *   chord degrees   '1' '2' '3' '4' '5' '6' '7'  read from the chord ('3' is its real third, '7' its real seventh, or 6 when it has none)
 *   with an octave  '1+' above, '5-' below; '++' '--' two octaves
 *   fixed colours   'b3' 'b5' '#4' 'b7' '#5' '7M' (always that distance from the root)
 *   approaches      '>c' half a step under the next note, '<c' half a step above it, '>s' '<s' a scale step under / above it, '>5' its fifth
 *   next chord      'n1' 'n5' the next chord's root / fifth
 *   key degrees     'k1'…'k7' (with + / −)
 *   'x' = a dead note on the last pitch (ghost)
 */
export type CellNote = [number, number, string, number, Art?];
export interface Cell {
  id: string; name: string; role: CellRole; styles: StyleId[]; feel: Feel; bpm: [number, number];
  bars: number; adapt: Adapt; notes: CellNote[];
  /** Pitch (MIDI) the root should sit near. */
  near: number; range: [number, number];
  /** Suggested 06 sound ids. */
  sounds: string[]; lock: LockMode;
  /** One sentence that is true of these notes. */
  hint: string;
  license: string;
}

// ── the project ──
export interface Branch { id: string; name: string; notes: Note[]; inst: Instrument; parents: string[]; how: string; at: number; fav: boolean }
export interface BassProject {
  format: 'claude-bass-weaver'; version: '1.0.0'; id: string; title: string; updatedAt: number;
  ground: Ground; line: Note[]; inst: Instrument; gain: number;
  gravity: Gravity; magnet: Magnet; player: string | null;
  regions: Range[];
  branches: Branch[];
  /** What you chose and turned down: for 08 and ANOTHER CHILDHOOD, only in this project. */
  log: Array<{ at: number; what: 'took' | 'passed' | 'edited'; name: string; by?: string; range: Range }>;
}
