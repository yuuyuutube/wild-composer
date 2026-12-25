/**
 * What every bass generator shares: reading the harmony the way a bass player does, choosing pitches as one line
 * (not note by note), and putting the result into a line without touching what is locked or outside the range.
 */
import { BAR, BEAT, core, MAJOR, MINOR, mod, NAMES, scaleOver, swing, weight, type Chord, type Feel, type Key } from '@kit/theory';
import { sortNotes } from '@kit/ground';
import type { Art, Ground, Hit, Lane, Note } from '@kit/types';
import type { Ask, Gravity, Magnet, Range, Take } from './types';

export const E8 = BEAT / 2, S16 = BEAT / 4;
/** Lowest string of a four-string bass, and as high as a singing bass line goes here. */
export const LOWEST = 28, HIGHEST = 67;
export const HOME: [number, number] = [30, 45];
export const LEVEL: Gravity = { heavy: 0.5, moving: 0.5, pushing: 0.5, tight: 0.5, dense: 0.5, singing: 0.5, bouncing: 0.5, tense: 0.5 };
export const MAGNET: Magnet = { harmony: 'scale', rhythm: 'beat', line: 'free', reach: 'low', range: [28, 55], target: null };
export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
export const lerp = (a: number, b: number, x: number) => a + (b - a) * x;
/** Repeatable noise 0…1 that does not depend on how many numbers were drawn before. */
export const hash = (a: number, b: number, c = 0) => { let h = Math.imul(a ^ 0x9e3779b1, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35) ^ Math.imul(c + 0x1b873593, 0x27d4eb2f); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15; return (h >>> 0) / 4294967296; };

// ── the clock ──
/** Written time → sounding time. Triplets are written as they sound, everything else swings with the song. */
export const clock = (t: number, feel: Feel) => { const f = mod(t, BEAT); return feel === 'swing' && (Math.abs(f - 320) < 12 || Math.abs(f - 640) < 12) ? Math.round(t) : swing(t, feel); };
/** Sounding time → written time. */
export const unclock = (t: number, feel: Feel) => { if (feel === 'straight') return t; const b = Math.floor(t / BEAT), f = t / BEAT - b; return (b + (f <= 2 / 3 ? f * 0.75 : 0.5 + (f - 2 / 3) * 1.5)) * BEAT; };
/** Nearest grid place in written time. */
export const grid = (t: number, step = S16) => Math.round(t / step) * step;

