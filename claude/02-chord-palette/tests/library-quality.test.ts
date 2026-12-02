/**
 * LIBRARY EXPANSION VOL. 01 — quality gate for 02 materials (§13): recipes,
 * harmony playing styles, worlds. Programmatic only; audio is checked by the
 * eval renders and taste by the user.
 */
import { describe, expect, it } from 'vitest';
import { newProject } from '@core/domain/project';
import { harmonyOf } from '@core/harmony/model';
import { PERFORMANCES, perform } from '@core/harmony/performance';
import { checkMeta, type MaterialMeta } from '@core/library/meta';
import type { Project } from '@core/domain/types';
import { RECIPES } from '../src/blueprint/recipes';
import { RECIPE_META } from '../src/blueprint/recipes-lib01';
import { WORLDS } from '../src/blueprint/worlds';
import { WORLD_META } from '../src/blueprint/worlds-lib01';
import { PERF_META } from '@core/harmony/patterns-lib01';
import { applyBlueprint, realize } from '../src/blueprint/blueprint';
import { enterWorld } from '../src/blueprint/worlds';
import { chordPcs, m12 } from '../src/blueprint/chords';

const metaOk = (items: Array<{ id: string }>, meta: Record<string, MaterialMeta>, kind: string) => {
  const out: string[] = [];
  for (const it of items) { const m = meta[it.id]; if (!m) { out.push(`${kind}:${it.id} has no metadata`); continue; } if (m.kind !== kind) out.push(`${kind}:${it.id} kind`); for (const p of checkMeta(m)) out.push(`${kind}:${it.id} ${p}`); }
  for (const id of Object.keys(meta)) if (!items.some((x) => x.id === id)) out.push(`${kind}: metadata for unknown ${id}`);
  return out;
};

describe('recipes', () => {
  it('every recipe really sounds all the chord tones it names, inside a playable range', () => {
    const bad: string[] = [];
    for (const r of RECIPES) {
      const bp = realize(r);
      bp.regions.forEach((x, i) => {
        const c = r.chords[i];
        const sounding = new Set([...x.upper, ...(x.bass === null ? [] : [x.bass])].map(m12));
        for (const pc of chordPcs(c.root, c.intervals, c.bassPc)) if (!sounding.has(pc)) bad.push(`${r.id} ${c.sym} misses ${pc}`);
        for (const p of x.upper) if (p < 48 || p > 90) bad.push(`${r.id} ${c.sym} upper ${p}`);
        if (x.bass !== null && (x.bass < 28 || x.bass > 57)) bad.push(`${r.id} ${c.sym} bass ${x.bass}`);
      });
    }
    expect(bad).toEqual([]);
  });
  it('the library covers short, long, cadential and open recipes, not only 4-bar loops', () => {
    const bars = RECIPES.map((r) => r.lengthTicks / 3840);
    expect(bars.filter((b) => b <= 2).length).toBeGreaterThanOrEqual(RECIPES.length > 40 ? 8 : 0);
    expect(bars.filter((b) => b >= 8).length).toBeGreaterThanOrEqual(8);
    expect(RECIPES.filter((r) => r.ending === 'cadence').length).toBeGreaterThanOrEqual(RECIPES.length > 40 ? 15 : 5);
    expect(RECIPES.filter((r) => r.ending === 'open').length).toBeGreaterThanOrEqual(RECIPES.length > 40 ? 8 : 2);
  });
  it('every recipe has valid metadata', () => { expect(metaOk(RECIPES, RECIPE_META, 'recipe')).toEqual([]); });
});

describe('harmony playing styles', () => {
  const up = [60, 64, 67, 71]; const bass = 40;
  it('every style keeps its events inside the strip, uses only the chord pitches, and is not silent', () => {
    const bad: string[] = [];
    for (const p of PERFORMANCES) {
      for (const dur of [1920, 3840, 7680]) {
        const ev = perform(up, bass, dur, p.id, 9, { density: 0.5 });
        if (!ev.length) bad.push(`${p.id}@${dur} silent`);
        for (const e of ev) {
          if (e.start < 0 || e.start + e.dur > dur || e.dur < 30) bad.push(`${p.id}@${dur} ${e.start}+${e.dur}`);
          if (e.role === 'upper' && !up.some((u) => m12(u) === m12(e.pitch))) bad.push(`${p.id} foreign pitch ${e.pitch}`);
          if (!(e.vel > 0 && e.vel <= 1)) bad.push(`${p.id} vel ${e.vel}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });
  it('no two styles play the same rhythm (onset / length pattern over two bars)', () => {
    const seen = new Map<string, string>(); const bad: string[] = [];
    for (const p of PERFORMANCES) {
      const k = perform(up, bass, 7680, p.id, 9, { density: 0.5 }).map((e) => `${e.role[0]}${Math.round(e.start / 60)}:${Math.round(e.dur / 60)}`).join(' ');
      if (seen.has(k)) bad.push(`${p.id} = ${seen.get(k)}`); else seen.set(k, p.id);
    }
    expect(bad).toEqual([]);
  });
  it('a style is deterministic for a seed (a loop sounds the same every pass)', () => {
    for (const p of PERFORMANCES) expect(JSON.stringify(perform(up, bass, 3840, p.id, 4))).toBe(JSON.stringify(perform(up, bass, 3840, p.id, 4)));
  });
  it('every style has valid metadata', () => { expect(metaOk(PERFORMANCES, PERF_META, 'perf')).toEqual([]); });
});

describe('worlds', () => {
  const p: Project = (() => { const b = { ...newProject('w'), lengthTicks: 4 * 3840 }; return applyBlueprint(b, realize(RECIPES.find((r) => r.id === 'P11')!), { at: 0, fill: b.lengthTicks }).project; })();
  it('every world keeps chord pitches and strip boundaries, and really changes how it plays', () => {
    const base = harmonyOf(p)!.regions.map((r) => `${r.start}+${r.dur}:${r.upper.join('.')}`).join(' ');
    const bad: string[] = [];
    const sounds = new Map<string, string>();
    for (const w of WORLDS) {
      const q = enterWorld(p, w).project;
      if (harmonyOf(q)!.regions.map((r) => `${r.start}+${r.dur}:${r.upper.join('.')}`).join(' ') !== base) bad.push(`${w.id} changed the chords`);
      const k = JSON.stringify([w.harmony, w.bass, w.perf, w.groove, w.bassStyle, w.density]);
      if (sounds.has(k)) bad.push(`${w.id} = ${sounds.get(k)}`); else sounds.set(k, w.id);
    }
    expect(bad).toEqual([]);
  });
  it('every world has valid metadata', () => { expect(metaOk(WORLDS, WORLD_META, 'world')).toEqual([]); });
});
