/**
 * What must stay. Every lock is a hard condition checked on the finished shoot, so no idea can quietly bend it.
 *
 *  pitch   音高    every note keeps its pitch and its slide; same notes, same order, none added or removed
 *  time    起音    every note starts exactly when it did; none added or removed
 *  hold    長短留白 every length, every silence and the clip length stay
 *  touch   力度    loudness stays
 *  range   音域    nothing new sounds outside lo–hi
 *  tail    結尾    the last `tail` notes stay exactly as they are
 *  keep    綁住    these notes stay exactly as they are (a note is protected whole)
 */
import { end, rangeOf, type Leaf, type Phrase } from './model';

export interface Locks {
  pitch?: boolean;
  time?: boolean;
  hold?: boolean;
  touch?: boolean;
  range?: { lo: number; hi: number } | null;
  tail?: number;
  keep?: string[];
}
export type Part = 'pitch' | 'time' | 'hold' | 'touch' | 'count';
export const LOCK_NAMES: Record<'pitch' | 'time' | 'hold' | 'touch' | 'range' | 'tail' | 'keep', string> = { pitch: '音高', time: '起音', hold: '長短與留白', touch: '力度', range: '音域', tail: '結尾', keep: '綁住的音' };

const sameCurve = (a: Leaf, b: Leaf) => JSON.stringify(a.c ?? null) === JSON.stringify(b.c ?? null);
export const sameLeaf = (a: Leaf, b: Leaf) => a.s === b.s && a.d === b.d && a.p === b.p && a.v === b.v && sameCurve(a, b);

/** Notes nothing may touch. */
export function frozen(p: Phrase, k: Locks): Set<string> {
  const out = new Set(k.keep ?? []);
  if (k.tail) for (const n of p.notes.slice(-k.tail)) out.add(n.id);
  return out;
}
/** Which parts of an idea the locks forbid. */
export function forbidden(k: Locks): Set<Part> {
  const f = new Set<Part>();
  if (k.pitch) { f.add('pitch'); f.add('count'); }
  if (k.time) { f.add('time'); f.add('count'); }
  if (k.hold) { f.add('hold'); f.add('count'); f.add('time'); }
  if (k.touch) f.add('touch');
  return f;
}
export function broken(src: Phrase, out: Phrase, k: Locks): string[] {
  const bad: string[] = [];
  const same = src.notes.length === out.notes.length;
  const pairs = src.notes.map((a, i) => [a, out.notes[i]] as const);
  if (k.pitch && !(same && pairs.every(([a, b]) => a.p === b.p && (a.d !== b.d || sameCurve(a, b))))) bad.push(LOCK_NAMES.pitch);
  if (k.time && !(same && pairs.every(([a, b]) => a.s === b.s) && src.len === out.len)) bad.push(LOCK_NAMES.time);
  if (k.hold && !(same && pairs.every(([a, b]) => a.d === b.d && a.s === b.s) && src.len === out.len)) bad.push(LOCK_NAMES.hold);
  if (k.touch) { const by = new Map(out.notes.map((n) => [n.id, n])); if (!src.notes.every((a) => !by.has(a.id) || by.get(a.id)!.v === a.v)) bad.push(LOCK_NAMES.touch); }
  if (k.range) {
    const old = new Map(src.notes.map((n) => [n.id, n]));
    const [lo, hi] = rangeOf(out.notes.filter((n) => { const o = old.get(n.id); return !o || o.p !== n.p || !sameCurve(o, n); }));
    if (out.notes.some((n) => { const o = old.get(n.id); return !o || o.p !== n.p; }) && (lo < k.range.lo || hi > k.range.hi)) bad.push(LOCK_NAMES.range);
  }
  // the ending stays the ending: nothing may be added after it
  if (k.tail) { const a = src.notes.slice(-k.tail), b = out.notes.slice(-a.length); if (src.len !== out.len || !a.every((n, i) => b[i] && b[i].id === n.id && sameLeaf(n, b[i]))) bad.push(LOCK_NAMES.tail); }
  const f = frozen(src, k);
  if (f.size) {
    const by = new Map(out.notes.map((n) => [n.id, n]));
    const held = src.notes.filter((n) => f.has(n.id));
    if (!held.every((n) => { const b = by.get(n.id); return b && sameLeaf(n, b); })) bad.push(LOCK_NAMES.keep);
  }
  return bad;
}
export const lockCount = (k: Locks) => (['pitch', 'time', 'hold', 'touch'] as const).filter((x) => k[x]).length + (k.range ? 1 : 0) + (k.tail ? 1 : 0) + (k.keep?.length ? 1 : 0);
export function lockWords(k: Locks): string {
  return [k.pitch && LOCK_NAMES.pitch, k.time && LOCK_NAMES.time, k.hold && LOCK_NAMES.hold, k.touch && LOCK_NAMES.touch, k.range && LOCK_NAMES.range, k.tail && LOCK_NAMES.tail, k.keep?.length && LOCK_NAMES.keep].filter(Boolean).join('、');
}

