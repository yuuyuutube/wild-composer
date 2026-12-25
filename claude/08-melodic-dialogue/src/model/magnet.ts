/** Dialogue magnetism (§09): five independent pulls. They act on notes being added now or on a range the person chose, never silently on the rest. Pure. */
import { BAR, BEAT, inChord, inScale, mod, noteName, scaleOver, sour, swing, tones, weight } from '@kit/theory';
import type { Note } from '@kit/types';
import { leadOf } from './listen';
import { cannot, clamp, flat, harmonyAt, ideaOf, isHeld, mono, othersOf, PER_BAR, settle, sounding, takeOf, thin, topAt, voiceOf } from './pen';
import { answers, type Answers } from './reply';
import { growths } from './garden';
import { relations } from './relate';
import type { Ask, Magnet, Relation, Reply, Take } from './types';

export const MAGNET: Magnet = { harmony: 'scale', time: 'gaps', place: 'apart', motif: 'free', density: 'balanced', perBar: 4 };
type Opt = { id: string; name: string; what: string };
export const MAGNETS: Array<{ id: keyof Omit<Magnet, 'perBar'>; name: string; options: Opt[] }> = [
  { id: 'harmony', name: '和聲', options: [{ id: 'chord', name: '和弦裡的音', what: '幾乎只用和弦音' }, { id: 'scale', name: '音階裡都可以', what: '重要的位置用和弦音，中間走音階' }, { id: 'color', name: '可以有張力', what: '長音也可以停在和弦外緣的顏色上' }, { id: 'free', name: '完全自由', what: '不幫你挑音' }] },
  { id: 'time', name: '時間', options: [{ id: 'gaps', name: '等對方停', what: '落在對方沒有聲音的地方' }, { id: 'partly', name: '有時同步', what: '在對方的重音上一起落下' }, { id: 'trade', name: '輪流', what: '半小節對方、半小節這裡' }, { id: 'own', name: '走自己的拍子', what: '對齊八分音符，但不看對方' }, { id: 'free', name: '完全自由', what: '不移動時間' }] },
  { id: 'place', name: '高低', options: [{ id: 'apart', name: '保持距離', what: '至少離對方五個半音' }, { id: 'near', name: '靠近', what: '一個八度以內' }, { id: 'above', name: '在上面', what: '不低於對方' }, { id: 'below', name: '在下面', what: '不高於對方' }, { id: 'cross', name: '可以交叉', what: '不管高低' }] },
  { id: 'motif', name: '動機', options: [{ id: 'imitate', name: '模仿', what: '用對方的話' }, { id: 'extend', name: '延伸', what: '從對方的尾巴長出來' }, { id: 'vary', name: '變奏', what: '認得出來但不一樣' }, { id: 'contrast', name: '對比', what: '反著來' }, { id: 'own', name: '用自己的', what: '維持自己的動機' }, { id: 'free', name: '完全自由', what: '由關係或樂手決定' }] },
  { id: 'density', name: '疏密', options: [{ id: 'minimal', name: '極簡', what: '一小節一個音左右' }, { id: 'sparse', name: '稀疏', what: '一小節兩個音左右' }, { id: 'balanced', name: '平衡', what: '一小節四個音左右' }, { id: 'busy', name: '活躍', what: '一小節七個音左右' }, { id: 'custom', name: '自訂', what: '你決定一小節幾個音' }] },
];

