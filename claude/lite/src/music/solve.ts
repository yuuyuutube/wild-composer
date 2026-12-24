/**
 * Meets a melody idea with a harmony. The idea says when, how long and roughly how high; this finds the line of
 * pitches that keeps the shape while (1) strong and long notes rest on the chord sounding there, (2) passing notes
 * leave by step, (3) leaps are answered by a step back, (4) nothing held rubs a half step against the accompaniment.
 * A second-order shortest path, so every choice sees the two notes before it.
 */
import { makeRng } from '@core/domain/rng';
import { BAR, BEAT, chordAt, core, mod, scaleOver, sour, swing, tones, type Chord, type Feel, type Key } from './theory';
import type { N, Tok } from './types';

/** "1.5:.5:2 2:1.5:c5 | …": beat : length : [c|x|t]height[*velocity]. */
export function idea(text: string): Tok[] {
  return text.split('|').flatMap((bar, i) => bar.trim().split(/\s+/).filter((w) => w && w !== '-').map((w) => {
    const [b, d, r] = w.split(':');
    const m = /^([cxt]?)(-?\d+)(?:\*(\d+))?$/.exec(r);
    if (!m) throw new Error(`bad idea ${w}`);
    return { b: i * 4 + Number(b) - 1, d: Number(d), k: m[1] as Tok['k'], h: Number(m[2]), ...(m[3] ? { v: Number(m[3]) / 10 } : {}) };
  }));
}

export interface SolveOpts {
  chords: Chord[]; key: Key; feel: Feel; lo: number; hi: number; center: number;
  /** Notes of the accompaniment that sound meanwhile (to keep clear of half-step rubs). */
  bed?: N[];
  /** The pitch before this phrase (the last note of the first melody). */
  from?: number;
  /** End on the key note / on any settled chord tone. */
  end?: 'home' | 'open';
  seed?: number;
  /** Jazz takes 9ths and 13ths as places to rest. */
  colour?: boolean;
}

/** MIDI pitch of a height: scale steps from the key note nearest `center`. */
export function pitchOf(h: number, key: Key, center: number): number {
  const n = key.scale.length, tonic = center - 6 + mod(key.root - (center - 6));
  return tonic + 12 * Math.floor(h / n) + key.scale[mod(h, n)];
}