// ── what really changed ──────────────────────────────────────────────

export interface Diff {
  kept: Set<string>;
  /** Changed in pitch / start / length / loudness. */
  moved: Set<string>;
  timed: Set<string>;
  held: Set<string>;
  touched: Set<string>;
  added: Set<string>;
  gone: Leaf[];
  /** 0–1 share of the notes that are not the same any more. */
  share: number;
}
export function diff(a: Phrase, b: Phrase): Diff {
  const old = new Map(a.notes.map((n) => [n.id, n]));
  const d: Diff = { kept: new Set(), moved: new Set(), timed: new Set(), held: new Set(), touched: new Set(), added: new Set(), gone: [], share: 0 };
  const seen = new Set<string>();
  for (const n of b.notes) {
    const o = old.get(n.id);
    if (!o) { d.added.add(n.id); continue; }
    seen.add(n.id);
    if (o.p !== n.p || (o.d === n.d && !sameCurve(o, n))) d.moved.add(n.id);
    if (o.s !== n.s) d.timed.add(n.id);
    if (Math.abs(o.d - n.d) > 60) d.held.add(n.id);
    if (Math.abs(o.v - n.v) > 0.03) d.touched.add(n.id);
    if (o.p === n.p && o.s === n.s && Math.abs(o.d - n.d) <= 60) d.kept.add(n.id);
  }
  d.gone = a.notes.filter((n) => !seen.has(n.id));
  const all = Math.max(1, a.notes.length + d.added.size);
  d.share = (all - d.kept.size) / all;
  return d;
}
/** One plain sentence made from the difference itself, never from the name of the idea. */
export function tell(a: Phrase, b: Phrase, d = diff(a, b)): string {
  const w: string[] = [];
  if (!d.moved.size && !d.timed.size && !d.held.size && !d.added.size && !d.gone.length) return d.touched.size ? '音都一樣，只有輕重不同' : '和原本一樣';
  if (d.kept.size) w.push(d.kept.size === a.notes.length ? '原本的音都在' : `${d.kept.size} 個音沒動`);
  if (d.moved.size) w.push(`${d.moved.size} 個音換了高低`);
  if (d.timed.size) w.push(`${d.timed.size} 個音換了時間`);
  else if (d.held.size) w.push(`${d.held.size} 個音換了長短`);
  if (d.added.size) w.push(`多了 ${d.added.size} 個`);
  if (d.gone.length) w.push(`少了 ${d.gone.length} 個`);
  return w.slice(0, 4).join('，');
}
/** Shape in time and intervals: transposing alone does not make a new idea. */
export const signature = (p: Phrase) => p.notes.map((n, i) => `${Math.round(n.s / 30)}:${Math.round(n.d / 120)}:${i ? Math.round((n.p - p.notes[i - 1].p) * 2) : 'x'}`).join('|');
export const silenceAfter = (p: Phrase) => p.len - Math.max(0, ...p.notes.map(end));
