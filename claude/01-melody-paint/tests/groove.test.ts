import { describe, expect, it } from 'vitest';
import { expandGroove, GROOVES, BASE_GROOVES, hitsInRange, DEFAULT_GROOVE } from '../src/domain/grooves';
import { SKETCHES, sectionTicks, BASE_SKETCHES } from '../src/domain/sketch';
import { exportLibrary, importLibrary, privateToDef, stampFromSelection, stampToProject } from '../src/domain/privateStamps';
import { newProject } from '../src/domain/project';
import { exportWild, parseWild } from '../src/storage/wmf';

const base = { variant: 0, swing: null, density: 1, dynamics: 0.5 };

describe('grooves', () => {
  it('12 base presets (still first), every preset with variants, at least 12 distinct drum sounds across the base kit', () => {
    // Library Expansion Vol. 01 appends presets after the base 12; the base set itself must not change.
    expect(BASE_GROOVES.length).toBe(12);
    expect(GROOVES.slice(0, 12).map((g) => g.id)).toEqual(['velvet', 'jazz', 'funk', 'lazy', 'dream', 'bossa', 'arcade', 'ritual', 'broken', 'floating', 'cinematic', 'minimal']);
    expect(GROOVES.slice(0, 12)).toEqual(BASE_GROOVES);
    for (const g of GROOVES) expect(g.variants.length, g.id).toBeGreaterThanOrEqual(2);
    const voices = new Set(BASE_GROOVES.flatMap((g) => g.variants.flatMap((v) => Object.keys(v.steps))));
    expect(voices.size).toBeGreaterThanOrEqual(12);
  });
  it('every pattern is genuinely different (not one pattern at another speed)', () => {
    // applies to every preset, base and library alike
    const sigs = GROOVES.map((g) => JSON.stringify(expandGroove(g, base).hits.map((h) => [h.tick % 3840, h.voice])));
    expect(new Set(sigs).size).toBe(GROOVES.length);
    // the six P0 styles differ in kit and density
    const p0 = ['velvet', 'jazz', 'funk', 'lazy', 'arcade', 'minimal'].map((id) => expandGroove(GROOVES.find((g) => g.id === id)!, base));
    const kits = p0.map((e) => [...new Set(e.hits.map((h) => h.voice))].sort().join());
    expect(new Set(kits).size).toBe(6);
  });
  it('is deterministic, in range, with bounded swing and humanize', () => {
    for (const g of GROOVES) {
      const a = expandGroove(g, base);
      expect(expandGroove(g, base)).toEqual(a);
      expect(a.lengthTicks).toBe(g.bars * 3840);
      for (const h of a.hits) {
        expect(h.tick).toBeGreaterThanOrEqual(0);
        expect(h.tick).toBeLessThan(a.lengthTicks);
        expect(h.vel).toBeGreaterThan(0);
        expect(h.vel).toBeLessThanOrEqual(1);
      }
      const sw = expandGroove(g, { ...base, swing: 0.6 });
      for (const h of sw.hits) expect(h.tick).toBeLessThan(sw.lengthTicks);
    }
  });
  it('swing moves only the off-beat subdivisions, later', () => {
    const g = GROOVES.find((x) => x.id === 'arcade')!; // straight, no humanize
    const straight = expandGroove(g, { ...base, swing: 0 }).hits.filter((h) => h.voice === 'chipHat').map((h) => h.tick);
    const swung = expandGroove(g, { ...base, swing: 0.33 }).hits.filter((h) => h.voice === 'chipHat').map((h) => h.tick);
    // chipHat sits on 8ths (480 grid), the 240-grid swing leaves on-beat 8ths… hats at 0,480,... unchanged
    expect(swung).toEqual(straight);
    const funkStraight = expandGroove(GROOVES.find((x) => x.id === 'funk')!, { ...base, swing: 0 }).hits.filter((h) => h.voice === 'hatC');
    const funkSwung = expandGroove(GROOVES.find((x) => x.id === 'funk')!, { ...base, swing: 0.3 }).hits.filter((h) => h.voice === 'hatC');
    let moved = 0;
    funkSwung.forEach((h, i) => { if (h.tick !== funkStraight[i].tick) { moved++; expect(h.tick).toBeGreaterThan(funkStraight[i].tick); } });
    expect(moved).toBeGreaterThan(3);
  });
  it('density and dynamics change the actual hits', () => {
    const g = GROOVES.find((x) => x.id === 'velvet')!;
    expect(expandGroove(g, { ...base, density: 0.2 }).hits.length).toBeLessThan(expandGroove(g, base).hits.length);
    const flat = expandGroove(g, { ...base, dynamics: 0 }).hits.map((h) => h.vel);
    const wide = expandGroove(g, { ...base, dynamics: 1 }).hits.map((h) => h.vel);
    expect(Math.max(...wide) - Math.min(...wide)).toBeGreaterThan(Math.max(...flat) - Math.min(...flat));
  });
  it('phase locks to the clip: each hit exactly once per pass, a mid-bar loop end cuts cleanly', () => {
    const exp = expandGroove(GROOVES.find((x) => x.id === 'minimal')!, base);
    const all = hitsInRange(exp, 0, 15360);
    expect(all.length).toBe(exp.hits.length * 4);
    expect(new Set(all.map((h) => `${h.at}:${h.voice}`)).size).toBe(all.length);
    // split the same range into uneven windows: same hits, no doubles
    const parts = [[0, 1000], [1000, 5555], [5555, 9001], [9001, 15360]].flatMap(([a, b]) => hitsInRange(exp, a, b));
    expect(parts.map((h) => h.at)).toEqual(all.map((h) => h.at));
    // loop 0..5760 (1.5 bars): nothing at or after 5760
    expect(hitsInRange(exp, 0, 5760).every((h) => h.at < 5760)).toBe(true);
    // the reference check: four quarter-note woodblock ticks at 0, 960, 1920, 2880 would sit on beats
    const metro = { lengthTicks: 3840, hits: [0, 960, 1920, 2880, 240].map((t) => ({ tick: t, voice: 'woodLow' as const, vel: 0.5 })) };
    expect(hitsInRange(metro, 0, 3840).map((h) => h.at).sort((a, b) => a - b)).toEqual([0, 240, 960, 1920, 2880]);
  });
  it('defaults: off-beat snare is laid back in Velvet Groove', () => {
    const v = expandGroove(GROOVES.find((x) => x.id === 'velvet')!, DEFAULT_GROOVE);
    const backbeat = v.hits.filter((h) => h.voice === 'snare' && h.vel > 0.8).map((h) => h.tick);
    expect(backbeat.every((t) => t % 960 > 0)).toBe(true); // a little behind beats 2 and 4
  });
});

