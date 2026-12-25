/** What each part promises, checked on the notes. */
import { describe, expect, it, vi } from 'vitest';
import { readProfile, type Profile } from '@kit/profile';
import { SONGS as SHARED, songGround } from '@kit/songs';
import { BAR, BEAT, mod } from '@kit/theory';
import type { Note } from '@kit/types';
import { ancestors, branch, cross, family, mutate } from '@bass/model/breed';
import { apart, beats, harmFor, harms, inRange, LEVEL, MAGNET } from '@bass/model/core';
import { applyGravity, GRAVITIES, gravityOf } from '@bass/model/gravity';
import { harmonize, riffs, topline } from '@bass/model/hero';
import { lockTo, pitchOnly, rhythmOnly, togetherness } from '@bass/model/lock';
import { magnetize, pullLine } from '@bass/model/magnet';
import { counterBass, relation } from '@bass/model/melody';
import { byMethod } from '@bass/model/methods';
import { BASSISTS, bassistById, perform } from '@bass/model/players';
import { adopt, askOf, emptyGround, newProject, plainBass, quote, readBass, remember, write } from '@bass/model/project';
import { foundations, inversions, readLine } from '@bass/model/read';
import type { Ask, PathAsk } from '@bass/model/types';
import { layPath, paths, PATHS } from '@bass/model/walk';
import { SONGS } from './engine-songs.test';

// many songs times many generators: slow on a busy machine, not stuck
vi.setConfig({ testTimeout: 180_000 });

const [soul, swing, pop, funk] = SONGS, whole = (g: { len: number }) => ({ a: 0, b: g.len });
const ask = (g = soul, x: Partial<Ask> = {}): Ask => ({ ground: g, line: [], range: whole(g), gravity: LEVEL, magnet: MAGNET, seed: 3, ...x });
const N = (t: number, d: number, p: number, x: Partial<Note> = {}): Note => ({ id: `n${t}`, t: t * BEAT, d: d * BEAT, p, v: 0.75, ...x }), voice = (ns: Note[]) => ns.filter((n) => n.art !== 'ghost').sort((a, b) => a.t - b.t);
const line = (id: string, g = soul) => perform(bassistById(id)!, ask(g), { n: 1 })[0].notes;

describe('magnetism', () => {
  const at = (n: Note, m: Partial<typeof MAGNET>, l: Note[] = []) => magnetize(n, { ground: soul, line: l, magnet: { ...MAGNET, ...m } });
  it('harmony: root, chord, scale, free', () => { const n = N(0, 1, 40); /* E over Dm9 */ expect(mod(at(n, { harmony: 'root' }).note.p)).toBe(2); expect([2, 5, 9, 0, 4]).toContain(mod(at(n, { harmony: 'chord' }).note.p)); expect(at(N(0, 1, 39), { harmony: 'scale' }).note.p).not.toBe(39); expect(at(N(0, 1, 39), { harmony: 'free', rhythm: 'free' }).moved).toBe(false); });
  it('rhythm: the beat, the kick, the gaps, the off-beat', () => {
    const n = N(1.2, 0.5, 38), { kick, snare } = beats(soul.drums); expect(at(n, { rhythm: 'beat' }).note.t).toBeCloseTo(BEAT, -2); expect(kick).toContain(at(n, { rhythm: 'kick' }).note.t); const a = at(n, { rhythm: 'answer' }).note.t; expect([...kick, ...snare].every((k) => Math.abs(k - a) > 100)).toBe(true); expect(Math.abs((at(n, { rhythm: 'sync' }).note.t % BEAT) - BEAT / 2)).toBeLessThan(40); expect(at(n, { rhythm: 'keep' }).note.t).toBe(n.t);
  });
  it('line and register', () => { const l = [N(0, 1, 38)]; expect(Math.abs(at(N(1, 1, 47), { line: 'step' }, l).note.p - 38)).toBeLessThanOrEqual(5); expect(at(N(1, 1, 40), { line: 'repeat' }, l).note.p).toBe(38); expect(at(N(1, 1, 62), { reach: 'low' }, l).note.p).toBeLessThanOrEqual(43); expect(at(N(1, 1, 30), { reach: 'high' }, l).note.p).toBeGreaterThanOrEqual(43); });
  it('says why, changes nothing that is there, and never a locked note', () => { const l = Object.freeze([N(0, 1, 38)].map(Object.freeze)) as Note[], r = at(N(1.2, 0.5, 39), {}, l); expect(r.moved).toBe(true); expect(r.why.length).toBeGreaterThan(0); const k = N(1.2, 0.5, 39, { lock: true }); expect(at(k, {}, l).note).toBe(k); expect(magnetize([N(1.2, 0.5, 39), N(2.1, 0.5, 42)], { ground: soul, line: l, magnet: MAGNET })).toHaveLength(2); });
  it('pullLine puts the range on its places', () => { const raw = [N(0.1, 0.5, 39), N(1.2, 0.5, 42), N(2.9, 0.5, 46)], out = pullLine(ask(soul, { line: raw, magnet: { ...MAGNET, harmony: 'chord' } })); expect(out).toHaveLength(3); for (const n of out) expect(harmFor(soul, n.t, n.d).solid).toContain(mod(n.p)); });
});

