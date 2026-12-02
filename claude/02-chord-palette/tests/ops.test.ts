/**
 * 02 data rules on real fixtures: the melody you bring is never rewritten, the
 * exports are valid WMF, and suggestions really depend on the context.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import { exportWild, parseWild, semanticEqual } from '@core/storage/wmf';
import { exportMidi, parseMidi, midiLosses } from '@core/storage/midi';
import { harmonyOf, reconcile, refTrackIds } from '@core/harmony/model';
import { swatchById, SWATCHES } from '@core/harmony/swatches';
import { signature } from '@core/harmony/context';
import { SKETCHES, buildSketch } from '@core/harmony/sketches';
import type { Project } from '@core/domain/types';
import {
  applySketch, editRegion, harmonyOnly, melodyNotes, place, regionForSwatch, regionFromCandidate, regionsOf, setVoiceTimbre,
  slotAt, suggestFor, hasFreePitch, nextSlot,
} from '../src/app/ops';
import { demoWork } from '../src/app/demo';

const KIT = resolve(__dirname, '../../../docs/wild-composer-kit');
const schema = JSON.parse(readFileSync(`${KIT}/contracts/wmf-melody-v0.1.schema.json`, 'utf8'));
const validate = new Ajv2020({ strict: false }).compile(schema);
const fixture = (name: string): Project => {
  const r = parseWild(readFileSync(`${KIT}/fixtures/${name}`, 'utf8'));
  if (!r.ok || !r.project) throw new Error(r.errors.join());
  return r.project;
};

/** Put one colour on every bar using the context engine (like a user taking the first suggestion each time). */
function harmonise(p: Project, pick = 0, seed = 7): Project {
  let q = p;
  for (let t = 0; t < q.lengthTicks; t += 3840) {
    const span = { start: t, end: Math.min(q.lengthTicks, t + 3840) };
    const c = suggestFor(q, span, seed + t)[pick];
    const res = place(q, regionFromCandidate(q, c, span));
    q = res.project!;
  }
  return q;
}

describe('fixtures: the melody is never rewritten (H12, H13, H23)', () => {
  for (const name of ['melody-reference.wild.json', 'free-pitch.wild.json']) {
    it(`${name}: no-edit round trip is semantically equal`, () => {
      const p = fixture(name);
      const back = parseWild(exportWild(reconcile(p)));
      expect(back.ok).toBe(true);
      expect(semanticEqual(JSON.parse(exportWild(p)), JSON.parse(exportWild(back.project!)))).toBe(true);
    });
    it(`${name}: after adding harmony, every original track, patch, note and stroke is identical`, () => {
      const p = fixture(name);
      const q = harmonise(p);
      for (const t of p.tracks) expect(q.tracks.find((x) => x.id === t.id)).toEqual(t);
      for (const x of p.patches) expect(q.patches.find((y) => y.id === x.id)).toEqual(x);
      for (const n of p.notes) expect(q.notes.find((y) => y.id === n.id)).toEqual(n);
      expect(q.strokes).toEqual(p.strokes);
      expect(q.assistance).toEqual(p.assistance);
      expect(q.tempoBpm).toBe(p.tempoBpm);
      expect(q.lengthTicks).toBe(p.lengthTicks);
      for (const k of Object.keys(p.extensions ?? {})) if (k !== 'claude.wild-composer') expect(q.extensions?.[k]).toEqual(p.extensions?.[k]);
      // all new ids are unique
      const ids = q.notes.map((n) => n.id);
      expect(new Set(ids).size).toBe(ids.length);
      expect(new Set(q.tracks.map((t) => t.id)).size).toBe(q.tracks.length);
      // merged export and harmony-only export are valid WMF
      const merged = JSON.parse(exportWild(q));
      expect(validate(merged)).toBe(true);
      expect(parseWild(JSON.stringify(merged)).ok).toBe(true);
      const ho = harmonyOnly(q)!;
      const hoJson = JSON.parse(exportWild(ho));
      expect(validate(hoJson)).toBe(true);
      const hoBack = parseWild(JSON.stringify(hoJson));
      expect(hoBack.ok).toBe(true);
      expect(ho.tracks.length).toBe(2);
      expect(ho.notes.every((n) => ho.tracks.some((t) => t.id === n.trackId))).toBe(true);
      expect(ho.lengthTicks).toBe(p.lengthTicks);
      expect(ho.tempoBpm).toBe(p.tempoBpm);
      expect(ho.notes.some((n) => p.notes.some((m) => m.id === n.id))).toBe(false);
    });
  }
  it('free-pitch: slides and between-semitone pitches stay exactly as they are', () => {
    const p = fixture('free-pitch.wild.json');
    const q = harmonise(p);
    const curved = p.notes.filter((n) => n.pitchCurve?.length || n.pitch % 1);
    expect(curved.length).toBeGreaterThan(0);
    for (const n of curved) expect(q.notes.find((x) => x.id === n.id)).toEqual(n);
  });
  it('a non-whole-bar length is kept; the last colour ends at the clip end', () => {
    const p = { ...fixture('melody-reference.wild.json') };
    const odd = { ...p, lengthTicks: 7680 + 1440, notes: p.notes.filter((n) => n.startTick + n.durationTicks <= 9120) };
    const q = harmonise(odd);
    expect(q.lengthTicks).toBe(9120);
    const rs = regionsOf(q);
    expect(rs[rs.length - 1].start + rs[rs.length - 1].dur).toBe(9120);
    for (const n of q.notes) expect(n.startTick + n.durationTicks).toBeLessThanOrEqual(9120);
  });
});

