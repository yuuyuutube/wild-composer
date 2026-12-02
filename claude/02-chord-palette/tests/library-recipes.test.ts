/**
 * LIBRARY EXPANSION VOL. 01 — progression recipes P41–P110. Programmatic checks
 * only (structure, coverage, voicing, notes actually played); taste is the
 * user's ears.
 */
import { describe, expect, it } from 'vitest';
import { harmonyOf } from '@core/harmony/model';
import { PERFORMANCES } from '@core/harmony/performance';
import { RECIPE_FAMILIES } from '@core/library/meta';
import type { Note } from '@core/domain/types';
import { RECIPES, STYLE_NAMES, MOOD_NAMES } from '../src/blueprint/recipes';
import { LIB01_DEFS, RECIPE_META } from '../src/blueprint/recipes-lib01';
import { realize, blueprintWork } from '../src/blueprint/blueprint';
import { chordPcs, m12 } from '../src/blueprint/chords';
import { moveCost } from '../src/blueprint/lead';

const NEW = RECIPES.filter((r) => LIB01_DEFS.some((d) => d.id === r.id));
const bars = (r: { lengthTicks: number }) => r.lengthTicks / 3840;

describe('lib-01 recipes: data', () => {
  it('about seventy new recipes with ids P41 upward, in order', () => {
    expect(NEW.length).toBeGreaterThanOrEqual(60);
    expect(NEW.map((r) => r.id)).toEqual(NEW.map((_, i) => `P${41 + i}`));
  });
  it('names are plain Chinese images: no Latin letters, digits or theory words', () => {
    const theory = /和弦|和聲|調|級|屬|音階|副歌|終止|大三|小三|七|九/;
    const bad = NEW.filter((r) => /[A-Za-z0-9]/.test(r.name) || theory.test(r.name) || r.name.length > 9).map((r) => `${r.id} ${r.name}`);
    expect(bad).toEqual([]);
    expect(new Set(RECIPES.map((r) => r.name)).size).toBe(RECIPES.length);
  });
  it('tempo 60–140, known playing style, styles and moods have names, focus written', () => {
    const perfs = new Set(PERFORMANCES.map((p) => p.id));
    for (const r of NEW) {
      expect(r.tempo, r.id).toBeGreaterThanOrEqual(60);
      expect(r.tempo, r.id).toBeLessThanOrEqual(140);
      expect(perfs.has(r.perf), r.id).toBe(true);
      expect(STYLE_NAMES[r.style], r.id).toBeTruthy();
      for (const m of r.moods) expect(MOOD_NAMES[m], r.id).toBeTruthy();
      expect(r.focus.length, r.id).toBeGreaterThan(10);
    }
  });
  it('every style of the recipe list is used, and each new style has at least two recipes', () => {
    const count = new Map<string, number>();
    for (const r of RECIPES) count.set(r.style, (count.get(r.style) ?? 0) + 1);
    for (const s of Object.keys(STYLE_NAMES)) expect(count.get(s) ?? 0, s).toBeGreaterThanOrEqual(1);
    for (const s of ['gospel', 'bossa', 'latin', 'rock', 'impressionism', 'minimalism', 'game', 'folk', 'chamber', 'electronic']) expect(count.get(s) ?? 0, s).toBeGreaterThanOrEqual(2);
  });
  it('the metadata agrees with the recipe (family vs length / ending, tempo range holds the tempo)', () => {
    const bad: string[] = [];
    for (const r of RECIPES) {
      const m = RECIPE_META[r.id];
      if (!m) { bad.push(`${r.id} no meta`); continue; }
      if (!RECIPE_FAMILIES[m.family]) bad.push(`${r.id} family`);
      if (m.family === 'short' && bars(r) > 2) bad.push(`${r.id} short but ${bars(r)} bars`);
      if (m.family === 'long' && bars(r) < 6) bad.push(`${r.id} long but ${bars(r)} bars`);
      if (m.family === 'cadence' && r.ending !== 'cadence') bad.push(`${r.id} cadence family, ending ${r.ending}`);
      if (m.family === 'open' && r.ending !== 'open') bad.push(`${r.id} open family, ending ${r.ending}`);
      if (!m.tempo || r.tempo < m.tempo[0] || r.tempo > m.tempo[1]) bad.push(`${r.id} tempo ${r.tempo} vs ${m.tempo}`);
      if (!m.register || r.register < m.register[0] || r.register > m.register[1]) bad.push(`${r.id} register`);
      if (m.added !== (Number(r.id.slice(1)) <= 40 ? 'base' : 'lib-01')) bad.push(`${r.id} added`);
    }
    expect(bad).toEqual([]);
  });
  it('covers every recipe family and the section purposes', () => {
    const fams = new Set(NEW.map((r) => RECIPE_META[r.id].family));
    for (const f of Object.keys(RECIPE_FAMILIES)) expect(fams.has(f), f).toBe(true);
    expect(NEW.filter((r) => RECIPE_META[r.id].family === 'section').length).toBeGreaterThanOrEqual(6);
  });
  it('a harmonic idea is not a re-timed copy: no two recipes share the same chord sequence relative to the first root', () => {
    // stricter than the transposition test: ignores durations, so stretching a recipe in time is caught too
    const seq = (r: (typeof RECIPES)[number]) => { const c0 = r.chords[0].root; return r.chords.map((c) => `${m12(c.root - c0)}:${c.intervals.join('.')}:${c.bassPc === null ? '-' : m12(c.bassPc - c0)}`).join(' '); };
    const seen = new Map<string, string>(); const bad: string[] = [];
    for (const r of RECIPES) { const k = seq(r); if (seen.has(k)) bad.push(`${r.id} = ${seen.get(k)}`); else seen.set(k, r.id); }
    expect(bad).toEqual([]);
  });
});

