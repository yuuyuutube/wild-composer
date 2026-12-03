/** 1.0 / 1.1 P2: advanced brushes, companion, adaptive drums, pitch-bend MIDI, tone tweak. */
import { describe, expect, it } from 'vitest';
import { compileStroke, type CompileSettings } from '../src/domain/compile';
import { ADVANCED_BRUSHES, BRUSHES, brushById, defaultParams, isAdvanced, type BrushId } from '../src/domain/brushes';
import { isInScale } from '../src/domain/scales';
import { noteEnd } from '../src/domain/music';
import { newProject, setTrackExt } from '../src/domain/project';
import type { Note, Project, Stroke } from '../src/domain/types';
import { fifthOf, partnerNotes, partnerOf, thirdOf, withPartner, PARTNER_TRACK, DEFAULT_PARTNER } from '../src/domain/partner';
import { adaptHit, melodyBusyness } from '../src/domain/adaptive';
import { exportMidi, midiLosses, parseMidi, bendRange } from '../src/storage/midi';
import { toneEnv } from '../src/audio/voice';
import { patchFromTimbre, timbreById } from '../src/audio/patches';
import { ensureHarmony, makeRegion, putRegion, snapOf } from '../src/harmony/model';
import { SWATCHES } from '../src/harmony/swatches';

const PENTA = { pitchSnap: 'scale' as const, timeSnapTicks: 240, rootPitchClass: 0, scaleIntervals: [0, 2, 4, 7, 9] };
const MAJOR = { pitchSnap: 'scale' as const, timeSnapTicks: 240, rootPitchClass: 2, scaleIntervals: [0, 2, 4, 5, 7, 9, 11] };
const FREE = { pitchSnap: 'off' as const, timeSnapTicks: 0, rootPitchClass: 0, scaleIntervals: [0, 2, 4, 7, 9] };

function stroke(pts: Array<[number, number]>, brushId: BrushId, low = 40, high = 88): Stroke {
  const ticks = pts.map((p) => p[0]);
  const s = Math.floor(Math.min(...ticks));
  const e = Math.ceil(Math.max(...ticks));
  return {
    id: 's', trackId: 'lead', brushId, startTick: s, endTick: e, pitchLow: low, pitchHigh: high,
    points: pts.map(([t, p]) => ({ x: e === s ? 0 : (t - s) / (e - s), y: (high - p) / (high - low), pressure: 0.5 })),
  };
}
const line = (t0: number, p0: number, t1: number, p1: number, n = 200): Array<[number, number]> =>
  Array.from({ length: n }, (_, i) => [t0 + ((t1 - t0) * i) / (n - 1), p0 + ((p1 - p0) * i) / (n - 1)]);
const settings = (b: BrushId, a: CompileSettings['assistance'] = PENTA, seed = 7, extra: Partial<CompileSettings> = {}): CompileSettings =>
  ({ assistance: a, lengthTicks: 15360, params: defaultParams(b), seed, secondTrackId: 'voice-2', ...extra });
const sig = (ns: Note[]) => ns.map((n) => `${n.trackId}:${n.startTick}:${n.durationTicks}:${n.pitch}:${n.velocity}`).join('|');

describe('advanced brushes are separate from the seven rail brushes', () => {
  it('keeps the 1–7 brushes and adds 萬花筒／藤蔓／野生 as advanced', () => {
    expect(BRUSHES.map((b) => b.id)).toEqual(['pencil', 'ink', 'spray', 'wash', 'stardust', 'echo', 'twin']);
    expect(ADVANCED_BRUSHES.map((b) => b.name)).toEqual(['萬花筒', '藤蔓', '野生']);
    for (const b of ADVANCED_BRUSHES) { expect(isAdvanced(b.id)).toBe(true); expect(brushById(b.id)).toBe(b); }
    expect(isAdvanced('pencil')).toBe(false);
  });
});

