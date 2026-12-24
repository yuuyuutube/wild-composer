/** Exact, testable operations on a phrase (spec §6, §18.1). None of them guesses anything. */
import { curveAt } from '@core/domain/music';
import type { CurvePoint } from '@core/domain/types';
import { clamp, end, leafId, phrase, rangeOf, withFreshIds, type Leaf, type Phrase } from './model';

export type Result = { ok: true; phrase: Phrase; note?: string } | { ok: false; why: string };
const ok = (p: Phrase, note?: string): Result => ({ ok: true, phrase: p, note });

export function transpose(p: Phrase, semis: number): Result {
  const [lo, hi] = rangeOf(p.notes);
  if (p.notes.length && (lo + semis < 0 || hi + semis > 127)) return { ok: false, why: '搬過去會超出可以發聲的範圍' };
  return ok({ len: p.len, notes: p.notes.map((n) => ({ ...n, p: n.p + semis })) });
}

/** Everything k times as long (starts, lengths, curve times, rests and the clip itself). The tempo is not touched. */
export function stretch(p: Phrase, k: number): Result {
  if (!(k > 0)) return { ok: false, why: '倍率不合法' };
  let merged = 0;
  const notes = p.notes.map((n) => {
    const s = Math.round(n.s * k);
    const d = Math.max(1, Math.round(end(n) * k) - s);
    const c: CurvePoint[] = [];
    for (const pt of n.c ?? []) {
      const o = Math.min(d, Math.round(pt.tickOffset * k));
      if (c.length && o <= c[c.length - 1].tickOffset) { c[c.length - 1] = { ...c[c.length - 1], semitones: pt.semitones }; merged++; } else c.push({ tickOffset: o, semitones: pt.semitones });
    }
    return { ...n, s, d, ...(n.c ? { c } : {}) };
  });
  return ok({ len: Math.max(1, Math.round(p.len * k)), notes }, merged ? `有 ${merged} 個太近的滑音點合在一起` : undefined);
}

/** Mirror pitch around a fixed pivot: p' = 2·pivot − p; bends turn the other way. */
export function invert(p: Phrase, pivot: number): Result {
  const notes = p.notes.map((n) => ({ ...n, p: 2 * pivot - n.p, ...(n.c ? { c: n.c.map((x) => ({ ...x, semitones: x.semitones === 0 ? 0 : -x.semitones })) } : {}) }));
  const [lo, hi] = rangeOf(notes);
  if (notes.length && (lo < 0 || hi > 127)) return { ok: false, why: '倒影會超出可以發聲的範圍' };
  return ok({ len: p.len, notes });
}

/** The whole phrase backwards in time, including how each slide really sounded. */
export function reverse(p: Phrase): Result {
  const notes = p.notes.map((n) => {
    const s = p.len - end(n);
    if (!n.c?.length) return { ...n, s };
    const at = (o: number) => n.p + curveAt(n.c, o);
    const first = at(n.d);
    const offs = [...new Set([0, ...n.c.map((x) => n.d - x.tickOffset), n.d])].sort((a, b) => a - b);
    return { ...n, s, p: first, c: offs.map((o) => ({ tickOffset: o, semitones: round4(at(n.d - o) - first) })) };
  });
  return ok(phrase(p.len, notes));
}
const round4 = (x: number) => Math.round(x * 1e4) / 1e4;

/** The same thing once more, right after itself; the silence at the end stays where it was. */
export function sayAgain(p: Phrase): Result {
  return ok({ len: p.len * 2, notes: [...p.notes, ...withFreshIds(p.notes).map((n) => ({ ...n, s: n.s + p.len }))] });
}

export function join(a: Phrase, b: Phrase): Phrase {
  return { len: a.len + b.len, notes: [...a.notes, ...withFreshIds(b.notes).map((n) => ({ ...n, s: n.s + a.len }))] };
}

/** A bent note cut at [from, to) keeps the bend it really had there. */
export function cutLeaf(n: Leaf, from: number, to: number): Leaf | null {
  const s = Math.max(n.s, from), e = Math.min(end(n), to);
  if (e <= s) return null;
  if (s === n.s && e === end(n)) return n;
  if (!n.c?.length) return { ...n, s, d: e - s };
  const o0 = s - n.s, o1 = e - n.s;
  const base = curveAt(n.c, o0);
  const c: CurvePoint[] = [{ tickOffset: 0, semitones: 0 }];
  for (const x of n.c) if (x.tickOffset > o0 && x.tickOffset < o1) c.push({ tickOffset: x.tickOffset - o0, semitones: round4(x.semitones - base) });
  c.push({ tickOffset: o1 - o0, semitones: round4(curveAt(n.c, o1) - base) });
  return { ...n, s, d: e - s, p: n.p + base, c };
}

/** Part of a phrase as its own phrase. `whole` keeps a note that crosses the right edge complete by widening the piece. */
export function slice(p: Phrase, a: number, b: number, whole = false): Phrase {
  const to = whole ? Math.max(b, ...p.notes.filter((n) => n.s >= a && n.s < b).map(end)) : b;
  const notes = p.notes.map((n) => cutLeaf(n, a, to)).filter((n): n is Leaf => !!n).map((n) => ({ ...n, s: n.s - a }));
  return { len: to - a, notes };
}

export const setLeaf = (p: Phrase, id: string, patch: Partial<Leaf>): Phrase => phrase(p.len, p.notes.map((n) => (n.id === id ? { ...n, ...patch } : n)));

/** Move / resize one note inside the clip; its bend follows a new length proportionally. */
export function reshape(p: Phrase, id: string, to: { s?: number; d?: number; p?: number; v?: number }): Phrase {
  const n = p.notes.find((x) => x.id === id);
  if (!n) return p;
  const d = clamp(Math.round(to.d ?? n.d), 30, p.len);
  const s = clamp(Math.round(to.s ?? n.s), 0, Math.max(0, p.len - d));
  let c = n.c;
  if (c && d !== n.d) {
    const k = d / n.d;
    const out: CurvePoint[] = [];
    for (const x of c) { const o = Math.min(d, Math.round(x.tickOffset * k)); if (!out.length || o > out[out.length - 1].tickOffset) out.push({ tickOffset: o, semitones: x.semitones }); }
    c = out;
  }
  const [lo, hi] = rangeOf([{ ...n, p: 0 }]);
  const q = clamp(to.p ?? n.p, 0 - Math.min(0, lo), 127 - Math.max(0, hi));
  return setLeaf(p, id, { s, d, p: q, v: clamp(to.v ?? n.v, 0.05, 1), ...(c ? { c } : {}) });
}
export const remove = (p: Phrase, ids: Set<string>): Phrase => ({ len: p.len, notes: p.notes.filter((n) => !ids.has(n.id)) });
export const add = (p: Phrase, n: Omit<Leaf, 'id'>): { phrase: Phrase; id: string } => { const id = leafId(); return { phrase: phrase(p.len, [...p.notes, { ...n, id }]), id }; };
