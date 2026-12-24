import { describe, expect, it } from 'vitest';
import { DIRECTIONS, vary, type Direction } from '../src/engine/evolve';
import { extend, GROW_DIRS, nextPhraseOnly } from '../src/engine/grow';
import { crossbreed, CROSS_METHODS, mapCount } from '../src/engine/cross';
import { validateConstraints, describeLocks } from '../src/engine/locks';
import { exactSig, ideaSig, melErrors, scaleTime, slice, sorted } from '../src/engine/mel';
import { CATEGORIES, SEEDS, seedMel } from '../src/engine/seeds';
import { PRESETS, presetEnv, NEUTRAL } from '../src/engine/envs';
import { backingFor, compose, guideFor, MELODY_TRACK } from '../src/engine/compose';
import { makeSpace } from '../src/engine/space';
import { NO_LOCKS, BAR, type LockSpec, type Mel } from '../src/engine/types';
import { byStart, prefs, seedRef, snapshot, space } from './helpers';

const sp = space();

describe('seed nursery', () => {
  it('has ≥ 24 legal seeds in all eight categories, none a transposition / copy of another', () => {
    expect(SEEDS.length).toBeGreaterThanOrEqual(24);
    for (const c of CATEGORIES) expect(SEEDS.some((s) => s.category === c.id)).toBe(true);
    const ideas = new Set<string>();
    for (const s of SEEDS) {
      const m = seedMel(s);
      expect(melErrors(m), s.id).toEqual([]);
      expect(m.notes.length).toBeGreaterThanOrEqual(1);
      ideas.add(ideaSig(m));
    }
    expect(ideas.size).toBe(SEEDS.length);
    expect(new Set(SEEDS.map((s) => s.id)).size).toBe(SEEDS.length);
    // different rhythms too, not just different pitches over one rhythm
    const rhythms = new Set(SEEDS.map((s) => JSON.stringify(sorted(seedMel(s)).map((n) => [n.startTick, n.durationTicks]))));
    expect(rhythms.size).toBe(SEEDS.length);
    // microtones / glides present somewhere
    expect(SEEDS.some((s) => seedMel(s).notes.some((n) => n.pitchCurve))).toBe(true);
    expect(SEEDS.some((s) => seedMel(s).notes.some((n) => !Number.isInteger(n.pitch)))).toBe(true);
  });
});

describe('evolution', () => {
  it('gives 4–8 distinct, legal candidates from one parent and never changes the parent', () => {
    const m = seedRef();
    const before = snapshot(m);
    for (const count of [4, 6, 8]) {
      const b = vary({ parent: m, parentId: 'p', directions: [], amp: 'cousin', locks: NO_LOCKS, space: sp, prefs, seed: 11, count });
      expect(b.candidates.length).toBeGreaterThanOrEqual(Math.min(count, 4));
      expect(b.candidates.length).toBeLessThanOrEqual(count);
      const sigs = new Set(b.candidates.map((c) => exactSig(c.mel)));
      expect(sigs.size).toBe(b.candidates.length);
      for (const c of b.candidates) { expect(melErrors(c.mel)).toEqual([]); expect(exactSig(c.mel)).not.toBe(exactSig(m)); expect(c.summary.changed.length).toBeGreaterThan(0); }
    }
    expect(snapshot(m)).toBe(before);
  });

  it('the ten directions are different implementations with different effects', () => {
    const m = seedMel(SEEDS.find((s) => s.id === 's-long-breath')!);
    const results = new Map<Direction, Mel>();
    for (const d of DIRECTIONS) {
      const b = vary({ parent: m, parentId: 'p', directions: [d.id], amp: 'cousin', locks: NO_LOCKS, space: sp, prefs, seed: 5, count: 1 });
      expect(b.candidates.length + b.skipped.length, d.id).toBeGreaterThan(0);
      if (b.candidates[0]) results.set(d.id, b.candidates[0].mel);
    }
    expect(results.size).toBeGreaterThanOrEqual(9);
    expect(new Set([...results.values()].map(exactSig)).size).toBe(results.size);
    // what each touches: dance keeps the pitch order, ending keeps everything before the end, bass goes low
    const pitches = (x: Mel) => sorted(x).map((n) => n.pitch);
    if (results.has('dance')) expect(new Set(pitches(results.get('dance')!))).toEqual(new Set(pitches(m)));
    if (results.has('ending')) { const e = sorted(results.get('ending')!), o = sorted(m); expect(e.slice(0, o.length - 3).map((n) => [n.startTick, n.pitch])).toEqual(o.slice(0, o.length - 3).map((n) => [n.startTick, n.pitch])); }
    if (results.has('bass')) expect(Math.max(...pitches(results.get('bass')!))).toBeLessThan(Math.min(...pitches(m)));
  });

  it('amplitudes change more notes as they widen', () => {
    const m = seedMel(SEEDS.find((s) => s.id === 's-long-breath')!);
    const changed = (amp: 'sister' | 'cousin' | 'alien') => {
      const b = vary({ parent: m, parentId: 'p', directions: ['mutate', 'higher', 'sing'], amp, locks: NO_LOCKS, space: sp, prefs, seed: 3, count: 3 });
      return b.candidates.reduce((s, c) => s + c.changedIds.length, 0) / Math.max(1, b.candidates.length);
    };
    expect(changed('sister')).toBeLessThanOrEqual(changed('alien'));
  });
});

