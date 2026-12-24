/**
 * What comes next. Growing never touches the phrase that is already there: it only writes in the new bars,
 * over the chords that really sound in those bars. Every direction starts from the phrase's own material —
 * its opening motif, its rhythm, its line — and differs in what it does with it and where it lands.
 */
import { makeRng, type Rng } from '@core/domain/rng';
import { climb, coreAt, landing, scaleAt, spanAt, weight, type Ground } from './harmony';
import { signature } from './locks';
import { BAR, BEAT, centerOf, clamp, end, leafId, pc, phrase, problems, rangeOf, withFreshIds, type Leaf, type Phrase } from './model';
import { critique, solve, type Slot } from './solve';
import { evolve, voiceRange, type Shoot, type Way } from './evolve';
import type { Lean } from './worlds';

export type Dir = 'again' | 'reword' | 'on' | 'answer' | 'turn' | 'rise' | 'settle' | 'unsaid' | 'return' | 'done';
export const DIRS: Array<{ id: Dir; name: string; hint: string }> = [
  { id: 'on', name: '繼續說', hint: '帶著開頭的動機往前走，停在半路' },
  { id: 'answer', name: '有人回答', hint: '開頭像原句，後半轉身，走回家' },
  { id: 'again', name: '再說一次', hint: '一樣的話，聽第二次會不一樣' },
  { id: 'reword', name: '換句話說', hint: '同樣的意思，換個高度或步伐' },
  { id: 'turn', name: '突然轉折', hint: '快變慢、低變高，忽然換一張臉' },
  { id: 'rise', name: '越說越激動', hint: '動機一次比一次高、一次比一次重' },
  { id: 'settle', name: '慢慢平靜', hint: '音變少、變長、往下沉' },
  { id: 'unsaid', name: '欲言又止', hint: '說到一半停下來，再試一次' },
  { id: 'return', name: '回到從前', hint: '最早的那句話回來了' },
  { id: 'done', name: '說完了', hint: '走回家，坐下來' },
];
export interface GrowAsk { dir?: Dir | null; bars: number; seed: number; count?: number; /** An earlier phrase to come back to (回到從前). */ past?: Phrase | null; /** Silence before the new line starts, in beats. */ wait?: number }

/** The ground as heard from `off` onward. */
export function shifted(g: Ground, off: number): Ground {
  if (!g.spans.length) return g;
  const o = ((off % g.len) + g.len) % g.len;
  const spans = [...g.spans, ...g.spans.map((s) => ({ ...s, a: s.a + g.len, b: s.b + g.len }))].map((s) => ({ ...s, a: Math.max(0, s.a - o), b: Math.min(g.len, s.b - o) })).filter((s) => s.b > s.a);
  return { ...g, spans };
}

/** A new note that still knows which pitch it would like and how it relates to the one before. */
interface Bud extends Leaf { aim: number; pull: number; move?: number; keep?: number; only?: number[]; exact?: boolean }
interface Env { src: Phrase; g: Ground; lean: Lean; len: number; rng: Rng; seed: number; past: Phrase; lo: number; hi: number }
interface Idea { id: string; dir: Dir; aim: string; run: (e: Env) => Bud[] | Phrase | null }

