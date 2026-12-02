/**
 * LIBRARY EXPANSION VOL. 01 — INSPIRATION DICE strategies.
 * Legality, determinism, palette / register, and — most important (§13.9) —
 * that the strategies really behave differently, measured with statistics
 * over many seeds (rhythm density, intervals, range curve, repetition, rests,
 * accents), plus each strategy's own promise.
 */
import { describe, expect, it } from 'vitest';
import { STRATEGIES, generateStrategy, strategyById, type StrategyInput } from '../src/domain/strategies';
import { DEFAULT_PHRASE_OPTIONS, DICE_USES, PERSONALITIES, generatePhrase, type PhraseEvent } from '../src/domain/phrase';
import { GuideProvider, type GuideRegion } from '../src/harmony/guide';
import { DICE_META } from '../src/library/dice-meta';
import { checkMeta } from '../src/library/meta';
import type { Note } from '../src/domain/types';

const PENTA = [0, 2, 4, 7, 9];
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const DORIAN = [0, 2, 3, 5, 7, 9, 10];
const WHOLE = [0, 2, 4, 6, 8, 10];
const CHROM = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const asst = (iv: number[], root = 0) => ({ pitchSnap: 'scale' as const, timeSnapTicks: 240, rootPitchClass: root, scaleIntervals: iv });
const inp = (over: Partial<StrategyInput> = {}): StrategyInput => ({ start: 0, bars: 2, low: 55, high: 79, anchorPitch: 67, assistance: asst(PENTA), density: 0.5, surprise: 0.3, ...over });

/** A reference phrase (selection): a lively one-bar motif. */
const REF: Note[] = [[0, 480, 67], [480, 240, 69], [720, 240, 72], [960, 960, 74], [1920, 480, 72], [2400, 480, 69], [2880, 960, 67]]
  .map(([t, d, p], i) => ({ id: `r${i}`, trackId: 'lead', startTick: t, durationTicks: d, pitch: p, velocity: 0.7 }));
/** A sparse reference (long notes). */
const REF_SLOW: Note[] = [[0, 1920, 64], [1920, 1920, 67], [3840, 3840, 62]].map(([t, d, p], i) => ({ id: `s${i}`, trackId: 'lead', startTick: t, durationTicks: d, pitch: p, velocity: 0.6 }));

const withRef = (id: string, over: Partial<StrategyInput> = {}) => (strategyById(id)!.needsRef ? { reference: REF, ...over } : over);

function legal(evs: PhraseEvent[], i: StrategyInput, allowedPcs?: Set<number>) {
  const end = i.start + Math.round(i.bars * 16) * 240;
  for (let j = 0; j < evs.length; j++) {
    const e = evs[j];
    expect(Number.isInteger(e.tick) && Number.isFinite(e.pitch)).toBe(true);
    expect(e.tick).toBeGreaterThanOrEqual(i.start);
    expect(e.dur).toBeGreaterThanOrEqual(30);
    expect(e.tick + e.dur).toBeLessThanOrEqual(end);
    expect(e.vel > 0 && e.vel <= 1).toBe(true);
    expect(e.pitch).toBeGreaterThanOrEqual(i.low);
    expect(e.pitch).toBeLessThanOrEqual(i.high);
    const pc = (((e.pitch - i.assistance.rootPitchClass) % 12) + 12) % 12;
    if (allowedPcs) expect(allowedPcs.has(((e.pitch % 12) + 12) % 12), `pitch ${e.pitch}`).toBe(true);
    else expect(i.assistance.scaleIntervals.includes(pc), `pitch ${e.pitch} not in palette`).toBe(true);
    if (j > 0) {
      expect(e.tick).toBeGreaterThan(evs[j - 1].tick);
      expect(evs[j - 1].tick + evs[j - 1].dur).toBeLessThanOrEqual(e.tick); // monophonic
    }
  }
}

// ── statistics ──
interface Stats { density: number; meanIv: number; leap: number; repeat: number; rest: number; rangeGrowth: number; velSd: number; onBeat: number; downbeat: number; endsHome: number; distinct: number; lastLong: number; ioi3: number }
const FEATURES: Array<keyof Stats> = ['density', 'meanIv', 'leap', 'repeat', 'rest', 'rangeGrowth', 'velSd', 'onBeat', 'downbeat', 'endsHome', 'distinct', 'lastLong', 'ioi3'];

