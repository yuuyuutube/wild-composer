/**
 * 04 MUSIC COLLAGE — local arrangement model (not a shared contract).
 *
 *   Block    an immutable source snapshot (a WMF project) + its parts (one per source track,
 *            plus the drums when the source had a groove). Editing never changes a block:
 *            a variation makes a NEW block whose parentIds point back.
 *   Section  a storyboard card: a contiguous stretch of the song, in order.
 *   Lane     a player (row): role, name, volume, mute/solo, pan, optional timbre.
 *   Clip     one use of ONE block part on ONE lane, placed inside a section. A whole
 *            ensemble placed at once becomes several clips sharing a groupId (the explicit
 *            source → destination mapping).
 *   Transition  what happens at the seam after a section.
 *
 * Every position is in ticks (960 per quarter, 4/4, fixed tempo per song). Seconds are
 * derived, never stored.
 */
import type { Project } from '@core/domain/types';
import type { GrooveSettings } from '@core/domain/grooves';

export const SONG_FORMAT = 'claude.wild-composer.collage';
export const SONG_SCHEMA = 1;
export const BAR = 3840;
/** 01 MELODY PAINT takes clips of up to 16 bars (01 P2). */
export const MAX_TO_01 = 16 * BAR;
export const BEAT = 960;

export type Role = 'melody' | 'harmony' | 'bass' | 'drums' | 'response' | 'other' | 'unknown';
export const ROLES: Role[] = ['melody', 'response', 'harmony', 'bass', 'drums', 'other', 'unknown'];
export const ROLE_NAMES: Record<Role, string> = {
  melody: '主旋律',
  harmony: '和聲',
  bass: '低音',
  drums: '鼓',
  response: '回應',
  other: '其他聲音',
  unknown: '未分類',
};

/** Drums are a part too: the groove the source work played with. */
export const GROOVE_PART = '__groove';

export interface Part {
  /** Source track id, or GROOVE_PART. */
  id: string;
  name: string;
  role: Role;
  noteCount: number;
}

export interface BlockGroove extends GrooveSettings {
  /** 0..1 like 02's groove volume. */
  volume: number;
}

/** Tools 04 can read works from on the same site (03 / 05: adapter ready, tools not built yet). */
export type SiblingTool = '01' | '02' | '03' | '05' | '07' | '08';
export type SourceTool = SiblingTool | '04' | 'file' | 'reference' | 'demo' | 'groove';

export interface Block {
  /** Revision id: unique, its music never changes. */
  id: string;
  /** Family (asset) id shared by a block and the variations made from it. */
  familyId: string;
  parentIds: string[];
  name: string;
  createdAt: number;
  source: { tool: SourceTool; title: string; workKey?: string; fileName?: string };
  /** How it was made from its parent (variations). */
  transform?: { op: string; label: string; partId?: string; params?: Record<string, unknown> };
  /** The music: a WMF v0.1 melody project, kept exactly as received / made. */
  snapshot: Project;
  parts: Part[];
  /** The source's drums (02 / 01 groove companion), concrete settings. */
  groove: BlockGroove | null;
  tempoBpm: number;
  lengthTicks: number;
  color: number;
  tags: string[];
  fav: boolean;
}

export interface Section {
  id: string;
  title: string;
  lengthTicks: number;
  /** Linear gain for everything in this section (1 = as is). */
  gain: number;
  color: number;
}

export interface Lane {
  id: string;
  role: Role;
  name: string;
  gain: number;
  mute: boolean;
  solo: boolean;
  /** −1 … 1. */
  pan: number;
  /** Locked lanes are skipped by sculpt suggestions and transitions. */
  locked: boolean;
  /** Timbre id from the shared library, or null = each clip's own sound. */
  timbre: string | null;
}

export interface Clip {
  id: string;
  /** Clips placed together (an ensemble) share a group; they can still be edited one by one. */
  groupId: string;
  blockId: string;
  partId: string;
  laneId: string;
  sectionId: string;
  /** Ticks from the section start. May spill past the section end (shown, never hidden). */
  at: number;
  /** Where in the source the clip starts (trim from the front). */
  offset: number;
  /** Ticks of SOURCE time used (the clip sounds for length × scale). */
  length: number;
  /** Time scale (2 = twice as slow). Default 1. */
  scale: number;
  gain: number;
  /** Erased (silent) ranges in clip time [a, b), sorted and merged. Never deletes notes. */
  erased: Array<[number, number]>;
}

export type TransitionKind =
  | 'direct' // 直接切換
  | 'breath' // 留一口氣（插入休止）
  | 'fadein' // 漸漸浮現
  | 'fadeout' // 回聲般退場
  | 'hush' // 突然安靜
  | 'fill' // 鼓手過門 (P1)
  | 'preview' // 下一幕預告 (P1)
  | 'falseend' // 假結局 (P1)
  | 'reunion' // 重逢 (P1)
  | 'bridge'; // 和聲橋梁 (P1)

export interface Transition {
  id: string;
  /** The seam right after this section. */
  afterSectionId: string;
  kind: TransitionKind;
  /** How many beats the effect spans. */
  beats: number;
  /** Affected lanes; empty = every unlocked lane. */
  laneIds: string[];
  /** 和聲橋梁: which lean, and the chord's name (the notes live in the added clips). */
  style?: 'dominant' | 'chromatic' | 'sus';
  chord?: string;
  /** Clips this transition added (preview / reunion / bridge); removed with it. */
  addedClipIds?: string[];
}

export interface Song {
  format: typeof SONG_FORMAT;
  schema: typeof SONG_SCHEMA;
  id: string;
  title: string;
  tempoBpm: number;
  ppq: 960;
  meter: [4, 4];
  sections: Section[];
  lanes: Lane[];
  clips: Clip[];
  transitions: Transition[];
  /** Every block a clip uses, embedded: removing it from the library never breaks the song. */
  blocks: Block[];
  master: number;
  /** End of the song: let the last sounds ring out, or stop exactly at the last bar. */
  tail: 'natural' | 'exact';
  /** The block chosen as the main theme (wizard step 1), if any. */
  themeId: string | null;
  /** Blocks picked as seeds (provenance). */
  seedIds: string[];
  createdAt: number;
  updatedAt: number;
  /** Unknown keys from a newer/other version are kept. */
  extensions?: Record<string, unknown>;
}

export const COLORS = ['#e5482f', '#e9a23b', '#4e8a5f', '#3d6fb4', '#8a5fb0', '#c45c8e', '#2f8f8a', '#7b6a58'];
export const SECTION_COLORS = ['#f3d9c9', '#f0e2b6', '#d7e6cf', '#cfdcee', '#e2d4ec', '#f0d3df', '#cde6e2', '#e6ddd0'];
