/** GROOVE LOCK: seven ways for a bass to live with a drum kit. Each mode is a rule about where notes may start, not a degree of "tightness". */
import { BAR, BEAT, mod, weight } from '@kit/theory';
import type { Hit, Note } from '@kit/types';
import type { LockMode } from '@kit/profile';
import { bars, beats, clock, commit, compose, distinct, E8, grid, harmFor, harms, mine, pulse, S16, slotsOf, take, taste, touch, unclock, type Draft, type Line, type Slot, type Taste } from './core';
import type { Ask, Take } from './types';

export const LOCKS: Array<{ id: LockMode | 'hybrid'; name: string; how: string }> = [
  { id: 'together', name: '一起踩', how: '低音跟大鼓落在同一個點。' }, { id: 'conversation', name: '輪流說話', how: '鼓打完，低音才開口。' }, { id: 'syncopation', name: '踩在縫裡', how: '重心放在拍子跟拍子中間。' }, { id: 'anchor', name: '穩住', how: '低音走固定的步子，讓鼓去變化。' },
  { id: 'floating', name: '漂著', how: '低音拉長音，律動交給鼓。' }, { id: 'independent', name: '各走各的', how: '低音有自己的循環長度，跟鼓錯開又會合。' }, { id: 'hybrid', name: '分段換', how: '每一段換一種合作方式。' },
];
/** An onset: written time, length in ticks (default: up to the next), and its exact distance from the grid when it follows a drum. */
export interface On { t: number; d?: number; lean?: number; v?: number; dead?: boolean; hold?: number }
/** The kit seen in written time, with a plain backbeat when there are no drums. */
export function kit(a: Line, b: number): { K: On[]; S: On[] } {
  const { ground: g } = a, step = pulse(g), z = beats(g.drums), read = (xs: number[]): On[] => { const out: On[] = []; for (const x of xs) { if (x < b * BAR - 60 || x >= (b + 1) * BAR - 60) continue; const t = grid(unclock(x, g.feel), step); if (out.at(-1)?.t !== t) out.push({ t, lean: Math.round(x - clock(t, g.feel)) }); } return out; };
  return z.kick.length + z.snare.length ? { K: read(z.kick), S: read(z.snare) } : { K: [0, 2].map((x) => ({ t: b * BAR + x * BEAT })), S: [1, 3].map((x) => ({ t: b * BAR + x * BEAT })) };
}
/** Where chords change inside a bar (written time). */
export const turns = (a: Line, b: number) => harms(a.ground).map((h) => h.start).filter((t) => t >= b * BAR && t < (b + 1) * BAR);
const near = (xs: On[], t: number, w = E8 / 2 - 10) => xs.some((x) => Math.abs(x.t - t) < w);