function stats(evs: PhraseEvent[], lengthTicks: number, root = 0): Stats {
  const n = evs.length;
  const iv = evs.slice(1).map((e, i) => e.pitch - evs[i].pitch);
  const mid = lengthTicks / 2;
  const span = (xs: PhraseEvent[]) => (xs.length ? Math.max(...xs.map((e) => e.pitch)) - Math.min(...xs.map((e) => e.pitch)) : 0);
  const vm = evs.reduce((a, e) => a + e.vel, 0) / Math.max(1, n);
  const ioi = evs.slice(1).map((e, i) => e.tick - evs[i].tick);
  const meanDur = evs.reduce((a, e) => a + e.dur, 0) / Math.max(1, n);
  return {
    density: n / (lengthTicks / 960),
    meanIv: iv.length ? iv.reduce((a, x) => a + Math.abs(x), 0) / iv.length : 0,
    leap: iv.length ? iv.filter((x) => Math.abs(x) >= 5).length / iv.length : 0,
    repeat: iv.length ? iv.filter((x) => x === 0).length / iv.length : 0,
    rest: 1 - evs.reduce((a, e) => a + e.dur, 0) / lengthTicks,
    rangeGrowth: span(evs.filter((e) => e.tick >= mid)) - span(evs.filter((e) => e.tick < mid)),
    velSd: Math.sqrt(evs.reduce((a, e) => a + (e.vel - vm) ** 2, 0) / Math.max(1, n)),
    onBeat: n ? evs.filter((e) => e.tick % 960 === 0).length / n : 0,
    downbeat: evs.filter((e) => e.tick % 3840 === 0).length / Math.max(1, lengthTicks / 3840),
    endsHome: n && (((evs[n - 1].pitch - root) % 12) + 12) % 12 === 0 ? 1 : 0,
    distinct: new Set(evs.map((e) => e.pitch)).size,
    lastLong: n ? evs[n - 1].dur / meanDur : 0,
    ioi3: ioi.length ? ioi.filter((x) => x === 720).length / ioi.length : 0,
  };
}
const mean = (xs: Stats[]): Stats => Object.fromEntries(FEATURES.map((f) => [f, xs.reduce((a, s) => a + s[f], 0) / xs.length])) as unknown as Stats;
const SEEDS = Array.from({ length: 24 }, (_, i) => 101 + i * 7919);
const L = 7680;

function strategyStats(id: string, over: Partial<StrategyInput> = {}) {
  return mean(SEEDS.map((s) => stats(strategyById(id)!.generate(inp(withRef(id, over)), s), L)));
}
function personalityStats(p: string) {
  const ctx = { assistance: asst(PENTA), start: 0, anchorPitch: 67, low: 55, high: 79 };
  return mean(SEEDS.map((s) => stats(generatePhrase({ ...DEFAULT_PHRASE_OPTIONS, personality: p as never }, ctx, s).events, L)));
}

/** Measured once for the whole file (and printed for the docs). */
const TABLE: Record<string, Stats> = {};
for (const s of STRATEGIES) TABLE[s.id] = strategyStats(s.id);
for (const p of PERSONALITIES) TABLE[`p-${p.id}`] = personalityStats(p.id);

describe('strategy registry', () => {
  it('about 24 new strategies (≈ 40 with personalities and uses), unique ids with the l1- prefix, plain names and hints', () => {
    expect(STRATEGIES.length).toBeGreaterThanOrEqual(22);
    expect(STRATEGIES.length + PERSONALITIES.length + DICE_USES.length).toBeGreaterThanOrEqual(38);
    expect(new Set(STRATEGIES.map((s) => s.id)).size).toBe(STRATEGIES.length);
    for (const s of STRATEGIES) {
      expect(s.id.startsWith('l1-'), s.id).toBe(true);
      expect(s.name.length > 1 && s.hint.length > 4, s.id).toBe(true);
      expect(/[A-Za-z]{4,}/.test(s.name), `${s.id}: name should be plain Chinese`).toBe(false);
      expect(s.needsRef).toBe(s.refUse === 'required');
    }
  });
  it('DICE_META covers every strategy, personality (p-…) and use (u-…), all valid', () => {
    const ids = [...STRATEGIES.map((s) => s.id), ...PERSONALITIES.map((p) => `p-${p.id}`), ...DICE_USES.map((u) => `u-${u.id}`)];
    const problems: string[] = [];
    for (const id of ids) {
      const m = DICE_META[id];
      if (!m) { problems.push(`${id}: no meta`); continue; }
      if (m.id !== id || m.kind !== 'dice') problems.push(`${id}: id/kind`);
      problems.push(...checkMeta(m).map((x) => `${id}: ${x}`));
    }
    for (const id of Object.keys(DICE_META)) if (!ids.includes(id)) problems.push(`meta for unknown ${id}`);
    for (const s of STRATEGIES) if (DICE_META[s.id] && DICE_META[s.id].family !== s.family) problems.push(`${s.id}: family differs from registry`);
    expect(problems).toEqual([]);
  });
});

