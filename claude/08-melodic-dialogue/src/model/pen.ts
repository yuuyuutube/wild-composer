/**
 * The pen: from an idea (when, how long, roughly how high) to real notes. It is the one place where a line meets the harmony,
 * the other voices and the notes nobody may touch, so every strategy obeys the same musical rules. Pure and seeded.
 */
import { makeRng } from '@core/domain/rng';
import { sortNotes } from '@kit/ground';
import { BAR, BEAT, chordAt, inScale, mod, noteName, scaleOver, sour, swing, tones, weight, type Chord, type Feel, type Key } from '@kit/theory';
import type { Art, Ground, Note } from '@kit/types';
import type { Ask, Magnet, Profile, Range, Take, Voice } from './types';

export const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));
export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
export const mean = (xs: number[]) => (xs.length ? sum(xs) / xs.length : 0);
export const end = (n: Pick<Note, 't' | 'd'>) => n.t + n.d;
/** A short stable id from anything: the same request always gives the same ids. */
export const hash = (...xs: unknown[]) => { let h = 2166136261; for (const c of JSON.stringify(xs)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0).toString(36); };

// ── written time: rhythm is thought of on an even grid and swung when it is written down ──
export const flat = (t: number, feel: Feel) => {
  if (feel === 'straight') return Math.round(t);
  const b = Math.floor(t / BEAT), f = t / BEAT - b, L = 2 / 3; return Math.round((b + (f <= L ? f / L / 2 : 0.5 + (f - L) / (1 - L) / 2)) * BEAT);
};
/** A hand is never exactly on the grid: read what was meant, in sixteenths or triplets. */
export const snap = (t: number) => { for (const g of [480, 240, 320, 120, 160]) { const r = Math.round(t / g) * g; if (Math.abs(r - t) <= 36) return r; } return Math.round(t); };

// ── heights: steps of the key, so a shape can move without leaving the scale; x.5 = between two steps ──
export function rungOf(k: Key, p: number): number { const q = Math.round(p) - k.root, o = Math.floor(q / 12), r = mod(q), i = k.scale.indexOf(r); return o * k.scale.length + (i >= 0 ? i : k.scale.filter((s) => s < r).length - 0.5); }
export function pitchAt(k: Key, h: number): number { const n = k.scale.length, lo = Math.floor(h), at = (x: number) => k.root + 12 * Math.floor(x / n) + k.scale[mod(x, n)]; return h === lo ? at(lo) : Math.floor((at(lo) + at(lo + 1)) / 2); }
export const harmonyAt = (g: Ground, t: number): Chord | null => (g.chords.length ? chordAt(g.chords, clamp(t, 0, g.len - 1)) : null);

export interface Dot { t: number; d: number; /** Height in steps of the key. */ h: number; v: number; /** The note it was taken from. */ src?: string; art?: Art; /** Pitch classes it must land on. */ only?: number[]; /** May rub: a tension meant as one. */ free?: boolean }
/** `at` = written tick of the first dot, dots count from there. */
export interface Idea { at: number; len: number; dots: Dot[] }

