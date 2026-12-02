/**
 * LIBRARY EXPANSION guard (§15): every material that existed before Library
 * Expansion Vol. 01 must keep exactly the same data and the same expansion /
 * realisation, so no finished work changes sound because the library grew.
 * The fingerprint file was written ONCE, before any library change
 * (UPDATE_LIBRARY_FIXTURE=1). New materials are not checked here.
 */
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { STAMPS, realizeStamp } from '../src/domain/stamps';
import { GROOVES, expandGroove } from '../src/domain/grooves';
import { TIMBRES, HARMONY_TIMBRES } from '../src/audio/patches';
import { SWATCHES } from '../src/harmony/swatches';
import { SKETCHES } from '../src/domain/sketch';
import { SKETCHES as HSKETCHES } from '../src/harmony/sketches';
import { PERFORMANCES, perform } from '../src/harmony/performance';
import { BACKINGS } from '../src/harmony/backings';
import { PERSONALITIES, DICE_USES, generatePhrase, DEFAULT_PHRASE_OPTIONS } from '../src/domain/phrase';

const FILE = new URL('./fixtures/library-v0.json', import.meta.url);
const h = (v: unknown) => { const s = JSON.stringify(v); let x = 2166136261; for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619) >>> 0; } return x.toString(16); };

export function fingerprints(): Record<string, string> {
  const out: Record<string, string> = {};
  const pl: Parameters<typeof realizeStamp>[1] = { anchorTick: 0, anchorPitch: 67, stretch: 1, steps: 0, mirrorTime: false, mirrorPitch: false, variant: 0, assistance: { pitchSnap: 'scale', timeSnapTicks: 240, rootPitchClass: 0, scaleIntervals: [0, 2, 4, 7, 9] }, lengthTicks: 4 * 3840 };
  for (const s of STAMPS) { out[`stamp:${s.id}`] = h(s); try { out[`stamp-real:${s.id}`] = h(realizeStamp(s, pl)); } catch { /* relative stamps need a reference */ } }
  for (const g of GROOVES) { out[`groove:${g.id}`] = h(g); g.variants.forEach((_, v) => { out[`groove-exp:${g.id}:${v}`] = h(expandGroove(g, { variant: v, swing: null, density: 1, dynamics: 0.5 })); }); }
  for (const t of [...TIMBRES, ...HARMONY_TIMBRES]) out[`timbre:${t.id}`] = h(t);
  for (const s of SWATCHES) out[`swatch:${s.id}`] = h(s);
  for (const s of SKETCHES) out[`sketch01:${s.id}`] = h(s);
  for (const s of HSKETCHES) out[`sketch02:${s.id}`] = h({ ...s, slots: s.slots.map((x) => ({ ...x, roots: x.roots ? String(x.roots) : undefined })) });
  for (const p of PERFORMANCES) out[`perf:${p.id}`] = h(perform([60, 64, 67, 71], 36, 7680, p.id, 5, { density: 0.5 }));
  for (const b of BACKINGS) out[`backing:${b.id}`] = h(b);
  const ctx = { assistance: { pitchSnap: 'scale', timeSnapTicks: 240, rootPitchClass: 0, scaleIntervals: [0, 2, 4, 7, 9] }, start: 0, low: 55, high: 79, center: 67 } as never;
  for (const p of PERSONALITIES) out[`dice:${p.id}`] = h(generatePhrase({ ...DEFAULT_PHRASE_OPTIONS, personality: p.id }, ctx, 42));
  out['dice-uses'] = h(DICE_USES);
  return out;
}

describe('library compatibility (existing materials unchanged)', () => {
  it('every pre-expansion material keeps its exact data and realisation', () => {
    const now = fingerprints();
    if (process.env.UPDATE_LIBRARY_FIXTURE === '1' || !existsSync(FILE)) writeFileSync(FILE, JSON.stringify(now, null, 1));
    const before = JSON.parse(readFileSync(FILE, 'utf8')) as Record<string, string>;
    const changed = Object.keys(before).filter((k) => now[k] !== before[k]);
    expect(changed).toEqual([]);
    expect(Object.keys(before).length).toBeGreaterThan(150);
  });
});
