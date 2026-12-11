/**
 * 03 RHYTHM STAMP — native work model (local, not a shared contract; WRF is the shared one).
 *
 *   Work      one rhythm workspace: the pad kit (voices), a FAMILY of patterns (原版 / 安靜 /
 *             高潮 / 過門 …), an optional accompaniment (a WMF work kept exactly as received)
 *             and the recording / editing settings.
 *   Pattern   one editable rhythm = one WRF document when exported. Hits are concrete and final
 *             (already swung, already played), never re-generated from a name.
 *   Take      one recorded pass. Its raw hits are kept on the take even after edits, so the
 *             original playing can always come back.
 *
 * Positions are ticks (960 per quarter, 4/4). Seconds are derived, never stored.
 */
import type { Project } from '@core/domain/types';
import type { DrumVoice, GrooveSettings, MetronomeSound } from '@core/domain/grooves';
import type { Extensions, WrfDoc, WrfRole } from '../contracts/wrf';

export const WORK_FORMAT = 'claude.wild-composer.rhythm';
export const WORK_SCHEMA = 1;
export const BAR = 3840;
export const BEAT = 960;
export const PADS = 16;
export const EXT = 'claude.wild-composer';

export interface PadVoice {
  id: string;
  name: string;
  role: WrfRole;
  /** The synthesized sound this voice plays (shared core kit). */
  sound: DrumVoice;
  gain: number;
  mute: boolean;
  solo: boolean;
  /** Position on the 4×4 (0–15, row by row), or -1 for an extra voice that is not on a pad. */
  pad: number;
  /** The sculptor leaves this voice alone (quantize, swing, density). */
  locked?: boolean;
  /** Unknown WRF voice extensions, kept verbatim. */
  extensions?: Extensions;
}

export interface Hit {
  id: string;
  voiceId: string;
  /** Final position (may be off-grid). */
  tick: number;
  velocity: number;
  /** Where it was actually played (recorded hits), for 「回到原本的時間」. */
  raw?: number;
  takeId?: string;
  /** Silent but kept (exported as velocity 0, the level kept in an extension). */
  muted?: boolean;
  /** The sculptor leaves locked hits alone. */
  locked?: boolean;
  /** The swing this hit carries (g = the subdivision swung, r = long:short ratio 0.5–0.75). */
  sw?: { g: 240 | 480; r: number };
  extensions?: Extensions;
}

export interface RawHit { id: string; voiceId: string; tick: number; velocity: number }

export interface Take {
  id: string;
  label: string;
  createdAt: number;
  /** Voices played in this pass. */
  voiceIds: string[];
  /** The pass exactly as played (ticks inside the pattern), never edited. */
  raw: RawHit[];
  /** Latency compensation applied to this take's hits (ticks earlier than played); absent = none. */
  latencyTicks?: number;
  /** false = this take's hits were put back to the time as played (only meaningful with latencyTicks). */
  compensated?: boolean;
}

export type FamilyRole = 'original' | 'quiet' | 'peak' | 'fill' | 'ending' | 'variant';
export const FAMILY_NAMES: Record<FamilyRole, string> = {
  original: '原版',
  quiet: '安靜版',
  peak: '高潮版',
  fill: '過門',
  ending: '結尾',
  variant: '變體',
};

export interface Lineage {
  op: string;
  label: string;
  /** Pattern id it was made from. */
  from: string | null;
  params?: Record<string, unknown>;
}

export interface PatternSource {
  kind: 'blank' | 'groove' | 'wrf' | 'stamp' | 'wizard' | 'derived' | 'demo';
  title: string;
  grooveId?: string;
  variant?: number;
  fileName?: string;
}