const bud = (n: Leaf, s: number, aim = n.p, pull = 0.5): Bud => ({ ...n, id: leafId(), s, aim, pull });
/** The opening motif: what sounds before the first real gap or the end of the first bar, at least two notes. */
export function motif(p: Phrase): { notes: Leaf[]; len: number } {
  const ns = p.notes;
  if (!ns.length) return { notes: [], len: BAR };
  const lim = Math.min(BAR, p.len);
  let k = ns.findIndex((n, i) => i >= 2 && (n.s >= lim || n.s - end(ns[i - 1]) > 500));
  if (k < 0) k = ns.length;
  const notes = ns.slice(0, Math.max(2, Math.min(k, 6)));
  const last = notes[notes.length - 1];
  return { notes, len: Math.max(BEAT * 2, Math.ceil((last.s + Math.min(last.d, BEAT)) / (BEAT * 2)) * BEAT * 2) };
}
/** Source notes tiled over the new bars. */
function tiled(e: Env): Array<{ n: Leaf; s: number; k: number; i: number }> {
  const out: Array<{ n: Leaf; s: number; k: number; i: number }> = [];
  for (let k = 0; k * e.src.len < e.len; k++) e.src.notes.forEach((n, i) => { const s = n.s + k * e.src.len; if (s < e.len) out.push({ n, s, k, i }); });
  return out;
}
const homePcs = (g: Ground, t: number) => { const core = coreAt(g, t), T = pc(g.tonic); return !core.length || core.includes(T) ? [T] : core.includes(pc(T + 4)) ? [pc(T + 4)] : core.includes(pc(T + 3)) ? [pc(T + 3)] : core.includes(pc(T + 7)) ? [pc(T + 7)] : core; };
const halfPcs = (g: Ground, t: number) => { const c = coreAt(g, t), w = [7, 2, 11].map((x) => pc(g.tonic + x)); const l = w.filter((x) => c.includes(x)), sc = scaleAt(g, t), m = w.filter((x) => sc.includes(x)); return l.length ? l : m.length ? m : sc; };
const airPcs = (g: Ground) => { const l = [2, 9, 11, 5, 1].map((x) => pc(g.tonic + x)).filter((x) => g.scale.includes(x)); return l.length ? l : g.scale; };
/** Where a phrase of this length wants to sit down: the first or third beat of its last bar. */
const seat = (len: number) => (len >= BAR * 2 ? len - BAR : Math.max(BEAT, len - BEAT * 2));
/** Cut whatever comes after the landing and hold a last note there. */
function land(bs: Bud[], e: Env, only: number[], aim: number, at = seat(e.len), hold?: number): Bud[] {
  const before = bs.filter((b) => b.s < at - 100).map((b) => (end(b) > at - 30 ? { ...b, d: Math.max(120, at - 30 - b.s) } : b));
  const d = Math.min(e.len - at, hold ?? Math.max(BEAT * 1.4, e.len - at - Math.max(BEAT * 0.75, e.lean.breath * BEAT * 0.8)));
  return [...before, { id: leafId(), s: at, d: Math.round(d), p: aim, v: 0.72, aim, pull: 0.3, only }];
}
const last = (e: Env) => e.src.notes[e.src.notes.length - 1];

