/**
 * Call and response (§07). Every reply starts from the notes that were just said: their rhythm, their intervals, the place where they
 * stopped. It first decides what it wants to say, then the pen lands it on the harmony. Pure and seeded.
 */
import { makeRng } from '@core/domain/rng';
import { BAR, BEAT, mod, noteName, swing, tones, weight } from '@kit/theory';
import type { Art, Ground, Note } from '@kit/types';
import { said, type Said, apart } from './listen';
import { backwards, lilt, make, mirror, newTail, push, rebase, sequence, stretch } from './motif';
import { cannot, centre, clamp, cutTo, enrich, harmonyAt, lift, mean, median, othersOf, pitchAt, rungOf, settle, sounding, takeOf, thin, toDensity, touch, unstable, wantedDensity, type Bent, type Close, type Dot, type Idea } from './pen';
import type { Ask, Reply, Take } from './types';

export interface ReplyDef { id: Reply; name: string; what: string }
export const REPLIES: ReplyDef[] = [
  { id: 'continue', name: '延續', what: '從對方停下的音接著走' }, { id: 'imitate', name: '模仿', what: '把同樣的話再說一次，換一個位置' }, { id: 'restate', name: '重述', what: '用自己的說法整理一次' },
  { id: 'complement', name: '補充', what: '說對方沒說到的部分' }, { id: 'contrast', name: '對比', what: '快慢、方向或高低都和對方相反' }, { id: 'close', name: '結束', what: '把話帶回家，停穩' },
  { id: 'suspend', name: '懸念', what: '停在還沒說完的地方' }, { id: 'rhythm', name: '節奏回應', what: '只借走對方的節奏' }, { id: 'invert', name: '方向反轉', what: '對方往上，這裡往下' },
  { id: 'vary', name: '動機變奏', what: '認得出是同一句，但換了穿著' }, { id: 'rest', name: '留白', what: '不說話，把時間留給剛才那句' },
];

/** Where in this harmony a line can really come home: the tonic under the key note, best after a chord that wanted to go there. */
export function landing(g: Ground, from: number, to: number, wish = from): { t: number; full: boolean; pc: number } | null {
  let best: { t: number; s: number; full: boolean; pc: number } | null = null; const lead = mod(g.key.root + 11), home = g.key.root;
  for (let t = Math.ceil(from / (2 * BEAT)) * 2 * BEAT; t <= to; t += 2 * BEAT) {
    const c = harmonyAt(g, t + 1), p = harmonyAt(g, t - 10); let s = weight(t) === 3 ? 1 : 0, full = !c, pc = home;
    if (c) { const has = tones(c).includes(home); if (c.root === home) { s += 7; full = !p || p === c || p.root !== home; if (p && p !== c && (p.root === mod(home + 7) || tones(p).includes(lead))) s += 4; if (c.start >= t - 10) s += 1.5; } else if (has) s += 1; else { pc = c.root; s -= 3; } }
    s -= Math.abs(t - wish) / BEAT * 0.55; if (!best || s > best.s) best = { t, s, full, pc };
  }
  return best;
}

interface Ctx { a: Ask; g: Ground; s: Said; /** Written start, room in ticks, wanted length. */ at: number; room: number; want: number; /** Steps per octave. */ n: number; rng: ReturnType<typeof makeRng>; /** Same place in the bar as their first note. */ same: number; wear?: Wear }
/** A player's way of speaking, put on the idea before its pitches are settled; says what it did. */
export type Wear = (i: Idea, at: number, kind: Reply, timed: boolean) => { idea: Idea; did: string; own: boolean };
interface Plan {
  name: string; dots: Dot[]; /** True once the notes exist. */ why: (f: Facts) => string; end?: Close; from: string[]; how: string; at?: number;
  /** Keep their register instead of moving to the player's own octave. */ stay?: boolean; /** The exact number of notes matters. */ whole?: boolean; keep?: number; open?: boolean; up?: number; soft?: number; art?: Art; silent?: boolean; /** Do not stretch the end to fill the time. */ brief?: boolean; /** Fewest notes that still say it. */ min?: number; /** What it says depends on its rhythm: nobody swaps that for their own. */ timed?: boolean;
}
/** Only a line without skips may be called step by step. */
const bySteps = (f: { ns: Note[] }) => f.ns.every((n, i) => !i || Math.abs(n.p - f.ns[i - 1].p) <= 2);
interface Facts { first: string; last: string; count: number; /** Notes left out because this player plays less. */ fewer: boolean; more: boolean; bent: Bent[]; wait: number; /** The notes as written. */ ns: Note[]; /** The rhythm became the player's own. */ own: boolean }

