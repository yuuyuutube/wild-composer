/** Silence as material (§14): where there is no room, how full each bar is, and seven ways of making room. Pure. */
import { BAR, BEAT, mod, swing } from '@kit/theory';
import type { Ground, Hit, Note } from '@kit/types';
import { phrasesOf } from './listen';
import { cannot, clamp, end, flat, ideaOf, isHeld, mean, mono, snap, takeOf, voiceOf, worth } from './pen';
import { obey, perBar, quietShare, type Proof } from './orders';
import { turnsFor } from './turns';
import type { Ask, Range, Take, Turn, Voice } from './types';

/** How full each bar feels, 0…1: how many starts, how loud, how many voices, how high and wide. A drawing aid, not a measurement of emotion. */
export function energy(g: Ground, voices: Voice[], drums: Hit[] = g.drums): number[] {
  const on = voices.filter((v) => !v.muted), solo = on.some((v) => v.solo) ? on.filter((v) => v.solo) : on;
  return Array.from({ length: Math.ceil(g.len / BAR) }, (_, b) => { const a = b * BAR, z = a + BAR, ns = solo.flatMap((v) => v.notes.filter((n) => n.t < z && end(n) > a)), st = ns.filter((n) => n.t >= a), hs = drums.filter((h) => h.t >= a && h.t < z); if (!ns.length && !hs.length) return 0;
    const starts = Math.min(1, (st.reduce((x, n) => x + n.v, 0) * 1.1 + hs.reduce((x, h) => x + h.v, 0) * 0.35) / 14), loud = mean([...ns.map((n) => n.v), ...hs.map((h) => h.v * 0.8)]), many = Math.min(1, solo.filter((v) => v.notes.some((n) => n.t < z && end(n) > a)).length / 5), ps = ns.map((n) => n.p), wide = ps.length ? Math.min(1, (Math.max(...ps) - Math.min(...ps)) / 48) * 0.6 + clamp((Math.max(...ps) - 48) / 48, 0, 1) * 0.4 : 0;
    return Math.round((starts * 0.42 + loud * 0.25 + many * 0.18 + wide * 0.15) * 1000) / 1000; });
}
export interface Room { voice: string; /** Percent of the range without sound. */ silent: number; perBar: number; longest: number; /** Where this voice never lets go for more than two bars. */ breathless: Range[] }
export interface SpaceReport { voices: Room[]; /** Everyone is silent here. */ open: Range[]; /** Three or more voices, or many starts, at once. */ crowded: Range[]; energy: number[]; tips: Array<{ way: SpaceId; voice: string; why: string }> }
export function readSpace(g: Ground, voices: Voice[], r: Range = { a: 0, b: g.len }): SpaceReport {
  const on = voices.filter((v) => !v.muted), rooms = on.map((v): Room => { const ns = [...v.notes].filter((n) => n.t < r.b && end(n) > r.a).sort((a, b) => a.t - b.t); let t = r.a, longest = 0, from = ns[0]?.t ?? r.a; const breathless: Range[] = []; for (const n of ns) { if (n.t - t > 0) longest = Math.max(longest, n.t - t); if (n.t - t > BEAT * 0.45) { if (t - from > 2 * BAR + 60) breathless.push({ a: from, b: t }); from = n.t; } t = Math.max(t, end(n)); } longest = Math.max(longest, r.b - t); if (t - from > 2 * BAR + 60) breathless.push({ a: from, b: t }); return { voice: v.id, silent: quietShare(ns, r), perBar: Math.round(perBar(ns.filter((n) => n.t >= r.a), r) * 10) / 10, longest: Math.round((longest / BEAT) * 10) / 10, breathless }; });
  const cell = 2 * BEAT, open: Range[] = [], crowded: Range[] = [], add = (xs: Range[], a: number, b: number) => { const l = xs.at(-1); if (l && l.b === a) l.b = b; else xs.push({ a, b }); };
  for (let t = r.a; t < r.b; t += cell) { const b = Math.min(r.b, t + cell), live = on.filter((v) => v.notes.some((n) => n.t < b - 20 && end(n) > t + 20)), starts = on.reduce((x, v) => x + v.notes.filter((n) => n.t >= t - 10 && n.t < b - 10).length, 0), talk = live.filter((v) => v.role === 'melody' || v.role === 'answer').length; if (!live.length) add(open, t, b); if (talk >= 3 || starts >= 11 || (talk >= 2 && starts >= 9)) add(crowded, t, b); }
  const tips: SpaceReport['tips'] = []; for (const q of rooms) { const v = on.find((x) => x.id === q.voice)!; if (v.role === 'bass' || v.role === 'harmony' || v.role === 'pad') continue; if (q.breathless.length) tips.push({ way: 'pause', voice: q.voice, why: `「${v.name}」有一段超過兩小節沒有換氣` }); else if (q.perBar >= 7) tips.push({ way: 'fewer', voice: q.voice, why: `「${v.name}」平均每小節 ${q.perBar} 個音，聽的人來不及記` }); } const talkers = on.filter((v) => (v.role === 'melody' || v.role === 'answer') && v.notes.length); if (crowded.length && talkers.length > 1) tips.push({ way: 'turns', voice: talkers[1].id, why: `有 ${crowded.length} 處好幾個聲部同時說話` }); return { voices: rooms, open, crowded, energy: energy(g, on), tips };
}