describe('萬花筒 kaleidoscope brush', () => {
  const up = stroke(line(0, 60, 1900, 67), 'kaleido');
  it('四面 writes the line, then its retrograde, inversion and retrograde-inversion, one block each', () => {
    const r = compileStroke(up, settings('kaleido'));
    const first = r.notes.filter((n) => n.startTick < 1920).sort((a, b) => a.startTick - b.startTick);
    expect(first.length).toBeGreaterThan(2);
    const L = 1920;
    const byTime = [...r.notes].sort((a, b) => a.startTick - b.startTick);
    const blocks = [1, 2, 3].map((k) => byTime.filter((n) => n.startTick >= k * L && n.startTick < (k + 1) * L));
    for (const b of blocks) expect(b.length).toBe(first.length);
    // retrograde: the same pitches backwards
    expect(blocks[0].map((n) => n.pitch % 12)).toEqual(first.map((n) => n.pitch % 12).reverse());
    // inversion goes the other way
    const dir = (ns: Note[]) => Math.sign(ns[ns.length - 1].pitch - ns[0].pitch);
    expect(dir(blocks[1])).toBe(-dir(first));
    // everything stays in the colour
    for (const n of r.notes) expect(isInScale(n.pitch, 0, PENTA.scaleIntervals)).toBe(true);
    // the overwrite region covers what it wrote, not only the drawn span
    expect(r.regions[0].end).toBeGreaterThanOrEqual(Math.max(...r.notes.map(noteEnd)));
  });
  it('folds the mirrored copies into the chosen range', () => {
    const wide = stroke(line(0, 48, 1900, 76), 'kaleido');
    const r = compileStroke(wide, { ...settings('kaleido'), params: { mirror: 1, range: 0, force: 0.7 } });
    const copies = r.notes.filter((n) => n.startTick >= 1920);
    const span = Math.max(...copies.map((n) => n.pitch)) - Math.min(...copies.map((n) => n.pitch));
    expect(span).toBeLessThanOrEqual(13); // one octave (+ snapping)
    const mid = (48 + 76) / 2;
    for (const n of copies) expect(Math.abs(n.pitch - mid)).toBeLessThanOrEqual(7.5);
  });
  it('is not random: the same stroke gives the same notes for any seed', () => {
    expect(sig(compileStroke(up, settings('kaleido', PENTA, 1)).notes)).toBe(sig(compileStroke(up, settings('kaleido', PENTA, 999)).notes));
  });
});

describe('藤蔓 vine brush', () => {
  const main: Note[] = [0, 960, 1920, 2880].map((t, i) => ({ id: `m${i}`, trackId: 'lead', startTick: t, durationTicks: 900, pitch: [60, 62, 64, 67][i], velocity: 0.7 }));
  const over = stroke(line(0, 74, 3800, 76), 'vine');
  it('keeps the main line and grows answering branches into the second voice', () => {
    const r = compileStroke(over, settings('vine', PENTA, 3, { context: main }));
    expect(r.notes.every((n) => n.trackId === 'voice-2')).toBe(true);
    expect(r.regions.every((g) => g.trackId === 'voice-2')).toBe(true);
    expect(r.anchors).toHaveLength(4);
    // drawn above → the branches climb above the note they answer
    for (const n of r.notes) expect(isInScale(n.pitch, 0, PENTA.scaleIntervals)).toBe(true);
    const firstBranch = r.notes.filter((n) => n.startTick < 960);
    expect(firstBranch[0].pitch).toBeGreaterThan(60);
  });
  it('density limits how many notes get a branch', () => {
    const count = (d: number) => compileStroke(over, { ...settings('vine', PENTA, 3, { context: main }), params: { density: d, length: 0, force: 0.6 } }).notes.length;
    expect(count(0)).toBe(2 * 2); // 稀: every other bar → 2 branches × 2 notes
    expect(count(2)).toBe(4 * 2);
    expect(count(0)).toBeLessThan(count(1));
  });
  it('drawn below the line, the branches grow downward', () => {
    const under = stroke(line(0, 48, 3800, 50), 'vine');
    const r = compileStroke(under, settings('vine', PENTA, 3, { context: main }));
    expect(r.notes.filter((n) => n.startTick < 960)[0].pitch).toBeLessThan(60);
  });
  it('with nothing to grow from, the stroke itself becomes the main line', () => {
    const r = compileStroke(over, settings('vine'));
    expect(r.notes.some((n) => n.trackId === 'lead')).toBe(true);
    expect(r.notes.some((n) => n.trackId === 'voice-2')).toBe(true);
    expect(r.anchors).toBeUndefined();
  });
  it('is stable for a seed (stored with the stroke) and varies across seeds', () => {
    const a = compileStroke(over, settings('vine', PENTA, 11, { context: main }));
    expect(sig(compileStroke(over, settings('vine', PENTA, 11, { context: main })).notes)).toBe(sig(a.notes));
    const seen = new Set(Array.from({ length: 8 }, (_, i) => sig(compileStroke(over, settings('vine', PENTA, 100 + i, { context: main })).notes)));
    expect(seen.size).toBeGreaterThan(1);
  });
});

