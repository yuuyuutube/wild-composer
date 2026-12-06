import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import Ajv2020 from 'ajv/dist/2020';
import { parseWrf, sameWrf, serializeWrf, type WrfDoc } from '../src/contracts/wrf';
import { rhythmFromWrf, wrfFromGroove, wrfOfRhythm, ROLE_SOUND, SOUND_ROLE } from '@core/storage/wrfBridge';
import { readRhythmText, grooveWrfText, rhythmFileName } from '@core/storage/rhythmLink';
import { expandSettings, GROOVES, DEFAULT_GROOVE, type GrooveSettings } from '@core/domain/grooves';
import { parseWild, exportWild } from '@core/storage/wmf';
import { EXT as CORE_EXT, type Project } from '@core/domain/types';
import { makeBackup, readBackup, accompanimentFrom, BACKUP_FORMAT } from '../src/model/io';
import { workFromWrf, toWrf, patternOf } from '../src/model/pattern';
import { startOptions, skeletonOptions, layerOptions, compareOptions, WIZ_TEXT } from '../src/wizard/flow';
import { workFromGroove } from '../src/model/library';
import { endingVersion } from '../src/model/family';
import { commitPass } from '../src/model/record';
import { WIZARD_STEPS, BAR } from '../src/model/types';

const root = resolve(__dirname, '..');
const fixtureText = readFileSync(resolve(root, 'fixtures/rhythm-reference.wild-rhythm.json'), 'utf8');
const fixture = JSON.parse(fixtureText) as WrfDoc;
const core = resolve(root, '../01-melody-paint');
const wmfSchema = JSON.parse(readFileSync(resolve(core, 'src/contracts/wmf-melody-v0.1.schema.json'), 'utf8'));

describe('WRF ⇄ the shared drum engine (01 / 02 / 04 adapters)', () => {
  it('every WRF role has an audible local fallback, and every core sound maps back to a role', () => {
    for (const r of Object.keys(ROLE_SOUND)) expect(SOUND_ROLE[ROLE_SOUND[r as keyof typeof ROLE_SOUND]]).toBe(r);
  });
  it('the fixture becomes a custom rhythm the engine plays exactly: 13 hits, times kept, gain × velocity, nothing re-quantized', () => {
    const r = rhythmFromWrf(fixture, 'test');
    expect(r.lengthTicks).toBe(7680);
    expect(r.hits).toHaveLength(13);
    expect(r.hits.map((h) => h.tick)).toEqual([...fixture.hits].map((h) => h.tick).sort((a, b) => a - b));
    const s1 = r.hits.find((h) => h.tick === 978)!;
    expect(s1.voice).toBe('snare');
    expect(s1.vel).toBeCloseTo(0.82 * 0.7, 6);
    // the engine expands it untouched (no swing / density / dynamics applied on top)
    const exp = expandSettings({ ...DEFAULT_GROOVE, swing: 0.7, density: 0.3, dynamics: 1, rhythm: r });
    expect(exp?.hits).toEqual(r.hits);
    expect(exp?.lengthTicks).toBe(7680);
  });
  it('a custom rhythm gives its own WRF back semantically unchanged (unknown extensions preserved)', () => {
    const r = rhythmFromWrf(fixture);
    const back = wrfFromGroove({ ...DEFAULT_GROOVE, rhythm: r }, 100, 'x');
    expect(back).not.toBeNull();
    expect(sameWrf(back!, fixture).diffs).toEqual([]);
    expect(back!.extensions?.['test.reference']).toEqual({ preserveMe: ['raw', 7] });
    expect(wrfOfRhythm(r)).not.toBeNull();
  });
  it('every library groove exports as a valid WRF whose hits are what the engine plays', () => {
    for (const g of GROOVES) {
      const s: GrooveSettings = { preset: g.id, variant: 0, swing: null, density: 1, dynamics: 0.5 };
      const doc = wrfFromGroove(s, g.suggestedBpm, `g-${g.id}`, g.name);
      expect(doc, g.id).not.toBeNull();
      const v = parseWrf(serializeWrf(doc!));
      expect(v.ok, g.id).toBe(true);
      const played = expandSettings(s)!.hits.filter((h) => h.vel > 0).length;
      expect(doc!.hits.filter((h) => h.velocity > 0).length, g.id).toBe(played);
    }
  });
  it('readRhythmText: accepts the fixture, refuses WMF / broken files with a clear message', () => {
    const ok = readRhythmText(fixtureText, 'ref.wild-rhythm.json', 100);
    expect(ok.ok).toBe(true);
    const wmf = readRhythmText(JSON.stringify({ format: 'wild-music', version: '0.1.0' }), 'a.wild.json');
    expect(wmf.ok).toBe(false);
    const broken = readRhythmText('{"format":"wild-rhythm"', 'b.json');
    expect(broken.ok).toBe(false);
    if (!broken.ok) expect(broken.errors.join('')).toMatch(/./);
  });
  it('a tempo mismatch is reported, never silently time-stretched', () => {
    const r = readRhythmText(fixtureText, 'ref.wild-rhythm.json', 120);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.notes.join('')).toMatch(/100/);
      expect(r.rhythm.hits.map((h) => h.tick)).toEqual(rhythmFromWrf(fixture).hits.map((h) => h.tick));
    }
  });
  it('grooveWrfText / rhythmFileName make safe .wild-rhythm.json names', () => {
    expect(rhythmFileName('a/b:c')).toBe('a_b_c.wild-rhythm.json');
    const t = grooveWrfText({ preset: 'funk', variant: 0, swing: null, density: 1, dynamics: 0.5 }, 102, '我的歌');
    expect(t?.name).toMatch(/\.wild-rhythm\.json$/);
    expect(parseWrf(t!.text).ok).toBe(true);
  });
});

