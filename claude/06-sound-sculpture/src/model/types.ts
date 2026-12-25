/** SOUND SCULPTURE's own words for a sound. The instrument itself is the shared WILD INSTRUMENT format (kit/src/instrument.ts). */
import type { Instrument } from '@kit/instrument';

export type FamilyKind = 'classic' | 'material';
/** How the outside of the vessel is drawn (ui/form.ts). */
export type Skin = 'glass' | 'velvet' | 'wood' | 'metal' | 'ceramic' | 'paper' | 'rubber' | 'liquid' | 'mist' | 'sand' | 'tape' | 'wire' | 'machine' | 'creature' | 'cosmic';
export interface Family { id: string; name: string; kind: FamilyKind; skin: Skin; /** What this name means here, and that it is an artistic grouping. */ about: string }
/** One item of the sound library. `inst.id` equals `id` and never changes. */
export interface Specimen {
  id: string; family: string; inst: Instrument;
  /** How it is really made, honestly: e.g. "加法合成 8 個泛音＋擊槌雜訊". Never claims to be a sampled real instrument. */
  made: string;
  /** Macro ids and fx kinds that change it most. */
  knobs: string[];
  /** Songs or phrase it shows itself with best: pitch centre and character. */
  demo: { phrase: 'long' | 'melody' | 'chords' | 'bass' | 'pulse' | 'hit'; pitch: number };
}

// ── intuitive controls ──
export type MacroId = 'soft' | 'warm' | 'smooth' | 'thick' | 'bright' | 'long' | 'move' | 'sway' | 'weight' | 'pure' | 'far';
export interface MacroDef { id: MacroId; name: string; lo: string; hi: string; /** Plain words: what it really changes. */ how: string }
/** One professional value that a control changed: for "看看動了什麼". */
export interface Change { path: string; name: string; from: string; to: string; layer?: string }
/** null = this sound was edited in a way the control cannot describe: the interface says 自訂. */
export type MacroValues = Record<MacroId, number | null>;

// ── genes ──
export type GeneId = 'pitch' | 'harmonics' | 'envelope' | 'filter' | 'motion' | 'grain' | 'space' | 'layers' | 'touch';
export interface GeneDef { id: GeneId; name: string; about: string }
export interface Candidate { inst: Instrument; /** What this one was after, in one sentence. */ why: string; changes: Change[] }

// ── harmonics ──
/** 16 bars, amplitude 0…1, bar k = harmonic k+1. `decay` seconds, 0 = follows the whole sound. */
export interface Bars { amp: number[]; decay?: number[] }

// ── the project ──
export interface Version { id: string; name: string; at: number; inst: Instrument }
export interface SoundCard { key: string; inst: Instrument; updatedAt: number; fav: boolean; folder: string; note: string; versions: Version[] }
export interface SoundProject {
  format: 'claude-sound-sculpture'; version: '1.0.0'; id: string; title: string; updatedAt: number;
  now: Instrument; /** The other hand of A/B. */ other: Instrument | null;
  locks: GeneId[]; versions: Version[]; cards: SoundCard[];
  context: { song: string | null; work?: string; seat: 'melody' | 'harmony' | 'bass' | 'answer' };
}
