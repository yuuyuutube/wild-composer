/**
 * Wizard session: runs the pure flow (flow.ts) on the live work through the
 * controller. The wizard and free editing share the same work — every choice is
 * an ordinary undoable commit, and leaving the wizard at any point keeps
 * everything. 「上一步」 restores the work exactly as it was when that step began.
 */
import type { Project } from '@core/domain/types';
import { harmonyOf, removeRegion } from '@core/harmony/model';
import { randomSeed } from '@core/domain/rng';
import { addVersion, melodyNotes, regionsOf, versionsOf } from '../app/ops';
import type { Palette } from '../app/palette';
import { optionsFor, sketchShortcuts, spanFilled, stepsFor, type StepDef, type StepKind, type WizOption } from './flow';

export type WizardEntry = 'blank' | 'melody' | 'sketch' | 'continue';

export interface WizardState {
  entry: WizardEntry;
  steps: StepDef[];
  index: number;
  page: number;
  seed: number;
  picked: string | null;
  /** Work at the start of each step (for 上一步). */
  snapshots: Project[];
  /** Options computed for this step, and the work they were computed from. */
  options: WizOption[];
  shortcuts: WizOption[];
  base: Project | null;
  baseSel: string | null;
}

export const ENTRIES: Array<{ id: WizardEntry; name: string; hint: string; icon: string }> = [
  { id: 'blank', name: '從空白開始', hint: '先挑身體感和聲音，再一格一格放顏色', icon: 'plus' },
  { id: 'melody', name: '從我的旋律開始', hint: '帶入 01 畫的旋律，替它配上和聲', icon: 'upload' },
  { id: 'sketch', name: '從一張底稿開始', hint: '先選一個方向，一次放好，再慢慢調', icon: 'sketch' },
  { id: 'continue', name: '調整目前這首', hint: '直接從「調一格」開始', icon: 'sliders' },
];

export function current(w: WizardState): StepDef { return w.steps[w.index]; }

/** Recompute options when the step, page or the work changed (e.g. the user placed a chip by hand). */
export function refresh(pal: Palette, w: WizardState): WizardState {
  if (w.base === pal.project && w.baseSel === pal.sel && w.options.length + w.shortcuts.length > 0) return w;
  const step = current(w);
  const ctx = { seed: w.seed, page: w.page, privates: pal.privateDefs };
  const options = optionsFor(pal.project, step, ctx, pal.sel);
  const shortcuts = step.kind === 'colour' && (w.entry === 'sketch' || step.slot === 0 || step.slot === 1) ? sketchShortcuts(pal.project, step, ctx) : [];
  return { ...w, options: w.entry === 'sketch' && step.kind === 'colour' && step.slot === 0 ? shortcuts : options, shortcuts: w.entry === 'sketch' && step.slot === 0 ? [] : shortcuts, base: pal.project, baseSel: pal.sel };
}

function fresh(entry: WizardEntry, p: Project, index = 0): WizardState {
  return { entry, steps: stepsFor(p), index, page: 0, seed: randomSeed() % 1_000_000, picked: null, snapshots: [p], options: [], shortcuts: [], base: null, baseSel: null };
}

/** Start: each entry prepares the work, never destroying one you made. */
export async function start(pal: Palette, entry: WizardEntry): Promise<WizardState | null> {
  await pal.init();
  pal.cancelCandidate(false);
  if (entry === 'blank') {
    // a fresh 4-bar work (the current one stays in 作品)
    if (pal.regions.length || melodyNotes(pal.project).length) await pal.newWork();
    if (pal.project.lengthTicks !== 4 * 3840) await pal.setBars(4);
    return fresh(entry, pal.project);
  }
  if (entry === 'melody' || entry === 'sketch') {
    if (entry === 'melody' && !melodyNotes(pal.project).length) return null; // the UI opens the import dialog first
    if (pal.regions.length) {
      // never paint over a finished harmony: keep it as its own version (or, with three already, work on a copy)
      let p = addVersion(pal.project);
      const full = p === pal.project;
      if (full) { await pal.duplicateWork(`${pal.project.title} · 精靈`); p = pal.project; }
      let h = harmonyOf(p)!;
      for (const r of regionsOf(p)) { p = removeRegion(p, h, r.id); h = harmonyOf(p)!; }
      pal.commit(p, '精靈：新的和聲');
      pal.say(full ? '已經有三個版本了：精靈在一份複本上做，原本的作品不動' : `原本的和聲留在版本 ${versionsOf(p)!.list[0].name}`, 'info');
    }
    return fresh(entry, pal.project);
  }
  // continue: straight to 調一格
  const w = fresh(entry, pal.project);
  const k = w.steps.findIndex((s) => s.kind === 'shape');
  return { ...w, index: Math.max(0, k), snapshots: Array(Math.max(1, k + 1)).fill(pal.project) };
}

export function optionById(w: WizardState, id: string | null): WizOption | undefined {
  return [...w.options, ...w.shortcuts].find((o) => o.id === id);
}

/** Can 「下一步」 go on? Choice made, or (for a colour step) the spot was filled by hand, or steps that are fine without a pick. */
export function canNext(pal: Palette, w: WizardState): boolean {
  const s = current(w);
  if (w.picked) return true;
  if (s.kind === 'colour' || s.kind === 'ending') return spanFilled(pal.project, s.span);
  return s.kind !== 'done';
}

export function indexOf(w: WizardState, kind: StepKind): number { return w.steps.findIndex((s) => s.kind === kind); }
