/**
 * Material catalog types. Every material has a STABLE id (never renamed, never reused) — works
 * store ids, and the public order of scenes / cards is a separate list (see genres.ts), so moving
 * a card never changes what an old work sounds like.
 */
import type { CompStyle, VoiceRange } from './comp';
import type { Quality } from './theory';
import type { Steps } from './drums';
import type { MelodyDesign } from './melody';
import type { DevMethod } from './develop';
import type { BassMode, EndingKind, Feel, GenreId, SectionPlan } from './types';
export type { EndingKind };

export interface MatBase {
  id: string;
  /** Card title: what you hear, in a few words. */
  name: string;
  /** One line: the audible difference. */
  desc: string;
  /** Design basis (research note id + what was taken), for the manifest. */
  basis: string;
}

export interface HarmonyMat extends MatBase {
  prog: string;
  /** 0 = the progression lives in the major key, 9 = it centres on the relative minor. */
  home: 0 | 9;
  comp: CompStyle;
  bassMode: BassMode;
  compTimbre?: string;
  /** Contrast progression for quiet / bridge sections. */
  alt: string;
}

export interface RhythmMat extends MatBase {
  steps: Steps;
  fill: Steps;
  feel: Feel;
  tempo: number;
  bassMode?: BassMode;
  half?: boolean;
}

export interface MelodyMat extends MatBase { design: MelodyDesign }
export interface DevMat extends MatBase { method: DevMethod }
export interface ArrangeMat extends MatBase { sections: SectionPlan[] }

export interface EndingMat extends MatBase { kind: EndingKind }

export interface GenreDef {
  id: GenreId;
  /** Scene name shown to people. */
  scene: string;
  /** Internal direction (manifest / export only). */
  style: string;
  public: boolean;
  /** Salt for seeds: fixed forever per genre. */
  salt: number;
  keys: number[];
  lead: { timbre: string; lo: number; hi: number };
  double: { timbre: string };
  pad: { timbre: string; range: VoiceRange };
  bass: { timbre: string; center: number };
  compTimbre: string;
  /** Final chord colour of endings (quality suffix for I / vi). */
  finalMajor: Quality;
  finalMinor: Quality;
  mix: { lead: number; double: number; comp: number; pad: number; bass: number; drums: number };
  pan: { lead: number; double: number; comp: number; pad: number; bass: number };
  harmony: HarmonyMat[];
  rhythm: RhythmMat[];
  melodyA: MelodyMat[];
  melodyB: DevMat[];
  arrange: ArrangeMat[];
  ending: EndingMat[];
}

/** Section helper: S(label, mel, drums, bass, comp, pad, double, fill, level, extra). */
export function S(label: string, mel: SectionPlan['mel'], drums: SectionPlan['drums'], bass: 0 | 1, comp: 0 | 1 | 2, pad: 0 | 1, double: 0 | 1, fill: boolean, level: number, extra: Partial<SectionPlan> = {}): SectionPlan {
  return { label, mel, drums, bass, comp, pad, double, fill, level, ...extra };
}
