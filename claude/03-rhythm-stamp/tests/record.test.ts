import { describe, expect, it } from 'vitest';
import { Recorder, commitPass, dropTake, passOf } from '../src/model/record';
import { newPattern } from '../src/model/pattern';

const P = 7680; // 2 bars

describe('loop recorder', () => {
  it('a pass is one pattern repetition; hits keep their exact played tick', () => {
    const r = new Recorder(P);
    expect(r.press('k', { cycle: 13, cycleIdx: 0, inCountIn: false }, 0.8)).toBeNull();
    expect(r.press('s', { cycle: 3851, cycleIdx: 0, inCountIn: false }, 0.6)).toBeNull();
    const done = r.press('k', { cycle: 5, cycleIdx: 1, inCountIn: false }, 0.8)!;
    expect(done.hits.map((h) => h.tick)).toEqual([13, 3851]);
    expect(done.voiceIds.sort()).toEqual(['k', 's']);
    expect(r.finish()!.hits.map((h) => h.tick)).toEqual([5]);
  });

  it('a cycle longer than the pattern holds several passes', () => {
    expect(passOf({ cycle: 9000, cycleIdx: 2, inCountIn: false }, P)).toEqual({ key: '2:1', tick: 9000 - P });
  });

  it('an early downbeat stays at the end of the pass it was played in', () => {
    const r = new Recorder(P);
    r.press('k', { cycle: P - 30, cycleIdx: 0, inCountIn: false }, 0.9);
    expect(r.finish()!.hits[0].tick).toBe(P - 30);
  });

  it('count-in: the last beat is a pickup at the pattern end, earlier presses are ignored', () => {
    const r = new Recorder(P);
    r.press('k', { cycle: -2000, cycleIdx: -1, inCountIn: true }, 0.9);
    r.press('s', { cycle: -200, cycleIdx: -1, inCountIn: true }, 0.9);
    r.press('h', { cycle: 100, cycleIdx: 0, inCountIn: false }, 0.5);
    const pass = r.finish()!;
    expect(r.ignored).toBe(1);
    expect(pass.hits.map((h) => [h.voiceId, h.tick])).toEqual([['s', P - 200], ['h', 100]]);
  });

  it('empty passes make no take; advance closes a pass without a press', () => {
    const r = new Recorder(P);
    r.advance({ cycle: 0, cycleIdx: 0, inCountIn: false });
    expect(r.advance({ cycle: 10, cycleIdx: 1, inCountIn: false })).toBeNull();
    r.press('k', { cycle: 20, cycleIdx: 1, inCountIn: false }, 0.5);
    expect(r.advance({ cycle: 0, cycleIdx: 2, inCountIn: false })!.hits).toHaveLength(1);
    expect(r.passes).toBe(1);
  });

  it('latency compensation moves presses earlier (wrapping); the take keeps the played tick and the amount', () => {
    const r = new Recorder(P, 48);
    r.press('k', { cycle: 20, cycleIdx: 0, inCountIn: false }, 0.5);
    const pass = r.finish()!;
    expect(pass.hits[0].tick).toBe(P - 28);
    const { p, take } = commitPass(newPattern('x', 2), pass, '第 1 遍', null, 48);
    expect(take.raw[0].tick).toBe(20);
    expect(take.latencyTicks).toBe(48);
    expect(p.hits[0]).toMatchObject({ tick: P - 28, raw: P - 28, takeId: take.id });
  });

  it('overdub merges the same voice at the same moment; re-record replaces only the chosen voice', () => {
    let p = { ...newPattern('x', 2), hits: [{ id: 'a', voiceId: 'k', tick: 0, velocity: 0.5 }, { id: 'b', voiceId: 's', tick: 3840, velocity: 0.5 }] };
    const r = new Recorder(P);
    r.press('k', { cycle: 5, cycleIdx: 0, inCountIn: false }, 0.9);
    r.press('h', { cycle: 480, cycleIdx: 0, inCountIn: false }, 0.4);
    const pass = r.finish()!;
    const over = commitPass(p, pass, 't1').p;
    expect(over.hits.filter((h) => h.voiceId === 'k')).toHaveLength(1);
    expect(over.hits).toHaveLength(3);
    const re = commitPass(p, pass, 't1', new Set(['s'])).p;
    expect(re.hits.some((h) => h.voiceId === 's')).toBe(false);
    p = over;
    expect(dropTake(p, p.takes[0].id).hits.map((h) => h.id).sort()).toEqual(['a', 'b']);
  });
});