const ids = (ds: Dot[]) => ds.flatMap((d) => d.src ?? []);
const names = (c: Ctx, ds: Dot[]) => ds.map((d) => noteName(Math.round(c.s.notes.find((n) => n.id === d.src)?.p ?? pitchAt(c.g.key, d.h)))).join(' ');
const nm = (c: Ctx, d: Dot) => names(c, [d]);
/** Their usual step in time, kept between a half and a whole beat. */
const pulse = (s: Said) => clamp(Math.round(median(s.dots.slice(1).map((d, i) => d.t - s.dots[i].t)) / 480) * 480, 480, BEAT);
const run = (from: number, hs: number[], d: number, v = 0.72): Dot[] => hs.map((h, i) => ({ t: from + i * d, d, h, v }));
/** Said in groups of `n`: how the later groups lie compared with the first, true of the notes. */
const moves = (ns: Note[], n: number) => { const g = Array.from({ length: Math.floor(ns.length / n) }, (_, i) => mean(ns.slice(i * n, i * n + n).map((x) => x.p))); if (g.length < 2) return ''; const d = Math.sign(Math.round((g[1] - g[0]) * 2)); return d ? `，第二次${d > 0 ? '高' : '低'}一點` : '，第二次停在差不多的高度'; };
const dirWord = (d: number) => (d > 0 ? '上' : '下');

/** A repeat really moves: the step up or down that the next chord likes best. */
const second = (c: Ctx, ds: Dot[], l: number) => [2, 1, 3, -1, -2].map((k, i) => ({ k, f: fit(c, c.at + l, k, ds) - i * 0.12 })).sort((a, b) => b.f - a.f)[0].k;
/** How well a shift suits the chords it will meet. */
const fit = (c: Ctx, at: number, steps: number, ds = c.s.dots) => mean(ds.map((d) => { const h = harmonyAt(c.g, swing(at + d.t, c.g.feel) + 1); return !h || tones(h).includes(mod(pitchAt(c.g.key, d.h + steps))) ? 1 : weight(at + d.t) >= 2 || d.d >= BEAT ? -1 : 0; }));

