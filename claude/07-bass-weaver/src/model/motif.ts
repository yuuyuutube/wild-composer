/** A small idea that comes back: found once, then repeated on every chord with its shape kept. Used by players, hooks and the independent bass. */
import { BAR, BEAT, mod } from '@kit/theory';
import type { Art, Note } from '@kit/types';
import { bars, clock, compose, feet, hash, harmFor, room, tune, type Harm, type Slot, type Taste, type TuneOpts } from './core';
import type { Ask } from './types';

/** A pitch said relative to its chord, so the same idea can stand on another one. */
export type Deg = { k: 'bass' | 'root' | 'third' | 'fifth' | 'seventh' | 'step'; by: number; oct: number };
export const nameOf = (p: number, foot: number, h: Harm): Deg => { const c = mod(p), k = c === h.bass ? 'bass' : c === h.root ? 'root' : c === h.third ? 'third' : c === h.fifth ? 'fifth' : c === h.seventh ? 'seventh' : 'step', by = p - foot; return { k, by, oct: Math.floor(by / 12) }; };
export const degTo = (d: Deg, foot: number, h: Harm): number => (d.k === 'step' ? foot + d.by : foot + mod((d.k === 'root' ? h.root : h[d.k]) - h.bass) + 12 * d.oct);

/** One onset of an idea: beat in the bar, and optionally its length in beats, loudness and touch. */
export type Beat = number | [number, number?, number?, Art?];
export interface EchoOpts extends Omit<TuneOpts, 'extra' | 'unary'> {
  tag: string; seed: number; /** Bars before the idea starts again. */ cycle: number; /** How strongly repeats want the first shape. */ pull: number; hold?: number; lean?: number;
  /** Keep the very same pitches while the chord allows them, instead of moving the shape with the chord. */ still?: boolean;
  /** 0…1 per bar: how free this bar is to say something else. */ loose?: (i: number) => number;
  extra?: (s: Slot, before: Slot | undefined, q: number, p: number) => number; unary?: (s: Slot, p: number) => number;
}
/** `plan[i]` = the onsets of the i-th bar of the range. */
export function echo(a: Ask, plan: Beat[][], w: Taste, o: EchoOpts): Note[] {
  const g = a.ground, bs = bars(a.range), end = Math.min(a.range.b, g.len), ft = feet(g, w.home, w.range), first = bs[0];
  const slots: Slot[] = room(bs.flatMap((b, i) => (plan[i] ?? []).map((x) => { const [t, d, v, art] = Array.isArray(x) ? x : [x]; return { t: b * BAR + t * BEAT, ...(d ? { d: d * BEAT } : {}), ...(v ? { v } : {}), ...(art ? { art } : {}), ...(art === 'ghost' ? { dead: true } : {}) }; })).filter((s) => { const t = clock(s.t, g.feel); return t >= a.range.a - 1 && t < end; }), end, o.hold ?? 0.92);
  const barOf = (s: Slot) => Math.floor(s.t / BAR) - first, head = slots.filter((s) => barOf(s) < o.cycle), at = (s: Slot) => `${mod(barOf(s), o.cycle)}:${Math.round((s.t % BAR) / 60)}`, harm = (s: Slot) => harmFor(g, clock(s.t, g.feel), s.d);
  // the idea is found on its own chords first, as a line that wants to come home to its own beginning
  const ps = tune(head, g, w, { seed: o.seed, noise: o.noise ?? 0.6, before: null, unary: o.unary && ((i, p) => o.unary!(head[i], p)), extra: o.extra && ((i, q, p) => o.extra!(head[i], head[i - 1], q, p)) }), idea = new Map(head.map((s, i) => { const h = harm(s); return [at(s), { p: ps[i], d: nameOf(ps[i], ft[h.i], h) }]; }));
  slots.forEach((s, i) => {
    const x = idea.get(at(s)); if (!x || s.dead) return; const h = harm(s), nx = slots[i + 1], leads = !nx || harm(nx) !== h, ok = (p: number) => h.solid.includes(mod(p)) || h.scale.includes(mod(p)) && !h.solid.some((c) => mod(p - c) === 1); let q = o.still && ok(x.p) ? x.p : degTo(x.d, ft[h.i], h);
    if (!ok(q) && x.d.k === 'step') q = ok(q - 1) ? q - 1 : ok(q + 1) ? q + 1 : q; if (q < w.range[0]) q += 12; if (q > w.range[1]) q -= 12; if (q < w.range[0] || q > w.range[1]) return;
    s.want = q; s.pull = o.pull * (1 - (o.loose?.(barOf(s)) ?? 0)) * (leads ? 0.5 : 1);
  });
  return compose(a, slots, w, { tag: o.tag, seed: o.seed, noise: (o.noise ?? 0.6) * 0.25, lean: o.lean, unary: o.unary && ((i, p) => (i < 0 ? 0 : o.unary!(slots[i], p))), extra: o.extra && ((i, q, p) => (i < 0 ? 0 : o.extra!(slots[i], slots[i - 1], q, p))) });
}
/** The same list in an order decided by the seed. */
export const shuffled = <T,>(xs: T[], seed: number): T[] => xs.map((x, i) => ({ x, r: hash(seed, i, 91) })).sort((p, q) => p.r - q.r).map((y) => y.x);
