import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import Ajv2020 from 'ajv/dist/2020';
import { parseWrf, sameWrf, serializeWrf, validateWrf, WRF_LIMITS, type WrfDoc } from '../src/contracts/wrf';
import { fromWrf, mergeHits, newPattern, newWork, toWrf, workFromWrf, patternOf, addHit, moveHits, snapTick, repeatBar, copyHits, pasteHits } from '../src/model/pattern';
import { applySwing, quantize, swingUnwarp, swingWarp, thicken, thin, shapeDynamics, straightOf, nearestGrid } from '../src/model/sculpt';
import { allStamps, stampInto, STAMP_FAMILIES, grooveStamp } from '../src/model/stamps';
import { midiEvents, readDrumMidi, writeDrumMidi } from '../src/model/midi';
import { endingVersion, familyOf, fillVersion, peakVersion, quietVersion } from '../src/model/family';
import { grooveToPattern, LIBRARY, workFromGroove } from '../src/model/library';
import { kitVoices, PAD_ROLES } from '../src/model/kits';
import type { Hit, Pattern } from '../src/model/types';

const root = resolve(__dirname, '..');
const fixtureText = readFileSync(resolve(root, 'fixtures/rhythm-reference.wild-rhythm.json'), 'utf8');
const fixture = JSON.parse(fixtureText) as WrfDoc;
const schema = JSON.parse(readFileSync(resolve(root, 'contracts/wrf-rhythm-v0.1.schema.json'), 'utf8'));

const pat = (hits: Array<[string, number, number]>, bars = 1): Pattern => ({ ...newPattern('t', bars), hits: hits.map(([v, t, vel], i) => ({ id: `h${i}`, voiceId: v, tick: t, velocity: vel })) });

describe('WRF v0.1 contract', () => {
  it('the shared fixture validates (hand validator and JSON schema agree)', () => {
    const r = parseWrf(fixtureText);
    expect(r.ok).toBe(true);
    const ajv = new Ajv2020({ strict: false });
    expect(ajv.validate(schema, fixture)).toBe(true);
    if (r.ok) { expect(r.doc.hits).toHaveLength(13); expect(r.doc.voices).toHaveLength(3); }
  });

  it('fixture → work → WRF is semantically the same: 13 hits, 3 voices, off-grid ticks, tail silence, unknown extension', () => {
    const { work, notes } = workFromWrf(fixture, 'rhythm-reference.wild-rhythm.json');
    expect(notes).toEqual([]);
    const back = toWrf(work, patternOf(work));
    const cmp = sameWrf(fixture, back);
    expect(cmp.diffs).toEqual([]);
    expect(back.extensions).toEqual({ 'test.reference': { preserveMe: ['raw', 7] } });
    expect(back.hits.map((h) => h.tick)).toContain(978);
    expect(back.lengthTicks).toBe(7680);
    // canonical: sorted by (tick, id), stable text
    expect(back.hits[0].id).toBe('h1'.localeCompare('k1') < 0 ? 'h1' : 'k1');
    expect(parseWrf(serializeWrf(back)).ok).toBe(true);
  });

  it('refuses broken files with a reason and never throws', () => {
    const bad: Array<[string, unknown]> = [
      ['not json', '{'],
      ['unknown version', { ...fixture, version: '0.2.0' }],
      ['unknown kind', { ...fixture, kind: 'melody' }],
      ['extra top field', { ...fixture, swing: 0.3 }],
      ['tick past end', { ...fixture, hits: [...fixture.hits, { id: 'x', voiceId: 'k', tick: 7680, velocity: 0.5 }] }],
      ['bad reference', { ...fixture, hits: [{ id: 'x', voiceId: 'nope', tick: 0, velocity: 0.5 }] }],
      ['duplicate hit id', { ...fixture, hits: [...fixture.hits, { ...fixture.hits[0] }] }],
      ['duplicate voice id', { ...fixture, voices: [...fixture.voices, { ...fixture.voices[0] }] }],
      ['length not whole bars', { ...fixture, lengthTicks: 5000 }],
      ['tempo out of range', { ...fixture, tempoBpm: 500 }],
      ['bad role', { ...fixture, voices: [{ id: 'k', name: 'Kick', role: 'bass-drum', gain: 0.8 }] }],
      ['too many voices', { ...fixture, voices: Array.from({ length: 65 }, (_, i) => ({ id: `v${i}`, name: 'v', role: 'kick', gain: 1 })), hits: [] }],
      ['velocity > 1', { ...fixture, hits: [{ id: 'x', voiceId: 'k', tick: 0, velocity: 1.2 }] }],
    ];
    for (const [why, v] of bad) {
      const r = typeof v === 'string' ? parseWrf(v) : validateWrf(v);
      expect(r.ok, why).toBe(false);
      if (!r.ok) expect(r.errors.length, why).toBeGreaterThan(0);
    }
    expect(WRF_LIMITS.hits).toBe(10000);
  });

  it('empty hits, same-role voices and simultaneous same-time hits import without de-duplication', () => {
    const doc: WrfDoc = { ...fixture, id: 'e', voices: [{ id: 'a', name: 'Kick A', role: 'kick', gain: 1 }, { id: 'b', name: 'Kick B', role: 'kick', gain: 0.5 }], hits: [{ id: '1', voiceId: 'a', tick: 0, velocity: 1 }, { id: '2', voiceId: 'b', tick: 0, velocity: 1 }, { id: '3', voiceId: 'a', tick: 0, velocity: 0.4 }] };
    expect(validateWrf(doc).ok).toBe(true);
    const { work } = workFromWrf(doc);
    expect(patternOf(work).hits).toHaveLength(3);
    expect(sameWrf(doc, toWrf(work, patternOf(work))).diffs).toEqual([]);
    const empty = { ...fixture, hits: [] };
    const r = validateWrf(empty);
    expect(r.ok).toBe(true);
    const w2 = workFromWrf(empty as WrfDoc).work;
    expect(toWrf(w2, patternOf(w2)).voices).toHaveLength(3);
  });

  it('muted hits travel as velocity 0 and come back muted with their level', () => {
    const w = newWork();
    const p = { ...patternOf(w), hits: [{ id: 'a', voiceId: 'p-kick', tick: 0, velocity: 0.8, muted: true }] as Hit[] };
    const doc = toWrf(w, p);
    expect(doc.hits[0].velocity).toBe(0);
    const back = fromWrf(doc, kitVoices('paper')).pattern;
    expect(back.hits[0]).toMatchObject({ muted: true, velocity: 0.8 });
  });

  it('a foreign sound hint falls back to the local role sound and keeps the extension', () => {
    const doc: WrfDoc = { ...fixture, voices: [{ id: 'k', name: 'Kick', role: 'kick', gain: 0.8, extensions: { 'codex.kit': { sample: 'x' } } }], hits: [{ id: 'k1', voiceId: 'k', tick: 0, velocity: 1 }] };
    const { work, notes } = workFromWrf(doc);
    expect(notes.join()).toMatch(/本地音色/);
    expect(work.voices.find((v) => v.id === 'k')?.sound).toBe('kick');
    expect(toWrf(work, patternOf(work)).voices[0].extensions).toEqual({ 'codex.kit': { sample: 'x' } });
  });
});