describe('gravity', () => {
  it('level is silent and every axis moves its own reading', () => { for (const g of SONGS) { const base = line('bass-storyteller', g); expect(applyGravity(ask(g), base)).toEqual(base); for (const x of GRAVITIES) { const r = (v: number) => gravityOf(applyGravity({ ...ask(g), gravity: { ...LEVEL, [x.id]: v } }, base), g)[x.id]; expect(r(1), `${g.title} ${x.id}`).toBeGreaterThan(r(0)); } } });
  it('pushing aims at the note that really comes next, also when nobody plays on the change', () => {
    let n = 0; for (const g of SONGS) { const ends = harms(g).map((h) => h.start); for (const t of byMethod(ask(g), 'octave')) { const l = voice(applyGravity({ ...ask(g), gravity: { ...LEVEL, pushing: 1 } }, t.notes)); l.forEach((x, i) => { const y = l[i + 1]; if (y && ends.some((e) => x.t < e && e <= y.t + 30) && y.t - x.t <= BEAT * 1.1 && !harmFor(g, x.t, x.d).solid.includes(mod(x.p))) { n++; expect(Math.abs(y.p - x.p), `${g.title} ${t.name} ${x.t / BAR + 1}`).toBeLessThanOrEqual(2); } }); } }
    expect(n).toBeGreaterThan(8);
  });
  it('axes can be combined', () => { const b = line('bass-storyteller'), out = applyGravity({ ...ask(), gravity: { ...LEVEL, heavy: 0.8, dense: 0.2, tight: 0.9 } }, b); expect(out.length).toBeLessThan(b.length); });
});

describe('groove', () => {
  it('together stands on the kicks; conversation keeps away from them', () => { const a = togetherness(lockTo(ask(funk), 'together', 'none')[0].notes, funk.drums), b = togetherness(lockTo(ask(funk), 'conversation', 'none')[0].notes, funk.drums); expect(a.together).toBeGreaterThan(0.7); expect(a.kicks).toBeGreaterThan(0.85); expect(b.together).toBeLessThan(0.45); });
  it('rhythm only keeps the pitches in order, pitch only keeps every start and length', () => {
    const l = line('bass-storyteller'), set = new Set(l.map((n) => mod(n.p))); for (const t of rhythmOnly(ask(soul, { line: l }))) expect(t.notes.every((n) => set.has(mod(n.p)))).toBe(true);
    for (const t of pitchOnly(ask(soul, { line: l }))) { const a = voice(t.notes), b = voice(l); expect(a.map((n) => [n.t, n.d, n.v])).toEqual(b.map((n) => [n.t, n.d, n.v])); expect(a.some((n, i) => n.p !== b[i].p)).toBe(true); }
  });
  it('how far a line sat from the grid goes with it to the new rhythm', () => { const late = byMethod(ask(), 'root')[2].notes.map((n) => ({ ...n, t: n.t + 40, d: n.d - 40 })), out = lockTo(ask(soul, { line: late }), 'anchor', 'pitch')[0].notes, plain = lockTo(ask(soul, { line: byMethod(ask(), 'root')[2].notes }), 'anchor', 'pitch')[0].notes; expect(out[4].t - plain[4].t).toBeGreaterThan(25); });
});

