import { describe, expect, it } from 'vitest';
import { compileStroke, type CompileSettings } from '../src/domain/compile';
import { newProject } from '../src/domain/project';
import { MODE_DEFAULTS } from '../src/domain/scales';
import type { Note, Project, Stroke } from '../src/domain/types';
import { exportWild, parseWild, semanticEqual } from '../src/storage/wmf';
import { applyBacking, backingById, BACKINGS, backingOf, cardLength, removeBacking, isLockedTrack } from '../src/harmony/backings';
import { buildGuide, guideEvents, GuideProvider, inferRegions, makePicker, type GuideStrength } from '../src/harmony/guide';
import { harmonyOf, removeRegion } from '../src/harmony/model';

const bar = 3840;
const blank = (bars = 4): Project => ({ ...newProject(), lengthTicks: bars * bar });
const MAJOR = [0, 2, 4, 5, 7, 9, 11];

function withCard(id: string, mode: 'greenhouse' | 'wild' | 'zero-gravity' = 'greenhouse') {
  const p0 = blank();
  const d = MODE_DEFAULTS[mode];
  const p = { ...p0, assistance: { ...p0.assistance, mode, pitchSnap: d.pitchSnap, timeSnapTicks: d.timeSnapTicks, rootPitchClass: 0, scaleIntervals: MAJOR } };
  return applyBacking(p, backingById(id)!);
}

/** A stroke from a list of (tick, pitch) points (the canvas's normalised format). */
function stroke(pts: Array<[number, number]>, brushId = 'pencil'): Stroke {
  const t0 = pts[0][0];
  const t1 = pts[pts.length - 1][0];
  const lo = 36;
  const hi = 96;
  return { id: 's1', trackId: 'lead', brushId, startTick: t0, endTick: t1, pitchLow: lo, pitchHigh: hi, points: pts.map(([t, p]) => ({ x: (t - t0) / (t1 - t0), y: (hi - p) / (hi - lo), pressure: 0.5 })) };
}
function line(t0: number, t1: number, f: (t: number) => number, step = 20): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let t = t0; t <= t1; t += step) out.push([t, f(t)]);
  return out;
}
function compile(p: Project, st: Stroke, strength: GuideStrength | null): Note[] {
  const provider = buildGuide(p);
  const s: CompileSettings = { assistance: p.assistance, lengthTicks: p.lengthTicks, params: {}, seed: 1, guide: strength ? makePicker(provider, strength) : undefined };
  return compileStroke(st, s).notes;
}
const shape = (ns: Note[]) => ns.map((n) => `${n.startTick}:${n.durationTicks}:${n.pitch}`).join(' ');

describe('backing cards (G02)', () => {
  it('seven cards; each becomes real notes and 02 strips, inside the clip', () => {
    expect(BACKINGS.length).toBe(7);
    for (const c of BACKINGS) {
      const p = applyBacking(blank(cardLength(c) / bar), c);
      const h = harmonyOf(p)!;
      expect(h.regions.length).toBe(c.chords.length);
      expect(p.notes.length).toBeGreaterThan(c.chords.length * 3);
      for (const n of p.notes) expect(n.startTick + n.durationTicks).toBeLessThanOrEqual(p.lengthTicks);
      expect(backingOf(p)!.trackIds).toEqual([h.harmonyTrackId, h.bassTrackId]);
      expect(isLockedTrack(p, h.harmonyTrackId)).toBe(true);
      expect(isLockedTrack(p, 'lead')).toBe(false);
    }
  });
  it('a 4-bar card on an 8-bar work repeats; on a 2-bar work it is cut at the clip end; the melody is untouched', () => {
    const melody: Note[] = [{ id: 'm', trackId: 'lead', startTick: 0, durationTicks: 900, pitch: 64.3, velocity: 0.7, pitchCurve: [{ tickOffset: 0, semitones: 0 }, { tickOffset: 900, semitones: 1 }] }];
    const p8 = applyBacking({ ...blank(8), notes: melody }, backingById('pop-loop')!);
    expect(harmonyOf(p8)!.regions.length).toBe(8);
    expect(backingOf(p8)!.repeats).toBe(2);
    expect(p8.notes.find((n) => n.id === 'm')).toEqual(melody[0]);
    const p2 = applyBacking(blank(2), backingById('canon-variant')!);
    expect(harmonyOf(p2)!.regions.length).toBe(2);
    const removed = removeBacking(p8);
    expect(removed.notes).toEqual(melody);
    expect(backingOf(removed)).toBeNull();
  });
  it('city-night really contains G♯ (E7) and B♭ (C7)', () => {
    const p = withCard('city-night');
    const pcs = (k: number) => new Set(p.notes.filter((n) => harmonyOf(p)!.regions[k].noteIds.includes(n.id)).map((n) => n.pitch % 12));
    expect(pcs(1).has(8)).toBe(true);
    expect(pcs(3).has(10)).toBe(true);
  });
  it('canon variant voices the inversions with the real bass (G/B, Em/G, C/E)', () => {
    const p = applyBacking(blank(8), backingById('canon-variant')!);
    const rs = harmonyOf(p)!.regions;
    expect(rs[1].bass! % 12).toBe(11);
    expect(rs[3].bass! % 12).toBe(7);
    expect(rs[5].bass! % 12).toBe(4);
  });
});

