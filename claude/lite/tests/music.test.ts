import { describe, expect, it } from 'vitest';
import { GENRES, PUBLIC_ORDER } from '../src/music/genres';
import { STEPS } from '../src/music/types';
import { buildScore, makeArrange, makeEnding, makeHarmony, makeMelodyA, makeMelodyB, makeRhythm, melodyCtx, SECTION, SONG_TICKS } from '../src/music/song';
import { melodyReport } from '../src/music/melody';
import { prog } from '../src/music/theory';
import { materials } from '../src/music/genres';

const SEEDS = [1, 7, 42];

describe('catalog', () => {
  it('public order is 餐酒館 → 音樂祭 → 異世界, city pop hidden', () => {
    expect(PUBLIC_ORDER.map((g) => GENRES[g].scene)).toEqual(['餐酒館', '音樂祭', '異世界']);
    expect(GENRES.citypop.public).toBe(false);
  });
  it('every genre has 9 materials per step with unique stable ids', () => {
    const all = new Set<string>();
    for (const g of Object.values(GENRES)) for (const s of STEPS) {
      const ms = materials(g, s);
      expect(ms.length, `${g.id} ${s}`).toBe(9);
      for (const m of ms) { expect(all.has(m.id), m.id).toBe(false); all.add(m.id); expect(m.name && m.desc && m.basis).toBeTruthy(); }
    }
    expect(all.size).toBe(216);
  });
  it('progressions parse to 4 bars', () => {
    for (const g of Object.values(GENRES)) for (const h of g.harmony) { prog(h.prog); prog(h.alt); }
  });
  it('melody rhythms are 4 bars of 16 sixteenths', () => {
    for (const g of Object.values(GENRES)) for (const m of g.melodyA) for (const r of m.design.rhythm) expect(r.length, m.id).toBe(16);
  });
});

describe('melody quality over every accompaniment', () => {
  for (const g of Object.values(GENRES)) {
    it(`${g.id}: strong beats on chord tones, no held avoid notes, no wild leaps, no crossing clashes`, () => {
      const problems: string[] = [];
      for (const hm of g.harmony) for (const seed of SEEDS) {
        const h = makeHarmony(g, hm, g.keys[seed % g.keys.length], seed);
        const ctx = melodyCtx(g, h);
        for (const am of g.melodyA) {
          const a = makeMelodyA(g, am, h, seed);
          const ra = melodyReport(a.notes, ctx);
          if (ra.strongOk < ra.strong || ra.avoidHeld || ra.maxLeap > (am.design.plan.includes('peak') ? 12 : 9) || ra.crossClash || ra.lo < g.lead.lo - 3 || ra.hi > g.lead.hi + 2) problems.push(`${hm.id} ${am.id} s${seed} ${JSON.stringify(ra)}`);
          for (const bm of g.melodyB) {
            const b = makeMelodyB(g, bm, h, a, seed);
            const rb = melodyReport(b.notes, ctx);
            const leapMax = bm.method === 'climax' || bm.method === 'riff' ? 12 : 9;
            if (rb.strongOk < rb.strong || rb.avoidHeld || rb.maxLeap > leapMax || rb.crossClash || rb.lo < g.lead.lo - 3 || rb.hi > g.lead.hi + 2) problems.push(`${hm.id} ${am.id}→${bm.id} s${seed} ${JSON.stringify(rb)}`);
          }
        }
      }
      expect(problems.slice(0, 12), `${problems.length} problems`).toEqual([]);
    });
  }
});

describe('whole piece', () => {
  for (const g of Object.values(GENRES)) {
    it(`${g.id}: 32 bars, endings only change the last section`, () => {
      const h = makeHarmony(g, g.harmony[1], g.keys[0], 3);
      const r = makeRhythm(g.rhythm[2], 3);
      const a = makeMelodyA(g, g.melodyA[2], h, 3);
      const b = makeMelodyB(g, g.melodyB[3], h, a, 3);
      const arr = makeArrange(g.arrange[4], 3);
      const scores = g.ending.map((e) => buildScore({ genre: g, harmony: h, rhythm: r, melA: a, melB: b, arrange: arr, ending: makeEnding(e, 3) }, e.kind));
      const head = (s: typeof scores[0]) => JSON.stringify([s.notes.filter((n) => n.t < 7 * SECTION), s.hits.filter((x) => x.t < 7 * SECTION)]);
      for (const s of scores) {
        expect(s.lengthTicks).toBe(SONG_TICKS);
        expect(s.notes.every((n) => n.t >= 0 && n.t + n.d <= SONG_TICKS && Number.isFinite(n.p) && n.v > 0)).toBe(true);
        expect(head(s)).toBe(head(scores[0]));
      }
      const tails = new Set(scores.map((s) => JSON.stringify([s.notes.filter((n) => n.t >= 7 * SECTION), s.hits.filter((x) => x.t >= 7 * SECTION), s.fade ?? null])));
      expect(tails.size).toBe(9);
    });
  }
});