const IDEAS: Idea[] = [
  { id: 'copy', dir: 'again', aim: '一個音都不改，再說一次', run: (e) => tiled(e).map(({ n, s }) => ({ ...bud(n, s), exact: true })) },
  { id: 'echo', dir: 'again', aim: '只重複開頭那一小句，輕一點，像回音', run: (e) => { const m = motif(e.src), out: Bud[] = []; for (let k = 0, t = 0; t + m.len <= e.len && k < 2; k++, t += Math.max(m.len, BAR)) m.notes.forEach((n) => out.push({ ...bud(n, t + n.s), exact: true, v: clamp(n.v - 0.12 - 0.1 * k, 0.3, 1) })); return out; } },
  { id: 'tail', dir: 'again', aim: '前面一樣，只有最後幾個音走去別的地方', run: (e) => { const t = tiled(e), k = Math.min(3, Math.ceil(e.src.notes.length / 3)); return t.map(({ n, s }, i) => (i >= t.length - k ? { ...bud(n, s, n.p + (e.rng.next() < 0.5 ? 3 : -3), 0.35), ...(i === t.length - 1 ? { only: halfPcs(e.g, s) } : {}) } : { ...bud(n, s), exact: true })); } },

  ...([['reword', '同一個形狀，從別的高度說'], ['sing', '同一句話，唱得更連'], ['dance', '同一句話，換成跳的'], ['mutate', '同一句話，照著鏡子說']] as Array<[Way, string]>).map(([way, aim]): Idea => ({
    id: `as-${way}`, dir: 'reword', aim, run: (e) => {
      const base = phrase(e.len, tiled(e).map(({ n, s }) => ({ ...n, id: leafId(), s, d: Math.min(n.d, e.len - s) })));
      return evolve(base, e.g, e.lean, { way, size: way === 'mutate' ? 3 : 2, seed: e.seed, count: 1 }).shoots[0]?.phrase ?? null;
    },
  })),

  { id: 'steps', dir: 'on', aim: '開頭的動機，一次往上一階，再停在半路', run: (e) => sequence(e, e.rng.pick([1, 2]), halfPcs) },
  { id: 'stairs', dir: 'on', aim: '開頭的動機，一次往下一階，再停在半路', run: (e) => sequence(e, -e.rng.pick([1, 2]), halfPcs) },
  { id: 'spin', dir: 'on', aim: '抓住最後兩三個音，繞著往前走', run: (e) => {
    const t = e.src.notes.slice(-3), t0 = t[0].s, unit = Math.max(BEAT, Math.ceil((end(t[t.length - 1]) - t0) / BEAT) * BEAT), u = Math.min(unit, BEAT * 2), out: Bud[] = [];
    const up = t[t.length - 1].p >= t[0].p ? 1 : -1;
    for (let k = 0; k * u < e.len; k++) for (const n of t) { const s = k * u + n.s - t0; if (n.s - t0 < u && s < e.len) out.push({ ...bud(n, s, climb(e.g, s, n.p, up * (k + 1)), 0.4), d: Math.min(n.d, u - (n.s - t0)) - 20, move: n === t[0] ? undefined : n.p - t[t.indexOf(n) - 1].p, keep: 0.4 }); }
    const at = e.len >= BAR * 2 ? e.len - BEAT * 2 : e.len - BEAT * 1.5;
    return land(out, e, halfPcs(e.g, at), last(e).p + up * 3, at);
  } },
  { id: 'flow', dir: 'on', aim: '沿用原句的節奏，順著最後的方向一直走', run: (e) => {
    const t = tiled(e), a = last(e).p, dir = a >= centerOf(e.src.notes) ? -1 : 1, amp = 6;
    return land(t.map(({ n, s }) => bud(n, s, a + dir * amp * Math.sin((s / e.len) * Math.PI * 0.8), 0.3)), e, halfPcs(e.g, e.len - BEAT * 2), a + dir * 3, Math.max(BEAT, e.len - BEAT * 2));
  } },

  { id: 'period', dir: 'answer', aim: '開頭和原句一樣，後半轉身，走回家', run: (e) => {
    const t = tiled(e), turn = Math.min(e.len, e.src.len) * 0.5, m = seat(e.len);
    const T = landing(e.g, m, centerOf(e.src.notes) - 1, homePcs(e.g, m));
    return land(t.map(({ n, s, i }) => (s < turn ? { ...bud(n, s, n.p, 1.4), move: i ? n.p - e.src.notes[i - 1].p : undefined, keep: 0.4 } : bud(n, s, T + (n.p - T) * Math.max(0, 1 - (s - turn) / Math.max(1, m - turn)) + 1, 0.4))), e, homePcs(e.g, m), T, m);
  } },
  { id: 'opposite', dir: 'answer', aim: '他往上，我往下；最後停在家', run: (e) => {
    const t = tiled(e), c = centerOf(e.src.notes), m = seat(e.len);
    return land(t.map(({ n, s, i }) => ({ ...bud(n, s, 2 * c - n.p, 0.45), move: i ? -(n.p - e.src.notes[i - 1].p) : undefined, keep: 0.4 })), e, homePcs(e.g, m), landing(e.g, m, c, homePcs(e.g, m)), m);
  } },
  { id: 'wait', dir: 'answer', aim: '先安靜一下，再短短回一句', run: (e) => {
    const m = motif(e.src), off = e.len >= BAR * 2 ? BEAT * 2 : BEAT, out: Bud[] = [];
    m.notes.slice(0, 4).forEach((n, i) => { const s = off + n.s - m.notes[0].s; if (s < e.len - BEAT) out.push({ ...bud(n, s, n.p - i * 1.5, 0.5) }); });
    if (!out.length) return null;
    const at = Math.min(e.len - BEAT, Math.ceil((out[out.length - 1].s + 400) / BEAT) * BEAT);
    return land(out, e, homePcs(e.g, at), centerOf(e.src.notes) - 2, at, BEAT * 1.75);
  } },

  { id: 'flip', dir: 'turn', aim: '原本走得慢就跑起來，原本密就拉成長音', run: (e) => {
    const slow = e.src.notes.reduce((a, n) => a + n.d, 0) / e.src.notes.length > 820, c = centerOf(e.src.notes) + (e.rng.next() < 0.7 ? 5 : -5), out: Bud[] = [];
    const cells = slow ? [[0, 0.5, 1, 1.5, 2, 2.5, 3], [0.5, 1, 1.5, 2, 3, 3.5], [0, 0.5, 1.5, 2, 2.5, 3.5]] : [[0, 2.5], [0.5, 2], [0, 1.5, 3]];
    const cell = e.rng.pick(cells);
    for (let b = 0; b * BAR < e.len; b++) cell.forEach((x, i) => { const s = b * BAR + x * BEAT, nx = (cell[i + 1] ?? (b * BAR + BAR < e.len ? 4 + cell[0] : 3.75)) * BEAT; if (s < e.len) out.push({ id: leafId(), s, d: Math.max(200, Math.round((nx - x * BEAT) * 0.92)), p: 0, v: 0.68 + weight(s) * 0.14, aim: c + 4 * Math.sin((s / e.len) * Math.PI * (slow ? 2 : 1)) * (b % 2 ? -1 : 1), pull: 0.3 }); });
    return out;
  } },
  { id: 'window', dir: 'turn', aim: '空一下，從高處落下來', run: (e) => {
    const top = Math.min(e.hi, Math.max(...e.src.notes.map((n) => n.p)) + 4), t = tiled(e).map((x) => ({ ...x, s: x.s + 480 })).filter((x) => x.s < e.len - 200);
    return t.map(({ n, s }) => ({ ...bud(n, s, top - 10 * (s / e.len), 0.45), d: Math.min(n.d, e.len - s) }));
  } },

  { id: 'ladder', dir: 'rise', aim: '同一個動機，一次比一次高、一次比一次重', run: (e) => {
    const m = motif(e.src), out: Bud[] = [], reps = Math.ceil(e.len / m.len);
    for (let k = 0; k < reps; k++) m.notes.forEach((n, i) => { const s = k * m.len + n.s; if (s < e.len) out.push({ ...bud(n, s, climb(e.g, s, n.p, 2 * (k + 1) - 1), 0.6), d: Math.min(n.d, e.len - s), v: clamp(n.v - 0.04 + 0.28 * (s / e.len), 0.3, 0.98), move: i ? n.p - m.notes[i - 1].p : undefined, keep: 0.5 }); });
    return out;
  } },
  { id: 'shorter', dir: 'rise', aim: '話越說越短，越追越快', run: (e) => {
    const m = motif(e.src), out: Bud[] = [], units = [m.len, m.len, m.len / 2, m.len / 2, m.len / 2, m.len / 2, m.len / 4, m.len / 4, m.len / 4, m.len / 4];
    let t = 0, k = 0;
    while (t < e.len - 200) { const u = Math.max(BEAT / 2, units[Math.min(k, units.length - 1)]); m.notes.filter((n) => n.s - m.notes[0].s < u - 100).forEach((n) => { const s = t + n.s - m.notes[0].s; if (s < e.len) out.push({ ...bud(n, s, n.p + 1.6 * k, 0.45), d: Math.min(n.d, t + u - s - 20, e.len - s), v: clamp(0.62 + 0.34 * (s / e.len), 0.3, 0.98) }); }); t += u; k++; }
    return out;
  } },

  { id: 'dusk', dir: 'settle', aim: '同樣的動機，慢一倍，往下沉', run: (e) => {
    const m = motif(e.src), out: Bud[] = [];
    m.notes.forEach((n, i) => { const s = n.s * 2; if (s < e.len - BEAT) out.push({ ...bud(n, s, n.p - 2 - i, 0.5), d: Math.min(n.d * 2, e.len - s), v: clamp(n.v - 0.08 - 0.22 * (s / e.len), 0.25, 1) }); });
    return out.length ? out : null;
  } },
  { id: 'dim', dir: 'settle', aim: '原句只剩下骨頭，越來越輕', run: (e) => tiled(e).filter(({ n, s }) => weight(s) >= 0.55 || n.d >= BEAT).map(({ n, s }) => ({ ...bud(n, s, n.p - 5 * (s / e.len), 0.45), d: Math.min(Math.round(n.d * 1.5), e.len - s), v: clamp(n.v * (1 - 0.45 * (s / e.len)), 0.25, 1) })) },

  { id: 'half', dir: 'unsaid', aim: '開頭又說了一次，說到一半就停了', run: (e) => { const m = motif(e.src), k = Math.max(1, m.notes.length - 1); return m.notes.slice(0, k).map((n, i) => ({ ...bud(n, n.s, n.p, 1.2), ...(i === k - 1 ? { only: airPcs(e.g), d: Math.min(n.d, BEAT), pull: 0.3 } : {}) })); } },
  { id: 'twice', dir: 'unsaid', aim: '試一次，停住；再試一次，還是沒說完', run: (e) => {
    const m = motif(e.src).notes.slice(0, 3), t0 = m[0].s, gap = Math.max(BEAT * 2, e.len / 2), out: Bud[] = [];
    [0, 1].forEach((k) => m.slice(0, 3 - (e.len < BAR * 2 ? k : 0)).forEach((n, i, a) => { const s = k * gap + n.s - t0 + (k ? 480 : 0); if (s < e.len - 200) out.push({ ...bud(n, s, n.p + k * 2, 0.7), d: Math.min(n.d, e.len - s), v: clamp(n.v - 0.08 * k, 0.3, 1), ...(k && i === a.length - 1 ? { only: airPcs(e.g) } : {}) }); }));
    return out;
  } },
  { id: 'silence', dir: 'unsaid', aim: '安靜很久，只問了一聲', run: (e) => { const n = last(e), s = Math.max(BEAT, e.len - BEAT * 2.5); return [{ ...bud(n, s, n.p, 0.5), d: 420, v: 0.55 }, { ...bud(n, s + 480, n.p + 4, 0.5), d: BEAT * 1.4, v: 0.6, only: airPcs(e.g) }]; } },

  { id: 'home-again', dir: 'return', aim: '最早的那句話，一個音都沒變', run: (e) => fromPast(e).map((b) => ({ ...b, exact: true })) },
  { id: 'older', dir: 'return', aim: '最早的那句話回來了，這次走回家', run: (e) => { const m = seat(e.len), f = fromPast(e); return land(f.map((b) => ({ ...b, exact: b.s < m * 0.6 })), e, homePcs(e.g, m), centerOf(e.past.notes) - 1, m); } },
  { id: 'memory', dir: 'return', aim: '只想起開頭，輕輕地', run: (e) => { const m = motif(e.past); return m.notes.map((n) => ({ ...bud(n, n.s), exact: true, v: clamp(n.v - 0.14, 0.3, 1) })); } },

  { id: 'walkhome', dir: 'done', aim: '一步一步走下來，坐在家裡', run: (e) => {
    const m = seat(e.len), a = last(e).p, T = landing(e.g, m, Math.min(a, centerOf(e.src.notes)) - 2, homePcs(e.g, m));
    return land(tiled(e).filter(({ s }) => s < m).map(({ n, s }) => bud(n, s, a + (T + 1 - a) * (s / m) + 2.5 * Math.sin((s / m) * Math.PI), 0.45)), e, homePcs(e.g, m), T, m);
  } },
  { id: 'signoff', dir: 'done', aim: '三個音，簽個名', run: (e) => { const m = e.len >= BAR * 2 ? BAR : BEAT * 2, T = landing(e.g, m, centerOf(e.src.notes) - 2, homePcs(e.g, m)), out: Bud[] = [[-2, 4], [-1, 2]].map(([b, up]) => ({ id: leafId(), s: m + b * BEAT, d: BEAT - 60, p: 0, v: 0.64, aim: T + up, pull: 0.8 })); return land(out, e, homePcs(e.g, m), T, m, BEAT * 2.75); } },
  { id: 'up-home', dir: 'done', aim: '往上走到家的樓上，亮著收尾', run: (e) => {
    const m = seat(e.len), T = landing(e.g, m, Math.max(...e.src.notes.map((n) => n.p)) + 2, homePcs(e.g, m));
    return land(tiled(e).filter(({ s }) => s < m).map(({ n, s }) => bud(n, s, n.p + (T - 2 - n.p) * (s / m) ** 1.3, 0.45)), e, homePcs(e.g, m), T, m);
  } },
  { id: 'notquite', dir: 'done', aim: '停下來了，但不把話說滿', run: (e) => { const m = seat(e.len), c = coreAt(e.g, m), t3 = [4, 9, 3].map((x) => pc(e.g.tonic + x)).filter((x) => !c.length || c.includes(x)); return land(tiled(e).filter(({ s }) => s < m).map(({ n, s }) => ({ ...bud(n, s, n.p - 2 * (s / m), 0.5), v: clamp(n.v - 0.1 * (s / m), 0.3, 1) })), e, t3.length ? t3 : c, centerOf(e.src.notes), m); } },
];