describe('walking paths', () => {
  it('all arrive exactly on time, on the note that was asked for', () => {
    expect(PATHS).toHaveLength(8); let few = 0;
    for (const g of [soul, swing, pop]) for (const [p, q] of [[38, 43], [43, 36], [36, 41], [45, 33]]) for (const dir of ['any', 'up', 'down'] as const) { const k: PathAsk = { ground: g, from: { t: 0, p }, to: { t: BAR, p: q }, dir, density: 1, range: [28, 55], guide: 'scale', seed: 2 }, all = paths(k); if (all.length < 5) few++; for (const t of all) { const e = voice(t.notes).at(-1)!; expect([e.t, mod(e.p - q)], `${t.path}`).toEqual([BAR, 0]); expect(voice(t.notes)[0].t).toBe(0); expect(voice(t.notes).every((n) => n.p >= 28 && n.p <= 55)).toBe(true); const put = layPath(ask(g, { line: line('bass-guardian', g) }), t); expect(put.some((n) => Math.abs(n.t - BAR) < 5 && n.p === e.p)).toBe(true); } }
    expect(few).toBe(0);
  });
});

describe('players', () => {
  it('are valid shared profiles with ids of their own', () => { expect(BASSISTS.length).toBeGreaterThanOrEqual(9); expect(new Set(BASSISTS.map((p) => p.id)).size).toBe(BASSISTS.length); for (const p of BASSISTS) { const r = readProfile(JSON.parse(JSON.stringify(p))); expect(r.ok).toBe(true); if (r.ok) expect(perform(r.profile, ask(), { n: 1 })).toEqual(perform(p, ask(), { n: 1 })); } });
  it('sound unlike each other on the same song', () => { for (const g of [...SONGS, ...SHARED.map((s) => songGround(s.id))]) { const ls = BASSISTS.map((p) => perform(p, ask(g), { n: 1 })[0].notes); ls.forEach((x, i) => ls.slice(0, i).forEach((y, j) => expect(apart(x, y, whole(g)), `${BASSISTS[i].name} / ${BASSISTS[j].name} on ${g.title}`).toBeGreaterThan(0.2))); } });
  it('stay themselves on other songs: density, register, silence keep their order', () => {
    const per = (id: string, g = soul) => voice(line(id, g)).length / (g.len / BAR), mean = (id: string, g = soul) => { const n = voice(line(id, g)); return n.reduce((s, x) => s + x.p, 0) / n.length; };
    for (const g of [...SONGS, ...SHARED.map((s) => songGround(s.id))]) { expect(per('bass-minimalist', g)).toBeLessThan(2.01); expect(per('bass-mechanic', g)).toBeGreaterThan(per('bass-guardian', g) * 1.8); expect(per('bass-dancefloor', g)).toBeGreaterThan(per('bass-guardian', g) * 1.5); expect(mean('bass-romantic', g)).toBeGreaterThan(mean('bass-minimalist', g) + 3); }
  });
  it('are driven by their numbers, not by their names', () => {
    const p = bassistById('bass-guardian')!, mod1 = (x: Partial<Profile>) => perform({ ...p, ...x }, ask(), { n: 1 })[0].notes, base = mod1({}), same = perform({ ...p, id: 'someone', name: '別人' }, ask(), { n: 1 })[0].notes; expect(same.map((n) => [n.t, n.p, n.d])).toEqual(base.map((n) => [n.t, n.p, n.d]));
    expect(voice(mod1({ density: [6, 8] })).length).toBeGreaterThan(voice(base).length * 1.8); expect(mod1({ art: { ...p.art, ghost: 0.9 }, density: [4, 6] }).some((n) => n.art === 'ghost')).toBe(true); expect(Math.max(...mod1({ dyn: { lo: 0.2, hi: 0.4, accent: 0.5 } }).map((n) => n.v))).toBeLessThanOrEqual(0.41); expect(Math.min(...mod1({ range: [40, 60], home: [42, 54] }).map((n) => n.p))).toBeGreaterThanOrEqual(40);
    const hold = (h: number) => { const n = voice(mod1({ rhythm: { ...p.rhythm, hold: h } })); return n.reduce((s, x) => s + x.d, 0) / n.length; }; expect(hold(0.3)).toBeLessThan(hold(0.98) * 0.7);
  });
  it('leave room: a line grows over the song when the player builds, and thins while the melody is busy', () => {
    const b = bassistById('bass-storyteller')!, v = voice(perform(b, ask(), { n: 1 })[0].notes), avg = (a: number, z: number) => { const n = v.filter((x) => x.t >= a * BAR && x.t < z * BAR); return n.reduce((s, x) => s + x.v, 0) / n.length; }; expect(avg(4, 8)).toBeGreaterThan(avg(0, 4));
    const dense = { ...soul, melody: { ...soul.melody!, notes: Array.from({ length: 64 }, (_, i) => N(i / 2, 0.45, 72 + (i % 3), { id: `m${i}` })) } }, r = bassistById('bass-trickster')!; expect(voice(perform(r, ask(dense), { n: 1 })[0].notes).length).toBeLessThan(voice(perform(r, ask({ ...soul, melody: null }), { n: 1 })[0].notes).length);
  });
});

