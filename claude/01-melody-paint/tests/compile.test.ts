import { describe, expect, it } from 'vitest';
import { compileStroke, type CompileSettings } from '../src/domain/compile';
import { defaultParams, type BrushId } from '../src/domain/brushes';
import { snapToScale, snapPitch } from '../src/domain/scales';
import { curveAt, pitchToHz, ticksToSec } from '../src/domain/music';
import type { Stroke } from '../src/domain/types';

const PENTA = { pitchSnap: 'scale' as const, timeSnapTicks: 240, rootPitchClass: 0, scaleIntervals: [0, 2, 4, 7, 9] };
const CHROM = { pitchSnap: 'chromatic' as const, timeSnapTicks: 120, rootPitchClass: 0, scaleIntervals: [0, 2, 4, 7, 9] };
const FREE = { pitchSnap: 'off' as const, timeSnapTicks: 0, rootPitchClass: 0, scaleIntervals: [0, 2, 4, 7, 9] };

/** Build a stroke from absolute (tick, pitch) samples, like the canvas does. */
function stroke(pts: Array<[number, number]>, brushId: BrushId = 'pencil', low = 48, high = 76): Stroke {
  const ticks = pts.map((p) => p[0]);
  const s = Math.floor(Math.min(...ticks));
  const e = Math.ceil(Math.max(...ticks));
  return {
    id: 's', trackId: 'lead', brushId, startTick: s, endTick: e, pitchLow: low, pitchHigh: high,
    points: pts.map(([t, p]) => ({ x: e === s ? 0 : (t - s) / (e - s), y: (high - p) / (high - low), pressure: 0.5 })),
  };
}

function settings(brush: BrushId, a: CompileSettings['assistance'] = PENTA, seed = 42): CompileSettings {
  return { assistance: a, lengthTicks: 7680, params: defaultParams(brush), seed, secondTrackId: 'voice-2' };
}

/** Densely sample a line between two points (simulates a slow gesture). */
function line(t0: number, p0: number, t1: number, p1: number, n: number): Array<[number, number]> {
  return Array.from({ length: n }, (_, i) => [t0 + ((t1 - t0) * i) / (n - 1), p0 + ((p1 - p0) * i) / (n - 1)]);
}

describe('pitch & time basics', () => {
  it('maps the reference pitches', () => {
    expect(pitchToHz(69)).toBeCloseTo(440, 6);
    expect(pitchToHz(81)).toBeCloseTo(880, 6);
    expect(pitchToHz(69.5)).toBeCloseTo(452.893, 2);
    expect(ticksToSec(960, 96)).toBeCloseTo(0.625, 9);
    expect(ticksToSec(7680, 96)).toBeCloseTo(5, 9);
  });
  it('snaps with a fixed downward tie-break', () => {
    // 61 is exactly between 60 and 62 in C pentatonic → down
    expect(snapToScale(61, 0, [0, 2, 4, 7, 9])).toBe(60);
    expect(snapToScale(61.01, 0, [0, 2, 4, 7, 9])).toBe(62);
    expect(snapPitch(60.5, { pitchSnap: 'chromatic', rootPitchClass: 0, scaleIntervals: [0] })).toBe(60);
    expect(snapPitch(60.37, { pitchSnap: 'off', rootPitchClass: 0, scaleIntervals: [0] })).toBe(60.37);
  });
  it('interpolates curves linearly and holds after the last point', () => {
    const c = [{ tickOffset: 0, semitones: 0 }, { tickOffset: 400, semitones: 1.35 }, { tickOffset: 1000, semitones: -0.3 }];
    expect(curveAt(c, 200)).toBeCloseTo(0.675, 9);
    expect(curveAt(c, 2000)).toBeCloseTo(-0.3, 9);
  });
});

