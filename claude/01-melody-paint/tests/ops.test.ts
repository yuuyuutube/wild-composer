import { describe, expect, it } from 'vitest';
import * as ops from '../src/domain/ops';
import { History } from '../src/domain/history';
import { newProject } from '../src/domain/project';
import { compileStroke } from '../src/domain/compile';
import { defaultParams } from '../src/domain/brushes';
import { curveAt, notePitchAt } from '../src/domain/music';
import type { Note, Project, Stroke } from '../src/domain/types';

const curved: Note = {
  id: 'c', trackId: 'lead', startTick: 1000, durationTicks: 1000, pitch: 60,
  velocity: 0.7, pitchCurve: [{ tickOffset: 0, semitones: 0 }, { tickOffset: 400, semitones: 2 }, { tickOffset: 1000, semitones: -1 }],
};

describe('local overwrite splits notes and curves correctly', () => {
  it('keeps the non-covered parts with interpolated boundary points', () => {
    const out = ops.cutNotes([curved], new Set(['lead']), 1200, 1600);
    expect(out).toHaveLength(2);
    const [left, right] = out;
    expect(left.id).toBe('c');
    expect(left.startTick).toBe(1000);
    expect(left.durationTicks).toBe(200);
    expect(right.startTick).toBe(1600);
    expect(right.durationTicks).toBe(400);
    expect(right.id).not.toBe('c');
    // sounding pitch is unchanged at every surviving tick
    for (const t of [1000, 1100, 1199]) expect(notePitchAt(left, t)).toBeCloseTo(notePitchAt(curved, t), 6);
    for (const t of [1600, 1700, 1999]) expect(notePitchAt(right, t)).toBeCloseTo(notePitchAt(curved, t), 6);
    // curve invariants
    for (const n of out) {
      expect(n.pitchCurve![0].tickOffset).toBe(0);
      expect(n.pitchCurve![n.pitchCurve!.length - 1].tickOffset).toBeLessThanOrEqual(n.durationTicks);
      for (let i = 1; i < n.pitchCurve!.length; i++) expect(n.pitchCurve![i].tickOffset).toBeGreaterThan(n.pitchCurve![i - 1].tickOffset);
    }
  });

  it('leaves other tracks and notes outside the region untouched', () => {
    const other: Note = { ...curved, id: 'o', trackId: 'voice-2' };
    const before: Note = { id: 'b', trackId: 'lead', startTick: 0, durationTicks: 500, pitch: 62, velocity: 0.5 };
    const out = ops.cutNotes([other, before, curved], new Set(['lead']), 1000, 2000);
    expect(out).toContain(other);
    expect(out).toContain(before);
    expect(out.find((n) => n.id === 'c')).toBeUndefined();
  });

  it('a new stroke replaces only its own time range on its track', () => {
    let p: Project = { ...newProject(), notes: [{ id: 'long', trackId: 'lead', startTick: 0, durationTicks: 7680, pitch: 60, velocity: 0.6 }] };
    const st: Stroke = { id: 's1', trackId: 'lead', brushId: 'pencil', startTick: 1920, endTick: 3840, pitchLow: 48, pitchHigh: 76, points: [{ x: 0, y: 0.3 }, { x: 1, y: 0.3 }] };
    const r = compileStroke(st, { assistance: p.assistance, lengthTicks: p.lengthTicks, params: defaultParams('pencil'), seed: 1 });
    p = ops.addStroke(p, st, r.notes, r.regions, false);
    const lead = p.notes.filter((n) => n.trackId === 'lead').sort((a, b) => a.startTick - b.startTick);
    expect(lead[0]).toMatchObject({ startTick: 0, durationTicks: 1920, pitch: 60 });
    expect(lead[lead.length - 1]).toMatchObject({ startTick: 3840, pitch: 60 });
    expect(lead.some((n) => n.sourceStrokeId === 's1')).toBe(true);
    // layering keeps the long note whole
    const layered = ops.addStroke({ ...newProject(), notes: [{ id: 'long', trackId: 'lead', startTick: 0, durationTicks: 7680, pitch: 60, velocity: 0.6 }] }, st, r.notes, r.regions, true);
    expect(layered.notes.find((n) => n.id === 'long')!.durationTicks).toBe(7680);
  });
});

