/**
 * MELODY GARDEN local model (spec §14.1 — intent, not a new exchange format).
 *
 * A melody line is a list of core WMF notes on one track (`trackId` is always `LEAD`)
 * plus an explicit clip length (rests at either end are real and are kept). Everything
 * here is plain data: no DOM, no AudioContext.
 */
import type { CurvePoint, Mode, Note, Patch, Project } from '@core/domain/types';
import type { GrooveSettings } from '@core/domain/grooves';
import type { GuideStrength } from '@core/harmony/guide';

export const LEAD = 'lead';
export const BAR = 3840;
export const BEAT = 960;
export const SIXTEENTH = 240;
export const GARDEN_FORMAT = 'claude.wild-composer.garden';
export const GARDEN_SCHEMA = 1;
/** Every algorithm writes this with what it made; old results are never regenerated. */
export const ENGINE_VERSION = 'garden-engine/1';

export type { CurvePoint, Note };

export interface Mel {
  notes: Note[];
  lengthTicks: number;
}

/** Who made a revision. Shown as such: hand edits are never presented as generated. */
export type Origin = 'seed' | 'human' | 'rule' | 'import' | 'gym' | 'cross' | 'grow';
export const ORIGIN_NAMES: Record<Origin, string> = {
  seed: '種子',
  human: '親手',
  rule: '演化候選',
  import: '匯入',
  gym: '實驗室',
  cross: '雜交',
  grow: '生長',
};

export interface Op {
  kind: string;
  /** Plain words for the UI. */
  label: string;
  params?: Record<string, unknown>;
}

// ── locks (§5.1) ─────────────────────────────────────────────────────────

/**
 * Each lock has ONE exact meaning (written in `describeLocks`):
 *  pitch 'exact'    — the ordered list of pitches (with their curves) and the note count stay.
 *  pitch 'relative' — the ordered intervals stay; the whole line may move (P1).
 *  rhythm 'exact'   — every onset and the note count stay.
 *  rhythm 'ratio'   — the onsets keep their proportions inside the clip (P1).
 *  duration 'exact' — every note length (and so every rest) stays.
 *  expression       — every velocity stays.
 *  range            — every changed or new note sounds inside [low, high] (curve included).
 *  protect          — notes touching these spans stay exactly as they are and nothing new lands there.
 */
export interface LockSpec {
  pitch: 'free' | 'exact' | 'relative';
  rhythm: 'free' | 'exact' | 'ratio';
  duration: 'free' | 'exact';
  expression: 'free' | 'exact';
  range: { low: number; high: number } | null;
  protect: Array<{ startTick: number; endTick: number }>;
  /** Notes protected by id (the person's 「保護這幾個音」). */
  protectIds: string[];
}

export const NO_LOCKS: LockSpec = { pitch: 'free', rhythm: 'free', duration: 'free', expression: 'free', range: null, protect: [], protectIds: [] };

// ── environments (§9) ───────────────────────────────────────────────────

export type PitchWorld = 'scale' | 'guide' | 'pentatonic' | 'wholetone' | 'octatonic' | 'free';

/** Candidate preferences an environment really applies (soft; locks and freedom always win). */
export interface EnvPrefs {
  world: PitchWorld;
  /** 0..1: prefer steps over leaps. */
  smooth: number;
  /** −1 sparser … +1 denser. */
  density: number;
  /** 0..1: likelihood of longer rests. */
  rests: number;
  /** 0..1: push onsets off the beat. */
  syncopation: number;
  /** Semitones the register leans (−12…+12). */
  register: number;
  /** Lengthen notes (×). */
  lengthen: number;
  /** Add glides (pitch curves) to new / moved notes (only where freedom allows). */
  glide: boolean;
  /** Passing notes may use the chord's colour tones. */
  colorTones: boolean;
  /** Group sixteenths 3+3+2 across the bar. */
  crossGroup: boolean;
  /** 0..1: velocity / range spread (storm). */
  spread: number;
}