describe('pattern editing', () => {
  it('snapping is only for edits: a grid change alone changes nothing', () => {
    const p = pat([['k', 533, 0.5]]);
    expect(snapTick(533, '16')).toBe(480);
    expect(snapTick(533, 'free')).toBe(533);
    expect(p.hits[0].tick).toBe(533);
  });
  it('merge never stacks the same voice at the same moment (the louder wins)', () => {
    const out = mergeHits([{ id: 'a', voiceId: 'k', tick: 0, velocity: 0.5 }], [{ id: 'b', voiceId: 'k', tick: 6, velocity: 0.9 }, { id: 'c', voiceId: 's', tick: 0, velocity: 0.5 }]);
    expect(out).toHaveLength(2);
    expect(out.find((h) => h.voiceId === 'k')).toMatchObject({ id: 'a', velocity: 0.9 });
  });
  it('move clamps inside the pattern; repeat bar copies; paste drops what falls off the end', () => {
    let p = pat([['k', 100, 0.5], ['s', 3800, 0.5]], 2);
    p = moveHits(p, new Set(['h1']), 5000, 0, ['k', 's']);
    expect(p.hits.find((h) => h.id === 'h1')!.tick).toBe(7679);
    const r = repeatBar(pat([['k', 0, 0.9], ['k', 1920, 0.7]], 2), 0);
    expect(r.hits.map((h) => h.tick)).toEqual([0, 1920, 3840, 5760]);
    const c = copyHits(r, new Set(r.hits.slice(0, 2).map((h) => h.id)))!;
    const pasted = pasteHits(r, c, 6720);
    expect(pasted.dropped).toBe(1);
  });
  it('addHit merges with an existing hit at the same place', () => {
    const p = pat([['k', 0, 0.5]]);
    expect(addHit(p, 'k', 4, 0.3).p.hits).toHaveLength(1);
  });
});

