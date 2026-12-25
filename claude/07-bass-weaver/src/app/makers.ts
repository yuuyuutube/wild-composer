/** Every way of getting new ideas, as one call each: the work, the stretch to work on and a seed in; named ideas out. Nothing is chosen here. */
import type { LockMode, Profile } from '@kit/profile';
import { BASSISTS, perform } from '../model/players';
import { byMethod, METHODS } from '../model/methods';
import { LOCKS, lockTo, pitchOnly, rhythmOnly } from '../model/lock';
import { counterBass, WAYS } from '../model/melody';
import { foundations } from '../model/read';
import { layPath, paths, walking } from '../model/walk';
import { placeCell } from '../model/cell';
import { cross, mutate, CROSSES } from '../model/breed';
import { distinct, hash } from '../model/core';
import { roll } from '../model/dice';
import { harmonize, riffs, topline } from '../model/hero';
import { CELLS } from '../library';
import type { BreedLock, CellRole, CrossId, DiceId, MelodyWay, MethodId, PathAsk, PathId, Range, StyleId, Take } from '../model/types';
import type { Note } from '@kit/types';
import { ask, guard, sound, withChords, type Idea, type Work } from './work';

const safe = (w: Work, ts: Take[]): Idea[] => ts.map((t) => ({ ...t, notes: guard(w.line, t.notes, w.regions) }));
export const fromMethod = (w: Work, r: Range, seed: number, id: MethodId) => safe(w, byMethod(ask(w, r, seed), id));
export const fromLock = (w: Work, r: Range, seed: number, id: LockMode | 'hybrid', keep: 'pitch' | 'none') => safe(w, lockTo(ask(w, r, seed), id, keep));
export const newRhythms = (w: Work, r: Range, seed: number) => safe(w, rhythmOnly(ask(w, r, seed)));
export const newPitches = (w: Work, r: Range, seed: number) => safe(w, pitchOnly(ask(w, r, seed)));
export const fromPlayer = (w: Work, r: Range, seed: number, p: Profile) => safe(w, perform(p, ask(w, r, seed))).map((t) => ({ ...t, sound: t.sound ?? p.sounds[0] }));
export const fromWay = (w: Work, r: Range, seed: number, id: MelodyWay) => safe(w, counterBass(ask(w, r, seed), id));
export const fromWalk = (w: Work, r: Range, seed: number) => safe(w, walking(ask(w, r, seed)));
export const fromPaths = (w: Work, r: Range, seed: number, q: PathAsk): Array<Idea & { path: PathId }> => paths({ ...q, ground: w.ground, seed }).map((t) => ({ ...t, notes: guard(w.line, layPath(ask(w, r, seed), t), w.regions) }));
export const fromCells = (w: Work, r: Range, by: { role?: CellRole; style?: StyleId }): Idea[] => CELLS.filter((c) => (!by.role || c.role === by.role) && (!by.style || c.styles.includes(by.style)))
  // figures written for a speed like this one first
  .sort((a, b) => off(a.bpm, w.ground.bpm) - off(b.bpm, w.ground.bpm)).map((c) => ({ id: c.id, name: c.name, why: c.hint, sound: c.sounds[0], notes: guard(w.line, placeCell(ask(w, r, 1), c), w.regions) }));
