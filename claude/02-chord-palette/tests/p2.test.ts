import { describe, expect, it } from 'vitest';
import { newProject } from '@core/domain/project';
import { harmonyOf, putRegion } from '@core/harmony/model';
import type { Note, Project } from '@core/domain/types';
import { EXT } from '@core/domain/types';
import { timbreIdOf } from '@core/audio/patches';
import { recipeById, RECIPES } from '../src/blueprint/recipes';
import { applyBlueprint, realize } from '../src/blueprint/blueprint';
import { WORLDS, enterWorld, worldById } from '../src/blueprint/worlds';
import { applyMix, cleanMix, describeMix, KEEP_ALL, mixOf, uniformWorld, type Mix } from '../src/blueprint/worldmix';
import { analyze, comfortZone, DNA_MIN, styleUse, type Chordish, type DnaInput } from '../src/blueprint/dna';

const mel: Note = { id: 'm1', trackId: 'lead', startTick: 0, durationTicks: 1920, pitch: 72, velocity: 0.7 };
function work(id = 'P11'): Project {
  const base = newProject('t');
  const p: Project = { ...base, lengthTicks: 4 * 3840, notes: [{ ...mel, trackId: base.tracks[0].id }] };
  return applyBlueprint(p, realize(recipeById(id)!), { at: 0, fill: p.lengthTicks }).project;
}
const melOf = (p: Project) => p.notes.find((n) => n.id === 'm1');
const sound = (p: Project) => p.notes.map((n) => `${n.trackId}:${n.startTick}:${n.durationTicks}:${n.pitch}:${n.velocity.toFixed(3)}`).sort().join('|');
const regionView = (p: Project) => harmonyOf(p)!.regions.map((r) => ({ start: r.start, dur: r.dur, root: r.root, upper: r.upper, bass: r.bass, perf: r.perf, density: r.density, velocity: r.velocity }));
const timbre = (p: Project, which: 'harmony' | 'bass') => {
  const h = harmonyOf(p)!;
  const t = p.tracks.find((x) => x.id === (which === 'harmony' ? h.harmonyTrackId : h.bassTrackId))!;
  return timbreIdOf(p.patches.find((x) => x.id === t.patchId)!);
};
const ext = (p: Project) => (p.extensions?.[EXT] ?? {}) as Record<string, unknown>;

