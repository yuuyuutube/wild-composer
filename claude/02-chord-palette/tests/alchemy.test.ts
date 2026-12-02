import { describe, expect, it } from 'vitest';
import { newProject } from '@core/domain/project';
import { harmonyOf, putRegion } from '@core/harmony/model';
import type { Note, Project } from '@core/domain/types';
import { m12 } from '../src/blueprint/chords';
import { recipeById } from '../src/blueprint/recipes';
import { applyBlueprint, realize } from '../src/blueprint/blueprint';
import { alchemy, takeCell, TOOLS, sigOf } from '../src/blueprint/alchemy';
import { draw, drawForMelody, fitScore, melodyFacts } from '../src/blueprint/draw';

const A = { seed: 7, home: 0, minor: false };
const mel: Note = { id: 'm1', trackId: 'lead', startTick: 0, durationTicks: 1920, pitch: 72, velocity: 0.7, pitchCurve: [{ tickOffset: 0, semitones: 0 }, { tickOffset: 900, semitones: 0.5 }] };
function work(id = 'P08'): Project {
  const base = newProject('t');
  const p: Project = { ...base, lengthTicks: 4 * 3840, notes: [{ ...mel, trackId: base.tracks[0].id }] };
  return applyBlueprint(p, realize(recipeById(id)!), { at: 0, fill: p.lengthTicks }).project;
}
const syms = (p: Project) => harmonyOf(p)!.regions.map((r) => r.source?.reason);
const ALL = (p: Project) => ({ start: 0, end: p.lengthTicks });

describe('alchemy', () => {
  it('every tool gives real, different, playable variants and never touches the melody', () => {
    const p = work();
    for (const t of TOOLS) {
      const r = alchemy(p, ALL(p), t.id, A);
      expect(r.variants.length, t.id).toBeGreaterThanOrEqual(2);
      const sigs = new Set(r.variants.map((v) => sigOf(v.project)));
      expect(sigs.size, t.id).toBe(r.variants.length);
      expect(sigs.has(sigOf(p)), t.id).toBe(false);
      for (const v of r.variants) {
        expect(v.project.notes.find((n) => n.id === 'm1'), `${t.id} ${v.id}`).toEqual(p.notes.find((n) => n.id === 'm1'));
        expect(v.project.lengthTicks).toBe(p.lengthTicks);
        const h = harmonyOf(v.project)!;
        // strips never overlap and cover the same time as before
        const rs = [...h.regions].sort((a, b) => a.start - b.start);
        for (let i = 1; i < rs.length; i++) expect(rs[i].start, `${t.id} ${v.id}`).toBeGreaterThanOrEqual(rs[i - 1].start + rs[i - 1].dur);
        expect(rs.reduce((s, x) => s + x.dur, 0)).toBe(p.lengthTicks);
        const ids = new Set(v.project.notes.map((n) => n.id));
        expect(ids.size).toBe(v.project.notes.length);
        for (const r2 of h.regions) for (const id of r2.noteIds) expect(ids.has(id)).toBe(true);
      }
    }
  });
  it('濃淡 follows the brief example: F G Em Am → Fmaj7 G7 Em7 Am7, then richer', () => {
    const p = work('P08');
    const r = alchemy(p, ALL(p), 'density', A);
    expect(syms(r.variants[0].project)).toEqual(['Fmaj7', 'G7', 'Em7', 'Am7']);
    expect(syms(r.variants[1].project)).toEqual(['Fmaj9', 'G9', 'Em9', 'Am9']);
  });
  it('a locked strip and a locked bass are kept exactly', () => {
    let p = work('P08');
    const h = harmonyOf(p)!;
    p = putRegion(p, h, { ...h.regions[1], locked: true }, false);
    const h2 = harmonyOf(p)!;
    p = putRegion(p, h2, { ...h2.regions[2], bassLock: true } as never, false);
    const lockedNotes = (q: Project) => { const hh = harmonyOf(q)!; const r1 = hh.regions.find((x) => x.start === 3840)!; return q.notes.filter((n) => r1.noteIds.includes(n.id)).map((n) => [n.startTick, n.pitch, n.durationTicks]); };
    const bassOf = (q: Project) => harmonyOf(q)!.regions.find((x) => x.start === 7680)!.bass;
    for (const t of TOOLS) for (const v of alchemy(p, ALL(p), t.id, A).variants) {
      expect(lockedNotes(v.project), `${t.id} ${v.id}`).toEqual(lockedNotes(p));
      expect(bassOf(v.project), `${t.id} ${v.id}`).toBe(bassOf(p));
    }
  });
  it('重心移動 keeps the upper voices and moves only the bass', () => {
    const p = work('P01');
    const v = alchemy(p, ALL(p), 'gravity', A).variants.find((x) => x.id === 'gravity:third')!;
    const a = harmonyOf(p)!.regions; const b = harmonyOf(v.project)!.regions;
    a.forEach((r, i) => { expect(b[i].upper).toEqual(r.upper); });
    expect(b.map((r) => m12(r.bass!))).toEqual([4, 11, 0, 9]);
  });
  it('迂迴 splits inside the strip and keeps total time; a strip that already leads on is left alone; E7 keeps its G#', () => {
    const p = work('P11');
    const v = alchemy(p, ALL(p), 'detour', A).variants[0];
    // Fmaj7 → (E7) and Am7 → (C7… → F) get a lead-in; E7 → Am and C7 → F already are one
    const rs = harmonyOf(v.project)!.regions.sort((a, b) => a.start - b.start);
    expect(rs.map((r) => `${r.start / 3840}:${r.source?.reason}`)).toEqual(['0:Fmaj7', '0.5:B7', '1:E7', '2:Am7', '2.5:G7', '3:C7']);
    const e7 = rs.find((r) => r.start === 3840)!;
    expect(e7.upper.map(m12)).toContain(8);
  });
  it('「只採用這一格」 takes one strip from a variant', () => {
    const p = work('P01');
    const v = alchemy(p, ALL(p), 'density', A).variants[0];
    const q = takeCell(p, v.project, { start: 3840, end: 7680 });
    expect(syms(q)).toEqual(['C', 'G7', 'Am', 'F']);
    expect(q.notes.find((n) => n.id === 'm1')).toEqual(p.notes.find((n) => n.id === 'm1'));
  });
  it('all locked → nothing to do (no fake change)', () => {
    let p = work('P01');
    for (const r of harmonyOf(p)!.regions) p = putRegion(p, harmonyOf(p)!, { ...r, locked: true }, false);
    const r = alchemy(p, ALL(p), 'wild', A);
    expect(r.variants).toHaveLength(0);
    expect(r.note).toBeTruthy();
  });
  it('the same seed reproduces the same wild variants', () => {
    const p = work('P21');
    const a = alchemy(p, ALL(p), 'wild', { ...A, seed: 99 }).variants.map((v) => sigOf(v.project));
    const b = alchemy(p, ALL(p), 'wild', { ...A, seed: 99 }).variants.map((v) => sigOf(v.project));
    expect(a).toEqual(b);
  });
});