// ── harmony as the bass hears it ──
/** One stretch of the same chord. All tones are pitch classes. `bass` is the written lowest note, `root` the chord's name. */
export interface Harm { c: Chord; known: boolean; root: number; bass: number; second: number; third: number; fourth: number; fifth: number; sixth: number; seventh: number; solid: number[]; steady: number[]; scale: number[]; /** The lowest note is not a chord tone: C/D. */ over: boolean; i: number; start: number; end: number }
export const keyOf = (g: { key: Key }): Key => (g.key.scale.length === 7 ? g.key : { root: g.key.root, scale: g.key.scale.includes(3) && !g.key.scale.includes(4) ? MINOR : MAJOR });
const memo = new WeakMap<Ground, Harm[]>();
export function harms(g: Ground): Harm[] {
  const old = memo.get(g); if (old) return old;
  const key = keyOf(g), known = g.chords.length > 0, home: Chord = { sym: `${NAMES[mod(key.root)]}${key.scale.includes(4) ? '' : 'm'}`, root: mod(key.root), bass: mod(key.root), ints: [0, key.scale.includes(4) ? 4 : 3, 7], start: 0, dur: g.len };
  const out: Harm[] = [];
  for (const c of [...(known ? g.chords : [home])].sort((a, b) => a.start - b.start)) {
    const l = out.at(-1); if (l && l.c.sym === c.sym && l.bass === c.bass && l.root === c.root && Math.abs(l.end - c.start) < 30) { l.end = c.start + c.dur; continue; }
    out.push({ ...read(c, key), known, i: out.length, start: c.start, end: c.start + c.dur });
  }
  memo.set(g, out); return out;
}
function read(c: Chord, key: Key): Omit<Harm, 'known' | 'i' | 'start' | 'end'> {
  const ints = c.ints.map((i) => mod(i)), scale = scaleOver(key, c), sc = (xs: number[], d: number) => xs.find((i) => scale.includes(mod(c.root + i))) ?? d, has = (xs: number[]) => xs.find((i) => ints.includes(i));
  const fifth = has([7]) ?? has([6, 8]) ?? 7, third = has([4, 3]) ?? has([5, 2]) ?? sc([4, 3], 7), sixth = has([9]) ?? sc([9, 8], 9), seventh = has([10, 11]) ?? has([9]) ?? (scale.includes(mod(c.root + 9)) ? 9 : sc([10, 11], 0)), at = (i: number) => mod(c.root + i);
  const solid = [...new Set([...core(c), at(fifth)])], over = !solid.includes(c.bass) && !c.ints.some((i) => mod(c.root + i) === c.bass);
  return { c, root: c.root, bass: c.bass, second: at(sc([2, 1], 2)), third: at(third), fourth: at(sc([5, 6], 5)), fifth: at(fifth), sixth: at(sixth), seventh: at(seventh), solid: [...new Set([...solid, c.bass])], steady: [...new Set([c.root, c.bass, at(third), at(fifth)])], scale: [...new Set([...scale, c.bass])].sort((a, b) => a - b), over };
}
export const harmAt = (g: Ground, t: number): Harm => { const hs = harms(g); return hs.find((h) => t >= h.start - 1 && t < h.end - 1) ?? (t < hs[0].start ? hs[0] : hs[hs.length - 1]); };
/** What comes next; the last chord leads back to the first, as in a loop. */
export const nextHarm = (g: Ground, h: Harm): Harm => { const hs = harms(g); return hs[(h.i + 1) % hs.length]; };
/** The harmony a note starting here belongs to: a note that comes up to an eighth early and holds over is already the next chord. */
export const harmFor = (g: Ground, t: number, d: number): Harm => { const h = harmAt(g, t); return h.end - t <= E8 + 30 && t + d > h.end + E8 / 2 && h.end < g.len ? harmAt(g, h.end) : h; };
/** The nearest pitch of a class to `near`, inside [lo, hi]. */
export function place(pc: number, near: number, lo = LOWEST, hi = HIGHEST): number {
  let best = NaN; for (let p = Math.ceil(lo); p <= hi; p++) if (mod(p) === mod(pc) && (Number.isNaN(best) || Math.abs(p - near) < Math.abs(best - near))) best = p;
  return Number.isNaN(best) ? clamp(Math.round(near) + mod(pc - Math.round(near) + 6) - 6, 0, 127) : best;
}
/** Where the bass stands on every chord: close to home and close to where it just was. */
export function feet(g: Ground, home: [number, number], range: [number, number] = [LOWEST, HIGHEST]): number[] {
  const mid = (home[0] + home[1]) / 2; let last = mid;
  return harms(g).map((h) => { const cs: number[] = []; for (let p = range[0]; p <= range[1]; p++) if (mod(p) === h.bass) cs.push(p); const p = cs.sort((a, b) => Math.abs(a - mid) * 0.7 + Math.abs(a - last) * 0.3 - Math.abs(b - mid) * 0.7 - Math.abs(b - last) * 0.3)[0] ?? place(h.bass, last); last = p; return p; });
}

/** Notes that can stay under everything in the range, best first: the first chord's bass, home, and the fifth of home. `clash` = share of the time it rubs against the chord above. */
export function pedals(g: Ground, r: Range): Array<{ pc: number; clash: number; what: 'home' | 'fifth' | 'first' }> {
  const key = keyOf(g), first = harmAt(g, r.a).bass, cs = [{ pc: mod(key.root), what: 'home' as const }, { pc: mod(key.root + 7), what: 'fifth' as const }, { pc: first, what: 'first' as const }];
  const out = cs.filter((c, i) => cs.findIndex((x) => x.pc === c.pc) === i).map((c) => { let bad = 0, all = 0; for (const h of harms(g)) { const d = Math.min(r.b, h.end) - Math.max(r.a, h.start); if (d <= 0) continue; all += d; bad += d * (h.solid.includes(c.pc) ? 0 : h.solid.some((x) => mod(c.pc - x) === 1) ? 1 : 0.3); } return { ...c, clash: bad / Math.max(1, all) }; });
  return out.sort((a, b) => a.clash - (a.pc === first ? 0.12 : 0) - b.clash + (b.pc === first ? 0.12 : 0));
}

