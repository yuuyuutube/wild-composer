/** §18.1 — the shared fixed operations on garden-seed-reference (each from the original, independently). */
import { describe, expect, it } from 'vitest';
import { semanticEqual, exportWild, parseWild } from '@core/storage/wmf';
import { append, invert, repeat, scaleTime, setEnding, transpose, melErrors, retrograde } from '../src/engine/mel';
import { vary } from '../src/engine/evolve';
import { NO_LOCKS, type LockSpec } from '../src/engine/types';
import { validateConstraints } from '../src/engine/locks';
import { importFromProject, revisionProject } from '../src/engine/io';
import { addRevision, makeRevision, newGarden } from '../src/engine/garden';
import { envFromWrf, seedFromWrf } from '../src/engine/rhythmSeed';
import { compose } from '../src/engine/compose';
import { byStart, melOf, prefs, seedRef, snapshot, space, text, wmf, wrf } from './helpers';

const ok = <T extends { ok: boolean }>(r: T) => { if (!r.ok) throw new Error((r as unknown as { reason: string }).reason); return r as Extract<T, { ok: true }>; };

describe('garden-seed-reference fixture', () => {
  it('is legal WMF with the specified events, rests and extension', () => {
    const p = wmf('garden-seed-reference.wild.json');
    expect(p.tempoBpm).toBe(100);
    expect(p.lengthTicks).toBe(7680);
    const m = seedRef();
    expect(melErrors(m)).toEqual([]);
    const s = byStart(m);
    expect(s[0].startTick).toBe(240);
    expect(s[6].startTick + s[6].durationTicks).toBe(6480);
    expect(p.extensions?.['example.fixture.roundtrip']).toBeTruthy();
  });

  it('+12 transposes every pitch, nothing else', () => {
    const m = seedRef();
    const before = snapshot(m);
    const r = ok(transpose(m, 12)).mel;
    expect(byStart(r).map((n) => n.pitch)).toEqual([72, 76, 79, 77, 76, 74, 72]);
    expect(byStart(r).map((n) => [n.startTick, n.durationTicks, n.velocity])).toEqual(byStart(m).map((n) => [n.startTick, n.durationTicks, n.velocity]));
    expect(r.lengthTicks).toBe(7680);
    expect(snapshot(m)).toBe(before);
  });

  it('×2 augmentation doubles every time and the clip (15360), keeping rest proportions', () => {
    const m = seedRef();
    const r = ok(scaleTime(m, 2)).mel;
    expect(r.lengthTicks).toBe(15360);
    byStart(r).forEach((n, i) => { const o = byStart(m)[i]; expect(n.startTick).toBe(o.startTick * 2); expect(n.durationTicks).toBe(o.durationTicks * 2); expect(n.pitch).toBe(o.pitch); });
    expect(byStart(r)[0].startTick).toBe(480);
    expect(r.lengthTicks - (byStart(r)[6].startTick + byStart(r)[6].durationTicks)).toBe(2400);
  });

  it('inversion around 64 gives 68,64,61,63,64,66,68; time and velocity unchanged', () => {
    const m = seedRef();
    const r = ok(invert(m, 64)).mel;
    expect(byStart(r).map((n) => n.pitch)).toEqual([68, 64, 61, 63, 64, 66, 68]);
    expect(byStart(r).map((n) => [n.startTick, n.durationTicks, n.velocity])).toEqual(byStart(m).map((n) => [n.startTick, n.durationTicks, n.velocity]));
  });

  it('ending only: g7 → 67, g1–g6 identical, length unchanged', () => {
    const m = seedRef();
    const r = ok(setEnding(m, { pitch: 67 })).mel;
    const g7 = r.notes.find((n) => n.id === 'g7')!;
    expect(g7.pitch).toBe(67);
    expect(g7.startTick).toBe(5520);
    expect(g7.durationTicks).toBe(960);
    for (const id of ['g1', 'g2', 'g3', 'g4', 'g5', 'g6']) expect(r.notes.find((n) => n.id === id)).toEqual(m.notes.find((n) => n.id === id));
    expect(r.lengthTicks).toBe(7680);
  });

  it('repeat once: 15360 long, copy offset by 7680, unique ids, the gap between kept', () => {
    const m = seedRef();
    const r = ok(repeat(m, 1)).mel;
    expect(r.lengthTicks).toBe(15360);
    expect(r.notes.length).toBe(14);
    expect(new Set(r.notes.map((n) => n.id)).size).toBe(14);
    const s = byStart(r);
    expect(s.slice(7).map((n) => n.startTick)).toEqual(s.slice(0, 7).map((n) => n.startTick + 7680));
    expect(s[7].startTick - (s[6].startTick + s[6].durationTicks)).toBe(1200 + 240);
    expect(melErrors(r)).toEqual([]);
    // append with the same rule
    expect(ok(append(m, m)).mel.lengthTicks).toBe(15360);
  });

  it('rhythm + duration lock: every candidate keeps onsets, lengths, count and length; pitches differ', () => {
    const m = seedRef();
    const locks: LockSpec = { ...NO_LOCKS, rhythm: 'exact', duration: 'exact', expression: 'exact' };
    const b = vary({ parent: m, parentId: 'ref', directions: [], amp: 'cousin', locks, space: space(), prefs, seed: 7 });
    expect(b.candidates.length).toBeGreaterThanOrEqual(4);
    for (const c of b.candidates) {
      const s = byStart(c.mel), o = byStart(m);
      expect(s.length).toBe(o.length);
      expect(c.mel.lengthTicks).toBe(7680);
      s.forEach((n, i) => { expect(n.startTick).toBe(o[i].startTick); expect(n.durationTicks).toBe(o[i].durationTicks); expect(n.velocity).toBe(o[i].velocity); });
      expect(s.some((n, i) => n.pitch !== o[i].pitch)).toBe(true);
      expect(validateConstraints(m, c.mel, locks).ok).toBe(true);
    }
  });

  it('everything locked + asked to change pitch / add notes: no candidate, a clear reason, nothing loosened', () => {
    const m = seedRef();
    const locks: LockSpec = { ...NO_LOCKS, pitch: 'exact', rhythm: 'exact', duration: 'exact', expression: 'exact' };
    const b = vary({ parent: m, parentId: 'ref', directions: ['higher', 'mutate', 'dance'], amp: 'alien', locks, space: space(), prefs, seed: 1 });
    expect(b.candidates).toEqual([]);
    expect(b.skipped[0].reason).toMatch(/鎖住/);
  });

  it('a no-edit WMF round trip through a garden revision is semantically equal (extension kept)', () => {
    const p = wmf('garden-seed-reference.wild.json');
    const im = importFromProject(p, { melodyTrack: 'lead' });
    if ('error' in im) throw new Error(im.error);
    let g = newGarden('t', { tempoBpm: p.tempoBpm });
    const rev = makeRevision(g, { mel: im.mel, patch: im.patch, op: { kind: 'import', label: '匯入' }, origin: 'import', name: p.title, source: { kind: 'wmf', extensions: p.extensions } });
    g = addRevision(g, rev).garden;
    const out = revisionProject(g, rev, { env: null });
    // same music: notes, patch, tempo, length, the unknown extension
    expect(semanticEqual(out.notes, p.notes)).toBe(true);
    expect(semanticEqual(out.patches, p.patches)).toBe(true);
    expect(out.tempoBpm).toBe(100);
    expect(out.lengthTicks).toBe(7680);
    expect(out.extensions?.['example.fixture.roundtrip']).toEqual(p.extensions?.['example.fixture.roundtrip']);
    expect(parseWild(exportWild(out)).ok).toBe(true);
  });
});