describe('draw', () => {
  it('three different recipes, different styles, reproducible by seed', () => {
    const p = newProject('x');
    const a = draw(p, { mode: 'random', seed: 5 }).cards;
    expect(a).toHaveLength(3);
    expect(new Set(a.map((c) => c.recipeId)).size).toBe(3);
    expect(draw(p, { mode: 'random', seed: 5 }).cards).toEqual(a);
  });
  it('feeling draws only recipes with that image', () => {
    const a = draw(newProject('x'), { mode: 'feeling', seed: 3, moods: ['city'] }).cards;
    for (const c of a) expect(recipeById(c.recipeId)!.moods).toContain('city');
  });
  it('for a melody: 貼合 / 對比 / 意外, and the fit really prefers chord tones on long notes', () => {
    const base = newProject('m');
    const tr = base.tracks[0].id;
    // a melody that outlines C – G – Am – F on downbeats
    const notes: Note[] = [[0, 72], [3840, 71], [7680, 69], [11520, 69]].map(([t, p], i) => ({ id: `n${i}`, trackId: tr, startTick: t, durationTicks: 1920, pitch: p, velocity: 0.8 }));
    const p: Project = { ...base, lengthTicks: 4 * 3840, notes };
    const r = drawForMelody(p, { mode: 'melody', seed: 1 });
    expect(r.cards.map((c) => c.tendency)).toEqual(['fit', 'contrast', 'surprise']);
    const m = melodyFacts(p);
    expect(fitScore(m, recipeById('P01')!, 0).fit).toBeGreaterThan(fitScore(m, recipeById('P39')!, 0).fit);
    expect(r.cards[0].fit!).toBeGreaterThanOrEqual(0.9);
  });
  it('a melody of between-semitone notes is said to be unknown', () => {
    const base = newProject('m');
    const notes: Note[] = [0, 1, 2, 3].map((i) => ({ id: `n${i}`, trackId: base.tracks[0].id, startTick: i * 960, durationTicks: 900, pitch: 60.5 + i, velocity: 0.8 }));
    const r = drawForMelody({ ...base, notes }, { mode: 'melody', seed: 1 });
    expect(r.note).toMatch(/半音之間/);
    expect(r.cards).toHaveLength(3);
  });
});

import { realize as realize2, applyBlueprint as apply2 } from '../src/blueprint/blueprint';
import refFixture from '../../../docs/wild-composer-kit/fixtures/melody-reference.wild.json';
import { parseWild } from '@core/storage/wmf';
describe('melody fits stay audibly different', () => {
  it('貼合 / 對比 / 意外 are three different harmonies under the reference melody (many seeds)', () => {
    const ref = parseWild(JSON.stringify(refFixture)).project!;
    for (let seed = 1; seed <= 12; seed++) {
      const cards = drawForMelody(ref, { mode: 'melody', seed }).cards;
      const sigs = cards.map((c) => { const q = apply2(ref, realize2(recipeById(c.recipeId)!, { transpose: c.transpose }), { at: 0, fill: ref.lengthTicks }).project; return harmonyOf(q)!.regions.map((r) => r.upper.map((x) => x % 12).sort().join('.')).join('|'); });
      expect(new Set(sigs).size, `seed ${seed}: ${cards.map((c) => c.recipeId).join(',')}`).toBe(3);
    }
  });
});