/** The motif again and again, each time `by` steps further; the last time it goes to a landing. */
function sequence(e: Env, by: number, where: (g: Ground, t: number) => number[]): Bud[] {
  const m = motif(e.src), out: Bud[] = [];
  for (let k = 0; k * m.len < e.len; k++) m.notes.forEach((n, i) => { const s = k * m.len + n.s; if (s < e.len) out.push({ ...bud(n, s, climb(e.g, s, n.p, by * (k + 1)), 0.6), d: Math.min(n.d, e.len - s), move: i ? n.p - m.notes[i - 1].p : undefined, keep: 0.7 }); });
  const at = e.len >= BAR * 2 ? e.len - BEAT * 2 : e.len - BEAT;
  return land(out, e, where(e.g, at), climb(e.g, at, m.notes[m.notes.length - 1].p, by * Math.ceil(e.len / m.len)), at);
}
function fromPast(e: Env): Bud[] { const out: Bud[] = []; for (let k = 0; k * e.past.len < e.len; k++) for (const n of e.past.notes) { const s = n.s + k * e.past.len; if (s < e.len) out.push({ ...bud(n, s), d: Math.min(n.d, e.len - s) }); } return out; }

function settleNotes(bs: Bud[], e: Env): Leaf[] | null {
  const list = [...bs].sort((a, b) => a.s - b.s), prev = last(e);
  const head: Slot[] = prev ? [{ s: 0, d: 240, fixed: prev.p }] : [];
  const slots: Slot[] = list.map((b, i) => (b.exact || b.c?.length ? { s: b.s, d: b.d, fixed: b.p } : { s: b.s, d: b.d, aim: b.aim, pull: b.pull, only: b.only, ...(b.move !== undefined && i ? { move: b.move, keep: b.keep } : {}) }));
  let best: number[] | null = null, bc = Infinity;
  for (let k = 0; k < 5; k++) {
    const r = solve([...head, ...slots], e.g, { lo: e.lo, hi: e.hi, seed: e.seed + k * 6151, taste: { step: e.lean.step, chord: e.lean.chord } });
    if (!r) return null;
    const c = critique(list.map((n, i) => ({ s: n.s, d: n.d, p: r[i + head.length] })), e.g);
    if (c < bc) { bc = c; best = r; }
  }
  return list.map((b, i) => { const { aim: _a, pull: _p, move: _m, keep: _k, only: _o, exact: _e, ...n } = b; return { ...n, d: Math.max(60, Math.round(Math.min(n.d, e.len - n.s))), s: Math.round(n.s), p: best![i + head.length], v: Math.round(n.v * 100) / 100 }; });
}

