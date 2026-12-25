/** BASS DICE: twelve questions to ask of a passage. A throw never scatters notes; it picks among finished musical answers to that one question. */
import { BAR, BEAT, mod, weight } from '@kit/theory';
import type { Note } from '@kit/types';
import { CELLS } from '@bass/library';
import { placeCell } from './cell';
import { apart, clock, commit, compose, edges, E8, harmFor, harms, LEVEL, mine, release, S16, slotsOf, take, taste, unclock, type Draft, type Slot } from './core';
import { applyGravity } from './gravity';
import { riffs } from './hero';
import { lockTo, pitchOnly, rhythmOnly } from './lock';
import { counterBass } from './melody';
import { byMethod } from './methods';
import { shuffled } from './motif';
import { bassistById, perform } from './players';
import type { Ask, CellRole, DiceId, Gravity, Take } from './types';

/** `from` = it reworks the notes that are there; the others write new ones. */
export const DICE: Array<{ id: DiceId; name: string; ask: string; from: boolean }> = [
  { id: 'base', name: '先站穩', ask: '給這段一個穩穩的底。', from: false }, { id: 'weight', name: '再重一點', ask: '讓低音更沉。', from: true }, { id: 'groove', name: '想跟著動', ask: '讓身體想跟著點頭。', from: false }, { id: 'space', name: '留白', ask: '拿掉一些音，看剩下什麼。', from: true },
  { id: 'drums', name: '跟鼓更好', ask: '讓低音跟鼓更像同一個人。', from: true }, { id: 'sing', name: '會唱歌', ask: '讓低音自己像一條旋律。', from: false }, { id: 'hook', name: '記得住', ask: '找一句會一直回來的話。', from: false }, { id: 'lead', name: '帶到下一個', ask: '讓每個和弦都被前一個推過去。', from: true },
  { id: 'contrast', name: '反過來', ask: '做一個跟現在相反的版本。', from: true }, { id: 'pitches', name: '只換音高', ask: '節奏不動，音高重想。', from: true }, { id: 'rhythm', name: '只換節奏', ask: '音高的走向不動，節奏重想。', from: true }, { id: 'strange', name: '沒去過的地方', ask: '去一個不熟的方向看看。', from: false },
];

/** Three answers, different from each other and from what is there. The same seed gives the same three; the next seed looks elsewhere. */
export function roll(a0: Ask, id: DiceId): Take[] {
  const def = DICE.find((d) => d.id === id)!, own = mine(a0).filter((n) => n.art !== 'ghost'), bare = def.from && own.length < 2, first = bare ? byMethod(a0, 'root').at(id === 'space' || id === 'rhythm' ? -1 : 0) : undefined, a: Ask = first ? { ...a0, line: first.notes } : a0;
  const pool = POOL[id](a).map((t) => ({ ...t, id: `dice-${id}-${t.id}`, why: bare ? `這段還沒有低音，先放了根音。${t.why}` : t.why })), order = shuffled(pool, a.seed * 101 + id.length), r = a.range, fresh = order.filter((t) => t.notes.some((n) => n.t >= r.a && n.t < r.b) && apart(t.notes, a.line, r) >= 0.03);
  // greedy: each next answer is the one furthest from those already chosen, so three never say the same thing
  const out = fresh.slice(0, 1); while (out.length < 3) { const far = (t: Take) => Math.min(...out.map((o) => apart(o.notes, t.notes, r) + (o.name === t.name ? -0.5 : 0))), best = fresh.filter((t) => !out.includes(t)).map((t, i) => ({ t, x: Math.min(far(t), 0.45) - i * 0.02 })).sort((x, y) => y.x - x.x)[0]; if (!best || far(best.t) < 0.06) break; out.push(best.t); }
  return out;
}
/** Library figures of a role that suit this song's feel and speed. */
function figures(a: Ask, roles: CellRole[], n: number): Take[] {
  const g = a.ground, ok = CELLS.filter((c) => roles.includes(c.role) && c.feel === g.feel), near = ok.filter((c) => g.bpm >= c.bpm[0] - 4 && g.bpm <= c.bpm[1] + 4), from = near.length >= 2 ? near : ok;
  return shuffled(from, a.seed * 7 + roles.length).slice(0, n).map((c) => take(c.id, c.name, c.hint, placeCell(a, c), c.sounds[0]));
}
const bend = (a: Ask, id: string, name: string, why: string, g: Partial<Gravity>): Take => take(id, name, why, applyGravity({ ...a, gravity: { ...LEVEL, ...g } }, a.line));
const played = (a: Ask, id: string, n = 2): Take[] => { const p = bassistById(id)!; return perform(p, a, { n }).map((t) => ({ ...t, name: `${p.name}，${t.name}` })); };