describe('locks (§5.1)', () => {
  const m = seedRef();
  it('pitch + curve lock: rhythm may change, pitches never silently move', () => {
    const locks: LockSpec = { ...NO_LOCKS, pitch: 'exact' };
    const b = vary({ parent: m, parentId: 'p', directions: ['dance', 'quieter', 'sing'], amp: 'cousin', locks, space: sp, prefs, seed: 9 });
    expect(b.candidates.length).toBeGreaterThan(0);
    for (const c of b.candidates) {
      expect(sorted(c.mel).map((n) => n.pitch)).toEqual(sorted(m).map((n) => n.pitch));
      expect(validateConstraints(m, c.mel, locks).ok).toBe(true);
    }
    expect(b.candidates.some((c) => sorted(c.mel).some((n, i) => n.startTick !== sorted(m)[i].startTick || n.durationTicks !== sorted(m)[i].durationTicks))).toBe(true);
  });

  it('a protected span stays exactly as it is and nothing new lands in it', () => {
    const locks: LockSpec = { ...NO_LOCKS, protect: [{ startTick: 0, endTick: BAR }] };
    const b = vary({ parent: m, parentId: 'p', directions: [], amp: 'alien', locks, space: sp, prefs, seed: 2 });
    expect(b.candidates.length).toBeGreaterThan(0);
    for (const c of b.candidates) {
      for (const id of ['g1', 'g2', 'g3', 'g4']) expect(c.mel.notes.find((n) => n.id === id)).toEqual(m.notes.find((n) => n.id === id));
      expect(validateConstraints(m, c.mel, locks).ok).toBe(true);
    }
  });

  it('protected note ids stay untouched', () => {
    const locks: LockSpec = { ...NO_LOCKS, protectIds: ['g1', 'g7'] };
    const b = vary({ parent: m, parentId: 'p', directions: [], amp: 'alien', locks, space: sp, prefs, seed: 4 });
    for (const c of b.candidates) for (const id of ['g1', 'g7']) expect(c.mel.notes.find((n) => n.id === id)).toEqual(m.notes.find((n) => n.id === id));
  });

  it('range lock: changed notes stay inside; an impossible range says so instead of loosening', () => {
    const locks: LockSpec = { ...NO_LOCKS, range: { low: 58, high: 70 } };
    const b = vary({ parent: m, parentId: 'p', directions: ['higher', 'mutate', 'sing'], amp: 'cousin', locks, space: sp, prefs, seed: 6 });
    for (const c of b.candidates) expect(validateConstraints(m, c.mel, locks).ok).toBe(true);
    const tight: LockSpec = { ...NO_LOCKS, rhythm: 'exact', duration: 'exact', expression: 'exact', range: { low: 100, high: 101 } };
    const t = vary({ parent: m, parentId: 'p', directions: ['higher'], amp: 'cousin', locks: tight, space: sp, prefs, seed: 6 });
    expect(t.candidates).toEqual([]);
    expect(t.skipped.length).toBeGreaterThan(0);
  });

  it('every lock is described in plain words', () => {
    const all: LockSpec = { pitch: 'exact', rhythm: 'exact', duration: 'exact', expression: 'exact', range: { low: 60, high: 72 }, protect: [{ startTick: 0, endTick: 960 }], protectIds: ['g1'] };
    expect(describeLocks(all).length).toBe(7);
    expect(describeLocks(NO_LOCKS)).toEqual([]);
  });

  it('empty seed and nothing mutable are reported, not faked', () => {
    const e = vary({ parent: { notes: [], lengthTicks: BAR }, parentId: 'p', directions: [], amp: 'cousin', locks: NO_LOCKS, space: sp, prefs, seed: 1 });
    expect(e.candidates).toEqual([]);
    expect(e.skipped[0].reason).toMatch(/還沒有任何音/);
    const all = vary({ parent: m, parentId: 'p', directions: [], amp: 'cousin', locks: { ...NO_LOCKS, protect: [{ startTick: 0, endTick: m.lengthTicks }] }, space: sp, prefs, seed: 1 });
    expect(all.candidates).toEqual([]);
    expect(all.skipped[0].reason).toMatch(/保護/);
  });
});

