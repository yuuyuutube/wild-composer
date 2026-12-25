/** What is played when you listen: one note, a phrase, chords, a bass line, or a seat in a whole piece. Pure: sound + where → a Plan. */
import type { Instrument } from '@kit/instrument';
import { line } from '@kit/line';
import { plan, type Plan } from '@kit/play';
import { songGround } from '@kit/songs';
import { BAR, BEAT, chordAt, mod } from '@kit/theory';
import type { Ground, Lane, LaneRole, Note } from '@kit/types';
import { DEMOS, demoNotes, specimenById } from '../library';

export type Ear = 'one' | 'legato' | 'chords' | 'phrase' | 'bass' | 'song';
export const EARS: Array<{ id: Ear; name: string }> = [{ id: 'one', name: '單音' }, { id: 'legato', name: '連奏' }, { id: 'chords', name: '和弦' }, { id: 'phrase', name: '樂句' }, { id: 'bass', name: '低音' }, { id: 'song', name: '在歌裡' }];
export type Seat = 'melody' | 'answer' | 'harmony' | 'pad' | 'rhythm' | 'bass';
export const SEATS: Array<{ id: Seat; name: string; about: string }> = [
  { id: 'melody', name: '主奏', about: '站在最前面唱。太薄會被蓋掉，太搶會累。' },
  { id: 'answer', name: '回應', about: '在主旋律停下來的地方接一句，要聽得出是另一個人。' },
  { id: 'harmony', name: '和聲', about: '墊著旋律。單獨聽很豐富的聲音，放在這裡常常太滿。' },
  { id: 'pad', name: '鋪底', about: '整段都在，幾乎聽不見，拿掉才發現少了它。' },
  { id: 'rhythm', name: '節奏', about: '短、準、不留尾巴，跟鼓卡在一起。' },
  { id: 'bass', name: '低音', about: '撐住和弦。起音清楚、低頻不糊比好聽更重要。' },
];
export type Touch = 'soft' | 'mid' | 'hard' | 'grow';
export type Length = 'short' | 'mid' | 'long';
export const VEL: Record<Touch, number> = { soft: 0.32, mid: 0.7, hard: 1, grow: 0.7 };
/** The lane that plays the sound on the wheel, in every plan. */
export const ME = 'me';

const lane = (inst: Instrument, notes: Note[], x: Partial<Lane> = {}): Lane => ({ id: ME, name: inst.name, role: 'melody', inst, notes, gain: 0.8, pan: 0, ...x });
/** Whole octaves only, so the music stays the same music. */
export function octaveFor(notes: Note[], i: Instrument): number {
  if (!notes.length) return 0; const [a, b] = i.play.sweet, [lo, hi] = i.play.range, ps = notes.map((n) => n.p), mn = Math.min(...ps), mx = Math.max(...ps); let best = 0, cost = Infinity;
  for (let k = -4; k <= 4; k++) { const l = mn + k * 12, h = mx + k * 12, c = Math.max(0, lo - l) * 9 + Math.max(0, h - hi) * 9 + Math.max(0, a - l) + Math.max(0, h - b) + Math.abs(k) * 0.4; if (c < cost) { cost = c; best = k; } }
  return best * 12;
}
export const homeOf = (i: Instrument): number => { const d = specimenById(i.id)?.demo.pitch, m = Math.round((i.play.sweet[0] + i.play.sweet[1]) / 2); return d ?? m - mod(m) + (mod(m) > 6 ? 12 : 0); };
const phraseOf = (i: Instrument) => specimenById(i.id)?.demo.phrase ?? (i.roles[0] === 'bass' ? 'bass' : i.roles[0] === 'pad' ? 'long' : 'melody');

/** The notes belong to the leader; another sound plays them as they are, and only moves by whole octaves when it cannot reach them. */
const fit = (ns: Note[], i: Instrument): Note[] => { if (ns.every((n) => n.p >= i.play.range[0] && n.p <= i.play.range[1])) return ns; const o = octaveFor(ns, i); return o ? ns.map((n) => ({ ...n, p: n.p + o })) : ns; };