describe('editing', () => {
  const base: Project = { ...newProject(), notes: [curved, { id: 'p', trackId: 'lead', startTick: 3000, durationTicks: 480, pitch: 64, velocity: 0.5 }] };
  it('eraser cuts only near the path and keeps the rest', () => {
    const out = ops.eraseAlong(base, new Set(['lead']), [{ tick: 3100, pitch: 64 }, { tick: 3200, pitch: 64 }], 1);
    const pieces = out.notes.filter((n) => n.pitch === 64);
    expect(pieces.length).toBe(2);
    expect(out.notes.find((n) => n.id === 'c')).toBe(curved); // untouched object identity
    const far = ops.eraseAlong(base, new Set(['lead']), [{ tick: 3100, pitch: 50 }, { tick: 3200, pitch: 50 }], 1);
    expect(far).toBe(base);
    // a fast vertical swipe (two points, same time) still erases what it crosses
    const swipe = ops.eraseAlong(base, new Set(['lead']), [{ tick: 3240, pitch: 75 }, { tick: 3240, pitch: 50 }], 1, 60);
    const left = swipe.notes.filter((n) => n.pitch === 64);
    expect(left).toHaveLength(2);
    expect(left.every((n) => n.startTick + n.durationTicks <= 3180 || n.startTick >= 3300)).toBe(true);
  });
  it('move clamps into the clip and keeps curves', () => {
    const out = ops.moveNotes(base, new Set(['c']), 10000, 3);
    const n = out.notes.find((x) => x.id === 'c')!;
    expect(n.startTick + n.durationTicks).toBeLessThanOrEqual(base.lengthTicks);
    expect(n.pitch).toBe(63);
    expect(curveAt(n.pitchCurve, 400)).toBe(2);
  });
  it('shortening the clip trims notes; nothing else changes', () => {
    const out = ops.setLength(base, 1500);
    expect(out.lengthTicks).toBe(1500);
    expect(out.notes).toHaveLength(1);
    expect(out.notes[0].durationTicks).toBe(500);
  });
  it('transforms are pure and deterministic with a seed', () => {
    const ids = new Set(['c', 'p']);
    const a = ops.variationSel(base, new Set(ids), 5, base.assistance);
    const b = ops.variationSel(base, new Set(ids), 5, base.assistance);
    expect(a.notes.map((n) => [n.startTick, n.pitch])).toEqual(b.notes.map((n) => [n.startTick, n.pitch]));
    expect(base.notes[0]).toBe(curved);
    const retro = ops.mirrorTimeSel(base, ids);
    expect(retro.notes.find((n) => n.id === 'p')!.startTick).toBe(1000);
  });
});

describe('history', () => {
  it('undoes and redoes 30 operations exactly, without re-sampling', () => {
    const h = new History();
    let p: Project = newProject();
    const snapshots: Project[] = [p];
    for (let i = 0; i < 30; i++) {
      const st: Stroke = { id: `s${i}`, trackId: 'lead', brushId: 'spray', startTick: i * 200, endTick: i * 200 + 600, pitchLow: 48, pitchHigh: 76, points: [{ x: 0, y: 0.5 }, { x: 1, y: 0.2 }] };
      const r = compileStroke(st, { assistance: p.assistance, lengthTicks: p.lengthTicks, params: defaultParams('spray'), seed: 1000 + i });
      const next = ops.addStroke(p, st, r.notes, r.regions, true);
      h.push(p, 'stroke');
      p = next;
      snapshots.push(p);
    }
    for (let i = 29; i >= 0; i--) { p = h.undo(p)!; expect(p).toBe(snapshots[i]); }
    expect(h.undo(p)).toBeNull();
    for (let i = 1; i <= 30; i++) { p = h.redo(p)!; expect(p).toBe(snapshots[i]); }
    expect(JSON.stringify(p.notes)).toBe(JSON.stringify(snapshots[30].notes));
  });
});
