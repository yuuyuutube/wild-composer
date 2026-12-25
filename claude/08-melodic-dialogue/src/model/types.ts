/** MELODIC DIALOGUE's own words. Notes, song, sound and player are the shared kit formats. */
import type { Profile, Relation, Reply } from '@kit/profile';
import type { Instrument } from '@kit/instrument';
import type { Ground, Hit, Lane, Note } from '@kit/types';
import type { Feel } from '@kit/theory';
import type { Key } from '@kit/theory';
export type { Profile, Relation, Reply };

export interface Range { a: number; b: number }
/** One speaking voice: a lane with a person behind it. `player` null = you play it. */
export interface Voice extends Lane { player: string | null; lock: boolean; /** Phrases nobody may change. */ held: Range[]; muted: boolean; solo: boolean }

// ── listening (§06): everything points back to the notes it was read from ──
export interface Phrase extends Range { id: string; notes: string[]; /** Why it was cut here. */ why: string; /** How sure, 0…1. You can correct it. */ sure: number; ending: 'closed' | 'open' | 'unknown'; byYou?: boolean }
export interface Motif { id: string; name: string; /** Where it first appears. */ voice: string; notes: string[]; /** Shape without key or place: onsets in beats from its start, steps in scale degrees when known, else semitones. */ beats: number[]; steps: number[]; lens: number[]; seen: Array<{ voice: string; t: number; how: 'same' | 'moved' | 'rhythm' | 'turned' | 'shape' }>; sure: number; byYou?: boolean }
export interface Heard {
  voice: string; range: [number, number]; mean: number; /** Notes in each bar. */ density: number[]; accents: string[];
  phrases: Phrase[]; /** Silence long enough to answer in. */ gaps: Range[]; contour: 'rises' | 'falls' | 'arch' | 'valley' | 'level' | 'waves'; busiest: number; role: 'lead' | 'support' | 'bass' | 'texture'; roleSure: number;
}
export interface Listening { voices: Heard[]; motifs: Motif[]; /** How many voices sound, per half beat. */ together: number[]; /** Places where nobody speaks. */ open: Range[]; notes: string[] }

// ── asking ──
export interface Magnet {
  harmony: 'chord' | 'scale' | 'color' | 'free';
  time: 'gaps' | 'partly' | 'trade' | 'own' | 'free';
  place: 'apart' | 'near' | 'above' | 'below' | 'cross';
  motif: 'imitate' | 'extend' | 'vary' | 'contrast' | 'own' | 'free';
  /** Notes per bar when 'custom'. */
  density: 'minimal' | 'sparse' | 'balanced' | 'busy' | 'custom'; perBar: number;
}
export type StyleRule = 'open' | 'pop' | 'jazz' | 'species';
export type GardenId = 'similar' | 'contrary' | 'oblique' | 'parallel' | 'rhythm' | 'register' | 'independent' | 'imitation' | 'delayed' | 'canon' | 'sustained' | 'contrast';
export interface GardenDef { id: GardenId; name: string; what: string; /** counterpoint, parallel harmony, countermelody or filling: they are not the same thing. */ kind: 'counterpoint' | 'harmony' | 'counterline' | 'filling'; note: string }
export type OrderId = 'less' | 'space' | 'followme' | 'dontfollow' | 'answer' | 'keepmotif' | 'develop' | 'yourlead' | 'together' | 'bassonly' | 'groove' | 'softer' | 'contrast' | 'back' | 'three';
export interface OrderDef { id: OrderId; say: string; /** What will really change. */ does: string; needsPlayer: boolean }

/** What a voice is asked to do. Locked notes and held phrases always survive. */
export interface Ask {
  ground: Ground; voices: Voice[]; /** Who speaks (must be in voices). */ who: string; range: Range;
  player: Profile;
  /** Which phrase or voice is being answered. */
  to?: { voice: string; range: Range };
  reply?: Reply; relation?: Relation; garden?: GardenId; rule?: StyleRule;
  /** Reply timing: beats after the other stops (can overlap when negative) and length in beats. */
  wait?: number; length?: number;
  magnet?: Magnet; orders?: OrderId[]; motif?: Motif;
  seed: number;
}
export interface Take { id: string; notes: Note[]; name: string; /** What it did with what it heard: true of the notes. */ why: string; /** Real source notes, when something was quoted. */ from?: { memory?: string; voice: string; notes: string[]; how: string }; by: string; silent?: boolean; /** Drums, for the drum seat (notes stay empty). */ hits?: Hit[]; /** A sound that suits it (06 library id): a suggestion, never applied unasked. */ sound?: string; /** Sounding range in the song. */ range: Range }

// ── memory (§17): only things that really happened in this project ──
export interface Memory { id: string; at: number; kind: 'yours' | 'reply' | 'took' | 'passed' | 'liked' | 'kept'; by: string | null; name: string; notes: Note[]; /** Where it sounded. */ range: Range; voice: string; from?: string; /** Drums of a drum take. */ hits?: Hit[] }
export interface Turn extends Range { lead: string | 'both' | 'all'; quiet: string[] }
/** `ground`: which kept background it was played over (see TalkProject.grounds); absent = the current one. */
export interface Round { id: string; at: number; name: string; voices: Voice[]; drums?: Hit[]; turns: Turn[]; note: string; parent: string | null; ground?: string }

// ── the library (§20) ──
export type ExchangeKind = 'answer' | 'imitate' | 'contrary' | 'parallel' | 'delay' | 'canon' | 'counter' | 'bass' | 'rhythm' | 'fill' | 'riff' | 'solos' | 'drone' | 'ending';
/** Hand-written pieces for several voices. `text` is kit/src/line.ts notation. */
export interface Exchange {
  id: string; name: string; kind: ExchangeKind; bpm: number; feel: Feel; key: Key; chords: string; groove?: string;
  voices: Array<{ id: string; name: string; role: 'melody' | 'answer' | 'bass' | 'harmony'; sound: string; player?: string; text: string; gain?: number }>;
  /** Real links between voices, in beats from the start. */
  links: Array<{ from: { voice: string; at: number; len: number }; to: { voice: string; at: number; len: number }; how: string }>;
  /** What to listen for (true of these notes), and what to try with it. */
  listen: string; use: string; license: string;
}

// ── the project ──
/** A take waiting for your decision. `quiet`: voices it suggests to rest meanwhile. */
export interface Offer { take: Take; who: string; range: Range; quiet?: string[] }
export interface TalkProject {
  format: 'claude-melodic-dialogue'; version: '1.0.0'; id: string; title: string; updatedAt: number;
  ground: Ground; voices: Voice[]; turns: Turn[]; memory: Memory[]; rounds: Round[]; round: string | null;
  /** Corrections to what the listening engine heard. */
  heard: { phrases: Record<string, Phrase[]>; motifs: Motif[] };
  /** Your own or changed players, by id. */
  players: Record<string, Profile>;
  /** Earlier backgrounds that saved rounds still belong to, by key. */
  grounds?: Record<string, Ground>;
  /** Takes that were shown and not decided on yet, newest last. */
  offers?: Offer[];
}
export interface BandSeat { seat: 'melody' | 'keys' | 'guitar' | 'bass' | 'drums' | 'answer' | 'extra'; player: string; inst: Instrument }
