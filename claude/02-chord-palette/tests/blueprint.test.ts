import { describe, expect, it } from 'vitest';
import { newProject } from '@core/domain/project';
import { harmonyOf, reconcile } from '@core/harmony/model';
import type { Note, Project } from '@core/domain/types';
import { parseChord, chordPcs, m12 } from '../src/blueprint/chords';
import { RECIPES, recipeById, BENCHMARK } from '../src/blueprint/recipes';
import { realize, applyBlueprint, captureBlueprint, blueprintWork, blueprintSignature } from '../src/blueprint/blueprint';
import { totalMovement, lead } from '../src/blueprint/lead';

const pcsOfNotes = (ns: Note[]) => [...new Set(ns.map((n) => m12(n.pitch)))].sort((a, b) => a - b);

describe('chord symbols', () => {
  it('parses every quality to the right pitch classes', () => {
    const cases: Array<[string, number[]]> = [
      ['C7', [0, 4, 7, 10]], ['Cmaj7', [0, 4, 7, 11]], ['Cm7', [0, 3, 7, 10]], ['Cadd9', [0, 2, 4, 7]], ['Cmaj9', [0, 2, 4, 7, 11]],
      ['Bm7b5', [2, 5, 9, 11]], ['Gsus4', [0, 2, 7]], ['Fmaj7(#11)', [0, 4, 5, 9, 11]], ['E7(b9)', [2, 4, 5, 8, 11]],
      ['G13', [4, 5, 7, 9, 11]], ['Dm11', [0, 2, 4, 5, 7]], ['Am6', [0, 4, 6, 9]], ['Dq', [0, 2, 7]],
    ];
    for (const [sym, pcs] of cases) { const c = parseChord(sym); expect(chordPcs(c.root, c.intervals), sym).toEqual(pcs); }
  });
  it('slash bass is its own pitch class, even outside the chord', () => {
    expect(parseChord('G/B').bassPc).toBe(11);
    const fe = parseChord('F/E');
    expect(fe.bassPc).toBe(4);
    expect(chordPcs(fe.root, fe.intervals)).not.toContain(4);
  });
  it('7 / maj7 / m7 never collapse into one', () => {
    expect(parseChord('C7').intervals).not.toEqual(parseChord('Cmaj7').intervals);
    expect(parseChord('Cm7').intervals).not.toEqual(parseChord('C7').intervals);
  });
});

describe('library', () => {
  it('keeps the 40 base recipes P01–P40 first; ids unique; parsed chords and whole-bar lengths', () => {
    expect(RECIPES.length).toBeGreaterThanOrEqual(40);
    expect(RECIPES.slice(0, 40).map((r) => r.id)).toEqual(Array.from({ length: 40 }, (_, i) => `P${String(i + 1).padStart(2, '0')}`));
    expect(new Set(RECIPES.map((r) => r.id)).size).toBe(RECIPES.length);
    for (const r of RECIPES) {
      expect(r.lengthTicks % 3840, r.id).toBe(0);
      expect(r.chords.reduce((s, c) => s + c.dur, 0), r.id).toBe(r.lengthTicks);
    }
  });
  it('no two recipes are a transposed copy of each other', () => {
    const shape = (id: string) => { const r = recipeById(id)!; const c0 = r.chords[0].root; return r.chords.map((c) => `${c.start}:${c.dur}:${m12(c.root - c0)}:${c.intervals.join('.')}:${c.bassPc === null ? '-' : m12(c.bassPc - c0)}`).join(' '); };
    expect(new Set(RECIPES.map((r) => shape(r.id))).size).toBe(RECIPES.length);
  });
  it('benchmarks keep the brief skeleton and time', () => {
    const syms = (id: string) => recipeById(id)!.chords.map((c) => `${c.sym}@${c.start / 3840}+${c.dur / 3840}`).join(' ');
    expect(BENCHMARK).toEqual(['P01', 'P03', 'P08', 'P11', 'P12', 'P19']);
    expect(syms('P01')).toBe('C@0+1 G@1+1 Am@2+1 F@3+1');
    expect(syms('P03')).toBe('Am@0+1 F@1+1 C@2+1 G@3+1');
    expect(syms('P08')).toBe('F@0+1 G@1+1 Em@2+1 Am@3+1');
    expect(syms('P11')).toBe('Fmaj7@0+1 E7@1+1 Am7@2+1 C7@3+1');
    expect(syms('P12')).toBe('Fmaj7@0+1 E7@1+1 Am7@2+2 Gm7@4+0.5 C7@4.5+0.5');
    expect(syms('P19')).toBe('Dm7@0+1 G7@1+1 Cmaj7@2+2');
  });
});

function applied(id: string): Project {
  return blueprintWork(realize(recipeById(id)!));
}
const regionNotes = (p: Project) => {
  const h = harmonyOf(p)!;
  const by = new Map(p.notes.map((n) => [n.id, n]));
  return h.regions.map((r) => ({ r, notes: r.noteIds.map((id) => by.get(id)!), bass: r.noteIds.map((id) => by.get(id)!).filter((n) => n.trackId === h.bassTrackId) }));
};