describe('suggestions depend on the melody and on the neighbours (H10, H11)', () => {
  it('three different suggestions for every bar of the reference melody', () => {
    const p = fixture('melody-reference.wild.json');
    for (let t = 0; t < p.lengthTicks; t += 3840) {
      const s = suggestFor(p, { start: t, end: t + 3840 }, 3);
      expect(s.length).toBe(3);
      expect(new Set(s.map((c) => signature(c.upper, c.bass))).size).toBe(3);
    }
  });
  it('same bar, different melodies → different suggestions', () => {
    const a = fixture('melody-reference.wild.json');
    const b = fixture('free-pitch.wild.json');
    const sa = suggestFor(a, { start: 0, end: 3840 }, 3).map((c) => signature(c.upper, c.bass));
    const sb = suggestFor(b, { start: 0, end: 3840 }, 3).map((c) => signature(c.upper, c.bass));
    expect(sa).not.toEqual(sb);
  });
  it('three versions of the same melody are different stories (clear / tender / unresolved)', () => {
    const p = fixture('melody-reference.wild.json');
    const sigs = [0, 1, 2].map((k) => regionsOf(harmonise(p, k)).map((r) => signature(r.upper, r.bass)).join(' '));
    expect(new Set(sigs).size).toBe(3);
  });
});

describe('editing one strip', () => {
  const base = () => {
    const p = fixture('melody-reference.wild.json');
    return harmonise(p);
  };
  it('voicing / bass / performance edits change only that strip’s notes (H05, H07)', () => {
    const p = base();
    const rs = regionsOf(p);
    // a strip whose colour has a third: "third in the bass" is a no-op for sus / quartal / open-fifth colours by design
    const k = Math.max(0, rs.findIndex((r) => r.swatch.intervals.some((i) => i % 12 === 3 || i % 12 === 4)));
    const id = rs[k].id;
    const other = new Set(rs.filter((_, i) => i !== k).flatMap((r) => r.noteIds));
    for (const patch of [{ voicing: { spread: 'open' as const } }, { voicing: { thickness: 1 } }, { voicing: { bass: 'third' as const } }, { perf: 'rain' as const }, { velocity: 0.6 }]) {
      const q = editRegion(p, id, patch);
      expect(q.notes.filter((n) => other.has(n.id))).toEqual(p.notes.filter((n) => other.has(n.id)));
      const before = p.notes.filter((n) => rs[k].noteIds.includes(n.id)).map((n) => [n.startTick, n.durationTicks, n.pitch, n.velocity]);
      const r2 = regionsOf(q).find((r) => r.id === id)!;
      const after = q.notes.filter((n) => r2.noteIds.includes(n.id)).map((n) => [n.startTick, n.durationTicks, n.pitch, n.velocity]);
      expect(after).not.toEqual(before);
    }
  });
  it('bass-only change keeps the upper voices', () => {
    const p = base();
    const r = regionsOf(p)[1];
    const q = editRegion(p, r.id, { voicing: { bass: 'fifth' } });
    const r2 = regionsOf(q)[1];
    expect(r2.upper).toEqual(r.upper);
    expect(r2.bass).not.toEqual(r.bass);
  });
  it('a hand-placed between-semitone voice is kept, never snapped (H16)', () => {
    const p = base();
    const r = regionsOf(p)[0];
    const q = editRegion(p, r.id, { upper: [...r.upper.slice(0, -1), r.upper[r.upper.length - 1] + 0.37] });
    const r2 = regionsOf(q)[0];
    expect(hasFreePitch(r2)).toBe(true);
    expect(q.notes.filter((n) => r2.noteIds.includes(n.id)).some((n) => Math.abs(n.pitch % 1) > 0.3)).toBe(true);
    const back = parseWild(exportWild(q));
    expect(back.ok).toBe(true);
    expect(back.project!.notes.find((n) => n.id === r2.noteIds.find((id) => Math.abs(q.notes.find((x) => x.id === id)!.pitch % 1) > 0.3))!.pitch % 1).toBeCloseTo(q.notes.find((n) => Math.abs(n.pitch % 1) > 0.3 && r2.noteIds.includes(n.id))!.pitch % 1, 4);
  });
  it('a chosen chip takes a root that suits the spot, and a deliberately clashing one can be kept (wild)', () => {
    const p = { ...fixture('melody-reference.wild.json') };
    const r = regionForSwatch(p, swatchById('shards')!, { start: 0, end: 3840 });
    expect(r.upper.length).toBe(3);
    const wild = { ...p, assistance: { ...p.assistance, mode: 'wild' as const } };
    const q = place(wild, r).project!;
    expect(regionsOf(q)[0].swatch.id).toBe('shards');
  });
  it('changing the harmony voice timbre adds a patch with a portable fallback, keeps old patches', () => {
    const p = base();
    const q = setVoiceTimbre(p, 'harmony', 'velvet');
    const h = harmonyOf(q)!;
    const patch = q.patches.find((x) => x.id === q.tracks.find((t) => t.id === h.harmonyTrackId)!.patchId)!;
    expect(patch.portable.partials.length).toBeGreaterThan(0);
    expect(validate(JSON.parse(exportWild(q)))).toBe(true);
  });
});