describe('world mixing', () => {
  it('a mix with every part from one world sounds exactly like entering that world', () => {
    const p = work('P08');
    for (const w of WORLDS) {
      const a = enterWorld(p, w).project;
      const b = applyMix(p, mixOf(w.id)).project;
      expect(sound(b), w.id).toBe(sound(a));
      expect(regionView(b), w.id).toEqual(regionView(a));
      expect(timbre(b, 'harmony')).toBe(timbre(a, 'harmony'));
      expect(timbre(b, 'bass')).toBe(timbre(a, 'bass'));
      expect(ext(b).groove, w.id).toEqual(ext(a).groove);
      expect(ext(b).world).toEqual({ id: w.id, version: 1 });
    }
  });
  it('each part comes from its own world; the chords, melody and tempo never change', () => {
    const p = work('P08');
    const [A, B, C] = [WORLDS[1], WORLDS[4], WORLDS[9]];
    const mix: Mix = { sound: A.id, bassSound: null, playing: B.id, bassline: null, drums: C.id };
    const { project: q, changed } = applyMix(p, mix);
    expect(timbre(q, 'harmony')).toBe(A.harmony);
    expect(timbre(q, 'bass')).toBe(timbre(p, 'bass'));
    for (const r of harmonyOf(q)!.regions) { expect(r.perf).toBe(B.perf); expect(r.velocity).toBe(B.velocity); }
    expect(regionView(q).map((r) => r.bass)).toEqual(regionView(p).map((r) => r.bass));
    expect(regionView(q).map((r) => [r.start, r.dur, r.root, r.upper.join('.')])).toEqual(regionView(p).map((r) => [r.start, r.dur, r.root, r.upper.join('.')]));
    expect((ext(q).groove as { on: boolean }).on).toBe(C.groove.on);
    expect(ext(q).world).toEqual({ id: 'mix', version: 1, mix });
    expect(melOf(q)).toEqual(melOf(p));
    expect(q.tempoBpm).toBe(p.tempoBpm);
    expect(changed.length).toBe(harmonyOf(p)!.regions.filter((r) => r.upper.length).length);
    expect(describeMix(mix)).toContain(A.name);
    expect(uniformWorld(mix)).toBeNull();
  });
  it('applied to a selection, only the strips inside change and whole-work parts are reported as skipped', () => {
    const p = work('P08');
    const rs = harmonyOf(p)!.regions;
    const span = { start: rs[1].start, end: rs[1].start + rs[1].dur };
    const w = WORLDS.find((x) => x.perf !== rs[1].perf)!;
    const { project: q, changed, skipped } = applyMix(p, mixOf(w.id), span);
    expect(changed).toEqual([rs[1].id]);
    expect(skipped).toEqual(['sound', 'bassSound', 'drums']);
    const after = harmonyOf(q)!.regions;
    expect(after.find((r) => r.id === rs[1].id)!.perf).toBe(w.perf);
    for (const r of after.filter((x) => x.id !== rs[1].id)) expect(r.perf).toBe(rs.find((x) => x.id === r.id)!.perf);
    expect(timbre(q, 'harmony')).toBe(timbre(p, 'harmony'));
    expect(ext(q).groove).toEqual(ext(p).groove);
    expect(ext(q).world).toEqual(ext(p).world);
  });
  it('locked strips are left alone, a locked bass keeps its pitch', () => {
    let p = work('P08');
    const rs = harmonyOf(p)!.regions;
    p = putRegion(p, harmonyOf(p)!, { ...rs[0], locked: true });
    p = putRegion(p, harmonyOf(p)!, { ...harmonyOf(p)!.regions[2], bassLock: true } as never);
    const low = WORLDS.find((w) => w.bassStyle === 'low' || w.bassStyle === 'fifth')!;
    const play = WORLDS.find((w) => w.perf !== rs[0].perf)!;
    const { project: q, changed } = applyMix(p, { ...KEEP_ALL, playing: play.id, bassline: low.id });
    expect(changed).not.toContain(rs[0].id);
    const r0 = harmonyOf(q)!.regions.find((r) => r.id === rs[0].id)!;
    expect(r0.perf).toBe(rs[0].perf);
    expect(harmonyOf(q)!.regions.find((r) => r.start === rs[2].start)!.bass).toBe(rs[2].bass);
  });
  it('a stored mix that names a world that no longer exists keeps only the known parts', () => {
    const m = cleanMix({ sound: WORLDS[0].id, drums: 'gone-world', playing: 42 });
    expect(m).toEqual({ ...KEEP_ALL, sound: WORLDS[0].id });
    expect(describeMix(KEEP_ALL)).toBe('原本的');
    expect(worldById('gone-world')).toBeFalsy();
  });
});

const C = (root: number, intervals: number[], bass: number | null = null, perf = 'block'): Chordish => ({ root, intervals, bass, perf });
const saved = (chords: Chordish[], recipeId?: string, tags: string[] = []) => ({ name: 'x', tags, createdAt: Date.UTC(2026, 10, 1), source: { kind: recipeId ? 'recipe' : 'work', recipeId }, chords });

