import { describe, expect, it } from 'vitest';
import { exportWild } from '@core/storage/wmf';
import { newProject } from '@core/domain/project';
import { refTrackIds } from '@core/harmony/model';
import { optionsFor, sketchShortcuts, stepsFor, spanFilled, type StepDef } from '../src/wizard/flow';
import { regionsOf } from '../src/app/ops';
import { reference } from '../src/eval/assets';

const blank = () => ({ ...newProject('w'), tempoBpm: 84 });
const mel = (p: ReturnType<typeof blank>) => JSON.stringify(p.notes.filter((n) => refTrackIds(p).includes(n.trackId)));

/** Walk the whole flow taking option k on every step (like a user pressing 下一步). */
function walk(p0: ReturnType<typeof blank>, k = 0, seed = 5) {
  let p = p0;
  const steps = stepsFor(p0);
  const seen: string[] = [];
  for (const st of steps) {
    if (st.kind === 'done') break;
    const opts = optionsFor(p, st, { seed, page: 0 });
    expect(opts.length, st.kind).toBeGreaterThanOrEqual(3);
    const o = opts[Math.min(k, opts.length - 1)];
    seen.push(`${st.kind}:${o.id}`);
    if (o.result) p = o.result;
  }
  return { p, seen, steps };
}

describe('02 wizard flow', () => {
  it('a blank 4-bar work: 身體感 → 聲音 → 3 colours → 調一格 → 演奏 → 結尾 → 完成', () => {
    const steps = stepsFor(blank());
    expect(steps.map((s) => s.kind)).toEqual(['feel', 'voice', 'colour', 'colour', 'colour', 'shape', 'play', 'ending', 'done']);
  });
  it('walking the flow makes a complete, valid piece: every bar coloured, groove and voice set', () => {
    for (const k of [0, 1, 2]) {
      const { p } = walk(blank(), k);
      const rs = regionsOf(p);
      expect(rs.length).toBe(4);
      for (let b = 0; b < 4; b++) expect(spanFilled(p, { start: b * 3840, end: (b + 1) * 3840 })).toBe(true);
      expect(() => JSON.parse(exportWild(p))).not.toThrow();
      for (const n of p.notes) expect(n.startTick + n.durationTicks).toBeLessThanOrEqual(p.lengthTicks);
    }
  });
  it('different choices make audibly different pieces', () => {
    const sig = (k: number) => regionsOf(walk(blank(), k).p).map((r) => `${r.bass}|${r.upper.join(',')}|${r.perf}`).join(' ');
    expect(new Set([sig(0), sig(1), sig(2)]).size).toBe(3);
  });
  it('options are real previews only: optionsFor never changes the work it is given', () => {
    const p = blank();
    const snap = JSON.stringify(p);
    for (const st of stepsFor(p)) optionsFor(p, st, { seed: 1, page: 1 });
    expect(JSON.stringify(p)).toBe(snap);
  });
  it('same seed and page → same options; another page → other options', () => {
    const p = walk(blank(), 0).p;
    const st = stepsFor(p).find((s) => s.kind === 'play') as StepDef;
    const ids = (page: number) => optionsFor(p, st, { seed: 3, page }).map((o) => o.id).join();
    expect(ids(0)).toBe(ids(0));
    expect(ids(1)).not.toBe(ids(0));
  });
  it('with an imported melody: colours follow the melody, which never changes', () => {
    const ref = reference();
    const { p, steps } = walk(ref, 1);
    expect(steps.filter((s) => s.kind === 'colour').length).toBe(1); // 2 bars: one colour step + ending
    expect(mel(p)).toBe(mel(ref));
    expect(regionsOf(p).length).toBe(2);
  });
  it('a sketch shortcut fills every remaining colour at once', () => {
    const p = walk(blank(), 0).p; // already full; take a fresh one with the first colour placed
    void p;
    const b = blank();
    const st = stepsFor(b).find((s) => s.kind === 'colour')!;
    const sk = sketchShortcuts(b, st, { seed: 2, page: 0 });
    expect(sk.length).toBe(3);
    for (const o of sk) { expect(regionsOf(o.result!).length).toBe(4); expect(o.jumpTo).toBe('shape'); }
  });
  it('「調一格」 changes only the target strip', () => {
    const p = walk(blank(), 0).p;
    const st = stepsFor(p).find((s) => s.kind === 'shape')!;
    for (const page of [0, 1, 2]) {
      for (const o of optionsFor(p, st, { seed: 4, page })) {
        const before = regionsOf(p);
        const after = regionsOf(o.result!);
        const changed = after.filter((r, i) => r.upper.join() !== before[i].upper.join() || r.bass !== before[i].bass || r.voicing.spread !== before[i].voicing.spread);
        expect(changed.length, o.id).toBe(1);
      }
    }
  });
});
