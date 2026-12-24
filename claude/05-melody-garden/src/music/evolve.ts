/**
 * Ten ways a melody can grow into a sister. Each direction is several different musical ideas (not one
 * random walk with ten names); each idea says which parts of the melody it touches, so locks rule it out
 * before it starts and are checked again when it is finished.
 */
import { makeRng, type Rng } from '@core/domain/rng';
import { climb, coreAt, landing, nearest, rungs, scaleAt, spanAt, stress, weight, type Ground } from './harmony';
import { broken, diff, forbidden, frozen, LOCK_NAMES, lockCount, lockWords, signature, tell, type Locks, type Part } from './locks';
import { BAR, BEAT, centerOf, clamp, end, leafId, pc, phrase, problems, rangeOf, type Leaf, type Phrase } from './model';
import { critique, solve, type Slot, type Taste } from './solve';
import type { Lean } from './worlds';

export type Way = 'sing' | 'dance' | 'high' | 'calm' | 'hang' | 'strong' | 'reword' | 'mutate' | 'bass' | 'ending';
export type Size = 1 | 2 | 3;
export const WAYS: Array<{ id: Way; name: string; hint: string }> = [
  { id: 'sing', name: '更像在唱歌', hint: '音連起來、走得更順，句尾留一口氣' },
  { id: 'dance', name: '更有舞步', hint: '重音搬家，音變短，踩在拍子之間' },
  { id: 'high', name: '飛得更高', hint: '只把最高的地方推得更高，再走回來' },
  { id: 'calm', name: '安靜一點', hint: '拿掉不必要的音，留下骨頭和空白' },
  { id: 'hang', name: '更有懸念', hint: '結尾不回家' },
  { id: 'strong', name: '更有力量', hint: '重音更重，跨得更開' },
  { id: 'reword', name: '換個說法', hint: '同一個意思，換句子講' },
  { id: 'mutate', name: '意外的突變', hint: '鏡子、倒著走、三拍一組' },
  { id: 'bass', name: '變成低音', hint: '沉到土裡，只踩重要的地方' },
  { id: 'ending', name: '換個結尾', hint: '前面不動，最後走去別的地方' },
];
export const SIZES: Array<{ id: Size; name: string; hint: string }> = [
  { id: 1, name: '親生姐妹', hint: '只動一點點' }, { id: 2, name: '遠房親戚', hint: '還認得出來' }, { id: 3, name: '未知物種', hint: '走得很遠' },
];

export interface Shoot {
  id: string;
  way: string;
  idea: string;
  phrase: Phrase;
  seed: number;
  /** What the idea wanted. */
  aim: string;
  /** What really changed (computed from the notes). */
  said: string;
  share: number;
}
interface Env { src: Phrase; g: Ground; lean: Lean; size: Size; rng: Rng; seed: number; hold: Set<string>; lo: number; hi: number }
interface Idea { id: string; way: Way; parts: Part[]; aim: string; min?: number; run: (e: Env) => Leaf[] | null }

const pick = <T>(e: Env, a: T, b: T, c: T): T => (e.size === 1 ? a : e.size === 2 ? b : c);
const free = (e: Env, n: Leaf) => !e.hold.has(n.id);
const bent = (n: Leaf) => !!n.c?.length;
const straight = (n: Leaf): Leaf => { const { c: _c, ...r } = n; return r; };
const next = (ns: Leaf[], i: number, len: number) => (i + 1 < ns.length ? ns[i + 1].s : len);
const beatWeight = (n: Leaf) => stress(n) + (n.v - 0.6) * 0.5;

/** Give some notes new pitches with the solver; the rest stay and the line is written around them. */
export function repitch(ns: Leaf[], ask: (n: Leaf, i: number) => Partial<Slot> | null, e: Pick<Env, 'g' | 'lo' | 'hi' | 'seed' | 'lean'>, taste: Taste = {}): Leaf[] | null {
  const slots: Slot[] = ns.map((n, i) => { const a = ask(n, i); return a ? { s: n.s, d: n.d, ...a } : { s: n.s, d: n.d, fixed: n.p }; });
  let best: number[] | null = null, bc = Infinity;
  for (let k = 0; k < 4; k++) {
    const r = solve(slots, e.g, { lo: e.lo, hi: e.hi, seed: e.seed + k * 7919, taste: { step: e.lean.step, chord: e.lean.chord, ...taste } });
    if (!r) return null;
    const c = critique(ns.map((n, i) => ({ s: n.s, d: n.d, p: r[i] })), e.g);
    if (c < bc) { bc = c; best = r; }
  }
  return ns.map((n, i) => (slots[i].fixed !== undefined || best![i] === n.p ? n : { ...straight(n), p: best![i] }));
}
/** Lengthen notes to meet the next one, leaving a breath where the phrase ends. */
function legato(ns: Leaf[], len: number, breath: number, can: (n: Leaf) => boolean): Leaf[] {
  return ns.map((n, i) => {
    if (!can(n) || bent(n)) return n;
    const to = i + 1 < ns.length ? ns[i + 1].s - 30 : Math.max(end(n), len - breath);
    const gap = to - n.s;
    return gap > n.d ? { ...n, d: Math.max(30, Math.min(gap, n.d + BEAT * 1.5)) } : n;
  });
}
const lastIdx = (ns: Leaf[], k: number) => Math.max(0, ns.length - k);
/** Unstable but singable landings: 2, 4, 6, 7 of home, that the chord does not already contain. */
const hanging = (g: Ground, t: number): number[] => { const core = coreAt(g, t); const sc = scaleAt(g, t), l = [2, 11, 5, 9, 1].map((x) => pc(g.tonic + x)).filter((x) => sc.includes(x)), out = l.filter((x) => !core.includes(x)); return out.length ? out : l.length ? l : sc; };
/** Only what this place really has. */
const here = (g: Ground, t: number, want: number[]): number[] => { const sc = [...scaleAt(g, t), ...coreAt(g, t)], l = want.filter((x) => sc.includes(x)); return l.length ? l : coreAt(g, t).length ? coreAt(g, t) : sc; };
const homeish = (g: Ground, t: number): number[] => { const core = coreAt(g, t); const h = [0, 4, 3, 7].map((x) => pc(g.tonic + x)); const l = h.filter((x) => core.includes(x)); return core.includes(pc(g.tonic)) || !core.length ? [pc(g.tonic)] : l.length ? l : core; };