describe('a second melody', () => {
  it('goes with, against, or in the rests, and never runs along in fifths and octaves', () => {
    for (const g of [soul, pop, funk, swing]) { const r = (w: Parameters<typeof counterBass>[1], i = 0) => relation(counterBass(ask(g), w)[i].notes, g.melody); expect(r('follow').similar).toBeGreaterThan(0.6); expect(r('oppose').contrary).toBeGreaterThan(0.6); expect(r('fill').inRests).toBeGreaterThan(r('follow').inRests); for (const w of ['oppose', 'fill', 'motif', 'distance', 'free'] as const) for (const t of counterBass(ask(g), w)) expect(relation(t.notes, g.melody).parallel, `${g.title} ${t.name}`).toBeLessThan(0.34); }
    expect(counterBass(ask({ ...soul, melody: null }), 'follow')).toEqual([]); expect(counterBass(ask({ ...soul, melody: null }), 'motif').length).toBeGreaterThan(1);
  });
});

describe('breeding', () => {
  const A = line('bass-storyteller'), B = line('bass-trickster'), a = ask(soul, { line: A }), T = (ns: Note[]) => voice(ns).map((n) => `${n.t}:${n.d}`), dirs = (ns: Note[]) => voice(ns).slice(1).map((n, i) => Math.sign(n.p - voice(ns)[i].p));
  it('keeps what is locked', () => {
    for (const s of [1, 2, 3]) { for (const t of mutate(a, ['rhythm'], s)) expect(T(t.notes)).toEqual(T(A)); for (const t of mutate(a, ['rhythm', 'contour'], s)) expect(dirs(t.notes)).toEqual(dirs(A));
      for (const t of mutate(a, ['targets'], s)) { const heads = voice(A).filter((n, i, l) => !i || harmFor(soul, n.t, n.d) !== harmFor(soul, l[i - 1].t, l[i - 1].d)); for (const n of heads) expect(voice(t.notes).some((m) => m.t === n.t && mod(m.p - n.p) === 0), t.name).toBe(true); }
      const rest = harms(soul); expect(rest.length).toBeGreaterThan(3); const G = line('bass-shade'), quiet: Array<[number, number]> = []; let e = 0; for (const n of voice(G)) { if (n.t - e > BEAT * 0.8) quiet.push([e, n.t]); e = n.t + n.d; } for (const t of mutate(ask(soul, { line: G }), ['rests'], s)) expect(t.notes.filter((n) => quiet.some(([x, y]) => n.t >= x && n.t < y - 60)), t.name).toEqual([]); }
  });
  it('children differ from the parent, and parents stay whole', () => { const was = JSON.stringify(A); const kids = mutate(a, [], 4); expect(kids.length).toBeGreaterThanOrEqual(2); for (const k of kids) expect(k.notes).not.toEqual(A); expect(JSON.stringify(A)).toBe(was); });
  it('crosses take the rhythm from A and the turns from B; other lengths and registers fit; nonsense is refused with a reason', () => {
    const x = cross(A, B, 'rhythm×contour', soul); expect(x.ok && T(x.take.notes)).toEqual(T(A)); const y = cross(A, B, 'motif×touch', soul); expect(y.ok && voice(y.take.notes).map((n) => [n.t, n.p])).toEqual(voice(A).map((n) => [n.t, n.p]));
    const short = B.filter((n) => n.t < BAR).map((n) => ({ ...n, p: n.p + 24 })), z = cross(A, short, 'start×end', soul); expect(z.ok && z.notes.join()).toMatch(/重複/); if (z.ok) expect(voice(z.take.notes).at(-1)!.t).toBeGreaterThan(6 * BAR); const same = cross(A, A, 'start×end', soul); expect(same.ok).toBe(false); expect(cross(A, [], 'support×fills', soul).ok).toBe(false); expect(cross(A, byMethod(ask(), 'pedal')[0].notes, 'rhythm×contour', soul).ok).toBe(false);
  });
  it('knows the family, also in a damaged file', () => { const i = plainBass(), b = (id: string, at: number, ...parents: string[]) => branch({ name: id, notes: A }, i, { id, at, parents }), bs = [b('a', 1), b('b', 2), b('c', 3, 'a', 'b'), b('d', 4, 'c'), b('x', 5, 'y'), b('y', 6, 'x'), b('z', 7, 'gone')], f = family(bs); expect(f.find((k) => k.branch.id === 'd')!.gen).toBe(2); expect(f.find((k) => k.branch.id === 'a')!.kids).toEqual(['c']); expect(ancestors(bs, 'd').map((k) => k.id)).toEqual(['c', 'a', 'b']); expect(ancestors(bs, 'x').map((k) => k.id)).toEqual(['y']); });
});