describe('sketches on a real melody (H17)', () => {
  it('every sketch previews without touching the melody; only accepting writes it', () => {
    const p = fixture('melody-reference.wild.json');
    for (const d of SKETCHES) {
      const chords = buildSketch(d, { lengthTicks: p.lengthTicks, melody: melodyNotes(p), root: p.assistance.rootPitchClass, scale: p.assistance.scaleIntervals, mode: p.assistance.mode, seed: 4 });
      expect(chords.length).toBe(p.lengthTicks / 3840);
      const q = applySketch(p, chords, d.id);
      expect(q.notes.filter((n) => refTrackIds(p).includes(n.trackId))).toEqual(p.notes);
      expect(regionsOf(q).length).toBe(chords.length);
    }
    expect(harmonyOf(p)).toBeNull(); // the source was never touched
  });
});

describe('slots', () => {
  it('free slots follow regions; next slot skips filled bars', () => {
    const p = harmonise(fixture('melody-reference.wild.json'));
    expect(slotAt(p, 100)).toBeNull();
    expect(nextSlot(p, 0)).toBeNull();
    const empty = fixture('melody-reference.wild.json');
    expect(slotAt(empty, 4000)).toEqual({ start: 3840, end: 7680 });
  });
});

describe('MIDI of the merged work (H28)', () => {
  it('keeps every voice, tempo and note count; reports approximations', () => {
    const p = harmonise(fixture('free-pitch.wild.json'));
    const bytes = exportMidi(p);
    const m = parseMidi(bytes);
    expect(m.division).toBe(960);
    const tempo = m.tracks.find((t) => t.tempo)?.tempo;
    expect(Math.round(60_000_000 / tempo!)).toBe(p.tempoBpm);
    expect(m.tracks.reduce((a, t) => a + t.notes.length, 0)).toBe(p.notes.length);
    expect(m.tracks.filter((t) => t.notes.length).length).toBe(new Set(p.notes.map((n) => n.trackId)).size);
    expect(midiLosses(p).length).toBeGreaterThan(0);
  });
});

describe('demo', () => {
  it('is a valid WMF with four colours under an original melody', () => {
    const d = demoWork();
    expect(validate(JSON.parse(exportWild(d)))).toBe(true);
    expect(regionsOf(d).length).toBe(4);
    expect(melodyNotes(d).length).toBeGreaterThan(8);
  });
  it('every built-in swatch can be placed on the demo', () => {
    const d = demoWork();
    for (const s of SWATCHES) {
      const r = regionForSwatch(d, s, { start: 0, end: 3840 });
      expect(place(d, r).project).toBeTruthy();
    }
  });
});