describe('groove sculptor', () => {
  const played = pat([['k', 13, 0.9], ['h', 252, 0.5], ['s', 975, 0.8], ['h', 701, 0.4], ['k', 1450, 0.6], ['s', 2903, 0.7]]);
  it('0% quantize = the original, 100% = exactly on the grid, and both come from the same source', () => {
    expect(quantize(played, 240, 0).p).toBe(played);
    const q = quantize(played, 240, 1).p;
    expect(q.hits.every((h) => h.tick % 240 === 0)).toBe(true);
    const half = quantize(played, 240, 0.5).p;
    expect(half.hits.find((h) => h.id === 'h2')!.tick).toBe(Math.round(975 + (960 - 975) * 0.5));
    // recomputing from the source never drifts
    expect(quantize(played, 240, 0.5).p.hits).toEqual(half.hits);
  });
  it('ties go to the earlier grid point; the pattern end wraps to the next downbeat', () => {
    expect(nearestGrid(120, 240)).toBe(0);
    const end = quantize(pat([['k', 3830, 0.5]]), 240, 1).p;
    expect(end.hits[0].tick).toBe(0);
    const clamp = quantize(pat([['k', 3830, 0.5]]), 240, 1, {}, 'clamp').p;
    expect(clamp.hits[0].tick).toBe(3839);
  });
  it('swing warp is invertible and never applies twice', () => {
    for (const x of [0, 100, 240, 300, 479, 480, 777, 3839]) expect(Math.abs(swingUnwarp(swingWarp(x, 240, 0.66), 240, 0.66) - x)).toBeLessThan(1e-9);
    const straight = pat([['h', 0, 0.5], ['h', 240, 0.5], ['h', 480, 0.5], ['h', 720, 0.5]]);
    const once = applySwing(straight, 240, 0.66);
    const twice = applySwing(once, 240, 0.66);
    expect(once.hits.map((h) => h.tick)).toEqual([0, 317, 480, 797]);
    expect(twice.hits.map((h) => h.tick)).toEqual(once.hits.map((h) => h.tick));
    expect(applySwing(once, 240, 0.5).hits.map((h) => h.tick)).toEqual([0, 240, 480, 720]);
    expect(straightOf(once.hits[1])).toBeCloseTo(240, 0);
  });
  it('swing touches only the chosen voices; locked hits never move', () => {
    const p = pat([['h', 240, 0.5], ['s', 240, 0.5]]);
    const r = applySwing(p, 240, 0.7, { lockedVoices: new Set(['s']) });
    expect(r.hits.find((h) => h.voiceId === 's')!.tick).toBe(240);
    expect(r.hits.find((h) => h.voiceId === 'h')!.tick).not.toBe(240);
  });
  it('quantize keeps the swing feel (works in straight time)', () => {
    const sw = applySwing(pat([['h', 0, 0.5], ['h', 250, 0.5]]), 240, 0.66);
    const q = quantize(sw, 240, 1).p;
    expect(q.hits.map((h) => h.tick)).toEqual([0, 317]);
  });
  it('thin keeps the kick/snare backbone; thicken adds hits with a job and never doubles a spot', () => {
    const voices = kitVoices('paper');
    const p = pat([['p-kick', 0, 0.9], ['p-snare', 960, 0.9], ['p-closed-hat', 480, 0.4], ['p-closed-hat', 1440, 0.3], ['p-snare', 1200, 0.2], ['p-kick', 1920, 0.8], ['p-snare', 2880, 0.9]]);
    const t = thin(p, voices, 1).p;
    expect(t.hits.map((h) => h.voiceId).sort()).toEqual(['p-kick', 'p-kick', 'p-snare', 'p-snare']);
    const th = thicken(p, voices, 1).p;
    expect(th.hits.length).toBeGreaterThan(p.hits.length);
    for (const h of th.hits) expect(th.hits.filter((x) => x.voiceId === h.voiceId && Math.abs(x.tick - h.tick) < 16)).toHaveLength(1);
    const g = shapeDynamics(p, voices, 'ghost');
    expect(g.hits.find((h) => h.tick === 1200)!.velocity).toBeLessThanOrEqual(0.22);
    expect(g.hits.find((h) => h.tick === 960)!.velocity).toBe(0.9);
  });
});