const PLANS: Record<Reply, Array<(c: Ctx) => Plan | null>> = {
  continue: [
    (c) => { const cell = c.s.tail.length > 1 ? c.s.tail : c.s.head, d = c.s.last.h >= c.s.peak.h - 0.5 && c.s.dots.length > 2 ? -1 : Math.sign(cell.at(-1)!.h - cell[0].h) || 1; const ds = sequence(cell, 2, d); return { name: '接著走', dots: ds, end: 'chord', keep: 1.3, from: ids(cell), how: '模進', open: true, why: (f) => f.count >= 2 * cell.length ? `拿你最後的 ${names(c, cell)} 接著說兩次${moves(f.ns, cell.length)}，停在 ${f.last}` : `拿你最後的 ${names(c, cell)} 接著說下去，停在 ${f.last}` }; },
    (c) => { const h = rebase(c.s.head), z = c.s.last.h, up = c.s.dir < 0 ? 1 : -1, arc = [1, 2, 3, 2, 1, 0]; return { name: '沿用你的節奏', timed: true, dots: [...h.map((d, i) => ({ ...d, h: z + up * arc[Math.min(i, 5)], src: undefined })), { t: Math.ceil((h.at(-1)!.t + h.at(-1)!.d) / BEAT) * BEAT, d: 2 * BEAT, h: z, v: 0.7 }], end: 'chord', from: [...ids(c.s.head), c.s.last.src!], how: '節奏與落點', open: true, why: (f) => `從你停下的 ${nm(c, c.s.last)}${f.first === nm(c, c.s.last) ? '' : ` 換到 ${f.first}`} 起步，用你開頭的節奏走出一個弧，停在 ${f.last}` }; },
    (c) => { const cell = c.s.tail.length > 1 ? c.s.tail : c.s.head, t = stretch(make(0, rebase(cell)), 2), dh = c.s.last.h - cell[0].h; return { name: '放慢走遠', timed: true, dots: t.dots.map((d) => ({ ...d, h: d.h + dh })), end: 'chord', from: ids(cell), how: '放慢', open: true, why: () => `把你最後的 ${names(c, cell)} 放慢一倍，從你停的地方再走一次` }; },
  ],
  imitate: [
    (c) => ({ name: '照著說一次', timed: true, dots: c.s.dots, from: ids(c.s.dots), how: '同樣的節奏與走向', at: c.same, whole: true, keep: 1.6, why: (f) => `同樣的節奏、同樣的走向${f.fewer ? `，只留 ${f.count} 個最重要的音` : ''}${f.bent.length ? `；和弦換了，所以有 ${f.bent.length} 個音讓位` : ''}` }),
    (c) => { const best = [2, -2, 3, -3, 4, -4, 1, -1].map((k) => ({ k, f: fit(c, c.same, k) - Math.abs(k) * 0.02 })).sort((a, b) => b.f - a.f)[0].k; return { name: '換個高度說', timed: true, dots: lift(c.s, best).dots, from: ids(c.s.dots), how: `移${dirWord(best)}${Math.abs(best)}階`, at: c.same, whole: true, keep: 1.7, up: best, why: (f) => `整句往${dirWord(best)}移 ${Math.abs(best)} 階，節奏照舊，從 ${f.first} 開始` }; },
    (c) => { const h = rebase(c.s.head.slice(0, 4)), l = Math.ceil((h.at(-1)!.t + h.at(-1)!.d) / (2 * BEAT)) * 2 * BEAT; return { name: '山谷裡的回聲', timed: true, dots: [...h, ...rebase(h.slice(-2)).map((d) => ({ ...d, t: d.t + l, v: d.v * 0.72 }))], from: ids(c.s.head.slice(0, 4)), how: '只取開頭，第二次更短更輕', at: c.same, whole: true, keep: 1.6, brief: true, soft: 0.85, why: () => `只學你開頭的 ${names(c, h)}，後面再輕輕重複最後兩個音` }; },
  ],
  restate: [
    (c) => ({ name: '換個結尾', dots: newTail({ ...c.s, dots: c.s.dots }).dots, from: ids(c.s.dots.slice(0, Math.max(1, c.s.dots.length - 2))), how: '前面照說，結尾另外走', at: c.same, whole: true, keep: 1.3, end: c.s.open ? 'chord' : 'open', why: (f) => `${f.fewer ? `只留你的 ${f.count} 個骨架音` : '前面照你的說'}，結尾走另一個方向，停在 ${f.last}` }),
    (c) => { const k = Math.max(2, Math.round(c.s.dots.length / 2)); if (c.s.dots.length < 3) return null; const t = thin({ ...c.s, dots: c.s.dots }, k, c.same); return { name: '只說重點', dots: t.dots, from: ids(t.dots), how: '留下骨架音', at: c.same, keep: 1.5, art: 'legato', why: (f) => `你說了 ${c.s.dots.length} 個音，這裡只留 ${f.count} 個，拉長來唱` }; },
    (c) => { const e = enrich({ ...c.s, dots: c.s.dots }, Math.min(c.s.dots.length + 3, Math.ceil(c.s.dots.length * 1.6))); return e.dots.length === c.s.dots.length ? null : { name: '說得更仔細', dots: e.dots, from: ids(c.s.dots), how: '中間加上經過的音', at: c.same, whole: true, keep: 1.2, open: true, why: (f) => `同一句話，在你的長音中間加上走過去的音，從 ${c.s.dots.length} 個音變成 ${f.count} 個` }; },
  ],
  complement: [
    (c) => { const ds = c.s.dots; let k = 0; ds.forEach((d, i) => { if (i && Math.abs(d.h - ds[i - 1].h) > Math.abs((ds[k]?.h ?? 0) - (ds[k - 1]?.h ?? ds[k]?.h ?? 0))) k = i; }); const a = ds[k - 1], b = ds[k], p = pulse(c.s);
      if (a && Math.abs(b.h - a.h) >= 3) { const s = Math.sign(a.h - b.h), hs: number[] = []; for (let h = b.h; s > 0 ? h <= a.h : h >= a.h; h += s) hs.push(h); return { name: '補上跳過的音', dots: [...run(0, hs.slice(0, -1), p), { t: p * (hs.length - 1), d: 2 * BEAT, h: a.h, v: 0.72 }], end: 'chord', from: [a.src!, b.src!], how: '填滿跳過的空間', keep: 1.2, why: (f) => `你從 ${nm(c, a)} 跳到 ${nm(c, b)}，${f.fewer ? `這裡用 ${f.count} 個音往回走，補一點中間的空間` : `中間跳過的音由這裡${bySteps(f) ? '一步一步' : ''}走回去`}` }; }
      const z = c.s.last.h, to = ds[0].h, s = Math.sign(to - z) || -c.s.dir || -1, far = clamp(Math.abs(to - z), 3, 5), hs = Array.from({ length: far + 1 }, (_, i) => z + s * i); return { name: '往你的起點走', dots: [...run(0, hs.slice(0, -1), p), { t: p * (hs.length - 1), d: 2 * BEAT, h: hs.at(-1)!, v: 0.72 }], end: 'chord', from: [c.s.last.src!, ds[0].src!], how: '從結尾走回開頭', keep: 1.2, why: (f) => `你停在 ${nm(c, c.s.last)}，這裡${f.fewer ? `用 ${f.count} 個音` : bySteps(f) ? '一步一步' : ''}往${dirWord(s)}走，停在 ${f.last}` }; },
    (c) => { const on = new Set(c.s.dots.map((d) => Math.round(d.t / 480))), L = Math.max(4, Math.min(16, Math.round(c.s.len / 480))), free = Array.from({ length: L }, (_, i) => i).filter((i) => !on.has(i)); if (free.length < 2) return null; const h = Math.round(centre(c.s)), pat = [0, 1, 2, 1, 0, -1]; const ds = free.slice(0, 8).map((x, i, a): Dot => ({ t: x * 480, d: Math.min(((a[i + 1] ?? x + 2) - x) * 480, BEAT), h: h + pat[i % 6], v: 0.7 })); return { name: '說你沒說到的拍子', timed: true, dots: ds, end: 'chord', at: c.same, from: ids(c.s.dots), how: '落在對方沒落的拍子上', whole: true, why: (f) => `你每個起音之間的空位，這裡用 ${f.count} 個音補起來` }; },
    (c) => { const used = new Set(c.s.notes.map((n) => mod(Math.round(n.p)))), ds: Dot[] = [], step = 2 * BEAT, z = Math.max(1, Math.min(3, Math.floor(c.want / step))); const h = Math.round(centre(c.s)); for (let i = 0; i < z; i++) { const ch = harmonyAt(c.g, c.at + i * step + 1), miss = ch ? tones(ch).filter((x) => !used.has(x)) : []; if (miss.length && ds.at(-1)?.only?.join() === miss.join()) ds.at(-1)!.d += step; else if (miss.length) ds.push({ t: i * step, d: step, h: h + [0, 1, -1][i], v: 0.62, only: miss }); } if (!ds.length) return null; return { name: '點亮和弦', dots: ds, min: 1, from: ids(c.s.dots), how: '挑對方沒用到的和弦音', whole: true, art: 'legato', soft: 0.85, why: () => '用長音唱出和弦裡你剛才沒有碰到的音' }; },
  ],
  contrast: [
    (c) => { const m = centre(c.s), low = c.s.dir > 0; if (c.s.perBar >= 3) return { name: '慢下來', timed: true, dots: [{ t: 0, d: 2 * BEAT, h: Math.round(m) + (low ? 4 : -4), v: 0.68 }, { t: 2 * BEAT, d: 2 * BEAT, h: Math.round(m) + (low ? -1 : 1), v: 0.62 }], end: 'chord', at: c.at, from: ids(c.s.dots), how: '你密我疏', keep: 1.4, whole: true, why: (f) => `你說了 ${c.s.dots.length} 個音，這裡只用 ${f.count} 個長音，走向也相反` };
      const s = c.s.dir > 0 ? -1 : 1, hs = [0, 1, 2, 3, 2, 3, 4].map((x) => Math.round(m) - s * 2 + s * x); return { name: '動起來', timed: true, dots: [...run(0, hs.slice(0, -1), 480), { t: 6 * 480, d: BEAT * 1.5, h: hs.at(-1)!, v: 0.76 }], end: 'chord', from: ids(c.s.dots), how: '你疏我密', keep: 1.2, whole: true, why: (f) => `你的音少而長，這裡用 ${f.count} 個短音往${dirWord(s)}跑` }; },
    (c) => { const s = c.s.dir >= 0 ? -1 : 1, m = c.s.dots[0].h, b = [0.5, 1.5, 2.5, 4], hs = [0, 2 * s, 1 * s, 4 * s]; return { name: '從旁邊插話', timed: true, dots: b.map((x, i): Dot => ({ t: x * BEAT - 480, d: i === 3 ? BEAT * 1.5 : 480, h: m + hs[i], v: 0.8, ...(i < 3 ? { art: 'staccato' as Art } : {}) })), at: Math.ceil(c.at / BEAT) * BEAT + 480, end: 'chord', up: s, from: ids(c.s.dots), how: '反拍、短音、相反方向', keep: 1.1, whole: true, why: (f) => `${Math.abs(mod(f.ns.at(-1)!.t + 60, BEAT) - 60) < 60 ? '前面用反拍的短音插進來，和你往相反的方向走，最後才落在拍子上' : '用反拍的短音插進來，和你往相反的方向走'}` }; },
    (c) => { const f = c.s.perBar >= 3 ? 2 : 0.5, i = stretch(mirror({ ...c.s, dots: f === 2 ? c.s.head : c.s.dots }), f); return { name: '換速度也換方向', timed: true, dots: i.dots, end: 'chord', from: ids(f === 2 ? c.s.head : c.s.dots), how: f === 2 ? '上下翻轉並放慢' : '上下翻轉並加快', whole: true, why: () => `你的形狀上下翻過來，${f === 2 ? '再放慢一倍' : '再加快一倍'}` }; },
  ],
  close: [
    (c) => home(c, c.s.head.slice(0, 4), '用你的開頭收尾', (f, l) => `借你的開頭起步，${f.count < 4 ? '很快' : '接著一步步'}走到 ${f.last}${l}`),
    (c) => home(c, [], '順著階梯下來', (f, l) => `從你停的 ${nm(c, c.s.last)} 附近往主音走，最後停在 ${f.last}${l}`, 5),
    (c) => home(c, [], '兩個音說完', (f, l) => `只用 ${f.count} 個音：先到隔壁，再落在 ${f.last}${l}`, 2),
  ],
  suspend: [
    (c) => { const h = rebase(c.s.head.slice(0, 4)), z = h.at(-1)!, e = Math.ceil((z.t + z.d) / BEAT) * BEAT; return { name: '說到一半往上看', dots: [...h, { t: e, d: 480, h: z.h + 1, v: 0.72 }, { t: e + 480, d: 480, h: z.h + 2, v: 0.72 }, { t: e + BEAT, d: 2.5 * BEAT, h: z.h + 3, v: 0.74 }], at: c.same, end: 'hang', from: ids(h), how: '同樣的開頭，不同的停法', keep: 1.3, open: true, why: (f) => `用你的開頭起步${f.ns.at(-1)!.p > f.ns[0].p ? '，往上走' : ''}，停在 ${f.last}：這個音在這個調裡還想往別處去` }; },
    (c) => { const k = Math.max(2, Math.ceil(c.s.dots.length * 0.6)), d = c.s.dots.slice(0, k), i = cutTo({ ...c.s, dots: d }, c.s.dots[k]?.t ?? c.s.len); return { name: '突然停住', dots: i.dots.map((x, j) => (j === k - 1 ? { ...x, d: Math.min(x.d, BEAT) } : x)), at: c.same, end: 'hang', from: ids(d), how: '同一句，在半路停下', whole: true, brief: true, keep: 1.4, why: (f) => `只說你前 ${d.length} 個音的份量，停在不穩的 ${f.last}，後半句留給你` }; },
    (c) => { const t = rebase(c.s.tail), i = make(0, t.map((d) => ({ ...d, h: d.h + 1 }))), z = i.dots.at(-1)!; return { name: '反問一句', dots: [...i.dots.slice(0, -1), { ...z, h: z.h + (z.h <= (i.dots.at(-2)?.h ?? z.h) ? 2 : 1), d: Math.max(z.d, 2 * BEAT) }], end: 'hang', from: ids(c.s.tail), how: '重複結尾，語尾上揚', keep: 1.4, why: (f) => `重複你最後的 ${names(c, c.s.tail)}，但語尾往上，停在 ${f.last} 等你接` }; },
  ],
  rhythm: [
    (c) => { const m = Math.round(centre(c.s)); return { name: '敲兩個音', timed: true, dots: c.s.dots.map((d, i) => ({ ...d, h: m + (i % 3 === 2 ? 2 : 0), only: chordPcs(c, c.same + d.t, i % 3 === 2 ? 1 : 0), ...(d.d <= BEAT ? { art: 'staccato' as Art } : {}) })), at: c.same, from: ids(c.s.dots), how: '只借節奏', whole: true, pull: 1, why: (f: Facts) => `節奏和你一樣${f.fewer ? '（只留最重的幾下）' : ''}，音高只在和弦的兩個音之間來回` } as Plan; },
    (c) => { const m = c.s.low.h, up = c.s.dir <= 0 ? 1 : -1, pat = [0, 2, 4, 7, 4, 2]; return { name: '用和弦唱你的節奏', timed: true, dots: c.s.dots.map((d, i) => ({ ...d, h: m + (up > 0 ? pat[i % 6] : 7 - pat[i % 6]), src: d.src, only: chordPcs(c, c.same + d.t) })), at: c.same, from: ids(c.s.dots), how: '只借節奏，走和弦音', whole: true, why: (f) => `你的節奏一下不差${f.fewer ? '地挑了幾下' : ''}，音高改成把和弦一個一個唱出來` }; },
    (c) => ({ name: '晚半拍的影子', timed: true, dots: c.s.dots.map((d) => ({ ...d, h: c.s.dots[0].h + Math.round((d.h - c.s.dots[0].h) / 2), d: Math.min(d.d, BEAT), art: 'staccato' as Art })), at: c.same + 480, from: ids(c.s.dots), how: '同樣的節奏，整個晚半拍', whole: true, why: () => '同樣的節奏整個晚半拍，原本在拍子上的音都變成反拍' }),
  ],
  invert: [
    (c) => ({ name: '倒影', dots: mirror(c.s).dots, at: c.same, end: 'chord', from: ids(c.s.dots), how: '上下翻轉', whole: true, keep: 1.7, why: (f) => `${f.own ? '' : '節奏照舊，'}你往上的地方這裡往下${f.bent.length ? `；有 ${f.bent.length} 個音為和弦讓位` : ''}` }),
    (c) => ({ name: '倒著說回去', dots: backwards(c.s).dots, at: c.same, from: ids(c.s.dots), how: '音高順序倒過來', whole: true, keep: 1.7, why: (f) => `從你最後的 ${nm(c, c.s.last)} 走回最前面的 ${nm(c, c.s.dots[0])}${f.own ? '' : '，節奏不變'}` }),
    (c) => { const h = mirror(make(0, rebase(c.s.head)), c.s.head[0].h), l = Math.ceil(h.len / (2 * BEAT)) * 2 * BEAT; const z = h.dots.at(-1)!; return { name: '先反再正', dots: [...h.dots, ...rebase(c.s.head).map((d) => ({ ...d, t: d.t + l, h: d.h + z.h - c.s.head[0].h }))], at: c.same, end: 'chord', from: ids(c.s.head), how: '開頭先翻轉，再照原樣', keep: 1.4, why: () => `先把你的開頭 ${names(c, c.s.head)} 上下翻過來，再從那裡照原來的方向說一次` }; },
  ],
  vary: [
    (c) => { const p = push({ ...c.s, dots: c.s.dots }, c.same, c.g.feel === 'swing' ? BEAT : BEAT / 2); return { name: '同樣的音，換節奏', timed: true, dots: p.dots, at: c.same, from: ids(c.s.dots), how: '音高照舊，重心提早', whole: true, keep: 1.7, why: () => '音高順序和你一樣，有些音提早半拍或改成一長一短' }; },
    (c) => { const h = make(0, rebase(c.s.head)), tight = Math.min(...h.dots.map((d) => d.d)) * 0.5; if (tight < (c.g.feel === 'swing' ? 480 : 240)) { const x = rebase(c.s.head.slice(0, 3)), l = Math.ceil((x.at(-1)!.t + x.at(-1)!.d) / BEAT) * BEAT; return { name: '抓住開頭不放', timed: true, dots: [...x, ...x.map((d) => ({ ...d, t: d.t + l, h: d.h + second(c, x, l) })), { t: 2 * l, d: 2 * BEAT, h: x[2]?.h ?? x[0].h, v: 0.76 }], at: c.same, end: 'chord', from: ids(x), how: '開頭重複兩次，第二次高一階', whole: true, keep: 1.4, why: (f) => `只拿你開頭的 ${names(c, x)} 說兩次${moves(f.ns, x.length)}，停在 ${f.last}` }; }
      const q = stretch(h, 0.5), l = Math.max(BEAT, Math.ceil(q.len / 480) * 480); return { name: '加快說兩次', timed: true, dots: [...q.dots, ...q.dots.map((d) => ({ ...d, t: d.t + l, h: d.h + second(c, q.dots, l) })), { t: 2 * l, d: 2 * BEAT, h: h.dots.at(-1)!.h, v: 0.76 }], end: 'chord', from: ids(c.s.head), how: '縮短一半並往上重複', whole: true, keep: 1.4, why: (f) => `你開頭的 ${names(c, c.s.head)} 加快一倍說兩次${moves(f.ns, h.dots.length)}，停在 ${f.last}` }; },
    (c) => { const i = lilt(newTail(c.s), c.g.feel === 'swing' ? BEAT : BEAT / 2); return { name: '認得的開頭，新的走法', dots: enrich(i, Math.min(i.dots.length + 2, 10)).dots, at: c.same, end: 'chord', from: ids(c.s.head), how: '開頭相同，後面改寫', open: true, keep: 1.1, why: (f) => `從你的 ${nm(c, c.s.dots[0])} 出發，後半加了音也換了方向，停在 ${f.last}` }; },
  ],
  rest: [
    (c) => ({ name: '不說話', dots: [], silent: true, from: [], how: '留白', why: () => `你停在 ${nm(c, c.s.last)}。這裡什麼都不加，讓它自己響完` }),
    (c) => { const t = Math.max(0, Math.min(c.room, Math.max(c.want, 4 * BEAT)) - 2 * BEAT); return { name: '只在最後點頭', dots: [{ t, d: 2 * BEAT, h: c.s.last.h, v: 0.5 }], end: 'chord', from: [c.s.last.src!], how: '等很久，只回一個音', whole: true, brief: true, min: 1, soft: 0.65, why: (f) => `前面 ${Math.round((c.at - c.s.at - c.s.len + t) / BEAT * 10) / 10} 拍都不出聲，最後才輕輕放一個 ${f.last}` }; },
  ],
};
/** The chord tone set for one place: `k` picks one tone so two pitches really alternate. */
function chordPcs(c: Ctx, t: number, k?: number): number[] { const h = harmonyAt(c.g, swing(t, c.g.feel) + 1), ts = h ? tones(h) : [0, 2, 4].map((i) => mod(c.g.key.root + (c.g.key.scale[i] ?? 0))); return k === undefined ? ts.slice(0, 4) : [ts[Math.min(k === 0 ? 0 : 2, ts.length - 1)]]; }
/** A real ending: finds where the harmony comes home and arrives there by step. */
function home(c: Ctx, start: Dot[], name: string, why: (f: Facts, l: string) => string, steps = 3): Plan | null {
  const k = c.g.key; let h0 = rebase(start); while (h0.length > 1 && h0.at(-1)!.t + h0.at(-1)!.d > c.room - 2.5 * BEAT) h0 = h0.slice(0, -1);
  // a shorter quotation that reaches the coming cadence says it better than a long one that has to wait for the next
  for (let k = h0.length; k >= 2; k--) { const m = h0[k - 1].t + Math.min(h0[k - 1].d, BEAT), x = landing(c.g, c.at + m + BEAT, c.at + c.room - BEAT); if (x?.full && x.t - c.at - m <= 3 * BEAT) { h0 = h0.slice(0, k).map((d, i) => (i === k - 1 ? { ...d, d: Math.min(d.d, BEAT) } : d)); break; } }
  const min = h0.length ? h0.at(-1)!.t + h0.at(-1)!.d : 0, fromT = c.at + min + Math.min(steps - 1, 2) * (BEAT / 2), l = landing(c.g, Math.max(fromT, c.at + BEAT), c.at + Math.max(c.room - BEAT, BEAT), c.at + Math.max(c.want - 1.5 * BEAT, min + BEAT)); if (!l) return null;
  // the key note nearest to where they stopped
  const near = c.s.last.h, tonic = [0, 1, -1, 2, -2].map((o) => { const base = rungOf(k, l.pc + 12 * 5); return base + (Math.round((near - base) / c.n) + o) * c.n; }).sort((a, b) => Math.abs(a - near + 1) - Math.abs(b - near + 1))[0];
  const T = l.t - c.at, sp = steps === 2 ? BEAT : BEAT / 2, from = steps === 2 || (steps === 3 && near < tonic) ? (near < tonic ? -1 : 1) : 1, room = Math.floor((T - min) / sp), m = Math.min(steps - 1, room);
  const walk = Array.from({ length: m }, (_, i): Dot => ({ t: T - (m - i) * sp, d: sp, h: tonic + from * (m - i), v: 0.7, ...(sp >= BEAT ? { free: true } : {}) }));
  // a rising ending passes the leading note, a falling one the second step
  const gap = walk.length ? walk[0].t : T, lead = h0.map((d, i) => (i === h0.length - 1 ? { ...d, d: Math.min(Math.max(d.d, gap - d.t), 3 * BEAT) } : d)), dots = [...lead, ...walk, { t: T, d: Math.min(c.room - T, 2 * BEAT), h: tonic, v: 0.8, only: [l.pc] }];
  if (!start.length && walk.length && walk[0].t > BEAT * 2) { const cut = walk[0].t - (walk[0].t % (2 * BEAT)); return { name, dots: dots.map((d) => ({ ...d, t: d.t - cut })), at: c.at + cut, from: [c.s.last.src!], how: '走回主音', whole: true, brief: true, keep: 1.6, why: (f) => why(f, l.full ? '，和弦也同時回家' : '，但這裡的和弦還沒回家，只算半個句點') }; }
  return { name, dots, from: h0.length ? ids(h0) : [c.s.last.src!], how: '走回主音', whole: true, brief: true, keep: 1.4, why: (f) => why(f, l.full ? '，和弦也同時回家' : '，但這裡的和弦還沒回家，只算半個句點') };
}

