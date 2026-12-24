import { describe, expect, it } from 'vitest';
import { newGarden, spaceFor, addEnvironment, useEnvironment } from '../src/engine/garden';
import { presetEnv } from '../src/engine/envs';
import { extend } from '../src/engine/grow';
import { contourLine, isStrong, landingRhythm } from '../src/engine/phrase';
import type { Mel } from '../src/engine/types';

const seed: Mel = { lengthTicks: 7680, notes: [[240, 480, 60, 0.72], [960, 720, 64, 0.82], [1980, 360, 67, 0.65], [2460, 600, 65, 0.74], [3840, 720, 64, 0.78], [4800, 480, 62, 0.68], [5520, 960, 60, 0.8]].map(([t, d, p, v], i) => ({ id: 'g' + (i + 1), trackId: 'lead', startTick: t, durationTicks: d, pitch: p, velocity: v })) };
function world(id: string) {
  let g = newGarden('t');
  const env = presetEnv(id, 'e1')!;
  g = useEnvironment(addEnvironment(g, env), env.id);
  return { g, env, sp: spaceFor(g, seed, 15360) };
}
const pc = (p: number) => ((Math.round(p) % 12) + 12) % 12;

describe('phrase craft (garden-engine/2)', () => {
  it('a step in a chord world is a scale step, not a jump between chord tones', () => {
    const { sp } = world('bright');
    // bar 3 of 明亮溫室 is Am (A C E): from E4 one step up is F4 (the passing 4th), not A4
    expect(sp.step(64, 1, 7680 + 960)).toBe(65);
    // and a strong beat pulls F4 onto the chord (E4)
    expect(sp.fit(65, 7680, true)).toBe(64);
  });

  it('有人回答 lands home on a strong beat, held, after the untouched question', () => {
    const { sp, env } = world('bright');
    for (const seedN of [1, 2, 3, 4, 5, 6]) {
      const b = extend({ parent: seed, parentId: 'p', dir: 'answer', addTicks: 7680, space: sp, prefs: env.prefs, seed: seedN });
      for (const c of b.candidates) {
        const added = c.mel.notes.filter((n) => n.startTick >= 7680).sort((a, b) => a.startTick - b.startTick);
        const last = added[added.length - 1];
        expect(pc(last.pitch)).toBe(0);
        // the landing (before any world anticipation) is on beat 1 or 3, or one sixteenth before it
        expect([0, 1920].some((m) => { const x = last.startTick % 3840; return x === m || x === (m + 3840 - 240) % 3840; })).toBe(true);
        expect(last.durationTicks).toBeGreaterThanOrEqual(480);
        for (const n of seed.notes) expect(c.mel.notes.find((x) => x.id === n.id)).toEqual(n);
      }
    }
  });

  it('繼續說 restates the opening motif a step away (a sequence) and does not close on home', () => {
    const { sp, env } = world('bright');
    const b = extend({ parent: seed, parentId: 'p', dir: 'continue', addTicks: 7680, space: sp, prefs: env.prefs, seed: 11 });
    expect(b.candidates.length).toBeGreaterThan(0);
    for (const c of b.candidates) {
      const added = c.mel.notes.filter((n) => n.startTick >= 7680).sort((a, b) => a.startTick - b.startTick);
      // the motif's onsets come back at the same places in the bar
      expect(added.slice(0, 4).map((n) => n.startTick % 3840)).toEqual([240, 960, 1980, 2460].slice(0, Math.min(4, added.length)));
      expect(c.op.params?.tactic).toMatch(/模進/);
    }
  });

  it('contourLine keeps both ends, recovers leaps and never drones', () => {
    const { sp } = world('bright');
    const slots = Array.from({ length: 8 }, (_, i) => ({ t: 7680 + i * 480, d: 440, v: 0.6 }));
    const ps = contourLine(slots, 72, 60, 3, sp);
    expect(ps[0]).toBe(72);
    expect(ps[ps.length - 1]).toBe(60);
    for (let i = 2; i < ps.length; i++) expect(ps[i] === ps[i - 1] && ps[i] === ps[i - 2]).toBe(false);
    slots.forEach((s, i) => { if (isStrong(s.t, s.d) && i && i < ps.length - 1) expect(sp.coreAt(s.t)!.includes(pc(ps[i]))).toBe(true); });
  });

  it('landingRhythm puts one held note on the last downbeat and keeps a breath', () => {
    const r = landingRhythm([{ t: 0, d: 900, v: 0.6 }, { t: 960, d: 900, v: 0.6 }, { t: 4800, d: 900, v: 0.6 }], 0, 7680, false);
    const last = r[r.length - 1];
    expect(last.t).toBe(3840);
    expect(last.t + last.d).toBeLessThanOrEqual(7680 - 240);
    expect(r.every((s) => s.t < 3840 || s === last)).toBe(true);
  });
});