describe('guide regions and time lookup (G06, G07, G05)', () => {
  it('C–G–Am–F: ticks 3839 / 3840 / 7679 / 7680 fall in the right bars', () => {
    const g = buildGuide(withCard('pop-loop'))!;
    expect(g.at(3839)!.core).toEqual([0, 4, 7]);
    expect(g.at(3840)!.core).toEqual([2, 7, 11]);
    expect(g.at(7679)!.core).toEqual([2, 7, 11]);
    expect(g.at(7680)!.core).toEqual([0, 4, 9]);
    expect(g.at(15360)).toBeNull();
    expect(g.at(-1)).toBeNull();
  });
  it('E7 core holds G♯, C7 core holds B♭', () => {
    const g = buildGuide(withCard('city-night'))!;
    expect(g.at(3840 + 10)!.core).toContain(8);
    expect(g.at(11520 + 10)!.core).toContain(10);
  });
  it('estimating from notes: an arpeggio and overlapping long notes give one region per chord, not one per note-off', () => {
    const arp: Note[] = [];
    [[60, 64, 67, 72], [57, 60, 64, 69]].forEach((ch, b) => ch.forEach((p, i) => {
      arp.push({ id: `a${b}${i}`, trackId: 'x', startTick: b * bar + i * 480, durationTicks: 480 * (4 - i) + 200, pitch: p, velocity: 0.6 });
      arp.push({ id: `b${b}${i}`, trackId: 'x', startTick: b * bar + 1920 + i * 480, durationTicks: 300, pitch: p, velocity: 0.6 });
    }));
    const rs = inferRegions(arp, 2 * bar, ['x']);
    expect(rs.length).toBe(2);
    expect(rs[0]).toMatchObject({ startTick: 0, endTick: bar, confidence: 'estimated' });
    expect(rs[0].core).toEqual([0, 4, 7]);
    expect(rs[1].core).toEqual([0, 4, 9]);
  });
  it('unknown private data / microtonal backing → unknown region, no fake chord (G05)', () => {
    const micro: Note[] = [{ id: 'q', trackId: 'x', startTick: 0, durationTicks: bar, pitch: 60.45, velocity: 0.6 }];
    const rs = inferRegions(micro, bar, ['x']);
    expect(rs[0].confidence).toBe('unknown');
    expect(rs[0].core).toEqual([]);
    const pick = makePicker(new GuideProvider(rs), 'strong');
    expect(pick(62, 100, 240)).toBeNull();
  });
});

describe('guided strokes (G09–G13)', () => {
  it('貼著色帶畫 picks G♯ in E7 even though the palette is C major (G09)', () => {
    const p = withCard('city-night');
    const ns = compile(p, stroke(line(3840, 7600, () => 68.2)), 'strong');
    expect(ns.length).toBeGreaterThan(0);
    expect(ns.every((n) => n.pitch === 68)).toBe(true);
    const plain = compile(p, stroke(line(3840, 7600, () => 68.2)), null);
    expect(plain.some((n) => n.pitch === 68)).toBe(false);
  });
  it('four strengths give four different results for the same gesture; 完全自由 equals no guide (G11)', () => {
    const p = withCard('city-night');
    const gesture = stroke(line(0, 15000, (t) => 62 + 6 * Math.sin(t / 900) + 1.3 * Math.sin(t / 170)));
    const res = (['strong', 'flow', 'wild', 'free'] as const).map((s) => shape(compile(p, gesture, s)));
    expect(new Set(res).size).toBe(4);
    expect(res[3]).toBe(shape(compile(p, gesture, null)));
  });
  it('zero gravity keeps continuous pitch whatever the strength (G12)', () => {
    const p = withCard('pop-loop', 'zero-gravity');
    const g = stroke(line(0, 7000, (t) => 63.3 + t / 3000), 'ink');
    for (const s of ['strong', 'flow'] as const) expect(shape(compile(p, g, s))).toBe(shape(compile(p, g, null)));
    expect(compile(p, g, 'strong')[0].pitchCurve?.length).toBeGreaterThan(1);
  });
  it('where there is no harmony (a rest), the normal palette snapping applies (G10)', () => {
    let p = withCard('pop-loop');
    const h = harmonyOf(p)!;
    p = removeRegion(p, h, h.regions[2].id); // bar 3 left empty
    const gest = stroke(line(7680, 11400, () => 66.4));
    expect(shape(compile(p, gest, 'strong'))).toBe(shape(compile(p, gest, null)));
  });
  it('a held height across a chord change stays one long note (G13)', () => {
    const p = withCard('pop-loop');
    const ns = compile(p, stroke(line(0, 7600, () => 64.1)), 'flow');
    expect(ns.length).toBe(1);
    expect(ns[0].pitch).toBe(64);
    expect(ns[0].startTick + ns[0].durationTicks).toBeGreaterThan(3840);
  });
  it('generated material is guided too (dice / stamps): long notes land on chord tones', () => {
    const p = withCard('royal');
    const g = buildGuide(p)!;
    const evs = [{ tick: 0, dur: 960, pitch: 66 }, { tick: 3840, dur: 960, pitch: 66 }, { tick: 4320, dur: 120, pitch: 61.5 }];
    const out = guideEvents(evs, g, 'flow');
    expect(g.at(0)!.core).toContain(out[0].pitch % 12);
    expect(g.at(3840)!.core).toContain(out[1].pitch % 12);
    expect(out[2].pitch).toBe(61.5); // microtonal material is left alone
  });
});

describe('data (G24, G30)', () => {
  it('a work with a backing round-trips through WMF; the guide is the same after reopening', () => {
    const p = withCard('return-home');
    const back = parseWild(exportWild(p));
    expect(back.ok).toBe(true);
    expect(semanticEqual(JSON.parse(exportWild(p)), JSON.parse(exportWild(back.project!)))).toBe(true);
    expect(buildGuide(back.project!)!.regions).toEqual(buildGuide(p)!.regions);
  });
  it('an old work without a backing has no guide (1.1 behaviour unchanged)', () => {
    expect(buildGuide(blank())).toBeNull();
  });
});