describe('野生 wild brush', () => {
  const wavy: Array<[number, number]> = Array.from({ length: 300 }, (_, i) => [i * 12.8, 64 + 5 * Math.sin(i / 20)]);
  const st = stroke(wavy, 'wild');
  it('same seed → same notes; different seeds → different takes', () => {
    expect(sig(compileStroke(st, settings('wild', PENTA, 5)).notes)).toBe(sig(compileStroke(st, settings('wild', PENTA, 5)).notes));
    const seen = new Set(Array.from({ length: 10 }, (_, i) => sig(compileStroke(st, settings('wild', PENTA, 200 + i)).notes)));
    expect(seen.size).toBeGreaterThanOrEqual(8);
  });
  it('with no variation and no shift it is the drawn line', () => {
    const calm = compileStroke(st, { ...settings('wild'), params: { amount: 0, reach: 1, shift: 0, force: 0.72 } });
    const pencil = compileStroke({ ...st, brushId: 'pencil' }, { ...settings('pencil'), params: { force: 0.72, artic: 0.92, smooth: 0.25 } });
    expect(calm.notes.map((n) => [n.startTick, n.pitch])).toEqual(pencil.notes.map((n) => [n.startTick, n.pitch]));
  });
  it('more variation moves more notes, and the first note always starts where you drew it', () => {
    const base = compileStroke(st, { ...settings('wild'), params: { amount: 0, reach: 1, shift: 0, force: 0.72 } }).notes;
    const moved = (amount: number) => {
      let total = 0;
      for (let k = 0; k < 12; k++) {
        const r = compileStroke(st, { ...settings('wild', PENTA, 300 + k), params: { amount, reach: 2, shift: 0, force: 0.72 } }).notes;
        expect(r[0].startTick).toBe(base[0].startTick);
        expect(r[0].pitch).toBe(base[0].pitch);
        const at = new Map(base.map((n) => [n.startTick, n.pitch]));
        total += r.filter((n) => at.get(n.startTick) !== n.pitch).length;
      }
      return total;
    };
    expect(moved(1)).toBeGreaterThan(moved(0.15));
  });
  it('stays in the colour (greenhouse) and keeps continuous pitch in zero gravity', () => {
    for (let k = 0; k < 10; k++) for (const n of compileStroke(st, settings('wild', MAJOR, k)).notes) expect(isInScale(n.pitch, 2, MAJOR.scaleIntervals)).toBe(true);
    const z = compileStroke(st, settings('wild', FREE, 4)).notes;
    expect(z.length).toBeGreaterThan(0);
  });
});

function demo(): Project {
  const p = newProject('t');
  p.lengthTicks = 15360;
  p.notes = [0, 960, 1200, 1440, 1680, 1920].map((t, i) => ({ id: `n${i}`, trackId: 'lead', startTick: t, durationTicks: 200, pitch: 62 + i, velocity: 0.7 }));
  return p;
}
const mkPatch = (t: string, id: string) => patchFromTimbre(timbreById(t)!, id);