export function whereItStops(p: Phrase, g: Ground, from = 0): '回到家' | '停在半路' | '懸著' | '留白' {
  const n = p.notes.filter((x) => x.s >= from).pop();
  if (!n || p.len - end(n) > BAR * 0.8) return '留白';
  const k = pc(n.p), T = pc(g.tonic);
  if (k === T) return '回到家';
  return k === pc(T + 7) || k === pc(T + 2) ? '停在半路' : '懸著';
}
function tellGrowth(src: Phrase, whole: Phrase, g: Ground): string {
  const fresh = whole.notes.filter((n) => n.s >= src.len).map((n) => ({ ...n, s: n.s - src.len }));
  let same = 0;
  for (const [i, n] of fresh.entries()) { const o = src.notes[i]; if (o && Math.abs(o.s - n.s) < 30 && o.p === n.p) same++; else break; }
  const bars = (whole.len - src.len) / BAR;
  const w = [`接了 ${Number.isInteger(bars) ? bars : bars.toFixed(2)} 小節、${fresh.length} 個音`];
  if (same === src.notes.length && same === fresh.length) w.push('和原句完全一樣'); else if (same >= 2) w.push(`開頭 ${same} 個音和原句一樣`);
  const where = whereItStops(whole, g, src.len), tail = whole.notes[whole.notes.length - 1], c = coreAt(g, tail.s);
  // a chord that has not come home yet cannot give a home note: say so instead of pretending
  w.push(where !== '回到家' && c.length && !c.includes(pc(g.tonic)) && spanAt(g, tail.s)?.label ? `落在 ${spanAt(g, tail.s)!.label} 上，和弦還沒回家` : where);
  return w.join('，');
}