export interface Environment {
  id: string;
  /** Preset id ('bright', 'forest', …) or 'mine' / 'none'. */
  presetId: string;
  name: string;
  /** The backing as a WMF project (backing tracks + 02 harmony extension when known); null = no backing. */
  backing: Project | null;
  /** Drums: a preset groove or a rhythm of one's own (WRF), played as written. */
  groove: { on: boolean; settings: GrooveSettings; volume: number } | null;
  /** How the backing fills a longer melody: repeat it, play once then silence, or nothing. */
  repeat: 'loop' | 'once';
  prefs: EnvPrefs;
  /** The tempo this world was made at (the garden's tempo is what plays; see notes). */
  tempoBpm: number;
  /** What it really does, in plain words (shown on the card). */
  conditions: string[];
  source?: { kind: 'preset' | 'wmf' | 'wrf' | 'sibling' | 'handoff'; title: string; fileName?: string; tool?: string; trackIds?: string[] };
  /** The WRF it came from, kept verbatim for re-export. */
  wrf?: unknown;
}

// ── revisions, journeys, the garden ─────────────────────────────────────

export interface Source {
  kind: 'curated' | 'stamp' | 'dice' | 'blank' | 'wmf' | 'wrf' | 'sibling' | 'handoff' | 'rhythm-first' | 'backup';
  id?: string;
  title?: string;
  tool?: string;
  fileName?: string;
  trackId?: string;
  range?: { a: number; b: number };
  /** Extensions of the source work kept verbatim (e.g. 04's way back). */
  extensions?: Record<string, unknown>;
}

export interface Revision {
  id: string;
  parentIds: string[];
  createdAt: number;
  mel: Mel;
  patch: Patch;
  op: Op;
  origin: Origin;
  algorithmVersion?: string;
  randomSeed?: number;
  lockSpec?: LockSpec;
  envId?: string | null;
  /** What changed (plain words), and what stayed. */
  summary?: { changed: string[]; kept: string[] };
  source?: Source;
  name: string;
  tags: string[];
  userNotes: string;
  /** In the herbarium (標本館). */
  collected: boolean;
  /** Hidden from lists (never deleted while something uses it). */
  archived: boolean;
  /** Seed category for curated seeds. */
  category?: string;
}

export interface Clip {
  id: string;
  /** null = a silent clip of `gapBefore` length only. */
  revId: string | null;
  /** Ticks of the revision used: [a, b). Defaults to the whole clip. */
  a: number;
  b: number;
  /** Silence after this clip (ticks). */
  gapAfter: number;
  label: string;
}

export interface Journey {
  id: string;
  title: string;
  clips: Clip[];
}

export type WizardPath = 'blank' | 'melody' | 'backing' | 'habit';
export type WizardStep = 'seed' | 'world' | 'evolve' | 'keep' | 'touch' | 'next' | 'journey' | 'home';

export interface WizardState {
  path: WizardPath;
  step: WizardStep;
  /** Decisions so far (revision / env / journey ids). */
  seedId: string | null;
  envId: string | null;
  keptIds: string[];
  locks: LockSpec;
  touchedId: string | null;
  nextId: string | null;
  journeyId: string | null;
  /** For 「我老是想到熟悉的歌」: which game started it. */
  game?: 'three' | 'forbidden' | 'unfinished';
  /** Steps the person skipped (they can go back). */
  skipped: WizardStep[];
  /** Backings to compare (「比較在三個和聲版本上的聽感」). */
  compareEnvIds: string[];
  startedAt: number;
}

export type WorkMode = 'wizard' | 'studio' | 'lab' | 'herbarium';

export interface Garden {
  format: typeof GARDEN_FORMAT;
  localSchemaVersion: typeof GARDEN_SCHEMA;
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  tempoBpm: number;
  /** The revision being looked at / bred from. */
  selectedId: string | null;
  revisions: Revision[];
  environments: Environment[];
  /** The world it grows in now (null = no backing). */
  envId: string | null;
  journeys: Journey[];
  journeyId: string | null;
  wizard: WizardState | null;
  mode: WorkMode;
  /** 溫室／野生／無重力 (independent of the environment; hard rule for new notes). */
  freedom: Mode;
  /** 01's guide strength for drawing over a backing. */
  guide: GuideStrength;
  /** Voluntary private notes (「我喜歡的輪廓」…), never required. */
  journal: Array<{ at: number; text: string; revId?: string }>;
  /** The lead timbre for new seeds. */
  timbre: string;
}