describe('伴奏夥伴 companion', () => {
  it('is off by default and never touches the saved work', () => {
    const p = demo();
    expect(partnerOf(p).on).toBe(false);
    expect(withPartner(p, mkPatch)).toBe(p);
    const on = withPartner(p, mkPatch, { ...DEFAULT_PARTNER, on: true });
    expect(on.notes.length).toBeGreaterThan(p.notes.length);
    expect(p.tracks.some((t) => t.id === PARTNER_TRACK)).toBe(false);
    expect(on.tracks.find((t) => t.id === PARTNER_TRACK)?.name).toBe('伴奏夥伴');
  });
  it('follows the colour root, and its fifth only when the colour has one', () => {
    const p = demo();
    p.assistance = { ...p.assistance, rootPitchClass: 9, scaleIntervals: [0, 2, 3, 5, 7, 8, 10] };
    const drone = partnerNotes(p, { ...DEFAULT_PARTNER, on: true, kind: 'drone' });
    expect(new Set(drone.map((n) => n.pitch % 12))).toEqual(new Set([9, 4]));
    expect(fifthOf([0, 2, 4, 6, 8, 10])).toBe(8); // whole tone: no 7 → the 8 it has
    expect(fifthOf([0, 1, 3])).toBeNull();
    expect(thirdOf([0, 2, 4, 7, 9])).toBe(4);
    expect(thirdOf([0, 3, 4, 7])).toBeNull();
    expect(thirdOf([0, 2, 7])).toBeNull();
  });
  it('bass: root on one, fifth on three, every bar; pad: no third when the colour is ambiguous', () => {
    const p = demo();
    const bass = partnerNotes(p, { ...DEFAULT_PARTNER, on: true, kind: 'bass' });
    expect(bass).toHaveLength(4 * 2);
    expect(bass.filter((n) => n.startTick % 3840 === 0).every((n) => n.pitch % 12 === 0)).toBe(true);
    expect(bass.filter((n) => n.startTick % 3840 === 1920).every((n) => n.pitch % 12 === 7)).toBe(true);
    p.assistance = { ...p.assistance, scaleIntervals: [0, 2, 5, 7, 10] }; // no third at all
    const pad = partnerNotes(p, { ...DEFAULT_PARTNER, on: true, kind: 'pad' });
    expect(pad.some((n) => [3, 4].includes(n.pitch % 12))).toBe(false);
    for (const n of [...bass, ...pad]) expect(noteEnd(n)).toBeLessThanOrEqual(p.lengthTicks);
  });
  it('with a 1.2 backing, it follows each region’s root instead', () => {
    let p = demo();
    const e = ensureHarmony(p);
    p = e.project;
    const sw = snapOf(SWATCHES[0]);
    p = putRegion(p, e.h, makeRegion({ start: 0, dur: 7680, swatch: sw, root: 5 }));
    const drone = partnerNotes(p, { ...DEFAULT_PARTNER, on: true, kind: 'drone' });
    expect(drone.filter((n) => n.startTick < 7680).every((n) => [5, (5 + (fifthOf(sw.intervals) ?? 0)) % 12].includes(n.pitch % 12))).toBe(true);
  });
});

describe('跟著旋律 adaptive drums', () => {
  it('counts melody onsets per beat (backing, companion and muted voices left out)', () => {
    const p = demo();
    const b = melodyBusyness(p);
    expect(b[0]).toBe(1);
    expect(b[1]).toBe(4);
    expect(b[2]).toBe(1);
    const muted = setTrackExt(p, 'lead', { mute: true });
    expect(melodyBusyness(muted)[1]).toBe(0);
  });
  it('steps back where the melody is busy, speaks up where it rests, keeps kick and main snare', () => {
    const b = melodyBusyness(demo());
    expect(adaptHit({ voice: 'hatC', vel: 0.5 }, 960 + 240, b)).toBeNull(); // busy beat, off the 8th grid
    expect(adaptHit({ voice: 'hatC', vel: 0.5 }, 960, b)).toBeCloseTo(0.36, 5);
    expect(adaptHit({ voice: 'kick', vel: 0.9 }, 960, b)).toBe(0.9);
    expect(adaptHit({ voice: 'snare', vel: 0.3 }, 960 + 480, b)).toBeNull(); // ghost note in a busy beat
    expect(adaptHit({ voice: 'snare', vel: 0.8 }, 960 + 480, b)).toBe(0.8);
    expect(adaptHit({ voice: 'hatC', vel: 0.5 }, 3840 * 2 + 240, b)).toBeCloseTo(0.56, 5); // empty bar
    expect(adaptHit({ voice: 'hatC', vel: 0.5 }, 0, b)).toBe(0.5);
  });
});