describe('sketches', () => {
  it('the 8 base sketches stay first and in order; every sketch keeps its sections inside the clip, in order', () => {
    expect(BASE_SKETCHES).toHaveLength(8);
    expect(SKETCHES.slice(0, 8).map((x) => x.id)).toEqual(BASE_SKETCHES.map((x) => x.id));
    for (const sk of SKETCHES) for (const len of [7680, 15360, 30720]) {
      let prev = 0;
      for (const sec of sk.sections) {
        const [a, b] = sectionTicks(sec, len);
        expect(a).toBeGreaterThanOrEqual(prev - 960);
        expect(b).toBeLessThanOrEqual(len);
        expect(b).toBeGreaterThan(a);
        prev = b;
      }
    }
  });
});

describe('private stamps', () => {
  const p = { ...newProject(), notes: [
    { id: 'a', trackId: 'lead', startTick: 137, durationTicks: 400, pitch: 60.25, velocity: 0.7, pitchCurve: [{ tickOffset: 0, semitones: 0 }, { tickOffset: 300, semitones: 1.5 }] },
    { id: 'b', trackId: 'lead', startTick: 700, durationTicks: 300, pitch: 64, velocity: 0.5 },
  ] };
  it('snapshots exact pitch, curves, velocity, off-grid onsets and keeps the rest', () => {
    const st = stampFromSelection(p, p.notes, '試試', 'lead');
    expect(st.events[0]).toMatchObject({ t: 0, p: 60.25, v: 0.7 });
    expect(st.events[0].curve).toEqual(p.notes[0].pitchCurve);
    expect(st.events[1].t).toBe(563);
    expect(st.lengthTicks).toBe(960);
    // independent of the project
    p.notes[1].pitch = 70;
    expect(st.events[1].p).toBe(64);
    p.notes[1].pitch = 64;
  });
  it('library round-trips; bad data is rejected', () => {
    const st = stampFromSelection(p, p.notes, '試試', 'deco');
    const back = importLibrary(exportLibrary([st]));
    expect(back.ok).toBe(true);
    if (back.ok) expect(back.stamps[0].events).toEqual(st.events);
    expect(importLibrary('{"format":"nope"}').ok).toBe(false);
    expect(importLibrary(exportLibrary([{ ...st, events: [{ t: 0, d: 1, p: 999, v: 1 }] }])).ok).toBe(false);
  });
  it('shares as an ordinary valid WMF melody; degree version is derived', () => {
    const st = stampFromSelection(p, p.notes, '分享', 'lead');
    expect(parseWild(exportWild(stampToProject(st))).errors).toEqual([]);
    expect(privateToDef(st).events.length).toBe(2);
  });
});