export interface One { pitch: number | null; len: Length; touch: Touch }
export function onePlan(i: Instrument, o: One, lead = i): Plan {
  const p = o.pitch ?? homeOf(lead), n = o.len === 'short' ? 8 : o.len === 'mid' ? 4 : 2, step = (2 * BAR) / n, d = o.len === 'short' ? 200 : o.len === 'mid' ? step * 0.8 : step * 0.82;
  return plan({ bpm: 96, len: 2 * BAR, lanes: [lane(i, (o.pitch === null ? fit : (x: Note[]) => x)(Array.from({ length: n }, (_, k) => ({ id: `o${k}`, t: k * step, d: Math.round(d), p, v: o.touch === 'grow' ? 0.2 + (0.8 * k) / (n - 1) : VEL[o.touch] })), i))] });
}
/** Steps and one leap, each note touching the next: what glides, glides here. */
function legatoPlan(i: Instrument, lead = i): Plan {
  const h = homeOf(lead), rows: Array<[number, number, number]> = [[0, 1, 0], [1, 1, 2], [2, 1, 3], [3, 1, 7], [4, 0.5, 5], [4.5, 0.5, 3], [5, 1, 2], [6, 2, 0]];
  const ns: Note[] = rows.map(([t, d, p], k) => ({ id: `l${k}`, t: t * BEAT, d: Math.round(d * BEAT + (k < rows.length - 1 ? 40 : -90)), p: h + p, v: 0.72, art: 'legato' })); const o = octaveFor(ns, lead); return plan({ bpm: 88, len: 2 * BAR, lanes: [lane(i, fit(ns.map((n) => ({ ...n, p: n.p + o })), i))] });
}
/** One voice cannot play a chord, so its notes are played one after another. */
export const broken = (ns: Note[]): Note[] => { const at = new Map<number, Note[]>(); for (const n of ns) at.set(n.t, [...(at.get(n.t) ?? []), n]); return [...at.values()].flatMap((c) => { const s = [...c].sort((a, b) => a.p - b.p), step = Math.max(120, Math.min(480, s[0].d / s.length)); return s.map((n, k) => ({ ...n, t: n.t + Math.round(k * step), d: Math.round(k === s.length - 1 ? Math.max(step, n.d - k * step) : step) })); }); };
function phrase(i: Instrument, id: keyof typeof DEMOS, x: { low?: boolean; lead?: Instrument } = {}): Plan {
  const lead = x.lead ?? i, d = DEMOS[id], h = homeOf(lead); let ns = demoNotes(id, x.low ? 33 : h); if (id === 'chords' && i.play.voices === 'mono') ns = broken(ns);
  const o = x.low ? (Math.min(...ns.map((n) => n.p)) < lead.play.range[0] ? 12 * Math.ceil((lead.play.range[0] - Math.min(...ns.map((n) => n.p))) / 12) : 0) : octaveFor(ns, lead); return plan({ bpm: d.bpm, len: d.len, lanes: [lane(i, fit(ns.map((n) => ({ ...n, p: n.p + o })), i))] });
}

// ── a seat in a piece of music ──

/** Answers written by hand for the places where these tunes rest. Chord tones on the strong beats; each one closes the sentence before it. */
const ANSWERS: Record<string, string> = {
  // Dbmaj9 | C7b9 | Fm9 | Ebm9 Ab13 | Bbm9 | Eb13 | Abmaj9 C7b9 | Fm9
  'song-second-cup': '-:3 Eb4:.5@60 F4:.5@64 | G4:.5@66 -:2.5 Bb4:.5@60 G4:.5@58 | F4:.5@62 -:3 C5:.5@64 | Bb4:.5@66 -:2.5 Eb4:.5@58 C4:.5@56 | Db4:.75@62 -:2.75 F4:.5@60 | G4:.75@64 -:2.75 Db5:.5@66 | C5:.5@68 -:3.5 | -:2.5 C4:.5@56 Ab3:1@58',
  // Fmaj9 | G/F | Fmaj9 | Em7 | Am9 | Em7/G | G/F | Fmaj9
  'song-under-moon': '-:2 A4:1@52 C5:1@56 | B4:2@58 -:2 | -:2 C5:1@54 A4:1@52 | G4:2@56 -:2 | -:2 E4:1@52 G4:1@56 | B4:2@58 -:2 | -:2 D5:1@56 B4:1@52 | C5:3@56 -:1',
};
export const ANSWER_SONGS = Object.keys(ANSWERS);
/** Pitches struck at the start of every chord, held until the next one. */
function padNotes(g: Ground): Note[] {
  const from = [...g.backing].sort((a, b) => b.notes.length - a.notes.length); return g.chords.flatMap((c, k) => {
    const near = from.flatMap((l) => l.notes).filter((n) => n.t < c.start + c.dur && n.t + n.d > c.start + 1).map((n) => Math.round(n.p)), set = [...new Set(near.length ? near : c.ints.slice(0, 4).map((x) => 48 + mod(c.root) + x))].filter((p) => c.ints.some((x) => mod(c.root + x) === mod(p)) || !near.length).sort((a, b) => a - b).slice(0, 4);
    return set.map((p, j): Note => ({ id: `p${k}-${j}`, t: c.start, d: Math.round(c.dur * 0.98), p, v: 0.5 }));
  });
}
/** Short off-beat stabs from the two top notes of every chord. */
function rhythmNotes(g: Ground): Note[] {
  const pads = padNotes(g), out: Note[] = []; for (let b = 0; b * BAR < g.len; b++) for (const [k, s] of [2, 5, 6, 10, 13, 14].entries()) { const t = b * BAR + s * (BEAT / 4), at = pads.filter((n) => n.t <= t && n.t + n.d > t).map((n) => n.p).sort((x, y) => y - x); const p = at[k % 2]; if (p !== undefined) out.push({ id: `r${b}-${s}`, t, d: 150, p: p + (p < 57 ? 12 : 0), v: k % 3 === 0 ? 0.72 : 0.5 }); } return out;
}
export function answerNotes(g: Ground): Note[] | null { const a = ANSWERS[g.from.key ?? g.id]; return a ? line(a, { id: 'a' }) : null; }