/** One line only: the top note where several start together. */
export const mono = (ns: Note[]) => sortNotes(ns).filter((n, i, a) => !(a[i + 1] && Math.abs(a[i + 1].t - n.t) < 40));
export function ideaOf(notes: Note[], g: Ground): Idea {
  const ns = mono(notes); if (!ns.length) return { at: 0, len: 0, dots: [] };
  const s = ns.map((n) => snap(flat(n.t, g.feel))), at = s[0];
  const dots = ns.map((n, i): Dot => {
    const gap = i + 1 < ns.length ? s[i + 1] - s[i] : Infinity, raw = Math.max(60, flat(end(n), g.feel) - flat(n.t, g.feel));
    // a note that nearly reaches the next one was written to reach it
    const d = raw > gap * 0.8 ? gap : Math.min(gap, Math.max(120, Math.round((raw / 0.92) / 240) * 240));
    return { t: s[i] - at, d, h: rungOf(g.key, n.p), v: n.v, src: n.id };
  }).filter((d) => d.d > 0);
  const l = dots.at(-1)!; return { at, len: l.t + l.d, dots };
}
export const lift = (i: Idea, steps: number): Idea => ({ ...i, dots: i.dots.map((d) => ({ ...d, h: d.h + steps })) });
export const centre = (i: Idea) => { const w = sum(i.dots.map((d) => d.d)) || 1; return sum(i.dots.map((d) => d.h * d.d)) / w; };
/** Everything before `len`; the last note keeps at least half a beat or goes. */
export const cutTo = (i: Idea, len: number): Idea => { const dots = i.dots.filter((d) => d.t < len - 100).map((d) => ({ ...d, d: Math.min(d.d, len - d.t) })); return { ...i, dots, len: Math.min(i.len, len) }; };
export const after = (a: Idea, b: Dot[], from = a.len): Idea => { const dots = [...a.dots, ...b.map((d) => ({ ...d, t: d.t + from }))], l = dots.at(-1); return { ...a, dots, len: l ? l.t + l.d : a.len }; };

/** How much a dot matters to the shape: ends, peaks, strong places and long notes stay when others go. */
export const worth = (i: Idea, at = i.at) => i.dots.map((d, k, a) => { const p = a[k - 1], n = a[k + 1]; return weight(at + d.t) * 1.1 + Math.min(2, d.d / BEAT) + (k === 0 ? 2.5 : 0) + (!n ? 2.5 : 0) + (p && n && (d.h - p.h) * (d.h - n.h) > 0 ? 1.2 : 0) + (d.only ? 9 : 0); });
/** Fewer notes, same outline: the least important go and the one before holds on. */
export function thin(i: Idea, count: number, at = i.at, hold = true): Idea {
  let dots = i.dots;
  while (dots.length > Math.max(1, count)) {
    const w = worth({ ...i, dots }, at), k = w.reduce((m, x, j) => (j && x < w[m] ? j : m), dots.length > 1 ? 1 : 0), gone = dots[k];
    dots = dots.flatMap((d, j) => (j === k ? [] : j === k - 1 && hold && d.t + d.d >= gone.t - 10 ? [{ ...d, d: Math.min(gone.t + gone.d - d.t, 4 * BEAT) }] : [d]));
  }
  return { ...i, dots };
}
/** More notes, same outline: the longest notes are divided by a step on the way to the next one. */
export function enrich(i: Idea, count: number): Idea {
  let dots = i.dots.map((d) => ({ ...d }));
  while (dots.length < count) {
    let k = -1; dots.forEach((d, j) => { if (d.d >= BEAT && !d.only && (k < 0 || d.d > dots[k].d)) k = j; }); if (k < 0) break;
    const d = dots[k], n = dots[k + 1], first = d.d >= 1.5 * BEAT && d.d % BEAT !== 0 ? Math.round((d.d * 2) / 3 / 240) * 240 : Math.round(d.d / 2 / 240) * 240, gap = n ? n.h - d.h : -1;
    const h = Math.abs(gap) >= 2 ? d.h + Math.sign(gap) * Math.max(1, Math.round(Math.abs(gap) / 2)) : d.h + (gap > 0 ? -1 : 1);
    dots = [...dots.slice(0, k), { ...d, d: first }, { t: d.t + first, d: d.d - first, h, v: d.v * 0.9 }, ...dots.slice(k + 1)];
  }
  return { ...i, dots };
}

