/** Reading a bass line back: what each note does to the chord above it, where it turns a chord over, and seven foundations to put under the same song. */
import { BAR, BEAT, degreeOf, mod, NAMES, noteName, weight } from '@kit/theory';
import { sortNotes } from '@kit/ground';
import type { Ground, Note } from '@kit/types';
import { bars, clock, commit, compose, E8, grid, harmAt, harmFor, harms, kept, pedals, place, room, take, taste, unclock } from './core';
import { onsets, toSlots } from './lock';
import { byMethod } from './methods';
import { BASSISTS, perform } from './players';
import type { Ask, Take } from './types';

/** root = the chord's name · bass = the written lowest note of an inversion · chord = another chord tone · ahead = already the next chord. */
export type Role = 'root' | 'bass' | 'chord' | 'ahead' | 'passing' | 'approach' | 'neighbor' | 'tension' | 'outside' | 'ghost';
export interface Reading { id: string; role: Role; /** Distance from the root: "1", "♭3"… */ deg: string; chord: string; /** One short sentence. */ text: string }
export const ROLES: Record<Role, string> = { root: '根音', bass: '指定的低音', chord: '和弦音', ahead: '提早到下一個和弦', passing: '經過', approach: '接近', neighbor: '鄰音', tension: '張力', outside: '和弦外', ghost: '悶音' };
const DEG: Record<string, string> = { '1': '根音', '♭2': '小二度', '2': '二度', '♭3': '小三度', '3': '大三度', '4': '四度', '♭5': '減五度', '5': '五度', '♭6': '小六度', '6': '六度', '♭7': '小七度', '7': '大七度' };

export function readLine(line: Note[], g: Ground): Reading[] {
  const ns = sortNotes(line), heard = ns.filter((n) => n.art !== 'ghost'), at = new Map(heard.map((n, i) => [n.id, i]));
  return ns.map((n): Reading => {
    const h0 = harmAt(g, n.t), h = harmFor(g, n.t, n.d), deg = degreeOf(h.c, n.p), say = (role: Role, text: string): Reading => ({ id: n.id, role, deg, chord: h.c.sym, text });
    if (n.art === 'ghost') return say('ghost', '沒有音高的敲擊，只留下節奏。'); const i = at.get(n.id)!, prev = heard[i - 1], next = heard[i + 1], pc = mod(Math.round(n.p)), name = NAMES[pc], known = h.known, up = next ? Math.round(next.p) - Math.round(n.p) : 0, back = prev ? Math.round(n.p) - Math.round(prev.p) : 0;
    const nh = next && harmFor(g, next.t, next.d), lead = next && Math.abs(up) >= 1 && Math.abs(up) <= 2 && next.t - n.t <= BEAT * 1.3 && nh!.solid.includes(mod(Math.round(next.p)));
    if (h !== h0) return say('ahead', `比 ${h.c.sym} 早到一點，已經是它的${DEG[deg]}。`);
    // the last short note before a chord changes can already be the next chord
    if (h0.end - n.t <= E8 + 30 && h0.end < g.len && !h.solid.includes(pc) && harmAt(g, h0.end).solid.includes(pc) && next && next.t >= h0.end - 30 && !lead) return say('ahead', `先踩到下一個和弦 ${harmAt(g, h0.end).c.sym} 的音。`);
    if (pc === h.bass && h.bass !== h.root) return say('bass', `${h.c.sym} 指定放在最下面的音。`); if (pc === h.root) return say('root', known ? `${h.c.sym} 的根音，和弦站在這裡。` : '調的主音，像回家。'); if (h.solid.includes(pc)) return say('chord', `${known ? h.c.sym : '主和弦'} 的${DEG[deg]}${pc === h.third ? '，說出和弦的明暗' : ''}。`);
    if (lead && nh !== h) return say('approach', `從${up > 0 ? '下面' : '上面'}${Math.abs(up) === 1 ? '半音' : '一步'}靠近 ${noteName(Math.round(next!.p))}。`);
    if (prev && next && Math.round(prev.p) === Math.round(next.p) && Math.abs(up) <= 2) return say('neighbor', `離開 ${noteName(Math.round(prev.p))} 一步又回去。`);
    if (prev && lead && Math.abs(back) <= 2 && Math.sign(back) === Math.sign(up)) return say('passing', `從 ${noteName(Math.round(prev.p))} 走到 ${noteName(Math.round(next!.p))} 中間的一步。`);
    if (lead) return say('approach', `從${up > 0 ? '下面' : '上面'}靠近 ${noteName(Math.round(next!.p))}。`);
    return h.scale.includes(pc) ? say('tension', `${name} 是${DEG[deg]}，不在和弦裡，停在這裡會有點懸。`) : say('outside', `${name} 不在這個調裡，後面沒有接到隔壁的音，會特別突出。`);
  });
}