/** The onsets of one bar under one way of working together. `v` picks between audibly different versions. */
export function onsets(a: Line, b: number, mode: LockMode, v: number, first = b): On[] {
  const o = b * BAR, { K, S } = kit(a, b), T = turns(a, b), fine = pulse(a.ground) === S16, at = (xs: number[]): On[] => xs.map((x) => ({ t: o + x * BEAT })), odd = mod(b - first, 2) === 1, out: On[] = [];
  const add = (x: On) => { const i = out.findIndex((y) => Math.abs(y.t - x.t) < 100); if (i < 0) out.push(x); };
  switch (mode) {
    case 'together': {
      const ks = v === 1 ? K.filter((k) => weight(k.t) >= 1 || k.t === K[0]?.t) : K; ks.forEach(add);
      if (v === 1) for (const k of out) { const s = S.find((x) => x.t > k.t && x.t - k.t <= BEAT * 1.5); if (s) k.d = Math.max(S16, s.t - k.t - 60); }
      if (v === 2) for (const k of [...ks]) if (k.t - S16 * (fine ? 1 : 2) > o && !near(ks, k.t - S16 * (fine ? 1 : 2), 60) && weight(k.t) >= 1) add({ t: k.t - S16 * (fine ? 1 : 2), dead: true });
      T.forEach((t) => add({ t, lean: 0 })); break;
    }
    case 'conversation': {
      const step = fine ? S16 : E8, w = fine ? S16 * 0.9 : E8 * 0.45, free: number[] = []; for (let t = o; t < o + BAR; t += step) if (!near(K, t, w) && !near(S, t, w)) free.push(t);
      // at most two in a row, so every answer is a short word and not a wall
      const words = (xs: number[], max: number) => { const r: number[] = []; for (const t of xs) if (r.length < max && !(r.at(-1) === t - step && r.at(-2) === t - 2 * step)) r.push(t); return r; };
      if (v === 2) { if (odd) words(free.filter((t) => t >= o + BEAT), 5).forEach((t) => add({ t })); else add({ t: o, d: BEAT * 0.9 }); }
      else { if (!odd) add({ t: o, d: BEAT * 0.7 }); const hs = v === 1 ? K : S, after = free.filter((t) => hs.some((x) => t - x.t > 0 && t - x.t <= BEAT * 0.8)); words(after.length ? after : free, v === 1 ? 3 : 4).forEach((t) => add({ t })); }
      for (const t of T) if (!out.some((x) => x.t >= t - 10 && x.t - t <= BEAT * 0.8)) add({ t, d: E8 * 0.9 });
      if (!out.length) add({ t: o, d: BEAT }); break;
    }
    case 'syncopation': {
      const w = fine ? [[0, 0.75, 1.5, 2.75, 3.5], [0, 1.5, 3.5], [0.5, 1.5, 2.5, 3.5]][v] : [[0, 1.5, 3.5], [0, 1.5, 3, 3.5], [0.5, 1.5, 2.5, 3.5]][v];
      // the push at the end of a bar already is the next downbeat
      const pushed = w.includes(3.5) && b > first; at(w.filter((x) => x !== 0 || !pushed || v === 2)).forEach(add); if (v === 2 && !odd) add({ t: o }); T.filter((t) => t !== o).forEach((t) => { const p = out.find((x) => Math.abs(x.t - t) <= E8 + 10); if (p) p.t = t - E8; else add({ t }); }); break;
    }
    case 'anchor': { at(v === 0 ? [0, 1, 2, 3] : v === 1 ? [0, 2] : [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5]).forEach((x) => add(v === 2 ? { ...x, hold: 0.8 } : x)); T.forEach((t) => add({ t })); break; }
    case 'floating': {
      if (v === 1) { const s = K[0] && K[0].t > o ? K[0].t : o; T.length ? T.forEach((t) => add({ t: t === o ? s : t, hold: 0.98 })) : odd || add({ t: s, hold: 0.98 }); } else { T.forEach((t) => add({ t, hold: 0.99 })); if (!T.includes(o) && !(v === 0 && odd)) add({ t: o, hold: 0.99 }); if (v === 2) add({ t: o + BAR - (odd ? E8 : BEAT), hold: 0.9 }); } break;
    }
    case 'independent': {
      const p = (b - first) * BAR, cells = [{ len: 3, on: [0, 1, 2.5] }, { len: 1.5, on: [0] }, { len: 5, on: [0, 1, 1.5, 3] }][v], L = cells.len * BEAT, span = 4 * BAR; // the cycle starts again every four bars so it can come home
      for (let c = 0; c * L < span; c++) for (const x of cells.on) { const t = c * L + x * BEAT, q = t - mod(p, span); if (q >= 0 && q < BAR && t < span) add({ t: o + q }); } T.filter((t) => !out.some((x) => Math.abs(x.t - t) <= E8)).forEach((t) => add({ t })); break;
    }
  }
  return out.sort((x, y) => x.t - y.t);
}
export const toSlots = (xs: On[], end: number, hold = 0.92): Slot[] => { const s = [...xs].sort((a, b) => a.t - b.t); return s.map((x, i) => { const gap = (s[i + 1]?.t ?? end) - x.t; return { t: x.t, d: x.dead ? Math.min(gap, S16) * 0.8 : Math.min(x.d ?? Infinity, gap * (x.hold ?? hold)), v: x.v ?? (x.dead ? 0.5 : touch(x.t)), ...(x.lean !== undefined ? { lean: x.lean } : {}), ...(x.dead ? { dead: true, art: 'ghost' as const } : {}) }; }); };

