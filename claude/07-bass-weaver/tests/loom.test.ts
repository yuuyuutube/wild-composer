import { describe as group, expect, it } from 'vitest';
import type { Note } from '@kit/types';
import { spell } from '@kit/line';
import { boundsOf, chordFor, degreeName, frameOf, hitNote, inBox, pitchAt, rowsOf, stepOf, T, unit, winOf, X, yOf, zoneAt, zoomAt, type View } from '../src/ui/loom/layout';
import { add, bend, copy, describe, erase, gridAt, move, over, pin, plainSketch, plainSnap, press, settle, slideInto, step, stretch, tidy } from '../src/ui/loom/gesture';
import { joined, onYarn, rideAt, yarnOf } from '../src/ui/loom/yarn';
import { ties } from '../src/ui/loom/paint';
import { SONGS, songGround } from '@kit/songs';
import { CELLS } from '../src/library';
import { fitCell } from '../src/model/cell';
import { samples } from '../src/ui/loom/samples';

const n = (id: string, t: number, d: number, p: number, x: Partial<Note> = {}): Note => ({ id, t, d, p, v: 0.7, ...x }), set = (...i: string[]) => new Set(i), show = { chords: true, drums: true, melody: true, backing: false }, LEN = 3840 * 4;
const frozen = <A,>(x: A): A => { if (x && typeof x === 'object') { Object.freeze(x); Object.values(x).forEach(frozen); } return x; };
const VIEWS: View[] = ['pitch', 'degree', 'interval', 'simple'];

group('heights', () => {
  it('reads a point back as the pitch drawn there, in every view and over every chord', () => {
    for (const s of samples) for (const [w, h] of [[1000, 620], [366, 420]]) for (const v of VIEWS) { const f = frameOf(w, h, show), b = boundsOf(v, s.ground, [s.line]); for (const m of s.line) { const y = yOf(f, b, unit(v, s.ground, m.p, m.t)); expect(pitchAt(v, s.ground, f, b, y, m.t), `${s.id} ${v} ${m.id}`).toBe(m.p); expect(y).toBeGreaterThan(f.main.y); expect(y).toBeLessThan(f.main.y + f.main.h); } }
  });
  it('never turns up into down', () => { for (const s of samples) for (const v of VIEWS) for (const c of s.ground.chords) for (let p = 24; p < 59; p++) expect(unit(v, s.ground, p + 1, c.start)).toBeGreaterThan(unit(v, s.ground, p, c.start)); });
  it('puts every root on the same row of the degree and interval views', () => { const s = samples.find((x) => x.id === 'sing')!; for (const v of ['degree', 'interval'] as const) for (const c of s.ground.chords) { expect(Math.abs(unit(v, s.ground, 36 + ((c.root + 12) % 12), c.start) % (v === 'degree' ? 7 : 12))).toBe(0); for (const i of c.ints.filter((x) => x < 12)) if (v === 'degree') expect(Number.isInteger(stepOf(s.ground.key, c, i)), `${c.sym} ${i}`).toBe(true); } });
  it('keeps still while the line still fits, and makes room when it does not', () => { const s = samples[0], b = boundsOf('pitch', s.ground, [s.line]); expect(boundsOf('pitch', s.ground, [s.line], b)).toBe(b); const up = boundsOf('pitch', s.ground, [[...s.line, n('x', 0, 100, 70)]], b); expect(up.hi).toBeGreaterThan(70); });
  it('names only heights the line uses, without crowding', () => { for (const s of samples) for (const [w, h] of [[1000, 620], [366, 420]]) { const f = frameOf(w, h, show), b = boundsOf('pitch', s.ground, [s.line]), r = rowsOf('pitch', s.line, f, b), ys = r.map((x) => yOf(f, b, x.u)).sort((a, c) => a - c); expect(r.every((x) => s.line.some((m) => m.p === x.u))).toBe(true); for (let i = 1; i < ys.length; i++) expect(ys[i] - ys[i - 1]).toBeGreaterThanOrEqual(12.9); } });
  it('works without any chords', () => { const g = { ...samples[2].ground, chords: [] }; for (const v of VIEWS) expect(Number.isFinite(unit(v, g, 40, 0))).toBe(true); expect(describe(g, n('a', 0, 960, 36))).toBe('第 1 小節第 1 拍，C2，1 拍，力度 70'); });
});

