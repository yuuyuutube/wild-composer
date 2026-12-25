/** The life of a sound: how loud it is at any moment, which stage it is in, and what dragging a point does. */
import { envAt as shapeAt, MIN_ATTACK, MIN_RELEASE } from '@core/audio/schedule';
import type { Recipe } from '@core/audio/recipe';
import type { Instrument } from '@kit/instrument';

export type Env = Recipe['env'];
export type PhaseId = 'attack' | 'decay' | 'sustain' | 'release' | 'over';
export interface Phase { id: PhaseId; name: string; /** 0…1 through this stage; the held stage counts towards the release. */ k: number }
export const PHASE_NAME: Record<PhaseId, string> = { attack: '起音', decay: '衰減', sustain: '持續', release: '放開', over: '結束' };
/** What can be set. The curve is straight between points, as in the sound engine. */
export const LIMITS = { a: [0.001, 8], d: [0.01, 12], s: [0, 1], r: [0.01, 10] } as const;
const clamp = (x: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, Number.isFinite(x) ? x : lo));

/** Envelope as played at this pitch: a sound with key-scaled decay fades faster up high. */
export const envOf = (r: Recipe, pitch = 60): Env => ({ ...r.env, a: Math.max(MIN_ATTACK, r.env.a), d: Math.max(0.001, r.env.d * (r.keyDecay ? Math.min(3, Math.max(0.25, 2 ** ((-r.keyDecay * (pitch - 60)) / 12))) : 1)), r: Math.max(MIN_RELEASE, r.env.r) });
/** 0…1 at `sec` after the note starts, for a note held `hold` seconds (Infinity = still held). */
export const envAt = (r: Recipe, sec: number, hold: number, pitch = 60): number => (sec < 0 ? 0 : shapeAt(sec, hold, envOf(r, pitch)));
export function phaseAt(r: Recipe, sec: number, hold: number, pitch = 60): Phase {
  const e = envOf(r, pitch), p = (id: PhaseId, k: number): Phase => ({ id, name: PHASE_NAME[id], k: Math.min(1, Math.max(0, k)) });
  if (sec < 0) return p('attack', 0); if (sec >= hold) return sec - hold < e.r ? p('release', (sec - hold) / e.r) : p('over', 1);
  if (sec < e.a) return p('attack', sec / e.a); if (sec < e.a + e.d) return p('decay', (sec - e.a) / e.d);
  if (e.s < 0.001) return p('over', 1); return p('sustain', Number.isFinite(hold) ? (sec - e.a - e.d) / Math.max(1e-6, hold - e.a - e.d) : 0);
}
/** The stage of the layer that is loudest right now: what a playhead over a layered sound should name. */
export function phaseOf(i: Instrument, sec: number, hold: number, pitch = 60): Phase { const on = i.layers.filter((l) => l.on), at = on.map((l) => ({ l, v: l.gain * envAt(l.recipe, sec - l.delay, hold, pitch) })).sort((a, b) => b.v - a.v)[0]; return at ? phaseAt(at.l.recipe, sec - at.l.delay, hold, pitch) : { id: 'over', name: PHASE_NAME.over, k: 1 }; }

/** Points to draw and drag: time in seconds from the note, level 0…1. */
export interface EnvPoint { id: 'a' | 'd' | 's' | 'r'; t: number; v: number; /** What moving it sideways / up and down changes. */ x: string | null; y: string | null }
export function pointsOf(e: Env, hold = Math.max(1, e.a + e.d * 1.3)): EnvPoint[] {
  const h = Math.max(hold, e.a + e.d); return [{ id: 'a', t: e.a, v: 1, x: '起音多久', y: null }, { id: 'd', t: e.a + e.d, v: e.s, x: '多久降下來', y: '按住時多大聲' }, { id: 's', t: h, v: e.s, x: null, y: '按住時多大聲' }, { id: 'r', t: h + e.r, v: 0, x: '放開後多久消失', y: null }];
}
/** Drag a point to (t, v). Only what that point means changes, inside LIMITS; points never pass each other. */
export function dragPoint(e: Env, id: EnvPoint['id'], t: number, v: number, hold = Math.max(1, e.a + e.d * 1.3)): Env {
  const h = Math.max(hold, e.a + e.d); if (id === 'a') return { ...e, a: clamp(t, LIMITS.a) }; if (id === 'd') return { ...e, d: clamp(t - e.a, LIMITS.d), s: clamp(v, LIMITS.s) }; if (id === 's') return { ...e, s: clamp(v, LIMITS.s) }; return { ...e, r: clamp(t - h, LIMITS.r) };
}
/** Set the envelope of one layer (or of all). Nothing else changes: same waves, same pitch. */
export const withEnv = (i: Instrument, env: Partial<Env>, layerId?: string): Instrument => ({ ...i, layers: i.layers.map((l) => (layerId && l.id !== layerId ? l : { ...l, recipe: { ...l.recipe, env: { a: clamp(env.a ?? l.recipe.env.a, [0, 10]), d: clamp(env.d ?? l.recipe.env.d, [0.002, 20]), s: clamp(env.s ?? l.recipe.env.s, [0, 1]), r: clamp(env.r ?? l.recipe.env.r, [0.004, 12]) } } })) });
/** n points of the curve, for drawing. */
export function curveOf(r: Recipe, hold: number, n = 96, pitch = 60): Array<{ t: number; v: number }> { const e = envOf(r, pitch), end = hold + e.r; return Array.from({ length: n }, (_, k) => { const t = (k / (n - 1)) * end; return { t, v: envAt(r, t, hold, pitch) }; }); }
