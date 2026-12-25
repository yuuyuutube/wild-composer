import { describe as suite, expect, it, vi } from 'vitest';
import { makeRng } from '@core/domain/rng';
import { safeInstrument, type Instrument } from '@kit/instrument';
import { SPECIMENS } from '@sound/library/index';
import { factsOf, levelGuess, printOf, distance } from '@sound/model/acoustics';
import { copyGene, GENE_IDS, geneKey, geneOfPath, genesOf, keep, sameGene, takeGene } from '@sound/model/genes';
import { applyMacro, describe, fresh, macroReach, MACRO_EXT, MACRO_IDS, MACROS, readMacros, sameLevel } from '@sound/model/macros';
import type { MacroId } from '@sound/model/types';

vi.setConfig({ testTimeout: 60_000 });
const LIB = SPECIMENS.map((s) => s.inst), SOME = LIB.filter((_, k) => k % 6 === 0), before = JSON.stringify(LIB);
const finite = (x: unknown): boolean => (typeof x === 'number' ? Number.isFinite(x) : !x || typeof x !== 'object' || Object.values(x).every(finite));
const move = (i: Instrument, m: MacroId, v: number) => applyMacro(i, m, v).inst;

suite('macros', () => {
  it('has the eleven controls and reads 0 on an untouched sound', () => { expect(MACROS).toHaveLength(11); for (const i of SOME) expect(Object.values(readMacros(i)).every((v) => v === 0)).toBe(true); });
  it('returns exactly to the start, however long you drag', () => { for (const i of SOME) { let x = i; const r = makeRng(3); for (let k = 0; k < 25; k++) x = move(x, r.pick(MACRO_IDS), r.range(-1, 1)); for (const m of MACRO_IDS) x = move(x, m, 0); expect(x).toEqual(i); } });
  it('does not depend on the order or the way there', () => { for (const i of SOME) { const a = move(move(move(i, 'bright', 0.6), 'far', 0.4), 'soft', -0.5), b = move(move(move(move(i, 'soft', 1), 'soft', -0.5), 'far', 0.4), 'bright', 0.6); for (const g of GENE_IDS) expect(geneKey(a, g)).toBe(geneKey(b, g)); expect(a.trim).toBe(b.trim); expect(readMacros(a)).toMatchObject({ bright: 0.6, far: 0.4, soft: -0.5, warm: 0 }); } });
  it('is safe and finite at every extreme, all at once', () => { for (const i of SOME) for (const v of [-1, 1]) { let x = i; for (const m of MACRO_IDS) x = move(x, m, v); expect(finite(x)).toBe(true); expect(safeInstrument(x)).toEqual(x); expect(x.trim).toBeGreaterThanOrEqual(-36); expect(x.trim).toBeLessThanOrEqual(24); } });
  it('treats nonsense as 0 and clips the rest', () => { const i = LIB[0]; expect(move(i, 'bright', NaN)).toEqual(i); expect(move(i, 'bright', 9)).toEqual(move(i, 'bright', 1)); });
  it('goes one way only: brightness and length', () => {
    for (const i of SOME) { const v = [-1, -0.5, 0, 0.5, 1], c = v.map((x) => factsOf(move(i, 'bright', x)).centroid), l = v.map((x) => factsOf(move(i, 'long', x)).fall20); for (let k = 1; k < 5; k++) { expect(c[k]).toBeGreaterThanOrEqual(c[k - 1] * 0.98); expect(l[k]).toBeGreaterThanOrEqual(l[k - 1] * 0.98); } expect(c[4] / c[0]).toBeGreaterThan(1.02); }
  });
  it('keeps the calculated loudness', () => { for (const i of SOME) for (const m of MACRO_IDS) for (const v of [-1, 1]) { const x = move(i, m, v); if (Math.abs(x.trim - i.trim) < 13) expect(Math.abs(levelGuess(x) - levelGuess(i))).toBeLessThan(0.6); } });
  it('a hand edit makes only its own control custom, the others stay put and reversible', () => {
    const i = LIB[0], a = move(move(i, 'bright', 0.5), 'long', 0.4), hand = structuredClone(a); hand.layers[0].recipe.env.a = 0.4;
    expect(readMacros(hand)).toMatchObject({ soft: null, bright: 0.5, long: 0.4 }); const b = move(hand, 'bright', 0); expect(b.layers[0].recipe.env.a).toBeCloseTo(0.4); expect(geneKey(b, 'filter')).toBe(geneKey(i, 'filter')); expect(readMacros(b).soft).toBeNull();
    const c = move(b, 'soft', 0); expect(c.layers[0].recipe.env.a).toBeCloseTo(0.4); expect(readMacros(c).soft).toBe(0); expect(move(c, 'soft', -1).layers[0].recipe.env.a).toBeGreaterThan(0.4); expect(geneKey(move(move(c, 'soft', -1), 'soft', 0), 'envelope')).toBe(geneKey(c, 'envelope'));
  });
  it('never touches a locked gene', () => { for (const i of SOME) for (const m of MACRO_IDS) for (const g of GENE_IDS) { const x = applyMacro(move(i, 'long', 0.3), m, 0.9, [g]).inst; expect(sameGene(x, move(i, 'long', 0.3), g)).toBe(true); } });
  it('reports what changed, in words', () => { const { changes } = applyMacro(LIB[0], 'long', 0.8); expect(changes.length).toBeGreaterThan(0); for (const c of changes) { expect(c.name).toBeTruthy(); expect(`${c.from}${c.to}`).not.toMatch(/NaN|undefined/); } expect(describe(LIB[0], LIB[0])).toEqual([]); });
  it('says when one end has nothing left to do', () => { const i = structuredClone(LIB[0]); i.fx = i.fx.filter((f) => f.kind !== 'tremolo' && f.kind !== 'tape'); for (const l of i.layers) { delete l.recipe.vibrato; delete l.recipe.tremolo; } expect(macroReach(i, 'sway')).toEqual({ lo: false, hi: true }); });
  it('fresh forgets where the controls came from but not the sound', () => { const x = move(LIB[3], 'warm', 0.7), y = fresh(x); expect(y.extensions?.[MACRO_EXT]).toBeUndefined(); expect(readMacros(y).warm).toBe(0); expect(distance(printOf(x), printOf(y))).toBe(0); expect(sameLevel(LIB[3], LIB[3]).trim).toBeCloseTo(LIB[3].trim, 1); });
});
suite('genes', () => {
  it('every sound is made of nine genes with a line of text each', () => { for (const i of LIB) { const g = genesOf(i); expect(Object.keys(g)).toEqual(GENE_IDS); for (const x of Object.values(g)) expect(x.text).toMatch(/\S/); } });
  it('taking one gene changes only that one', () => { for (let k = 0; k < LIB.length; k++) { const a = LIB[k], b = LIB[(k * 7 + 5) % LIB.length]; for (const g of GENE_IDS) { const x = takeGene(a, b, g); expect(safeInstrument(x)).toEqual(x); const alone = (g === 'harmonics' || g === 'grain') && [a, b].some((i) => i.layers.some((l) => new Set(l.recipe.layers.map((s) => s.kind === 'noise')).size < 2)); // a voice cannot be left without any source
      if (a.layers.length === b.layers.length && g !== 'layers' && !alone) { expect(geneKey(x, g)).toBe(geneKey(a, g)); for (const o of GENE_IDS) if (o !== g) expect(geneKey(x, o)).toBe(geneKey(b, o)); } expect(copyGene(a, b, g)).toBeTruthy(); } } });
  it('keep puts locked genes back', () => { const a = LIB[2], b = LIB[40]; for (const g of GENE_IDS) expect(sameGene(keep([g], a, b), a, g)).toBe(true); });
  it('knows which gene a path belongs to', () => { const id = LIB[0].layers[0].id; expect(geneOfPath(`layers.${id}.recipe.env.a`, LIB[0])).toBe('envelope'); expect(geneOfPath('fx.reverb.wet', LIB[0])).toBe('space'); });
});
it('left the library alone', () => expect(JSON.stringify(LIB)).toBe(before));
