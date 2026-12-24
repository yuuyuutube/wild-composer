/**
 * The phrase solver. Rhythm, the line the phrase wants to follow and where it must land are decided first;
 * this finds the smoothest way through the scale and the chords that keeps to them.
 *
 * It is a second-order dynamic programme over (previous pitch, this pitch), so rules about three notes in a
 * row — recover after a leap, don't rock between two notes, resolve a dissonance by step — are part of the
 * search, not a repair afterwards. Notes marked `fixed` are not negotiable: the rest is written around them.
 * A little seeded noise on the costs gives different good answers instead of different random ones.
 */
import { makeRng } from '@core/domain/rng';
import { coreAt, rungs, scaleAt, spanAt, stress, type Ground } from './harmony';
import { pc } from './model';

export interface Slot {
  s: number;
  d: number;
  /** The height the line would like here, and how much it cares. */
  aim?: number;
  pull?: number;
  /** The interval from the previous note this wants to keep (motif memory), and how much it cares. */
  move?: number;
  keep?: number;
  /** Exactly this pitch. */
  fixed?: number;
  /** Only these pitch classes (a landing). */
  only?: number[];
}
export interface Taste {
  /** >1 dislikes leaps more. */
  step?: number;
  /** >1 insists on chord tones more. */
  chord?: number;
  /** Seeded variety. */
  spice?: number;
}
const LEAP = [0.75, 0.12, 0, 0.35, 0.5, 0.75, 2.6, 0.95, 1.5, 1.6, 3, 4.5, 1.7];

