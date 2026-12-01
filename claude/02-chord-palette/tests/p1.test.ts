import { describe, expect, it } from 'vitest';
import { newProject } from '@core/domain/project';
import { harmonyOf, putRegion } from '@core/harmony/model';
import type { Note, Project } from '@core/domain/types';
import { EXT } from '@core/domain/types';
import { recipeById } from '../src/blueprint/recipes';
import { applyBlueprint, blueprintSignature, captureBlueprint, realize } from '../src/blueprint/blueprint';
import { sigOf } from '../src/blueprint/alchemy';
import { CARDS, playCard, drawCard } from '../src/blueprint/surprise';
import { WORLDS, enterWorld } from '../src/blueprint/worlds';
import { breed, fuse, lineage, removeNode, startNode, NO_LOCKS, type BreedTree } from '../src/blueprint/breed';
import { materialize, newSection, journeyLength, offsets, type Journey } from '../src/blueprint/journey';
import { timbreIdOf } from '@core/audio/patches';

const mel: Note = { id: 'm1', trackId: 'lead', startTick: 0, durationTicks: 1920, pitch: 72, velocity: 0.7 };
function work(id = 'P11'): Project {
  const base = newProject('t');
  const p: Project = { ...base, lengthTicks: 4 * 3840, notes: [{ ...mel, trackId: base.tracks[0].id }] };
  return applyBlueprint(p, realize(recipeById(id)!), { at: 0, fill: p.lengthTicks }).project;
}
const melOf = (p: Project) => p.notes.find((n) => n.id === 'm1');

describe('surprise cards', () => {
  it('at least the first six cards make a real, different result on a 4-chord work; the melody stays', () => {
    const p = work('P08');
    const made = CARDS.map((c) => ({ id: c.id, r: playCard(p, c.id, 3, 0) }));
    for (const { id, r } of made.slice(0, 6)) {
      expect(r.project, id).toBeTruthy();
      expect(sigOf(r.project!), id).not.toBe(sigOf(p));
      expect(melOf(r.project!), id).toEqual(melOf(p));
      expect(r.project!.lengthTicks).toBe(p.lengthTicks);
    }
    expect(made.filter((x) => x.r.project).length).toBeGreaterThanOrEqual(9);
  });
  it('a card that cannot apply says why, and the draw skips it', () => {
    const base = work('P08');
    const h = harmonyOf(base)!;
    let p = base;
    // no bass anywhere
    for (const r of h.regions) p = putRegion(p, harmonyOf(p)!, { ...r, bass: null });
    const r = playCard(p, 'no-ground', 1, 0);
    expect(r.project).toBeUndefined();
    expect(r.note).toBeTruthy();
    expect(drawCard(p, 1, 0, ['bright-sad', 'fake-home', 'do-nothing', 'stranger', 'one-note', 'shadow', 'late', 'window', 'familiar']).project).toBeUndefined();
  });
});

describe('parallel worlds', () => {
  it('keep every chord pitch set and strip boundary; change timbre, onsets and drums; melody untouched', () => {
    const p = work('P11');
    const before = harmonyOf(p)!.regions.map((r) => [r.start, r.dur, r.upper.join('.')]);
    const onsets = new Set<string>();
    for (const w of WORLDS) {
      const { project: q } = enterWorld(p, w);
      expect(harmonyOf(q)!.regions.map((r) => [r.start, r.dur, r.upper.join('.')]), w.id).toEqual(before);
      expect(melOf(q), w.id).toEqual(melOf(p));
      const h = harmonyOf(q)!;
      const ht = q.tracks.find((t) => t.id === h.harmonyTrackId)!;
      expect(timbreIdOf(q.patches.find((x) => x.id === ht.patchId)!)).toBe(w.harmony);
      expect((q.extensions![EXT] as { groove: { on: boolean } }).groove.on).toBe(w.groove.on);
      onsets.add(q.notes.filter((n) => n.trackId === h.harmonyTrackId).map((n) => `${n.startTick}:${n.durationTicks}`).join(','));
    }
    expect(onsets.size).toBeGreaterThanOrEqual(4);
  });
});