describe('every strategy: legal, deterministic, in palette and register', () => {
  const palettes = [PENTA, MAJOR, DORIAN, WHOLE, CHROM];
  for (const s of STRATEGIES) {
    it(s.id, () => {
      for (const iv of palettes) for (const bars of [0.5, 1, 2, 4]) for (const root of [0, 7]) {
        const i = inp(withRef(s.id, { bars, assistance: asst(iv, root), start: 7680 }));
        for (const seed of [1, 2, 3]) {
          const a = s.generate(i, seed);
          expect(s.generate(i, seed)).toEqual(a);
          expect(a.length, `${s.id} ${iv.length} ${bars}`).toBeGreaterThan(0);
          expect(a.length).toBeLessThanOrEqual(Math.round(bars * 16) + 1);
          legal(a, i);
        }
      }
      // narrow and odd registers never break it
      for (const [low, high] of [[64, 66], [40, 52], [80, 100], [60, 60]]) legal(s.generate(inp(withRef(s.id, { low, high, anchorPitch: (low + high) / 2 })), 9), inp({ low, high }));
      // density / surprise extremes
      for (const density of [0, 1]) for (const surprise of [0, 1]) legal(s.generate(inp(withRef(s.id, { density, surprise })), 4), inp());
    });
  }
  it('strategies that need a selection return nothing without one; optional ones work both ways', () => {
    for (const s of STRATEGIES) {
      if (s.needsRef) expect(s.generate(inp(), 1)).toEqual([]);
      if (s.refUse === 'optional') {
        const a = s.generate(inp(), 3);
        const b = s.generate(inp({ reference: REF }), 3);
        expect(a.length && b.length).toBeTruthy();
        expect(JSON.stringify(a)).not.toBe(JSON.stringify(b));
      }
    }
  });
  it('rerolls are different: ≥ 6 distinct phrases out of 10 seeds for every strategy', () => {
    for (const s of STRATEGIES) {
      const sigs = new Set(SEEDS.slice(0, 10).map((seed) => generateStrategy(s.id, inp(withRef(s.id)), seed).signature));
      expect(sigs.size, s.id).toBeGreaterThanOrEqual(6);
    }
  });
  it('generateStrategy avoids repeating the previous candidate', () => {
    const a = generateStrategy('l1-ostinato', inp(), 5);
    const b = generateStrategy('l1-ostinato', inp(), 5, a.signature);
    expect(b.signature).not.toBe(a.signature);
    expect(a.lengthTicks).toBe(7680);
  });
});