export function grow(src: Phrase, g: Ground, lean: Lean, ask: GrowAsk): { shoots: Shoot[]; note?: string } {
  if (!src.notes.length) return { shoots: [], note: '前面還沒有話，先種下第一句。' };
  const len = Math.max(BEAT, Math.round(ask.bars * BAR)), count = clamp(ask.count ?? 6, 1, 8), gg = shifted(g, src.len);
  const rng = makeRng(ask.seed);
  const mixed: string[] = ['steps', 'period', 'as-reword', 'flip', 'walkhome', 'twice', 'copy', 'ladder', 'opposite'];
  const pool = ask.dir ? IDEAS.filter((x) => x.dir === ask.dir) : mixed.map((id) => IDEAS.find((x) => x.id === id)).filter((x): x is Idea => !!x);
  const { lo, hi } = voiceRange(src, lean);
  const seen = new Set<string>(), used = new Set<string>(), out: Shoot[] = [];
  for (let i = 0; i < pool.length * 4 && out.length < count; i++) {
    const idea = pool[i % pool.length], seed = (ask.seed + i * 15485863) >>> 0;
    const past = ask.past?.notes.length ? ask.past : src;
    const [pl, ph] = rangeOf(past.notes);
    const e: Env = { src, g: gg, lean, len, rng: makeRng(seed ^ rng.int(0, 1 << 20)), seed, past, lo: Math.min(lo, pl), hi: Math.max(hi, ph) };
    const r = idea.run(e);
    const raw = !r ? null : Array.isArray(r) ? settleNotes(r.filter((b) => b.s >= 0 && b.s < len && b.d > 0), e) : r.notes;
    if (!raw?.length) continue;
    const wait = (ask.wait ?? 0) * BEAT;
    const fresh = withFreshIds(raw).map((n) => ({ ...n, s: n.s + src.len + wait })).filter((n) => n.s < src.len + len).map((n) => cut(n, src.len + len));
    const whole = phrase(src.len + len, [...src.notes, ...fresh]);
    const sig = signature(phrase(len, fresh)) + (fresh[0]?.p ?? '');
    if (problems(whole).length || seen.has(sig) || !fresh.length) continue;
    // same idea again only when it is really another line
    if (used.has(idea.id) && (ask.dir === 'again' || idea.id === 'copy' || idea.id === 'home-again')) continue;
    seen.add(sig); used.add(idea.id);
    out.push({ id: leafId(), way: idea.dir, idea: idea.id, phrase: whole, seed, aim: idea.aim, said: tellGrowth(src, whole, g), share: fresh.length / whole.notes.length });
  }
  return { shoots: out, note: out.length < 3 ? `這個方向這次只長得出 ${out.length} 種。` : undefined };
}
const cut = (n: Leaf, to: number): Leaf => (end(n) > to ? { ...n, d: to - n.s, ...(n.c ? { c: n.c.filter((x) => x.tickOffset <= to - n.s) } : {}) } : n);
export const growIdeas = (d: Dir) => IDEAS.filter((x) => x.dir === d).map((x) => x.id);