describe('free-pitch fixture (kept unchanged)', () => {
  const raw = text('free-pitch.wild.json');
  it('imports, transposes, inverts and scales with legal curves; the source never changes', () => {
    const p = wmf('free-pitch.wild.json');
    const m = melOf(p, 'lead');
    expect(melErrors(m)).toEqual([]);
    const curved = m.notes.filter((n) => n.pitchCurve);
    expect(curved.length).toBeGreaterThan(0);
    const t = ok(transpose(m, 5)).mel;
    t.notes.forEach((n, i) => expect(n.pitchCurve).toEqual(m.notes[i].pitchCurve));
    const inv = ok(invert(m, 66)).mel;
    inv.notes.forEach((n, i) => { const o = m.notes[i]; expect(n.pitch).toBeCloseTo(132 - o.pitch, 6); n.pitchCurve?.forEach((c, k) => expect(c.semitones).toBe(o.pitchCurve![k].semitones === 0 ? 0 : -o.pitchCurve![k].semitones)); });
    for (const f of [0.5, 1.5, 2]) expect(melErrors(ok(scaleTime(m, f)).mel)).toEqual([]);
    expect(melErrors(ok(retrograde(m)).mel)).toEqual([]);
    expect(transpose(m, 200).ok).toBe(false);
    expect(text('free-pitch.wild.json')).toBe(raw);
  });

  it('a no-edit round trip of the lead keeps notes semantically equal', () => {
    const p = wmf('free-pitch.wild.json');
    const im = importFromProject(p, { melodyTrack: 'lead' });
    if ('error' in im) throw new Error(im.error);
    expect(semanticEqual(im.mel.notes.map((n) => ({ ...n, trackId: 'lead' })), p.notes.filter((n) => n.trackId === 'lead'))).toBe(true);
    // the other voice became the world, unchanged
    expect(im.env?.backing?.notes.length).toBe(p.notes.filter((n) => n.trackId !== 'lead').length);
  });
});

