import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { recipeOf, TIMBRES } from '@core/audio/patches';
import { fromPatch, readInstrument, safeInstrument, toPatch, writeInstrument, FX } from '@kit/instrument';
import { DEMOS, demoNotes, ENVELOPES, FAMILIES, SOUND_IDS, soundById, specimenById, SPECIMENS } from '@sound/library';
import { TRIMS } from '@sound/library/trims';

const MACROS = ['soft', 'warm', 'smooth', 'thick', 'bright', 'long', 'move', 'sway', 'weight', 'pure', 'far'], ROLES = ['lead', 'harmony', 'bass', 'pad', 'rhythm', 'answer', 'deco', 'fx'];

describe('the shelf', () => {
  it('has all sixty sounds, once each, in the public order', () => {
    expect(SPECIMENS.map((s) => [s.id, s.family, s.inst.name])).toEqual(SOUND_IDS.map((x) => [...x]));
    expect(SPECIMENS).toHaveLength(60); expect(new Set(SPECIMENS.map((s) => s.id)).size).toBe(60);
    for (const s of SPECIMENS) { expect(s.inst.id).toBe(s.id); expect(s.inst.family).toBe(s.family); expect(soundById(s.id)).toBe(s.inst); expect(specimenById(s.id)).toBe(s); }
    expect(soundById('nothing')).toBeNull();
  });
  it('covers thirteen classic and fifteen material families; every material has its own skin; eight basses', () => {
    const of = (k: string) => FAMILIES.filter((f) => f.kind === k); expect([of('classic').length, of('material').length]).toEqual([13, 15]); expect(new Set(of('material').map((f) => f.skin)).size).toBe(15);
    for (const f of FAMILIES) { expect(SPECIMENS.some((s) => s.family === f.id), f.id).toBe(true); expect(f.about).toMatch(/分類|分的類/); }
    for (const s of SPECIMENS) expect(FAMILIES.some((f) => f.id === s.family), s.id).toBe(true);
    expect(SPECIMENS.filter((s) => s.family === 'bass')).toHaveLength(8);
  });
});
describe('every sound', () => {
  it.each(SPECIMENS.map((s) => [s.id, s] as const))('%s is complete, safe and portable', (_id, s) => {
    const i = s.inst, p = i.play;
    for (const t of [s.made, i.feel, i.use, i.license]) expect(t.length).toBeGreaterThan(5);
    expect(s.made).toMatch(/合成|雜訊|波|共振/); expect(i.tags.length).toBeGreaterThanOrEqual(3); expect(i.assets).toEqual([]); expect(i.createdAt).toBe(0);
    expect(i.roles.length).toBeGreaterThan(0); for (const r of i.roles) expect(ROLES).toContain(r);
    expect(s.knobs.length).toBeGreaterThanOrEqual(3); for (const k of s.knobs) expect(MACROS.includes(k) || FX.some((f) => f.kind === k), k).toBe(true);
    expect(p.range[0]).toBeLessThanOrEqual(p.sweet[0]); expect(p.sweet[1]).toBeLessThanOrEqual(p.range[1]); expect(p.sweet[1] - p.sweet[0]).toBeGreaterThanOrEqual(12);
    const ns = demoNotes(s.demo.phrase, s.demo.pitch); for (const n of ns) { expect(n.p).toBeGreaterThanOrEqual(p.range[0]); expect(n.p).toBeLessThanOrEqual(p.range[1]); }
    // nothing the safety limits would change, and nothing lost through a file or a WMF patch
    expect(safeInstrument(i)).toEqual(i); const r = readInstrument(writeInstrument(i)); expect(r.ok && r.inst).toEqual(i); expect(r.ok && r.warnings).toEqual([]);
    const { patch } = toPatch(i); expect(recipeOf(patch)?.layers.length).toBeGreaterThan(0); expect(fromPatch(patch)).toEqual(i); expect(patch.portable.partials.length).toBeGreaterThan(0);
    expect(TRIMS[s.id]).toBe(i.trim); expect(Math.abs(i.trim)).toBeLessThanOrEqual(18);
  });
  it('always has a layer that sounds, however soft or hard it is touched', () => { for (const { id, inst } of SPECIMENS) expect(inst.layers.some((l) => l.on && l.velLo === undefined && l.velHi === undefined && l.lo === undefined && l.hi === undefined), id).toBe(true); });
  it('is not one of the older house timbres under a new name', () => { const old = new Set(TIMBRES.map((t) => JSON.stringify(t.recipe.layers))); for (const { id, inst } of SPECIMENS) for (const l of inst.layers) expect(old.has(JSON.stringify(l.recipe.layers)), id).toBe(false); });
  it('no FM pair whose carrier is a whole multiple of its modulator (that would push energy to 0 Hz)', () => { for (const { id, inst } of SPECIMENS) for (const l of inst.layers) for (const y of l.recipe.layers) if (y.kind === 'fm') { const k = (y.carrier ?? 1) / y.ratio; expect(Math.abs(k - Math.round(k)) > 0.01 || Math.round(k) === 0, id).toBe(true); } });
  it('stays light: at most 24 sources for one hard-struck note', () => {
    for (const { id, inst } of SPECIMENS) {
      let n = 0; for (const { recipe: r } of inst.layers) { n += 1 + (r.pitchEnv ? 1 : 0) + (r.vibrato ? 1 : 0) + (r.tremolo ? 1 : 0) + (r.filter && r.filterLfo ? 1 : 0); for (const y of r.layers) n += y.kind === 'fm' ? 2 : y.kind === 'partials' && !y.partials.every((q) => !q.decay && Number.isInteger(q.ratio)) ? y.partials.length : 1; }
      expect(n, id).toBeLessThanOrEqual(24);
    }
  });
});
describe('basses', () => {
  const bass = SPECIMENS.filter((s) => s.family === 'bass');
  it('reach from E1 over more than an octave, and four of the sounds are one gliding voice', () => {
    for (const { id, inst } of bass) { expect(inst.play.range[0], id).toBeLessThanOrEqual(28); expect(inst.play.range[1], id).toBeGreaterThanOrEqual(55); expect(inst.roles, id).toContain('bass'); }
    for (const id of ['snd-fretless', 'snd-glide-lead', 'snd-acid', 'snd-synth-bass']) { const p = soundById(id)!.play; expect(p.voices).toBe('mono'); expect(p.polyphony).toBe(1); expect(p.glide).toBeGreaterThan(0.03); }
  });
});
describe('envelopes and demo phrases', () => {
  it('eight different lives of a sound, inside the engine limits', () => { expect(ENVELOPES).toHaveLength(8); expect(new Set(ENVELOPES.map((e) => JSON.stringify(e.env))).size).toBe(8); for (const { env } of ENVELOPES) { expect(env.s).toBeGreaterThanOrEqual(0); expect(env.s).toBeLessThanOrEqual(1); expect(env.a).toBeLessThanOrEqual(10); } });
  it('phrases are two bars, repeatable, and every phrase is used', () => { for (const [k, d] of Object.entries(DEMOS)) { const ns = demoNotes(k as keyof typeof DEMOS, 60); expect(ns).toEqual(demoNotes(k as keyof typeof DEMOS, 60)); for (const n of ns) expect(n.t + n.d).toBeLessThanOrEqual(d.len); expect(SPECIMENS.some((s) => s.demo.phrase === k), k).toBe(true); } });
  it('strong beats rest on the chord named for them', () => {
    const I = [0, 4, 7], Im = [0, 3, 7, 10], IV = [5, 9, 0, 3], V = [7, 11, 2, 5], on: Record<string, Array<[number, number, number[]]>> = { long: [[0, 8, I]], melody: [[0, 4, I], [4, 6, V], [6, 8, I]], chords: [[0, 4, Im], [4, 6, IV], [6, 8, Im]], bass: [[0, 4, Im], [4, 6, IV], [6, 8, Im]], pulse: [[0, 4, Im], [4, 6, IV], [6, 8, Im]], hit: [[0, 8, Im]] };
    for (const [k, spans] of Object.entries(on)) for (const n of demoNotes(k as keyof typeof DEMOS, 0)) if (n.t % 1920 === 0) { const c = spans.find(([a, b]) => n.t >= a * 960 && n.t < b * 960)!; expect(c[2], `${k} beat ${n.t / 960}`).toContain(((n.p % 12) + 12) % 12); }
  });
});
it('the library is plain data: no DOM, no audio, no chance', () => { for (const f of ['index', 'build', 'keys', 'strings', 'air', 'struck', 'material', 'demos', 'envelopes', 'families', 'trims']) { const t = readFileSync(new URL(`../src/library/${f}.ts`, import.meta.url), 'utf8'); expect(t, f).not.toMatch(/document\.|window\.|AudioContext|Math\.random|Date\.now/); } });