const POOL: Record<DiceId, (a: Ask) => Take[]> = {
  base: (a) => [...byMethod(a, 'root'), ...byMethod(a, 'fifth').slice(0, 1), ...byMethod(a, 'pedal').slice(0, 1), ...played(a, 'bass-guardian', 1), ...figures(a, ['support'], 3)],
  weight: (a) => [bend(a, 'low', '往下沉', '能放低的音都放低，尾巴拉長。', { heavy: 0.9 }), bend(a, 'few', '少而重', '拿掉不重要的音，剩下的放低、拉長。', { heavy: 0.8, dense: 0.2 }), bend(a, 'firm', '踏得更實', '音放低一點，張力拿掉，重點對準鼓。', { heavy: 0.72, tense: 0.15, tight: 0.75 }), bend(a, 'slow', '不急著走', '音放低，不提早推進下一個和弦。', { heavy: 0.8, pushing: 0.15 })],
  groove: (a) => [...lockTo(a, 'syncopation', 'none'), ...lockTo(a, 'together', 'none').slice(-1), ...played(a, 'bass-dancefloor', 2), ...played(a, 'bass-storyteller', 1), ...figures(a, ['groove', 'sync'], 4)],
  space: (a) => [thin(a, 'heads'), thin(a, 'half'), thin(a, 'short'), thin(a, 'turns')],
  drums: (a) => [...lockTo(a, 'together', 'pitch'), ...lockTo(a, 'conversation', 'pitch').slice(0, 2), ...lockTo(a, 'hybrid', 'pitch').slice(0, 1)],
  sing: (a) => [...byMethod(a, 'song'), ...counterBass(a, 'free'), ...counterBass(a, 'oppose').slice(0, 1), ...played(a, 'bass-romantic', 2), ...figures(a, ['melodic'], 2)],
  hook: (a) => [...riffs(a), ...riffs({ ...a, seed: a.seed + 50 }), ...figures(a, ['hook'], 3)],
  lead: (a) => [lead(a, 'below'), lead(a, 'above'), lead(a, 'fifth'), lead(a, 'walk')],
  contrast,
  pitches: (a) => [...pitchOnly(a), ...pitchOnly({ ...a, seed: a.seed + 9 })],
  rhythm: rhythmOnly,
  strange: (a) => [mirror(a), ...byMethod(a, 'free'), ...lockTo(a, 'independent', 'none'), ...played(a, 'bass-creature', 1), ...played(a, 'bass-trickster', 1), ...figures(a, ['wild'], 3)].filter((t): t is Take => !!t),
};

