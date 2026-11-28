import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { exportWild, parseWild, semanticEqual } from '../src/storage/wmf';
import { exportMidi, midiLosses, parseMidi } from '../src/storage/midi';
import { audioStats, decodeWav, encodeWav } from '../src/storage/wav';
import { renderPortableReference } from '../src/audio/schedule';
import { DEMOS } from '../src/domain/demos';
import { newProject } from '../src/domain/project';
import { patchFromTimbre, TIMBRES } from '../src/audio/patches';
import type { Project } from '../src/domain/types';

const kit = resolve(__dirname, '../../../docs/wild-composer-kit');
const read = (p: string) => readFileSync(p, 'utf8');
const REF = read(resolve(kit, 'fixtures/melody-reference.wild.json'));
const FREE = read(resolve(kit, 'fixtures/free-pitch.wild.json'));

describe('shared contract copies', () => {
  it('bundled schema and fixtures are byte-identical to the shared kit', () => {
    for (const f of ['wmf-melody-v0.1.schema.json']) expect(read(resolve(__dirname, '../src/contracts', f))).toBe(read(resolve(kit, 'contracts', f)));
    for (const f of ['melody-reference.wild.json', 'free-pitch.wild.json']) expect(read(resolve(__dirname, '../src/contracts', f))).toBe(read(resolve(kit, 'fixtures', f)));
  });
});

describe('WMF import / export (G12, G13)', () => {
  for (const [name, text] of [['melody-reference', REF], ['free-pitch', FREE]] as const) {
    it(`${name}: imports, keeps every track/note/curve/extension, round-trips semantically`, () => {
      const r = parseWild(text);
      expect(r.errors).toEqual([]);
      expect(r.ok).toBe(true);
      const p = r.project!;
      const src = JSON.parse(text);
      expect(p.tracks).toHaveLength(src.tracks.length);
      expect(p.notes).toHaveLength(src.notes.length);
      const out = exportWild(p);
      expect(semanticEqual(src, JSON.parse(out))).toBe(true);
      expect(JSON.parse(out).extensions['fixture.example'].preserve).toBe('這個未知 extension 必須原樣保留');
      // and again
      expect(semanticEqual(src, JSON.parse(exportWild(parseWild(out).project!)))).toBe(true);
    });
  }
  it('semantic equality ignores key order and id-collection order but not content', () => {
    const a = JSON.parse(REF);
    const b = { ...a, notes: [...a.notes].reverse(), title: a.title };
    expect(semanticEqual(a, b)).toBe(true);
    const c = structuredClone(a);
    c.notes[0].pitch = 61;
    expect(semanticEqual(a, c)).toBe(false);
    const d = structuredClone(JSON.parse(FREE));
    d.notes[0].pitchCurve.reverse();
    expect(semanticEqual(JSON.parse(FREE), d)).toBe(false);
  });
});