export function solve(slots: Slot[], g: Ground, opt: { lo: number; hi: number; seed: number; taste?: Taste; only?: number[] }): number[] | null {
  if (!slots.length) return [];
  const rng = makeRng(opt.seed);
  const step = opt.taste?.step ?? 1, chord = opt.taste?.chord ?? 1, spice = opt.taste?.spice ?? 0.35;
  const cands: number[][] = [];
  const local: number[][] = [];
  for (const [i, x] of slots.entries()) {
    let list: number[];
    if (x.fixed !== undefined) list = [x.fixed];
    else {
      list = opt.only ? opt.only.filter((p) => p >= opt.lo && p <= opt.hi) : rungs(g, x.s, opt.lo, opt.hi);
      if (x.only) list = list.filter((p) => x.only!.includes(pc(p)));
      // a landing outside the scale of the moment is still a landing (e.g. the leading tone of a borrowed chord)
      if (!list.length && x.only && !opt.only) for (let p = Math.ceil(opt.lo); p <= opt.hi; p++) if (x.only.includes(pc(p))) list.push(p);
    }
    if (!list.length) return null;
    const core = coreAt(g, x.s), scale = scaleAt(g, x.s), w = stress(x);
    cands.push(list);
    local.push(list.map((p) => {
      if (x.fixed !== undefined) return 0;
      let c = 0;
      if (core.length) {
        const k = pc(p);
        if (!core.includes(k)) c += chord * w * (core.includes(pc(k - 1)) ? 3.4 : scale.includes(k) ? 1.9 : 3.8);
      }
      if (x.aim !== undefined) c += Math.min(9, Math.abs(p - x.aim)) * (x.pull ?? 0.25);
      if (p > opt.hi - 2 || p < opt.lo + 2) c += 0.25;
      if (i === slots.length - 1 && core.length && !core.includes(pc(p)) && !x.only) c += 0.6;
      return c + rng.next() * spice;
    }));
  }
  const n = slots.length;
  if (n === 1) { let b = 0; local[0].forEach((c, i) => { if (c < local[0][b]) b = i; }); return [cands[0][b]]; }
  const isCore = (i: number, p: number) => { const c = coreAt(g, slots[i].s); return !c.length || c.includes(pc(p)); };
  const pair = (i: number, a: number, b: number) => {
    const iv = Math.abs(b - a), x = slots[i];
    let c = step * (iv > 12 ? 6 : LEAP[Math.min(12, Math.round(iv))]);
    if (slots[i - 1].d < 300 && iv > 4) c += 0.8 * step;
    if (iv === 0 && spanAt(g, x.s) !== spanAt(g, slots[i - 1].s)) c -= 0.25;
    if (x.move !== undefined) c += Math.min(7, Math.abs(b - a - x.move)) * (x.keep ?? 0.4);
    if (iv > 2 && !isCore(i - 1, a)) c += 0.9 * stress(slots[i - 1]) + 0.35;
    if (iv > 2 && !isCore(i, b)) c += 0.5;
    return c;
  };
  const triple = (a: number, b: number, d: number) => {
    const i1 = b - a, i2 = d - b;
    let c = 0;
    if (Math.abs(i1) >= 5) { if (i1 * i2 > 0) c += Math.abs(i2) > 2 ? 2.2 : 0.7; else if (Math.abs(i2) > 5) c += 0.9; }
    if (i1 === 0 && i2 === 0) c += 1.5;
    if (a === d && i1 !== 0) c += 0.45;
    if (i1 * i2 > 0 && Math.abs(i1) > 2 && Math.abs(i2) > 2 && Math.abs(i1 + i2) > 12) c += 2;
    return c;
  };
  // best[i][a][b]: cheapest way to arrive at notes i−1 = a, i = b
  let best = cands[0].map((a, ia) => cands[1].map((b, ib) => local[0][ia] + local[1][ib] + pair(1, a, b)));
  const from: Uint8Array[][] = [];
  for (let i = 2; i < n; i++) {
    const A = cands[i - 2], B = cands[i - 1], C = cands[i];
    const nx: number[][] = B.map(() => new Array(C.length).fill(Infinity));
    const fr = B.map(() => new Uint8Array(C.length));
    for (let ib = 0; ib < B.length; ib++) for (let ic = 0; ic < C.length; ic++) {
      const e = local[i][ic] + pair(i, B[ib], C[ic]);
      for (let ia = 0; ia < A.length; ia++) { const v = best[ia][ib] + e + triple(A[ia], B[ib], C[ic]); if (v < nx[ib][ic]) { nx[ib][ic] = v; fr[ib][ic] = ia; } }
    }
    from.push(fr);
    best = nx;
  }
  let bi = 0, bj = 0, bv = Infinity;
  best.forEach((row, i) => row.forEach((v, j) => { if (v < bv) { bv = v; bi = i; bj = j; } }));
  const out = new Array<number>(n);
  out[n - 1] = cands[n - 1][bj];
  out[n - 2] = cands[n - 2][bi];
  for (let i = n - 1; i >= 2; i--) { const ia = from[i - 2][bi][bj]; out[i - 2] = cands[i - 2][ia]; bj = bi; bi = ia; }
  return out;
}

/** Lower = reads better. Only used to pick between several solutions of the same idea; never shown. */
export function critique(ns: Array<{ s: number; d: number; p: number }>, g: Ground): number {
  let c = 0;
  for (let i = 0; i < ns.length; i++) {
    const n = ns[i], core = coreAt(g, n.s);
    if (core.length && !core.includes(pc(n.p))) c += stress(n) > 0.6 ? 1.2 : 0.15;
    if (i > 0) { const iv = Math.abs(n.p - ns[i - 1].p); if (iv === 6 || iv > 9) c += iv === 12 ? 0.3 : 0.9; }
    if (i > 2 && n.p === ns[i - 2].p && ns[i - 1].p === ns[i - 3].p && n.p !== ns[i - 1].p) c += 1.1;
    if (i > 1 && n.p === ns[i - 1].p && n.p === ns[i - 2].p) c += 0.6;
  }
  if (ns.length > 4) {
    const hi = Math.max(...ns.map((n) => n.p)), lo = Math.min(...ns.map((n) => n.p));
    const tops = ns.filter((n) => n.p === hi).length;
    c += (tops - 1) * 0.35;
    if (hi - lo < 4) c += 1.2;
    if (hi - lo > 16) c += 0.8;
  }
  return c;
}
