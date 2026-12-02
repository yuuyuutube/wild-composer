import { describe, expect, it } from 'vitest';
import { SWATCHES, FAMILY_NAMES, swatchById } from '../src/harmony/swatches';
import { voice, DEFAULT_VOICING } from '../src/harmony/voicing';
import { perform, PERFORMANCES, type PerfId } from '../src/harmony/performance';
import { suggest, profile, signature, drawOne, type ContextInput } from '../src/harmony/context';
import { mixOptions, addVoice, moveVoice, removeVoice } from '../src/harmony/mixer';
import { SKETCHES, BASE_SKETCHES, buildSketch } from '../src/harmony/sketches';
import {
  ensureHarmony, harmonyOf, makeRegion, placeRegion, putRegion, removeRegion, moveRegion, resizeRegion,
  duplicateRegion, splitRegion, reconcile, snapOf, DEFAULT_REGION_VOICING, refTrackIds,
} from '../src/harmony/model';
import { newProject } from '../src/domain/project';
import { exportWild, parseWild } from '../src/storage/wmf';
import type { Note, Project } from '../src/domain/types';
import { timbreById, TIMBRES } from '../src/audio/patches';

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const sw = (id: string) => swatchById(id)!;
const pcs = (a: number[]) => [...new Set(a.map((p) => ((Math.round(p) % 12) + 12) % 12))].sort((x, y) => x - y);

describe('swatches', () => {
  it('has 24+ swatches in five families, unique ids, one true rest', () => {
    expect(SWATCHES.length).toBeGreaterThanOrEqual(24);
    expect(new Set(SWATCHES.map((s) => s.id)).size).toBe(SWATCHES.length);
    for (const f of Object.keys(FAMILY_NAMES)) expect(SWATCHES.some((s) => s.family === f)).toBe(true);
    expect(SWATCHES.filter((s) => s.intervals.length === 0).map((s) => s.id)).toEqual(['breath']);
    expect(SWATCHES.filter((s) => s.featured).length).toBeGreaterThanOrEqual(8);
    expect(SWATCHES.filter((s) => s.featured).length).toBeLessThanOrEqual(12);
  });
  it('different swatches at the same root really sound different (H02)', () => {
    const sigs = new Set(SWATCHES.filter((s) => s.intervals.length).map((s) => signature(voice(s.intervals, 60, DEFAULT_VOICING).upper, null)));
    expect(sigs.size).toBe(SWATCHES.filter((s) => s.intervals.length).length);
  });
});

describe('voicing', () => {
  it('keeps every voice in range and the bass below the upper voices', () => {
    for (const s of SWATCHES) for (let r = 0; r < 12; r++) for (const spread of ['close', 'open', 'wide'] as const) for (const th of [-2, 0, 2]) {
      const v = voice(s.intervals, r, { ...DEFAULT_VOICING, spread, thickness: th });
      if (!s.intervals.length) { expect(v.upper).toEqual([]); continue; }
      for (const p of v.upper) { expect(p).toBeGreaterThanOrEqual(48); expect(p).toBeLessThanOrEqual(96); }
      if (v.bass !== null) { expect(v.bass).toBeGreaterThanOrEqual(31); expect(v.bass).toBeLessThan(v.upper[0]); }
    }
  });
  it('extensions keep their colour (a 9th is not dropped or folded away)', () => {
    const v = voice([0, 4, 7, 11, 14], 0, DEFAULT_VOICING);
    expect(pcs(v.upper)).toEqual([0, 2, 4, 7, 11]);
  });
  it('spread, thickness and bass each change real pitches, independently (H07)', () => {
    const base = voice([0, 3, 7, 10], 2, DEFAULT_VOICING);
    const open = voice([0, 3, 7, 10], 2, { ...DEFAULT_VOICING, spread: 'open' });
    const wide = voice([0, 3, 7, 10], 2, { ...DEFAULT_VOICING, spread: 'wide' });
    const thin = voice([0, 3, 7, 10], 2, { ...DEFAULT_VOICING, thickness: -1 });
    const thick = voice([0, 3, 7, 10], 2, { ...DEFAULT_VOICING, thickness: 2 });
    const third = voice([0, 3, 7, 10], 2, { ...DEFAULT_VOICING, bass: 'third' });
    expect(pcs(open.upper)).toEqual(pcs(base.upper));
    expect(open.upper).not.toEqual(base.upper);
    expect(wide.upper[wide.upper.length - 1] - wide.upper[0]).toBeGreaterThan(base.upper[base.upper.length - 1] - base.upper[0]);
    expect(thin.upper.length).toBeLessThan(base.upper.length);
    expect(thick.upper.length).toBeGreaterThan(base.upper.length);
    expect(third.upper).toEqual(base.upper); // only the bass moved
    expect(((third.bass! % 12) + 12) % 12).toBe(5);
    expect(voice([0, 3, 7, 10], 2, { ...DEFAULT_VOICING, bass: 'none' }).bass).toBeNull();
  });
  it('voice leading keeps common tones when there is a previous chord', () => {
    const a = voice([0, 4, 7], 0, DEFAULT_VOICING);
    const b = voice([0, 3, 7], 9, { ...DEFAULT_VOICING, prev: a.upper });
    const shared = a.upper.filter((p) => b.upper.includes(p));
    expect(shared.length).toBeGreaterThanOrEqual(2);
  });
  it('a microtonal root keeps its offset on every voice', () => {
    const v = voice([0, 7, 12], 2.35, DEFAULT_VOICING);
    for (const p of v.upper) expect(Math.abs(p - Math.round(p) - 0.35)).toBeLessThan(1e-6);
  });
  it('no muddy low clusters: upper voices under G3 are at least a minor third apart', () => {
    for (const s of SWATCHES) for (let r = 0; r < 12; r++) {
      const v = voice(s.intervals, r, { ...DEFAULT_VOICING, center: 56 });
      for (let i = 1; i < v.upper.length; i++) if (v.upper[i] < 55) expect(v.upper[i] - v.upper[i - 1]).toBeGreaterThanOrEqual(3);
    }
  });
});