// ── drums and melody ──
const KICK = new Set(['kick', 'kickSoft', 'chipKick', 'taiko']), LOW = new Set(['tomLow', 'conga', 'woodLow', 'knock']), SNARE = new Set(['snare', 'snareSoft', 'clap', 'rim', 'chipSnare', 'snap', 'brush']);
export const isKick = (h: Hit) => KICK.has(h.s), isSnare = (h: Hit) => SNARE.has(h.s);
/** The hits a bass player listens to: main kicks (or the lowest drum of the kit), and the backbeat without its ghost notes. */
export function beats(drums: Hit[]): { kick: number[]; snare: number[]; kickAll: number[] } {
  const pick = (f: (h: Hit) => boolean) => { const xs = drums.filter(f), top = Math.max(0, ...xs.map((h) => h.v)); return [...new Set(xs.filter((h) => h.v >= top * 0.55).map((h) => h.t))].sort((a, b) => a - b); };
  const k = drums.some(isKick) ? isKick : (h: Hit) => LOW.has(h.s); return { kick: pick(k), snare: pick(isSnare), kickAll: [...new Set(drums.filter(k).map((h) => h.t))].sort((a, b) => a - b) };
}
/** The finest step the drums use: sixteenths or eighths. A swinging song counts in eighths. */
export const pulse = (g: Ground) => { if (g.feel === 'swing') return E8; const odd = g.drums.filter((h) => { const u = Math.round(h.t / S16); return u % 2 === 1; }).length; return odd > g.drums.length * 0.06 ? S16 : E8; };
/** How late the drums play each sixteenth of the beat (their swing), so new notes lie in the same pocket instead of on a bare grid. */
const pocket = new WeakMap<Hit[], number[]>();
export function sway(g: Ground, t: number): number {
  if (g.feel === 'swing') return 0; let m = pocket.get(g.drums);
  if (!m) { const sum = [0, 0, 0, 0], n = [0, 0, 0, 0]; for (const h of g.drums) { const k = Math.round(h.t / S16), i = mod(k, 4), off = h.t - k * S16; if (i && Math.abs(off) < 90 && !SNARE.has(h.s)) { sum[i] += off; n[i]++; } } m = sum.map((x, i) => (n[i] >= 3 ? Math.round(x / n[i]) : 0)); pocket.set(g.drums, m); }
  return Math.abs(t - grid(t)) < 12 ? m[mod(Math.round(t / S16), 4)] : 0;
}
/** The melody pitch sounding at a tick, or null. */
export const melAt = (m: Lane | null, t: number) => m?.notes.find((n) => n.t <= t + 20 && n.t + n.d > t + 20)?.p ?? null;
/** Silences of the melody inside [a,b), at least `min` long. */
export function gaps(m: Lane | null, a: number, b: number, min = BEAT * 0.9): Range[] {
  if (!m) return [{ a, b }]; const out: Range[] = []; let t = a;
  for (const n of sortNotes(m.notes)) { if (n.t + n.d <= a) continue; if (n.t >= b) break; if (n.t - t >= min) out.push({ a: t, b: n.t }); t = Math.max(t, n.t + n.d); }
  if (b - t >= min) out.push({ a: t, b }); return out;
}

