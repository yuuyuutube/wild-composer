/** The name of a take has to be true: calmer is calmer, fuller is fuller, and nobody hands in an empty page. */
import { describe, expect, it, vi } from 'vitest';
import { SONGS, songGround } from '@kit/songs';
import { BAR, BEAT, mod } from '@kit/theory';
import type { Ground, Note } from '@kit/types';
import { harmFor, inRange, LEVEL, MAGNET } from '@bass/model/core';
import { BASSISTS, bassistById, perform } from '@bass/model/players';
import type { Ask, Range } from '@bass/model/types';

vi.setConfig({ testTimeout: 180_000 });

const ask = (ground: Ground, range: Range, seed: number, line: Note[] = []): Ask => ({ ground, line, range, gravity: LEVEL, magnet: MAGNET, seed });
const said = (ns: Note[], r: Range) => { const own = ns.filter((n) => inRange(n, r) && n.art !== 'ghost'); return { n: own.length, d: own.reduce((x, n) => x + n.d, 0) }; };
const RANK: Record<string, number> = { 再安靜一點: 0, 收一點: 1, 平常的樣子: 2, 放開一點: 3, 再滿一點: 4 };
const quiet = bassistById('bass-minimalist')!, SEEDS = [1, 2, 7, 23];

describe('the takes of a player', () => {
  it('say as much as their names promise, for every player, song, length and seed', () => {
    let calmer = 0, fuller = 0, all = 0; const wrong: string[] = [];
    for (const [i, s] of SONGS.entries()) for (const bars of [4, 8]) for (const p of BASSISTS) for (const seed of [SEEDS[i % 4], SEEDS[(i + 1) % 4]]) {
      const g = songGround(s.id);
           const r = { a: 0, b: Math.min(g.len, bars * BAR) }, ts = perform(p, ask(g, r, seed), { n: 6 }), where = `${p.name} ${s.id} ${bars} #${seed}`; all++;
      expect(ts[0].name).toBe('平常的樣子'); expect(new Set(ts.map((t) => t.name)).size, where).toBe(ts.length); expect(new Set(ts.map((t) => t.id)).size, where).toBe(ts.length);
      for (const t of ts) if (!said(t.notes, r).n) wrong.push(`${where} ${t.name} empty`);
      const row = ts.filter((t) => t.name in RANK).sort((x, y) => RANK[x.name] - RANK[y.name]); if (row.some((t) => t.name === '收一點')) calmer++; if (row.some((t) => t.name === '放開一點')) fuller++;
      row.slice(1).forEach((t, i) => { const x = said(row[i].notes, r), y = said(t.notes, r); if (!(x.n <= y.n && x.d <= y.d && (x.n < y.n || x.d < y.d))) wrong.push(`${where} ${row[i].name} ${x.n}/${x.d} > ${t.name} ${y.n}/${y.d}`); });
    }
    expect(wrong.slice(0, 20), `${wrong.length} of ${all}`).toEqual([]); expect(calmer / all).toBeGreaterThan(0.95); expect(fuller / all).toBeGreaterThan(0.8);
  });
  it('the quiet one: about one note every two bars, on the downbeat, on the bass of the chord', () => {
    for (const s of SONGS) for (const bars of [4, 8]) for (const seed of SEEDS) { const g = songGround(s.id), r = { a: 0, b: Math.min(g.len, bars * BAR) }, own = perform(quiet, ask(g, r, seed), { n: 1 })[0].notes; expect(own.length, `${s.id} ${bars}`).toBe(r.b / BAR / 2); for (const n of own) { expect(n.t % BAR).toBeLessThan(40); expect(mod(n.p)).toBe(harmFor(g, n.t, n.d).bass); } }
  });
  it('any range that has room gets a note, also a short or odd one', () => {
    const g = songGround(SONGS[4].id); for (const p of BASSISTS) for (const [a, b] of [[1, 2], [3, 4], [1, 3], [0, 0.5], [2.5, 3], [1.25, 1.5]]) for (const seed of SEEDS) { const r = { a: a * BAR, b: b * BAR }; for (const t of perform(p, ask(g, r, seed))) expect(said(t.notes, r).n, `${p.name} ${a}-${b} ${t.name}`).toBeGreaterThan(0); }
  });
  it('a full range stays as it is and says so', () => {
    const g = songGround(SONGS[4].id), r = { a: 0, b: 2 * BAR }, line: Note[] = [0, 1].map((b) => ({ id: `k${b}`, t: b * BAR, d: BAR, p: 40, v: 0.8, lock: true }));
    for (const p of BASSISTS) { const ts = perform(p, ask(g, r, 1, line)); expect(ts).toHaveLength(1); expect(ts[0].notes).toEqual(line); expect(ts[0].why).toMatch(/放不下/); }
    const half = perform(quiet, ask(g, r, 1, [{ ...line[0], d: 2 * BEAT }])); expect(half[0].notes.length).toBeGreaterThan(1);
  });
});
