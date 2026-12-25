import { describe as suite, expect, it, vi } from 'vitest';
import { safeInstrument } from '@kit/instrument';
import { ENVELOPES, SPECIMENS } from '@sound/library/index';
import { dragPoint, envAt, envOf, LIMITS, phaseAt, phaseOf, pointsOf, withEnv, curveOf } from '@sound/model/envelope';
import { baseFor, biquad, bodyResponse, cutoffOf, gain2, logFreqs, responseOf, voiceResponse } from '@sound/model/filter';
import { sameGene, GENE_IDS } from '@sound/model/genes';
import { aliasOf, BARS, barsOf, inharmonicOf, peakOf, SHAPES, spectrumOf, waveOf, withBars } from '@sound/model/harmonics';
import { humanOf, motionOf, motionText, nextSeed, withHuman, withMotion } from '@sound/model/motion';

vi.setConfig({ testTimeout: 60_000 });
const LIB = SPECIMENS.map((s) => s.inst), before = JSON.stringify(LIB), rec = (env: { a: number; d: number; s: number; r: number }) => ({ ...LIB[0].layers[0].recipe, keyDecay: 0, env });
suite('envelope', () => {
  const r = rec({ a: 0.1, d: 0.5, s: 0.4, r: 0.3 });
  it('goes through its stages', () => { expect(envAt(r, -1, 1)).toBe(0); expect(envAt(r, 0.1, 1)).toBeCloseTo(1, 1); expect(envAt(r, 0.99, 1)).toBeCloseTo(0.4, 1); expect(envAt(r, 5, 1)).toBeCloseTo(0, 3); expect([0.05, 0.3, 0.9, 1.1, 3].map((t) => phaseAt(r, t, 1).id)).toEqual(['attack', 'decay', 'sustain', 'release', 'over']); expect(phaseOf(LIB[0], 0.001, 1).name).toBeTruthy(); });
  it('stays between 0 and 1 for every sound and hold', () => { for (const i of LIB) for (const l of i.layers) for (const hold of [0.01, 0.3, 4]) for (const p of curveOf(l.recipe, hold, 60)) { expect(p.v).toBeGreaterThanOrEqual(0); expect(p.v).toBeLessThanOrEqual(1.0001); } });
  it('dragging a point changes only what it stands for, inside the limits', () => {
    const e = envOf(r), [a, d, s, q] = pointsOf(e, 1.5); expect([a, d, s, q].map((p) => p.id)).toEqual(['a', 'd', 's', 'r']); const drag = dragPoint(e, 'a', 0.2, 0); expect(drag).toEqual({ ...e, a: 0.2 }); expect(dragPoint(e, 'd', d.t + 0.1, 0.7)).toMatchObject({ a: e.a, r: e.r, s: 0.7 }); expect(dragPoint(e, 's', 99, 0.2)).toEqual({ ...e, s: 0.2 }); expect(dragPoint(e, 'r', 1.5 + 0.8, 0, 1.5).r).toBeCloseTo(0.8);
    for (const id of ['a', 'd', 's', 'r'] as const) for (const t of [-9, 0, 1e9, NaN]) for (const v of [-3, 9, NaN]) { const x = dragPoint(e, id, t, v); for (const k of ['a', 'd', 's', 'r'] as const) { expect(x[k]).toBeGreaterThanOrEqual(LIMITS[k][0]); expect(x[k]).toBeLessThanOrEqual(LIMITS[k][1]); } }
  });
  it('a new envelope leaves every other gene alone', () => { for (const i of LIB.slice(0, 20)) for (const p of ENVELOPES) { const x = withEnv(i, p.env); for (const g of GENE_IDS) if (g !== 'envelope') expect(sameGene(x, i, g)).toBe(true); } });
});
suite('filter', () => {
  // measured with BiquadFilterNode.getFrequencyResponse in Chrome at 44.1 kHz
  const F = [55, 220, 880, 1500, 3520, 9000], CHROME = [['lowpass', 880, 0.7, 0, [0.019, 0.305, 0.7, -7.904, -24.135, -42.971]], ['lowpass', 1320, 12, 0, [0.015, 0.235, 4.708, 7.752, -16.141, -35.799]], ['highpass', 660, 3, 0, [-43.135, -18.37, 3.246, 1.257, 0.22, 0.026]], ['bandpass', 880, 4, 0, [-36.102, -23.553, 0, -13.263, -23.736, -33.485]], ['peaking', 900, 2, 9, [0.01, 0.176, 8.914, 1.753, 0.186, 0.02]], ['peaking', 3000, 0.8, -8, [-0.005, -0.075, -1.172, -3.255, -7.409, -1.185]]] as const;
  it('matches Chrome', () => { for (const [k, hz, q, g, want] of CHROME) F.forEach((f, n) => expect(10 * Math.log10(gain2(biquad(k, hz, q, g), f))).toBeCloseTo(want[n], 1)); });
  it('knows where the cutoff is, follows the keyboard and opens with the envelope', () => { const f = { type: 'lowpass', base: 2, q: 1, env: 3, envDecay: 0.3, keytrack: 1 } as const; expect(cutoffOf(f, 72, { sec: 9 }) / cutoffOf(f, 60, { sec: 9 })).toBeCloseTo(2, 2); expect(cutoffOf(f, 60, { sec: 0 })).toBeGreaterThan(cutoffOf(f, 60, { sec: 0.5 })); expect(cutoffOf({ ...f, base: baseFor(f, 1234, 60) }, 60)).toBeCloseTo(1234, 0); });
  it('draws without gaps for every sound', () => { const fs = logFreqs(64); expect(responseOf(undefined, 60, fs)).toEqual(fs.map(() => 0)); for (const i of LIB) for (const l of i.layers) for (const p of [24, 60, 100]) { const y = voiceResponse(l.recipe, p, fs, { sec: 0.05 }); expect(y.every(Number.isFinite)).toBe(true); expect(bodyResponse(l.recipe.body, fs)).toHaveLength(64); } });
});
suite('harmonics', () => {
  it('writes bars and reads the same bars back', () => { for (const i of LIB) for (const s of SHAPES.filter((x) => x.id !== 'empty')) { const x = withBars(i, i.layers[0].id, s.bars), y = barsOf(x, i.layers[0].id); s.bars.amp.forEach((v, k) => expect(Math.abs(y.amp[k] - v)).toBeLessThan(0.02)); expect(safeInstrument(x)).toEqual(x); for (const g of GENE_IDS) if (g !== 'harmonics') expect(sameGene(x, i, g)).toBe(true); } });
  it('survives nonsense and silence', () => { const i = LIB[0], id = i.layers[0].id, x = withBars(i, id, { amp: [NaN, -3, 99, Infinity] }); expect(JSON.stringify(x)).not.toMatch(/null,null/); expect(barsOf(x, id).amp).toHaveLength(BARS); expect(barsOf(withBars(i, id, { amp: [] }), id).amp.every((v) => v === 0)).toBe(true); });
  it('draws the wave of the bars, never past 1', () => { for (const s of SHAPES) { const w = waveOf(s.bars, 128); expect(w).toHaveLength(128); expect(Math.max(...w.map(Math.abs))).toBeLessThanOrEqual(1.000001); } expect(peakOf([1])).toBeCloseTo(1, 2); });
  it('is honest about what bars cannot show', () => { for (const i of LIB) for (const l of i.layers) { const r = inharmonicOf(i, l.id); expect(r.text).not.toMatch(/NaN|undefined/); } });
  it('calculates a spectrum and says what is left out up high', () => { for (const i of LIB) { const s = spectrumOf(i, 60); expect(s.lines.length + s.floor.length).toBeGreaterThan(0); expect(Math.max(...s.lines.map((l) => l.db), ...s.floor.map((l) => l.db))).toBeCloseTo(0, 0); } const saw = withBars(LIB[0], LIB[0].layers[0].id, SHAPES.find((s) => s.id === 'saw')!.bars); expect(aliasOf(saw, 108).dropped).toBeGreaterThan(0); expect(aliasOf(saw, 40).dropped).toBe(0); });
});
suite('motion', () => {
  it('writes, reads and removes', () => { for (const i of LIB.slice(0, 25)) for (const id of ['vibrato', 'tremolo', 'filter'] as const) { const x = withMotion(i, id, { rate: 5, depth: id === 'filter' ? 900 : id === 'tremolo' ? 0.4 : 30, delay: 0.2 }), m = motionOf(x)[id]; expect(m?.rate).toBeCloseTo(5); expect(motionText(id, m)).toMatch(/\S/); expect(sameGene(x, i, 'harmonics')).toBe(true); expect(safeInstrument(x)).toEqual(x); expect(motionOf(withMotion(x, id, null))[id]).toBeNull(); } });
  it('the same seed is the same player', () => { const a = withHuman(LIB[0], 0.6, 5); expect(humanOf(a, 6)).toEqual(humanOf(a, 6)); expect(humanOf(withHuman(a, 0.6, nextSeed(5)), 6)).not.toEqual(humanOf(a, 6)); expect(humanOf(withHuman(a, 0), 4).every((x) => Math.abs(x.db) + Math.abs(x.cents) + Math.abs(x.ms) < 1e-9)).toBe(true); });
});
it('left the library alone', () => expect(JSON.stringify(LIB)).toBe(before));