export interface Pull { t: number; p: number; why: string[]; moved: boolean }
/** Where the magnets would like a note that is being placed or dragged. Only a suggestion: the caller decides. */
export function suggest(a: Pick<Ask, 'ground' | 'voices' | 'who' | 'to'>, at: { t: number; p: number; d?: number }, m: Magnet): Pull {
  const g = a.ground, lead = leadOf(a), why: string[] = [], d = at.d ?? BEAT / 2, half = BEAT / 2; let t = at.t, p = Math.round(at.p);
  if (m.time !== 'free') {
    const w = flat(at.t, g.feel), near = Array.from({ length: 9 }, (_, i) => Math.round(w / half) * half + (i - 4) * half).filter((x) => x >= 0 && swing(x, g.feel) < g.len), ls = lead ? lead.notes : [];
    const cost = (x: number) => { const s = swing(x, g.feel), hit = ls.some((n) => Math.abs(n.t - s) < 70), over = sounding(ls, s).length > 0; let c = Math.abs(x - w) / BEAT;
      if (m.time === 'gaps') c += over ? 1.6 : 0; else if (m.time === 'partly') { const n = ls.find((q) => Math.abs(q.t - s) < 70); c += n ? (weight(flat(n.t, g.feel)) >= 2 ? 0 : 0.5) : 0.9; } else if (m.time === 'trade') { const b = Math.floor(x / (2 * BEAT)) * 2 * BEAT, busy = ls.filter((n) => n.t >= swing(b, g.feel) - 20 && n.t < swing(b + 2 * BEAT, g.feel) - 20).length; c += busy >= 2 ? 1.8 : 0; if (hit) c += 0.4; } return c; };
    const best = near.length ? near.reduce((q, x) => (cost(x) < cost(q) - 1e-9 ? x : q)) : w; t = swing(best, g.feel); if (Math.abs(t - at.t) >= 12) why.push(m.time === 'gaps' ? '移到對方停下來的地方' : m.time === 'partly' ? '和對方的起音對齊' : m.time === 'trade' ? '移到輪到這裡的半小節' : '對齊八分音符'); else t = at.t;
  }
  const other = topAt(othersOf(a), t), c = harmonyAt(g, t + 1), was = p;
  if (other !== null && m.place !== 'cross') { const gap = p - other; if (m.place === 'above') while (p < other) p += 12; if (m.place === 'below') while (p > other) p -= 12; if (m.place === 'near') { while (p - other > 12) p -= 12; while (other - p > 12) p += 12; } if (m.place === 'apart' && Math.abs(gap) < 5) p += (gap >= 0 ? 1 : -1) * (5 - Math.abs(gap)); if (p !== was) why.push(m.place === 'above' ? '移到對方上面' : m.place === 'below' ? '移到對方下面' : m.place === 'near' ? '拉回一個八度以內' : '和對方拉開距離'); }
  if (m.harmony !== 'free') {
    const strong = weight(flat(t, g.feel)) >= 2 || d >= BEAT * 0.9, sc = c ? scaleOver(g.key, c) : g.key.scale.map((i) => mod(g.key.root + i)), ok = !c ? sc : m.harmony === 'chord' ? tones(c) : strong ? (m.harmony === 'color' ? sc.filter((x) => !sour(c, x)) : tones(c)) : sc;
    if (!ok.includes(mod(p))) { const q = p, clash = (x: number) => (other !== null && [1, 13].includes(Math.abs(x - other)) ? 1.5 : 0), side = (x: number) => (other === null ? 0 : (m.place === 'above' && x < other) || (m.place === 'below' && x > other) || (m.place === 'apart' && Math.abs(x - other) < 5) ? 3 : 0); const best = Array.from({ length: 13 }, (_, i) => q + i - 6).filter((x) => ok.includes(mod(x))).sort((x, y) => Math.abs(x - q) + clash(x) + side(x) - Math.abs(y - q) - clash(y) - side(y))[0]; if (best !== undefined) { p = best; why.push(c && inChord(c, p) ? `${noteName(p)} 是 ${c.sym} 裡的音` : inScale(g.key, c, p) ? `${noteName(p)} 在這裡的音階裡` : `改到 ${noteName(p)}`); } }
  }
  return { t: Math.round(t), p: clamp(p, 0, 127), why, moved: Math.round(t) !== at.t || p !== at.p };
}
/** The magnets on notes that are already there, only inside the asked range. Locked notes and held phrases do not move. */
export function pull(a: Ask): Answers {
  const no = cannot(a); if (no) return { takes: [], note: no }; const m = a.magnet ?? MAGNET, v = voiceOf(a, a.who)!, g = a.ground, mine = mono(v.notes.filter((n) => n.t >= a.range.a && n.t < a.range.b && !isHeld(v, n))); if (!mine.length) return { takes: [], note: '這一段沒有可以移動的音' };
  const used = new Set<number>(), moved = mine.flatMap((n): Note[] => { const s = suggest(a, { t: n.t, p: n.p, d: n.d }, { ...m, harmony: 'free' }), t = clamp(s.t, a.range.a, a.range.b - 60); if (used.has(t)) return []; used.add(t); return [{ ...n, t, p: s.p }]; }).sort((x, y) => x.t - y.t).map((n, i, z) => ({ ...n, d: Math.min(n.d, (z[i + 1]?.t ?? a.range.b) - n.t) }));
  let i = ideaOf(moved, g); const per = m.density === 'custom' ? m.perBar : PER_BAR[m.density], most = Math.max(1, Math.round((per * 1.25 * (a.range.b - a.range.a)) / BAR)); if (i.dots.length > most) i = thin(i, most, i.at, false);
  const p = a.player.range, ps = moved.map((n) => n.p), s = settle(i, i.at, { ground: g, others: othersOf(a), lo: Math.min(p[0], ...ps), hi: Math.max(p[1], ...ps), seed: a.seed, harmony: m.harmony, side: m.place === 'above' ? 'above' : m.place === 'below' ? 'below' : undefined, pull: 2.4, keep: 0.8, spice: 0 });
  // what the magnets have no opinion about stays exactly as it was played
  const notes = s.notes.map((n) => { const o = mine.find((q) => Math.abs(q.t - n.t) < 60) ?? null; return o ? { ...o, p: Math.round(o.p) === n.p ? o.p : n.p, ...(Math.round(o.p) === n.p ? {} : { c: undefined }) } : n; }), same = notes.filter((n) => mine.some((o) => o.t === n.t && o.p === n.p)).length, changed = mine.length - same;
  return { takes: [takeOf(a, 'pull', 0, notes, { name: '套用磁力', why: changed ? `${mine.length} 個音裡動了 ${changed} 個${notes.length < mine.length ? `，其中 ${mine.length - notes.length} 個因為疏密或位置重疊拿掉` : ''}，其他照舊` : '這一段已經符合這些設定，沒有音需要動' })] };
}
/** New material written from the magnets alone. */
export function drawn(a: Ask): Answers {
  const m = a.magnet ?? MAGNET, b: Ask = { ...a, magnet: m }, rep: Record<Magnet['motif'], Reply | undefined> = { imitate: 'imitate', extend: 'continue', vary: 'vary', contrast: 'contrast', own: undefined, free: undefined };
  if (a.reply) return answers(b); if (a.garden) return growths(b); if (a.relation) return relations(b);
  if (m.time === 'gaps') { const likes = rep[m.motif]; return relations({ ...b, relation: 'answer', player: likes ? { ...a.player, reply: { ...a.player.reply, likes: { [likes]: 1 } } } : a.player }); }
  const way: Relation | null = m.time === 'trade' ? 'trade' : m.time === 'partly' ? (m.motif === 'contrast' ? 'contrast' : m.density === 'busy' ? 'together' : 'support') : null; if (way) return relations({ ...b, relation: way });
  return m.motif === 'imitate' ? relations({ ...b, relation: 'chase' }) : m.motif === 'vary' || m.motif === 'extend' ? growths({ ...b, garden: 'imitation' }) : m.motif === 'contrast' ? growths({ ...b, garden: 'contrast' }) : growths({ ...b, garden: 'independent' });
}
export const applyMagnet = (a: Ask): Take[] => drawn(a).takes;