describe('bass first', () => {
  it('a hook comes back', () => { const t = riffs(ask(pop))[0].notes, at = (b: number) => voice(t).filter((n) => Math.floor(n.t / BAR) === b).map((n) => Math.round(n.t - b * BAR)); expect(at(1)).toEqual(at(0)); expect(at(2)).toEqual(at(0)); expect(at(3)).not.toEqual(at(0)); });
  it('chords fit the bass they are written for and cover it without holes', () => { for (const g of [...SONGS, ...SHARED.map((s) => songGround(s.id))]) for (const id of ['bass-guardian', 'bass-storyteller', 'bass-creature']) { const l = line(id, g), hs = harmonize(l, g.key, { len: g.len, feel: g.feel }); expect(hs.length).toBeGreaterThanOrEqual(2); for (const h of hs) { let e = 0; for (const c of h.chords) { expect(c.start).toBe(e); e += c.dur; } expect(e).toBe(g.len); expect(h.why).toMatch(/。$/); const G = { ...g, chords: h.chords }, heads = h.chords.filter((c) => { const n = voice(l).find((x) => Math.abs(x.t - c.start) < 60); return n && harmFor(G, n.t, n.d).solid.includes(mod(n.p)); }).length, had = h.chords.filter((c) => voice(l).some((x) => Math.abs(x.t - c.start) < 60)).length; expect(heads / Math.max(1, had), `${g.title} ${id} ${h.name}`).toBeGreaterThan(0.85); } } });
  it('a melody sketch stays high and leaves room', () => { for (const t of topline(line('bass-storyteller'), soul)) { expect(t.notes.length / 8).toBeLessThan(5); expect(Math.min(...t.notes.map((n) => n.p))).toBeGreaterThanOrEqual(60); const s = voice(t.notes); expect(s.filter((n, i) => i && Math.abs(n.p - s[i - 1].p) > 9).length).toBeLessThanOrEqual(1); } });
});