describe('growth (§8)', () => {
  it('seven P0 directions each give 「原句＋下一句」 with the original untouched', () => {
    const m = seedRef();
    const p0 = GROW_DIRS.filter((d) => d.p0);
    expect(p0.length).toBeGreaterThanOrEqual(7);
    for (const d of p0) {
      const b = extend({ parent: m, parentId: 'p', dir: d.id, addTicks: 2 * BAR, space: sp, prefs, seed: 21, ancestor: d.id === 'recall' ? { id: 'a', mel: seedMel(SEEDS[0]), name: '祖先' } : null });
      expect(b.candidates.length, d.id).toBeGreaterThan(0);
      for (const c of b.candidates) {
        expect(c.mel.lengthTicks).toBe(m.lengthTicks + 2 * BAR);
        for (const n of m.notes) expect(c.mel.notes.find((x) => x.id === n.id)).toEqual(n);
        expect(c.mel.notes.filter((n) => n.startTick >= m.lengthTicks).length).toBeGreaterThan(0);
        expect(melErrors(c.mel)).toEqual([]);
      }
    }
  });

  it('grows 2 → 4 → 8 → 16 bars, every stage kept and legal', () => {
    let m = seedRef();
    const stages = [m.lengthTicks];
    const dirs = ['answer', 'again', 'conclude'] as const;
    for (const d of dirs) {
      const b = extend({ parent: m, parentId: 'p', dir: d, addTicks: m.lengthTicks, space: sp, prefs, seed: 31, count: 3 });
      expect(b.candidates.length).toBeGreaterThan(0);
      m = b.candidates[0].mel;
      stages.push(m.lengthTicks);
      expect(melErrors(m)).toEqual([]);
    }
    expect(stages).toEqual([2 * BAR, 4 * BAR, 8 * BAR, 16 * BAR]);
    expect(nextPhraseOnly(m, 8 * BAR).lengthTicks).toBe(8 * BAR);
  });
});