describe('the rhythm travels inside WMF only as a namespaced extension (WMF v0.1 unchanged)', () => {
  const base: Project = parseWild(readFileSync(resolve(core, 'src/contracts/melody-reference.wild.json'), 'utf8')).project!;
  it('a WMF work carrying a custom rhythm still validates against the untouched WMF schema and round-trips', () => {
    const r = rhythmFromWrf(fixture);
    const own = (base.extensions?.[CORE_EXT] as Record<string, unknown>) ?? {};
    const p: Project = { ...base, extensions: { ...(base.extensions ?? {}), [CORE_EXT]: { ...own, groove: { ...DEFAULT_GROOVE, on: true, volume: 0.6, version: 1, rhythm: r } } } };
    const text = exportWild(p);
    const ajv = new Ajv2020({ strict: false });
    expect(ajv.validate(wmfSchema, JSON.parse(text))).toBe(true);
    const back = parseWild(text);
    expect(back.ok).toBe(true);
    const acc = accompanimentFrom(back.project!, { tool: 'file' as const, fileName: 'x.wild.json' });
    expect(acc.groove?.rhythm?.hits).toHaveLength(13);
    expect(acc.wmf.notes).toEqual(base.notes);
  });
});

describe('native backup', () => {
  it('backup → restore keeps every pattern, raw takes, voices, accompaniment and the Wizard state', () => {
    const { work } = workFromWrf(fixture, 'ref.wild-rhythm.json');
    const p = patternOf(work);
    const pass = { key: '0:0', index: 0, voiceIds: [p.hits[0].voiceId], hits: [{ id: 'r1', voiceId: p.hits[0].voiceId, tick: 1013, velocity: 0.6 }] };
    const { p: p2 } = commitPass(p, pass, '第 1 次錄音', null, 0);
    const w2 = { ...work, patterns: [p2, endingVersion(p2, work.voices)], wizard: { step: 'compare' as const, chosen: ['k'], start: null } };
    const text = makeBackup(w2);
    expect(JSON.parse(text).format).toBe(BACKUP_FORMAT);
    const r = readBackup(text);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.work.patterns).toHaveLength(2);
    expect(r.work.patterns[0].takes).toHaveLength(1);
    expect(r.work.patterns[0].hits.some((h) => h.raw === 1013 || h.tick === 1013)).toBe(true);
    expect(r.work.wizard?.step).toBe('compare');
    expect(sameWrf(toWrf(r.work, r.work.patterns[0]), toWrf(w2, p2)).diffs).toEqual([]);
  });
  it('a broken or foreign backup is refused', () => {
    expect(readBackup('nope').ok).toBe(false);
    expect(readBackup(JSON.stringify({ format: 'x', version: 1 })).ok).toBe(false);
    const { work } = workFromWrf(fixture);
    const bad = JSON.parse(makeBackup(work));
    bad.work.patterns[0].hits[0].tick = 999999;
    expect(readBackup(JSON.stringify(bad)).ok).toBe(false);
  });
});

