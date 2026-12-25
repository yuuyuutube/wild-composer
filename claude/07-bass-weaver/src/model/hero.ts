/** BASS HERO: the bass comes first. A riff to start a song from, chords that fit under or over a finished bass line, and a sketch of a melody that leaves it room. */
import { BAR, BEAT, chord, mod, NAMES, weight, type Chord, type Key } from '@kit/theory';
import { sortNotes } from '@kit/ground';
import type { Ground, Note } from '@kit/types';
import { bars, clock, compose, distinct, E8, harmAt, harms, hash, keyOf, pulse, room, S16, take, taste, unclock, type Slot, type Taste } from './core';
import { motion } from './melody';
import { echo, shuffled, type Beat } from './motif';
import type { Ask, Range, Take } from './types';

/** Three hooks: short enough to hum, repeated enough to stay, with one place that changes. */
export function riffs(a: Ask): Take[] {
  const g = a.ground, bs = bars(a.range), fine = pulse(g) === S16 || (g.feel === 'straight' && g.bpm <= 118), fast = g.bpm > 150, s = a.seed * 13 + 5, pick = <T,>(xs: T[], salt: number) => shuffled(xs, s + salt)[0], out: Take[] = [];
  const w = (x: Partial<Taste>) => taste({ root: 0.6, chord: 0.75, scale: 0.7, step: 0.55, leap: 0.7, repeat: 0.35, octave: 0.6, lead: 0.5, home: [30, 47], range: [28, 55], ...x });
  // one bar: three or four onsets, a hole, and the same ending every time but the fourth
  const one: Beat[][] = fine ? [[[0, 0.7, 0.92], [0.75, 0.22, 0.7, 'staccato'], [1.5, 0.45, 0.84], [2.5, 0.9, 0.8]], [[0, 0.45, 0.92], [0.5, 0.22, 0.7, 'staccato'], [1.25, 0.5, 0.82], [2.75, 0.7, 0.84]], [[0, 0.22, 0.92, 'staccato'], [0.5, 0.45, 0.8], [1.75, 0.7, 0.86], [3, 0.45, 0.78]]] : [[[0, 0.9, 0.92], [1.5, 0.4, 0.78, 'staccato'], [2, 0.9, 0.84], [3.5, 0.45, 0.78]], [[0, 0.45, 0.92], [0.5, 0.45, 0.76], [1.5, 0.9, 0.86], [3, 0.45, 0.78, 'staccato']], [[0, 1.4, 0.92], [1.5, 0.45, 0.78], [2.5, 0.9, 0.84]]];
  const A = pick(fast ? [[[0, 0.9, 0.92], [1.5, 0.45, 0.8], [2.5, 1.2, 0.84]] as Beat[]] : one, 1), endOf = (x: Beat[]): Beat[] => [...x.filter((b) => (b as number[])[0] < 2.4), [2.5, 0.45, 0.8], [3, 0.45, 0.82], [3.5, 0.45, 0.84]];
  const mk = (id: string, name: string, why: string, plan: Beat[][], t: Taste, o: { cycle: number; pull: number; still?: boolean; loose?: (i: number) => number }) => out.push(take(`riff-${id}`, name, why, echo(a, plan, t, { tag: `riff-${id}`, seed: s + out.length * 7, noise: 0.9, ...o })));
  mk('one', '一小節的鉤子', bs.length > 3 ? '同一句講三次，第四次換一個結尾。' : '同一句每小節講一次。', bs.map((_, i) => (i % 4 === 3 ? endOf(A) : A)), w({}), { cycle: 1, pull: 2.4, loose: (i) => (i % 4 === 3 ? 0.5 : 0) });
  // two bars: the question climbs and stays open, the answer comes home and leaves space
  const Q = pick<Beat[]>(fine ? [[[0, 0.45, 0.9], [1, 0.45, 0.78], [1.5, 0.45, 0.8], [2.25, 0.7, 0.84], [3.5, 0.45, 0.8]], [[0, 0.7, 0.9], [1.5, 0.45, 0.8], [2, 0.45, 0.78], [2.75, 1.1, 0.86]]] : [[[0, 0.9, 0.9], [1, 0.45, 0.78], [1.5, 0.9, 0.82], [3, 0.9, 0.84]], [[0, 0.9, 0.9], [1.5, 0.45, 0.8], [2, 0.45, 0.78], [2.5, 1.4, 0.86]]], 2), R = pick<Beat[]>([[[0, 1.4, 0.9], [2, 0.9, 0.8]], [[0, 0.45, 0.88], [0.5, 1.9, 0.84]]], 3);
  mk('talk', '一問一答', bs.length > 1 ? '兩小節一組：前一小節把話說開，後一小節收回來留白。' : '一小節就說完，後面留白。', bs.map((_, i) => (i % 2 ? R : Q)), w({ step: 0.8, leap: 0.5, octave: 0.2, chord: 0.8, scale: 0.85, home: [31, 48] }), { cycle: 2, pull: 2.2 });
  // the pitches refuse to follow the chords; the chords move around them
  const C = pick<Beat[]>(fine ? [[[0, 0.45, 0.94, 'accent'], [0.75, 0.22, 0.72, 'staccato'], [1.5, 0.22, 0.8, 'staccato'], [2.25, 0.2, 0.5, 'ghost'], [2.5, 0.45, 0.84], [3.25, 0.7, 0.8]], [[0, 0.22, 0.94, 'accent'], [1, 0.2, 0.5, 'ghost'], [1.25, 0.45, 0.8], [1.75, 0.22, 0.76, 'staccato'], [2.5, 0.22, 0.84, 'staccato'], [3.5, 0.45, 0.8]]] : [[[0, 0.4, 0.94, 'accent'], [1, 0.4, 0.78, 'staccato'], [1.5, 0.4, 0.84], [2.5, 0.4, 0.8, 'staccato'], [3.5, 0.45, 0.82]], [[0, 0.4, 0.94, 'accent'], [0.5, 0.4, 0.74, 'staccato'], [2, 0.4, 0.84], [2.5, 0.9, 0.82]]], 4);
  mk('stay', '不肯換的那一句', '音盡量不跟和弦走，讓和弦在它上面變；短音跟洞是這句的個性。', bs.map(() => C), w({ octave: 0.95, step: 0.4, leap: 0.8, invert: 0.55, chromatic: 0.15 }), { cycle: 1, pull: 2.8, still: true });
  return distinct(out, a.range, 0.1);
}

