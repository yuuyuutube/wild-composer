/** How far apart two cards of a step are, in what they play. Used by the tests and by docs/MATERIALS.md. */
import { matOf } from '../music/lib';
import type { Feel } from '../music/theory';
import type { CompDef, FormDef, RhythmDef, SceneId, Step } from '../music/types';
import { AROUND, soundOf } from './fixed';
import * as M from './measure';

export const feelOf = (scene: SceneId, step: Step, id: string): Feel => (step === 'rhythm' ? (matOf(scene, 'rhythm', id) as RhythmDef).feel : (matOf(scene, 'comp', step === 'comp' ? id : AROUND[scene].comp) as CompDef).feel);
/** `ok` is the least difference a listener must be given; `d` orders pairs from alike to unlike. */
export interface Gap { ok: boolean; d: number; say: string }
export function gapOf(scene: SceneId, step: Step, a: string, b: string): Gap {
  const A = soundOf(scene, step, a), B = soundOf(scene, step, b), x = A.music.at(-1)!, y = B.music.at(-1)!, fa = feelOf(scene, step, a), fb = feelOf(scene, step, b), n2 = (v: number) => v.toFixed(2);
  switch (step) {
    case 'comp': {
      const on = (s: typeof A, f: Feel) => ['harmony', 'bass'].flatMap((r) => M.cells(M.notesOf(s.music[0], r).map((n) => n.t), f).map((c) => r + c));
      const o = M.far(on(A, fa), on(B, fb)), c = M.far(M.chordPath(A.music[0], A.key.root), M.chordPath(B.music[0], B.key.root));
      return { ok: o >= 0.3 || (o >= 0.15 && c >= 0.4), d: o + c, say: `起音差 ${n2(o)}、和弦差 ${n2(c)}` };
    }
    // low / backbeat / time-keeping, whatever drum plays it: another drum on the same strokes is no difference
    case 'rhythm': { const d = M.far(M.drumMap(x.drums, fa), M.drumMap(y.drums, fb)); return { ok: d >= 0.18, d, say: `低中高聲部起音差 ${n2(d)}` }; }
    case 'melody': case 'second': { const p = M.notesOf(x, 'melody'), q = M.notesOf(y, 'melody'), o = M.far(M.cells(p.map((n) => n.t), fa), M.cells(q.map((n) => n.t), fb)), g = M.shapeGap(p, q); return { ok: o >= 0.3 || g >= 1.5, d: o + g / 6, say: `起音差 ${n2(o)}、輪廓差 ${n2(g)} 半音` }; }
    case 'form': { const p = (matOf(scene, 'form', a) as FormDef).secs.map(M.secKey), q = (matOf(scene, 'form', b) as FormDef).secs.map(M.secKey), n = p.filter((k, i) => k !== q[i]).length; return { ok: n >= 3, d: n / 7, say: `七段中 ${n} 段不同` }; }
    default: { const d = M.far(M.events(x), M.events(y)); return { ok: d >= 0.2, d, say: `最後四小節事件差 ${n2(d)}` }; }
  }
}