/** When a reply starts and how much room it has. */
function when(a: Ask, s: Said, rng: Ctx['rng']): Pick<Ctx, 'at' | 'room' | 'want' | 'same'> {
  const g = a.ground, stop = Math.round((s.at + s.len) / 240) * 240, [w0, w1] = a.player.reply.wait, asked = a.wait !== undefined, w = asked ? a.wait! : w0 + (w1 - w0) * rng.next(), grid = a.player.rhythm.sync > 0.55 ? 480 : BEAT;
  const lo = Math.ceil(a.range.a / 240) * 240, first = Math.max(lo, stop); let at = asked ? Math.max(lo, stop + Math.round(w * BEAT)) : Math.max(Math.ceil((first - 60) / grid) * grid, Math.round((first + w * BEAT) / grid) * grid);
  let stopAt = Math.min(a.range.b, g.len); if (a.length === undefined && s.next !== null && s.next >= at + 2 * BEAT && a.player.reply.overlap < 0.5) stopAt = Math.min(stopAt, s.next);
  // imitation keeps their place in the bar, so the same notes stay heavy; a whole bar if it is near, else half a bar
  let same = at; if (!asked) for (const m of [BAR, 2 * BEAT, BEAT]) { const x = first + mod(s.at - first, m); if (x - first <= (w + 1.5) * BEAT && x + Math.min(s.len, 3 * BEAT) <= stopAt) { same = x; break; } }
  const room = Math.max(0, stopAt - at); return { at, same, room, want: Math.min(room, a.length !== undefined ? a.length * BEAT : Math.max(2 * BEAT, Math.ceil(s.len / (2 * BEAT)) * 2 * BEAT)) };
}
/** Cuts at a good place and lets the last note arrive; or keeps talking when more time was asked for. */
function shape(p: Plan, c: Ctx, room: number): Idea {
  let i = make(0, p.dots.map((d) => ({ ...d }))); const asked = c.a.length !== undefined, want = asked ? c.a.length! * BEAT : Infinity, max = Math.min(room, want);
  if (asked && !p.brief && !p.silent) for (let k = 1; i.len < want - 2 * BEAT && k < 4; k++) { const cell = p.dots.slice(0, Math.min(4, p.dots.length)), d = k % 2 ? 1 : -1; const l = Math.ceil(i.len / BEAT) * BEAT; i = make(0, [...i.dots, ...rebase(cell).map((x) => ({ ...x, only: undefined, t: x.t + l, h: x.h + d * k }))]); }
  if (i.len > max) { i = cutTo(i, max); while (i.dots.length > 2 && i.dots.at(-1)!.d < BEAT * 0.75) { const z = i.dots.at(-1)!, y = i.dots.at(-2)!; if (z.only && p.end === undefined) break; i = { ...i, dots: [...i.dots.slice(0, -2), { ...y, d: z.t + z.d - y.t }] }; } }
  const z = i.dots.at(-1); if (z && !p.brief) { const target = asked ? max : Math.min(max, Math.ceil(i.len / BEAT) * BEAT); if (target > i.len) z.d = Math.min(z.d + target - i.len, 4 * BEAT); if (z.d < BEAT && z.t + BEAT <= max) z.d = BEAT; i.len = z.t + z.d; } return i;
}