// ── choosing pitches as one line ──
/** A place where a note will start, in written (unswung) time. */
export interface Slot { t: number; d: number; v: number; art?: Art; /** Must be this pitch. */ fix?: number; /** Would like to be this pitch, this strongly. */ want?: number; pull?: number; /** A dead note: takes the pitch before it. */ dead?: boolean; lean?: number; locked?: Note; /** Pitch classes allowed here. */ only?: number[]; keep?: boolean; /** An existing note's exact start; `d` is then its exact length. */ at?: number }
/** Tendencies 0…1: how willing the line is to do each thing. */
export interface Taste { root: number; chord: number; scale: number; chromatic: number; color: number; step: number; leap: number; repeat: number; octave: number; drift: number; /** Lead into the next chord. */ lead: number; /** Let a new chord start on another chord tone than its bass. */ invert: number; home: [number, number]; range: [number, number] }
export const TASTE: Taste = { root: 0.6, chord: 0.6, scale: 0.4, chromatic: 0.1, color: 0, step: 0.5, leap: 0.4, repeat: 0.4, octave: 0.3, drift: 0, lead: 0.6, invert: 0, home: HOME, range: [LOWEST, 55] };
export const taste = (x: Partial<Taste>): Taste => ({ ...TASTE, ...x });
export interface TuneOpts { before?: number | null; after?: number | null; seed?: number; noise?: number; /** Extra cost of going from one pitch to the next, for relations to other voices. */ extra?: (i: number, prev: number, p: number) => number; /** Extra cost of a pitch at a place. */ unary?: (i: number, p: number) => number }
const BIG = 1e6;
/**
 * The cheapest line through all places. Every rule a bass player follows is a cost, so the whole phrase is weighed at once:
 * strong places want chord tones, in-between tones must resolve by step, a leap wants to turn back, the last note wants to lead.
 */