describe('crossbreed (§7)', () => {
  const A = seedRef();
  const B = seedMel(SEEDS.find((s) => s.id === 's-tiptoe')!);
  it('rhythm inheritance keeps A’s onsets and lengths; different counts state the rule', () => {
    const b = crossbreed({ a: { id: 'A', mel: A, name: 'A' }, b: { id: 'B', mel: B, name: 'B' }, method: 'rhythm', space: sp, seed: 1 });
    expect(b.candidates.length).toBeGreaterThanOrEqual(3);
    const first = b.candidates[0];
    expect(sorted(first.mel).map((n) => [n.startTick, n.durationTicks])).toEqual(sorted(A).map((n) => [n.startTick, n.durationTicks]));
    expect(first.parentIds).toEqual(['A', 'B']);
    expect(b.candidates.every((c) => (c.op.params?.rule as string).length > 0)).toBe(true);
    expect(mapCount([1, 2, 3], 5, 'cycle')).toEqual([1, 2, 3, 1, 2]);
    expect(mapCount([1, 2, 3], 5, 'first')).toEqual([1, 2, 3, null, null]);
    expect(mapCount([1, 2, 3], 5, 'stretch')).toEqual([1, 2, 2, 3, 3].map((x, i) => [1, 1, 2, 2, 3][i] && x).map((_, i) => [1, 2, 3][Math.round((i * 2) / 4)]));
  });

  it('head/tail and question–answer are legal; the parents never change', () => {
    const a0 = snapshot(A), b0 = snapshot(B);
    for (const method of CROSS_METHODS.map((c) => c.id)) {
      const b = crossbreed({ a: { id: 'A', mel: A, name: 'A' }, b: { id: 'B', mel: B, name: 'B' }, method, space: sp, seed: 2 });
      expect(b.candidates.length + b.skipped.length, method).toBeGreaterThan(0);
      for (const c of b.candidates) expect(melErrors(c.mel), method).toEqual([]);
    }
    const qa = crossbreed({ a: { id: 'A', mel: A, name: 'A' }, b: { id: 'B', mel: B, name: 'B' }, method: 'qa', space: sp, seed: 2 });
    expect(qa.candidates[0].mel.lengthTicks).toBe(A.lengthTicks + B.lengthTicks);
    const ht = crossbreed({ a: { id: 'A', mel: A, name: 'A' }, b: { id: 'B', mel: B, name: 'B' }, method: 'headtail', cutA: 1980 + 100, entryB: BAR, crossing: 'cut', space: sp, seed: 2 });
    expect(ht.candidates[0].summary.changed[0]).toMatch(/切點切開/);
    expect(snapshot(A)).toBe(a0);
    expect(snapshot(B)).toBe(b0);
  });
});