describe('MIDI pitch bend', () => {
  const glideProject = (): Project => {
    const p = newProject('glide');
    p.tracks.push({ id: 'b', name: 'b', patchId: p.patches[0].id, gain: 0.8 });
    p.notes = [
      { id: 'g', trackId: 'lead', startTick: 0, durationTicks: 960, pitch: 60, velocity: 0.8, pitchCurve: [{ tickOffset: 0, semitones: 0 }, { tickOffset: 480, semitones: 0 }, { tickOffset: 960, semitones: 5 }] },
      { id: 'h', trackId: 'lead', startTick: 1920, durationTicks: 480, pitch: 64.5, velocity: 0.8 },
      { id: 'x', trackId: 'lead', startTick: 1920, durationTicks: 480, pitch: 67, velocity: 0.8 },
      { id: 'y', trackId: 'b', startTick: 0, durationTicks: 480, pitch: 48, velocity: 0.8 },
    ];
    return p;
  };
  it('off (default): no bend events, same as before', () => {
    const m = parseMidi(exportMidi(glideProject()));
    expect(m.tracks.flatMap((t) => t.bends)).toHaveLength(0);
    expect(m.tracks[1].notes.map((n) => n.ch)).toEqual([0, 0, 0]);
    expect(m.tracks[2].notes[0].ch).toBe(1);
  });
  it('on: sets the bend range, follows the glide, returns to centre, and gives an overlapping bent note its own channel', () => {
    const p = glideProject();
    expect(bendRange(p)).toBe(5);
    const m = parseMidi(exportMidi(p, { pitchBend: true }));
    const lead = m.tracks[1];
    expect(lead.bendRange[0]).toBe(5);
    const g = lead.bends.filter((b) => b.ch === 0 && b.tick <= 960);
    expect(g[0]).toEqual({ tick: 0, ch: 0, value: 8192 });
    expect(Math.max(...g.map((b) => b.value))).toBe(16383); // +5 semitones at the end of the glide
    expect(g.filter((b) => b.tick > 480 && b.tick < 960).length).toBeGreaterThan(10); // smooth, not a jump
    expect(lead.bends.some((b) => b.ch === 0 && b.tick === 960 && b.value === 8192)).toBe(true);
    // 64.5 overlaps 67 → spare channel with its own range and a half-semitone bend
    const half = lead.notes.find((n) => n.start === 1920 && n.key !== 67)!;
    expect(half.ch).not.toBe(0);
    expect(half.ch).not.toBe(9);
    expect(lead.bendRange[half.ch]).toBe(5);
    expect(lead.bends.some((b) => b.ch === half.ch && Math.abs(Math.abs(b.value - 8192) - Math.round((0.5 / 5) * 8192)) <= 1)).toBe(true);
    expect(lead.notes.find((n) => n.key === 67)!.ch).toBe(0);
    expect(midiLosses(p, undefined, { pitchBend: true }).join('')).toMatch(/Pitch Bend/);
    expect(midiLosses(p).join('')).toMatch(/只會保留起音/);
  });
});

describe('音色微調 tone tweak', () => {
  it('flat tweak changes nothing; attack and release scale the envelope both ways', () => {
    const e = { a: 0.01, d: 0.2, s: 0.5, r: 0.3 };
    expect(toneEnv(e, { bright: 0, attack: 0, release: 0 })).toBe(e);
    expect(toneEnv(e, undefined)).toBe(e);
    expect(toneEnv(e, { bright: 0, attack: 1, release: 0 }).a).toBeGreaterThan(0.05);
    expect(toneEnv(e, { bright: 0, attack: -1, release: 0 }).a).toBeLessThan(0.01);
    expect(toneEnv(e, { bright: 0, attack: 0, release: 1 }).r).toBeCloseTo(0.3 * 2 ** 1.6, 6);
    expect(toneEnv(e, { bright: 0, attack: 0, release: -1 }).r).toBeCloseTo(0.3 / 2 ** 1.6, 6);
    expect(toneEnv(e, { bright: 1, attack: 0, release: 0 })).toEqual(e);
  });
});