export interface Harmonized { id: string; name: string; why: string; chords: Chord[] }
type C = { root: number; ints: number[]; sym: string; deg: number; from: 'key' | 'loan' };
/** `on` = the bass really stands on `bass`; otherwise the chord is written in root position. */
type Under = { c: C; bass: number; on: boolean };
const Q3 = { maj: [0, 4, 7], min: [0, 3, 7], dim: [0, 3, 6, 10], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], '7': [0, 4, 7, 10], m7b5: [0, 3, 6, 10], sus4: [0, 5, 7] };
/** Chords of the key, and the dominants that lead into them. */
function family(k: Key, seventh: boolean): C[] {
  const s = k.scale, out: C[] = [], ROOT = spell(k); s.forEach((r, i) => { const at = (n: number) => mod(s[(i + n) % 7] - r), t = [0, at(2), at(4), at(6)], tri = t[1] === 4 ? (t[2] === 7 ? 'maj' : null) : t[2] === 7 ? 'min' : 'dim'; if (!tri) return; const q = !seventh ? tri : tri === 'maj' ? (t[3] === 11 ? 'maj7' : '7') : tri === 'min' ? 'm7' : 'm7b5', sfx = { maj: '', min: 'm', dim: 'm7b5', maj7: 'maj7', m7: 'm7', '7': '7', m7b5: 'm7b5', sus4: 'sus4' }[q]; const root = mod(k.root + r); out.push({ root, ints: Q3[q], sym: `${ROOT[root]}${sfx}`, deg: i, from: 'key' }); });
  if (s.includes(3) && !s.includes(4)) { const r = mod(k.root + 7); out.push({ root: r, ints: seventh ? Q3['7'] : Q3.maj, sym: `${ROOT[r]}${seventh ? '7' : ''}`, deg: 4, from: 'loan' }); }
  if (seventh) for (const d of [1, 3, 4, 5]) { const r = mod(k.root + (s[d] ?? 0) + 7), sym = `${ROOT[r]}7`; if (!out.some((c) => c.sym === sym)) out.push({ root: r, ints: Q3['7'], sym, deg: 10 + d, from: 'loan' }); }
  return out;
}
/** Sharp keys spell their borrowed notes with sharps. */
const spell = (k: Key) => { const major = mod(k.root + k.scale.find((r) => [0, 2, 4, 5, 7, 9, 11].every((i) => k.scale.includes(mod(r + i))))!) || 0; return [7, 2, 9, 4, 11].includes(major) ? ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] : ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']; };
/** Bass first, chords after: two or three progressions that carry the line, each for a different reason. */
export function harmonize(line: Note[], key: Key, o: { len?: number; feel?: Ground['feel'] } = {}): Harmonized[] {
  const ns = sortNotes(line).filter((n) => n.art !== 'ghost'); if (!ns.length) return []; const feel = o.feel ?? 'straight', k = keyOf({ key }), ROOT = spell(k), len = o.len ?? Math.max(BAR, Math.ceil(Math.max(...ns.map((n) => n.t + n.d * 0.5)) / BAR) * BAR), nb = Math.ceil(len / BAR), pcs = (c: C) => c.ints.map((i) => mod(c.root + i));
  // a bar takes two chords only when the bass itself stands on something new at beat three
  const cuts: Range[] = []; for (let b = 0; b < nb; b++) { const o0 = b * BAR, at = (t: number) => ns.find((n) => Math.abs(unclock(n.t, feel) - t) < 100), x = at(o0), y = at(o0 + 2 * BEAT); if (x && y && mod(x.p - y.p) !== 0 && y.d >= BEAT * 0.9 && [3, 4, 7, 8].every((i) => mod(y.p - x.p) !== i)) cuts.push({ a: o0, b: o0 + 2 * BEAT }, { a: o0 + 2 * BEAT, b: o0 + BAR }); else cuts.push({ a: o0, b: o0 + BAR }); }
  const foot = (r: Range): Note | null => { const own = ns.filter((n) => n.t < r.b - 60 && n.t + n.d > r.a + 60); return own.find((n) => Math.abs(n.t - r.a) < E8 + 40) ?? [...own].sort((x, y) => y.d - x.d)[0] ?? null; };
  type Mood = { root: number; inv: number; loan: number; same: number; tonic: number };
  const run = (pool: C[], m: Mood, salt: number): Under[] => {
    const fit = cuts.map((r) => pool.map((c) => { const f = foot(r), own = ns.filter((n) => n.t < r.b && n.t + n.d > r.a), t = pcs(c); let x = c.from === 'loan' ? m.loan : 0; for (const n of own) { const w = (Math.min(n.d, 2 * BEAT) / BEAT) * (0.5 + weight(unclock(n.t, feel)) * 0.4), pc = mod(Math.round(n.p)); if (t.includes(pc)) continue; x += w * (k.scale.includes(mod(pc - k.root)) ? (t.some((q) => mod(pc - q) === 1) ? 1.6 : 0.7) : 0.9); } if (f) { const pc = mod(Math.round(f.p)); x += pc === c.root ? (c.deg === 0 ? Math.min(m.root, 0.2) : m.root) : t.includes(pc) ? m.inv + (pc === mod(c.root + 7) ? 0.9 : pc === mod(c.root + 10) ? 0.3 : 0) : 6; } return x + (c.ints[2] === 6 ? 0.8 : 0) + hash(salt, c.root, c.ints.length) * 0.05; }));
    const go = (x: C, y: C) => { const d = mod(y.root - x.root); let c = d === 0 ? m.same : d === 5 ? 0 : d === 7 ? 0.5 : d === 2 || d === 10 ? 0.35 : d === 9 || d === 8 ? 0.35 : 0.6; if (x.deg >= 10 && d !== 5) c += 6; if (x.sym.endsWith('7') && x.ints[1] === 4 && x.ints[3] === 10 && d !== 5 && d !== 2) c += 0.6; return c; };
    let cost = pool.map((c, j) => fit[0][j] + (c.deg === 0 ? 0 : m.tonic)); const back: number[][] = []; for (let i = 1; i < cuts.length; i++) { const nx = pool.map((y, j) => { let b = Infinity, w = 0; pool.forEach((x, q) => { const v = cost[q] + go(x, y); if (v < b) { b = v; w = q; } }); return { v: b + fit[i][j], w }; }); back.push(nx.map((q) => q.w)); cost = nx.map((q) => q.v); }
    const last = cost.map((c, j) => c + (pool[j].deg === 0 || pool[j].deg === 4 ? 0 : pool[j].deg >= 10 ? 5 : m.tonic)); let j = last.indexOf(Math.min(...last)); const out = [pool[j]]; for (let i = back.length - 1; i >= 0; i--) { j = back[i][j]; out.unshift(pool[j]); } return out.map((c, i) => ({ c, ...((f) => (f && pcs(c).includes(mod(Math.round(f.p))) ? { bass: mod(Math.round(f.p)), on: true } : { bass: c.root, on: false }))(foot(cuts[i])) }));
  };
  const write = (xs: Under[]): Chord[] => { const out: Chord[] = []; xs.forEach(({ c, bass }, i) => { const sym = bass === c.root ? c.sym : `${c.sym}/${ROOT[bass]}`, p = out.at(-1); if (p && p.sym === sym && p.start + p.dur === cuts[i].a) p.dur += cuts[i].b - cuts[i].a; else out.push(chord(sym, cuts[i].a, cuts[i].b - cuts[i].a)); }); return out; };
  // a bass note that is not in the key can still carry a chord of its own (F under A dorian)
  const guests = [...new Set(cuts.map(foot).flatMap((f) => (f ? [mod(Math.round(f.p))] : [])))].filter((p) => !k.scale.includes(mod(p - k.root))), own = (seventh: boolean): C[] => guests.map((root) => ({ root, ints: seventh ? Q3.maj7 : Q3.maj, sym: `${ROOT[root]}${seventh ? 'maj7' : ''}`, deg: 9, from: 'loan' as const }));
  const tri = [...family(k, false), ...own(false)], sev = [...family(k, true), ...own(true)], ways: Array<[string, string, C[], Mood]> = [['under', '站在根音上', tri, { root: 0, inv: 1.6, loan: 1, same: 0.4, tonic: 0.8 }], ['float', '低音不當根音', tri, { root: 1.3, inv: 0, loan: 1.2, same: 1.2, tonic: 1.4 }], ['pull', '一個推一個', sev, { root: 0.3, inv: 0.5, loan: 0.1, same: 1.6, tonic: 0.6 }]];
  const seen = new Set<string>(), res: Harmonized[] = [];
  ways.forEach(([id, name, pool, m], i) => { const xs = run(pool, m, i + 1), chords = write(xs), sig = chords.map((c) => `${c.start}:${c.sym}`).join('|'); if (seen.has(sig)) return; seen.add(sig); res.push({ id, name, why: explain(xs, chords, ns, cuts, id), chords }); });
  return res;
}
/** Counts what is really there, so the sentence is true for this line. */
function explain(xs: Under[], cs: Chord[], ns: Note[], cuts: Range[], id: string): string {
  const root = xs.filter((x) => x.on && x.bass === x.c.root).length, all = xs.length, inside = ns.filter((n) => { const i = cuts.findIndex((r) => n.t >= r.a - 60 && n.t < r.b - 60), c = xs[Math.max(0, i)].c; return c.ints.some((q) => mod(c.root + q) === mod(Math.round(n.p))); }).length, falls = xs.slice(1).filter((x, i) => mod(x.c.root - xs[i].c.root) === 5).length, turned = xs.find((x) => x.bass !== x.c.root), fit = `低音有 ${Math.round((inside / ns.length) * 100)}% 的音在和弦裡`;
  if (id === 'under') return `${all} 段裡有 ${root} 段，低音就是和弦的根音；${fit}。`; if (id === 'float') return turned ? `例如 ${NAMES[turned.bass]} 在低音，上面卻是 ${turned.c.sym}：同一個音換了身分；${fit}。` : `低音大多還是根音，但和弦換得比較多；${fit}。`;
  return falls ? `和弦有 ${falls} 次往下五度推進，一個帶出下一個；${fit}。` : `換成七和弦，低音不變，上面的顏色比較濃；${cs.length} 個和弦，${fit}。`;
}

