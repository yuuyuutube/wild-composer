/** Musical memory (§17): only things that really happened in this project. Quoting always carries the id of what is quoted; an empty memory says so. Pure. */
import { BEAT, mod } from '@kit/theory';
import type { Ground, Note } from '@kit/types';
import { likeness } from './listen';
import { backwards, bend, make, mirror, push, sequence } from './motif';
import { after, cannot, centre, clamp, ideaOf, mean, mono, othersOf, pitchAt, rungOf, settle, sum, takeOf, touch, type Idea, type Room, type Settled } from './pen';
import type { Ask, Memory, Range, Take } from './types';

export const KINDS: Record<Memory['kind'], string> = { yours: '你提出的', reply: '樂手回答的', took: '採用過的', passed: '沒有採用的', liked: '喜歡的', kept: '收藏的' };
export type NewMemory = Omit<Memory, 'id' | 'at'> & { at?: number };
const same = (a: Note[], b: Note[]) => a.length === b.length && a.every((n, i) => n.t === b[i].t && n.p === b[i].p && n.d === b[i].d);
/** Adds one thing that happened. The same notes of the same kind are remembered once. */
export function remember(m: Memory[], x: NewMemory): { memory: Memory[]; item: Memory } {
  const had = m.find((y) => y.kind === x.kind && y.voice === x.voice && y.range.a === x.range.a && same(y.notes, x.notes) && (x.hits ?? []).length === (y.hits ?? []).length); if (had && x.notes.length) return { memory: m, item: had };
  let k = m.length + 1; while (m.some((y) => y.id === `mem-${k}`)) k++; const item: Memory = { ...x, id: `mem-${k}`, at: x.at ?? Math.max(0, ...m.map((y) => y.at)) + 1, notes: x.notes.map((n) => ({ ...n })) }; return { memory: [...m, item], item };
}
export const forget = (m: Memory[], id: string): Memory[] => m.filter((x) => x.id !== id);
export interface Want { kind?: Memory['kind'] | Memory['kind'][]; by?: string | null; voice?: string; overlaps?: Range; /** Sounds like these notes. */ like?: Note[]; ground?: Ground; id?: string; min?: number }
export interface Recalled { items: Memory[]; /** When nothing fits. */ note?: string }
/** Looks something up: the newest first, or the most alike first when `like` is given. */
export function recall(m: Memory[], w: Want = {}): Recalled {
  const kinds = w.kind ? [w.kind].flat() : null; let xs = m.filter((x) => (!kinds || kinds.includes(x.kind)) && (w.by === undefined || x.by === w.by) && (!w.voice || x.voice === w.voice) && (!w.id || x.id === w.id) && (!w.overlaps || (x.range.a < w.overlaps.b && x.range.b > w.overlaps.a)) && x.notes.length >= (w.min ?? 0)).sort((a, b) => b.at - a.at);
  if (w.like && w.ground) { const s = new Map(xs.map((x) => [x.id, likeness(w.like!, x.notes, w.ground!)])); xs = xs.filter((x) => s.get(x.id)! > 0.55).sort((a, b) => s.get(b.id)! - s.get(a.id)!); }
  return xs.length ? { items: xs } : { items: [], note: m.length ? '這次排練的記憶裡沒有符合的' : '這次排練還沒有留下記憶' };
}
export type QuoteHow = 'same' | 'vary' | 'extend' | 'register' | 'rhythm' | 'mirror' | 'grow';
export const QUOTES: Array<{ id: QuoteHow; name: string; what: string }> = [
  { id: 'same', name: '原樣重現', what: '同樣的節奏與走向，只為新的和弦讓位' }, { id: 'vary', name: '變奏', what: '保留開頭，換掉結尾' }, { id: 'extend', name: '接長', what: '說完以後再多說一句' }, { id: 'register', name: '用自己的音域說', what: '整個搬到這位樂手習慣的高度' },
  { id: 'rhythm', name: '換節奏', what: '同一串音，重心提早半拍' }, { id: 'mirror', name: '倒影', what: '上下翻過來' }, { id: 'grow', name: '發展成新的一段', what: '原樣、挪高、倒影、回來，連成一段' },
];
/** Brings a remembered thing back at the start of the asked range. Null when it does not fit; `note` says why. */
export function quoteOf(a: Ask, item: Memory | undefined, how: QuoteHow): { take: Take | null; note?: string } {
  const no = cannot(a); if (no) return { take: null, note: no }; if (!item || !item.notes.length) return { take: null, note: '記憶裡沒有這一段，沒有東西可以引用' };
  const g = a.ground, src = ideaOf(mono(item.notes), g); let i: Idea = make(0, src.dots); const n = g.key.scale.length, homeH = mean(a.player.home.map((p) => rungOf(g.key, p)));
  if (how === 'vary') i = bend(i, 'newtail', g); if (how === 'rhythm') i = push(i, src.at, g.feel === 'swing' ? BEAT : BEAT / 2); if (how === 'mirror') i = mirror(i); if (how === 'extend') i = after(i, sequence(i.dots.slice(-Math.min(3, i.dots.length)), 1, -1), Math.ceil(i.len / (BEAT / 2)) * (BEAT / 2));
  if (how === 'grow') { const c = make(0, i.dots.slice(0, 6)), l = Math.ceil(c.len / (2 * BEAT)) * 2 * BEAT, parts = [c, { ...c, dots: c.dots.map((d) => ({ ...d, h: d.h + 1 })) }, mirror(c, c.dots.at(-1)!.h), backwards(c)]; i = make(0, parts.flatMap((p, k) => p.dots.map((d) => ({ ...d, t: d.t + k * l })))); }
  const lift = how === 'register' || how === 'grow' ? Math.round((homeH - centre(i)) / n) * n : 0; let at = Math.ceil(a.range.a / 240) * 240; at += mod(src.at - at, 2 * BEAT); if (at + Math.min(i.len, 2 * BEAT) > a.range.b) at = Math.ceil(a.range.a / 240) * 240;
  const dots = i.dots.filter((d) => at + d.t < a.range.b - 200).map((d) => ({ ...d, h: d.h + lift })); if (dots.length < Math.min(2, i.dots.length)) return { take: null, note: '這一段太短，放不下要引用的東西' };
  const hs = dots.map((d) => pitchAt(g.key, d.h)), room: Room = { ground: g, others: othersOf(a), lo: clamp(Math.min(a.player.range[0], ...hs) - 2, 0, 127), hi: clamp(Math.max(a.player.range[1], ...hs) + 2, 0, 127), seed: a.seed + 17, harmony: a.magnet?.harmony ?? 'scale', keep: 1.7, spice: 0.1, ...(how === 'vary' || how === 'extend' || how === 'grow' ? { end: 'chord' as const } : {}) }, q = QUOTES.find((x) => x.id === how)!;
  // a new ending must not bend the beginning, or nobody would recognise it: try nearby endings and take the one that leaves the first half as it was
  const first = src.dots.findIndex((d, k) => dots[k]?.h !== d.h + lift), head = how === 'vary' && first > 0 ? first : 0, off = (s: Settled) => sum(hs.slice(0, head).map((h, k) => (s.notes[k]?.p === Math.round(h) ? 0 : 1)));
  let s = settle(make(0, dots), at, room); if (head) for (const d of [-1, 1, -2, 2, 3]) { if (!off(s)) break; const x = settle(make(0, dots.map((z, k) => (k < head ? z : { ...z, h: z.h + d }))), at, room); if (off(x) < off(s)) s = x; }
  const t = takeOf(a, `quote-${how}-${item.id}`, 0, touch(s.notes, a.player, g, a.range, a.seed), { name: `引用「${item.name}」`, why: `${q.what}${s.shift % n ? `，整句${s.shift > 0 ? '高' : '低'}了 ${Math.abs(s.shift % n)} 階` : ''}。來源是${KINDS[item.kind]}「${item.name}」${s.bent.length ? `，${s.bent.length} 個音為新的和弦讓位` : ''}`, from: { memory: item.id, voice: item.voice, notes: [...new Set(dots.flatMap((d) => d.src ?? []))], how: q.name } }); return { take: t };
}
export const quote = (a: Ask, item: Memory | undefined, how: QuoteHow): Take | null => quoteOf(a, item, how).take;