export function tune(slots: Slot[], g: Ground, w: Taste, o: TuneOpts = {}): number[] {
  const live = slots.map((s, i) => ({ s, i })).filter((x) => !x.s.dead), n = live.length; if (!n) return slots.map((s) => s.fix ?? o.before ?? 36);
  const [lo, hi] = w.range, ft = feet(g, w.home, w.range), seed = o.seed ?? 1, noise = o.noise ?? 0;
  const hs = live.map(({ s }) => harmFor(g, clock(s.t, g.feel), s.d)), head = live.map((_, k) => (k ? hs[k] !== hs[k - 1] : o.before == null || clock(live[0].s.t, g.feel) - hs[0].start < BEAT / 2));
  const kind = (h: Harm, p: number) => { const c = mod(p); return h.solid.includes(c) ? 2 : h.scale.includes(c) ? 1 : 0; };
  const sour = (h: Harm, p: number) => { const c = mod(p); return !h.solid.includes(c) && h.solid.some((x) => mod(c - x) === 1); };
  const one = (k: number, p: number): number => {
    const { s, i } = live[k], h = hs[k], c = mod(p), kd = kind(h, p), strong = weight(s.t) >= 2 || s.d >= BEAT * 1.4;
    let x = 0.24 * Math.max(0, w.home[0] - p, p - w.home[1]) + (noise ? noise * hash(seed, i, p) : 0) + (o.unary?.(i, p) ?? 0);
    if (s.want !== undefined) x += p === s.want ? 0 : (s.pull ?? 1) * (mod(p - s.want) === 0 ? 0.9 : 1.5);
    if (s.only) return s.only.includes(c) ? x : BIG;
    if (head[k]) return x + (c === h.bass ? 0 : h.over ? 8 : h.steady.includes(c) ? 3.2 * (1 - w.invert) + (c === h.fifth ? 0.9 : 0.2) : 12) + 0.05 * Math.abs(p - ft[h.i]);
    if (c === h.root || c === h.bass) return x + (1 - w.root);
    if (c === h.fifth) return x + (1 - w.chord) * 0.9 + 0.1;
    if (c === h.third) return x + (1 - w.chord) + 0.15;
    if (kd === 2) return x + (1 - w.chord) + (strong ? 0.9 : 0.3) - w.color * 0.5;
    if (kd === 1) return x + (strong ? 3.6 - w.color * 2 + (sour(h, p) ? 7 : 0) : 1 - w.scale + 0.15);
    return x + (w.chromatic <= 0 ? 40 : strong ? 14 : (1 - w.chromatic) * 1.1 + 0.2);
  };
  const move = (k: number, q: number, p: number): number => {
    const d = Math.abs(p - q), s = d === 0 ? 1 - w.repeat + (w.repeat < 0.15 ? 0.7 : 0) : d <= 2 ? 1 - w.step : d <= 4 ? 0.55 * (1 - w.step) + 0.45 * (1 - w.leap) + 0.12 : d === 5 || d === 7 ? 1.15 - w.leap : d === 12 ? 1.1 - w.octave : d < 12 ? 2.4 - w.leap * 0.7 : 6 + (d - 12) * 0.4;
    let x = s - (d ? Math.sign(p - q) * w.drift * 0.45 : 0);
    if (k > 0) { // the note before was in between: it has to go somewhere close
      const kd = kind(hs[k - 1], q); if (kd === 1 && !hs[k]?.solid.includes(mod(q)) && (d === 0 || d > 2)) x += 3.2; if (kd === 0 && d !== 1) x += 30; if (kd === 0 && kind(hs[k] ?? hs[k - 1], p) === 0) x += 0.8;
    }
    if (k < n && head[k] || k === n) x -= w.lead * (d === 1 ? 1 : d === 2 ? 0.8 : d === 5 || d === 7 ? 0.35 : 0);
    return x;
  };
  const turn = (r: number, q: number, p: number): number => {
    const a = q - r, b = p - q; let x = 0;
    if (a === 0 && b === 0) x += 1.3 * (1 - w.repeat);
    if (Math.abs(a) >= 5 && a !== 0 && Math.abs(a) !== 12 && Math.sign(a) === Math.sign(b) && Math.abs(b) > 2 && Math.abs(a + b) !== 12) x += 1.6;
    if (Math.abs(a) >= 5 && Math.abs(b) >= 5 && Math.sign(a) !== Math.sign(b)) x += 0.7 * (1 - w.octave);
    if (Math.sign(a) === Math.sign(b) && Math.abs(a) <= 2 && Math.abs(b) <= 2 && a && b) x -= 0.25 * w.step;
    if (r === p && q !== r) x += 0.35 * (1 - w.repeat);
    return x;
  };
  const cands = live.map(({ s }, k) => { if (s.fix !== undefined) return [{ p: s.fix, c: 0 }]; const out: Array<{ p: number; c: number }> = []; for (let p = lo; p <= hi; p++) { const c = one(k, p); if (c < BIG) out.push({ p, c }); } out.sort((a, b) => a.c - b.c); return out.length ? out.slice(0, 16) : [{ p: s.want ?? ft[hs[k].i], c: 0 }]; });
  if (o.after != null) cands.push([{ p: o.after, c: 0 }]);
  const N = cands.length, first = cands[0].map((x) => x.c + (o.before != null ? move(0, o.before, x.p) + (o.extra?.(live[0].i, o.before, x.p) ?? 0) : 0));
  if (N === 1) { const b = first.indexOf(Math.min(...first)); return spread(slots, live.map((x) => x.i), [cands[0][b].p], o.before); }
  // state = the last two pitches
  let cost = cands[1].map((y) => cands[0].map((x, a) => first[a] + y.c + move(1, x.p, y.p) + (o.before != null ? turn(o.before, x.p, y.p) : 0) + (live[1] ? o.extra?.(live[1].i, x.p, y.p) ?? 0 : 0)));
  const back: number[][][] = [];
  for (let k = 2; k < N; k++) {
    const A = cands[k - 2], B = cands[k - 1], C = cands[k], nx: number[][] = [], bk: number[][] = [];
    for (let c = 0; c < C.length; c++) { nx.push([]); bk.push([]); for (let b = 0; b < B.length; b++) { const m = C[c].c + move(k, B[b].p, C[c].p) + (live[k] ? o.extra?.(live[k].i, B[b].p, C[c].p) ?? 0 : 0); let best = Infinity, w0 = 0; for (let a = 0; a < A.length; a++) { const v = cost[b][a] + turn(A[a].p, B[b].p, C[c].p); if (v < best) { best = v; w0 = a; } } nx[c].push(best + m); bk[c].push(w0); } }
    cost = nx; back.push(bk);
  }
  let c = 0, b = 0, best = Infinity; cost.forEach((r, x) => r.forEach((v, y) => { if (v < best) { best = v; c = x; b = y; } }));
  const idx = [c, b]; for (let k = N - 1; k >= 2; k--) { const a = back[k - 2][c][b]; idx.push(a); c = b; b = a; }
  return spread(slots, live.map((x) => x.i), idx.reverse().slice(0, n).map((x, k) => cands[k][x].p), o.before);
}
const spread = (slots: Slot[], at: number[], ps: number[], before?: number | null) => { const out: number[] = []; let last = before ?? ps[0], k = 0; slots.forEach((_, i) => { if (at[k] === i) last = ps[k++]; out.push(last); }); return out; };

