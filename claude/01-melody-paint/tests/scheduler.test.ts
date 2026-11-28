import { describe, expect, it } from 'vitest';
import { AudioEngine } from '../src/audio/engine';
import { makeRng } from '../src/domain/rng';

/** The scheduler maps elapsed ticks → clip pieces. Every note start must be hit exactly once per pass. */
describe('loop scheduling', () => {
  const run = (startTick: number, loop: { start: number; end: number } | null, total: number, starts: number[]) => {
    const eng = new AudioEngine() as unknown as { pieces: (s: unknown, a: number, b: number) => Array<{ a: number; b: number; eOff: number; iter: number }> };
    const session = { startTick, loop, lengthTicks: 15360 };
    const hits: Array<[number, number, number]> = []; // [start, iter, elapsed]
    const rng = makeRng(3);
    let e0 = 0;
    while (e0 < total) {
      const e1 = Math.min(total, e0 + 37 + rng.next() * 400); // uneven windows like real timer jitter
      for (const p of eng.pieces(session, e0, e1)) for (const s of starts) if (s >= p.a && s < p.b) hits.push([s, p.iter, s + p.eOff]);
      e0 = e1;
    }
    return hits;
  };

  it('loops the whole clip: each note once per pass, first note of each pass not lost, times increase', () => {
    const starts = [0, 480, 7000, 15359];
    const total = 15360 * 5;
    const hits = run(0, { start: 0, end: 15360 }, total, starts);
    expect(hits).toHaveLength(starts.length * 5);
    for (let i = 1; i < hits.length; i++) expect(hits[i][2]).toBeGreaterThan(hits[i - 1][2]);
    expect(hits.filter((h) => h[0] === 0).map((h) => h[2])).toEqual([0, 15360, 30720, 46080, 61440]);
  });

  it('starting mid-loop plays the rest, then whole loop passes', () => {
    const hits = run(4000, { start: 1920, end: 5760 }, 3840 * 3, [1920, 3000, 4500, 5000]);
    // first pass from 4000: 4500, 5000; then 3 notes... per full pass: 1920, 3000, 4500, 5000
    expect(hits.slice(0, 2).map((h) => h[0])).toEqual([4500, 5000]);
    expect(hits[2]).toEqual([1920, 1, 1760]);
    expect(hits.filter((h) => h[0] === 3000).length).toBe(3);
  });

  it('without loop it stops at the clip end', () => {
    const hits = run(0, null, 40000, [100, 15000]);
    expect(hits.map((h) => h[0])).toEqual([100, 15000]);
  });
});
