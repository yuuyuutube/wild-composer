/** Things to do with a motif (07 §, 08 §17). Each one works on the shape first; `rework` then lands it on the real chords and says what had to give. Pure. */
import { BEAT, mod, weight } from '@kit/theory';
import type { Ground, Note } from '@kit/types';
import { after, cutTo, enrich, ideaOf, lift, mono, settle, type Bent, type Dot, type Idea, type Room } from './pen';

export type MoveId = 'shift' | 'mirror' | 'backwards' | 'wider' | 'quicker' | 'cut' | 'extend' | 'newtail' | 'repitch' | 'rerhythm' | 'register';
export const MOVES: Array<{ id: MoveId; name: string; what: string }> = [
  { id: 'shift', name: '往上或往下挪', what: '形狀和節奏不變，整個移到音階的另一個位置' },
  { id: 'mirror', name: '上下翻轉', what: '原本往上的改成往下，節奏不變' },
  { id: 'backwards', name: '倒著說', what: '從最後一個音走回第一個音' },
  { id: 'wider', name: '放慢一倍', what: '每個音都變成兩倍長' },
  { id: 'quicker', name: '加快一倍', what: '每個音都變成一半長' },
  { id: 'cut', name: '只留開頭', what: '後半不說，留下最好認的幾個音' },
  { id: 'extend', name: '接著長下去', what: '把最後幾個音挪一階再說一次，句子變長' },
  { id: 'newtail', name: '換掉結尾', what: '開頭一樣，最後兩個音往另一個方向走' },
  { id: 'repitch', name: '節奏不變，換音高', what: '保留拍子，改走和弦裡的音' },
  { id: 'rerhythm', name: '音高不變，換節奏', what: '保留同一串音，把重心提早半拍' },
  { id: 'register', name: '搬到別的音域', what: '整個移高或移低八度' },
];
const lenOf = (ds: Dot[]) => { const l = ds.at(-1); return l ? l.t + l.d : 0; };
export const make = (at: number, dots: Dot[]): Idea => ({ at, dots, len: lenOf(dots) });
/** Dots moved so the first starts at 0. */
export const rebase = (ds: Dot[]): Dot[] => ds.map((d) => ({ ...d, t: d.t - (ds[0]?.t ?? 0) }));
export const mirror = (i: Idea, about = i.dots[0]?.h ?? 0): Idea => ({ ...i, dots: i.dots.map((d) => ({ ...d, h: 2 * about - d.h })) });
/** Pitches in reverse; `all` also turns the rhythm around. */
export function backwards(i: Idea, all = false): Idea {
  const r = [...i.dots].reverse(); if (!all) return { ...i, dots: i.dots.map((d, k) => ({ ...d, h: r[k].h, src: r[k].src })) };
  return make(i.at, r.map((d) => ({ ...d, t: i.len - d.t - d.d })));
}
export const stretch = (i: Idea, k: number): Idea => ({ ...i, len: i.len * k, dots: i.dots.map((d) => ({ ...d, t: Math.round(d.t * k), d: Math.round(d.d * k) })) });
/** Says the last `n` dots again, `steps` higher each time. */
export function sequence(cell: Dot[], times: number, steps: number): Dot[] { const c = rebase(cell), l = Math.ceil(lenOf(c) / (BEAT / 2)) * (BEAT / 2); return Array.from({ length: times }, (_, k) => c.map((d) => ({ ...d, t: d.t + k * l, h: d.h + (k + 1) * steps }))).flat(); }
/** Same notes, the weight arrives half a beat early (syncopation); long–short where that is not possible. */
export function push(i: Idea, at = i.at, least = BEAT / 2): Idea {
  const ds = i.dots.map((d) => ({ ...d })); let done = 0;
  for (let k = 1; k < ds.length; k++) { const p = ds[k - 1], d = ds[k]; if (weight(at + d.t) >= 1 && p.d >= BEAT && d.t - BEAT / 2 > p.t + BEAT / 4) { const e = d.t + d.d; if (p.t + p.d > d.t - BEAT / 2) p.d = d.t - BEAT / 2 - p.t; d.t -= BEAT / 2; d.d = Math.min(e - d.t, d.d + BEAT / 2); done++; } }
  return done ? make(i.at, ds) : lilt(i, least);
}
/** Even pairs become long–short. */
export function lilt(i: Idea, least = BEAT / 2): Idea {
  const ds = i.dots.map((d) => ({ ...d })); for (let k = 0; k + 1 < ds.length; k += 2) { const a = ds[k], b = ds[k + 1]; if (Math.abs(a.d - b.d) < 60 && Math.abs(a.t + a.d - b.t) < 60 && a.d >= least) { const x = a.d / 2; a.d += x; b.t += x; b.d -= x; } } return make(i.at, ds);
}
export const newTail = (i: Idea): Idea => { const n = i.dots.length, k = Math.max(1, n - 2), p = i.dots[k - 1]?.h ?? 0; return { ...i, dots: i.dots.map((d, j) => (j < k ? d : { ...d, h: p - (d.h - p) || p - 1, src: undefined })) }; };

/** The shape after one operation. `arg`: steps for shift/extend, notes to keep for cut, octaves for register. */
export function bend(i: Idea, id: MoveId, g: Ground, arg?: number): Idea {
  const n = g.key.scale.length, last = i.dots.slice(-Math.min(3, i.dots.length)); if (!i.dots.length) return i;
  switch (id) {
    case 'shift': return lift(i, arg ?? 1);
    case 'register': return lift(i, (arg ?? 1) * n);
    case 'mirror': return mirror(i);
    case 'backwards': return backwards(i);
    case 'wider': return stretch(i, 2);
    case 'quicker': return stretch(i, 0.5);
    case 'cut': { const k = Math.max(2, Math.min(arg ?? Math.ceil(i.dots.length / 2), i.dots.length)); return k >= i.dots.length ? i : cutTo(i, i.dots[k].t); }
    case 'extend': return after(i, sequence(last, 1, arg ?? (Math.sign(last.at(-1)!.h - last[0].h) || 1)), Math.ceil(i.len / (BEAT / 2)) * (BEAT / 2));
    case 'newtail': return newTail(i);
    case 'repitch': { const c = i.dots.reduce((a, d) => a + d.h, 0) / i.dots.length, dir = i.dots.at(-1)!.h > i.dots[0].h ? -1 : 1; return { ...i, dots: i.dots.map((d, k) => ({ ...d, h: Math.round(c) + dir * [0, 2, 4, 2, -1, 0][mod(k, 6)] })) }; }
    case 'rerhythm': return push(i, i.at, g.feel === 'swing' ? BEAT : BEAT / 2);
  }
}
export interface Reworked { notes: Note[]; name: string; /** What the operation did. */ why: string; /** Notes that had to give way to the harmony. */ changed: Bent[] }
/** Operation + landing: `at` is the written tick where it starts. Durations, order and count follow the shape; only pitches give way. */
export function rework(notes: Note[], id: MoveId, at: number, r: Room, arg?: number): Reworked {
  const src = ideaOf(mono(notes), r.ground), shape = bend(src, id, r.ground, arg), s = settle(shape, at, r), m = MOVES.find((x) => x.id === id)!, give = s.bent.length;
  const notesOut = s.notes.map((n, i) => ({ ...n, id: `${id}.${i + 1}` })); return { notes: notesOut, name: m.name, why: give ? `${m.what}。有 ${give} 個音為了和弦或其他聲部改了位置` : `${m.what}。音都留在算好的位置`, changed: s.bent };
}
export { enrich };