// ── a whole journey from one phrase ────────────────────────────────────

export interface Part { name: string; how: string; phrase: Phrase }
export type FormId = 'aaba' | 'aba' | 'story';
export const FORMS: Array<{ id: FormId; name: string; plan: string; hint: string }> = [
  { id: 'aaba', name: 'A A′ B A″', plan: 'A A′ B A″', hint: '說一次、換句話說、岔出去、回來說完' },
  { id: 'aba', name: 'A B A 結尾', plan: 'A B A 尾', hint: '出門、回家、關門' },
  { id: 'story', name: 'A 問 答 尾', plan: 'A 續 答 尾', hint: '一路往前走，最後才回家' },
];
/** Four parts, each as long as the phrase. Part one is the phrase itself, untouched; every later part is grown over the chords that sound there. */
export function journeyParts(src: Phrase, g: Ground, lean: Lean, form: FormId, seed: number): Part[] {
  const L = src.len, bars = L / BAR;
  const take = (off: number, dir: Dir, ids: string[], k: number): Phrase => {
    const all = grow(src, shifted(g, off - L), lean, { dir, bars, seed: seed + k * 9973, count: 6, past: src }).shoots;
    const s = all.find((x) => ids.includes(x.idea)) ?? all[0];
    return s ? phrase(L, s.phrase.notes.filter((n) => n.s >= L).map((n) => ({ ...n, s: n.s - L }))) : { len: L, notes: withFreshIds(src.notes) };
  };
  // say "home" only when the last note really is home on the chord sounding there
  const home = (q: Phrase, off: number) => (whereItStops(q, shifted(g, off)) === '回到家' ? '走回家' : '停在最後的和弦上');
  const back = form === 'aaba' ? take(L * 3, 'return', ['older'], 3) : src, tail = form === 'story' ? take(L * 3, 'answer', ['period'], 3) : src;
  const A: Part = { name: 'A', how: '原句', phrase: src };
  if (form === 'aaba') return [A, { name: 'A′', how: '同一句，尾巴停在半路', phrase: take(L, 'again', ['tail'], 1) }, { name: 'B', how: '換一張臉', phrase: take(L * 2, 'turn', ['flip', 'window'], 2) }, { name: 'A″', how: `回到原句，${home(back, L * 3)}`, phrase: back }];
  if (form === 'aba') return [A, { name: 'B', how: '換一張臉', phrase: take(L, 'turn', ['flip'], 1) }, { name: 'A', how: '原句回來', phrase: { len: L, notes: withFreshIds(src.notes) } }, { name: '尾', how: '說完了', phrase: take(L * 3, 'done', ['walkhome'], 3) }];
  return [A, { name: '續', how: '帶著動機往前走', phrase: take(L, 'on', ['steps', 'stairs'], 1) }, { name: '答', how: '越說越激動', phrase: take(L * 2, 'rise', ['ladder'], 2) }, { name: '尾', how: home(tail, L * 3), phrase: tail }];
}
export { spanAt };