const regionNotes = (id: string) => {
  const p = blueprintWork(realize(RECIPES.find((r) => r.id === id)!));
  const h = harmonyOf(p)!;
  const by = new Map(p.notes.map((n) => [n.id, n]));
  return h.regions.map((r) => r.noteIds.map((x) => by.get(x)!) as Note[]);
};

describe('lib-01 recipes: what really sounds', () => {
  it('every chord plays every tone it names in its own playing style (all failures listed)', () => {
    const bad: string[] = [];
    for (const r of NEW) {
      regionNotes(r.id).forEach((notes, i) => {
        const c = r.chords[i];
        const got = new Set(notes.map((n) => m12(n.pitch)));
        const miss = chordPcs(c.root, c.intervals, c.bassPc).filter((pc) => !got.has(pc));
        if (miss.length) bad.push(`${r.id} ${c.sym} (${r.perf}) misses ${miss.join(',')}`);
      });
    }
    expect(bad).toEqual([]);
  });
  it('slash and pedal basses really sound in the bass, below the upper voices', () => {
    const bad: string[] = [];
    for (const r of NEW) {
      const bp = realize(r);
      bp.regions.forEach((x, i) => {
        const c = r.chords[i];
        if (x.bass === null) { bad.push(`${r.id} ${c.sym} no bass`); return; }
        if (m12(x.bass) !== m12(c.bassPc ?? c.root)) bad.push(`${r.id} ${c.sym} bass pc`);
        if (x.upper[0] - x.bass < 5) bad.push(`${r.id} ${c.sym} bass too close (${x.bass} under ${x.upper[0]})`);
      });
    }
    expect(bad).toEqual([]);
  });
  it('voice leading stays smooth: the average upper movement per change is modest', () => {
    const bad: string[] = [];
    for (const r of NEW) {
      const rs = realize(r).regions;
      if (rs.length < 2) continue;
      let s = 0;
      for (let i = 1; i < rs.length; i++) s += moveCost(rs[i - 1].upper, rs[i].upper);
      const avg = s / (rs.length - 1);
      if (avg > 12) bad.push(`${r.id} avg move ${avg.toFixed(1)}`);
    }
    expect(bad).toEqual([]);
  });
  it('named bass walks really walk (P42 up, P43 / P53 / P82 down, P67 / P69 up by semitones)', () => {
    const line = (id: string) => realize(RECIPES.find((r) => r.id === id)!).regions.map((x) => x.bass!);
    const pcs = (id: string) => line(id).map(m12);
    expect(pcs('P42')).toEqual([0, 2, 4, 5, 7, 9, 11, 0]);
    expect(pcs('P43')).toEqual([5, 4, 2, 0]);
    expect(pcs('P53')).toEqual([9, 7, 6, 5]);
    expect(pcs('P82').slice(0, 5)).toEqual([2, 0, 11, 10, 9]);
    expect(pcs('P67').slice(0, 5)).toEqual([4, 5, 6, 7, 9]);
    expect(pcs('P69').slice(0, 5)).toEqual([0, 1, 2, 3, 4]);
    // and in real pitch the walk keeps its direction (no octave break inside the run)
    const up = line('P42'); for (let i = 1; i < 8; i++) expect(up[i], `P42 ${i}`).toBeGreaterThan(up[i - 1]);
    const dn = line('P82').slice(0, 5); for (let i = 1; i < 5; i++) expect(dn[i], `P82 ${i}`).toBeLessThan(dn[i - 1]);
  });
});

import { parseNotation } from '../src/blueprint/recipes';
import { describe as d2, expect as e2, it as i2 } from 'vitest';
d2('notation', () => {
  i2('a shared bar can hold chords with their own brackets', () => {
    const r = parseNotation('Am7 (E7(#9) A7(b13))');
    e2(r.chords.map((c) => [c.sym, c.start, c.dur])).toEqual([['Am7', 0, 3840], ['E7(#9)', 3840, 1920], ['A7(b13)', 5760, 1920]]);
  });
});