describe('harmony DNA', () => {
  it('says 還在探索 below the minimum, and shows counts with their denominator', () => {
    const r = analyze({ saved: [saved([C(60, [0, 4, 7]), C(65, [0, 4, 7])])], works: [], events: [] });
    const q = r.sections.find((s) => s.id === 'quality')!;
    expect(q.total).toBe(2);
    expect(q.enough).toBe(false);
    expect(q.scope).toContain('2 個和弦');
    expect(q.scope).toContain('1 組收藏');
  });
  it('counts chord colours across the collection and works; unknown clusters are kept apart', () => {
    const chords = [C(60, [0, 4, 7]), C(57, [0, 3, 7]), C(65, [0, 4, 7]), C(67, [0, 4, 7, 10]), C(60, [0, 1, 2, 3])];
    const r = analyze({ saved: [saved(chords)], works: [{ title: 'w', updatedAt: 1, chords: [C(60, [0, 4, 7])] }], events: [] });
    const q = r.sections.find((s) => s.id === 'quality')!;
    expect(q.total).toBe(6);
    expect(q.enough).toBe(true);
    expect(q.unknown?.count).toBe(1);
    expect(q.unknown?.label).toBe('未知音群');
    expect(q.rows[0].count).toBe(3);
    expect(q.rows.reduce((a, x) => a + x.count, 0) + (q.unknown?.count ?? 0)).toBe(q.total);
    // nothing is a percentage or a score
    expect(JSON.stringify(r)).not.toMatch(/%|score|喜好度/);
  });
  it('bass motion, endings, extensions and the user’s own tags', () => {
    const prog = [C(60, [0, 4, 7], 48), C(55, [0, 4, 7, 10], 43), C(57, [0, 3, 7, 14], 45), C(60, [0, 4, 7], 48)];
    const r = analyze({ saved: [saved(prog, undefined, ['夜晚', '夜晚'])], works: [], events: [] });
    const bass = r.sections.find((s) => s.id === 'bass')!;
    expect(bass.total).toBe(3);
    expect(r.sections.find((s) => s.id === 'ending')!.rows[0].key).toBe('home');
    expect(r.sections.find((s) => s.id === 'extension')!.rows.find((x) => x.key === 'ext')!.count).toBe(1);
    expect(r.sections.find((s) => s.id === 'tags')!.rows).toEqual([{ key: 't:夜晚', label: '夜晚', count: 2, theory: undefined }]);
  });
  it('only accepted actions are counted; recipe styles come from the collection and accepted recipes', () => {
    const rc = RECIPES[0];
    const input: DnaInput = {
      saved: [saved([C(60, [0, 4, 7])], rc.id)],
      works: [],
      events: [{ id: 'a', at: 5, kind: 'recipe', label: rc.name, ref: `recipe:${rc.id}` }, { id: 'b', at: 6, kind: 'world', label: 'w', ref: 'world:x' }],
    };
    const r = analyze(input);
    expect(r.sections.find((s) => s.id === 'actions')!.total).toBe(2);
    const fam = r.sections.find((s) => s.id === 'family')!;
    expect(fam.total).toBe(2);
    expect(fam.rows[0].key).toBe(rc.style);
    expect(styleUse(input).get(rc.style)).toBe(2);
    expect(r.counts).toEqual({ saved: 1, works: 0, events: 2 });
  });
  it('an empty device gives an honest empty report', () => {
    const r = analyze({ saved: [], works: [], events: [] });
    expect(r.range).toBeNull();
    for (const s of r.sections) { expect(s.total).toBe(0); expect(s.enough).toBe(false); }
    expect(DNA_MIN).toBeGreaterThan(1);
  });
});

describe('跳出舒適圈', () => {
  it('picks three different styles, least used first, and never a hidden recipe', () => {
    const used = RECIPES.find((r) => r.style === RECIPES[0].style)!;
    const input: DnaInput = { saved: Array.from({ length: 6 }, () => saved([C(60, [0, 4, 7])], used.id)), works: [], events: [] };
    const hidden = new Set(RECIPES.filter((r) => r.style !== used.style).slice(0, 5).map((r) => r.id));
    for (let seed = 1; seed < 30; seed++) {
      const z = comfortZone(input, seed, (r) => !hidden.has(r.id));
      expect(z.length).toBe(3);
      expect(new Set(z.map((x) => x.style)).size).toBe(3);
      expect(z.map((x) => x.style)).not.toContain(used.style);
      for (const x of z) { expect(hidden.has(x.recipeId)).toBe(false); expect(x.uses).toBe(0); }
    }
    expect(comfortZone(input, 7)).toEqual(comfortZone(input, 7));
  });
});