describe('performance patterns', () => {
  const up = [60, 64, 67, 71];
  it('every event stays inside the region, for odd lengths too', () => {
    for (const p of PERFORMANCES) for (const dur of [3840, 7680, 1800, 600]) for (const seed of [1, 7, 99]) {
      const ev = perform(up, 43, dur, p.id, seed);
      expect(ev.length).toBeGreaterThan(0);
      for (const e of ev) { expect(e.start).toBeGreaterThanOrEqual(0); expect(e.start + e.dur).toBeLessThanOrEqual(dur); expect(e.dur).toBeGreaterThanOrEqual(30); expect(e.vel).toBeGreaterThan(0); expect(e.vel).toBeLessThanOrEqual(1); }
    }
  });
  it('the patterns differ in onsets, lengths or velocities, but keep the same pitches (H18)', () => {
    const shape = (id: PerfId) => JSON.stringify(perform(up, 43, 3840, id, 5).map((e) => [e.start, e.dur, e.vel]));
    const shapes = new Set(PERFORMANCES.map((p) => shape(p.id)));
    expect(shapes.size).toBe(PERFORMANCES.length);
    for (const p of PERFORMANCES) {
      const ev = perform(up, 43, 3840, p.id, 5);
      expect(new Set(ev.filter((e) => e.role === 'upper').map((e) => e.pitch)).size).toBeLessThanOrEqual(up.length);
      for (const e of ev) expect([...up, 43]).toContain(e.pitch);
    }
  });
  it('is deterministic for a seed', () => {
    for (const p of PERFORMANCES) expect(perform(up, 43, 7680, p.id, 42)).toEqual(perform(up, 43, 7680, p.id, 42));
  });
  it('more voices → each voice a bit softer (thick ≠ just louder)', () => {
    const v3 = perform([60, 64, 67], 43, 3840, 'held', 1).find((e) => e.role === 'upper')!.vel;
    const v6 = perform([60, 64, 67, 71, 74, 79], 43, 3840, 'held', 1).find((e) => e.role === 'upper')!.vel;
    expect(v6).toBeLessThan(v3);
  });
});

const note = (id: string, start: number, dur: number, pitch: number, extra: Partial<Note> = {}): Note => ({ id, trackId: 'lead', startTick: start, durationTicks: dur, pitch, velocity: 0.8, ...extra });

function ctx(melody: Note[], extra: Partial<ContextInput> = {}): ContextInput {
  return { start: 0, end: 3840, melody, prev: null, next: null, isLast: false, mode: 'greenhouse', magnet: true, root: 0, scale: MAJOR, voicing: DEFAULT_REGION_VOICING, seed: 11, ...extra };
}