// ── putting music into a line ──
export type Draft = Omit<Note, 'id'> & { /** Set when it is an existing note that was changed. */ id?: string; /** The pitch is meant: do not repair it. */ keep?: boolean };
export type Line = Pick<Ask, 'ground' | 'line' | 'range'>;
export const inRange = (n: Note, r: Range) => n.t >= r.a && n.t < r.b;
/** Notes a generator may replace. */
export const mine = (a: Line) => sortNotes(a.line.filter((n) => inRange(n, a.range) && !n.lock));
/** Notes that stay exactly as they are. */
export const kept = (a: Line) => a.line.filter((n) => !inRange(n, a.range) || n.lock);
export const bars = (r: Range) => { const out: number[] = []; for (let b = Math.floor(r.a / BAR); b * BAR < r.b; b++) out.push(b); return out; };
/** The pitch before the range (if it is still in the ear) and the one the range leads to. */
export function edges(a: Line, home: [number, number] = HOME): { before: number | null; after: number } {
  const ns = sortNotes(a.line), p = ns.filter((n) => n.t < a.range.a && n.art !== 'ghost').at(-1), q = ns.find((n) => n.t >= a.range.b && n.art !== 'ghost'), h = a.range.b >= a.ground.len ? harms(a.ground)[0] : harmAt(a.ground, a.range.b);
  return { before: p && a.range.a - p.t - p.d < 2 * BAR ? Math.round(p.p) : null, after: q && q.t - a.range.b < BEAT ? Math.round(q.p) : feet(a.ground, home)[h.i] };
}
/** Merges new notes with everything that must not move: nothing overlaps, nothing leaves the range, nothing kept is changed. */
export function commit(a: Line, made: Draft[], tag: string): Note[] {
  const { ground: g, range: r } = a, keep = kept(a), wall = keep.filter((n) => n.t + n.d > r.a && n.t < r.b).sort((x, y) => x.t - y.t), end = Math.min(r.b, g.len), out: Draft[] = [], tails = new Map(a.line.filter((n) => inRange(n, r) && n.t + n.d > end).map((n) => [n.id, n.t + n.d]));
  for (const m of [...made].sort((x, y) => x.t - y.t || y.v - x.v)) {
    let t = Math.round(m.t), e = Math.round(m.t + m.d); if (t < r.a && t > r.a - 100) t = r.a; if (t < r.a || t >= end) continue;
    const w = wall.find((n) => n.t <= t && n.t + n.d > t); if (w) { const z = w.t + w.d; if (z - t > 90 && e - z < BEAT) continue; t = z - t <= 90 ? Math.ceil(z) : clock(Math.ceil(unclock(z, g.feel) / E8 - 0.01) * E8, g.feel); if (wall.some((n) => n.t <= t && n.t + n.d > t)) continue; }
    const nx = wall.find((n) => n.t > t); if (nx) { if (nx.t - t < 70) continue; e = Math.min(e, Math.floor(nx.t)); }
    // a note that already rang over the end of the range may keep doing so
    const o = m.id === undefined ? undefined : tails.get(m.id); e = Math.min(e, o === undefined ? end : Math.max(end, o)); const l = out.at(-1); if (l && t - l.t < 40) { if (l.art !== 'ghost' || m.art === 'ghost') continue; out.pop(); }
    const q = out.at(-1); if (q && q.t + q.d > t) q.d = t - q.t; if (e - t >= 40) out.push({ ...m, t, d: e - t });
  }
  // a kept note may have made a planned resolution impossible
  const all = [...out.map((n) => ({ n, own: true })), ...keep.map((n) => ({ n: n as Draft, own: false }))].filter((x) => x.n.art !== 'ghost').sort((x, y) => x.n.t - y.n.t);
  for (let i = all.length - 1; i >= 0; i--) {
    const { n, own } = all[i]; if (!own || n.keep || n.c) continue; const h = harmFor(g, n.t, n.d), pc = mod(Math.round(n.p)); if (h.solid.includes(pc)) continue;
    const nx = all[i + 1]?.n ?? null, gap = nx ? Math.abs(nx.p - n.p) : 0, near = !nx || nx.t - n.t <= 2 * BEAT, inKey = h.scale.includes(pc), bad = inKey ? n.d >= BEAT * 1.4 && h.solid.some((x) => mod(pc - x) === 1) : nx ? gap !== 1 || !near : r.b < g.len && n.d > BEAT;
    if (bad) n.p = nearest(n.p, h.solid, nx?.p);
  }
  const used = new Set(keep.map((n) => n.id));
  return sortNotes([...keep, ...out.map((n): Note => { const { keep: _, ...x } = n; let id = n.id ?? `${tag}-${n.t.toString(36)}`, k = 2; while (used.has(id)) id = `${tag}-${n.t.toString(36)}.${k++}`; used.add(id); return clean({ ...x, id, v: Math.round(clamp(n.v, 0.05, 1) * 1000) / 1000 }); })]);
}
const clean = (n: Note): Note => { const o = { ...n }; for (const k of Object.keys(o) as Array<keyof Note>) if (o[k] === undefined) delete o[k]; return o; };
const nearest = (p: number, pcs: number[], to?: number) => { let b = p, c = Infinity; for (let q = Math.round(p) - 6; q <= p + 6; q++) if (pcs.includes(mod(q))) { const x = Math.abs(q - p) + (to === undefined ? 0 : Math.abs(q - to) * 0.1); if (x < c) { c = x; b = q; } } return b; };

