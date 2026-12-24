import type { CompDef, EndingDef, FormDef, Mat, MelodyDef, RhythmDef, SceneId, SecondDef, Step } from '../types';
import * as bistro from './bistro';
import * as fest from './fest';
import * as isekai from './isekai';
import { ENDINGS, FORMS, SECONDS } from './shape';

export interface SceneLib { comp: CompDef[]; rhythm: RhythmDef[]; melody: MelodyDef[]; second: SecondDef[]; form: FormDef[]; ending: EndingDef[] }
const of = (s: SceneId, m: { COMPS: CompDef[]; RHYTHMS: RhythmDef[]; MELODIES: MelodyDef[] }): SceneLib => ({ comp: m.COMPS, rhythm: m.RHYTHMS, melody: m.MELODIES, second: SECONDS[s], form: FORMS[s], ending: ENDINGS[s] });
export const LIB: Record<SceneId, SceneLib> = { bistro: of('bistro', bistro), fest: of('fest', fest), isekai: of('isekai', isekai) };
/** Order on screen, kept apart from the ids. */
export const SCENES: SceneId[] = ['bistro', 'fest', 'isekai'];
export const SCENE_NAMES: Record<SceneId, string> = { bistro: '餐酒館', fest: '音樂祭', isekai: '異世界' };
export const matOf = <K extends Step>(s: SceneId, step: K, id: string): SceneLib[K][number] => { const m = (LIB[s][step] as Mat[]).find((x) => x.id === id); if (!m) throw new Error(`沒有這個素材：${id}`); return m as SceneLib[K][number]; };
