/** BASS MAGNETISM: four pulls (harmony, rhythm, line, register) on notes you are making. It suggests and says why; nothing already in the line moves unless you ask for it with `pullLine`. */
import { BEAT, mod, noteName, weight } from '@kit/theory';
import { sortNotes } from '@kit/ground';
import type { Ground, Note } from '@kit/types';
import { beats, clamp, clock, commit, E8, grid, harmFor, HIGHEST, kept, LOWEST, mine, pulse, sway, unclock, type Draft, type Harm } from './core';
import type { Ask, Magnet } from './types';

/** Three ways of working from 01–05, as presets. Zero gravity = no pull at all. */
export const FREEDOMS: Array<{ id: 'greenhouse' | 'wild' | 'zero'; name: string; how: string; magnet: Pick<Magnet, 'harmony' | 'rhythm' | 'line'> }> = [
  { id: 'greenhouse', name: '溫室', how: '只會落在和弦音跟拍子上。', magnet: { harmony: 'chord', rhythm: 'beat', line: 'free' } }, { id: 'wild', name: '野生', how: '音階裡都能去，時間照你的手。', magnet: { harmony: 'scale', rhythm: 'keep', line: 'free' } }, { id: 'zero', name: '無重力', how: '完全不吸附。', magnet: { harmony: 'free', rhythm: 'free', line: 'free' } },
];
export interface Pull { note: Note; moved: boolean; /** Short reasons, one per change. */ why: string[] }
type Around = Pick<Ask, 'ground' | 'line' | 'magnet'>;

/** Which pitches the harmony pull lets a note rest on. */
function allowed(m: Magnet, h: Harm, prev: Note | undefined, next: Note | undefined): ((p: number) => boolean) | null {
  switch (m.harmony) {
    case 'root': return (p) => mod(p) === h.bass || mod(p) === h.root; case 'chord': return (p) => h.solid.includes(mod(p)); case 'scale': return (p) => h.scale.includes(mod(p));
    // outside notes are welcome when they lie next to a neighbour, because then they lead somewhere
    case 'chromatic': return (p) => h.scale.includes(mod(p)) || [prev, next].some((n) => n && Math.abs(Math.round(n.p) - p) === 1); default: return null;
  }
}
function when(n: Note, a: Around, others: Note[]): { t: number; why: string } | null {
  const { ground: g, magnet: m } = a, { kick, snare } = beats(g.drums), u = unclock(n.t, g.feel), free = (t: number) => t >= 0 && t < g.len && !others.some((o) => Math.abs(o.t - t) < 60);
  const near = (xs: number[], max: number) => xs.filter(free).filter((x) => Math.abs(x - n.t) <= max).sort((x, y) => Math.abs(x - n.t) - Math.abs(y - n.t))[0], step = pulse(g), at = (w: number) => clock(w, g.feel) + sway(g, w), around = (st: number, off = 0) => [-2, -1, 0, 1, 2].map((k) => at(grid(u - off, st) + off + k * st));
  switch (m.rhythm) {
    case 'beat': { const t = near(around(BEAT), BEAT * 0.75); return t === undefined ? null : { t, why: '靠到拍子上' }; }
    case 'kick': { const t = near(kick, BEAT); return t === undefined ? (kick.length ? null : { t: near(around(BEAT), BEAT) ?? n.t, why: '沒有大鼓，先靠到拍子' }) : { t, why: '跟大鼓一起' }; }
    case 'answer': { const hits = [...kick, ...snare], t = near(around(step).filter((x) => !hits.some((h) => Math.abs(h - x) < step * 0.6)), BEAT); return t === undefined ? null : { t, why: '放到鼓的空隙' }; }
    case 'sync': { const t = near(around(BEAT, E8), BEAT * 0.75); return t === undefined ? null : { t, why: '移到反拍' }; }
    default: return null;
  }
}
/**
 * What the pulls would do with a note being added or dragged. `line` is what is already there; a note with the same id is ignored.
 * Several notes are settled one after another, so they also see each other. Locked notes come back untouched.
 */