describe('each strategy keeps its promise (statistics over 24 seeds)', () => {
  const T = (id: string) => TABLE[id];
  const each = (id: string, f: (e: PhraseEvent[], seed: number) => boolean, min = 0.8, over: Partial<StrategyInput> = {}) => {
    const ok = SEEDS.filter((seed) => f(strategyById(id)!.generate(inp(withRef(id, over)), seed), seed)).length;
    expect(ok / SEEDS.length, id).toBeGreaterThanOrEqual(min);
  };
  const pc = (p: number) => ((p % 12) + 12) % 12;

  it('range: expand widens, contract narrows, gap-fill leaps then fills by steps', () => {
    expect(T('l1-expand').rangeGrowth).toBeGreaterThan(5);
    expect(T('l1-contract').rangeGrowth).toBeLessThan(-5);
    each('l1-gap-fill', (e) => e.some((x, i) => i + 2 < e.length && Math.abs(x.pitch - (i ? e[i - 1].pitch : x.pitch)) >= 0 && Math.abs(e[i + 1].pitch - x.pitch) >= 7 && Math.sign(e[i + 2].pitch - e[i + 1].pitch) === -Math.sign(e[i + 1].pitch - x.pitch) && Math.abs(e[i + 2].pitch - e[i + 1].pitch) <= 3));
  });
  it('form: question-answer ends open at half, home at the end; delayed answer has a long silence; cadence slows down to a long home note', () => {
    each('l1-question-answer', (e) => { const firstHalf = e.filter((x) => x.tick < 3840); return pc(firstHalf[firstHalf.length - 1].pitch) !== 0 && pc(e[e.length - 1].pitch) === 0; });
    each('l1-delayed-answer', (e) => Math.max(...e.slice(1).map((x, i) => x.tick - (e[i].tick + e[i].dur))) >= 960);
    each('l1-cadence', (e) => pc(e[e.length - 1].pitch) === 0 && e[e.length - 1].dur >= Math.max(...e.map((x) => x.dur)) && e[e.length - 1].vel < e[0].vel && e[e.length - 1].pitch < e[0].pitch);
    each('l1-return', (e) => pc(e[e.length - 1].pitch) === 0);
    expect(T('l1-cadence').endsHome).toBe(1);
  });
  it('form: return brings back the opening exactly; sentence repeats its idea once then breaks it up', () => {
    each('l1-return', (e) => {
      const a = e.filter((x) => x.tick < 1920).map((x) => `${x.tick % 1920}:${x.pitch}`);
      const z = e.filter((x) => x.tick >= 5760).map((x) => `${x.tick % 1920}:${x.pitch}`);
      return a.slice(0, -1).join() === z.slice(0, a.length - 1).join();
    }, 0.95);
    each('l1-sentence', (e) => {
      const a = e.filter((x) => x.tick < 1920); const b = e.filter((x) => x.tick >= 1920 && x.tick < 3840);
      return a.length === b.length && a.every((x, i) => b[i].tick - x.tick === 1920) && e.filter((x) => x.tick >= 3840).length >= a.length;
    }, 0.9);
  });
  it('call & echo: echoes are softer than calls and copy their rhythm', () => {
    each('l1-call-echo', (e) => {
      const calls = e.filter((x) => x.tick % 3840 < 1920); const echoes = e.filter((x) => x.tick % 3840 >= 1920);
      return echoes.length > 0 && Math.max(...echoes.map((x) => x.vel)) < Math.min(...calls.map((x) => x.vel)) && echoes.length === calls.length;
    }, 0.9);
  });
  it('motif: same rhythm keeps onsets per bar and changes pitches; same pitches keeps the row and changes the rhythm', () => {
    each('l1-same-rhythm', (e) => {
      const b0 = e.filter((x) => x.tick < 3840); const b1 = e.filter((x) => x.tick >= 3840);
      return b0.map((x) => x.tick).join() === b1.map((x) => x.tick - 3840).join() && b0.map((x) => x.pitch).join() !== b1.map((x) => x.pitch).join();
    });
    each('l1-same-pitches', (e) => {
      const b0 = e.filter((x) => x.tick < 3840); const b1 = e.filter((x) => x.tick >= 3840);
      return b0.map((x) => x.pitch).join() === b1.map((x) => x.pitch).join() && b0.map((x) => x.tick).join() !== b1.map((x) => x.tick - 3840).join();
    });
    each('l1-tail-change', (e) => {
      // four half-bar statements at the same height: same head, different last notes
      const parts = [0, 1, 2, 3].map((q) => e.filter((x) => Math.floor(x.tick / 1920) === q));
      const head = (xs: PhraseEvent[]) => xs.slice(0, Math.max(1, xs.length - 2)).map((x) => `${x.tick % 1920}:${x.pitch}`).join();
      return parts.every((p) => head(p) === head(parts[0])) && new Set(parts.map((p) => p[p.length - 1].pitch)).size >= 3;
    }, 0.9);
    each('l1-mirror', (e) => {
      const a = e.filter((x) => x.tick < 1920); const b = e.filter((x) => x.tick >= 1920 && x.tick < 3840);
      const dir = (xs: PhraseEvent[]) => xs.slice(1).map((x, i) => Math.sign(x.pitch - xs[i].pitch));
      const da = dir(a); const db = dir(b);
      return da.length === db.length && da.every((s, i) => s === -db[i]);
    }, 0.9);
  });
  it('ostinato repeats one cell; speech recites on one note; rests leave the downbeats empty', () => {
    expect(T('l1-ostinato').distinct).toBeLessThan(6);
    each('l1-ostinato', (e) => { const cell = e.slice(0, 4).map((x) => x.pitch).join(); return e.slice(4, 8).map((x) => x.pitch).join() === cell; });
    expect(T('l1-speech').repeat).toBeGreaterThan(0.45);
    expect(T('l1-rests').downbeat).toBe(0);
    expect(T('l1-rests').rest).toBeGreaterThan(0.45);
  });
  it('rhythm: hemiola moves in threes; odd groups accent off the four-grid; accent shift moves its loudest note', () => {
    expect(T('l1-hemiola').ioi3).toBeGreaterThan(0.6);
    each('l1-odd-groups', (e) => { const acc = e.filter((x) => x.vel > 0.8).map((x) => (x.tick % 3840) / 240); return acc.some((t) => t % 4 !== 0); }, 1);
    each('l1-accent-shift', (e) => {
      const loudPos = (bar: number) => e.filter((x) => Math.floor(x.tick / 3840) === bar && x.vel > 0.8).map((x) => x.tick % 960)[0];
      return loudPos(0) !== loudPos(1);
    }, 1);
    expect(T('l1-accent-shift').velSd).toBeGreaterThan(0.15);
  });
  it('fragment reuses the selection\'s intervals; contrast reverses its density and register', () => {
    each('l1-fragment', (e) => {
      const iv = e.slice(1).map((x, i) => x.pitch - e[i].pitch).join(',');
      const ref = REF.slice(1).map((x, i) => x.pitch - REF[i].pitch);
      // some 2-interval piece of the reference appears (in the palette, steps keep their size here)
      return ref.slice(1).some((x, i) => iv.includes(`${ref[i]},${x}`));
    });
    const dense = strategyStats('l1-contrast', { reference: REF_SLOW });
    const sparse = strategyStats('l1-contrast', { reference: REF });
    expect(dense.density).toBeGreaterThan(sparse.density * 2.5);
  });
});