describe('breeding', () => {
  it('three different children per strength, parents unchanged, reproducible snapshots', () => {
    const p = work('P21');
    const root = startNode(captureBlueprint(p, { start: 0, end: p.lengthTicks }, '轉個彎', { kind: 'work' })!, '轉個彎');
    const sig0 = blueprintSignature(root.blueprint);
    for (const s of [1, 2, 3] as const) {
      const { children } = breed(root, s, 11, NO_LOCKS, 0);
      expect(children.length, `strength ${s}`).toBe(3);
      const sigs = new Set(children.map((c) => blueprintSignature(c.blueprint)));
      expect(sigs.size).toBe(3);
      expect(sigs.has(sig0)).toBe(false);
      for (const c of children) { expect(c.parents).toEqual([root.id]); expect(c.generatorVersion).toBe('claude-breed-1'); expect(c.blueprint.regions.every((r) => r.events?.length)).toBe(true); }
    }
    expect(blueprintSignature(root.blueprint)).toBe(sig0);
  });
  it('locks: first and last strip and the bass line survive two generations', () => {
    const p = work('P21');
    const root = startNode(captureBlueprint(p, { start: 0, end: p.lengthTicks }, 'x', { kind: 'work' })!, 'x');
    const locks = { ...NO_LOCKS, first: true, last: true, bass: true };
    const g1 = breed(root, 3, 5, locks, 0).children[0];
    const g2 = breed(g1, 3, 6, locks, 0).children[0];
    for (const g of [g1, g2]) {
      const a = root.blueprint.regions; const b = g.blueprint.regions;
      expect(b[0].upper).toEqual(a[0].upper);
      expect(b[b.length - 1].upper).toEqual(a[a.length - 1].upper);
      expect(b.map((r) => r.bass)).toEqual(a.map((r) => r.bass));
    }
    const tree: BreedTree = { version: 1, nodes: [root, g1, g2], current: g2.id };
    expect(lineage(tree, g2.id).map((n) => n.id)).toEqual([root.id, g1.id, g2.id]);
    const t2 = removeNode(tree, g1.id);
    expect(t2.nodes.some((n) => n.id === g2.id)).toBe(true);
    expect(lineage(t2, g2.id).map((n) => n.id)).toEqual([g2.id]);
  });
  it('fusion of two different-length parents stays on the first one’s timeline and says so', () => {
    const a = startNode(realize(recipeById('P01')!), 'A');
    const b = startNode(realize(recipeById('P24')!), 'B');
    const r = fuse(a, b, 1);
    expect(r.note).toMatch(/長度不同/);
    expect(r.children.length).toBeGreaterThanOrEqual(3);
    for (const c of r.children) { expect(c.blueprint.lengthTicks).toBe(a.blueprint.lengthTicks); expect(c.parents).toEqual([a.id, b.id]); expect(c.blueprint.regions.every((x) => !x.events)).toBe(true); }
  });
});

describe('journey', () => {
  it('three sections on one timeline with real silence and a closing, sent as ordinary strips', () => {
    const base = { ...newProject('j'), lengthTicks: 3840 };
    const j: Journey = { version: 1, ending: 'home', sections: [
      { ...newSection('出發', realize(recipeById('P01')!)), repeats: 2, junction: 'smooth' },
      { ...newSection('迷失', realize(recipeById('P15')!)), junction: 'space' },
      newSection('歸途', realize(recipeById('P19')!)),
    ] };
    expect(journeyLength(j)).toBe(16 * 3840);
    expect(offsets(j)).toEqual([0, 8 * 3840, 12 * 3840]);
    const q = materialize(base, j);
    expect(q.lengthTicks).toBe(16 * 3840);
    const rs = [...harmonyOf(q)!.regions].sort((a, b) => a.start - b.start);
    for (let i = 1; i < rs.length; i++) expect(rs[i].start).toBeGreaterThanOrEqual(rs[i - 1].start + rs[i - 1].dur);
    const gap = rs.find((r) => r.start === 12 * 3840 - 1920)!;
    expect(gap.upper).toEqual([]);
    expect(gap.noteIds).toEqual([]);
    const lean = rs.find((r) => r.start === 8 * 3840 - 1920)!;
    expect(lean.root).toBe(4); // E7 leaning into Am9 (first chord of 絲絨)
    expect(rs[rs.length - 1].source?.reason).toBe('C');
    const ids = q.notes.map((n) => n.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const n of q.notes) expect(n.startTick + n.durationTicks).toBeLessThanOrEqual(q.lengthTicks);
  });
});