const TASTES: Record<LockMode, Partial<Taste>> = {
  together: { root: 0.95, chord: 0.7, repeat: 0.8, octave: 0.6, step: 0.3, lead: 0.7, chromatic: 0.2 }, conversation: { root: 0.4, chord: 0.8, scale: 0.7, octave: 0.6, step: 0.7, leap: 0.6, lead: 1, chromatic: 0.3 }, syncopation: { root: 0.8, chord: 0.8, octave: 0.7, repeat: 0.5, lead: 0.8 },
  anchor: { root: 0.9, chord: 0.6, repeat: 0.85, step: 0.6, lead: 1 }, floating: { root: 0.9, chord: 0.7, step: 0.7, leap: 0.3, lead: 0.6 }, independent: { root: 0.5, chord: 0.8, scale: 0.6, step: 0.7, octave: 0.5, repeat: 0.2 },
};
const NAMES3: Record<LockMode, [string, string, string]> = { together: ['每個大鼓都踩', '踩主要的大鼓，小鼓前收住', '踩大鼓，前面加悶音'], conversation: ['接在小鼓後面', '接在大鼓後面', '一小節聽、一小節說'], syncopation: ['提早半拍推進去', '長短交錯', '全在反拍'], anchor: ['四步', '兩步', '八分音符'], floating: ['一個和弦一個長音', '跟著第一下大鼓進來', '長音加一個帶路的尾巴'], independent: ['三拍一圈', '一拍半一圈', '五拍一圈'] };
const WHY: Record<LockMode, string> = { together: '重點都跟大鼓落在一起', conversation: '避開鼓點，在空隙裡說話', syncopation: '重心放在反拍', anchor: '步子固定不變，讓鼓去變化', floating: '拉長音，把律動讓給鼓', independent: '低音有自己的循環長度，每四小節跟鼓會合' };

/** The same pitches in the same order on new starting points. Strong places prefer chord tones; an approach keeps its resolution. */
export function thread(a: Line, src: Note[], slots: Slot[]): Slot[] {
  const g = a.ground, S = src.filter((n) => n.art !== 'ghost').sort((x, y) => x.t - y.t); if (!S.length) return slots; const live = slots.filter((s) => !s.dead), n = live.length, m = S.length; if (!n) return slots; const hs = live.map((s) => harmFor(g, clock(s.t, g.feel), s.d));
  const fit = (i: number, j: number) => { const s = live[i], t = clock(s.t, g.feel), h = hs[i], pc = mod(Math.round(S[j].p)), ok = h.solid.includes(pc), key = h.scale.includes(pc); return (Math.abs(S[j].t - t) / BEAT) * 0.35 + (ok ? 0 : weight(s.t) >= 2 || s.d >= BEAT * 1.4 ? (key ? 3 : 8) : key ? 0.3 : 0.8) + ((Math.abs(t - h.start) < 60 || (i > 0 && hs[i - 1] !== h)) && pc !== h.bass ? (ok ? 1.2 : 6) : 0); }; // a new chord is named by its first note, also when that comes early or late
  const cost: number[][] = [], from: number[][] = [];
  for (let i = 0; i < n; i++) { cost.push([]); from.push([]); for (let j = 0; j < m; j++) { let best = i ? Infinity : Math.min(j, 4) * 0.15, w = -1; if (i) for (let k = Math.max(0, j - 12); k <= j; k++) { const h = harmFor(g, clock(live[i - 1].t, g.feel), live[i - 1].d), loose = !h.solid.includes(mod(Math.round(S[k].p))), c = cost[i - 1][k] + (k === j ? 0.55 : (j - k - 1) * 0.22) + (loose && Math.abs(S[j].p - S[k].p) !== 1 && !(h.scale.includes(mod(Math.round(S[k].p))) && Math.abs(S[j].p - S[k].p) <= 2 && k !== j) ? 2.5 : 0); if (c < best) { best = c; w = k; } } cost[i].push(best + fit(i, j)); from[i].push(w); } }
  let j = cost[n - 1].indexOf(Math.min(...cost[n - 1])); const pick: number[] = []; for (let i = n - 1; i >= 0; i--) { pick.unshift(j); j = from[i][j]; }
  let k = 0; return slots.map((s) => (s.dead ? s : { ...s, fix: Math.round(S[pick[k]].p), keep: true, ...(S[pick[k++]].art && s.art === undefined ? { art: S[pick[k - 1]].art } : {}) }));
}
const DEV = 90;
/** Slots → line. With 'pitch' the old pitches move to the new rhythm; how far each old note sat from the grid goes with it. */
function build(a: Ask, slots: Slot[], keep: 'pitch' | 'none', tag: string, w: Partial<Taste>, seed: number): Note[] {
  const src = mine(a); if (keep === 'none' || !src.some((n) => n.art !== 'ghost')) return compose(a, slots, taste(w), { tag, seed, noise: 0.35 });
  const dev = src.map((n) => { const u = unclock(n.t, a.ground.feel); return { u, x: Math.round(n.t - clock(grid(u, E8), a.ground.feel)) }; }).filter((x) => Math.abs(x.x) < DEV);
  const leaned = thread(a, src, slots).map((s) => { const x = dev.sort((p, q) => Math.abs(p.u - s.t) - Math.abs(q.u - s.t))[0]; return x && x.x ? { ...s, lean: (s.lean ?? 0) + x.x } : s; });
  return commit(a, leaned.map((s): Draft => { const t = clock(s.t, a.ground.feel) + (s.lean ?? 0); return { t, d: Math.max(60, clock(s.t + s.d, a.ground.feel) - t), p: s.fix ?? Math.round(src[0].p), v: s.v, keep: true, ...(s.art ? { art: s.art } : {}) }; }), tag);
}
const trim = (a: Ask, s: Slot[]) => s.filter((x) => x.t >= unclock(a.range.a, a.ground.feel) - 1 && clock(x.t, a.ground.feel) < Math.min(a.range.b, a.ground.len));

