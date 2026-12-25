import { BAR, BEAT, mod, progression, type Key } from '@kit/theory';
import type { Ground } from '@kit/types';
import { SOUND_IDS } from '@sound/library/ids';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CELLS, cellById, ROLES, STYLES } from '../src/library';
import { fitCell } from '../src/model/cell';
import { harmFor } from '../src/model/core';
import type { Cell } from '../src/model/types';

const MARK = /^(?:x|[<>][cs5]|n[1-7]|k[1-7][+-]*|(?:[1-7]|b3|b5|#4|b7|#5|7M)[+-]*)$/;
const ARTS = ['legato', 'staccato', 'accent', 'ghost', 'mute', 'slap', 'slide', 'fall'];
/** Roughly how far a mark lies from the root, for reading shapes without a song. Relative marks take the pitch before them. */
const HEIGHT: Record<string, number> = { '1': 0, '2': 2, b3: 3, '3': 4, '4': 5, b5: 6, '#4': 6, '5': 7, '#5': 8, '6': 9, b7: 10, '7': 10, '7M': 11 };
const height = (w: string): number | null => { const m = /^k?(.*?)([+-]*)$/.exec(w)!; return m[1] in HEIGHT ? HEIGHT[m[1]] + 12 * [...m[2]].reduce((n, c) => n + (c === '+' ? 1 : -1), 0) : null; };

// ── how alike two figures are: 0 = the same, 1 = nothing in common ──
const tiled = (c: Cell, bars: number) => Array.from({ length: bars / c.bars }, (_, i) => c.notes.map((n) => [n[0] + i * c.bars * 4, ...n.slice(1)] as unknown as Cell['notes'][number])).flat();
const jaccard = <T>(a: Set<T>, b: Set<T>) => { const n = [...a].filter((x) => b.has(x)).length; return 1 - n / (a.size + b.size - n || 1); };
const shape = (ns: Cell['notes'], bars: number) => { let i = -1, h = 0; const out = Array.from({ length: bars * 16 }, (_, s) => { while (ns[i + 1] && ns[i + 1][0] <= s / 4 + 0.01) h = height(ns[++i][2]) ?? h; return h; }), mean = out.reduce((a, b) => a + b, 0) / out.length; return out.map((x) => x - mean); };
export function apart(a: Cell, b: Cell): number {
  const bars = Math.max(a.bars, b.bars), x = tiled(a, bars), y = tiled(b, bars), on = (ns: Cell['notes']) => new Set(ns.map((n) => Math.round(n[0] * 8)));
  const sx = shape(x, bars), sy = shape(y, bars), contour = Math.min(1, sx.reduce((n, v, i) => n + Math.abs(v - sy[i]), 0) / sx.length / 6);
  return 0.4 * jaccard(on(x), on(y)) + 0.3 * contour + 0.1 * (Math.abs(x.length - y.length) / Math.max(x.length, y.length)) + 0.2 * jaccard(new Set(x.map((n) => n[2])), new Set(y.map((n) => n[2])));
}

const MINOR_KEY: Key = { root: 9, scale: [0, 2, 3, 5, 7, 8, 10] }, MAJOR_KEY: Key = { root: 0, scale: [0, 2, 4, 5, 7, 9, 11] };
const song = (text: string, key: Key, c: Cell): Ground => { const chords = progression(text); return { id: 't', title: 't', bpm: 100, len: chords.at(-1)!.start + chords.at(-1)!.dur, feel: c.feel, key, chords, chordsFrom: 'written', drums: [], melody: null, backing: [], bass: null, from: { kind: 'none' } }; };
const SONGS: Array<[string, string, Key]> = [['minor', 'Am7 | Dm7 | G7 | Cmaj7', MINOR_KEY], ['major', 'C | Am | F | G', MAJOR_KEY], ['sevenths and inversions', 'Cmaj7/E | Fmaj7 | G7/B | Am7', MAJOR_KEY], ['two chords a bar', 'Dm7 G7 | Cmaj7 Am7 | Fmaj7 Em7 | Dm7 G7', MAJOR_KEY]];

describe('bass library', () => {
  it('has unique, stable-looking ids and unique names', () => {
    expect(new Set(CELLS.map((c) => c.id)).size).toBe(CELLS.length); expect(new Set(CELLS.map((c) => c.name)).size).toBe(CELLS.length);
    for (const c of CELLS) { expect(c.id).toMatch(/^[a-z]+(-[a-z]+)+$/); expect(cellById(c.id)).toBe(c); }
    expect(cellById('nope')).toBeUndefined();
  });
  // the document is the public list: an id that disappears from the code but is still written there fails here
  it('matches docs/CELLS.md', () => {
    const doc = readFileSync(new URL('../docs/CELLS.md', import.meta.url), 'utf8'), ids = [...doc.matchAll(/^\| `([a-z-]+)` \|/gm)].map((m) => m[1]);
    expect(ids).toEqual(CELLS.map((c) => c.id)); for (const c of CELLS) expect(doc.includes(c.hint), c.id).toBe(true);
  });
  it('covers every role and style', () => {
    expect(CELLS.length).toBeGreaterThanOrEqual(95); expect(ROLES).toHaveLength(12); expect(STYLES).toHaveLength(20);
    for (const r of ROLES) expect(CELLS.filter((c) => c.role === r.id).length, r.id).toBeGreaterThanOrEqual(5);
    for (const s of STYLES) { expect(CELLS.filter((c) => c.styles.includes(s.id)).length, s.id).toBeGreaterThanOrEqual(4); expect(CELLS.some((c) => c.styles[0] === s.id), s.id).toBe(true); }
    for (const c of CELLS) { expect(ROLES.some((r) => r.id === c.role)).toBe(true); expect(new Set(c.styles).size).toBe(c.styles.length); for (const s of c.styles) expect(STYLES.some((x) => x.id === s), s).toBe(true); }
  });
  it.each(CELLS.map((c) => [c.id, c] as const))('%s is written correctly', (_, c) => {
    expect([1, 2, 4]).toContain(c.bars); expect(c.notes.length).toBeGreaterThan(0);
    let end = 0;
    for (const [b, d, w, v, art] of c.notes) {
      expect(w).toMatch(MARK); expect(b).toBeGreaterThanOrEqual(end - 0.001); expect(d).toBeGreaterThanOrEqual(0.12); expect(b + d).toBeLessThanOrEqual(c.bars * 4 + 0.001); end = b + d;
      expect(v).toBeGreaterThanOrEqual(0.4); expect(v).toBeLessThanOrEqual(1); if (art) expect(ARTS).toContain(art);
    }
    expect(c.notes[0][2]).not.toBe('x'); expect(new Set(c.notes.map((n) => n[3])).size, 'loudness varies').toBeGreaterThan(c.notes.length > 3 ? 2 : 1);
    expect(c.bpm[0]).toBeGreaterThanOrEqual(50); expect(c.bpm[1]).toBeLessThanOrEqual(220); expect(c.bpm[1] - c.bpm[0]).toBeGreaterThanOrEqual(10);
    // sixteenths must stay playable
    if (c.notes.filter((n) => n[1] <= 0.25).length > 4) expect(c.bpm[1]).toBeLessThanOrEqual(150);
    expect(c.range[0]).toBeGreaterThanOrEqual(28); expect(c.range[1]).toBeLessThanOrEqual(60);
    for (const s of c.sounds) expect(SOUND_IDS.some(([id]) => id === s), s).toBe(true); expect(c.sounds.length).toBeGreaterThan(0);
    expect(c.hint).toMatch(/。$/); expect(c.hint).not.toMatch(/[!！]/); expect(c.license).toBeTruthy();
    // the written shape fits its own register from any root, so the engine does not have to fold it
    if (c.adapt !== 'key') for (const n of c.notes) { const h = height(n[2]); if (h === null || n[2].startsWith('k')) continue; expect(c.near - 6 + h, `${n[2]} low`).toBeGreaterThanOrEqual(c.range[0] - 1); expect(c.near + 6 + h, `${n[2]} high`).toBeLessThanOrEqual(c.range[1] + 1); }
  });
  it('has no two figures that are nearly the same', () => {
    const near: string[] = []; CELLS.forEach((a, i) => CELLS.slice(i + 1).forEach((b) => { const d = apart(a, b); if (d < 0.26) near.push(`${a.id} ~ ${b.id} ${d.toFixed(2)}`); })); expect(near).toEqual([]);
  });
  it.each(SONGS)('fits a song with %s', (_, text, key) => {
    for (const c of CELLS) {
      const g = song(text, key, c), ns = fitCell(c, g, { range: { a: 0, b: g.len } }); expect(ns.length, c.id).toBeGreaterThan(0);
      ns.forEach((n, i) => { expect(Number.isInteger(n.p), c.id).toBe(true); expect(n.p, c.id).toBeGreaterThanOrEqual(26); expect(n.p, c.id).toBeLessThanOrEqual(62); expect(n.t + n.d, c.id).toBeLessThanOrEqual(g.len); if (ns[i + 1]) expect(n.t + n.d, c.id).toBeLessThanOrEqual(ns[i + 1].t + 1); });
      expect(fitCell(c, g, { range: { a: 0, b: BAR } }).every((n) => n.t < BAR && n.d >= BEAT / 32), c.id).toBe(true);
    }
  });
  it.each(SONGS.slice(0, 3))('holds chord tones and resolves outside notes on %s', (_, text, key) => {
    const off: string[] = [];
    for (const c of CELLS) {
      if (c.styles[0] === 'experimental' || c.role === 'wild' || c.role === 'pedal') continue;
      const g = song(text, key, c), ns = fitCell(c, g, { range: { a: 0, b: g.len } }).filter((n) => n.art !== 'ghost');
      ns.forEach((n, i) => { const h = harmFor(g, n.t, n.d), nx = ns[i + 1]; if (c.adapt !== 'key' && n.d > BEAT * 1.35 && !h.solid.includes(mod(n.p))) off.push(`${c.id} holds ${n.p} at ${n.t / BEAT}`); if (nx && !h.scale.includes(mod(n.p)) && Math.abs(nx.p - n.p) > 2) off.push(`${c.id} leaves ${n.p} at ${n.t / BEAT}`); });
    }
    expect(off).toEqual([]);
  });
  it('keeps a pedal on one pitch class', () => {
    for (const c of CELLS.filter((x) => x.adapt === 'hold')) for (const [, text, key] of SONGS) { const g = song(text, key, c); expect(new Set(fitCell(c, g, { range: { a: 0, b: g.len } }).map((n) => mod(n.p))).size, c.id).toBe(1); }
  });
});