// ── settling ──
export type Close = 'home' | 'open' | 'hang' | 'chord';
export interface Room {
  ground: Ground; /** Notes of the other voices that sound meanwhile. */ others: Note[]; lo: number; hi: number; seed: number;
  harmony?: Magnet['harmony']; end?: Close; /** Pitch before this line. */ before?: number; /** 0…2: how much the wanted intervals count. */ keep?: number; /** 0…2: how much the wanted register counts. */ pull?: number;
  /** One voice to move against or with. */
  against?: Note[]; motion?: 'contrary' | 'similar'; side?: 'above' | 'below'; /** Avoid parallel fifths and octaves with `against`. */ strict?: boolean; /** Wants thirds and sixths with `against`. */ sweet?: boolean; hold?: number; maxLeap?: number; spice?: number; /** 0…2: a melody that walks. Steps are wanted, whatever the drawn shape says. */ walk?: number;
}
export interface Bent { src?: string; t: number; from: string; to: string; why: string }
export interface Settled { notes: Note[]; bent: Bent[]; /** The whole line moved by this many steps. */ shift: number }
/** Degrees of the key that do not feel like an arrival, and do not rub against the chord. */
export function unstable(g: Ground, t: number): number[] {
  const c = harmonyAt(g, t), home = [0, 2, 4].map((i) => mod(g.key.root + (g.key.scale[i] ?? 0))), sc = c ? scaleOver(g.key, c) : g.key.scale.map((i) => mod(g.key.root + i));
  const free = sc.filter((x) => !home.includes(x) && !(c && sour(c, x))); return free.length ? free : sc.filter((x) => x !== home[0] && !(c && sour(c, x)));
}
/** The chord a note starts on (or the next one when it only leans into it), and the others it reaches into. */
function under(g: Ground, s: number, e: number): { c: Chord | null; more: Chord[] } {
  const c = harmonyAt(g, s + 1); if (!c) return { c, more: [] }; const more = g.chords.filter((x) => x.start > s + 1 && e - x.start > 240 && x.sym !== c.sym), l = more[0];
  return l && l.start - s < 0.5 * BEAT ? { c: l, more: more.slice(1) } : { c, more };
}
export const sounding = (ns: Note[], t: number) => ns.filter((n) => n.t <= t + 20 && end(n) > t + 20);
export const topAt = (ns: Note[], t: number): number | null => { const s = sounding(ns, t); return s.length ? Math.max(...s.map((n) => n.p)) : null; };