function speak(c: Ctx, p: Plan, k: number, kind: string): Take | null {
  const a = c.a, g = c.g, pl = a.player, place = a.magnet?.place, before = c.s.last;
  if (p.silent) return takeOf(a, kind, k, [], { name: p.name, why: p.why({ first: '', last: '', count: 0, fewer: false, more: false, bent: [], wait: 0, ns: [], own: false }), silent: true });
  const at = Math.max(p.at ?? c.at, Math.ceil(a.range.a / 240) * 240), room = c.at + c.room - at; if (room < BEAT * 0.75) return null;
  let i = shape(p, c, room); const n0 = i.dots.length, dens = wantedDensity(a); if (!i.dots.length) return null;
  const heavy = n0 / Math.max(0.75, i.len / BAR) > dens[1] * (a.magnet ? 1 : 1.35), light = !p.whole && n0 / Math.max(0.75, i.len / BAR) < dens[0] * 0.75; if (heavy || (light && p.open)) i = toDensity(i, dens, at);
  // the player's own register, by whole octaves so the notes keep their meaning
  const homeH = mean(pl.home.map((x) => rungOf(g.key, x))), ch = centre(i) - (p.up && Math.abs(p.up) < 3 ? 0 : 0); let oct = Math.round((homeH - ch) / c.n); if (place === 'above') while (Math.min(...i.dots.map((d) => d.h)) + oct * c.n < c.s.peak.h) oct++; else if (place === 'below') while (Math.max(...i.dots.map((d) => d.h)) + oct * c.n > c.s.low.h) oct--; else if (place === 'apart' && Math.abs(oct) === 0) oct = homeH >= ch ? 1 : -1; else if (place === 'near') oct = 0;
  let did = '', own = false; if (c.wear) { const w = c.wear(i, at, kind as Reply, !!p.timed); i = w.idea; did = w.did; own = w.own; if (i.len > room) i = cutTo(i, room); }
  i = lift(i, oct * c.n); if (p.soft) i = { ...i, dots: i.dots.map((d) => ({ ...d, v: d.v * p.soft! })) }; if (p.art) i = { ...i, dots: i.dots.map((d, j) => (j < i.dots.length - 1 ? { ...d, art: d.art ?? p.art } : d)) };
  const rng = place ? [0, 127] : pl.home, lo = clamp(Math.min(rng[0] - 4, ...i.dots.map((d) => pitchAt(g.key, d.h) - 2)), pl.range[0], pl.range[1]), hi = clamp(Math.max(rng[1] + 4, ...i.dots.map((d) => pitchAt(g.key, d.h) + 2)), pl.range[0], pl.range[1]);
  const s = settle(i, at, { ground: g, others: othersOf(a), lo, hi, seed: a.seed * 31 + k * 977 + 5, harmony: a.magnet?.harmony ?? (pl.harmony.color > 0.4 ? 'color' : 'scale'), end: p.end, keep: p.keep, hold: 0.6 + 0.38 * pl.rhythm.hold, maxLeap: pl.limits?.maxLeap, side: place === 'above' ? 'above' : place === 'below' ? 'below' : undefined, before: pitchAt(g.key, before.h + oct * c.n) });
  const ns = touch(s.notes, pl, g, a.range, a.seed + k); if (ns.length < (p.min ?? 2)) return null;
  const f: Facts = { first: noteName(Math.round(ns[0].p)), last: noteName(Math.round(ns.at(-1)!.p)), count: ns.length, fewer: ns.length < n0, more: ns.length > n0, bent: s.bent, wait: (at - c.s.at - c.s.len) / BEAT, ns, own };
  const t = takeOf(a, kind, k, ns, { name: p.name, why: `${p.why(f)}${f.fewer && !p.whole && kind !== 'complement' && p.name !== '只說重點' ? `，只留 ${f.count} 個音` : ''}${did}`, from: { voice: c.s.voice.id, notes: [...new Set(p.from)], how: p.how } }); return t;
}