export interface Placed { ground: Ground; seat: Seat; /** Every lane of the piece; the one with the sound on the wheel has id ME. */ lanes: Lane[]; made: boolean }
/** Where a seat is in this piece. null: nobody sits there and nothing can be written for it. */
export function seatLane(g: Ground, s: Seat): Lane | null {
  const mk = (role: LaneRole, name: string, notes: Note[], gain: number): Lane | null => (notes.length ? { id: `made-${s}`, name, role, inst: g.melody?.inst ?? g.backing[0]?.inst ?? g.bass!.inst, notes, gain, pan: 0 } : null);
  if (s === 'melody') return g.melody; if (s === 'bass') return g.bass; if (s === 'harmony') return g.backing.find((l) => l.role === 'harmony') ?? g.backing[0] ?? null;
  if (s === 'pad') return g.backing.find((l) => l.role === 'pad') ?? mk('pad', '鋪底', padNotes(g), 0.34); if (s === 'rhythm') return g.backing.find((l) => l.role === 'rhythm') ?? mk('rhythm', '節奏', rhythmNotes(g), 0.4);
  const a = answerNotes(g); return a && mk('answer', '回應', a, 0.62);
}
export function placeIn(g: Ground, s: Seat, inst: Instrument, cast: Record<string, Instrument> = {}, gain = 1): Placed | null {
  const mine = seatLane(g, s); if (!mine) return null; const all = [...(g.melody ? [g.melody] : []), ...g.backing, ...(g.bass ? [g.bass] : [])], made = !all.includes(mine);
  const lanes = (made ? [...all, mine] : all).map((l) => (l === mine ? { ...l, id: ME, inst, gain: Math.min(1.4, l.gain * gain) } : cast[l.id] ? { ...l, inst: cast[l.id] } : l)); return { ground: g, seat: s, lanes, made };
}
/** The id a lane has in the source. */
export const homeId = (g: Ground, s: Seat) => seatLane(g, s)?.id ?? ME;
export const songPlan = (p: Placed, o: { solo: boolean; mute: string[]; drums: number }): Plan => plan({ bpm: p.ground.bpm, len: p.ground.len, lanes: p.lanes, drums: p.ground.drums, drumGain: 0.55 * o.drums, mute: o.mute, solo: o.solo ? [ME] : [] });
/** Notes a sound cannot reach: said, never moved. */
export const outside = (ns: Note[], i: Instrument) => ({ silent: ns.filter((n) => n.p < i.play.range[0] || n.p > i.play.range[1]).length, edge: ns.filter((n) => n.p < i.play.sweet[0] || n.p > i.play.sweet[1]).length });
export { chordAt };

export function planFor(i: Instrument, ear: Ear, one: One, tune: Ground | null, song: Placed | null, mix: { solo: boolean; mute: string[]; drums: number }, lead = i): Plan {
  if (ear === 'song' && song) return songPlan(song, mix); if (ear === 'one') return onePlan(i, one, lead); if (ear === 'legato') return legatoPlan(i, lead); if (ear === 'chords') return phrase(i, 'chords', { lead }); if (ear === 'bass') return phrase(i, 'bass', { low: true, lead });
  // your own tune is played exactly as written, in its own octave
  if (tune?.melody) return plan({ bpm: tune.bpm, len: tune.len, lanes: [lane(i, tune.melody.notes)] });
  return phrase(i, phraseOf(lead), { lead });
}
/** The short phrase as a piece of music of its own. */
export function phraseGround(i: Instrument, title: string, lead = i): Ground { const p = phrase(i, phraseOf(lead), { lead }), l = p.lanes[0], root = mod(homeOf(lead)); return { id: `phrase-${i.id}`, title, bpm: p.bpm, len: p.len, feel: 'straight', key: { root, scale: l.notes.some((n) => mod(n.p - root) === 4) ? [0, 2, 4, 5, 7, 9, 11] : [0, 2, 3, 5, 7, 9, 10] }, chords: [], chordsFrom: 'none', drums: [], melody: { ...l, id: 'melody' }, backing: [], bass: null, from: { kind: 'none' } }; }
/** A song by id; null when the id is not ours. */
export const groundOfSong = (id: string): Ground | null => { try { return songGround(id); } catch { return null; } };