group('time', () => {
  const f = frameOf(1000, 620, show);
  it('there and back', () => { const w = winOf(f, LEN, 2, 3000); expect(T(f, w, X(f, w, 5123))).toBeCloseTo(5123, 6); });
  it('stays on the music', () => { expect(winOf(f, LEN, 2, -900).t0).toBe(0); expect(winOf(f, LEN, 2, 1e9).t0).toBe(LEN - 7680); expect(winOf(f, LEN, 99, 500).t0).toBe(0); });
  it('zooms around the fingers', () => { const w = winOf(f, LEN, 4, 0), z = zoomAt(f, w, LEN, 500, 2); expect(T(f, z, 500)).toBeCloseTo(T(f, w, 500), 3); expect(z.per).toBeCloseTo(w.per * 2, 6); });
  it('knows ruler, range ends and drums', () => { const w = winOf(f, LEN, 4, 0), r = { a: 3840, b: 7680 }; expect(zoneAt(f, w, null, 500, 10, false)).toBe('ruler'); expect(zoneAt(f, w, r, X(f, w, 3840) + 4, 10, false)).toBe('edgeA'); expect(zoneAt(f, w, r, X(f, w, 7680) - 4, 10, true)).toBe('edgeB'); expect(zoneAt(f, w, null, 500, 600, false)).toBe('drums'); expect(zoneAt(f, w, null, 500, 300, false)).toBe('main'); });
});

group('touching', () => {
  const s = samples[4], f = frameOf(366, 420, show), w = winOf(f, s.ground.len, 2, 0), b = boundsOf('pitch', s.ground, [s.line]), at = { f, w, yOf: (m: Note) => yOf(f, b, m.p) }, a = s.line[0];
  it('a finger may miss by 20 px up or down', () => { expect(hitNote(s.line, set(), at, X(f, w, a.t) + 6, at.yOf(a) + 20, true)?.id).toBe(a.id); expect(hitNote(s.line, set(), at, X(f, w, a.t) + 6, at.yOf(a) + 20, false)).toBeNull(); });
  it('the end of a note is its handle; a chosen one can be held outside itself', () => { const e = X(f, w, a.t + a.d); expect(hitNote(s.line, set(), at, e - 4, at.yOf(a), true)).toEqual({ id: a.id, part: 'tail' }); expect(hitNote([a], set(a.id), at, e + 25, at.yOf(a), true)).toEqual({ id: a.id, part: 'tail' }); expect(hitNote([a], set(), at, e + 25, at.yOf(a), true)).toBeNull(); });
  it('a box takes what it crosses, drawn from any corner', () => { const all = inBox(s.line, at, 0, 0, 366, 420); expect(all.length).toBeGreaterThan(5); expect(inBox(s.line, at, 366, 420, 0, 0)).toEqual(all); });
});

