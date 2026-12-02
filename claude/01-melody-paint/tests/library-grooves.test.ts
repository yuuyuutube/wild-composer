/**
 * Library Expansion Vol. 01 — groove-specific checks (on top of library-quality):
 * grids are musical (no stray lengths), every family is covered, variants are
 * real variants, designed timing stays small, fills really end the loop, and
 * the new voices are wired (type + synthesis list).
 */
import { describe, expect, it } from 'vitest';
import { BASE_GROOVES, GROOVES, expandGroove } from '../src/domain/grooves';
import { LIB01_GROOVES, GROOVE_META } from '../src/library/grooves-lib01';
import { GROOVE_FAMILIES } from '../src/library/meta';
import { EXTRA_DRUM_VOICES } from '../src/audio/drums';

const base = { variant: 0, swing: null, density: 1, dynamics: 0.5 };
/** Allowed steps per bar: 8ths, 8th-triplets, 16ths, 16th-triplets, 32nds. */
const GRIDS = [8, 12, 16, 24, 32];

describe('library-01 grooves', () => {
  it('about 38+ new grooves, ids prefixed l1-, base grooves untouched in front', () => {
    expect(LIB01_GROOVES.length).toBeGreaterThanOrEqual(36);
    for (const g of LIB01_GROOVES) expect(g.id.startsWith('l1-'), g.id).toBe(true);
    expect(GROOVES.slice(0, 12)).toEqual(BASE_GROOVES);
  });

  it('every step string sits on a musical grid for its loop length', () => {
    const bad: string[] = [];
    for (const g of LIB01_GROOVES) for (const v of g.variants) for (const [voice, s] of Object.entries(v.steps)) {
      if (!GRIDS.some((k) => s!.length === k * g.bars)) bad.push(`${g.id} ${v.name} ${voice} len ${s!.length}`);
    }
    expect(bad).toEqual([]);
  });

  it('every family has new material, and all metadata families are real', () => {
    const fams = new Set(LIB01_GROOVES.map((g) => GROOVE_META[g.id]?.family));
    for (const f of Object.keys(GROOVE_FAMILIES)) expect(fams.has(f), f).toBe(true);
    for (const g of GROOVES) expect(GROOVE_META[g.id]?.kind, g.id).toBe('groove');
    for (const g of BASE_GROOVES) expect(GROOVE_META[g.id].added).toBe('base');
  });

  it('each new groove has ≥ 2 variants that really differ, and velocity shape (≥ 3 levels)', () => {
    for (const g of LIB01_GROOVES) {
      expect(g.variants.length, g.id).toBeGreaterThanOrEqual(2);
      const sigs = g.variants.map((_, i) => JSON.stringify(expandGroove(g, { ...base, variant: i }).hits.map((h) => [h.tick, h.voice, h.vel])));
      expect(new Set(sigs).size, g.id).toBe(g.variants.length);
      const vels = new Set(expandGroove(g, base).hits.map((h) => h.vel));
      expect(vels.size, g.id).toBeGreaterThanOrEqual(3);
    }
  });

  it('designed timing stays small (micro ≤ 12 ticks, offsets ≤ 30, humanize ≤ 8)', () => {
    for (const g of LIB01_GROOVES) {
      for (const m of g.micro ?? []) expect(Math.abs(m), g.id).toBeLessThanOrEqual(12);
      for (const o of Object.values(g.offsets ?? {})) expect(Math.abs(o!), g.id).toBeLessThanOrEqual(30);
      expect(g.humanize, g.id).toBeLessThanOrEqual(8);
    }
  });

  it('a fill variant (過門) is busier in the last beat than the basic one', () => {
    const lastBeat = (g: (typeof GROOVES)[number], v: number) => {
      const e = expandGroove(g, { ...base, variant: v, swing: 0 });
      return e.hits.filter((h) => h.tick >= e.lengthTicks - 960 - 40 && !['hatC', 'hatO', 'shaker', 'chipHat', 'ride', 'tambourine', 'triangle', 'guiro'].includes(h.voice)).length;
    };
    let n = 0;
    for (const g of LIB01_GROOVES) {
      const i = g.variants.findIndex((v) => v.name === '過門');
      if (i < 0) continue;
      n++;
      expect(lastBeat(g, i), g.id).toBeGreaterThan(lastBeat(g, 0));
    }
    expect(n).toBeGreaterThanOrEqual(20);
  });

  it('new drum voices are listed for synthesis and used by the library', () => {
    const used = new Set(LIB01_GROOVES.flatMap((g) => g.variants.flatMap((v) => Object.keys(v.steps))));
    for (const v of EXTRA_DRUM_VOICES) expect(used.has(v), v).toBe(true);
    expect(EXTRA_DRUM_VOICES.length).toBeLessThanOrEqual(10);
  });
});
