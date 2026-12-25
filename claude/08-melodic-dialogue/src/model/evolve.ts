/** Letting a duet grow (§18, basic version): one side stays exactly as it is, the other changes. Every result is a branch with its parent; nothing is overwritten. Pure and seeded. */
import { BEAT } from '@kit/theory';
import type { Ground, Note } from '@kit/types';
import { apart } from './listen';
import { cannot, centre, clamp, hash, ideaOf, isHeld, mean, merge, mono, othersOf, rungOf, settle, takeOf, touch } from './pen';
import { obey } from './orders';
import { MAGNET, pull } from './magnet';
import type { Ask, Profile, Range, Round, Turn, Voice } from './types';

export type EvolveId = 'fixA' | 'fixB' | 'lead' | 'timing' | 'density';
export const EVOLVES: Array<{ id: EvolveId; name: string; what: string }> = [
  { id: 'fixA', name: '留住第一個人', what: '第一個聲部一個音都不動，第二個聲部把自己的動機發展下去' }, { id: 'fixB', name: '留住第二個人', what: '反過來，第一個聲部發展' }, { id: 'lead', name: '換主角', what: '兩個人交換彼此說過的話，各自搬到自己的音域' },
  { id: 'timing', name: '改變時機', what: '音高順序不變，第二個聲部改在別的地方開口' }, { id: 'density', name: '改變疏密', what: '一個分支少彈，一個分支多彈' },
];
export interface Branch { id: string; name: string; why: string; parent: string | null; voices: Voice[]; /** Voices whose notes are exactly the same as before. */ kept: string[]; changed: string[] }
export interface EvolveAsk { ground: Ground; voices: Voice[]; /** Two voice ids. */ pair: [string, string]; range: Range; players: [Profile, Profile]; seed: number; parent?: string | null }
export interface Evolved { branches: Branch[]; note?: string }
const inR = (ns: Note[], r: Range) => ns.filter((n) => n.t >= r.a && n.t < r.b);

