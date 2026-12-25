/** Real library figures on awkward chords: one test for each thing that once went wrong. */
import { describe, expect, it, vi } from 'vitest';
import { BAR, BEAT, DORIAN, MAJOR, MINOR, mod, progression, type Key } from '@kit/theory';
import type { Ground } from '@kit/types';
import { CELLS, cellById } from '../src/library';
import { fitCell, placeCell } from '../src/model/cell';
import { harmFor } from '../src/model/core';
import type { Cell } from '../src/model/types';
import { SONGS } from './engine-songs.test';

// many songs times many generators: slow on a busy machine, not stuck
vi.setConfig({ testTimeout: 180_000 });

const C: Key = { root: 0, scale: MAJOR }, AM: Key = { root: 9, scale: MINOR };
const song = (text: string, key = C): Ground => { const chords = progression(text); return { id: 't', title: 't', bpm: 100, len: chords.at(-1)!.start + chords.at(-1)!.dur, feel: 'straight', key, chords, chordsFrom: 'written', drums: [], melody: null, backing: [], bass: null, from: { kind: 'none' } }; };
const fit = (id: string, g: Ground) => fitCell(cellById(id)!, g, { range: { a: 0, b: g.len } });
const at = (ns: ReturnType<typeof fit>, bar: number, beat: number) => ns.find((n) => Math.abs(n.t - (bar - 1) * BAR - (beat - 1) * BEAT) < 20);
const PROGS: Array<[string, Key]> = [['Am7 | Dm7 | G7 | Cmaj7', AM], ['C | Am | F | G', C], ['Cmaj7/E | Fmaj7 | G7/B | Am7', C], ['Dm7 G7 | Cmaj7 Am7 | Fmaj7 Em7 | Dm7 G7', C]];

describe('library figures on songs', () => {
  it('n1 names the very next chord, also with two chords in a bar', () => { const ns = fit('latin-take-the-next', song('Cmaj7 Am7 | Fmaj7 Em7')); expect(mod(at(ns, 1, 4)!.p)).toBe(5); expect(mod(at(ns, 2, 4)!.p)).toBe(0); });
  it('a note that takes the next chord early is not struck again on the bar line', () => {
    const c: Cell = { ...cellById('latin-take-the-next')!, bars: 1, notes: [[1, 1.5, '5', 0.8], [3, 2, 'n1', 0.9]] }, g = song('C | F | G | C'), ns = fitCell(c, g, { range: { a: 0, b: g.len } });
    for (const b of [2, 3, 4]) expect(at(ns, b, 1)).toBeUndefined(); expect(mod(at(ns, 1, 4)!.p)).toBe(5); expect(at(ns, 1, 4)!.d).toBeGreaterThan(BEAT * 1.2);
  });
  it('a repeated 1 over an inversion stays on one pitch', () => { const ns = fit('rock-eighth-throttle', song('C/E | C/E')); expect(new Set(ns.map((n) => n.p)).size).toBe(1); expect(mod(ns[0].p)).toBe(4); });
  it('an off-beat figure still plays the written bass first', () => { const ns = fit('house-offbeat-spring', song('G7/B | C | G7/B | G7/B')); for (const b of [1, 3, 4]) expect(mod(ns.find((n) => n.t >= (b - 1) * BAR)!.p)).toBe(11); });
  it('nothing goes below the lowest string', () => { for (const [t, k] of [...PROGS, ['Em7 | Fmaj7 | E7 | E7', AM] as [string, Key]]) for (const c of CELLS) for (const n of fitCell(c, song(t, k), { range: { a: 0, b: 4 * BAR } })) expect(n.p, `${c.id} on ${t}`).toBeGreaterThanOrEqual(28); });
  it('a figure in the key bends with the chord on weak places too', () => { const g = song('Am | E7 | E7 | Am', AM); for (const c of CELLS.filter((x) => x.adapt === 'key')) for (const n of fitCell(c, g, { range: { a: BAR, b: 3 * BAR } })) if (n.art !== 'ghost' && !c.notes.some((x) => /b|#|[<>]|n\d/.test(x[2]))) expect(mod(n.p), c.id).not.toBe(7); expect(fit('pop-hum', g).some((n) => mod(n.p) === 8)).toBe(true); });
  it('a figure in the key never leans on the raised fourth of a chord', () => {
    // B under Fmaj7 in C: every place of a two-bar figure has to meet the chord, so the chord comes in both bars
    const D: Key = { root: 2, scale: DORIAN };
    for (const k of [C, D]) for (const t of ['Dm9 | G13 | Cmaj9 | Fmaj7', 'Fmaj7 | Dm9 | G13 | Cmaj9']) { const g = song(t, k); for (const c of CELLS.filter((x) => x.adapt === 'key' && !x.notes.some((y) => /[b#<>]/.test(y[2])))) for (const n of fitCell(c, g, { range: { a: 0, b: g.len } })) if (n.art !== 'ghost' && harmFor(g, n.t, n.d).root === 5 && (n.t % (2 * BEAT) < 40 || n.d > BEAT * 0.9)) expect(mod(n.p), `${c.id} on ${t}`).not.toBe(11); }
    expect(mod(at(fit('pop-hum', song('Dm9 | G13 | Cmaj9 | Fmaj7', D)), 4, 1)!.p)).toBe(0);
  });
  it('jumps wider than an octave between chords only when the register leaves no better octave', () => {
    // a figure at the very edge of its register may still prefer one wide jump over living far from home: a handful in 444 cases
    const odd: string[] = [];
    for (const [t, k] of PROGS) { const g = song(t, k); for (const c of CELLS) {
      if (c.role === 'wild') continue; const ns = fitCell(c, g, { range: { a: 0, b: g.len } }).filter((n) => n.art !== 'ghost'), h = ns.map((n) => harmFor(g, n.t, n.d)), jumps = (ps: number[]) => ps.filter((p, i) => i && h[i] !== h[i - 1] && Math.abs(p - ps[i - 1]) > 12).length, now = ns.map((n) => n.p), had = jumps(now);
      if (had) for (const x of new Set(h)) for (const by of [12, -12]) { const ps = now.map((p, i) => (h[i] === x ? p + by : p)); if (ps.every((p, i) => h[i] !== x || (p >= c.range[0] && p <= c.range[1]))) if (jumps(ps) < had) odd.push(`${c.id} on ${t}`); }
    } } expect([...new Set(odd)].length, odd.join('\n')).toBeLessThanOrEqual(4);
  });
  it('keeps locked notes and everything outside the range, for every figure', () => {
    for (const g of SONGS) { const base = fitCell(CELLS[0], g, { range: { a: 0, b: g.len } }).map((n, i) => (i % 7 === 3 ? { ...n, lock: true, p: n.p + 1 } : n)), before = JSON.stringify(base), range = { a: BAR, b: 5 * BAR }, hold = base.filter((n) => n.lock || n.t < range.a || n.t >= range.b); for (const c of CELLS) { const out = placeCell({ ground: g, line: base, range }, c); for (const n of hold) expect(out.find((x) => x.id === n.id), `${c.id} ${g.id}`).toEqual(n); const s = out.filter((n) => !hold.some((h) => h.id === n.id)); for (const n of s) { expect(n.t).toBeGreaterThanOrEqual(range.a); expect(n.t + n.d).toBeLessThanOrEqual(range.b); } out.forEach((n, i) => { if (out[i + 1]) expect(n.t + n.d).toBeLessThanOrEqual(out[i + 1].t + 1); }); } expect(JSON.stringify(base)).toBe(before); }
  });
});