describe('pencil', () => {
  it('rising line gives rising notes; horizontal line gives one long note', () => {
    const up = compileStroke(stroke(line(0, 55, 1920, 70, 80)), settings('pencil')).notes;
    expect(up.length).toBeGreaterThan(3);
    for (let i = 1; i < up.length; i++) expect(up[i].pitch).toBeGreaterThanOrEqual(up[i - 1].pitch);
    const flat = compileStroke(stroke(line(960, 64, 2880, 64, 60)), settings('pencil')).notes;
    expect(flat).toHaveLength(1);
    expect(flat[0].pitch).toBe(64);
    expect(flat[0].durationTicks).toBeGreaterThan(1500);
  });

  it('a tap makes one short note at the tapped place', () => {
    const n = compileStroke(stroke([[1000, 66.7]]), settings('pencil')).notes;
    expect(n).toHaveLength(1);
    expect(n[0].startTick).toBe(960);
    expect(n[0].pitch).toBe(67);
    expect(n[0].durationTicks).toBeGreaterThan(100);
  });

  it('slow and fast drawing of the same path give identical music', () => {
    const slow = compileStroke(stroke(line(480, 52, 3360, 72, 400)), settings('pencil')).notes;
    const fast = compileStroke(stroke(line(480, 52, 3360, 72, 6)), settings('pencil')).notes;
    const strip = (ns: typeof slow) => ns.map((n) => [n.startTick, n.durationTicks, n.pitch]);
    expect(strip(fast)).toEqual(strip(slow));
  });

  it('is independent of canvas pixel density (normalised points only)', () => {
    // same absolute path described with a different stroke pitch window
    const a = compileStroke(stroke(line(0, 60, 1920, 69, 50), 'pencil', 48, 76), settings('pencil')).notes;
    const b = compileStroke(stroke(line(0, 60, 1920, 69, 50), 'pencil', 40, 90), settings('pencil')).notes;
    expect(b.map((n) => [n.startTick, n.pitch])).toEqual(a.map((n) => [n.startTick, n.pitch]));
  });

  it('drawing back over a time: the last pass wins', () => {
    const pts: Array<[number, number]> = [...line(0, 60, 1920, 60, 30), ...line(1920, 60, 960, 72, 20)];
    const n = compileStroke(stroke(pts), settings('pencil')).notes;
    const at = (tick: number) => n.find((x) => x.startTick <= tick && x.startTick + x.durationTicks > tick);
    expect(at(300)?.pitch).toBe(60);
    // later pass rewrote 960..1920 with a falling line from 72 back to 60
    expect(at(1000)!.pitch).toBeGreaterThan(66);
  });

  it('wild mode allows semitones outside the palette', () => {
    const n = compileStroke(stroke(line(0, 61, 960, 61, 20)), settings('pencil', CHROM)).notes;
    expect(n[0].pitch).toBe(61);
  });

  it('zero gravity keeps fractional pitch and off-grid starts', () => {
    const n = compileStroke(stroke(line(137, 60.3, 1100, 60.3, 40)), settings('pencil', FREE)).notes;
    expect(n[0].pitch).toBeCloseTo(60.3, 3);
    expect(n[0].startTick % 120).not.toBe(0);
  });
});

describe('ink brush', () => {
  it('zero gravity: one continuous note whose curve follows the drawing', () => {
    const pts = [...line(0, 60, 960, 64.5, 30), ...line(960, 64.5, 1920, 61.2, 30)];
    const r = compileStroke(stroke(pts, 'ink'), settings('ink', FREE));
    expect(r.notes).toHaveLength(1);
    const n = r.notes[0];
    expect(n.pitchCurve).toBeDefined();
    const peak = Math.max(...n.pitchCurve!.map((c) => n.pitch + c.semitones));
    expect(peak).toBeGreaterThan(64);
    expect(peak).toBeLessThan(65);
    expect(Number.isInteger(peak)).toBe(false);
    expect(n.pitchCurve![0].tickOffset).toBe(0);
    expect(n.pitchCurve![n.pitchCurve!.length - 1].tickOffset).toBeLessThanOrEqual(n.durationTicks);
  });
  it('greenhouse: glides between allowed pitches only', () => {
    const r = compileStroke(stroke(line(0, 60, 1920, 69, 60), 'ink'), settings('ink'));
    const n = r.notes[0];
    const plateaus = n.pitchCurve!.map((c) => n.pitch + c.semitones);
    for (const p of plateaus) expect([60, 62, 64, 67, 69]).toContain(Math.round(p * 1000) / 1000);
  });
});

