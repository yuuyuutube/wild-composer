/** A library figure (Cell) → real notes on any song. The figure's own way of following the chords decides what moves and what stays. Pure. */
import { BAR, BEAT, mod, weight } from '@kit/theory';
import type { Ground, Note } from '@kit/types';
import { clamp, clock, commit, E8, harmAt, harmFor, harms, HIGHEST, inRange, keyOf, LOWEST, pedals, place, taste, tune, type Draft, type Harm, type Line, type Slot } from './core';
import type { Adapt, Cell, CellNote, Range } from './types';

export interface FitOpts { range: Range; /** Where the root should sit (MIDI); default is the figure's own place. */ near?: number; register?: [number, number]; /** Pitch the figure leads to after the range. */ after?: number; feelFrom?: 'song' }
/** "5-" → { deg: '5', oct: -1 } */
const split = (w: string) => { const m = /^(.*?)([+-]*)$/.exec(w)!; return { deg: m[1], oct: [...m[2]].reduce((n, c) => n + (c === '+' ? 1 : -1), 0) }; };
/** 'n1', 'n5': a note that already belongs to the coming chord, so it neither moves nor breaks when that chord arrives. */
const isNext = (w: string) => /^n[1-7]/.test(w);
/** The chord such a note announces: the one after the chord it stands in, or this chord again when it stays past the bar line. */
const coming = (g: Ground, n: { s: number; h: Harm }) => { const t = clock(n.s, g.feel), to = Math.min(n.h.end, (Math.floor(t / BAR) + 1) * BAR); return to >= g.len ? harms(g)[0] : harmAt(g, to); };
const isApproach = (w: string) => /^[<>][cs5]/.test(w);
const STEP = [0, 2, 4, 5, 7, 9, 11];
/** Semitones above the root for a degree sign, read from the chord. */
function above(deg: string, h: Harm, adapt: Adapt): number {
  const up = (pc: number) => mod(pc - h.root);
  switch (deg) {
    case '1': case '8': return deg === '8' ? 12 : 0;
    case '2': return adapt === 'root' ? 2 : up(h.second);
    case '3': return up(h.third);
    case '4': return adapt === 'root' ? 5 : up(h.fourth);
    case '5': return up(h.fifth);
    case '6': return adapt === 'root' ? 9 : up(h.sixth);
    case '7': return up(h.seventh) || 12;
    case '7M': return 11;
  }
  const m = /^([#b]?)(\d)$/.exec(deg); if (!m) throw new Error(`unknown degree "${deg}"`);
  const n = Number(m[2]); return STEP[(n - 1) % 7] + 12 * Math.floor((n - 1) / 7) + (m[1] === '#' ? 1 : m[1] === 'b' ? -1 : 0);
}
interface Raw { s: number; d: number; what: string; v: number; art?: CellNote[4]; h: Harm; p?: number; keep?: boolean }

/** The figure looped over the range, one entry per note, cut where the chord under a held note no longer agrees with it. */
function lay(cell: Cell, g: Ground, r: Range): Raw[] {
  const L = cell.bars * BAR, from = Math.floor(r.a / BAR) * BAR, out: Raw[] = [], end = Math.min(r.b, g.len), pool = cell.notes.map((n) => [...n] as CellNote).sort((a, b) => a[0] - b[0]);
  if (!pool.length || L <= 0) return out;
  for (let base = from; base < end; base += L) for (const [b, len, what, v, art] of pool) {
    const s = base + Math.round(b * BEAT), d = Math.round(len * BEAT), t = clock(s, g.feel); if (b * BEAT >= L || t < r.a - 1 || t >= end - 20) continue;
    const e = Math.min(d, base + L - s + E8, end - s), h = isNext(what) ? harmAt(g, t) : harmFor(g, t, clock(s + e, g.feel) - t); out.push({ s, d: e, what, v, art, h });
  }
  if (cell.adapt === 'key' || cell.adapt === 'hold') return out;
  // a long note that runs into a chord it does not belong to is struck again on the new chord
  return out.flatMap((n) => {
    if (isNext(n.what)) return [n];
    const e = n.s + n.d, parts: Raw[] = []; let cur = n;
    for (let h = n.h; h.end < e - 60 && h.i + 1 < harms(g).length;) { h = harms(g)[h.i + 1]; if (h.start - cur.s < E8 / 2 || e - h.start < E8) continue; if (out.some((x) => x !== n && x.s > cur.s && x.s <= h.start + 30)) break; const rest = e - h.start; parts.push({ ...cur, d: h.start - cur.s - 40 }); cur = { ...n, s: h.start, d: rest, h, what: '1', v: n.v * 0.96 }; }
    return [...parts, cur];
  });
}

/** Only the notes inside the range, in song time. Use `placeCell` to put them into a line with locked notes. */
export function fitCell(cell: Cell, ground: Ground, o: FitOpts): Note[] {
  return drafts(cell, ground, o).map((n, i) => { const { keep: _, ...x } = n; return { ...x, id: `${cell.id}-${i}` }; });
}
/** The figure put into a line: locked notes and everything outside the range stay as they are. */
export function placeCell(a: Line, cell: Cell, o: Partial<Omit<FitOpts, 'range'>> = {}): Note[] {
  const after = a.line.filter((n) => n.t >= a.range.b && n.t - a.range.b < BEAT && n.art !== 'ghost').sort((x, y) => x.t - y.t)[0]?.p;
  return commit(a, drafts(cell, a.ground, { ...o, range: a.range, ...(after !== undefined ? { after: Math.round(after) } : {}) }, a.line.filter((n) => n.lock && inRange(n, a.range))), cell.id);
}

export function drafts(cell: Cell, g: Ground, o: FitOpts, locks: Note[] = []): Draft[] {
  const near = o.near ?? cell.near, [lo, hi] = o.register ?? [Math.max(LOWEST - 5, cell.range[0] + (near - cell.near)), Math.min(HIGHEST + 12, cell.range[1] + (near - cell.near))];
  const key = keyOf(g), raw = lay(cell, g, o.range); if (!raw.length) return [];
  const walkIn = cell.adapt === 'walk';
  // 1 · the chord under a strong note changed where the figure did not expect it: stand on the new chord first
  raw.forEach((n, i) => { const t = clock(n.s, g.feel), fresh = Math.abs(t - n.h.start) < 40 && n.s % BAR !== 0; if (fresh && weight(n.s) >= 2 && /^[34567]/.test(n.what) && (cell.adapt === 'chord' || cell.adapt === 'root' || walkIn) && raw[i - 1]?.h !== n.h) n.what = '1';
    // a little later in the new chord, a passing note or an approach that stays inside it has nothing to pass from yet
    const late = !fresh && t - n.h.start < 600 && n.h.start % BAR !== 0; if ((fresh || late) && cell.adapt !== 'key' && cell.adapt !== 'hold' && raw[i - 1] && raw[i - 1].h !== n.h && raw[i + 1]?.h === n.h && /^[246]|^[<>]/.test(n.what)) n.what = '1'; });
  // 2 · pitches that can be read directly, one octave decision per chord so the shape of the figure survives
  const tonic = place(key.root, near, lo, hi); let held: number | null = null, last = near;
  const groups: Raw[][] = []; for (const n of raw) { const l = groups.at(-1); if (l && l[0].h === n.h && Math.floor(l[0].s / BAR) === Math.floor(n.s / BAR)) l.push(n); else groups.push([n]); }
  type Want = { n: Raw; at: (R: number) => number }; const plan: Array<{ h: Harm; want: Want[] }> = [];
  for (const grp of groups) {
    const h = grp[0].h, want: Want[] = []; let one: { oct: number; low: boolean } | null = null, met = false;
    grp.forEach((n) => {
      const { deg, oct } = split(n.what); if (n.what === 'x' || isApproach(n.what) || isNext(n.what)) return;
      if (/^[#b7]/.test(deg) && deg !== '7') n.keep = true;
      if (/^k\d$/.test(deg) || cell.adapt === 'key') { const k = Number(/\d/.exec(deg)?.[0] ?? 1) - 1, alt = deg.startsWith('b') ? -1 : deg.startsWith('#') ? 1 : 0, m = deg === '7M' ? 11 : alt ? STEP[k] + alt : key.scale[k % 7]; want.push({ n, at: () => tonic + m + 12 * oct }); return; }
      if (cell.adapt === 'hold') { held ??= place(pedals(g, o.range)[0].pc, near, lo, hi); const hh = harmsAt(held, h, key.root, key.scale); want.push({ n, at: () => held! + above(deg, hh, 'chord') + 12 * oct }); return; }
      // the written lowest note is where a chord stands; the figure's own root comes back on weak places
      // (the first one of the bar always does, also when it comes off the beat, and a repeated one stays where it is)
      const low: boolean = deg === '1' && oct <= 0 && h.bass !== h.root && (one && one.oct === oct ? one.low : h.over || !met || weight(n.s) >= 1); if (deg === '1') { met = true; one = { oct, low }; } else one = null; const dist = mod(h.bass - h.root), semis = h.over ? overDeg(deg, h) : low ? (dist > 6 ? dist - 12 : dist) : above(deg, h, cell.adapt); want.push({ n, at: (R) => R + semis + 12 * oct });
    });
    if (!want.length) { continue; }
    plan.push({ h, want });
  }
  // which octave each chord takes, weighed over the whole range: inside the register, near home, and no jump wider than an octave between chords
  const opts = plan.map(({ h, want }) => { const base = place(h.over ? h.bass : h.root, near, LOWEST - 24, HIGHEST + 24); return [base - 12, base, base + 12].map((R) => { const ps = want.map((w) => w.at(R)); return { R, a: ps[0], z: ps[ps.length - 1], own: ps.reduce((n, p) => n + Math.max(0, lo - p, p - hi), 0) * 8 + Math.abs(R - near) * 0.5 }; }); });
  const cost: number[][] = [], via: number[][] = [];
  opts.forEach((os, k) => { via.push([]); cost.push(os.map((x, i) => { const hop = (from: number) => { const d = Math.abs(x.a - from); return d * 0.22 + (d > 12 ? 5 + (d - 12) * 1.5 : 0); }; if (!k) return x.own + hop(near); let best = Infinity; opts[k - 1].forEach((y, j) => { const c = cost[k - 1][j] + hop(y.z) + (plan[k].h === plan[k - 1].h ? Math.abs(x.R - y.R) * 0.6 : 0); if (c < best) { best = c; via[k][i] = j; } }); return best + x.own; })); });
  let at = cost.length ? cost[cost.length - 1].indexOf(Math.min(...cost[cost.length - 1])) : 0; const chosen: number[] = []; for (let k = opts.length - 1; k >= 0; k--) { chosen.unshift(opts[k][at].R); at = via[k][at] ?? 0; }
  plan.forEach(({ h, want }, k) => {
    const R = chosen[k];
    const ps = want.map((w) => w.at(R)), high = Math.max(...ps) > hi, low = Math.min(...ps) < lo;
    want.forEach((w, i) => { let p = ps[i]; while (p > hi && p - 12 >= lo) p -= 12; while (p < lo && p + 12 <= hi) p += 12; if (high !== low && i && p === ps[i] && Math.sign(ps[i] - ps[i - 1]) !== Math.sign(p - (want[i - 1].n.p ?? p)) && Math.abs(p - want[i - 1].n.p!) > 9) { const q = p + 12 * Math.sign(want[i - 1].n.p! - p); if (q >= lo && q <= hi) p = q; } w.n.p = p; });
    // over an inversion the first '1' is already the third: a '3' right after it would only repeat, so the root answers instead
    if (h.bass !== h.root && !h.over) want.forEach((w, i) => { const q = want[i - 1]?.n; if (q && q.p === w.n.p && q.what !== w.n.what) w.n.p = place(h.root, w.n.p!, lo, hi); });
    last = want.at(-1)!.n.p!;
  });
  // 3 · a melody that ignores the chords may brush against them, but not lean on a clash
  if (cell.adapt === 'key') for (const n of raw) if (n.p !== undefined && !n.keep) {
    // a chord that bends the key (E7 in A minor) bends the figure too, on weak places as well
    if (!n.h.scale.includes(mod(n.p))) { const own = key.scale.map((i) => mod(key.root + i)), p: number = n.p; n.p = [p + 1, p - 1].filter((q) => n.h.scale.includes(mod(q))).sort((a, b) => Number(own.includes(mod(a))) - Number(own.includes(mod(b))))[0] ?? p; }
    if (weight(n.s) < 2 && n.d < BEAT * 0.9) continue; const c = mod(n.p);
    // a bass standing on the raised fourth turns the chord into another one: the fifth is right above it
    if (mod(c - n.h.root) === 6 && !n.h.solid.includes(c) && n.h.solid.includes(mod(c + 1)) && !/[b#]/.test(n.what)) { n.p += 1; continue; } if (!n.h.solid.includes(c) && n.h.solid.some((x) => mod(c - x) === 1)) n.p = n.h.scale.includes(mod(n.p - 1)) ? n.p - 1 : place(n.h.root, n.p, lo, hi);
  }
  // 4 · approaches, from the end backwards: each one needs to know where it is going
  const locked = (s: number) => locks.find((l) => Math.abs(l.t - clock(s, g.feel)) < 70 || (l.t > clock(s, g.feel) && l.t - clock(s, g.feel) < BEAT * 2));
  const wrap = (): number => { if (o.after !== undefined) return o.after; const h = o.range.b >= g.len ? harms(g)[0] : harmAt(g, o.range.b); return cell.adapt === 'hold' && held !== null ? held : cell.adapt === 'key' ? tonic : place(h.bass, last, lo, hi); };
  for (let i = raw.length - 1; i >= 0; i--) {
    const n = raw[i]; if (n.p !== undefined || n.what === 'x') continue; const { deg, oct } = split(n.what);
    if (isNext(n.what)) { const nh = coming(g, n), prev = raw.slice(0, i).reverse().find((x) => x.p !== undefined)?.p ?? near, R = place(nh.over || deg === 'n1' ? nh.bass : nh.root, prev, lo, hi); n.p = R + (deg === 'n1' ? 0 : nh.over ? overDeg(deg.slice(1), nh) : above(deg.slice(1), nh, 'chord')) + 12 * oct; while (n.p > hi) n.p -= 12; while (n.p < lo) n.p += 12; continue; }
    const nx = raw.slice(i + 1).find((x) => x.what !== 'x'), lk = locked(n.s), to = lk && (!nx || lk.t < clock(nx.s, g.feel) + 30) ? Math.round(lk.p) : nx?.p ?? wrap(), nh = nx?.h ?? harmAt(g, Math.min(g.len - 1, o.range.b)), dir = deg[0] === '>' ? -1 : 1;
    n.keep = deg[1] !== 's';
    // past the end of the fingerboard the same step comes from the other side
    const from = (d: number) => { let p = to + d; if (deg[1] === 's') while (!nh.scale.includes(mod(p)) && !n.h.scale.includes(mod(p)) && Math.abs(p - to) < 3) p += d; return p; };
    n.p = deg[1] === '5' ? (dir < 0 ? to + 7 : to - 5) : from(dir);
    n.p += 12 * oct; const over = n.p > hi + 2, under = n.p < Math.max(Math.min(LOWEST, lo), lo - 2); if (over || under) n.p = deg[1] === '5' ? n.p + (under ? 12 : -12) : from(under ? 1 : -1);
  }
  if (walkIn) fill(raw, g, [lo, hi], near, wrap());
  // 5 · dead notes sit on the pitch before them
  let lp = raw.find((n) => n.p !== undefined)?.p ?? near;
  const out: Draft[] = raw.map((n) => { if (n.what === 'x') n.p = lp; else lp = n.p!; const t = clock(n.s, g.feel), e = clock(n.s + n.d, g.feel), art = n.what === 'x' ? n.art ?? 'ghost' : n.art; return { t, d: Math.max(60, Math.round((e - t) * (art === 'legato' ? 1 : 0.95))), p: clamp(n.p!, 0, 127), v: clamp(n.v, 0.05, 1), ...(art ? { art } : {}), ...(n.keep ? { keep: true } : {}) }; });
  return mono(out, Math.min(o.range.b, g.len));
}
/** Degrees over C/D: the written bass is what the player stands on, its fifth only when it fits. */
const overDeg = (deg: string, h: Harm): number => { const up = (pc: number) => mod(pc - h.bass); switch (deg) { case '1': return 0; case '8': return 12; case '5': return h.scale.includes(mod(h.bass + 7)) ? 7 : up(h.root); case '3': return up(h.third) || 12; case '7': return up(h.root) || 12; case '2': return h.scale.includes(mod(h.bass + 2)) ? 2 : 1; case '4': return h.scale.includes(mod(h.bass + 5)) ? 5 : 6; case '6': return h.scale.includes(mod(h.bass + 9)) ? 9 : 8; case '7M': return 11; } return above(deg, h, 'root'); };
/** Degrees over a held note: read from the key, so a pedal figure stays the same whatever passes above it. */
const harmsAt = (held: number, h: Harm, root: number, scale: number[]): Harm => { const at = mod(held), k = (xs: number[], d: number) => mod(at + (xs.find((i) => scale.includes(mod(at + i - root))) ?? d)); return { ...h, root: at, bass: at, over: false, second: k([2, 1], 2), third: k([4, 3], 7), fourth: k([5, 6], 5), fifth: k([7, 6], 7), sixth: k([9, 8], 9), seventh: k([10, 11], 10) }; };
/** 'walk' figures give the posts; quarter notes are found between them. */
function fill(raw: Raw[], g: Ground, range: [number, number], near: number, after: number) {
  const slots: Slot[] = [];
  raw.forEach((n, i) => { slots.push({ t: n.s, d: n.d, v: n.v, fix: n.what === 'x' ? undefined : n.p, dead: n.what === 'x' }); const next = raw[i + 1]?.s ?? Math.ceil((n.s + 1) / BAR) * BAR; if (n.s + n.d < next - E8) for (let t = Math.ceil((n.s + 1) / BEAT) * BEAT; t < next - E8 / 2; t += BEAT) if (t >= n.s + n.d - E8) slots.push({ t, d: BEAT * 0.94, v: clamp(n.v * 0.96, 0.4, 0.9) }); });
  if (slots.length === raw.length) return;
  const ps = tune(slots, g, taste({ root: 0.2, chord: 0.6, scale: 0.9, chromatic: 0.5, step: 0.95, leap: 0.15, repeat: 0, octave: 0.1, lead: 1, home: [near - 6, near + 10], range }), { after });
  const known = new Set(raw.map((n) => n.s)); slots.forEach((s, i) => { if (!known.has(s.t)) raw.push({ s: s.t, d: s.d, what: 'w', v: s.v, h: harmAt(g, clock(s.t, g.feel)), p: ps[i] }); }); raw.sort((a, b) => a.s - b.s);
}
const mono = (ns: Draft[], end: number): Draft[] => { const s = [...ns].sort((a, b) => a.t - b.t), out: Draft[] = []; for (const n of s) { const l = out.at(-1); if (l && n.t - l.t < 40) continue; if (l && l.t + l.d > n.t) l.d = n.t - l.t; if (n.t < end) out.push({ ...n, d: Math.min(n.d, end - n.t) }); } return out; };