export type SpaceId = 'fewer' | 'later' | 'shorter' | 'hold' | 'pause' | 'swap' | 'turns';
export const SPACE_WAYS: Array<{ id: SpaceId; name: string; what: string }> = [
  { id: 'fewer', name: '減少音符', what: '先拿掉最不重要的音' }, { id: 'later', name: '延後', what: '每一句晚一拍進來' }, { id: 'shorter', name: '縮短', what: '音還在原位，早一點放手' }, { id: 'hold', name: '保留長音', what: '一句只留一個最重要的音，拉長' },
  { id: 'pause', name: '暫停聲部', what: '這一段完全不出聲' }, { id: 'swap', name: '換主角', what: '這個聲部站到前面，其他人讓開' }, { id: 'turns', name: '輪流', what: '改成一人說兩小節' },
];
export interface Cleared { takes: Take[]; proof: Proof[]; note?: string; quiet?: string[]; turns?: Turn[] }
export function makeRoom(a: Ask, way: SpaceId): Cleared {
  const v = voiceOf(a, a.who), no = cannot(a); if (no || !v) return { takes: [], proof: [], note: no ?? '找不到這個聲部' }; if (way === 'fewer') return obey(a, v, 'less'); if (way === 'swap') return obey(a, v, 'yourlead');
  const g = a.ground, r = a.range, src = mono(v.notes.filter((n) => n.t >= r.a && n.t < r.b && !isHeld(v, n))); if (way === 'turns') { const o = a.voices.find((x) => x.id !== v.id && (x.role === 'melody' || x.role === 'answer') && !x.muted && x.notes.length); if (!o) return { takes: [], proof: [], note: '只有一個人在說話，沒有人可以輪流' }; return { takes: [], proof: [], turns: turnsFor('twotwo', r.b, [o.id, v.id], r.a), note: '這會變成一條輪流的時間軸，先看過再套用' }; }
  if (!src.length) return { takes: [], proof: [], note: '這個聲部在這一段沒有音，已經很空了' };
  const give = (ns: Note[], name: string, why: string, silent = false): Cleared => { const t = takeOf(a, `space-${way}`, 0, ns, { name, why, silent }), p: Proof = { what: '沒有聲音的時間', unit: '%', before: quietShare(src, r), after: quietShare(t.notes, r), way: 'up' }; return p.after > p.before ? { takes: [t], proof: [p] } : { takes: [], proof: [], note: '這樣處理以後沒有變得更空，所以沒有動' }; };
  if (way === 'pause') return give([], '暫停', `「${v.name}」這一段不出聲，原本的 ${src.length} 個音留在前一個版本裡`, true);
  if (way === 'shorter') return give(src.map((n) => ({ ...n, d: Math.max(120, Math.round(Math.min(n.d * 0.5, BEAT * 1.5))) })), '早一點放手', '起音完全沒變，每個音只留一半以下的長度');
  const ps = phrasesOf({ ...v, notes: src }, g), of = (ids: string[]) => src.filter((n) => ids.includes(n.id));
  if (way === 'later') { let dropped = 0; const ns = ps.flatMap((p, k) => { const xs = of(p.notes), stop = ps[k + 1]?.a ?? r.b; return xs.flatMap((n): Note[] => { const w = snap(flat(n.t, g.feel)) + BEAT, t = Math.round(swing(w, g.feel)); if (t >= stop - 150) { dropped++; return []; } const c = g.chords.find((q) => t >= q.start && t < q.start + q.dur), was = g.chords.find((q) => n.t >= q.start && n.t < q.start + q.dur); if (c && was && c !== was && mod(w, BEAT) === 0 && ![...c.ints].some((i) => mod(c.root + i) === mod(n.p))) { dropped++; return []; } return [{ ...n, t, d: Math.min(n.d, stop - t, c ? c.start + c.dur - t : n.d) }]; }); }); return give(ns, '晚一拍進來', `每一句都晚一拍開口，讓前面的話先落地${dropped ? `；有 ${dropped} 個音移過去會撞到下一句或不在和弦裡，就不彈` : ''}`); }
  const ns = ps.map((p, k) => { const xs = of(p.notes), w = worth(ideaOf(xs, g)), best = xs.reduce((q, _, i) => (w[i] + xs[i].d / BEAT > w[q] + xs[q].d / BEAT ? i : q), 0), n = xs[best], c = g.chords.find((q) => n.t >= q.start && n.t < q.start + q.dur); return { ...n, d: Math.max(n.d, Math.min((ps[k + 1]?.a ?? r.b) - n.t, (c ? c.start + c.dur : r.b) - n.t, 3 * BEAT)) }; }); return give(ns, '只留一個長音', `${ps.length} 句話，每句只留一個最重要的音拉長`);
}