/** Fewer notes. What stays keeps its exact place, pitch and touch; only the silence grows. */
function thin(a: Ask, how: 'heads' | 'half' | 'short' | 'turns'): Take {
  const g = a.ground, src = mine(a), head = (n: Note, i: number) => i === 0 || harmFor(g, n.t, n.d) !== harmFor(g, src[i - 1].t, src[i - 1].d), w = (n: Note) => weight(unclock(n.t, g.feel)), pos = (n: Note) => mod(unclock(n.t, g.feel) + 60, BAR) - 60, bar = (n: Note) => Math.floor((n.t + 60) / BAR), real = src.filter((n) => n.art !== 'ghost'), keepIt: Record<typeof how, (n: Note, i: number) => boolean> = { heads: (n, i) => head(n, i) || w(n) === 3, half: (n, i) => pos(n) < 2 * BEAT - 60 || head(n, i), short: (n, i) => w(n) >= 1 || head(n, i), turns: (n) => bar(n) % 2 === 0 || pos(n) < BEAT * 0.5 };
  const some = src.filter((n, i) => n.art !== 'ghost' && keepIt[how](n, i)), away = (n: Note) => { const h = harmFor(g, n.t, n.d); return !h.solid.includes(mod(Math.round(n.p))) && !h.scale.includes(mod(Math.round(n.p))); };
  // an outside note whose goal is gone goes as well
  const stay = some.filter((n, i) => !away(n) || (some[i + 1] && Math.abs(some[i + 1].p - n.p) === 1)), name = { heads: '只留落點', half: '後半小節不說話', short: '點到為止', turns: '一小節說，一小節停' }[how], cut = real.length - stay.length;
  const why = { heads: '只留每小節和換和弦的第一個音', half: '每小節只彈前兩拍，換和弦的音例外', short: '拿掉反拍，剩下的音彈短', turns: '一小節照彈，下一小節只留第一下' }[how], drafts = stay.map((n): Draft => ({ ...n, d: how === 'short' ? Math.min(n.d, E8 * 0.8) : how === 'heads' ? n.d : Math.min(n.d, BEAT * 1.5), keep: true }));
  return take(`thin-${how}`, name, `${why}${cut > 0 ? `，少了 ${cut} 個音` : ''}。`, commit(a, drafts, `thin-${how}`));
}
/** Rewrites only the last beat before each chord change, so it points at the note that follows. */
function lead(a: Ask, how: 'below' | 'above' | 'fifth' | 'walk'): Take {
  const g = a.ground, end = Math.min(a.range.b, g.len), hs = harms(g), after = edges(a).after, src = mine(a); let ds: Draft[] = src.map((n) => ({ ...n, keep: true }));
  const all = [...a.line].filter((n) => n.art !== 'ghost').sort((x, y) => x.t - y.t), marks = [...hs.filter((h) => h.start > a.range.a + BEAT && h.start < end).map((h) => h.start), ...(end >= g.len || hs.some((h) => h.start === end) ? [end] : [])]; let did = 0;
  for (const m of marks) {
    const before = hs.filter((h) => h.start < m).at(-1)!; if (m - before.start < BEAT * 1.9 || ds.some((n) => n.t < m - 60 && n.t >= m - E8 - 60 && n.t + n.d > m + E8 / 2)) continue; /* a push already carries it over */ const next = m >= end ? undefined : all.find((n) => n.t >= m - 60 && n.t < m + BEAT), to = Math.round(next?.p ?? (m >= end ? after : 0)); if (!to) continue; const x = before.scale, from = ds.filter((n) => n.t < m - BEAT + 30 && n.art !== 'ghost').at(-1)?.p ?? to;
    // the walk comes from wherever the line already is
    const dir = from > to ? 1 : -1, notes: Array<[number, number, number]> = how === 'below' ? [[BEAT, to - 2, 0.7], [E8, to - 1, 0.74]] : how === 'above' ? [[E8, to + 1, 0.74]] : how === 'fifth' ? [[BEAT, to + (to - 5 >= 28 ? -5 : 7), 0.76]] : [[BEAT, two(x, to, dir), 0.72], [E8, one(x, to, dir), 0.74]];
    if (notes.some(([, p]) => p < 28 || p > 60)) continue; const st = clock(m - notes[0][0], g.feel); ds = ds.filter((n) => n.t < st - 30 || n.t >= m - 60).map((n) => (n.t < st && n.t + n.d > st ? { ...n, d: st - n.t } : n)); notes.forEach(([k, p, v], i) => { const t = clock(m - k, g.feel); ds.push({ t, d: Math.round(((i + 1 < notes.length ? clock(m - notes[i + 1][0], g.feel) : m) - t) * 0.95), p, v, keep: true }); }); did++;
  }
  const name = { below: '從下面推上去', above: '從上面落下來', fifth: '用五度帶過去', walk: '走過去' }[how], why = { below: '換和弦前一拍，用兩個音從下面靠上去', above: '換和弦前半拍，踩一下上面的半音', fifth: '換和弦前一拍，先踩下一個音的五度', walk: '換和弦前一拍，沿著音階走兩步過去' }[how]; return take(`lead-${how}`, name, `${why}，用了 ${did} 次；其他的音盡量不動。`, commit(a, release(src, ds, g), `lead-${how}`));
}
/** One and two scale steps away from a pitch. */
const one = (x: number[], to: number, d: number) => (x.includes(mod(to + d)) ? to + d : to + 2 * d);
const two = (x: number[], to: number, d: number) => one(x, one(x, to, d), d);
/** Looks at what the line is, then goes the other way in one respect at a time. */
function contrast(a: Ask): Take[] {
  const ns = mine(a).filter((n) => n.art !== 'ghost'), nb = Math.max(1, (Math.min(a.range.b, a.ground.len) - a.range.a) / BAR), per = ns.length / nb, mean = ns.reduce((s, n) => s + n.p, 0) / ns.length, hold = ns.reduce((s, n, i) => s + Math.min(1, n.d / Math.max(1, (ns[i + 1]?.t ?? n.t + n.d) - n.t)), 0) / ns.length, up = mean < 42, tag = 'contrast';
  const full = per > 3.2, dense = full ? lockTo(a, 'floating', 'none')[0] : lockTo(a, 'syncopation', 'none')[1] ?? lockTo(a, 'syncopation', 'none')[0], h: [number, number] = up ? [43, 56] : [28, 40];
  const high = take(`${tag}-reach`, up ? '搬到上面' : '沉到下面', `現在多半在${up ? '低' : '高'}處，這個版本節奏不動，改到${up ? '高' : '低'}處重新找音。`, compose(a, slotsOf(a).map(({ want: _, ...s }) => s), taste({ root: 0.4, chord: 0.85, scale: 0.7, step: 0.7, leap: 0.5, home: h, range: up ? [36, 60] : [28, 45], invert: up ? 0.4 : 0 }), { tag: `${tag}-reach`, seed: a.seed, noise: 0.4 }));
  const long = hold < 0.7, feel = take(`${tag}-touch`, long ? '全部連起來' : '全部切短', long ? '現在的音偏短，這個版本把每個音拉到碰著下一個。' : '現在的音偏長，這個版本每個音都彈短，中間全是空隙。', commit(a, mine(a).map((n): Draft => { if (n.art === 'ghost') return { ...n }; const nx = ns[ns.findIndex((x) => x.id === n.id) + 1], gap = (nx?.t ?? Math.min(a.range.b, a.ground.len)) - n.t, { art: _, ...r } = n; return long ? { ...r, d: Math.min(gap * 0.99, 2 * BAR), art: 'legato', keep: true } : { ...r, d: Math.min(n.d, S16 * 0.9), art: 'staccato', keep: true }; }), `${tag}-touch`));
  const still = ns.length > 1 && ns.slice(1).filter((n, i) => Math.abs(n.p - ns[i].p) <= 2).length / (ns.length - 1) > 0.5, move = still ? byMethod(a, 'octave')[0] : byMethod(a, 'passing').at(-1);
  return [{ ...dense, id: `${tag}-much`, name: full ? '講少一點' : '講多一點', why: full ? '現在一小節有好幾個音，這個版本只留長音。' : '現在的音不多，這個版本多放幾個，重心移到反拍。' }, high, feel, ...(move ? [{ ...move, id: `${tag}-move`, name: still ? '改用跳的' : '改用走的', why: still ? '現在多半一步一步走，這個版本改成跳八度。' : '現在常常跳，這個版本一步一步走。' }] : [])];
}
/** The line seen in a mirror: what went up goes down. Chord tones still carry the strong places. */
function mirror(a: Ask): Take | null {
  const sl = slotsOf(a), ps = sl.filter((s) => !s.dead).map((s) => s.want!); if (ps.length < 3 || new Set(ps).size < 3) return null; const mid = (Math.min(...ps) + Math.max(...ps)) / 2, flip = sl.map((s): Slot => ({ ...s, want: Math.round(2 * mid - s.want!), pull: 1.6 }));
  return take('mirror', '倒影', '把原來的低音上下翻過來，再貼回和弦；節奏不變。', compose(a, flip, taste({ root: 0.3, chord: 0.8, scale: 0.7, step: 0.6, leap: 0.6, invert: 0.6, home: [Math.max(28, mid - 8), Math.min(57, mid + 8)], range: [28, 60] }), { tag: 'mirror', seed: a.seed, extra: (i, q, p) => { if (i < 1) return 0; const was = flip[i].want! - flip[i - 1].want!; return was && Math.sign(was) !== Math.sign(p - q) ? 1.8 : 0; } }));
}