describe('WMF rejects bad files without side effects (G14)', () => {
  const bad = (mut: (d: any) => void) => { const d = JSON.parse(REF); mut(d); return JSON.stringify(d); };
  const cases: Array<[string, string]> = [
    ['broken JSON', REF.slice(0, 200)],
    ['not an object', '[1,2,3]'],
    ['unknown version', bad((d) => { d.version = '0.2.0'; })],
    ['other kind', bad((d) => { d.kind = 'chord'; })],
    ['bad patch reference', bad((d) => { d.tracks[0].patchId = 'nope'; })],
    ['bad track reference', bad((d) => { d.notes[0].trackId = 'ghost'; })],
    ['bad stroke reference', bad((d) => { d.notes[0].sourceStrokeId = 'ghost'; })],
    ['duplicate note id', bad((d) => { d.notes[1].id = d.notes[0].id; })],
    ['note beyond clip', bad((d) => { d.notes[0].startTick = 7600; })],
    ['zero duration', bad((d) => { d.notes[0].durationTicks = 0; })],
    ['pitch out of range', bad((d) => { d.notes[0].pitch = 130; })],
    ['curve not starting at 0', bad((d) => { d.notes[0].pitchCurve = [{ tickOffset: 10, semitones: 0 }]; })],
    ['curve past duration', bad((d) => { d.notes[0].pitchCurve = [{ tickOffset: 0, semitones: 0 }, { tickOffset: 9999, semitones: 1 }]; })],
    ['curve not increasing', bad((d) => { d.notes[0].pitchCurve = [{ tickOffset: 0, semitones: 0 }, { tickOffset: 100, semitones: 1 }, { tickOffset: 100, semitones: 2 }]; })],
    ['curve leaves 0-127', bad((d) => { d.notes[0].pitchCurve = [{ tickOffset: 0, semitones: 0 }, { tickOffset: 100, semitones: 100 }]; })],
    ['stroke start > end', bad((d) => { d.strokes[0].startTick = 5000; })],
    ['partials sum > 1', bad((d) => { d.patches[0].portable.partials[0].amplitude = 0.95; })],
    ['extra common field', bad((d) => { d.surprise = true; })],
    ['meter not 4/4', bad((d) => { d.meter = [3, 4]; })],
    ['scale without 0', bad((d) => { d.assistance.scaleIntervals = [2, 4]; })],
  ];
  for (const [name, text] of cases) {
    it(name, () => {
      const r = parseWild(text);
      expect(r.ok).toBe(false);
      expect(r.project).toBeUndefined();
      expect(r.errors.length).toBeGreaterThan(0);
    });
  }
  it('treats strings as data (no HTML/script interpretation)', () => {
    const r = parseWild(bad((d) => { d.title = '<img src=x onerror=alert(1)>'; }));
    expect(r.ok).toBe(true);
    expect(r.project!.title).toBe('<img src=x onerror=alert(1)>');
  });
});

describe('own files are valid WMF', () => {
  it('new project, every house patch and every demo validate', () => {
    const p: Project = { ...newProject(), patches: TIMBRES.map((t) => patchFromTimbre(t)) };
    expect(parseWild(exportWild(p)).errors).toEqual([]);
    for (const d of DEMOS) {
      const r = parseWild(exportWild(d.make()));
      expect(r.errors).toEqual([]);
    }
  });
  it('every portable patch respects the amplitude rule', () => {
    for (const t of TIMBRES) {
      const sum = t.portable.partials.reduce((s, x) => s + x.amplitude, 0);
      expect(sum).toBeGreaterThan(0);
      expect(sum).toBeLessThanOrEqual(1);
      expect(t.portable.gain).toBeLessThanOrEqual(1);
    }
  });
});

describe('MIDI (G16)', () => {
  it('writes a standard file that parses back with tempo, timing, velocity, tracks and tail rest', () => {
    const p = parseWild(REF).project!;
    const bytes = exportMidi(p, { programOf: () => 4 });
    const m = parseMidi(bytes);
    expect(m.format).toBe(1);
    expect(m.division).toBe(960);
    expect(m.tracks).toHaveLength(3);
    expect(m.tracks[0].tempo).toBe(625000); // 96 BPM
    for (const t of m.tracks) expect(t.endTick).toBe(7680); // trailing rest preserved
    const lead = m.tracks[1].notes;
    expect(lead).toHaveLength(7);
    expect(lead[0]).toMatchObject({ key: 60, start: 480, end: 960, vel: Math.round(0.7 * 127) });
    expect(m.tracks[2].notes[0]).toMatchObject({ key: 72, start: 3000, end: 3600 });
    expect(new Set(m.tracks.slice(1).flatMap((t) => t.notes.map((n) => n.ch))).size).toBe(2);
  });
  it('warns before losing microtones and curves, and rounds to the nearest semitone', () => {
    const p = parseWild(FREE).project!;
    const losses = midiLosses(p);
    expect(losses.join('')).toMatch(/半音/);
    expect(losses.join('')).toMatch(/滑音/);
    const m = parseMidi(exportMidi(p));
    expect(m.tracks[1].notes[0].key).toBe(60); // 60.25 → 60
    expect(m.tracks[1].notes.find((n) => n.start === 1751)!.key).toBe(59); // 58.75 + 0.2 → 59
  });
});