describe('harmony strategies read the guide', () => {
  // C | Am | F | G, two beats each, known
  const chords: Array<[number[], number]> = [[[0, 4, 7], 0], [[9, 0, 4], 9], [[5, 9, 0], 5], [[7, 11, 2], 7]];
  const regions: GuideRegion[] = Array.from({ length: 8 }, (_, i) => ({ startTick: i * 1920, endTick: (i + 1) * 1920, core: chords[i % 4][0], color: [], bass: chords[i % 4][1], source: 'manual', confidence: 'known', sourceTrackIds: [] }));
  const guide = new GuideProvider(regions);
  const gi = (over: Partial<StrategyInput> = {}) => inp({ assistance: asst(MAJOR), guide, ...over });
  const coreAt = (t: number) => guide.at(t)!.core;
  const isCore = (p: number, t: number) => coreAt(t).includes(((p % 12) + 12) % 12);

  it('tension: strong-beat notes are non-chord tones that step into a chord tone', () => {
    let strong = 0; let leaning = 0;
    for (const seed of SEEDS) {
      const e = strategyById('l1-tension')!.generate(gi(), seed);
      legal(e, gi());
      for (let i = 0; i + 1 < e.length; i++) {
        // sounding at a strong beat (struck on it, or held over it = suspension)
        const beats = [0, 1920, 3840, 5760].filter((b) => e[i].tick <= b && e[i].tick + e[i].dur > b);
        for (const b of beats) {
          if (b === 5760) continue;
          strong++;
          if (!isCore(e[i].pitch, b) && isCore(e[i + 1].pitch, e[i + 1].tick) && Math.abs(e[i + 1].pitch - e[i].pitch) <= 2) leaning++;
        }
      }
    }
    expect(leaning / strong).toBeGreaterThan(0.6);
  });
  it('passing: chord tones on the beats, other notes between them', () => {
    let beats = 0; let core = 0; let off = 0; let offNon = 0;
    for (const seed of SEEDS) {
      const e = strategyById('l1-passing')!.generate(gi(), seed);
      for (const x of e) { if (x.tick % 960 === 0) { beats++; if (isCore(x.pitch, x.tick)) core++; } else { off++; if (!isCore(x.pitch, x.tick)) offNon++; } }
    }
    expect(core / beats).toBeGreaterThan(0.95);
    expect(offNon / off).toBeGreaterThan(0.4);
  });
  it('walking: one note per beat, the bass of each chord when it arrives', () => {
    for (const seed of SEEDS.slice(0, 8)) {
      const e = strategyById('l1-walking')!.generate(gi({ low: 36, high: 60 }), seed);
      expect(e.length).toBe(8);
      for (const x of e) if (x.tick % 1920 === 0) expect(((x.pitch % 12) + 12) % 12).toBe(guide.at(x.tick)!.bass);
    }
  });
  it('without a guide they still work from an implied chord, inside the palette', () => {
    for (const id of ['l1-tension', 'l1-passing', 'l1-walking']) for (const iv of [PENTA, MAJOR, WHOLE]) legal(strategyById(id)!.generate(inp({ assistance: asst(iv) }), 3), inp({ assistance: asst(iv) }));
  });
  it('with a guide, out-of-palette pitches are only chord tones of the known region', () => {
    const e = strategyById('l1-passing')!.generate(inp({ assistance: asst(PENTA), guide }), 8);
    for (const x of e) expect(PENTA.includes(((x.pitch % 12) + 12) % 12) || isCore(x.pitch, x.tick)).toBe(true);
  });
});