group('gestures', () => {
  const L = frozen([n('a', 0, 900, 36), n('b', 960, 900, 40), n('c', 1920, 900, 43, { lock: true }), n('d', 2880, 900, 36)]);
  it('moves together and stops at the edges as one', () => { const r = move(L, set('a', 'b'), -500, 0, LEN)!; expect(r.map((x) => x.t)).toEqual([0, 960, 1920, 2880]); expect(move(L, set('a'), 0, 99, LEN)!.find((x) => x.id === 'a')!.p).toBe(79); });
  it('never moves, trims or replaces a locked note', () => {
    for (let dt = -3000; dt < 5000; dt += 130) for (const id of ['a', 'b', 'd']) { const r = move(L, set(id), dt, 2, LEN); if (!r) continue; expect(r.find((x) => x.id === 'c')).toEqual(L[2]); const s = [...r].sort((x, y) => x.t - y.t); for (let i = 1; i < s.length; i++) expect(s[i].t).toBeGreaterThanOrEqual(s[i - 1].t + s[i - 1].d); }
    expect(move(L, set('c'), 300, 1, LEN)).toBe(L); expect(press(L, set('c'), 0.2)[2]).toBe(L[2]); expect(erase(L, set('c', 'a')).map((x) => x.id)).toEqual(['b', 'c', 'd']); expect(stretch(L, set('c'), 500, LEN)[2]).toBe(L[2]); expect(slideInto(L, 'c')[2]).toBe(L[2]); expect(bend(L, 'c', 2000, 3)[2]).toBe(L[2]);
  });
  it('the earlier note lets go, the same place is taken over, and the line that was not touched stays the same object', () => { const r = add(L, n('x', 480, 480, 50), LEN)!; expect(r.find((x) => x.id === 'a')!.d).toBe(480); expect(r.find((x) => x.id === 'b')).toBe(L[1]); expect(add(L, n('x', 960, 480, 50), LEN)!.some((x) => x.id === 'b')).toBe(false); expect(add(L, n('x', 1950, 300, 50), LEN)).toBeNull(); expect(settle(L, set('a'))).toEqual(L); });
  it('a longer note waits for the next one', () => { expect(stretch(L, set('a'), 5000, LEN)[0].d).toBe(960); expect(stretch(L, set('d'), 1e6, LEN)[3].d).toBe(LEN - 2880); expect(stretch(L, set('a'), -5000, LEN)[0].d).toBe(120); });
  it('locks and unlocks', () => { expect(pin(L, set('a', 'c')).filter((x) => x.lock).length).toBe(2); expect(pin(L, set('c')).some((x) => x.lock)).toBe(false); });
  it('slides: in, off again, and bent to a pitch', () => { const r = slideInto(L, 'b'); expect(r[1].art).toBe('slide'); expect(slideInto(r, 'b')[1].art).toBeUndefined(); const c = bend(L, 'b', 1200, 3)[1].c!; expect(c.at(-1)![1]).toBe(3); expect(c.every(([t], i) => t <= 900 && (!i || t > c[i - 1][0]))).toBe(true); expect(bend(bend(L, 'b', 1200, 3), 'b', 1200, 0)[1].c).toBeUndefined(); });
  it('copies by whole beats, without the lock', () => { expect(copy(L, set('a', 'b'), LEN, (x) => `${x.id}2`)).toBeNull(); const r = copy(L, set('a'), LEN, (x) => `${x.id}2`)!; expect(r.line.map((x) => x.id)).toEqual(['a', 'a2', 'c', 'd']); expect(r.line[2]).toBe(L[2]); const e = copy(L, set('d'), LEN, (x) => `${x.id}2`)!; expect(e.line.find((x) => x.id === 'd2')!.t).toBe(3840); expect(e.line.at(-1)!.lock).toBeUndefined(); });
  it('a stroke replaces what it passes and works around locks', () => { const r = over(L, [n('s1', 480, 440, 45), n('s2', 960, 1900, 47)], 480, 2860); expect(r.find((x) => x.id === 'c')).toBe(L[2]); expect(r.find((x) => x.id === 'a')!.d).toBe(480); expect(r.find((x) => x.id === 'b')).toBeUndefined(); expect(r.find((x) => x.id === 's2')!.d).toBe(960); expect(r.find((x) => x.id === 'd')).toBe(L[3]); });
  it('a stroke reads the same drawn from either side', () => { const p = Array.from({ length: 40 }, (_, i) => ({ t: 960 + i * 60, p: 36 + Math.round(i / 5) })), id = (i: number) => `${i}`; expect(plainSketch([...p].reverse(), 'straight', id)).toEqual(plainSketch(p, 'straight', id)); expect(tidy(p)).toHaveLength(40); });
  it('grids: sixteenths, or the triplet places in swing', () => { expect(gridAt(700, 'straight')).toBe(720); expect(gridAt(600, 'swing')).toBe(640); expect(plainSnap('straight')(n('x', 733, 100, 40.4), { how: 'move', from: null, line: [] })).toMatchObject({ t: 720, p: 40 }); });
  it('Tab walks to the end and lets go', () => { expect(step(L, null, 1)).toBe('a'); expect(step(L, 'b', 1)).toBe('c'); expect(step(L, 'd', 1)).toBeNull(); expect(step(L, 'a', -1)).toBeNull(); });
  it('says a note aloud', () => { const s = samples[0]; expect(describe(s.ground, s.line[0])).toBe('第 1 小節第 1 拍，E2，Em7 的根音，0.75 拍，力度 88，拍弦'); });
});