describe('environments (§9)', () => {
  it('≥ 6 P0 worlds, incl. 我的世界 and 無重力花園; each a real backing and different conditions', () => {
    const p0 = PRESETS.filter((p) => p.p0);
    expect(p0.length).toBeGreaterThanOrEqual(6);
    expect(PRESETS.some((p) => p.id === 'mine')).toBe(true);
    expect(PRESETS.some((p) => p.id === 'zerog')).toBe(true);
    const prefsSeen = new Set<string>();
    for (const p of PRESETS.filter((x) => x.id !== 'mine')) {
      const env = presetEnv(p.id, `env-${p.id}`)!;
      expect(env.backing?.notes.length, p.id).toBeGreaterThan(0);
      expect(env.backing?.tracks.some((t) => t.id === 'lead')).toBe(false);
      prefsSeen.add(JSON.stringify(env.prefs));
    }
    expect(prefsSeen.size).toBe(PRESETS.length - 1);
  });

  it('a world changes the candidates (sea is sparser and longer than city) but never the parent', () => {
    const m = seedMel(SEEDS.find((s) => s.id === 's-long-breath')!);
    const before = snapshot(m);
    const run = (id: string) => {
      const env = presetEnv(id, id)!;
      const spc = makeSpace({ freedom: 'greenhouse', root: 0, intervals: [0, 2, 4, 5, 7, 9, 11], world: env.prefs.world, guide: guideFor(env, m.lengthTicks, 96), low: 55, high: 84 });
      const b = extend({ parent: m, parentId: 'p', dir: 'continue', addTicks: 2 * BAR, space: spc, prefs: env.prefs, seed: 8, count: 4 });
      const added = b.candidates.flatMap((c) => c.mel.notes.filter((n) => n.startTick >= m.lengthTicks));
      return { count: added.length / Math.max(1, b.candidates.length), dur: added.reduce((s, n) => s + n.durationTicks, 0) / Math.max(1, added.length) };
    };
    const sea = run('sea'), city = run('city');
    expect(sea.dur).toBeGreaterThan(city.dur);
    expect(sea.count).toBeLessThanOrEqual(city.count);
    expect(snapshot(m)).toBe(before);
  });

  it('desert keeps new notes pentatonic; zero-gravity keeps fractional pitch only in zero-gravity freedom', () => {
    const m = seedRef();
    const env = presetEnv('desert', 'd')!;
    const spc = makeSpace({ freedom: 'greenhouse', root: 9, intervals: [0, 2, 3, 5, 7, 8, 10], world: 'pentatonic', guide: null, low: 55, high: 80 });
    const b = extend({ parent: m, parentId: 'p', dir: 'continue', addTicks: BAR * 2, space: spc, prefs: env.prefs, seed: 3 });
    const pcs = new Set([0, 3, 5, 7, 10].map((i) => (9 + i) % 12));
    for (const c of b.candidates) for (const n of c.mel.notes.filter((x) => x.startTick >= m.lengthTicks)) expect(pcs.has(((Math.round(n.pitch) % 12) + 12) % 12)).toBe(true);
    const zg = makeSpace({ freedom: 'zero-gravity', root: 0, intervals: [0, 2, 4, 5, 7, 9, 11], world: 'free', guide: null, low: 55, high: 80 });
    expect(zg.step(64.5, 1, 0)).toBeCloseTo(65.5, 5);
    const gh = makeSpace({ freedom: 'greenhouse', root: 0, intervals: [0, 2, 4, 5, 7, 9, 11], world: 'free', guide: null, low: 55, high: 80 });
    expect([0, 2, 4, 5, 7, 9, 11]).toContain(gh.snap(66, 0) % 12);
  });

  it('known / estimated / unknown harmony are kept apart (02 strips are known; a drone is estimated)', () => {
    const bright = presetEnv('bright', 'b')!;
    const g = guideFor(bright, 4 * BAR, 96)!;
    expect(g.regions.every((r) => r.confidence === 'known')).toBe(true);
    const z = guideFor(presetEnv('zerog', 'z')!, 4 * BAR, 76);
    expect(z === null || z.regions.every((r) => r.confidence !== 'known')).toBe(true);
    expect(guideFor(null, 4 * BAR, 96)).toBeNull();
  });

  it('the backing tiles to the melody length with its harmony, and composing never moves melody notes', () => {
    const env = presetEnv('bright', 'b')!;
    const L = 6 * BAR;
    const bk = backingFor(env, L, 96)!;
    expect(bk.lengthTicks).toBe(L);
    expect(Math.max(...bk.notes.map((n) => n.startTick + n.durationTicks))).toBeLessThanOrEqual(L);
    const m = seedRef();
    const p = compose({ title: 't', tempoBpm: 96, layers: [{ mel: { ...m, lengthTicks: L }, patch: bk.patches[0] }], env, withBacking: true });
    const mel = p.notes.filter((n) => n.trackId === MELODY_TRACK);
    expect(mel.map((n) => [n.startTick, n.durationTicks, n.pitch])).toEqual(byStart(m).map((n) => [n.startTick, n.durationTicks, n.pitch]).sort((a, b) => a[0] - b[0]));
    expect(backingFor(env, L, 96)).toBe(bk); // cached: same objects for the audio engine
  });
});

describe('edge material (G05-15)', () => {
  it('single note, off-grid, microtones, overlaps and trailing rest survive tools unchanged where not touched', () => {
    const m: Mel = { lengthTicks: 2 * BAR, notes: [
      { id: 'a', trackId: 'lead', startTick: 37, durationTicks: 1001, pitch: 60.37, velocity: 0.5 },
      { id: 'b', trackId: 'lead', startTick: 500, durationTicks: 900, pitch: 64, velocity: 0.7, pitchCurve: [{ tickOffset: 0, semitones: 0 }, { tickOffset: 450, semitones: 1.5 }] },
    ] };
    expect(melErrors(m)).toEqual([]);
    const s = slice(m, 0, m.lengthTicks).mel;
    expect(s.notes).toEqual(m.notes);
    expect(scaleTime(m, 1).ok && scaleTime(m, 1).ok).toBe(true);
    const b = vary({ parent: m, parentId: 'p', directions: [], amp: 'cousin', locks: NO_LOCKS, space: sp, prefs: NEUTRAL, seed: 1 });
    for (const c of b.candidates) expect(melErrors(c.mel)).toEqual([]);
  });
});