describe('context suggestions', () => {
  const melA = [note('a', 0, 1920, 64), note('b', 1920, 1920, 67)]; // E, G
  const melB = [note('a', 0, 1920, 65), note('b', 1920, 1920, 69)]; // F, A
  it('gives three suggestions with different real pitches (H10)', () => {
    const s = suggest(ctx(melA));
    expect(s.length).toBe(3);
    expect(new Set(s.map((c) => signature(c.upper, c.bass))).size).toBe(3);
    expect(new Set(s.map((c) => c.category)).size).toBe(3);
    for (const c of s) expect(c.reason.length).toBeGreaterThan(0);
  });
  it('is reproducible for the same input and seed, and changes with the seed', () => {
    expect(suggest(ctx(melA))).toEqual(suggest(ctx(melA)));
    const many = new Set<string>();
    for (let seed = 1; seed < 12; seed++) for (const c of suggest(ctx(melA, { seed }))) many.add(signature(c.upper, c.bass));
    expect(many.size).toBeGreaterThan(4);
  });
  it('different melodies → different suggestions (H11)', () => {
    const a = suggest(ctx(melA)).map((c) => signature(c.upper, c.bass));
    const b = suggest(ctx(melB)).map((c) => signature(c.upper, c.bass));
    expect(a).not.toEqual(b);
    // the smooth suggestion contains the melody's long notes in greenhouse
    const cont = suggest(ctx(melB))[0];
    expect(pcs([...cont.upper])).toEqual(expect.arrayContaining([5]));
  });
  it('different previous chord → different suggestions (H11)', () => {
    const prevC = { upper: [60, 64, 67], bass: 36, root: 0, swatchId: 'dawn', family: 'bright' as const, intervals: [0, 4, 7] };
    const prevA = { upper: [57, 60, 64], bass: 45, root: 9, swatchId: 'rain', family: 'soft' as const, intervals: [0, 3, 7] };
    const a = suggest(ctx([], { prev: prevC })).map((c) => signature(c.upper, c.bass));
    const b = suggest(ctx([], { prev: prevA })).map((c) => signature(c.upper, c.bass));
    expect(a).not.toEqual(b);
  });
  it('works with no melody and no neighbours (no errors, a clear default)', () => {
    const s = suggest(ctx([]));
    expect(s.length).toBe(3);
  });
  it('never repeats what is there now', () => {
    const first = suggest(ctx(melA));
    const again = suggest(ctx(melA, { avoid: first.map((c) => signature(c.upper, c.bass)) }));
    for (const c of again) expect(first.map((x) => signature(x.upper, x.bass))).not.toContain(signature(c.upper, c.bass));
  });
  it('slides are sampled along the curve; between-semitone melody is counted as micro, not quantised', () => {
    const slide = note('s', 0, 1920, 60.5, { pitchCurve: [{ tickOffset: 0, semitones: 0 }, { tickOffset: 1920, semitones: 0 }] });
    const p = profile([slide], 0, 3840);
    expect(p.micro / p.total).toBeGreaterThan(0.9);
    const z = suggest(ctx([slide], { mode: 'zero-gravity' }));
    expect(z.some((c) => c.upper.some((x) => Math.abs(x - Math.round(x)) > 0.1))).toBe(true);
  });
  it('magnet off: random colours, no melody fitting, still three different', () => {
    const s = suggest(ctx(melA, { magnet: false }));
    expect(s.length).toBe(3);
    expect(s.every((c) => c.category === 'free')).toBe(true);
    expect(new Set(s.map((c) => c.swatch.id)).size).toBe(3);
  });
  it('drawOne returns a real colour', () => {
    const d = drawOne(ctx(melA));
    expect(d && d.upper.length).toBeTruthy();
  });
  it('is fast enough to run on a tap (< 40 ms for a busy bar)', () => {
    const busy = Array.from({ length: 16 }, (_, i) => note(`n${i}`, i * 240, 240, 60 + (i * 5) % 12));
    const t0 = performance.now();
    for (let i = 0; i < 5; i++) suggest(ctx(busy, { seed: i }));
    expect((performance.now() - t0) / 5).toBeLessThan(40);
  });
});

describe('mixing', () => {
  const A = { upper: [60, 64, 67], bass: 36 };
  const B = { upper: [57, 60, 64], bass: 45 };
  const C = { upper: [61, 66, 70], bass: 42 }; // shares nothing with A
  it('keeps the shared voices, can add / swap a voice of B', () => {
    const { options } = mixOptions(A, B);
    const keep = options.find((o) => o.id === 'keep-common')!;
    expect(keep.chord.upper).toEqual(expect.arrayContaining([60, 64]));
    expect(options.some((o) => o.id.startsWith('add-') && o.chord.upper.length === 4)).toBe(true);
  });
  it('never invents a common tone (H08)', () => {
    const r = mixOptions(A, C);
    expect(r.options.some((o) => o.id === 'keep-common')).toBe(false);
    expect(r.note).toBeTruthy();
  });
  it('edits one voice at a time and keeps fractions', () => {
    expect(addVoice(A, 71).upper).toEqual([60, 64, 67, 71]);
    expect(removeVoice(A, 1).upper).toEqual([60, 67]);
    expect(moveVoice(A, 1, -1).upper).toEqual([60, 63, 67]);
    expect(moveVoice(A, 1, 0.3).upper).toEqual([60, 64.3, 67]);
  });
});