export function solve(toks: Tok[], o: SolveOpts): N[] {
  const ts = toks.filter((t) => t.b < 16 && t.d > 0).sort((a, b) => a.b - b.b);
  if (!ts.length) return [];
  const rng = makeRng((o.seed ?? 1) >>> 0);
  const at = ts.map((t) => {
    const c = chordAt(o.chords, t.b * BEAT + 1);
    const lenT = t.d * BEAT, rest = c.start + c.dur - t.b * BEAT;
    const later = lenT - rest > 240 ? chordAt(o.chords, c.start + c.dur + 1) : null;
    return { c, sc: scaleOver(o.key, c), tn: tones(c), cr: core(c), later, strong: Math.abs(t.b % 2) < 0.01 || t.d >= 1 };
  });
  const cands = ts.map((t, i) => {
    const want = pitchOf(t.h, o.key, o.center), out: Array<{ p: number; cost: number; step: boolean }> = [];
    const S = swing(t.b * BEAT, o.feel), E = swing((t.b + t.d) * BEAT, o.feel);
    for (let p = Math.max(o.lo, want - 7); p <= Math.min(o.hi, want + 7); p++) {
      const pc = mod(p), a = at[i], isT = a.tn.includes(pc), isC = a.cr.includes(pc);
      if (!a.sc.includes(pc) && t.k !== 'x') continue;
      let cost = Math.abs(p - want) * 0.8 + rng.next() * 0.5;
      const last = i === ts.length - 1;
      if (a.strong || t.k === 'c' || last) {
        if (!isT) cost += t.k === 'c' || t.d >= 1 || last ? 14 : 7;
        else if (!isC) cost += o.colour ? (last ? 2 : 0.6) : 4;
        if (sour(a.c, pc)) cost += 8;
      } else if (!isT) cost += sour(a.c, pc) ? 1.6 : 0.5;
      if (a.later && !tones(a.later).includes(pc)) cost += sour(a.later, pc) || !scaleOver(o.key, a.later).includes(pc) ? 9 : 4;
      if (o.bed) for (const n of o.bed) {
        const ov = Math.min(E, n.t + n.d) - Math.max(S, n.t);
        if (ov < 200) continue;
        const g = Math.abs(p - n.p);
        if (g === 1) cost += 4 + ov / 240; else if (g === 13) cost += 1 + ov / 960;
      }
      if (last && o.end === 'home') cost += pc === o.key.root ? 0 : mod(pc - o.key.root) === 4 || mod(pc - o.key.root) === 3 ? 5 : 7;
      out.push({ p, cost, step: !isT });
    }
    if (!out.length) { let p = Math.max(o.lo, Math.min(o.hi, want)); while (!at[i].tn.includes(mod(p))) p--; out.push({ p, cost: 0, step: false }); }
    return out;
  });
  const move = (i: number, a: { p: number; step: boolean }, b: { p: number }) => {
    const iv = b.p - a.p, g = Math.abs(iv), dh = ts[i].h - ts[i - 1].h, gap = ts[i].b - ts[i - 1].b - ts[i - 1].d;
    let c = g === 0 ? (dh === 0 ? 0 : 3) : g <= 2 ? 0 : g <= 4 ? 0.6 : g <= 5 ? 1.2 : g <= 7 ? 2 : g <= 9 ? 5 : g === 12 ? 4 : 11;
    if (g === 6) c += 4;
    if (dh !== 0 && Math.sign(iv) !== Math.sign(dh)) c += 4;
    if (dh === 0 && g) c += 2.5;
    if (a.step && g > 2) c += gap >= 1 ? 3 : 8;
    if (ts[i - 1].k === 'x') c += g === 1 ? 0 : 20;
    return c;
  };
  type Cell = { cost: number; prev: number };
  // state = (previous candidate, this candidate)
  let row: Cell[][] = [cands[0].map((c) => ({ cost: c.cost + (o.from === undefined ? 0 : Math.max(0, Math.abs(c.p - o.from) - 7) * 0.8), prev: 0 }))];
  const trail: Cell[][][] = [row];
  for (let i = 1; i < ts.length; i++) {
    const A = cands[i - 1], B = cands[i], Z = i > 1 ? cands[i - 2] : null;
    const next: Cell[][] = A.map(() => []);
    for (let a = 0; a < A.length; a++) for (let b = 0; b < B.length; b++) {
      const m = move(i, A[a], B[b]) + B[b].cost;
      let best: Cell = { cost: Infinity, prev: 0 };
      for (let z = 0; z < (Z ? Z.length : 1); z++) {
        const before = Z ? row[z][a] : row[0][a];
        let c = before.cost + m;
        if (Z) {
          const l1 = A[a].p - Z[z].p, l2 = B[b].p - A[a].p;
          if (Math.abs(l1) > 5 && (Math.sign(l2) === Math.sign(l1) ? Math.abs(l2) > 0 : Math.abs(l2) > 5)) c += 3.5;
          if (l1 === 0 && l2 === 0 && !(ts[i].h === ts[i - 1].h && ts[i - 1].h === ts[i - 2].h)) c += 5;
        }
        if (c < best.cost) best = { cost: c, prev: z };
      }
      next[a][b] = best;
    }
    row = next; trail.push(row);
  }
  // walk back
  const n = ts.length, pick = new Array<number>(n);
  if (n === 1) pick[0] = row[0].reduce((m, c, i, arr) => (c.cost < arr[m].cost ? i : m), 0);
  else {
    let ba = 0, bb = 0, bc = Infinity;
    row.forEach((r, a) => r.forEach((c, b) => { if (c.cost < bc) { bc = c.cost; ba = a; bb = b; } }));
    pick[n - 1] = bb; pick[n - 2] = ba;
    for (let i = n - 1; i > 1; i--) pick[i - 2] = trail[i][pick[i - 1]][pick[i]].prev;
  }
  return ts.map((t, i) => {
    const p = cands[i][pick[i]].p, a = at[i];
    let end = Math.min(16, t.b + t.d, i + 1 < n ? ts[i + 1].b : 16);
    // a held note that no longer belongs to the next chord stops where the harmony turns
    if (a.later && !tones(a.later).includes(mod(p)) && (sour(a.later, mod(p)) || !scaleOver(o.key, a.later).includes(mod(p)))) end = Math.min(end, (a.c.start + a.c.dur) / BEAT);
    const S = t.k === 't' ? Math.round(t.b * BEAT) : swing(t.b * BEAT, o.feel), E = t.k === 't' ? Math.round(end * BEAT) : swing(end * BEAT, o.feel);
    const beat = t.b % 4, v = t.v ?? (beat === 0 ? 0.82 : beat === 2 ? 0.76 : beat % 1 === 0 ? 0.7 : 0.72);
    return { t: S, d: Math.max(80, Math.min(4 * BAR, E) - S - (end - t.b >= 1 ? 40 : 20)), p, v: Math.round(v * 1000) / 1000 };
  });
}