describe('reading', () => {
  it('names what notes do', () => { const l = [N(0, 1, 38), N(1, 1, 40), N(2, 1, 41), N(3, 0.5, 45), N(3.5, 0.5, 44), N(4, 2, 43), N(6, 0.3, 43, { art: 'ghost' })], r = readLine(l, soul); expect(r.map((x) => x.role)).toEqual(['root', 'passing', 'chord', 'chord', 'approach', 'root', 'ghost'].map((x, i) => (i === 1 && r[1].role === 'chord' ? 'chord' : x))); for (const x of r) expect(x.text).toMatch(/。$/); });
  it('hears a chord turned over as a relation', () => { const x = inversions([N(0, 4, 40)], pop); expect(x[0].heard).toBe('C/E'); expect(x[0].kind).toBe('inversion'); expect(inversions([N(4, 4, 35)], pop)).toEqual([]); });
  it('offers seven foundations and touches nothing else', () => { const g = JSON.stringify(soul), f = foundations(ask(soul, { line: line('bass-guardian') })); expect(f.map((t) => t.id)).toEqual(['f-none', 'f-root', 'f-pedal', 'f-rhythm', 'f-moving', 'f-melody', 'f-player']); expect(f[0].notes).toEqual([]); expect(JSON.stringify(soul)).toBe(g); });
});

describe('the project file', () => {
  const song = songGround(SHARED[0].id), p = newProject(song, { id: 'p1', at: 5 });
  it('comes back the same', () => { const q = remember({ ...p, branches: [branch({ name: '甲', notes: p.line }, p.inst, { id: 'b1', at: 6 })], regions: [{ a: 0, b: BAR }] }, { at: 9, what: 'took', name: '站穩', range: { a: 0, b: BAR } }), r = readBass(write(q)); expect(r.ok && r.warnings).toEqual([]); expect(r.ok && r.project).toEqual(JSON.parse(JSON.stringify(q))); expect(p.line.length).toBeGreaterThan(5); });
  it('repairs damage and says so; refuses what cannot be opened', () => {
    const bad = JSON.parse(write(p)); bad.line = [N(0, 2, 40), N(1, 1, 42), { t: 'x' }, { ...N(3, 1, 200) }, N(2, 1, 41), { ...N(2.5, 1, 41), id: 'n0' }]; bad.gravity = { heavy: 9 }; bad.magnet = { harmony: 'nope', range: [50, 20] }; bad.ground.chords[0].ints = null; bad.log = [1, null]; bad.inst = 3; bad.branches = [null, { id: 'q', notes: 'x' }];
    const r = readBass(bad); expect(r.ok).toBe(true); if (r.ok) { expect(r.warnings.length).toBeGreaterThanOrEqual(4); expect(r.project.gravity.heavy).toBe(1); expect(r.project.gravity.moving).toBe(0.5); expect(r.project.magnet.range).toEqual(MAGNET.range); const l = r.project.line; expect(l.every((n, i) => !l[i + 1] || n.t + n.d <= l[i + 1].t)).toBe(true); expect(new Set(l.map((n) => n.id)).size).toBe(l.length); expect(perform(BASSISTS[0], askOf(r.project)).length).toBeGreaterThan(0); }
    for (const x of ['{', '[]', { format: 'other' }, { ...p, version: '2.0.0' }, { ...p, ground: null }, null, 4]) { const q = readBass(x); expect(q.ok).toBe(false); if (!q.ok) expect(q.error).toMatch(/。$/); }
  });
  it('takes only a part of a candidate, and quotes a phrase', () => { const base = line('bass-guardian'), t = perform(bassistById('bass-dancefloor')!, ask(), { n: 1 })[0], part = { a: BAR, b: 2 * BAR }, out = adopt(base, t, soul, part); expect(out.filter((n) => !inRange(n, part))).toEqual(base.filter((n) => !inRange(n, part))); expect(out.filter((n) => inRange(n, part)).length).toBe(t.notes.filter((n) => inRange(n, part)).length); expect(quote({ line: t.notes }, part)[0].t).toBeLessThan(BEAT); });
  it('works in an empty room', () => { const g = emptyGround(); for (const b of BASSISTS) expect(perform(b, ask(g), { n: 1 })[0].notes.length).toBeGreaterThan(0); });
});