describe('Wizard flow', () => {
  it('has seven steps, each with words', () => {
    expect(WIZARD_STEPS).toHaveLength(7);
    for (const s of WIZARD_STEPS) expect(WIZ_TEXT[s].say.length).toBeGreaterThan(4);
  });
  it('start options without music: grooves + blank; every option has a real pattern', () => {
    const { work } = workFromGroove('funk');
    const o = startOptions({ ...work, accompaniment: null });
    expect(o.at(-1)?.id).toBe('blank');
    expect(o.filter((x) => x.id.startsWith('g:')).length).toBe(4);
    for (const x of o.filter((x) => x.id !== 'blank')) expect(x.pattern.hits.length).toBeGreaterThan(0);
  });
  it('skeletons replace only kick/snare-ish voices and fill the whole pattern; layers only add', () => {
    const { work } = workFromGroove('funk');
    const p = { ...patternOf(work), lengthTicks: 2 * BAR, hits: patternOf(work).hits.filter((h) => h.tick < BAR) };
    const hat = (q: typeof p) => q.hits.filter((h) => work.voices.find((v) => v.id === h.voiceId)?.role === 'closed-hat').length;
    for (const o of skeletonOptions(work, p)) {
      expect(hat(o.pattern), o.id).toBe(hat(p));
      expect(o.pattern.hits.some((h) => h.tick >= BAR), o.id).toBe(true);
    }
    for (const o of layerOptions(work, p)) expect(o.pattern.hits.length, o.id).toBeGreaterThanOrEqual(p.hits.length);
  });
  it('compare options: 「我原本的」 is untouched and the others differ', () => {
    const { work } = workFromGroove('funk');
    const p = patternOf(work);
    const o = compareOptions(work, p);
    expect(o[0].pattern).toBe(p);
    const sig = (q: typeof p) => q.hits.map((h) => `${h.voiceId}@${h.tick}:${h.velocity.toFixed(2)}`).join();
    expect(new Set(o.map((x) => sig(x.pattern))).size).toBe(o.length);
  });
});

describe('family: ending', () => {
  it('the ending carries the groove to beat 3 of the last bar, then lands once (kick + crash) and rests', () => {
    const { work } = workFromGroove('funk');
    const p = patternOf(work);
    const e = endingVersion(p, work.voices);
    const last = p.lengthTicks - BAR;
    const stop = last + BAR / 2;
    expect(e.hits.every((h) => h.tick <= stop)).toBe(true);
    const roles = e.hits.filter((h) => h.tick === stop).map((h) => work.voices.find((v) => v.id === h.voiceId)?.role).sort();
    expect(roles).toEqual(['crash', 'kick']);
    expect(e.hits.filter((h) => h.tick < stop).length).toBeGreaterThan(2);
    expect(e.parentId).toBe(p.id);
  });
});

describe('fixture files (shared with the other track)', () => {
  const dir = (d: string) => resolve(root, 'fixtures', d);
  const files = (d: string) => readdirSync(dir(d)).filter((f) => f.endsWith('.json'));
  it('every extra fixture is valid, schema-valid and round-trips unchanged', () => {
    const ajv = new Ajv2020({ strict: false });
    const schema = JSON.parse(readFileSync(resolve(root, 'contracts/wrf-rhythm-v0.1.schema.json'), 'utf8'));
    expect(files('extra').length).toBeGreaterThanOrEqual(2);
    for (const f of files('extra')) {
      const text = readFileSync(resolve(dir('extra'), f), 'utf8');
      const r = parseWrf(text);
      expect(r.ok, f).toBe(true);
      expect(ajv.validate(schema, JSON.parse(text)), f).toBe(true);
      if (r.ok) {
        const { work } = workFromWrf(r.doc, f);
        expect(sameWrf(toWrf(work, patternOf(work)), r.doc).diffs, f).toEqual([]);
      }
    }
  });
  it('every malformed fixture is refused by the validator AND the JSON schema', () => {
    const ajv = new Ajv2020({ strict: false });
    const schema = JSON.parse(readFileSync(resolve(root, 'contracts/wrf-rhythm-v0.1.schema.json'), 'utf8'));
    expect(files('malformed').length).toBeGreaterThanOrEqual(10);
    for (const f of files('malformed')) {
      const text = readFileSync(resolve(dir('malformed'), f), 'utf8');
      expect(parseWrf(text).ok, f).toBe(false);
      let json: unknown = null;
      try { json = JSON.parse(text); } catch { continue; }
      // the schema cannot see references, uniqueness or tick < lengthTicks: those are the validator's job
      if (!/unknown-voice|duplicate|tick-out-of-range/.test(f)) expect(ajv.validate(schema, json), f).toBe(false);
    }
  });
});