/** The line of pitches that keeps the wanted shape while strong and long notes rest on the chord, passing notes leave by step and leaps are answered. */
export function settle(idea: Idea, at: number, r: Room): Settled {
  const g = r.ground, k = g.key, ds = idea.dots.filter((d) => at + d.t < g.len && d.d > 0); if (!ds.length) return { notes: [], bent: [], shift: 0 };
  const rng = makeRng(r.seed >>> 0), mode = r.harmony ?? 'scale', keep = r.keep ?? 1, pull = r.pull ?? 1, last = ds.length - 1;
  // when someone's own words are quoted, a plain quarter note on a weak beat may stay a passing note: staying recognisable matters more
  const faith = keep >= 1.5, long = 1.5 * BEAT;
  const slots = ds.map((d, i) => {
    const T = at + d.t, S = swing(T, g.feel), E = Math.min(g.len, swing(T + d.d, g.feel)), u = under(g, S, E);
    let only = d.only; if (!only && i === last && r.end) { const tn = u.c ? tones(u.c) : null, home = mod(k.root);
      only = r.end === 'home' ? [!tn || tn.includes(home) ? home : u.c!.root] : r.end === 'hang' ? unstable(g, S) : r.end === 'open' ? (tn ?? [1, 4].map((x) => mod(k.root + k.scale[x]))).filter((x) => x !== home && !(u.c && u.c.root === x && tn!.length > 1)) : tn ?? undefined; }
    return { d, T, S, E, ...u, only, strong: weight(T) >= 2 || d.d >= long || (i === last && (!faith || !!r.end)), slow: !faith && d.d >= 0.9 * BEAT };
  });
  const ag = slots.map((s) => (r.against ? topAt(r.against, s.S) : null));
  const cands = slots.map((s, i) => {
    const want = pitchAt(k, s.d.h), hi = Math.min(r.hi, 127), lo = Math.max(r.lo, 0), pcs = s.only ?? (mode === 'free' ? [...Array(12).keys()] : s.c ? scaleOver(k, s.c) : k.scale.map((x) => mod(k.root + x)));
    let ps: number[] = []; for (const reach of [8, 13, 40]) { ps = []; for (let p = lo; p <= hi; p++) if (pcs.includes(mod(p)) && Math.abs(p - clamp(want, lo, hi)) <= reach) ps.push(p); if (ps.length) break; }
    if (!ps.length) ps = [clamp(Math.round(want), lo, hi)];
    const near = r.others.filter((n) => Math.min(s.E, end(n)) - Math.max(s.S, n.t) >= 180);
    return ps.map((p) => {
      const pc = mod(p), rung = rungOf(k, p), tn = s.c ? tones(s.c) : null, isT = !tn || tn.includes(pc), bad = !!s.c && sour(s.c, pc);
      let c = Math.abs(rung - s.d.h) * 0.5 * pull + rng.next() * (r.spice ?? 0.35);
      if (!isT && !s.only) c += s.strong ? (mode === 'free' || s.d.free ? 1 : mode === 'color' && !bad ? 2.2 : 15) : (bad ? 1.4 : s.slow ? 1.6 : 0.5) * (mode === 'chord' ? 8 : 1);
      if (bad && s.d.d >= 0.7 * BEAT && !s.d.free && mode !== 'free') c += 9;
      if (mode !== 'free' && !isT && !inScale(k, s.c, p)) c += 4;
      for (const q of s.more) if (!tones(q).includes(pc) && !s.d.free) c += sour(q, pc) || !scaleOver(k, q).includes(pc) ? 7 : 2;
      for (const n of near) {
        const gap = Math.abs(p - Math.round(n.p)), over = Math.min(s.E, end(n)) - Math.max(s.S, n.t), long = over / BEAT, hit = Math.abs(n.t - s.S) < 60;
        c += gap === 1 ? 6 + 5 * long : gap === 13 ? 3 + 2 * long : gap === 11 ? (s.strong ? 1.6 : 0.3) : gap === 2 ? 1.6 * Math.min(1, long) + (s.strong ? 0.8 : 0) : gap === 6 && s.strong ? 0.8 : gap === 0 ? (hit ? 1.6 : 0.8) : 0;
        if (r.side === 'above' && p <= n.p) c += 5 + (n.p - p) * 0.3; if (r.side === 'below' && p >= n.p) c += 5 + (p - n.p) * 0.3;
      }
      if (r.sweet && ag[i] !== null) { const q = mod(Math.abs(Math.round(ag[i]!) - p)); c += [3, 4, 8, 9].includes(q) ? 0 : [0, 5, 7].includes(q) ? 2 : s.strong ? 12 : 3.5; }
      if (i === 0 && r.before !== undefined) c += Math.max(0, Math.abs(p - r.before) - 5) * 0.5;
      if (p > r.hi - 2 || p < r.lo + 2) c += 0.3;
      return { p, rung, c, off: !isT };
    });
  });
  const pair = (i: number, a: (typeof cands)[0][0], b: (typeof cands)[0][0]) => {
    const x = ds[i - 1], y = ds[i], dh = y.h - x.h, dr = b.rung - a.rung, iv = Math.abs(b.p - a.p), gap = y.t - x.t - x.d;
    let c = Math.abs(dr - dh) * 1.25 * keep; if (dh !== 0 && dr === 0) c += 3.2 * keep; else if (dh !== 0 && Math.sign(dr) !== Math.sign(dh)) c += 4 * keep; else if (dh === 0 && dr !== 0) c += 1.6 * keep;
    if (iv === 6) c += 3; else if (iv === 10 || iv === 11) c += 5; else if (iv > 12) c += 8; else if (iv > 7) c += iv === 12 ? 1 : 1.4;
    if (r.walk) c += [2.6, 0, 1.9, 3.6, 6][Math.min(4, Math.round(Math.abs(dr)))] * r.walk;
    if (r.maxLeap && iv > r.maxLeap) c += (iv - r.maxLeap) * 2;
    if (a.off && iv > 2) c += gap >= BEAT ? 2 : faith && iv <= 4 && Math.abs(dr - dh) < 0.6 ? 1.5 : 7; if (b.off && iv > 2 && !slots[i].strong) c += 1.5;
    if (r.against && ag[i - 1] !== null && ag[i] !== null) {
      const o = Math.sign(ag[i]! - ag[i - 1]!), m = Math.sign(b.p - a.p); if (r.motion && o) c += r.motion === 'contrary' ? (m === -o ? 0 : m === 0 ? 2.5 : 6) : m === o ? 0 : m === 0 ? 2.5 : 6;
      if (r.strict && o && m === o) { const i1 = mod(ag[i - 1]! - a.p), i2 = mod(ag[i]! - b.p); if ((i1 === 7 && i2 === 7) || (i1 === 0 && i2 === 0)) c += 14; else if ((i2 === 7 || i2 === 0) && iv > 2) c += 3; }
    }
    return c;
  };
  const triple = (i: number, z: number, a: number, b: number) => {
    const l1 = a - z, l2 = b - a, w1 = ds[i - 1].h - ds[i - 2].h, w2 = ds[i].h - ds[i - 1].h; let c = 0;
    if (Math.abs(l1) > 5 && l2 !== 0 && (Math.sign(l2) === Math.sign(l1) ? Math.abs(l2) > 2 : Math.abs(l2) > 7)) c += Math.sign(w1) === Math.sign(w2) && Math.abs(w2) > 1 ? 1.2 : 3;
    if (l1 === 0 && l2 === 0) c += w1 === 0 && w2 === 0 ? 2.5 : 6; return c;
  };
  // best[a][b]: cheapest way to arrive with notes i−1 = a, i = b
  let pick: number[];
  if (!last) pick = [cands[0].reduce((m, x, i, a) => (x.c < a[m].c ? i : m), 0)];
  else {
    let best = cands[0].map((a) => cands[1].map((b) => a.c + b.c + pair(1, a, b))); const back: number[][][] = [];
    for (let i = 2; i <= last; i++) {
      const A = cands[i - 2], B = cands[i - 1], C = cands[i], nx = B.map(() => C.map(() => Infinity)), fr = B.map(() => C.map(() => 0));
      B.forEach((b, ib) => C.forEach((c, ic) => { const e = c.c + pair(i, b, c); for (let ia = 0; ia < A.length; ia++) { const v = best[ia][ib] + e + triple(i, A[ia].p, b.p, c.p); if (v < nx[ib][ic]) { nx[ib][ic] = v; fr[ib][ic] = ia; } } }));
      back.push(fr); best = nx;
    }
    let bi = 0, bj = 0; best.forEach((row, i) => row.forEach((v, j) => { if (v < best[bi][bj]) { bi = i; bj = j; } }));
    pick = new Array<number>(last + 1); pick[last] = bj; pick[last - 1] = bi; for (let i = last; i >= 2; i--) pick[i - 2] = back[i - 2][pick[i - 1]][pick[i]];
  }
  const bent: Bent[] = [], shift = median(slots.map((_, i) => cands[i][pick[i]].rung - ds[i].h));
  const notes = slots.map((s, i): Note => {
    const c = cands[i][pick[i]], p = c.p, want = pitchAt(k, s.d.h + Math.round(shift)); let e = Math.min(s.E, i < last ? slots[i + 1].S : s.E);
    // a held note that stops belonging when the harmony turns lets go there
    const off = s.d.free ? undefined : s.more.find((q) => !tones(q).includes(mod(p)) && (sour(q, mod(p)) || !scaleOver(k, q).includes(mod(p)))); if (off) e = Math.min(e, off.start);
    if (Math.abs(p - want) > 0 && s.d.src) bent.push({ src: s.d.src, t: s.S, from: noteName(want), to: noteName(p), why: s.c && s.strong && !tones(s.c).includes(mod(want)) ? `${noteName(want)} 不在 ${s.c.sym} 裡，又落在重要的位置` : s.only ? '結尾需要落在這裡' : r.others.some((n) => Math.min(end(n), s.E) - Math.max(n.t, s.S) > 180 && [1, 13].includes(Math.abs(Math.round(n.p) - want))) ? '避開和其他聲部的半音摩擦' : '讓前後接得順' });
    return { id: '', t: s.S, d: Math.max(80, Math.round((e - s.S) * (s.d.art === 'staccato' ? 0.5 : s.d.art === 'legato' ? 1 : e - s.S <= BEAT / 2 ? Math.max(0.8, r.hold ?? 0.92) : r.hold ?? 0.92))), p, v: clamp(s.d.v, 0.05, 1), ...(s.d.art ? { art: s.d.art } : {}) };
  });
  return { notes, bent, shift: Math.round(shift) };
}
export const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor((s.length - 1) / 2)] : 0; };

