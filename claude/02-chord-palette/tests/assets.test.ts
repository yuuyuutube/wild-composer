import { describe as d, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import { exportWild } from '@core/storage/wmf';
import { refTrackIds } from '@core/harmony/model';
import { harmonyOnly, regionsOf } from '../src/app/ops';
import { describe, freePitch, freePitchHarmony, originals, performanceSet, reference, story, voicingSet } from '../src/eval/assets';

const schema = JSON.parse(readFileSync(resolve(__dirname, '../../../docs/wild-composer-kit/contracts/wmf-melody-v0.1.schema.json'), 'utf8'));
const validate = new Ajv2020({ strict: false }).compile(schema);
const sig = (p: ReturnType<typeof story>) => regionsOf(p).map((r) => `${r.bass}|${r.upper.join(',')}`).join(' ');

d('evaluation assets', () => {
  it('three stories keep the reference melody exactly and differ in harmony only', () => {
    const ref = reference();
    const s = (['clear', 'tender', 'unresolved'] as const).map((k) => story(k));
    for (const p of s) {
      expect(p.notes.filter((n) => refTrackIds(p).includes(n.trackId))).toEqual(ref.notes);
      expect(p.tempoBpm).toBe(96); expect(p.lengthTicks).toBe(7680);
      expect(validate(JSON.parse(exportWild(p)))).toBe(true);
      expect(validate(JSON.parse(exportWild(harmonyOnly(p)!)))).toBe(true);
    }
    expect(new Set(s.map(sig)).size).toBe(3);
    if (process.env.SHOW) for (const p of s) console.log(p.title, JSON.stringify(describe(p).regions.map((r) => [r.swatch, r.root, r.upper, r.bass])));
  });
  it('voicing set: close/open share pitch classes, bass differs only in the bass', () => {
    const v = voicingSet();
    const rc = regionsOf(v.close), ro = regionsOf(v.open), rb = regionsOf(v.bass);
    for (let i = 0; i < 2; i++) {
      const pcs = (a: number[]) => [...new Set(a.map((x) => ((x % 12) + 12) % 12))].sort();
      expect(pcs(ro[i].upper)).toEqual(pcs(rc[i].upper));
      expect(ro[i].upper).not.toEqual(rc[i].upper);
      expect(rb[i].upper).toEqual(rc[i].upper);
      expect(rb[i].bass).not.toEqual(rc[i].bass);
    }
    if (process.env.SHOW) for (const [k, p] of Object.entries(v)) console.log(k, JSON.stringify(regionsOf(p).map((r) => [r.upper, r.bass])));
  });
  it('performance set: same pitches, different events', () => {
    const p = performanceSet();
    const pitches = (q: typeof p.held) => regionsOf(q).map((r) => r.upper.join(',') + '|' + r.bass).join(' ');
    expect(pitches(p.flow)).toBe(pitches(p.held));
    expect(pitches(p.groove)).toBe(pitches(p.held));
    const ev = (q: typeof p.held) => q.notes.map((n) => `${n.startTick}:${n.durationTicks}:${n.velocity}`).sort().join();
    expect(new Set([ev(p.held), ev(p.flow), ev(p.groove)]).size).toBe(3);
  });
  it('free pitch: original notes untouched, harmony may sit between semitones', () => {
    const src = freePitch();
    const p = freePitchHarmony();
    for (const n of src.notes) expect(p.notes.find((x) => x.id === n.id)).toEqual(n);
    expect(p.assistance).toEqual(src.assistance);
    expect(validate(JSON.parse(exportWild(p)))).toBe(true);
    if (process.env.SHOW) console.log(JSON.stringify(regionsOf(p).map((r) => [r.swatch.name, r.root, r.upper, r.bass])));
  });
  it('originals are valid and have rests / extensions', () => {
    const o = originals();
    expect(o.length).toBe(2);
    for (const x of o) expect(validate(JSON.parse(exportWild(x.project)))).toBe(true);
    expect(regionsOf(o[0].project).some((r) => !r.upper.length)).toBe(true);
    expect(regionsOf(o[1].project).some((r) => r.source?.kind === 'mix')).toBe(true);
    if (process.env.SHOW) for (const x of o) console.log(x.name, JSON.stringify(regionsOf(x.project).map((r) => [r.swatch.name, r.root, r.upper, r.bass])));
  });
});