describe('realize + apply', () => {
  it('P05 and P29 really sound the descending bass C B A G F E D G', () => {
    for (const id of ['P05', 'P29']) {
      const rn = regionNotes(applied(id));
      expect(rn.map((x) => m12(x.bass[0].pitch)), id).toEqual([0, 11, 9, 7, 5, 4, 2, 7]);
      const line = rn.map((x) => x.bass[0].pitch);
      for (let i = 1; i < 7; i++) expect(line[i], `${id} step ${i}`).toBeLessThan(line[i - 1]);
      for (const p of line) { expect(p).toBeGreaterThanOrEqual(33); expect(p).toBeLessThanOrEqual(55); }
    }
  });
  it('P11 keeps G# in E7 and Bb in C7; P12 really plays Gm7 then C7', () => {
    const rn = regionNotes(applied('P11'));
    expect(pcsOfNotes(rn[1].notes)).toContain(8);
    expect(pcsOfNotes(rn[3].notes)).toContain(10);
    const p12 = regionNotes(applied('P12'));
    expect(p12.map((x) => [x.r.start, x.r.dur, x.r.source?.reason])).toEqual([[0, 3840, 'Fmaj7'], [3840, 3840, 'E7'], [7680, 7680, 'Am7'], [15360, 1920, 'Gm7'], [17280, 1920, 'C7']]);
    expect(pcsOfNotes(p12[3].notes)).toEqual([2, 5, 7, 10]);
    expect(pcsOfNotes(p12[4].notes)).toEqual([0, 4, 7, 10]);
  });
  it('every recipe plays every chord tone it names (upper + bass), in range, valid MIDI', () => {
    for (const rec of RECIPES) {
      const rn = regionNotes(applied(rec.id));
      expect(rn.length, rec.id).toBe(rec.chords.length);
      rn.forEach(({ notes }, i) => {
        const c = rec.chords[i];
        const want = chordPcs(c.root, c.intervals, c.bassPc);
        expect(pcsOfNotes(notes), `${rec.id} ${c.sym}`).toEqual(want);
        for (const n of notes) { expect(n.pitch).toBeGreaterThanOrEqual(0); expect(n.pitch).toBeLessThanOrEqual(127); }
        for (const n of notes) expect(n.startTick + n.durationTicks).toBeLessThanOrEqual(rec.lengthTicks);
      });
    }
  });
  it('voice leading moves less than a fixed close-root voicing (loop seam included)', () => {
    const rec = recipeById('P08')!;
    const chords = rec.chords.map((c) => ({ root: c.root, intervals: c.intervals, bassPc: c.bassPc }));
    const smooth = lead(chords, { center: 62, loop: true });
    const naive = rec.chords.map((c) => ({ upper: c.intervals.map((i) => 60 + c.root + i - (c.root > 6 ? 12 : 0)), bass: null }));
    expect(totalMovement(smooth, true)).toBeLessThan(totalMovement(naive, true));
  });
  it('applying under a melody never touches the melody; loops are counted and cut at the end', () => {
    const base = newProject('t');
    const mel: Note = { id: 'm1', trackId: base.tracks[0].id, startTick: 100, durationTicks: 500, pitch: 67.5, velocity: 0.7, pitchCurve: [{ tickOffset: 0, semitones: 0 }, { tickOffset: 400, semitones: 1 }] };
    const p: Project = { ...base, lengthTicks: 3840 * 6, notes: [mel] };
    const r = applyBlueprint(p, realize(recipeById('P01')!), { at: 0, fill: p.lengthTicks });
    expect(r.repeats).toBe(2);
    expect(r.cut).toBe(true);
    expect(r.project.notes.find((n) => n.id === 'm1')).toEqual(mel);
    expect(harmonyOf(r.project)!.regions).toHaveLength(6);
    expect(r.project.tempoBpm).toBe(p.tempoBpm);
  });
  it('a re-opened work keeps every strip un-edited (notes = renderer output); capture → apply is exact', () => {
    const w = applied('P15');
    const again = reconcile(w);
    expect(harmonyOf(again)!.regions.every((r) => !r.edited)).toBe(true);
    const bp = captureBlueprint(w, { start: 0, end: w.lengthTicks }, 'x', { kind: 'work' })!;
    const w2 = blueprintWork(bp);
    const a = regionNotes(w).flatMap((x) => x.notes.map((n) => [n.startTick, n.durationTicks, n.pitch, n.velocity]));
    const b = regionNotes(w2).flatMap((x) => x.notes.map((n) => [n.startTick, n.durationTicks, n.pitch, n.velocity]));
    expect(b).toEqual(a);
    expect(blueprintSignature(bp)).toBe(blueprintSignature(captureBlueprint(w2, { start: 0, end: w2.lengthTicks }, 'y', { kind: 'work' })!));
  });
  it('transposing moves the chords and bass together and keeps the shape', () => {
    const a = realize(recipeById('P05')!);
    const b = realize(recipeById('P05')!, { transpose: 3 });
    expect(b.regions.map((r) => m12(r.bassPc ?? r.root))).toEqual(a.regions.map((r) => m12((r.bassPc ?? r.root) + 3)));
    expect(b.regions[1].sym).toBe('Bb/D');
  });
});