describe('sketches', () => {
  it('the 8 base sketches come first; each sketch gives one colour per (non-rest) bar inside the clip', () => {
    expect(SKETCHES.slice(0, BASE_SKETCHES.length).map((s) => s.id)).toEqual(['qa', 'roundtrip', 'float', 'shadow', 'sink', 'twocolor', 'swerve', 'unsaid']);
    for (const s of SKETCHES) {
      const out = buildSketch(s, { lengthTicks: 15360, melody: [], root: 0, scale: MAJOR, mode: 'greenhouse', seed: 3 });
      expect(out.length, s.id).toBe(s.slots.filter((x) => !x.rest).length);
      for (const c of out) { expect(c.start + c.dur).toBeLessThanOrEqual(15360); expect(c.upper.length).toBeGreaterThan(0); }
    }
  });
  it('the same sketch gives different real chords with another seed or melody (not one fixed loop)', () => {
    const s = SKETCHES[0];
    const sig = (seed: number, mel: Note[] = []) => buildSketch(s, { lengthTicks: 15360, melody: mel, root: 0, scale: MAJOR, mode: 'greenhouse', seed }).map((c) => signature(c.upper, c.bass)).join(' ');
    const set = new Set([1, 2, 3, 4, 5, 6].map((x) => sig(x)));
    expect(set.size).toBeGreaterThan(1);
    const mel = [note('w', 0, 3840, 62), note('x', 3840, 3840, 71), note('y', 7680, 3840, 66), note('z', 11520, 3840, 62)];
    expect(sig(1, mel)).not.toEqual(sig(1));
  });
  it('a non-whole-bar length keeps the tail', () => {
    const out = buildSketch(SKETCHES[1], { lengthTicks: 7680 + 1200, melody: [], root: 0, scale: MAJOR, mode: 'greenhouse', seed: 3 });
    expect(out[out.length - 1].start + out[out.length - 1].dur).toBe(8880);
  });
});

function withMelody(): Project {
  const p = newProject();
  return { ...p, notes: [note('m1', 0, 960, 64), note('m2', 960, 960, 67), note('m3', 3840, 1920, 65.4, { pitchCurve: [{ tickOffset: 0, semitones: 0 }, { tickOffset: 1920, semitones: -0.6 }] })] };
}