/** Three sketches of a melody over a finished bass: few notes, moving when the bass rests, high enough to stay out of its way. */
export function topline(line: Note[], g: Ground, o: { range?: Range; seed?: number; register?: [number, number] } = {}): Take[] {
  const r = o.range ?? { a: 0, b: g.len }, bs = bars(r), end = Math.min(r.b, g.len), seed = (o.seed ?? 1) * 17 + 2, [lo, hi] = o.register ?? [60, 79], bass = sortNotes(line.filter((n) => n.art !== 'ghost')), ask = { ground: { ...g, melody: null }, line: [] as Note[], range: r }, mid = (lo + hi) / 2;
  const onBass = (t: number) => bass.some((n) => Math.abs(unclock(n.t, g.feel) - t) < E8 * 0.6), lane = { id: 'bass', name: '', role: 'bass' as const, inst: null as never, notes: bass, gain: 1, pan: 0 }, against = motion(lane, g.feel, -1, 0.7);
  const mk = (id: string, name: string, why: string, on: (b: number, i: number) => number[], o2: { hold: number; span: [number, number]; leap: number; peak: number; same?: number }) => {
    const slots: Slot[] = room(bs.flatMap((b, i) => on(b, i).map((x) => b * BAR + x * BEAT)), end, o2.hold, (t) => [0.6, 0.66, 0.7, 0.74][weight(t)]).map((s) => { const h = harmAt(g, clock(s.t, g.feel)), firm = weight(s.t) >= 2 || s.d >= BEAT * 1.4 || harms(g).some((x) => Math.abs(x.start - s.t) < 60), under = bass.find((n) => n.t <= s.t + 30 && n.t + n.d > s.t + 30), low = under ? mod(Math.round(under.p)) : -1; const up = h.solid.filter((c) => c !== low); return { ...s, d: Math.min(s.d, 3 * BEAT), only: firm ? (up.length ? up : h.solid) : h.scale }; });
    const first = bs[0], L = 4, w = taste({ step: 1, leap: o2.leap, repeat: 0.15, octave: 0, drift: 0, lead: 0.3, chord: 0.8, scale: 1, home: o2.span, range: [lo, hi] });
    // one arch over four bars; its highest place comes once
    const curve = (s: Slot, p: number) => { const x = ((s.t / BAR - first) % L) / L, want = o2.span[0] + (o2.span[1] - o2.span[0]) * (x < o2.peak ? 0.35 + 0.65 * (x / o2.peak) : 1 - 0.75 * ((x - o2.peak) / (1 - o2.peak))); return Math.abs(p - want) * 0.22; };
    const notes = compose(ask, slots, w, { tag: `top-${id}`, seed: seed + id.length, noise: 0.5, before: mid, after: null, unary: (i, p) => (i < 0 ? 0 : curve(slots[i], p)), extra: (i, q, p) => (i < 0 ? 0 : against(slots[i], slots[i - 1], q, p) + (Math.abs(p - q) > 9 ? 3 : 0)) }); return take(`top-${id}`, name, why, notes);
  };
  const open = (b: number, xs: number[], n: number) => { const f = xs.filter((x) => !onBass(b * BAR + x * BEAT)); return (f.length >= Math.min(2, n) ? f : xs).slice(0, n).sort((x, y) => x - y); };
  return distinct([
    mk('long', '長長的幾個音', '一小節最多兩個音，第四小節休息，把動作留給低音。', (_, i) => [[0, 2.5], [0], [0, 2], []][i % 4], { hold: 0.95, span: [mid - 5, mid + 6], leap: 0.5, peak: 0.55 }),
    mk('between', '低音停下才唱', '盡量在低音沒有起音的地方開口，兩小節一句。', (b, i) => (i % 2 ? open(b, [0, 1.5], 1) : open(b, [0.5, 1, 1.5, 2, 2.5, 3, 3.5], 4)), { hold: 0.9, span: [mid - 4, mid + 7], leap: 0.35, peak: 0.6 }),
    mk('small', '小小一句', '同一個短節奏講兩次，再換一個比較長的收尾。', (_, i) => [[0.5, 1, 1.5, 2.5], [0.5, 1, 1.5, 2.5], [0.5, 1, 1.5, 2, 3], [0]][i % 4], { hold: 0.88, span: [mid - 6, mid + 4], leap: 0.45, peak: 0.5 }),
  ], r, 0.08);
}