const IDEAS: Idea[] = [
  // ── 更像在唱歌 ─────────────────────────────────────
  { id: 'connect', way: 'sing', parts: ['hold'], aim: '音和音牽起手，最後留一口氣', run: (e) => legato(e.src.notes, e.src.len, BEAT * 0.75, (n) => free(e, n)) },
  { id: 'smooth', way: 'sing', parts: ['pitch'], aim: '把大跳走成小步', run: (e) => {
    const ns = e.src.notes, jump = new Set<number>();
    ns.forEach((n, i) => { if (i && Math.abs(n.p - ns[i - 1].p) > pick(e, 6, 4, 2)) { jump.add(i); if (e.size > 1) jump.add(i - 1); } });
    if (!jump.size) return null;
    return repitch(ns, (n, i) => (jump.has(i) && free(e, n) && i > 0 ? { aim: (n.p + ns[i - 1].p) / 2, pull: 0.15 } : null), e, { step: 1.9 });
  } },
  { id: 'fewer', way: 'sing', parts: ['count', 'hold', 'pitch'], min: 5, aim: '碎的音合成長音，像一口氣唱完', run: (e) => {
    const ns = e.src.notes;
    const cut = new Set(ns.map((n, i) => ({ n, i })).filter(({ n, i }) => i > 0 && i < ns.length - 1 && free(e, n) && weight(n.s) < 0.5).sort((a, b) => beatWeight(a.n) - beatWeight(b.n)).slice(0, Math.max(1, Math.round(ns.length * pick(e, 0.15, 0.3, 0.42)))).map(({ n }) => n.id));
    const left = legato(ns.filter((n) => !cut.has(n.id)), e.src.len, BEAT, (n) => free(e, n));
    return repitch(left, (n, i) => (free(e, n) && i > 0 && Math.abs(n.p - left[i - 1].p) > 5 ? { aim: n.p, pull: 0.3 } : null), e, { step: 1.5 });
  } },
  { id: 'aria', way: 'sing', parts: ['count', 'time', 'hold', 'pitch'], min: 3, aim: '留住開頭，後面重新唱成一道弧線', run: (e) => {
    const head = Math.min(3, Math.ceil(e.src.notes.length / 3));
    const ns = e.src.notes.slice(0, head);
    const rest = e.src.notes.slice(head).filter((n) => !free(e, n));
    const slots: Leaf[] = [];
    const cells = [[1.5, 0.5, 1, 1], [2, 0.5, 0.5, 1], [1, 1, 1.5, 0.5], [1, 0.5, 0.5, 2]];
    let t = Math.ceil(end(ns[head - 1]) / 480) * 480;
    let cell = e.rng.pick(cells), k = 0;
    while (t < e.src.len - BEAT * 1.5) { const d = cell[k % 4] * BEAT; slots.push({ id: leafId(), s: t, d: Math.min(d, e.src.len - BEAT / 2 - t) - 30, p: 0, v: 0.66 + weight(t) * 0.1 }); t += d; if (++k % 4 === 0) cell = e.rng.pick(cells); }
    const mix = [...ns, ...slots.filter((s) => !rest.some((r) => s.s < end(r) && r.s < s.s + s.d)), ...rest].sort((a, b) => a.s - b.s);
    if (mix.length < head + 2) return null;
    const c0 = ns[head - 1].p, top = Math.max(...e.src.notes.map((n) => n.p)) + 2;
    const fresh = new Set(slots.map((s) => s.id));
    return repitch(mix, (n) => { if (!fresh.has(n.id)) return null; const x = (n.s - end(ns[head - 1])) / Math.max(1, e.src.len - end(ns[head - 1])); return { aim: x < 0.6 ? c0 + (top - c0) * (x / 0.6) : top - (top - c0 + 2) * ((x - 0.6) / 0.4), pull: 0.35 }; }, e, { step: 1.5 });
  } },
  // ── 更有舞步 ───────────────────────────────────────
  { id: 'early', way: 'dance', parts: ['time', 'hold'], aim: '正拍的音提早半拍進來', run: (e) => {
    const ns = [...e.src.notes];
    const on = ns.map((_, i) => i).filter((i) => i > 0 && free(e, ns[i]) && !bent(ns[i]) && ns[i].s % BEAT === 0 && ns[i].d >= 400 && ns[i].s - 480 > ns[i - 1].s + 100 && free(e, ns[i - 1]));
    if (!on.length) return null;
    const take = new Set(shuffle(on, e.rng).slice(0, pick(e, 1, 2, 4)));
    for (const i of take) { const a = ns[i - 1]; const s = ns[i].s - 480; if (end(a) > s - 30) ns[i - 1] = { ...a, d: Math.max(120, s - 30 - a.s) }; ns[i] = { ...ns[i], s, d: ns[i].d + 480 }; }
    return ns;
  } },
  { id: 'bounce', way: 'dance', parts: ['hold', 'touch'], aim: '音變短，拍子後面的音變重', run: (e) => e.src.notes.map((n) => (free(e, n) && !bent(n) ? { ...n, d: Math.max(90, Math.round(Math.min(n.d, BEAT) * pick(e, 0.62, 0.48, 0.36))), v: clamp(n.v + (n.s % BEAT ? 0.14 : -0.05), 0.35, 0.98) } : n)) },
  { id: 'stutter', way: 'dance', parts: ['count', 'hold', 'touch'], aim: '長音切成一步一步', run: (e) => {
    const long = e.src.notes.filter((n) => free(e, n) && !bent(n) && n.d >= 850);
    if (!long.length) return null;
    const take = new Set(shuffle(long, e.rng).slice(0, pick(e, 1, 2, 9)).map((n) => n.id));
    const pat = e.rng.pick([[0, 0.75], [0, 0.5, 0.75], [0, 0.75, 1.5], [0, 0.5, 1.25]]);
    return e.src.notes.flatMap((n) => {
      if (!take.has(n.id)) return [n];
      const at = pat.map((x) => x * BEAT).filter((x) => x < n.d - 100);
      return at.map((o, i) => ({ ...n, id: i ? leafId() : n.id, s: n.s + o, d: Math.round((((at[i + 1] ?? Math.min(n.d, o + BEAT)) - o)) * 0.7), v: clamp(n.v + (i ? -0.06 : 0.06), 0.35, 0.98) }));
    });
  } },
  { id: 'threes', way: 'dance', parts: ['time', 'hold'], min: 4, aim: '同一串音，改成三、三、二的步子', run: (e) => {
    if (e.hold.size) return null;
    const grid: number[] = []; for (let b = 0; b < e.src.len; b += BAR) for (const x of [0, 720, 1440, 1920, 2640, 3360]) if (b + x < e.src.len) grid.push(b + x);
    return onto(e.src.notes, grid, e.src.len, 0.72);
  } },
  // ── 飛得更高 ───────────────────────────────────────
  { id: 'peak', way: 'high', parts: ['pitch'], aim: '最高的地方再推上去', run: (e) => {
    const ns = e.src.notes, top = Math.max(...ns.map((n) => n.p)), at = ns.findIndex((n) => n.p === top), up = pick(e, 1, 2, 4), wide = pick(e, 1, 1, 3);
    const out = repitch(ns, (n, i) => { const k = Math.abs(i - at); return free(e, n) && k <= wide - (e.size === 1 ? 1 : 0) ? { aim: climb(e.g, n.s, n.p, Math.max(1, Math.round(up * (1 - k / (wide + 1))))), pull: 0.9 } : null; }, { ...e, hi: Math.max(e.hi, top + 9) }, { step: 0.6 });
    return out && Math.max(...out.map((n) => n.p)) > top ? out : null;
  } },
  { id: 'soar', way: 'high', parts: ['pitch'], min: 4, aim: '忽然跳上去，再一步一步走下來', run: (e) => {
    const ns = e.src.notes, cand = ns.map((_, i) => i).filter((i) => i >= 1 && i < ns.length - 2 && free(e, ns[i]) && ns[i].d >= 400);
    if (!cand.length) return null;
    const j = e.rng.pick(cand.filter((i) => i >= ns.length * 0.3).length ? cand.filter((i) => i >= ns.length * 0.3) : cand);
    const top = landing(e.g, ns[j].s, Math.max(ns[j - 1].p + pick(e, 5, 8, 12), Math.max(...ns.map((n) => n.p)) + 1));
    const tail = pick(e, 2, 4, 9);
    return repitch(ns, (n, i) => (i === j && free(e, n) ? { aim: top, pull: 3 } : i > j && i <= j + tail && free(e, n) ? { aim: Math.max(n.p, top - (i - j) * 2), pull: 0.4 } : null), { ...e, hi: Math.max(e.hi, top) }, { step: 0.8 });
  } },
  { id: 'climb', way: 'high', parts: ['pitch'], min: 4, aim: '一路往上，把最高點留到後面', run: (e) => {
    const ns = e.src.notes, [lo, hi] = rangeOf(ns);
    return repitch(ns, (n, i) => (i > pick(e, ns.length * 0.45, ns.length * 0.25, 0) && free(e, n) ? { aim: lo + 1 + (hi + 4 - lo) * Math.min(1, (n.s / (e.src.len * 0.72)) ** 1.2) - Math.max(0, n.s / e.src.len - 0.78) * 18, pull: 0.4 } : null), { ...e, hi: Math.max(e.hi, hi + 5) }, { step: 1.1 });
  } },
  // ── 安靜一點 ───────────────────────────────────────
  { id: 'bones', way: 'calm', parts: ['count'], min: 3, aim: '拿掉不必要的音，空白留在原地', run: (e) => thin(e, pick(e, 0.22, 0.42, 0.62), false) },
  { id: 'fewlong', way: 'calm', parts: ['count', 'hold', 'touch'], min: 4, aim: '剩下幾個長音，慢慢散開', run: (e) => thin(e, pick(e, 0.3, 0.5, 0.66), true)?.map((n) => (free(e, n) ? { ...n, v: clamp(n.v - 0.1, 0.3, 1) } : n)) ?? null },
  { id: 'soften', way: 'calm', parts: ['touch'], aim: '一樣的音，放輕，越後面越輕', run: (e) => e.src.notes.map((n) => (free(e, n) ? { ...n, v: Math.round(clamp(n.v * (0.86 - 0.22 * (n.s / e.src.len)) - pick(e, 0, 0.05, 0.1), 0.25, 1) * 100) / 100 } : n)) },
  { id: 'closer', way: 'calm', parts: ['pitch'], aim: '高低靠攏，像小聲說話', run: (e) => {
    const c = centerOf(e.src.notes), k = pick(e, 0.65, 0.45, 0.25);
    return repitch(e.src.notes, (n) => (free(e, n) && Math.abs(n.p - c) > 2 ? { aim: c + (n.p - c) * k, pull: 0.8 } : null), e, { step: 1.4 });
  } },
  // ── 更有懸念 ───────────────────────────────────────
  { id: 'unhome', way: 'hang', parts: ['pitch'], aim: '最後停在還沒說完的音', run: (e) => {
    const ns = e.src.notes, k = lastIdx(ns, pick(e, 1, 2, 3)), z = ns[ns.length - 1];
    if (!z || !free(e, z)) return null;
    const cur = pc(z.p), only = hanging(e.g, z.s).filter((x) => x !== cur);
    return repitch(ns, (n, i) => (i >= k && free(e, n) ? (i === ns.length - 1 ? { only, aim: n.p + (e.rng.next() < 0.6 ? 2 : -1), pull: 0.4 } : { aim: n.p, pull: 0.3 }) : null), e);
  } },
  { id: 'swallow', way: 'hang', parts: ['count'], min: 3, aim: '最後的話吞回去', run: (e) => { const k = pick(e, 1, 2, 3); const cut = e.src.notes.slice(-k); return cut.every((n) => free(e, n)) && e.src.notes.length > k + 1 ? e.src.notes.slice(0, -k) : null; } },
  { id: 'late', way: 'hang', parts: ['time', 'hold'], aim: '最後一個音晚一點才來', run: (e) => {
    const ns = e.src.notes, z = ns[ns.length - 1];
    const by = [480, 960, 1440].slice(0, e.size).reverse().find((x) => z && z.s + x <= e.src.len - 240);
    if (!z || !by || !free(e, z)) return null;
    return [...ns.slice(0, -1), { ...straight(z), s: z.s + by, d: Math.max(200, Math.min(z.d, e.src.len - z.s - by)) }];
  } },
  { id: 'lift', way: 'hang', parts: ['pitch'], min: 3, aim: '句尾往上飄，像在問', run: (e) => {
    const ns = e.src.notes, k = pick(e, 2, 3, 5), from = lastIdx(ns, k), base = ns[Math.max(0, from - 1)].p, z = ns[ns.length - 1];
    if (!free(e, z)) return null;
    return repitch(ns, (n, i) => (i >= from && free(e, n) ? { aim: base + (i - from + 1) * 2.2, pull: 0.8, ...(i === ns.length - 1 ? { only: [...hanging(e.g, z.s), ...coreAt(e.g, z.s).filter((x) => x !== pc(e.g.tonic))] } : {}) } : null), { ...e, hi: Math.max(e.hi, base + 12) });
  } },
  // ── 更有力量 ───────────────────────────────────────
  { id: 'punch', way: 'strong', parts: ['touch'], aim: '一樣的音，重的更重、輕的更輕', run: (e) => e.src.notes.map((n) => (free(e, n) ? { ...n, v: Math.round(clamp(n.v + (weight(n.s) >= 0.55 ? 0.12 + 0.05 * e.size : -0.06 * e.size), 0.35, 1) * 100) / 100 } : n)) },
  { id: 'hammer', way: 'strong', parts: ['count', 'hold', 'touch'], aim: '長音變成連續敲擊，越來越重', run: (e) => {
    const long = e.src.notes.filter((n) => free(e, n) && !bent(n) && n.d >= 850).sort((a, b) => b.d - a.d).slice(0, pick(e, 1, 2, 9));
    if (!long.length) return null;
    return e.src.notes.flatMap((n) => {
      if (!long.includes(n)) return [n];
      const k = Math.max(2, Math.min(6, Math.round(n.d / 480)));
      return Array.from({ length: k }, (_, i) => ({ ...n, id: i ? leafId() : n.id, s: n.s + i * 480, d: Math.min(400, n.s + n.d - n.s - i * 480), v: clamp(n.v - 0.06 + 0.08 * i, 0.4, 1) }));
    });
  } },
  { id: 'widen', way: 'strong', parts: ['pitch'], min: 3, aim: '每一步跨得更大', run: (e) => {
    const c = centerOf(e.src.notes), k = pick(e, 1.3, 1.6, 2.1);
    return repitch(e.src.notes, (n) => (free(e, n) && Math.abs(n.p - c) > 1 ? { aim: c + (n.p - c) * k, pull: 0.9 } : null), { ...e, lo: e.lo - 4, hi: e.hi + 4 }, { step: 0.45 });
  } },
  { id: 'run', way: 'strong', parts: ['count', 'hold'], min: 2, aim: '重音前面衝一小段上去', run: (e) => {
    const ns = e.src.notes, spots = ns.map((_, i) => i).filter((i) => i > 0 && weight(ns[i].s) >= 0.55 && ns[i].s - ns[i - 1].s >= 700 && free(e, ns[i - 1]) && !bent(ns[i - 1]));
    if (!spots.length) return null;
    const take = shuffle(spots, e.rng).slice(0, pick(e, 1, 2, 3)), out = [...ns];
    for (const i of take) {
      const z = ns[i], k = ns[i].s - ns[i - 1].s >= 940 ? 3 : 2, a = z.s - k * 160;
      out[i - 1] = { ...out[i - 1], d: Math.min(out[i - 1].d, a - out[i - 1].s - 20) };
      if (out[i - 1].d < 100) return null;
      for (let j = 0; j < k; j++) out.push({ id: leafId(), s: a + j * 160, d: 150, p: climb(e.g, a, z.p, j - k), v: 0.5 + j * 0.08 });
    }
    return out;
  } },
  // ── 換個說法 ───────────────────────────────────────
  { id: 'elsewhere', way: 'reword', parts: ['pitch'], min: 3, aim: '同樣的形狀，從別的高度說', run: (e) => {
    const by = e.rng.pick(pick(e, [1, -1], [2, -2, -3], [3, 4, -4])), ns = e.src.notes;
    return repitch(ns, (n, i) => (free(e, n) ? { aim: climb(e.g, n.s, n.p, by), pull: 0.55, ...(i ? { move: n.p - ns[i - 1].p, keep: 0.45 } : {}) } : null), { ...e, lo: e.lo - 3, hi: e.hi + 3 }, { step: 0.6 });
  } },
  { id: 'otherway', way: 'reword', parts: ['pitch'], min: 4, aim: '節奏一樣，後半往反方向走', run: (e) => {
    const ns = e.src.notes, from = Math.round(ns.length * pick(e, 0.7, 0.45, 0.2)), a = ns[Math.max(0, from - 1)].p;
    return repitch(ns, (n, i) => (i >= from && free(e, n) ? { aim: a - (n.p - a) * 0.8, pull: 0.45 } : null), e);
  } },
  { id: 'samewords', way: 'reword', parts: ['time', 'hold'], min: 4, aim: '音一個都沒換，換了說話的速度', run: (e) => {
    if (e.hold.size) return null;
    const gaps = e.src.notes.map((n, i) => next(e.src.notes, i, e.src.len) - n.s);
    const g2 = e.rng.next() < 0.5 ? [...gaps].reverse() : [...gaps.slice(Math.ceil(gaps.length / 2)), ...gaps.slice(0, Math.ceil(gaps.length / 2))];
    let t = e.src.notes[0].s;
    const out: Leaf[] = e.src.notes.map((n, i) => { const m = { ...straight(n), s: t, d: Math.max(120, Math.min(Math.round(g2[i] * 0.92), BEAT * 2)) }; t += g2[i]; return m; });
    return out.every((n) => end(n) <= e.src.len) ? out : null;
  } },
  { id: 'garland', way: 'reword', parts: ['count', 'hold'], min: 3, aim: '在骨幹之間多走幾步', run: (e) => {
    const ns = e.src.notes, out = [...ns], spots = ns.map((_, i) => i).filter((i) => i + 1 < ns.length && ns[i + 1].s - ns[i].s >= 900 && free(e, ns[i]) && !bent(ns[i]) && ns[i].d > 500);
    if (!spots.length) return null;
    for (const i of shuffle(spots, e.rng).slice(0, pick(e, 1, 2, 9))) {
      const a = ns[i], b = ns[i + 1], iv = b.p - a.p, s = b.s - 480;
      const p = Math.abs(iv) >= 3 && Math.abs(iv) <= 5 ? nearestBetween(e.g, s, a.p, b.p) : climb(e.g, s, b.p, iv >= 0 && Math.abs(iv) < 3 ? 1 : -1);
      if (p === b.p) continue;
      out[i] = { ...a, d: Math.min(a.d, s - a.s - 30) };
      out.push({ id: leafId(), s, d: 440, p, v: clamp(a.v - 0.12, 0.35, 1) });
    }
    return out;
  } },
  // ── 意外的突變 ─────────────────────────────────────
  { id: 'mirror', way: 'mutate', parts: ['pitch'], min: 3, aim: '照鏡子：上變下、下變上', run: (e) => {
    const ns = e.src.notes, a = ns[0].p, half = pick(e, 0.5, 0, 0);
    return repitch(ns, (n, i) => (free(e, n) && i >= ns.length * half && i > 0 ? { aim: 2 * a - n.p, pull: 0.8, move: -(n.p - ns[i - 1].p), keep: 0.5 } : null), { ...e, lo: Math.min(e.lo, 2 * a - rangeOf(ns)[1] - 2), hi: Math.max(e.hi, 2 * a - rangeOf(ns)[0] + 2) }, { step: 0.4, chord: 0.6 });
  } },
  { id: 'backwards', way: 'mutate', parts: ['pitch'], min: 4, aim: '同樣的節奏，音從最後一個倒著走', run: (e) => {
    const ns = e.src.notes, idx = ns.map((_, i) => i).filter((i) => free(e, ns[i])), use = e.size === 1 ? idx.slice(Math.floor(idx.length / 2)) : idx;
    const ps = use.map((i) => ns[i].p).reverse();
    return ns.map((n, i) => { const k = use.indexOf(i); return k < 0 || ps[k] === n.p ? n : { ...straight(n), p: ps[k] }; });
  } },
  { id: 'octaves', way: 'mutate', parts: ['pitch'], min: 3, aim: '幾個音換了樓層', run: (e) => {
    const ns = e.src.notes, idx = shuffle(ns.map((_, i) => i).filter((i) => i > 0 && free(e, ns[i])), e.rng).slice(0, pick(e, 1, 2, Math.ceil(ns.length / 2)));
    const c = centerOf(ns);
    return ns.map((n, i) => (idx.includes(i) ? { ...n, p: n.p + (n.p > c ? -12 : 12) } : n));
  } },
  { id: 'fives', way: 'mutate', parts: ['time', 'hold', 'touch'], min: 4, aim: '重音三格一組，跨過小節線', run: (e) => {
    if (e.hold.size) return null;
    const step = pick(e, 720, 720, 1200), grid: number[] = [];
    for (let t = 0; t < e.src.len - 200; t += step) { grid.push(t); if (step > 1000) grid.push(t + 480, t + 720); }
    return onto(e.src.notes, grid.sort((a, b) => a - b), e.src.len, 0.8)?.map((n) => ({ ...n, v: clamp(n.v + (n.s % (step * 2) === 0 ? 0.12 : -0.04), 0.35, 1) })) ?? null;
  } },
  { id: 'shadow', way: 'mutate', parts: ['count', 'hold'], min: 2, aim: '每個重音前面擦過一個旁邊的音', run: (e) => {
    const ns = e.src.notes, out = [...ns], spots = ns.map((_, i) => i).filter((i) => weight(ns[i].s) >= 0.5 && ns[i].s >= 200 && (i === 0 || ns[i].s - ns[i - 1].s >= 400));
    if (!spots.length) return null;
    for (const i of shuffle(spots, e.rng).slice(0, pick(e, 1, 3, 9))) {
      const s = ns[i].s - 160;
      if (i && end(ns[i - 1]) > s) { if (!free(e, ns[i - 1]) || bent(ns[i - 1])) continue; const k = out.findIndex((n) => n.id === ns[i - 1].id); out[k] = { ...out[k], d: Math.max(100, s - 20 - out[k].s) }; }
      out.push({ id: leafId(), s, d: 140, p: ns[i].p + (e.rng.next() < 0.75 ? -1 : 1), v: 0.45 });
    }
    return out;
  } },
  // ── 變成低音 ───────────────────────────────────────
  { id: 'roots', way: 'bass', parts: ['count', 'pitch', 'hold'], aim: '只踩重要的拍子，站在和弦的根上', run: (e) => {
    const keepN = thin(e, pick(e, 0.25, 0.45, 0.6), true) ?? e.src.notes, seen = new Set<number>();
    return keepN.map((n) => {
      const sp = spanAt(e.g, n.s), b = Math.floor(n.s / BAR), first = !seen.has(b); seen.add(b);
      const root = sp?.bass ?? pc(landing(e.g, n.s, n.p)), fifth = sp && sp.core.includes(pc(root + 7)) ? pc(root + 7) : root;
      const want = first || e.rng.next() < 0.45 ? root : fifth;
      return { ...straight(n), p: low(want, first ? 40 : 45), v: clamp(n.v + 0.05, 0.4, 1) };
    });
  } },
  { id: 'under', way: 'bass', parts: ['pitch'], aim: '同一句話，搬到地下室說', run: (e) => {
    const c = centerOf(e.src.notes), oct = Math.max(12, Math.round((c - 45) / 12) * 12);
    return repitch(e.src.notes, (n) => ({ aim: n.p - oct, pull: 0.7 }), { ...e, lo: 33, hi: 57 }, { step: 0.7, chord: 1.2 });
  } },
  { id: 'walk', way: 'bass', parts: ['count', 'time', 'hold', 'pitch'], aim: '一拍一步，走向下一個和弦', run: (e) => {
    const slots: Leaf[] = [];
    for (let t = 0; t < e.src.len; t += e.size === 1 ? BEAT * 2 : BEAT) slots.push({ id: leafId(), s: t, d: (e.size === 1 ? BEAT * 2 : BEAT) - 80, p: 0, v: 0.62 + weight(t) * 0.16 });
    const c = (t: number) => 44 + 5 * Math.sin((t / e.src.len) * Math.PI * (2 + e.rng.int(0, 2)));
    return repitch(slots, (n) => (n.s % BAR === 0 && spanAt(e.g, n.s)?.bass !== undefined ? { only: [spanAt(e.g, n.s)!.bass!], aim: c(n.s), pull: 0.2 } : { aim: c(n.s), pull: 0.2 }), { ...e, lo: 33, hi: 55 }, { step: 1.3, chord: 0.8 });
  } },
  { id: 'pulse', way: 'bass', parts: ['pitch', 'hold'], aim: '原本的節奏，全部踩在低處', run: (e) => e.src.notes.map((n, i) => { const root = spanAt(e.g, n.s)?.bass ?? pc(e.g.tonic); return { ...straight(n), p: low(root, 41) + (i % 4 === 3 && e.size > 1 ? 12 : 0), d: Math.round(Math.min(n.d, BEAT * 1.5) * 0.8) }; }) },
  // ── 換個結尾 ───────────────────────────────────────
  ...([['home', '回家：停在最穩的音', homeish], ['half', '停在半路，等下一句', (g: Ground, t: number) => here(g, t, [pc(g.tonic + 7), pc(g.tonic + 2)])], ['open', '停在有顏色的音上', (g: Ground, t: number) => here(g, t, [pc(g.tonic + 4), pc(g.tonic + 3), pc(g.tonic + 9)])]] as Array<[string, string, (g: Ground, t: number) => number[]]>).map(([id, aim, land]): Idea => ({
    id: `end-${id}`, way: 'ending', parts: ['pitch'], aim, min: 2, run: (e) => {
      const ns = e.src.notes, k = Math.min(ns.length - 1, pick(e, 1, 2, 4)), from = ns.length - k, z = ns[ns.length - 1];
      if (!free(e, z)) return null;
      const only = land(e.g, z.s), up = e.rng.next() < 0.4 ? 3 : -2;
      return repitch(ns, (n, i) => (i >= from && free(e, n) ? (i === ns.length - 1 ? { only, aim: n.p + (only.includes(pc(n.p)) ? up * 3 : 0), pull: 0.3 } : { aim: n.p + up, pull: 0.25 }) : null), e);
    },
  })),
  { id: 'end-long', way: 'ending', parts: ['hold'], aim: '最後一個音唱到底', run: (e) => { const z = e.src.notes[e.src.notes.length - 1]; const d = Math.min(e.src.len - z.s, z.d + BEAT * pick(e, 1, 2, 4)); return z && free(e, z) && !bent(z) && d > z.d + 200 ? [...e.src.notes.slice(0, -1), { ...z, d }] : null; } },
  { id: 'end-fall', way: 'ending', parts: ['count', 'hold', 'pitch'], aim: '一步一步走下樓梯再停', run: (e) => {
    const ns = e.src.notes, z = ns[ns.length - 1], room = Math.floor((e.src.len - z.s) / 480);
    if (!free(e, z) || room < 3) return null;
    const k = Math.min(room - 1, pick(e, 2, 3, 4)), last = z.s + k * 480;
    const add: Leaf[] = Array.from({ length: k }, (_, i) => ({ id: leafId(), s: z.s + (i + 1) * 480, d: i === k - 1 ? Math.min(BEAT * 1.5, e.src.len - last) : 450, p: 0, v: clamp(z.v - 0.04 * i, 0.4, 1) }));
    const all = [...ns.slice(0, -1), { ...straight(z), d: 450 }, ...add];
    return repitch(all, (n, i) => (add.includes(n) ? (i === all.length - 1 ? { only: homeish(e.g, last), aim: z.p - k * 2, pull: 0.3 } : { aim: z.p - (i - ns.length + 1) * 2, pull: 0.6 }) : null), { ...e, lo: e.lo - 5 });
  } },
];