group('yarn', () => {
  const f = frameOf(1000, 620, show);
  it('is whole where the line is joined and broken at every rest', () => { for (const s of samples) { const w = winOf(f, s.ground.len, 8, 0), b = boundsOf('pitch', s.ground, [s.line]), y = yarnOf(s.line, { X: (t) => X(f, w, t), Y: (p) => yOf(f, b, p), row: 15, size: 1, tps: 1600 }), breaks = s.line.filter((m, i) => i && !joined(s.line[i - 1], m)).length; expect(y.strands.length, s.id).toBe(breaks + 1); expect(y.bits.length).toBe(s.line.length); for (const st of y.strands) for (let i = 0; i < st.x.length; i++) expect(Number.isFinite(st.x[i] + st.y[i] + st.w[i])).toBe(true); } });
  it('lies on the pitch of a plain note and starts when it starts; a long one sinks at most half a row', () => { const s = samples[2], w = winOf(f, s.ground.len, 8, 0), b = boundsOf('pitch', s.ground, [s.line]), y = yarnOf(s.line, { X: (t) => X(f, w, t), Y: (p) => yOf(f, b, p), row: 15, size: 1, tps: 1152 }); for (const k of y.bits) { const st = y.strands[k.strand], h = yOf(f, b, k.note.p); expect(Math.abs(st.x[k.i0] - X(f, w, k.note.t))).toBeLessThan(0.01); for (let i = k.i0; i <= k.i1; i++) { expect(st.y[i] - h).toBeGreaterThanOrEqual(-0.01); expect(st.y[i] - h).toBeLessThanOrEqual(7.51); } } });
  it('the shuttle always has a height, also over rests', () => { const s = samples[3], w = winOf(f, s.ground.len, 4, 0), b = boundsOf('pitch', s.ground, [s.line]), y = yarnOf(s.line, { X: (t) => X(f, w, t), Y: (p) => yOf(f, b, p), row: 15, size: 1, tps: 1200 }); for (let x = f.x0; x < f.x1; x += 3) expect(Number.isFinite(rideAt(y, x)!.y)).toBe(true); expect(onYarn(y.strands[0], -50)).toBeNull(); });
  it('ties exactly the notes that start with the big drum', () => { for (const s of samples) { const t = ties(s.ground, s.line); for (const m of s.line) { const near = s.ground.drums.some((h) => ['kick', 'kickSoft', 'chipKick', 'taiko'].includes(h.s) && Math.abs(h.t - m.t) <= 75); expect(t.some((x) => x.note.id === m.id), `${s.id} ${m.id}`).toBe(near); } } });
});
it('every shared song and every figure of the library can be drawn and picked up again', () => {
  const lines = [...SONGS.map((s) => { const g = songGround(s.id); return { id: s.id, g, l: g.bass?.notes ?? [] }; }), ...CELLS.map((c, i) => { const g = songGround(SONGS[i % SONGS.length].id); return { id: c.id, g, l: fitCell(c, g, { range: { a: 0, b: g.len } }) }; })];
  for (const { id, g, l } of lines) for (const v of VIEWS) { const f = frameOf(366, 420, show), w = winOf(f, g.len, 2, 0), b = boundsOf(v, g, [l]); for (const m of l) expect(pitchAt(v, g, f, b, yOf(f, b, unit(v, g, m.p, m.t)), m.t), `${id} ${v}`).toBe(Math.round(m.p)); const y = yarnOf(l, { X: (t) => X(f, w, t), Y: (p, t) => yOf(f, b, unit(v, g, p, t)), row: 10, size: 1, tps: g.bpm * 16 }); expect(y.bits.length).toBe(l.length); for (const st of y.strands) expect(st.y.every(Number.isFinite) && st.x.every(Number.isFinite) && st.w.every((q) => q > 0), id).toBe(true); }
});
it('the samples hold together', () => { for (const s of samples) { expect(s.line.length).toBeGreaterThan(5); if (process.env.SPELL) console.log(`${s.id}\n${spell(s.line, (t) => { const c = chordFor(s.ground, t); return { sym: c.sym, deg: (p) => degreeName(c, p) }; })}`); } });