/** Up to three versions of one way of working with the drums. */
export function lockTo(a: Ask, mode: LockMode | 'hybrid', keep: 'pitch' | 'none' = 'pitch'): Take[] {
  const bs = bars(a.range), end = Math.min(a.range.b, a.ground.len), tail = keep === 'pitch' ? '；音高照舊' : '';
  if (mode === 'hybrid') {
    const size = bs.length <= 2 ? 1 : bs.length <= 8 ? 2 : 4, plans: LockMode[][] = [['floating', 'together', 'conversation', 'syncopation'], ['anchor', 'syncopation', 'together', 'conversation'], ['together', 'floating', 'independent', 'anchor']];
    return distinct(plans.map((p, k) => { const all: Slot[] = [], used: string[] = []; for (let i = 0; i < bs.length; i += size) { const m = p[Math.floor(i / size) % 4], part = bs.slice(i, i + size); used.push(`${part.length > 1 ? `${part[0] + 1}–${part.at(-1)! + 1}` : part[0] + 1} 小節${LOCKS.find((l) => l.id === m)!.name}`); all.push(...toSlots(part.flatMap((b) => onsets(a, b, m, k === 2 ? 1 : 0, part[0])), Math.min(end, (part.at(-1)! + 1) * BAR))); } return take(`lock-hybrid-${k}`, `分段換 ${['由鬆到緊', '由穩到活', '有來有往'][k]}`, `${used.slice(0, 4).join('，')}${used.length > 4 ? '，之後照這個順序' : ''}${tail}。`, build(a, trim(a, all), keep, `lock-hybrid-${k}`, { root: 0.8, chord: 0.7, lead: 0.9, octave: 0.5 }, a.seed + k)); }), a.range, 0.08);
  }
  return distinct([0, 1, 2].map((v) => take(`lock-${mode}-${v}`, NAMES3[mode][v], `${WHY[mode]}${tail}。`, build(a, trim(a, toSlots(bs.flatMap((b) => onsets(a, b, mode, v, bs[0])), end, mode === 'anchor' ? 0.9 : 0.92)), keep, `lock-${mode}-${v}`, TASTES[mode], a.seed * 3 + v))), a.range, 0.08);
}
/** Keep the pitches, change only when they are played. */
export function rhythmOnly(a: Ask): Take[] { const pick: Array<[LockMode, number]> = [['together', 0], ['syncopation', 0], ['conversation', 1], ['anchor', 1], ['independent', 0]]; const all = pick.map(([m, v]) => lockTo(a, m, 'pitch').find((t) => t.id === `lock-${m}-${v}`)).filter((t): t is Take => !!t).map((t) => ({ ...t, id: `rhythm-${t.id}`, why: t.why })); return distinct(all.filter((t) => distinct([take('', '', '', a.line), t], a.range, 0.15).length === 2), a.range, 0.2).slice(0, 3); }
/** Keep every start, length and loudness, change only the pitches. */
export function pitchOnly(a: Ask): Take[] {
  const base = slotsOf(a), was = base.map((s) => s.want!), sl = base.map(({ want: _, ...s }) => s); if (!sl.length) return [];
  const ways: Array<[string, string, string, Partial<Taste>]> = [['pitch-firm', '站穩', '節奏不動，音高多半回到根音、五度和八度。', { root: 0.95, chord: 0.5, octave: 0.8, leap: 0.7, step: 0.2, scale: 0, lead: 0.3 }], ['pitch-step', '一步一步', '節奏不動，音高改成沿著音階慢慢走。', { root: 0.3, chord: 0.6, scale: 0.95, step: 1, leap: 0.1, repeat: 0.1, lead: 1 }], ['pitch-up', '往上唱', '節奏不動，音高移到比較高的地方，多用三度和七度。', { root: 0.2, chord: 0.95, scale: 0.6, step: 0.7, leap: 0.4, color: 0.3, home: [41, 55], range: [33, 60], lead: 0.6, invert: 0.2 }]];
  return distinct(ways.map(([id, name, why, w], k) => take(id, name, why, compose(a, sl, taste(w), { tag: id, seed: a.seed * 5 + k, noise: 0.3, unary: (i, p) => (i >= 0 && p === was[i] ? 0.35 : 0) }))), a.range, 0.06);
}