function shuffle<T>(xs: T[], rng: Rng): T[] { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng.next() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function thin(e: Env, share: number, stretchOut: boolean): Leaf[] | null {
  const ns = e.src.notes, k = Math.min(ns.length - 2, Math.max(1, Math.round(ns.length * share)));
  if (k < 1) return null;
  const top = Math.max(...ns.map((n) => n.p));
  const cut = new Set(ns.map((n, i) => ({ n, v: beatWeight(n) + (i === 0 || i === ns.length - 1 ? 0.6 : 0) + (n.p === top ? 0.35 : 0) + e.rng.next() * 0.15 })).filter((x) => free(e, x.n)).sort((a, b) => a.v - b.v).slice(0, k).map((x) => x.n.id));
  const left = ns.filter((n) => !cut.has(n.id));
  return stretchOut ? legato(left, e.src.len, BEAT * 0.75, (n) => free(e, n)) : left;
}
const low = (want: number, around: number) => { let p = around; for (let k = 0; k < 12; k++) { if (pc(around - k) === want) { p = around - k; break; } if (pc(around + k) === want) { p = around + k; break; } } return p < 30 ? p + 12 : p; };
const nearestBetween = (g: Ground, t: number, a: number, b: number) => { const l = rungs(g, t, Math.min(a, b) + 1, Math.max(a, b) - 1); return l.length ? nearest(l, (a + b) / 2) : b; };
/** The same notes in the same order on another set of starting points, spread over the clip. */
function onto(ns: Leaf[], grid: number[], len: number, gate: number): Leaf[] | null {
  if (grid.length < ns.length || ns.some(bent)) return null;
  const span = Math.min(grid.length, Math.max(ns.length, Math.round(grid.length * Math.min(1, (end(ns[ns.length - 1]) + 400) / len))));
  const at = ns.map((_, i) => grid[Math.round((i * (span - 1)) / Math.max(1, ns.length - 1))]);
  if (new Set(at).size < at.length) return null;
  return ns.map((n, i) => { const gap = (at[i + 1] ?? Math.min(len, at[i] + Math.max(960, n.d))) - at[i]; return { ...n, s: at[i], d: Math.max(120, Math.round(Math.min(gap, BEAT * 1.5) * gate)) }; });
}

export interface Ask { way?: Way | null; size: Size; locks?: Locks; count?: number; seed: number; avoid?: string[] }
export interface Batch { shoots: Shoot[]; note?: string }

export function voiceRange(p: Phrase, lean: Lean, k?: Locks): { lo: number; hi: number } {
  if (k?.range) return k.range;
  const [lo, hi] = rangeOf(p.notes), c = (lo + hi) / 2, r = Math.max(lean.reach, (hi - lo) / 2 + 2);
  return { lo: Math.max(28, Math.round(Math.min(lo - 2, c - r))), hi: Math.min(100, Math.round(Math.max(hi + 2, c + r))) };
}

/** Grow up to `count` different shoots. Never returns a shoot that breaks a lock, repeats another, or changed nothing. */
export function evolve(src: Phrase, g: Ground, lean: Lean, ask: Ask): Batch {
  const count = clamp(ask.count ?? 6, 1, 8), locks = ask.locks ?? {}, no = forbidden(locks);
  if (!src.notes.length) return { shoots: [], note: '這裡還沒有音，先種下一兩個音再變。' };
  const rng = makeRng(ask.seed);
  const pool = IDEAS.filter((x) => !ask.way || x.way === ask.way);
  const can = pool.filter((x) => x.parts.every((p) => !no.has(p)) && src.notes.length >= (x.min ?? 1));
  if (!can.length) {
    const why = pool.some((x) => src.notes.length >= (x.min ?? 1));
    return { shoots: [], note: why && lockCount(locks) ? `「${lockWords(locks)}」都鎖住了，這個方向沒有可以動的地方。放開其中一個再試。` : '這幾個音太少，這個方向長不出來。換個方向，或先多種一兩個音。' };
  }
  // mixed batch: one idea from as many directions as possible, in a seeded order; one direction: its ideas in turn
  const byWay = new Map<Way, Idea[]>();
  for (const x of shuffle(can, rng)) byWay.set(x.way, [...(byWay.get(x.way) ?? []), x]);
  const lead: Way[] = ['reword', 'sing', 'dance', 'ending', 'high', 'calm', 'hang', 'mutate', 'strong', 'bass'];
  const ways = ask.way ? [ask.way] : [...lead.slice(0, 1), ...shuffle(lead.slice(1), rng)].filter((w) => byWay.has(w));
  const queue: Idea[] = [];
  for (let k = 0; k < 8; k++) for (const w of ways) { const l = byWay.get(w)!; if (k < l.length || ask.way || can.length < count) queue.push(l[k % l.length]); }
  const { lo, hi } = voiceRange(src, lean, locks);
  const hold = frozen(src, locks);
  const seen = new Set([signature(src), ...(ask.avoid ?? [])]);
  const out: Shoot[] = [];
  const quiet = new Set<string>();
  for (let i = 0; i < queue.length * 3 && out.length < count; i++) {
    const idea = queue[i % queue.length];
    const seed = (ask.seed + i * 104729) >>> 0;
    const touchOnly = idea.parts.length === 1 && idea.parts[0] === 'touch';
    if (touchOnly && quiet.has(idea.id)) continue;
    const e: Env = { src, g, lean, size: ask.size, rng: makeRng(seed), seed, hold, lo, hi };
    const ns = idea.run(e);
    if (!ns?.length) continue;
    const p = phrase(src.len, tidy(ns, src.len));
    if (problems(p).length || broken(src, p, locks).length) continue;
    const d = diff(src, p), sig = signature(p) + (touchOnly ? idea.id : '');
    if (seen.has(sig)) continue;
    if (d.kept.size === src.notes.length && !d.added.size && !d.held.size && !(touchOnly && d.touched.size)) continue;
    if (ask.size === 1 && d.share > 0.62 && src.notes.length > 3 && idea.way !== 'bass' && idea.parts.includes('pitch')) continue;
    seen.add(sig);
    if (touchOnly) quiet.add(idea.id);
    out.push({ id: leafId(), way: idea.way, idea: idea.id, phrase: p, seed, aim: idea.aim, said: tell(src, p, d), share: d.share });
  }
  const note = !out.length ? (lockCount(locks) ? `鎖住${lockWords(locks)}之後，這個方向這次長不出不一樣的東西。` : '這個方向這次長不出來，換一個試試。') : out.length < Math.min(4, count) ? `這次只長得出 ${out.length} 株真的不一樣的。` : undefined;
  return { shoots: out, note };
}
/** Same-voice overlaps created by an idea are trimmed; overlaps that were already there stay. */
function tidy(ns: Leaf[], len: number): Leaf[] {
  return ns.map((n) => (end(n) > len ? { ...n, d: len - n.s, ...(n.c ? { c: n.c.filter((x) => x.tickOffset <= len - n.s) } : {}) } : n)).filter((n) => n.d > 0 && n.s < len);
}
export const IDEA_COUNT = IDEAS.length;
export const ideasOf = (w: Way) => IDEAS.filter((x) => x.way === w).map((x) => x.id);
export { LOCK_NAMES };