export interface Pattern {
  /** Also the WRF id when exported. */
  id: string;
  name: string;
  lengthTicks: number;
  hits: Hit[];
  /** Voices that belong to this pattern even without hits (an imported WRF's voices). */
  voiceIds?: string[];
  takes: Take[];
  /** The swing feel the hits currently carry (hits are stored swung; a new swing first unswings). */
  swing?: { grid: 240 | 480; ratio: number } | null;
  /** Family: the pattern it grew from (null = a root). */
  parentId: string | null;
  familyRole: FamilyRole;
  lineage: Lineage | null;
  source: PatternSource;
  createdAt: number;
  /** Unknown WRF top-level extensions, kept verbatim. */
  extensions?: Extensions;
}

export interface Accompaniment {
  title: string;
  source: { tool: '01' | '02' | '04' | '05' | 'file' | 'demo'; fileName?: string; workKey?: string };
  /** The music, kept exactly as received (a WMF v0.1 project). */
  wmf: Project;
  gain: number;
  /** The source work's own drums (01/02 groove companion), for comparison only. */
  groove: (GrooveSettings & { volume: number }) | null;
  /** 04 selections may bring a rhythm too (a WRF), offered as a pattern. */
  rhythm?: WrfDoc | null;
  /** What could not be brought (said plainly). */
  notes?: string[];
}

export type GridId = '4' | '8' | '16' | '32' | '8t' | '16t' | 'free';
export const GRID_TICKS: Record<GridId, number> = { '4': 960, '8': 480, '16': 240, '32': 120, '8t': 320, '16t': 160, free: 0 };
export const GRID_NAMES: Record<GridId, string> = { '4': '1/4', '8': '1/8', '16': '1/16', '32': '1/32', '8t': '1/8 三連音', '16t': '1/16 三連音', free: '自由' };

export type VelocityMode = 'soft' | 'mid' | 'strong';
export const VELOCITY_OF: Record<VelocityMode, number> = { soft: 0.42, mid: 0.72, strong: 0.95 };

export interface WorkSettings {
  grid: GridId;
  metronome: MetronomeSound | 'off';
  countIn: boolean;
  /** Overdub: each loop pass becomes its own take. */
  loopRecord: boolean;
  velocity: VelocityMode;
  /** Computer keys play pads. */
  keys: boolean;
  /** Hold a pad to repeat it on the grid (explicit opt-in). */
  roll: boolean;
  /** Bars kept for 「剛剛那段我要」 (P1). */
  lookback: 1 | 2 | 4 | 8;
  /** Measured tap latency in ms (P1), applied only to new takes when on. */
  latencyMs: number;
  latencyOn: boolean;
}

export const DEFAULT_SETTINGS: WorkSettings = {
  grid: '16', metronome: 'wood', countIn: true, loopRecord: true, velocity: 'mid', keys: true, roll: false,
  lookback: 2, latencyMs: 0, latencyOn: false,
};

export interface Work {
  format: typeof WORK_FORMAT;
  schema: typeof WORK_SCHEMA;
  id: string;
  title: string;
  tempoBpm: number;
  kitId: string;
  voices: PadVoice[];
  patterns: Pattern[];
  activeId: string;
  accompaniment: Accompaniment | null;
  settings: WorkSettings;
  /** Wizard progress (null = not in the wizard). Same data as the studio. */
  wizard: WizardState | null;
  /** Where a 04 hand-over came from, so the result can go back. */
  return04?: { songId: string; clipId: string | null; sectionId: string | null; title: string } | null;
  /** Where a 01/02 hand-over came from. */
  returnTo?: { tool: '01' | '02'; title: string; workKey?: string } | null;
  createdAt: number;
  updatedAt: number;
  extensions?: Extensions;
}

export type WizardStep = 'listen' | 'sounds' | 'skeleton' | 'layers' | 'compare' | 'family' | 'home';
export const WIZARD_STEPS: WizardStep[] = ['listen', 'sounds', 'skeleton', 'layers', 'compare', 'family', 'home'];

export interface WizardState {
  step: WizardStep;
  /** Voices chosen in step 2 (shown first on the pads). */
  chosen: string[];
  /** Which start the person took. */
  start: 'music' | 'groove' | 'blank' | 'pattern' | null;
}