/** Slots → a finished line: locked notes take part in the line (so it leads to them) but are never rewritten. */
export function compose(a: Line, slots: Slot[], w: Taste, o: TuneOpts & { tag: string; lean?: number }): Note[] {
  const { ground: g, range: r } = a, e = edges(a, w.home), locks = sortNotes(a.line.filter((n) => n.lock && inRange(n, r))), open = Math.max(r.a, ...a.line.filter((n) => n.t < r.a).map((n) => n.t + n.d));
  const sl = slots.filter((s) => { const t = s.at ?? clock(s.t, g.feel); return t >= r.a - 1 && t < Math.min(r.b, g.len) && (t >= open - 90) && !locks.some((n) => t > n.t - 70 && t < n.t + n.d); });
  for (const n of locks) sl.push({ t: unclock(n.t, g.feel), d: n.d, v: n.v, fix: Math.round(n.p), locked: n, dead: n.art === 'ghost' }); sl.sort((x, y) => x.t - y.t);
  const keepAt = new Map(sl.map((s, i) => [slots.indexOf(s), i])), back = new Map([...keepAt].map(([x, y]) => [y, x]));
  const ps = tune(sl, g, w, { before: e.before, after: e.after, ...o, extra: o.extra && ((i, q, p) => o.extra!(back.get(i) ?? -1, q, p)), unary: o.unary && ((i, p) => o.unary!(back.get(i) ?? -1, p)) });
  return commit(a, sl.flatMap((s, i) => { if (s.locked) return []; if (s.at !== undefined) return [{ t: s.at, d: s.d, p: ps[i], v: s.v, ...(s.art ? { art: s.art } : {}), keep: true }]; const t = clock(s.t, g.feel) + (o.lean ?? 0) + (s.lean ?? sway(g, s.t)); return [{ t, d: Math.max(60, clock(s.t + s.d, g.feel) + (o.lean ?? 0) - t), p: ps[i], v: s.v, ...(s.art ? { art: s.art } : {}), ...(s.keep ? { keep: true } : {}) }]; }), o.tag);
}
/** Onsets in written ticks → slots whose length is a share of the room before the next one. */
export function room(ts: Array<number | { t: number; d?: number; v?: number; art?: Art; dead?: boolean; want?: number; pull?: number; only?: number[]; fix?: number; keep?: boolean; hold?: number }>, end: number, hold = 0.92, vel: (t: number) => number = touch): Slot[] {
  const xs = ts.map((x) => (typeof x === 'number' ? { t: x } : x)).sort((x, y) => x.t - y.t).filter((x, i, l) => !i || x.t - l[i - 1].t > 30);
  return xs.map((x, i) => { const gap = (xs[i + 1]?.t ?? end) - x.t; return { ...x, d: x.dead ? Math.min(gap, S16) * 0.8 : Math.min(x.d ?? Infinity, gap * (x.hold ?? hold)), v: x.v ?? vel(x.t), ...(x.dead ? { art: 'ghost' as Art } : {}) }; });
}
/** Even, human loudness: the downbeat carries, off-beats sit back. */
export const touch = (t: number) => [0.66, 0.72, 0.76, 0.84][weight(t)];