describe('regions on a WMF project', () => {
  it('adds harmony + bass voices without touching the melody, notes follow the region', () => {
    const p0 = withMelody();
    const { project: p1, h } = ensureHarmony(p0);
    expect(p1.tracks.length).toBe(3);
    expect(refTrackIds(p1)).toEqual(['lead']);
    const r = makeRegion({ start: 0, dur: 3840, swatch: snapOf(sw('photo')), root: 0 });
    const res = placeRegion(p1, h, r);
    const p2 = res.project!;
    const hh = harmonyOf(p2)!;
    expect(hh.regions.length).toBe(1);
    expect(p2.notes.filter((n) => n.trackId === 'lead')).toEqual(p0.notes);
    const mine = p2.notes.filter((n) => hh.regions[0].noteIds.includes(n.id));
    expect(mine.length).toBe(hh.regions[0].upper.length + 1);
    expect(JSON.parse(exportWild(p2)).kind).toBe('melody');
    expect(parseWild(exportWild(p2)).ok).toBe(true);
  });
  it('a rest region has no notes (H04)', () => {
    const { project, h } = ensureHarmony(newProject());
    const r = makeRegion({ start: 3840, dur: 3840, swatch: snapOf(sw('breath')), root: 0 });
    const p = placeRegion(project, h, r).project!;
    expect(p.notes.length).toBe(0);
    expect(harmonyOf(p)!.regions.length).toBe(1);
  });
  it('editing one region leaves every other note exactly as it was (H05)', () => {
    let { project: p, h } = ensureHarmony(withMelody());
    for (const [i, id] of ['dawn', 'rain', 'question', 'home'].entries()) {
      p = placeRegion(p, h, makeRegion({ start: i * 3840, dur: 3840, swatch: snapOf(sw(id)), root: [0, 9, 7, 0][i] })).project!;
      h = harmonyOf(p)!;
    }
    const before = p.notes;
    const target = h.regions[1];
    const p2 = putRegion(p, h, { ...target, perf: 'rain', upper: [57, 60, 64, 67] });
    const touched = new Set(target.noteIds);
    expect(p2.notes.filter((n) => !harmonyOf(p2)!.regions[1].noteIds.includes(n.id))).toEqual(before.filter((n) => !touched.has(n.id)));
  });
  it('place over an occupied span: replace trims, insert shifts, both are explicit', () => {
    let { project: p, h } = ensureHarmony(newProject());
    p = placeRegion(p, h, makeRegion({ start: 0, dur: 7680, swatch: snapOf(sw('dawn')), root: 0 })).project!; h = harmonyOf(p)!;
    const rep = placeRegion(p, h, makeRegion({ start: 3840, dur: 3840, swatch: snapOf(sw('rain')), root: 9 }), 'replace').project!;
    expect(harmonyOf(rep)!.regions.map((r) => [r.start, r.dur, r.swatch.id])).toEqual([[0, 3840, 'dawn'], [3840, 3840, 'rain']]);
    const ins = placeRegion(p, h, makeRegion({ start: 0, dur: 3840, swatch: snapOf(sw('rain')), root: 9 }), 'insert').project!;
    expect(harmonyOf(ins)!.regions.map((r) => [r.start, r.swatch.id])).toEqual([[0, 'rain'], [3840, 'dawn']]);
    const full = placeRegion(ins, harmonyOf(ins)!, makeRegion({ start: 0, dur: 7680, swatch: snapOf(sw('rain')), root: 9 }), 'insert');
    expect(full.error).toBeTruthy();
    for (const q of [rep, ins]) for (const n of q.notes) expect(n.startTick + n.durationTicks).toBeLessThanOrEqual(q.lengthTicks);
  });
  it('move, resize, duplicate, split, remove', () => {
    let { project: p, h } = ensureHarmony(newProject());
    p = placeRegion(p, h, makeRegion({ start: 0, dur: 3840, swatch: snapOf(sw('letter')), root: 2 })).project!; h = harmonyOf(p)!;
    const id = h.regions[0].id;
    let q = moveRegion(p, h, id, 3840).project!;
    expect(Math.min(...q.notes.map((n) => n.startTick))).toBe(3840);
    q = resizeRegion(q, harmonyOf(q)!, id, 5760).project!;
    expect(harmonyOf(q)!.regions[0].dur).toBe(5760);
    q = duplicateRegion(q, harmonyOf(q)!, id).project!;
    expect(harmonyOf(q)!.regions.length).toBe(2);
    expect(duplicateRegion(q, harmonyOf(q)!, id).error).toBeTruthy();
    q = splitRegion(q, harmonyOf(q)!, id, 5760).project!;
    expect(harmonyOf(q)!.regions.length).toBe(3);
    q = removeRegion(q, harmonyOf(q)!, id);
    expect(harmonyOf(q)!.regions.length).toBe(2);
    const ids = new Set(harmonyOf(q)!.regions.flatMap((r) => r.noteIds));
    expect(q.notes.every((n) => ids.has(n.id))).toBe(true);
  });
  it('reconcile: notes edited elsewhere are kept and the region is marked, never re-rendered', () => {
    let { project: p, h } = ensureHarmony(newProject());
    p = placeRegion(p, h, makeRegion({ start: 0, dur: 3840, swatch: snapOf(sw('dawn')), root: 0 })).project!;
    expect(reconcile(p)).toBe(p);
    h = harmonyOf(p)!;
    const changed = { ...p, notes: p.notes.map((n, i) => (i === 0 ? { ...n, pitch: n.pitch + 1 } : n)) };
    const r = reconcile(changed);
    expect(harmonyOf(r)!.regions[0].edited).toBe(true);
    expect(r.notes).toEqual(changed.notes);
    const gone = reconcile({ ...p, notes: [] });
    expect(harmonyOf(gone)!.regions.length).toBe(0);
  });
  it('the harmony data survives a WMF round trip; the chord timbres resolve', () => {
    let { project: p, h } = ensureHarmony(withMelody());
    p = placeRegion(p, h, makeRegion({ start: 0, dur: 3840, swatch: snapOf(sw('float')), root: 5, perf: 'ripple', seed: 9 })).project!;
    const back = parseWild(exportWild(p));
    expect(back.ok).toBe(true);
    expect(harmonyOf(back.project!)).toEqual(harmonyOf(p));
    expect(timbreById('felt')?.name).toBeTruthy();
    expect(TIMBRES.some((t) => t.id === 'felt')).toBe(false); // 01's list is unchanged
  });
});