describe('WAV encoder', () => {
  it('writes 16-bit PCM that decodes back with the same length and peak', () => {
    const sr = 44100;
    const a = new Float32Array(sr).map((_, i) => 0.5 * Math.sin((2 * Math.PI * 440 * i) / sr));
    const b = new Float32Array(sr).map((_, i) => 0.25 * Math.sin((2 * Math.PI * 220 * i) / sr));
    const bytes = encodeWav([a, b], sr);
    const w = decodeWav(bytes);
    expect(w).toMatchObject({ sampleRate: 44100, channels: 2, bits: 16, frames: sr });
    expect(w.peak).toBeCloseTo(0.5, 3);
    // NaN / Infinity never reach the file
    const bad = encodeWav([new Float32Array([NaN, Infinity, -Infinity, 2])], sr);
    expect(Array.from(decodeWav(bad).data[0]).every(Number.isFinite)).toBe(true);
  });
});

describe('portable reference renderer (pitch / time / silence)', () => {
  const sr = 44100;
  /** Frequency from the first/last interpolated upward zero crossings in [a, b). */
  const zeroCrossHz = (x: Float32Array, a: number, b: number) => {
    const xs: number[] = [];
    for (let i = a + 1; i < b; i++) if (x[i - 1] <= 0 && x[i] > 0) xs.push(i - 1 + -x[i - 1] / (x[i] - x[i - 1]));
    return ((xs.length - 1) * sr) / (xs[xs.length - 1] - xs[0]);
  };
  const single = (pitch: number, curve?: Project['notes'][number]['pitchCurve']): Project => {
    const p = parseWild(REF).project!;
    return {
      ...p,
      patches: [{ id: 'sine', name: 'sine', portable: { partials: [{ ratio: 1, amplitude: 1 }], attackSec: 0, decaySec: 0, sustain: 1, releaseSec: 0.05, gain: 0.5 } }],
      tracks: [{ id: 'lead', name: 'Lead', patchId: 'sine', gain: 1 }],
      notes: [{ id: 'x', trackId: 'lead', startTick: 960, durationTicks: 3840, pitch, velocity: 1, pitchCurve: curve }],
      strokes: [],
    };
  };
  it('pitch 69 → 440 Hz, 81 → 880 Hz, 69.5 → ~452.9 Hz', () => {
    for (const [p, hz] of [[69, 440], [81, 880], [69.5, 452.893]] as const) {
      const x = renderPortableReference(single(p), sr, 0.5);
      expect(zeroCrossHz(x, Math.round(1 * sr), Math.round(2.5 * sr))).toBeCloseTo(hz, 0);
    }
  });
  it('places notes at the right time, keeps leading/trailing silence and the clip length', () => {
    const x = renderPortableReference(single(69), sr, 0.5);
    expect(x.length).toBe(Math.ceil((5 + 0.5) * sr));
    const quiet = (a: number, b: number) => audioStats([x.slice(Math.round(a * sr), Math.round(b * sr))], sr).peak;
    expect(quiet(0, 0.62)).toBe(0); // starts at 960 ticks = 0.625 s
    expect(quiet(0.64, 0.7)).toBeGreaterThan(0.3);
    expect(quiet(3.12 + 0.06, 5.5)).toBe(0); // ends at 4800 ticks = 3.125 s + 0.05 s release
  });
  it('follows a pitch curve on the audio timeline (no quantisation)', () => {
    const x = renderPortableReference(single(69, [{ tickOffset: 0, semitones: 0 }, { tickOffset: 3840, semitones: 12 }]), sr, 0.2);
    const early = zeroCrossHz(x, Math.round(0.65 * sr), Math.round(0.85 * sr));
    const late = zeroCrossHz(x, Math.round(2.9 * sr), Math.round(3.1 * sr));
    expect(early).toBeGreaterThan(440);
    expect(early).toBeLessThan(470);
    expect(late).toBeGreaterThan(820);
    expect(late).toBeLessThan(880);
  });
  it('both fixtures render finite audio with the reference gains below clipping', () => {
    for (const text of [REF, FREE]) {
      const x = renderPortableReference(parseWild(text).project!, sr, 1);
      const st = audioStats([x], sr);
      expect(st.nonFinite).toBe(0);
      expect(st.peak).toBeGreaterThan(0.05);
      expect(st.peak).toBeLessThan(0.99);
    }
  });
});