// ── looking at the pocket ──
export interface Meet { id: string; /** With the drums, in the space between them, or on its own. */ kind: 'together' | 'fill' | 'alone'; with: 'kick' | 'snare' | null; /** Nearest kick and snare (their tick) and how far the note is from it: + = the note is late. */ kick: number | null; snare: number | null; offKick: number | null; offSnare: number | null }
export interface Pocket { notes: Meet[]; /** Shares 0…1. `kicks` = how many main kicks have a bass note on them. */ together: number; fill: number; alone: number; kicks: number; /** Average distance (ticks) of the notes that meet a drum: + = behind it. */ lean: number }
const MEET = 62;
export function togetherness(line: Note[], drums: Hit[]): Pocket {
  const { kick, snare } = beats(drums), hits = [...kick, ...snare].sort((a, b) => a - b), to = (xs: number[], t: number) => (xs.length ? xs.reduce((b, x) => (Math.abs(x - t) < Math.abs(b - t) ? x : b)) : null);
  const notes = line.map((n): Meet => { const k = to(kick, n.t), s = to(snare, n.t), ok = k === null ? null : n.t - k, os = s === null ? null : n.t - s, onK = ok !== null && Math.abs(ok) <= MEET, onS = os !== null && Math.abs(os) <= MEET, before = hits.filter((h) => h < n.t - MEET).at(-1), after = hits.find((h) => h > n.t + MEET), gap = before !== undefined && after !== undefined && after - before <= BAR * 0.75; return { id: n.id, kind: onK || onS ? 'together' : gap ? 'fill' : 'alone', with: onK ? 'kick' : onS ? 'snare' : null, kick: k, snare: s, offKick: ok, offSnare: os }; });
  const share = (k: Meet['kind']) => notes.filter((n) => n.kind === k).length / Math.max(1, notes.length), met = notes.filter((n) => n.with), a = Math.min(...line.map((n) => n.t)), b = Math.max(...line.map((n) => n.t + n.d)), ks = kick.filter((k) => k >= a - MEET && k < b);
  return { notes, together: share('together'), fill: share('fill'), alone: share('alone'), kicks: ks.length ? ks.filter((k) => line.some((n) => Math.abs(n.t - k) <= MEET)).length / ks.length : 0, lean: met.length ? met.reduce((x, n) => x + (n.with === 'kick' ? n.offKick! : n.offSnare!), 0) / met.length : 0 };
}