// ── takes ──
export const take = (id: string, name: string, why: string, notes: Note[], sound?: string): Take => ({ id, name, why, notes, ...(sound ? { sound } : {}) });
/** How different two lines are in a range, 0…1: when notes start, which pitches, how long they last. */
export function apart(a: Note[], b: Note[], r: Range): number {
  const k = (ns: Note[]) => ns.filter((n) => inRange(n, r) && n.art !== 'ghost'), x = k(a), y = k(b); if (!x.length || !y.length) return x.length === y.length ? 0 : 1;
  let same = 0; for (const n of x) { const m = y.find((q) => Math.abs(q.t - n.t) < 70); if (m) same += 0.5 + (m.p === n.p ? 0.35 : mod(m.p - n.p) === 0 ? 0.15 : 0) + 0.15 * (Math.min(m.d, n.d) / Math.max(m.d, n.d)); }
  return 1 - same / Math.max(x.length, y.length);
}
/** Drops takes that sound like one already in the list. */
export function distinct(ts: Take[], r: Range, min = 0.12): Take[] { const out: Take[] = []; for (const t of ts) if (out.every((o) => apart(o.notes, t.notes, r) >= min)) out.push(t); return out; }
/** When a line is thinned or bent, an outside note may lose the half step it was going to. Such a note gives up its claim, so `commit` can bring it home. */
export function release<T extends Draft>(was: Note[], now: T[], g: Ground): T[] {
  const a = sortNotes(was.filter((n) => n.art !== 'ghost')), b = now.filter((n) => n.art !== 'ghost').sort((x, y) => x.t - y.t);
  return now.map((n) => { const i = n.id === undefined ? -1 : a.findIndex((x) => x.id === n.id); if (i < 0 || n.art === 'ghost') return n; const h = harmFor(g, n.t, n.d), pc = mod(Math.round(n.p)), q = a[i + 1], z = b[b.indexOf(n) + 1]; if (h.solid.includes(pc) || h.scale.includes(pc) || !q || Math.abs(q.p - a[i].p) !== 1 || !z || Math.abs(z.p - n.p) === 1) return n; const { keep: _, ...r } = n; return r as T; });
}
/** Every note in the range as a slot, for generators that keep the rhythm. */
export const slotsOf = (a: Line): Slot[] => mine(a).map((n) => ({ t: unclock(n.t, a.ground.feel), at: n.t, d: n.d, v: n.v, ...(n.art ? { art: n.art } : {}), dead: n.art === 'ghost', want: Math.round(n.p) }));