// ── who else is sounding, and what must not be touched ──
export const voiceOf = (a: Pick<Ask, 'voices'>, id: string): Voice | undefined => a.voices.find((v) => v.id === id);
/** Notes of every other voice that is on, plus the accompaniment's own melody and bass. */
export function othersOf(a: Pick<Ask, 'voices' | 'ground' | 'who'>): Note[] {
  const vs = a.voices.filter((v) => v.id !== a.who && !v.muted), known = new Set(a.voices.map((v) => v.id)), g = a.ground; void g;
  return sortNotes([...vs.flatMap((v) => v.notes), ...(g.melody && !known.has(g.melody.id) ? g.melody.notes : [])]);
}
const inside = (n: Note, r: Range) => n.t >= r.a && n.t < r.b;
export const isHeld = (v: Voice, n: Note) => !!n.lock || v.lock || v.held.some((h) => n.t < h.b && end(n) > h.a);
/** Why this voice cannot be written on here, or null. */
export function cannot(a: Pick<Ask, 'voices' | 'who' | 'range' | 'ground'>): string | null {
  const v = voiceOf(a, a.who); if (!v) return '找不到這個聲部'; if (v.lock) return `「${v.name}」鎖住了，先解鎖才能改`;
  if (a.range.b - a.range.a < BEAT / 2) return '這一段太短，放不下聲音'; if (v.held.some((h) => h.a <= a.range.a && h.b >= a.range.b)) return '這一句被你留住了，不會改'; return null;
}
/** Puts a take into a voice: locked notes, kept phrases and everything outside the range stay exactly as they were. */
export function merge(v: Voice, take: Pick<Take, 'notes'>, r: Range): Voice {
  if (v.lock) return v; const stay = v.notes.filter((n) => !inside(n, r) || isHeld(v, n)), ids = new Set(stay.map((n) => n.id));
  const fresh = take.notes.filter((n) => !ids.has(n.id) || !stay.some((s) => s.id === n.id && s.t === n.t && s.p === n.p)).map((n) => { let id = n.id, k = 2; while (ids.has(id)) id = `${n.id}~${k++}`; ids.add(id); return id === n.id ? n : { ...n, id }; });
  return { ...v, notes: sortNotes([...stay, ...clear(v, fresh, r)]) };
}
/** New notes make room for the ones that stay: shortened before them, gone where they would collide. */
export function clear(v: Voice, ns: Note[], r: Range): Note[] {
  const walls: Range[] = [...v.held, ...v.notes.filter((n) => !inside(n, r) || n.lock).map((n) => ({ a: n.t, b: end(n) }))];
  return ns.filter((n) => n.t >= r.a && n.t < r.b).flatMap((n) => { let e = Math.min(end(n), r.b); for (const w of walls) { if (n.t >= w.a && n.t < w.b) return []; if (w.a > n.t && w.a < e) e = w.a; } return e - n.t < 80 ? [] : [e === end(n) ? n : { ...n, d: e - n.t }]; });
}

