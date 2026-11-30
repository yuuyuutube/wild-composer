import { describe, expect, it } from 'vitest';
import { exportWild, parseWild } from '@core/storage/wmf';
import { harmonyOf, putRegion, refTrackIds } from '@core/harmony/model';
import { addVersion, recolour, regionsOf, removeVersion, switchVersion, takeFromVersion, versionsOf, editRegion, applySketch, melodyNotes } from '../src/app/ops';
import { buildSketch, SKETCHES } from '@core/harmony/sketches';
import { story, reference } from '../src/eval/assets';

const sig = (p: ReturnType<typeof story>) => regionsOf(p).map((r) => `${r.bass}|${r.upper.join(',')}`).join(' ');
const melody = (p: ReturnType<typeof story>) => JSON.stringify(p.notes.filter((n) => refTrackIds(p).includes(n.trackId)));

describe('three versions of the same melody (H31)', () => {
  it('add → change → switch back and forth: melody, tempo and timbres fixed; each version keeps its harmony', () => {
    const a = story('clear');
    const ab = addVersion(a);
    expect(versionsOf(ab)!.list.length).toBe(2);
    expect(versionsOf(ab)!.active).toBe(1);
    const b = recolour(ab, 5);
    expect(sig(b)).not.toBe(sig(a));
    const backToA = switchVersion(b, 0);
    expect(sig(backToA)).toBe(sig(a));
    expect(melody(backToA)).toBe(melody(a));
    expect(backToA.tempoBpm).toBe(a.tempoBpm);
    expect(backToA.tracks).toEqual(a.tracks);
    const backToB = switchVersion(backToA, 1);
    expect(sig(backToB)).toBe(sig(b));
    // note ids stay unique in every state
    for (const p of [ab, b, backToA, backToB]) expect(new Set(p.notes.map((n) => n.id)).size).toBe(p.notes.length);
    // a third, then remove one
    const c = recolour(addVersion(backToB), 9);
    expect(versionsOf(c)!.list.length).toBe(3);
    expect(addVersion(c)).toBe(c);
    const removed = removeVersion(c, 1);
    expect(versionsOf(removed)!.list.length).toBe(2);
    expect(sig(removed)).toBe(sig(c));
  });
  it('take one strip from another version', () => {
    const a = story('clear');
    const b = recolour(addVersion(a), 5);
    const first = regionsOf(a)[0];
    const mixed = takeFromVersion(b, 0, { start: first.start, end: first.start + first.dur });
    expect(regionsOf(mixed)[0].upper).toEqual(first.upper);
    expect(regionsOf(mixed)[1].upper).toEqual(regionsOf(b)[1].upper);
  });
  it('versions survive a WMF round trip and a valid export', () => {
    const b = recolour(addVersion(story('tender')), 3);
    const back = parseWild(exportWild(b));
    expect(back.ok).toBe(true);
    expect(sig(switchVersion(back.project!, 0))).toBe(sig(story('tender')));
  });
});

describe('recolour and lock (H32)', () => {
  it('recolouring changes unlocked strips only, never the melody, and is not a fixed loop', () => {
    let p = story('tender');
    const h = harmonyOf(p)!;
    const keep = regionsOf(p)[1];
    p = putRegion(p, h, { ...keep, locked: true }, false);
    const outs = new Set<string>();
    for (const seed of [1, 2, 3, 4]) {
      const q = recolour(p, seed);
      expect(regionsOf(q).find((r) => r.id === keep.id)).toBeTruthy();
      expect(q.notes.filter((n) => keep.noteIds.includes(n.id))).toEqual(p.notes.filter((n) => keep.noteIds.includes(n.id)));
      expect(melody(q)).toBe(melody(p));
      outs.add(sig(q));
    }
    expect(outs.size).toBeGreaterThan(1);
  });
  it('a sketch does not paint over a locked strip', () => {
    let p = editRegion(story('clear'), regionsOf(story('clear'))[0].id, {});
    const r0 = regionsOf(p)[0];
    p = putRegion(p, harmonyOf(p)!, { ...r0, locked: true }, false);
    const ref = reference();
    const chords = buildSketch(SKETCHES[0], { lengthTicks: p.lengthTicks, melody: melodyNotes(p), root: ref.assistance.rootPitchClass, scale: ref.assistance.scaleIntervals, mode: 'greenhouse', seed: 2, barsPer: 0.5 });
    const q = applySketch(p, chords, 'qa');
    expect(regionsOf(q).find((r) => r.id === r0.id)?.upper).toEqual(r0.upper);
  });
});