describe('random brushes are reproducible', () => {
  for (const b of ['spray', 'stardust'] as BrushId[]) {
    it(`${b}: same seed → same notes; other seed → different`, () => {
      const s = stroke(line(0, 60, 3840, 70, 50), b);
      const a1 = compileStroke(s, settings(b, PENTA, 7)).notes;
      const a2 = compileStroke(s, settings(b, PENTA, 7)).notes;
      const c = compileStroke(s, settings(b, PENTA, 8)).notes;
      expect(a2).toEqual(a1);
      expect(JSON.stringify(c)).not.toEqual(JSON.stringify(a1));
      expect(a1.length).toBeGreaterThan(2);
      expect(a1.length).toBeLessThanOrEqual(512);
    });
  }
  it('spray never makes a note per pixel and respects caps', () => {
    const p = { ...defaultParams('spray'), density: 1 };
    const n = compileStroke(stroke(line(0, 60, 7680, 70, 2000), 'spray'), { ...settings('spray'), params: p }).notes;
    expect(n.length).toBeLessThanOrEqual(256);
    for (const x of n) { expect(x.durationTicks).toBeGreaterThan(0); expect(x.startTick + x.durationTicks).toBeLessThanOrEqual(7680); }
  });
});

describe('P1 brushes', () => {
  it('echo adds quieter delayed copies', () => {
    const n = compileStroke(stroke(line(0, 64, 480, 64, 10), 'echo'), settings('echo')).notes;
    expect(n.length).toBe(3);
    expect(n[1].velocity).toBeLessThan(n[0].velocity);
    expect(n[1].startTick).toBeGreaterThan(n[0].startTick);
  });
  it('twin writes a parallel line to the second track', () => {
    const r = compileStroke(stroke(line(0, 60, 1920, 69, 40), 'twin'), settings('twin'));
    const a = r.notes.filter((n) => n.trackId === 'lead');
    const b = r.notes.filter((n) => n.trackId === 'voice-2');
    expect(a.length).toBe(b.length);
    expect(b.every((n, i) => n.pitch < a[i].pitch)).toBe(true);
    expect(r.regions.map((x) => x.trackId).sort()).toEqual(['lead', 'voice-2']);
  });
  it('wash overlaps neighbouring notes', () => {
    const n = compileStroke(stroke(line(0, 60, 1920, 69, 40), 'wash'), settings('wash')).notes;
    expect(n.length).toBeGreaterThan(2);
    expect(n[0].startTick + n[0].durationTicks).toBeGreaterThan(n[1].startTick);
  });
});

describe('safety', () => {
  it('clips to the clip and never yields zero/negative durations or NaN', () => {
    for (const b of ['pencil', 'ink', 'spray', 'wash', 'stardust', 'echo', 'twin'] as BrushId[]) {
      const n = compileStroke(stroke(line(7000, 100, 7680, 20, 40), b, 10, 120), settings(b)).notes;
      for (const x of n) {
        expect(x.durationTicks).toBeGreaterThanOrEqual(1);
        expect(x.startTick + x.durationTicks).toBeLessThanOrEqual(7680);
        expect(Number.isFinite(x.pitch)).toBe(true);
        expect(x.pitch).toBeGreaterThanOrEqual(0);
        expect(x.pitch).toBeLessThanOrEqual(127);
      }
    }
  });
});