// ── a player's hands ──
/** Loudness and touch from a profile. Timing leans evenly; nothing here changes which notes are played. */
export function touch(ns: Note[], p: Profile, g: Ground, r: Range, seed: number): Note[] {
  const rng = makeRng((seed ^ (p.seed * 7919)) >>> 0), n = ns.length, w = Object.entries(p.art).filter(([, x]) => (x ?? 0) > 0) as Array<[Art, number]>;
  const fits = (a: Art, i: number) => { const x = ns[i], prev = ns[i - 1], next = ns[i + 1], beats = x.d / BEAT, near = next && next.t - end(x) < 200, wt = weight(flat(x.t, g.feel)); return a === 'staccato' ? beats <= 1 && i < n - 1 : a === 'legato' ? !!near && Math.abs(next.p - x.p) <= 4 : a === 'accent' ? wt >= 2 || (wt === 0 && beats >= 0.7) : a === 'ghost' ? wt < 2 && beats < 0.6 && i > 0 && i < n - 1 : a === 'slide' ? !!prev && Math.abs(x.p - prev.p) >= 3 && beats >= 0.7 : a === 'fall' ? i === n - 1 : a === 'mute' ? beats <= 0.6 : a === 'slap' ? wt >= 1 && beats <= 0.6 : false; };
  // starts first: leaning early is impossible at the very beginning, and lengths must follow the real starts
  const on = ns.map((x) => clamp(x.t + p.rhythm.lean, r.a, r.b - 1));
  return ns.map((x, i) => {
    const wt = weight(flat(x.t, g.feel)) / 3, arc = n > 2 ? Math.sin((Math.PI * (i + 0.5)) / n) : 0.5, lo = p.dyn.lo, hi = p.dyn.hi, v = clamp(lo + (hi - lo) * (0.35 * arc + 0.2 + p.dyn.accent * 0.45 * wt + 0.12 * (rng.next() - 0.5) + (x.v - 0.75) * 0.5), Math.min(lo, 0.95) * 0.9, hi);
    let art = x.art; if (!art) for (const [a, k] of w) if (fits(a, i) && rng.next() < k) { art = a; break; }
    const t = on[i], d = art === 'staccato' && x.art !== 'staccato' ? Math.max(150, x.d * 0.55) : art === 'legato' && ns[i + 1] && ns[i + 1].t - end(x) < BEAT / 2 ? ns[i + 1].t - x.t : p.rhythm.hold <= 0.5 ? Math.min(x.d, BEAT) : x.d;
    return { ...x, t: Math.round(t), d: Math.max(60, Math.round(Math.min(d, r.b - t, i + 1 < n ? on[i + 1] - t : Infinity))), v: Math.round((art === 'ghost' ? v * 0.55 : v) * 1000) / 1000, ...(art ? { art } : {}) };
  });
}
export const PER_BAR: Record<Exclude<Magnet['density'], 'custom'>, number> = { minimal: 1, sparse: 2, balanced: 4, busy: 7 };
/** Notes per bar this request wants, from the magnet or the player's habits. */
export const wantedDensity = (a: Ask): [number, number] => { const m = a.magnet; if (!m) return a.player.density; const x = m.density === 'custom' ? m.perBar : PER_BAR[m.density]; return [x * 0.75, Math.max(1, x * 1.25)]; };
export function toDensity(i: Idea, [lo, hi]: [number, number], at: number): Idea {
  const bars = Math.max(0.75, i.len / BAR), n = i.dots.length, max = Math.max(1, Math.round(hi * bars)), min = Math.max(1, Math.round(lo * bars)); return n > max ? thin(i, max, at) : n < min ? enrich(i, min) : i;
}

/** Notes → take: ids, kept notes, real sounding range. */
export function takeOf(a: Ask, kind: string, k: number, ns: Note[], x: { name: string; why: string; from?: Take['from']; silent?: boolean }): Take {
  const id = `${kind}-${k}-${hash(a.seed, a.who, a.range, a.to, a.player.id, a.wait, a.length, a.orders, a.magnet, a.relation, a.garden)}`, v = voiceOf(a, a.who);
  const notes = (v ? clear(v, ns, a.range) : ns).map((n, i) => ({ ...n, id: `${id}.${i + 1}` })), s = notes[0];
  return { id, notes, name: x.name, why: x.why, by: a.player.id, ...(x.from ? { from: x.from } : {}), ...(x.silent || !notes.length ? { silent: true } : {}), range: s ? { a: s.t, b: Math.max(...notes.map(end)) } : { ...a.range } };
}