describe('strategies are measurably different from each other and from the personalities', () => {
  it('every new strategy is far from every other strategy and personality in feature space', () => {
    const ids = Object.keys(TABLE);
    const sd: Record<string, number> = {};
    const mu: Record<string, number> = {};
    for (const f of FEATURES) {
      const xs = ids.map((id) => TABLE[id][f]);
      mu[f] = xs.reduce((a, b) => a + b, 0) / xs.length;
      sd[f] = Math.sqrt(xs.reduce((a, b) => a + (b - mu[f]) ** 2, 0) / xs.length) || 1;
    }
    const z = (id: string) => FEATURES.map((f) => (TABLE[id][f] - mu[f]) / sd[f]);
    const dist = (a: string, b: string) => Math.sqrt(z(a).reduce((s, x, i) => s + (x - z(b)[i]) ** 2, 0));
    const near: Array<[string, string, number]> = [];
    for (const s of STRATEGIES) {
      let best: [string, number] = ['', Infinity];
      for (const o of ids) if (o !== s.id) { const d = dist(s.id, o); if (d < best[1]) best = [o, d]; }
      near.push([s.id, best[0], Math.round(best[1] * 100) / 100]);
    }
    if (process.env.PRINT_STRATEGY_STATS === '1') {
      console.log(JSON.stringify({ features: FEATURES, table: Object.fromEntries(ids.map((id) => [id, FEATURES.map((f) => Math.round(TABLE[id][f] * 100) / 100)])), nearest: near }, null, 0));
    }
    for (const [a, b, d] of near) expect(d, `${a} ~ ${b}`).toBeGreaterThan(1.2);
  });
});

describe('01 sketches (lib-01)', () => {
  it('8 new sketches with real structure: rests, answers or returns; strategy hints exist and match the sections', async () => {
    const { LIB01_SKETCHES, SKETCH_STRATEGY } = await import('../src/library/sketches-lib01');
    const { SKETCHES, BASE_SKETCHES, sectionTicks } = await import('../src/domain/sketch');
    expect(LIB01_SKETCHES.length).toBeGreaterThanOrEqual(8);
    expect(SKETCHES.length).toBe(BASE_SKETCHES.length + LIB01_SKETCHES.length);
    for (const sk of LIB01_SKETCHES) {
      expect(sk.id.startsWith('l1-'), sk.id).toBe(true);
      const hints = SKETCH_STRATEGY[sk.id];
      expect(hints?.length, sk.id).toBe(sk.sections.length);
      hints.forEach((h, i) => { if (h) { expect(strategyById(h), h).toBeTruthy(); expect(strategyById(h)!.needsRef).toBe(false); expect(sk.sections[i].kind).not.toBe('rest'); } });
      // more than one section, and some musical relation: a rest, an answer voice, or a repeated label (return)
      const labels = sk.sections.map((s) => s.label.split(' ')[0]);
      const related = sk.sections.some((s) => s.kind === 'rest' || s.kind === 'answer' || /再|回/.test(s.label)) || labels.length !== new Set(labels).size
        || sk.sections.slice(0, 3).every((s, i, a) => i === 0 || (s.demo?.density ?? 0) > (a[i - 1].demo?.density ?? 1)); // a build
      expect(sk.sections.length >= 3 && related, sk.id).toBe(true);
      // sections tile the clip without gaps
      expect(sk.sections[0].from).toBe(0);
      expect(sk.sections[sk.sections.length - 1].to).toBe(1);
      sk.sections.slice(1).forEach((s, i) => expect(s.from).toBeCloseTo(sk.sections[i].to, 9));
      // inside the clip, in order, at least a beat each, for 2 / 4 / 8 bars
      for (const len of [7680, 15360, 30720]) {
        let prev = 0;
        for (const sec of sk.sections) { const [x, y] = sectionTicks(sec, len); expect(x).toBeGreaterThanOrEqual(prev - 960); expect(y).toBeLessThanOrEqual(len); expect(y).toBeGreaterThan(x); prev = y; }
      }
    }
  });
});