export function evolve(e: EvolveAsk, way: EvolveId): Evolved {
  const [A, B] = e.pair.map((id) => e.voices.find((v) => v.id === id)); if (!A || !B) return { branches: [], note: '需要兩個聲部才能一起長' };
  const ask = (k: 0 | 1, voices = e.voices): Ask => ({ ground: e.ground, voices, who: e.pair[k], range: e.range, player: e.players[k], seed: e.seed, to: { voice: e.pair[1 - k], range: e.range } }), out: Branch[] = [], same = (a: Voice, b: Voice) => a.notes.length === b.notes.length && a.notes.every((n, i) => n === b.notes[i] || (n.t === b.notes[i].t && n.p === b.notes[i].p && n.d === b.notes[i].d && n.v === b.notes[i].v));
  const branch = (voices: Voice[], name: string, why: string) => { const kept = voices.filter((v) => same(v, e.voices.find((x) => x.id === v.id)!)).map((v) => v.id); if (kept.length === voices.length) return; out.push({ id: `branch-${way}-${out.length + 1}-${hash(e.seed, e.pair, e.range, e.voices.map((v) => v.notes.map((n) => [n.t, n.p])))}`, name, why, parent: e.parent ?? null, voices, kept, changed: voices.filter((v) => !kept.includes(v.id)).map((v) => v.id) }); };
  const on = (k: 0 | 1, notes: Note[]) => e.voices.map((v) => (v.id === e.pair[k] ? merge(v, { notes }, e.range) : v));
  if (way === 'fixA' || way === 'fixB') { const k: 0 | 1 = way === 'fixA' ? 1 : 0, v = k ? B : A, fixed = k ? A : B, no = cannot(ask(k)); if (no) return { branches: [], note: no }; const z = obey(ask(k), v, 'develop'); for (const t of z.takes) branch(on(k, t.notes), t.name, `「${fixed.name}」完全沒動。「${v.name}」：${t.why}`); return { branches: out, ...(out.length ? {} : { note: z.note ?? '找不到可以發展的動機' }) }; }
  if (way === 'density') { const no = cannot(ask(1)); if (no) return { branches: [], note: no }; const l = obey(ask(1), B, 'less').takes[0], d = obey(ask(1), B, 'develop').takes[0]; if (l) branch(on(1, l.notes), '說得更少', `「${A.name}」沒動。「${B.name}」${l.why}`); if (d && inR(d.notes, e.range).length > inR(B.notes, e.range).length) branch(on(1, d.notes), '說得更多', `「${A.name}」沒動。「${B.name}」從 ${inR(B.notes, e.range).length} 個音變成 ${d.notes.length} 個`); return { branches: out, ...(out.length ? {} : { note: '這個聲部的疏密已經沒有空間可以改' }) }; }
  if (way === 'timing') { const no = cannot(ask(1)); if (no) return { branches: [], note: no }; const src = mono(inR(B.notes, e.range).filter((n) => !isHeld(B, n))); if (!src.length) return { branches: [], note: `「${B.name}」在這一段沒有音` }; const i = ideaOf(src, e.ground);
    for (const [d, name] of [[1, '晚一拍'], [2, '晚兩拍'], [-1, '早一拍']] as Array<[number, string]>) { const at = i.at + d * BEAT; if (at < e.range.a) continue; const a = ask(1), s = settle({ ...i, dots: i.dots.filter((q) => at + q.t < e.range.b - 200) }, at, { ground: e.ground, others: othersOf(a), lo: Math.min(e.players[1].range[0], ...src.map((n) => n.p)), hi: Math.max(e.players[1].range[1], ...src.map((n) => n.p)), seed: e.seed, keep: 1.7, spice: 0 }); branch(on(1, takeOf(a, `time${d}`, 0, s.notes, { name, why: '' }).notes), name, `「${A.name}」沒動。「${B.name}」整句${name}，${s.bent.length ? `${s.bent.length} 個音為新的和弦讓位` : '音高全部照舊'}`); }
    const m = pull({ ...ask(1), magnet: { ...MAGNET, time: 'gaps', harmony: 'chord', place: 'cross', density: 'custom', perBar: 16 } }).takes[0]; if (m) { const v = on(1, m.notes); if (apart(m.notes, src, e.ground) > 0.1) branch(v, '等對方停下來', `「${A.name}」沒動。「${B.name}」的音移到「${A.name}」沒有聲音的地方`); } return { branches: out.slice(0, 3), ...(out.length ? {} : { note: '這一段沒有位置可以移動' }) }; }
  const no = cannot(ask(0)) ?? cannot(ask(1)); if (no) return { branches: [], note: `${no}，兩個人都要能改才能交換` }; const a = mono(inR(A.notes, e.range)), b = mono(inR(B.notes, e.range)); if (!a.length || !b.length) return { branches: [], note: '兩個人都要先說過話才能交換' };
  // each says the other's words at their own height
  const give = (k: 0 | 1, words: Note[], voices: Voice[]) => { const p = e.players[k], n = e.ground.key.scale.length, i = ideaOf(words, e.ground), o = Math.round((mean(p.home.map((h) => rungOf(e.ground.key, h))) - centre(i)) / n) * n, s = settle({ ...i, dots: i.dots.map((d) => ({ ...d, h: d.h + o })) }, i.at, { ground: e.ground, others: othersOf(ask(k, voices)), lo: clamp(p.range[0], 0, 127), hi: clamp(p.range[1], 0, 127), seed: e.seed, keep: 1.7, spice: 0 }); return takeOf(ask(k), 'swap', k, touch(s.notes, p, e.ground, e.range, e.seed), { name: '', why: '' }).notes; };
  const empty = e.voices.map((v) => (e.pair.includes(v.id) ? { ...v, notes: v.notes.filter((n) => n.t < e.range.a || n.t >= e.range.b || isHeld(v, n)) } : v)), v1 = empty.map((v) => (v.id === B.id ? merge(v, { notes: give(1, a, empty) }, e.range) : v)), v2 = v1.map((v) => (v.id === A.id ? merge(v, { notes: give(0, b, v1) }, e.range) : v)); branch(v2, '換主角', `「${B.name}」說「${A.name}」的話，「${A.name}」說「${B.name}」的話，各自搬到自己的音域`); return { branches: out };
}
/** A branch as a saved round. */
export const roundOf = (b: Branch, x: { at: number; turns?: Turn[]; name?: string }): Round => ({ id: b.id, at: x.at, name: x.name ?? b.name, voices: b.voices, turns: x.turns ?? [], note: b.why, parent: b.parent });