export function magnetize(note: Note, a: Around): Pull;
export function magnetize(note: Note[], a: Around): Pull[];
export function magnetize(note: Note | Note[], a: Around): Pull | Pull[] {
  if (!Array.isArray(note)) return one(note, a); const out: Pull[] = [], ids = new Set(note.map((n) => n.id)); let line = a.line.filter((n) => !ids.has(n.id));
  for (const n of sortNotes(note)) { const r = one(n, { ...a, line }); out.push(r); line = [...line, r.note]; } const at = new Map(out.map((r) => [r.note.id, r])); return note.map((n) => at.get(n.id)!);
}
function one(n: Note, a: Around): Pull {
  if (n.lock) return { note: n, moved: false, why: [] }; const { ground: g, magnet: m } = a, others = sortNotes(a.line.filter((o) => o.id !== n.id)), why: string[] = [], T = when(n, a, others); let t = n.t;
  if (T && Math.abs(T.t - n.t) > 2) { t = T.t; why.push(T.why); }
  const prev = [...others].reverse().find((o) => o.t < t - 10 && o.art !== 'ghost'), next = others.find((o) => o.t > t + 10 && o.art !== 'ghost'), prev2 = prev && [...others].reverse().find((o) => o.t < prev.t - 10 && o.art !== 'ghost'), p = pitch(n.p, t, n.d, m, g, prev, next, prev2, why);
  return { note: t === n.t && p === n.p ? n : { ...n, t: Math.round(t), p }, moved: t !== n.t || p !== n.p, why };
}
const span = (m: Magnet): [number, number] => (m.reach === 'low' ? [LOWEST, 43] : m.reach === 'range' ? [Math.min(...m.range), Math.max(...m.range)] : m.reach === 'high' ? [43, HIGHEST] : [LOWEST - 5, HIGHEST]);
function pitch(p0: number, t: number, d: number, m: Magnet, g: Ground, prev: Note | undefined, next: Note | undefined, prev2: Note | undefined, why: string[]): number {
  const h = harmFor(g, t, d), ok = allowed(m, h, prev, next), [lo, hi] = span(m); if (!ok && m.line === 'free' && p0 >= lo && p0 <= hi) return p0;
  // the register folds by octaves first, so the note keeps its name
  let q = Math.round(p0), folded = false; while (q > hi && q - 12 >= lo) { q -= 12; folded = true; } while (q < lo && q + 12 <= hi) { q += 12; folded = true; } if (q > hi || q < lo) { q = clamp(q, lo, hi); folded = true; }
  let best = q, cost = Infinity; const tgt = m.target ?? next?.p ?? null;
  for (let p = Math.max(Math.ceil(lo), q - 9); p <= Math.min(hi, q + 9); p++) {
    let c = Math.abs(p - q) + (p === q ? 0 : 0.01 * (p < q ? 1 : 0)); if (ok && !ok(p)) c += 100; const pp = prev ? Math.round(prev.p) : null, i = pp === null ? 0 : Math.abs(p - pp);
    if (pp !== null) switch (m.line) { case 'step': c += i === 0 ? 1.2 : i <= 2 ? 0 : (i - 2) * 0.9; break; case 'repeat': c += i === 0 || i === 12 ? 0 : 3; break; case 'leap': c += i >= 5 && i <= 12 ? 0 : i === 0 ? 4 : 2.5; break; case 'direction': { const s = prev2 ? Math.sign(prev!.p - prev2.p) : 0; c += s && Math.sign(p - pp) !== s ? 3.5 : 0; break; } default: }
    if (m.line === 'target' && tgt !== null) c += Math.abs(p - tgt) >= (pp === null ? 99 : Math.abs(pp - tgt)) ? 4 : 0; if (weight(unclock(t, g.feel)) >= 2 && ok && !h.solid.includes(mod(p))) c += 0.4;
    if (c < cost) { cost = c; best = p; }
  }
  if (best === p0) return p0; if (folded) why.push('移回你選的音域'); if (best !== q || (!folded && best !== p0)) {
    const ln = { step: '離前一個音近一點', repeat: '重複前一個音', leap: '跟前一個音拉開', direction: '順著原來的方向', target: tgt === null ? '' : `朝 ${noteName(Math.round(tgt))} 走`, free: '' }[m.line], hm = !ok || ok(q) ? '' : m.harmony === 'root' ? '靠到根音' : m.harmony === 'chord' ? '靠到和弦音' : '靠到音階裡的音'; if (hm) why.push(hm); if (ln && (!hm || prev)) why.push(ln); }
  return best;
}
/** Applies the pulls to the unlocked notes of the chosen range, and to nothing else. Two notes pulled to one place: the stronger one stays there, the other keeps its time. */
export function pullLine(a: Ask): Note[] {
  const src = mine(a), fixed = kept(a); if (!src.length) return [...a.line]; let line: Note[] = [...fixed]; const got = new Map<string, Note>(), end = Math.min(a.range.b, a.ground.len);
  // strong notes choose first; pitches are then settled from left to right
  for (const n of [...src].sort((x, y) => weight(unclock(y.t, a.ground.feel)) - weight(unclock(x.t, a.ground.feel)) || y.v - x.v)) { const T = when(n, a, line), t = T && T.t >= a.range.a && T.t < end - 30 ? Math.round(T.t) : n.t, m = { ...n, t }; line.push(m); got.set(n.id, m); }
  line = [...fixed]; const made: Draft[] = [];
  for (const n of sortNotes([...got.values()])) { const sofar = sortNotes(line), prev = sofar.filter((o) => o.t < n.t && o.art !== 'ghost').at(-1), next = sofar.find((o) => o.t > n.t && o.art !== 'ghost'), prev2 = sofar.filter((o) => prev && o.t < prev.t && o.art !== 'ghost').at(-1), p = n.art === 'ghost' ? n.p : pitch(n.p, n.t, n.d, a.magnet, a.ground, prev, next, prev2, []), r = { ...n, p }; line.push(r); made.push({ ...r, keep: true }); }
  // an outside note was allowed because of its neighbour; if that neighbour moved, it goes back into the scale
  if (a.magnet.harmony === 'chromatic') { const all = sortNotes(line); for (const n of made) { const h = harmFor(a.ground, n.t, n.d), i = all.findIndex((x) => x.id === n.id); if (!h.scale.includes(mod(n.p)) && Math.abs((all[i + 1]?.p ?? 99) - n.p) !== 1) n.p += h.scale.includes(mod(n.p - 1)) ? -1 : 1; } }
  return commit({ ground: a.ground, line: a.line, range: a.range }, made, 'pull');
}