describe('stamps', () => {
  const voices = kitVoices('paper');
  it('at least 24 functional stamps in all 10 families, with real provenance', () => {
    const all = allStamps();
    expect(all.length).toBeGreaterThanOrEqual(24);
    for (const f of STAMP_FAMILIES) expect(all.some((s) => s.family === f.id), f.id).toBe(true);
    const derived = all.filter((s) => s.source.kind === 'groove');
    expect(derived.length).toBeGreaterThanOrEqual(8);
    for (const s of all) if (!s.rest) expect(s.hits.length, s.id).toBeGreaterThan(0);
    expect(new Set(all.map((s) => s.id)).size).toBe(all.length);
  });
  it('overlay never doubles a voice at the same moment; replace only clears the stamp voices in its span', () => {
    const walk = allStamps().find((s) => s.id === 'step-walk')!;
    const base = pat([['p-kick', 0, 0.5], ['p-closed-hat', 0, 0.5], ['p-snare', 4800, 0.6]], 2);
    const ov = stampInto(base, voices, walk, 0, 'overlay');
    expect(ov.p.hits.filter((h) => h.voiceId === 'p-kick' && h.tick === 0)).toHaveLength(1);
    expect(ov.merged).toBe(1);
    const rp = stampInto(base, voices, walk, 0, 'replace', ['snare']);
    expect(rp.p.hits.some((h) => h.voiceId === 'p-closed-hat')).toBe(true);
    expect(rp.p.hits.filter((h) => h.voiceId === 'p-kick')).toHaveLength(1);
    expect(rp.p.hits.find((h) => h.tick === 4800)).toBeTruthy();
  });
  it('留白 mutes (keeps) the hits of its roles; stamps past the end are cut and counted', () => {
    const rest = allStamps().find((s) => s.id === 'rest-cymbals')!;
    const base = pat([['p-kick', 0, 0.5], ['p-closed-hat', 480, 0.5]]);
    const r = stampInto(base, voices, rest, 0, 'overlay');
    expect(r.p.hits).toHaveLength(2);
    expect(r.p.hits.find((h) => h.voiceId === 'p-closed-hat')!.muted).toBe(true);
    const sync = allStamps().find((s) => s.id === 'sync-rim')!;
    expect(stampInto(pat([], 1), voices, sync, 0, 'overlay').cut).toBeGreaterThan(0);
  });
  it('any library groove bar is a stamp', () => {
    const s = grooveStamp('l1-hand-circle', 0, 1)!;
    expect(s.hits.length).toBeGreaterThan(5);
    expect(s.source.kind).toBe('groove');
  });
});

describe('library grooves become editable patterns', () => {
  it('every library groove materializes with its exact sounds', () => {
    for (const g of LIBRARY) {
      const r = grooveToPattern(g, 0, kitVoices('paper'), true);
      expect(r.pattern.hits.length, g.id).toBeGreaterThan(0);
      expect(r.pattern.lengthTicks).toBe(g.bars * 3840);
      for (const h of r.pattern.hits) expect(r.voices.some((v) => v.id === h.voiceId), g.id).toBe(true);
    }
  });
  it('a work from a groove keeps its tempo and source', () => {
    const { work } = workFromGroove('funk');
    expect(work.tempoBpm).toBe(102);
    expect(patternOf(work).source).toMatchObject({ kind: 'groove', grooveId: 'funk' });
  });
});

describe('percussion MIDI', () => {
  it('channel 10, GM keys, exact ticks, velocity 1–127, no note for silent hits, ends at the pattern end', () => {
    const w = workFromWrf(fixture).work;
    const p = { ...patternOf(w), hits: [...patternOf(w).hits, { id: 'm', voiceId: 'k', tick: 100, velocity: 0.5, muted: true }] };
    const bytes = writeDrumMidi(p, w.voices, 100, 'ref');
    const r = readDrumMidi(bytes);
    expect(r.ppq).toBe(960);
    expect(r.tempoUs).toBe(600000);
    expect(r.notes).toHaveLength(13);
    expect(r.notes.every((n) => n.ch === 9)).toBe(true);
    expect(r.notes.find((n) => n.tick === 978)).toMatchObject({ key: 38, vel: Math.round(0.82 * 127) });
    expect(r.notes.filter((n) => n.key === 42)).toHaveLength(4);
    expect(r.endTick).toBe(7680);
    expect(midiEvents(p, w.voices).filter((e) => e.on && e.tick === 100)).toHaveLength(0);
  });
});

describe('pattern family', () => {
  const { work } = workFromGroove('funk');
  const p = patternOf(work);
  it('原版 → 安靜 / 高潮 / 過門 / 結尾: different, linked, the original untouched', () => {
    const before = JSON.stringify(p);
    const q = quietVersion(p, work.voices), k = peakVersion(p, work.voices), f = fillVersion(p, work.voices), e = endingVersion(p, work.voices);
    expect(JSON.stringify(p)).toBe(before);
    expect(q.hits.length).toBeLessThan(p.hits.length);
    expect(k.hits.length).toBeGreaterThan(p.hits.length);
    const avg = (x: Pattern) => x.hits.reduce((s, h) => s + h.velocity, 0) / x.hits.length;
    expect(avg(q)).toBeLessThan(avg(p));
    for (const v of [q, k, f, e]) { expect(v.parentId).toBe(p.id); expect(v.lineage?.from).toBe(p.id); }
    expect(familyOf([p, q, k, f, e], k.id).map((x) => x.id)).toEqual([p.id, q.id, k.id, f.id, e.id]);
  });
  it('pads cover all 16 roles', () => { expect(new Set(PAD_ROLES).size).toBe(16); });
});