export interface Answers { takes: Take[]; /** Why there is less than asked. */ note?: string }
/** All ways to answer, or two to four really different answers of the asked kind. */
export function answers(a: Ask, wear?: Wear): Answers {
  const no = cannot(a); if (no) return { takes: [], note: no }; const s = said(a); if (!s) return { takes: [], note: '前面還沒有人說話，沒有東西可以回答' };
  const g = a.ground, kinds: Reply[] = a.reply ? [a.reply] : [...REPLIES.map((r) => r.id)].sort((x, y) => (a.player.reply.likes[y] ?? 0) - (a.player.reply.likes[x] ?? 0)), out: Take[] = [], few = new Set<string>();
  for (const r of kinds) {
    const mine: Take[] = []; const rng = makeRng((a.seed * 2654435761 + REPLIES.findIndex((x) => x.id === r) * 7) >>> 0), w = when(a, s, rng), c: Ctx = { a, g, s, n: g.key.scale.length, rng, wear, ...w };
    if (c.room < BEAT * 0.75) return { takes: [], note: '對方說完以後，這一段已經沒有位置了。把範圍拉長，或讓回答早一點開始' };
    PLANS[r].forEach((f, k) => { const p = f(c), t = p && speak(c, p, k, r); if (!t) return; if (mine.some((m) => m.silent === t.silent && apart(m.notes, t.notes, g) < 0.1)) { few.add(r); return; } mine.push(t); });
    out.push(...(a.reply ? mine : mine.slice(0, 1)));
  }
  return { takes: out, ...(few.size || (a.reply && a.reply !== 'rest' && out.length < 2) ? { note: '這一句太短或位置太少，幾種說法會變得一樣，所以只留不同的' } : {}) };
}
export const replies = (a: Ask): Take[] => answers(a).takes;
/** Is this note one the ear waits after? Used by tests and by the listening view. */
export const hangs = (g: Ground, t: number, p: number) => unstable(g, t).includes(mod(Math.round(p)));
export { sounding };
