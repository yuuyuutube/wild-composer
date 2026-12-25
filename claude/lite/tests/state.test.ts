import { describe, expect, it } from 'vitest';
import { materialize } from '@song/model/materialize';
import { validateSong } from '@song/model/song';
import { SCENES, LIB, matOf } from '../src/music/lib';
import { STEPS, type CompDef, type RhythmDef } from '../src/music/types';
import { BAR } from '../src/music/theory';
import { branch, choose, complete, disturbs, keep, newPiece, nextStep, openDeck, pool, preview, quick, redraw, songOf } from '../src/state/piece';
import { readMelody } from '../src/music/audit';

const seeds = [1, 2, 3, 4, 5, 6, 7, 8];
describe('decks', () => {
  it('first hand and two redraws show nine different cards, a few more show the whole pool, and never the same three again', () => {
    for (const scene of SCENES) for (const seed of seeds) {
      let p = newPiece(scene, seed);
      p = choose(p, 'comp', openDeck(p, 'comp').shown[0]);
      for (const step of STEPS) {
        let d = openDeck(p, step); const seen = new Set(d.shown);
        for (let i = 0; i < 2; i++) { d = redraw(p, step, d); d.shown.forEach((x) => seen.add(x)); }
        expect(seen.size).toBe(9);
        const all = pool(p, step).length; for (let i = 9; i < all; i += 3) { d = redraw(p, step, d); d.shown.forEach((x) => seen.add(x)); } expect(seen.size).toBe(all);
        for (let i = 0; i < 12; i++) { const before = new Set(d.shown); d = redraw(p, step, d); expect(d.shown).toHaveLength(3); expect(new Set(d.shown).size).toBe(3); expect(d.shown.some((x) => before.has(x))).toBe(false); }
      }
    }
  });
  it('keeps the actual notes of a card and offers other cards while it is kept', () => {
    let p = newPiece('fest', 9); let d = openDeck(p, 'comp'); const id = d.shown[1];
    d = keep(p, 'comp', d, id); d = keep(p, 'comp', d, d.shown[2]);
    expect(d.kept).toHaveLength(2); expect(d.kept[0].music).toEqual(preview(p, 'comp', id).music); expect(d.kept[0].music[0].parts[0].notes.length).toBeGreaterThan(4);
    const r = redraw(p, 'comp', d); expect(r.kept.map((k) => k.id)).toContain(id); expect(r.shown).not.toContain(id);
    p = choose({ ...p, decks: { comp: r } }, 'comp', id); expect(p.picks.comp).toBe(id);
  });
  it('a swing accompaniment is only offered swing rhythms and the other way round', () => {
    for (const c of LIB.bistro.comp as CompDef[]) { const p = choose(newPiece('bistro', 3), 'comp', c.id); const l = pool(p, 'rhythm') as RhythmDef[]; expect(l).toHaveLength(9); expect(l.every((r) => r.feel === c.feel)).toBe(true); }
  });
});
describe('changing your mind', () => {
  it('the same card again changes nothing', () => { const p = quick('isekai', 4); for (const s of STEPS) expect(choose(p, s, p.picks[s]!)).toBe(p); });
  it('a different card clears what follows, or keeps it and writes it again around the new one', () => {
    const p = quick('fest', 5), other = LIB.fest.comp.find((c) => c.id !== p.picks.comp)!.id;
    expect(disturbs(p, 'comp', other)).toBe(true);
    const a = choose(p, 'comp', other, 'clear'); expect(Object.keys(a.picks)).toEqual(['comp']); expect(a.music).toBeNull(); expect(nextStep(a)).toBe('rhythm');
    const b = choose(p, 'comp', other, 'keep'); expect(complete(b)).toBe(true); expect(b.picks.melody).toBe(p.picks.melody); expect(b.bpm).toBe((matOf('fest', 'comp', other) as CompDef).bpm);
    for (const s of b.music!) for (const x of s.parts.filter((q) => q.role === 'melody')) expect(readMelody(x.notes, s, b.key).flaws.filter((f) => f.kind === 'sour long note')).toEqual([]);
  });
  it('a rhythm that no longer fits the feel is dropped, never kept silently', () => {
    let p = quick('bistro', 6); const feel = (matOf('bistro', 'comp', p.picks.comp!) as CompDef).feel, other = (LIB.bistro.comp as CompDef[]).find((c) => c.feel !== feel)!.id;
    p = choose(p, 'comp', other, 'keep'); expect(p.picks.rhythm).toBeUndefined(); expect(nextStep(p)).toBe('rhythm'); expect(p.picks.melody).toBeTruthy();
  });
  it('a new version leaves the finished one untouched', () => { const p = quick('bistro', 7), was = JSON.stringify(p); const q = choose(branch(p, 'x'), 'ending', LIB.bistro.ending.find((e) => e.id !== p.picks.ending)!.id); expect(JSON.stringify(p)).toBe(was); expect(q.id).not.toBe(p.id); expect(q.from?.id).toBe(p.id); expect(q.music!.slice(0, 7)).toEqual(p.music!.slice(0, 7)); expect(q.music![7]).not.toEqual(p.music![7]); });
});
describe('whole pieces', () => {
  it('32 bars, valid in 04, every note inside its section, and the same seed gives the same piece', () => {
    for (const scene of SCENES) for (const seed of seeds) {
      const p = quick(scene, seed); expect(p.music).toHaveLength(8); expect(quick(scene, seed).music).toEqual(p.music);
      const song = songOf(p, p.music!); expect(validateSong(song)).toEqual([]);
      const plan = materialize(song); expect(plan.lengthTicks).toBe(32 * BAR); expect(plan.notes.length).toBe(p.music!.reduce((m, s) => m + s.parts.reduce((k, x) => k + x.notes.length, 0), 0));
      for (const s of p.music!) for (const x of s.parts) for (const n of x.notes) { expect(n.t).toBeGreaterThanOrEqual(0); expect(n.t + n.d).toBeLessThanOrEqual(4 * BAR + 1); }
    }
  });
});