describe('03 rhythm fixture as backing and as a seed', () => {
  const raw = text('rhythm-reference.wild-rhythm.json');
  it('plays as the world drums at its tempo, and one voice becomes a seed with exact onsets', () => {
    const doc = wrf('rhythm-reference.wild-rhythm.json');
    const env = envFromWrf(doc, { fileName: 'rhythm-reference.wild-rhythm.json' });
    expect(env.tempoBpm).toBe(doc.tempoBpm);
    expect(env.groove?.settings.rhythm?.lengthTicks).toBe(doc.lengthTicks);
    const voice = doc.voices.find((v) => doc.hits.some((h) => h.voiceId === v.id && h.velocity > 0))!;
    const r = seedFromWrf(doc, { voiceIds: [voice.id], path: 'same', gate: 'half', center: 64 });
    const ticks = [...new Set(doc.hits.filter((h) => h.voiceId === voice.id && h.velocity > 0).map((h) => h.tick))].sort((a, b) => a - b);
    // onsets within 30 ticks merge (03's rule): every seed onset is a real hit time
    for (const n of r.mel.notes) expect(ticks).toContain(n.startTick);
    expect(r.mel.lengthTicks).toBe(doc.lengthTicks);
    expect(melErrors(r.mel)).toEqual([]);
    // velocity follows the hit (louder hit → louder note)
    const loud = doc.hits.filter((h) => h.voiceId === voice.id).sort((a, b) => b.velocity - a.velocity)[0];
    const quiet = doc.hits.filter((h) => h.voiceId === voice.id && h.velocity > 0).sort((a, b) => a.velocity - b.velocity)[0];
    if (loud.velocity > quiet.velocity) {
      const nl = r.mel.notes.find((n) => n.startTick === loud.tick), nq = r.mel.notes.find((n) => n.startTick === quiet.tick);
      if (nl && nq) expect(nl.velocity).toBeGreaterThanOrEqual(nq.velocity);
    }
    expect(text('rhythm-reference.wild-rhythm.json')).toBe(raw);
  });

  it('the seed and the reference melody compose over the same timeline', () => {
    const m = seedRef();
    const p = compose({ title: 'x', tempoBpm: 100, layers: [{ mel: m, patch: wmf('garden-seed-reference.wild.json').patches[0] }] });
    expect(p.notes.length).toBe(7);
    expect(p.tempoBpm).toBe(100);
  });
});