const off = (b: [number, number], x: number) => (x < b[0] ? b[0] - x : x > b[1] ? x - b[1] : 0);
export const kids = (w: Work, r: Range, seed: number, locks: BreedLock[]) => safe(w, mutate(ask(w, r, seed), locks, seed));
export function childOf(w: Work, r: Range, seed: number, other: { name: string; notes: Note[] }, how?: CrossId): { ideas: Idea[]; why: string } {
  const out: Idea[] = []; let why = ''; for (const c of CROSSES) { if (how && c.id !== how) continue; const x = cross(w.line, other.notes, c.id, w.ground, { range: r, line: ask(w, r, seed).line, seed }); if (x.ok) out.push(...safe(w, [x.take]).map((t) => ({ ...t, id: `${t.id}-${c.id}` }))); else why ||= x.why; } return { ideas: out, why };
}
export const throwDice = (w: Work, r: Range, seed: number, id: DiceId) => safe(w, roll(ask(w, r, seed), id));
// ── bass first (§17): each step adds something around the line and never touches the line itself ──
export const fromRiff = (w: Work, r: Range, seed: number) => safe(w, riffs(ask(w, r, seed)));
export const chordsFor = (w: Work): Idea[] => harmonize(w.line, w.ground.key, { len: w.ground.len, feel: w.ground.feel }).map((h) => ({ id: `h-${h.id}`, name: h.name, why: h.why, notes: w.line, ground: withChords(w.ground, h.chords) }));
export const tunesFor = (w: Work, seed: number): Idea[] => topline(w.line, w.ground, { seed }).map((t) => ({ ...t, notes: w.line, ground: { ...w.ground, melody: { id: 'melody', name: '主旋律', role: 'melody', inst: w.ground.melody?.inst ?? sound('snd-felt-piano'), notes: t.notes, gain: 0.7, pan: 0 } } }));
/** Seven basses under one song (§15), and the line as it is now. */
export const grounds = (w: Work, r: Range, seed: number, player: string) => safe(w, foundations(ask(w, r, seed), player));
export const everyPlayer = (w: Work, r: Range, seed: number): Idea[] => [...BASSISTS, ...w.guests].flatMap((p) => { const t = perform(p, ask(w, r, seed), { n: 1 })[0]; return t ? safe(w, [{ ...t, id: `p-${p.id}`, name: p.name, why: p.about, sound: p.sounds[0] }]) : []; });
export const everyLock = (w: Work, r: Range, seed: number): Idea[] => LOCKS.flatMap((l) => { const t = lockTo(ask(w, r, seed), l.id, 'pitch')[0]; return t ? safe(w, [{ ...t, id: `l-${l.id}`, name: l.name, why: l.how }]) : []; });
export const everyWay = (w: Work, r: Range, seed: number): Idea[] => WAYS.flatMap((x) => { const t = counterBass(ask(w, r, seed), x.id)[0]; return t ? safe(w, [{ ...t, id: `w-${x.id}`, name: x.name, why: x.how }]) : []; });
/** 換一種低音: five basses that differ in kind, not in detail. Another press gives five others. */
export function another(w: Work, r: Range, seed: number): Idea[] {
  const a = ask(w, r, seed), pick = <T,>(xs: T[], k: number) => xs[Math.floor(hash(seed, k, 7) * xs.length) % xs.length], ps = [...BASSISTS].sort((x, y) => hash(seed, x.seed, 3) - hash(seed, y.seed, 3)).slice(0, 2), ms = METHODS.filter((m) => !['root', 'free', 'pedal'].includes(m.id)), m1 = pick(ms, 1);
  const cells = CELLS.filter((c) => off(c.bpm, w.ground.bpm) === 0 && (c.feel === 'swing') === (w.ground.feel === 'swing') && !['fill', 'turn', 'wild'].includes(c.role)), c = cells.length ? pick(cells, 2) : null, way = w.ground.melody ? pick(WAYS, 3) : null, one = (t: Take | undefined, id: string, name: string, why: string, sound?: string): Take[] => (t ? [{ ...t, id, name, why, ...(sound ? { sound } : {}) }] : []);
  return safe(w, distinct([...one(byMethod(a, m1.id)[0], `x-${m1.id}`, m1.name, m1.use), ...ps.slice(0, 1).flatMap((p) => one(perform(p, a, { n: 1 })[0], `x-${p.id}`, p.name, p.about, p.sounds[0])), ...(c ? one(take(c.id, placeCell(a, c)), `x-${c.id}`, c.name, c.hint, c.sounds[0]) : []), ...(way ? one(counterBass(a, way.id)[0], `x-${way.id}`, way.name, way.how) : []), ...ps.slice(1).flatMap((p) => one(perform(p, a, { n: 1 })[0], `x-${p.id}`, p.name, p.about, p.sounds[0]))], r, 0.1));
}
const take = (id: string, notes: Note[]): Take => ({ id, name: '', why: '', notes });