export interface Turned { t: number; d: number; id: string; chord: string; /** How the chord sounds with this note under it. */ heard: string; kind: 'inversion' | 'colour'; text: string }
/** Where the bass turns a chord over or adds something new beneath it. A relation to notice, not a mistake. */
export function inversions(line: Note[], g: Ground): Turned[] {
  if (!g.chords.length) return []; const ns = sortNotes(line).filter((n) => n.art !== 'ghost');
  return harms(g).flatMap((h): Turned[] => {
    // what carries the chord: the first note that starts on a strong place in it, or the longest one
    const own = ns.filter((n) => harmFor(g, n.t, n.d) === h); if (!own.length) return []; const n = own.find((x) => x.t - h.start < BEAT * 0.6 && x.d >= E8 * 0.8) ?? [...own].sort((x, y) => y.d - x.d)[0], pc = mod(Math.round(n.p)); if (pc === h.bass || (n.d < BEAT && !h.solid.includes(pc) && weight(grid(unclock(n.t, g.feel))) < 2)) return [];
    const top = h.c.sym.replace(/\/.*/, ''), solid = h.solid.includes(pc), what = pc === h.root ? '回到根音' : pc === h.third ? '三音在下面，聽起來比較輕、想往前' : pc === h.fifth ? '五音在下面，聽起來還沒站穩' : pc === h.seventh ? '七音在下面，很想往下走' : `${NAMES[pc]} 不是和弦音，墊在下面會多一層顏色`;
    return [{ t: h.start, d: h.end - h.start, id: n.id, chord: h.c.sym, heard: pc === h.root ? top : `${top}/${NAMES[pc]}`, kind: solid ? 'inversion' : 'colour', text: `${h.c.sym} 聽起來像 ${pc === h.root ? top : `${top}/${NAMES[pc]}`}：${what}。` }];
  });
}

/** Seven basses under the same music. Only the bass changes; `ground` is never touched. */
export function foundations(a: Ask, player = BASSISTS[1].id): Take[] {
  const { ground: g, range: r } = a, bs = bars(r), end = Math.min(r.b, g.len), prof = BASSISTS.find((p) => p.id === player) ?? BASSISTS[1], q = pedals(g, r)[0], p = place(q.pc, 36, 28, 43), as = (t: Take | undefined, id: string, name: string, why = t?.why ?? ''): Take[] => (t ? [{ ...t, id: `f-${id}`, name, why }] : []);
  const pedal = commit(a, room(bs.map((b) => b * BAR), end, 0.98).map((s) => ({ t: clock(s.t, g.feel), d: clock(s.t + s.d, g.feel) - clock(s.t, g.feel), p, v: 0.76, keep: true })), 'f-pedal'), rhythm = compose(a, toSlots(bs.flatMap((b) => onsets(a, b, g.drums.length ? 'together' : 'syncopation', 0, bs[0])), end, 0.85), taste({ root: 0.9, chord: 0.8, octave: 0.8, step: 0.2, repeat: 0.5, lead: 0.7, chromatic: 0.2 }), { tag: 'f-rhythm', seed: a.seed, noise: 0.3 });
  return [
    take('f-none', '沒有低音', kept(a).some((n) => n.t >= r.a && n.t < r.b) ? '這段拿掉低音，只留你鎖住的音。' : '這段完全沒有低音，聽聽少了什麼。', [...kept(a)]), ...as(byMethod(a, 'root')[0], 'root', '根音'), take('f-pedal', '持續', `整段守著 ${NAMES[q.pc]}，和弦在上面換。`, pedal), take('f-rhythm', '節奏', g.drums.length ? '跟大鼓落在一起，靠節奏撐起來。' : '重心放在反拍，靠節奏撐起來。', rhythm),
    ...as(byMethod(a, 'passing')[2] ?? byMethod(a, 'passing')[0], 'moving', '移動'), ...as(byMethod(a, 'song')[0], 'melody', '旋律'), ...as(perform(prof, a, { n: 1 })[0], 'player', prof.name),
  ];
}
