/**
 * Fixed conditions of the listening room: one seed, no transposition, and the same surrounding cards for every card in
 * a step, so the only thing that changes between two cards is the card. Nothing here touches the piece database.
 */
import { SCENE_NAMES, LIB, matOf } from '../music/lib';
import { ending, firstSeven } from '../music/render';
import { NAMES, mod, type Feel, type Key } from '../music/theory';
import { choiceOf, loops, newPiece, preview, render, type Picks, type Piece } from '../state/piece';
import { STEPS, type CompDef, type Mat, type RhythmDef, type SceneId, type SectionMusic, type Step } from '../music/types';

export const LAB_SEED = 20261225;
export const STEP_NAMES: Record<Step, string> = { comp: '伴奏', rhythm: '節奏', melody: '主旋律', second: '第二段旋律', form: '整首安排', ending: '結尾' };

/** The surroundings, by id (never by position: the order on screen may change). */
export const AROUND: Record<SceneId, Record<Step, string>> = {
  bistro: { comp: 'bs-c-two', rhythm: 'bs-r-ride', melody: 'bs-m-ask', second: 'bs-s-higher', form: 'bs-f-aaba', ending: 'bs-e-land' },
  fest: { comp: 'fs-c-ring', rhythm: 'fs-r-eight', melody: 'fs-m-hook', second: 'fs-s-rise', form: 'fs-f-build', ending: 'fs-e-stop' },
  isekai: { comp: 'is-c-royal', rhythm: 'is-r-four', melody: 'is-m-theme', second: 'is-s-higher', form: 'is-f-classic', ending: 'is-e-again' },
};
/** Straight rhythms of the bistro need a straight band around them. */
export const STRAIGHT_COMP = 'bs-c-bossa';

export const cardsOf = (scene: SceneId, step: Step, feel?: Feel): Mat[] => {
  const all = LIB[scene][step] as Mat[];
  return step === 'rhythm' && feel ? (all as RhythmDef[]).filter((r) => r.feel === feel) : all;
};
export const hasFeels = (scene: SceneId, step: Step) => step === 'rhythm' && new Set(LIB[scene].rhythm.map((r) => r.feel)).size > 1;

/** What is chosen around the card: the steps before it (a preview never needs the later ones). */
export function aroundOf(scene: SceneId, step: Step, id?: string): Picks {
  const a: Picks = {};
  for (const s of STEPS.slice(0, STEPS.indexOf(step))) a[s] = AROUND[scene][s];
  if (step === 'rhythm' && id && (matOf(scene, 'rhythm', id) as RhythmDef).feel !== matOf(scene, 'comp', a.comp!).feel) a.comp = STRAIGHT_COMP;
  return a;
}
export function fixedPiece(scene: SceneId, step: Step, id: string): Piece {
  const p: Piece = { ...newPiece(scene, LAB_SEED), id: `lab-${id}`, createdAt: 0, updatedAt: 0, shift: 0 };
  return { ...p, picks: aroundOf(scene, step, id) };
}

export interface Sound { music: SectionMusic[]; bpm: number; key: Key; scene: SceneId; loop: boolean }
/** Exactly what the main app plays for a card, under the fixed conditions. */
export function soundOf(scene: SceneId, step: Step, id: string): Sound {
  return { ...preview(fixedPiece(scene, step, id), step, id), scene, loop: loops(step) };
}
/** The whole 32 bars with this card in it (arrangements and endings). */
export function wholeOf(scene: SceneId, step: Step, id: string): Sound {
  const p = fixedPiece(scene, step, id), all: Picks = { ...AROUND[scene], ...p.picks, [step]: id };
  const done = render({ ...p, picks: all });
  return { music: done.music!, bpm: done.bpm, key: done.key, scene, loop: false };
}
/** The last section alone, for measuring. */
export const endingOf = (scene: SceneId, id: string): SectionMusic => { const c = choiceOf(fixedPiece(scene, 'ending', id), { ending: id }), s = firstSeven(c); return ending(c, c.ending!, { from: s[6].parts.find((x) => x.role === 'melody')?.notes.at(-1)?.p }); };

export const keyName = (k: Key) => `${NAMES[mod(k.root)]} ${MODES[k.scale.join()] ?? ''}`.trim();
const MODES: Record<string, string> = { '0,2,4,5,7,9,11': '大調', '0,2,3,5,7,8,10': '小調', '0,2,3,5,7,9,10': '多利亞調式', '0,2,4,5,7,9,10': '混合利底亞調式' };

/** One plain line that says what stays the same. */
export function conditionLine(scene: SceneId, step: Step, feel?: Feel): string {
  const name = (s: Step, id: string) => `${STEP_NAMES[s]}「${matOf(scene, s, id).name}」`;
  if (step === 'comp') return '每張都不移調，用自己的速度，沒有鼓和旋律。';
  const a = aroundOf(scene, step, step === 'rhythm' && feel === 'straight' ? cardsOf(scene, 'rhythm', 'straight')[0].id : undefined);
  const c = matOf(scene, 'comp', a.comp!) as CompDef, held = (Object.keys(a) as Step[]).map((s) => name(s, a[s]!)).join('、');
  return `每張都固定：每分鐘 ${c.bpm} 拍，${keyName({ root: c.key, scale: c.scale })}，${held}。`;
}
export { SCENE_NAMES };
