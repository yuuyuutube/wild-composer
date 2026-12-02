/**
 * LIBRARY EXPANSION VOL. 01 — harmony materials (playing styles, swatches,
 * 02 progression sketches). Programmatic checks only: legality, real musical
 * difference, family promises (a build builds, a fade fades, an anticipation is
 * not re-struck), metadata. Whether it sounds good is decided by ears.
 */
import { describe, expect, it } from 'vitest';
import { PERFORMANCES, perform, type PerfEvent, type PerfId } from '../src/harmony/performance';
import { LIB01_PATTERNS, LIB01_PERFS, PERF_META } from '../src/harmony/patterns-lib01';
import { SWATCHES, BASE_SWATCHES } from '../src/harmony/swatches';
import { LIB01_SWATCHES, SWATCH_META } from '../src/harmony/swatches-lib01';
import { SKETCHES, BASE_SKETCHES, buildSketch } from '../src/harmony/sketches';
import { LIB01_HSKETCHES, HSKETCH_META } from '../src/harmony/sketches-lib01';
import { voice, DEFAULT_VOICING } from '../src/harmony/voicing';
import { PERF_FAMILIES, SKETCH_FAMILIES, checkMeta } from '../src/library/meta';

const UP = [60, 64, 67, 71];
const BASS = 40;
const BASE_PERF_IDS = ['held', 'rain', 'ripple', 'swing', 'sparse', 'breath', 'cut'];
const m12 = (v: number) => ((v % 12) + 12) % 12;
const play = (id: PerfId, o: { up?: number[]; bass?: number | null; dur?: number; seed?: number; density?: number } = {}) =>
  perform(o.up ?? UP, o.bass === undefined ? BASS : o.bass, o.dur ?? 7680, id, o.seed ?? 9, { density: o.density ?? 0.5 });

describe('playing styles', () => {
  it('the 7 base styles stay first; about 23 new ones, all with patterns, unique ids', () => {
    expect(PERFORMANCES.slice(0, 7).map((p) => p.id)).toEqual(BASE_PERF_IDS);
    expect(LIB01_PERFS.length).toBeGreaterThanOrEqual(20);
    expect(new Set(PERFORMANCES.map((p) => p.id)).size).toBe(PERFORMANCES.length);
    for (const p of LIB01_PERFS) {
      expect(p.id.startsWith('l1-'), p.id).toBe(true);
      expect(LIB01_PATTERNS[p.id], p.id).toBeTruthy();
      expect(p.name.length >= 2 && p.name.length <= 4, `${p.id} name ${p.name}`).toBe(true);
      expect(p.hint.length).toBeGreaterThan(4);
    }
    expect(Object.keys(LIB01_PATTERNS).sort()).toEqual(LIB01_PERFS.map((p) => p.id).sort());
  });

  it('legal for any chord size, with or without a bass, any length: inside the strip, only chord pitches, never silent', () => {
    const bad: string[] = [];
    const chords = [[64], [60, 67], [60, 64, 67], UP, [55, 60, 64, 67, 71], [52, 55, 60, 62, 66, 69]];
    for (const p of LIB01_PERFS) for (const up of chords) for (const bass of [36, null]) for (const dur of [480, 1800, 3840, 5760, 11520]) for (const density of [0, 0.5, 1]) {
      const ev = perform(up, bass, dur, p.id, 3, { density });
      if (!ev.length) bad.push(`${p.id} silent n=${up.length} dur=${dur}`);
      for (const e of ev) {
        if (e.start < 0 || e.start + e.dur > dur || e.dur < 30) bad.push(`${p.id} out ${e.start}+${e.dur}/${dur}`);
        if (e.role === 'upper' && !up.includes(e.pitch)) bad.push(`${p.id} foreign ${e.pitch}`);
        if (e.role === 'bass' && e.pitch !== bass) bad.push(`${p.id} bad bass ${e.pitch}`);
        if (!(e.vel > 0 && e.vel <= 1)) bad.push(`${p.id} vel ${e.vel}`);
      }
    }
    expect(bad.slice(0, 10)).toEqual([]);
  });

  it('a pitch is never struck while it still sounds (re-strikes cut, anticipations absorb)', () => {
    const bad: string[] = [];
    for (const p of LIB01_PERFS) for (const seed of [1, 9, 77]) {
      const ev = perform(UP, BASS, 15360, p.id, seed);
      const by = new Map<string, PerfEvent[]>();
      for (const e of ev) { const k = `${e.role}${e.pitch}`; by.set(k, [...(by.get(k) ?? []), e]); }
      for (const list of by.values()) for (let i = 1; i < list.length; i++) if (list[i].start < list[i - 1].start + list[i - 1].dur) bad.push(`${p.id} overlap at ${list[i].start}`);
    }
    expect(bad).toEqual([]);
  });

  it('every style is substantially different from every other (voices × onsets over two bars)', () => {
    const sig = (id: PerfId) => new Set(play(id).map((e) => `${e.role[0]}${e.pitch}@${Math.round(e.start / 120)}`));
    const jac = (a: Set<string>, b: Set<string>) => { let i = 0; for (const x of a) if (b.has(x)) i++; return i / (a.size + b.size - i); };
    const sigs = PERFORMANCES.map((p) => [p.id, sig(p.id)] as const);
    const close: string[] = [];
    for (let i = 0; i < sigs.length; i++) for (let j = i + 1; j < sigs.length; j++) {
      if (BASE_PERF_IDS.includes(sigs[i][0]) && BASE_PERF_IDS.includes(sigs[j][0])) continue;
      const s = jac(sigs[i][1], sigs[j][1]);
      if (s >= 0.75) close.push(`${sigs[i][0]} ~ ${sigs[j][0]} ${s.toFixed(2)}`);
    }
    expect(close).toEqual([]);
  });

  it('deterministic per seed; per-bar variation is real where a style has several bars', () => {
    for (const p of LIB01_PERFS) expect(play(p.id, { seed: 4 })).toEqual(play(p.id, { seed: 4 }));
    const bar = (ev: PerfEvent[], b: number) => ev.filter((e) => e.start >= b * 3840 - 40 && e.start < (b + 1) * 3840 - 40).map((e) => `${e.pitch}@${Math.round((e.start - b * 3840) / 120)}`).join(' ');
    for (const p of LIB01_PERFS) {
      const pat = LIB01_PATTERNS[p.id];
      if (pat.bars.length < 2 || pat.pick === 'seed') continue;
      const ev = play(p.id, { dur: 4 * 3840 });
      expect(bar(ev, 0), p.id).not.toEqual(bar(ev, 1));
    }
  });

  it('a build really builds and a fade really fades (event count and loudness across the strip)', () => {
    const third = (ev: PerfEvent[], k: number, dur: number) => ev.filter((e) => e.start >= (k * dur) / 3 && e.start < ((k + 1) * dur) / 3);
    // energy = sum of velocities (more notes and/or louder ones); peak = the loudest hit
    const loud = (ev: PerfEvent[]) => ev.reduce((s, e) => s + e.vel, 0);
    const peak = (ev: PerfEvent[]) => Math.max(...ev.map((e) => e.vel));
    const dur = 4 * 3840;
    const b = play('l1-build', { dur }); const f = play('l1-fade', { dur });
    expect(third(b, 2, dur).length).toBeGreaterThan(third(b, 0, dur).length * 2);
    expect(loud(third(b, 2, dur))).toBeGreaterThan(loud(third(b, 0, dur)));
    expect(peak(third(b, 2, dur))).toBeGreaterThan(peak(third(b, 0, dur)));
    expect(third(f, 0, dur).length).toBeGreaterThan(third(f, 2, dur).length * 2);
    expect(loud(third(f, 2, dur))).toBeLessThan(loud(third(f, 0, dur)));
    expect(peak(third(f, 2, dur))).toBeLessThan(peak(third(f, 0, dur)));
    // the fade ends on the two outer sounds only: bass and the top voice
    expect(new Set(third(f, 2, dur).map((e) => e.pitch))).toEqual(new Set([BASS, 71]));
  });

  it('density adds or removes the optional layers, never the core of a style', () => {
    for (const id of ['l1-build', 'l1-fade', 'l1-call-answer', 'l1-arp-down'] as PerfId[]) {
      const thin = play(id, { density: 0 }); const busy = play(id, { density: 1 });
      expect(busy.length, id).toBeGreaterThan(thin.length);
      expect(thin.length, id).toBeGreaterThan(0);
    }
  });

  it('an anticipation is tied over the bar line instead of re-striking the downbeat', () => {
    const ev = play('l1-push', { dur: 3 * 3840 });
    const upperAtBar2 = ev.filter((e) => e.role === 'upper' && Math.abs(e.start - 3840) < 60);
    expect(upperAtBar2).toEqual([]);
    expect(ev.some((e) => e.role === 'upper' && e.start < 3840 && e.start + e.dur > 3840 + 240)).toBe(true);
  });

  it('every style has valid metadata, and every playing-style family is used', () => {
    const problems: string[] = [];
    for (const p of PERFORMANCES) {
      const m = PERF_META[p.id];
      if (!m) { problems.push(`${p.id} no meta`); continue; }
      if (m.kind !== 'perf' || m.id !== p.id) problems.push(`${p.id} kind/id`);
      problems.push(...checkMeta(m).map((x) => `${p.id} ${x}`));
      if ((m.added === 'base') !== BASE_PERF_IDS.includes(p.id)) problems.push(`${p.id} added flag`);
    }
    expect(problems).toEqual([]);
    expect(Object.keys(PERF_META).length).toBe(PERFORMANCES.length);
    for (const f of Object.keys(PERF_FAMILIES)) expect(PERFORMANCES.some((p) => PERF_META[p.id].family === f), f).toBe(true);
  });
});

describe('swatches', () => {
  it('base swatches first and unchanged in order; about 32 new ones in all five families', () => {
    expect(SWATCHES.slice(0, BASE_SWATCHES.length)).toEqual(BASE_SWATCHES);
    expect(LIB01_SWATCHES.length).toBeGreaterThanOrEqual(28);
    for (const f of ['bright', 'soft', 'dream', 'tension', 'still']) expect(LIB01_SWATCHES.filter((s) => s.family === f).length, f).toBeGreaterThanOrEqual(3);
  });
  it('plain short names, a hint, a theory note and a distinct colour for every new swatch', () => {
    const colours = new Set<string>();
    for (const s of SWATCHES) {
      expect(colours.has(s.color.toUpperCase()), `${s.id} colour`).toBe(false);
      colours.add(s.color.toUpperCase());
    }
    for (const s of LIB01_SWATCHES) {
      expect(s.id.startsWith('l1-')).toBe(true);
      expect(s.name.length >= 2 && s.name.length <= 4, `${s.id} ${s.name}`).toBe(true);
      expect(/^#[0-9A-F]{6}$/i.test(s.color)).toBe(true);
      expect(s.hint.length && s.theory.length).toBeTruthy();
      expect(s.kind).toBeUndefined();
    }
  });
  it('each new swatch really voices differently from every other swatch (close and open, several roots)', () => {
    const bad: string[] = [];
    for (const spread of ['close', 'open'] as const) for (const root of [0, 5, 9]) {
      const seen = new Map<string, string>();
      for (const s of SWATCHES) {
        if (!s.intervals.length || s.kind === 'home') continue;
        const k = voice(s.intervals, root, { ...DEFAULT_VOICING, spread }).upper.join('.');
        if (seen.has(k) && s.id.startsWith('l1-')) bad.push(`${spread}@${root}: ${s.id} = ${seen.get(k)}`);
        if (!seen.has(k)) seen.set(k, s.id);
      }
    }
    expect(bad).toEqual([]);
  });
  it('no new swatch repeats the pitch-class set of another swatch (the voicer could make them identical)', () => {
    const key = (iv: number[]) => [...new Set(iv.map(m12))].sort((a, b) => a - b).join('.');
    for (const s of LIB01_SWATCHES) {
      const twin = SWATCHES.find((o) => o.id !== s.id && o.intervals.length && key(o.intervals) === key(s.intervals));
      expect(twin?.id, s.id).toBeUndefined();
    }
  });
  it('the voicer keeps every new colour: all its pitch classes sound at the default voicing', () => {
    for (const s of LIB01_SWATCHES) {
      const v = voice(s.intervals, 2, DEFAULT_VOICING);
      const pcs = new Set(v.upper.map(m12));
      for (const i of s.intervals) expect(pcs.has(m12(2 + i)), `${s.id} loses ${i}`).toBe(true);
    }
  });
  it('every swatch has metadata; spacing variants name an existing parent', () => {
    for (const s of SWATCHES) { const m = SWATCH_META[s.id]; expect(m, s.id).toBeTruthy(); expect(checkMeta(m)).toEqual([]); expect(m.family).toBe(s.family); }
    for (const m of Object.values(SWATCH_META)) if (m.parent) expect(SWATCHES.some((s) => s.id === m.parent!.id), `${m.id} parent`).toBe(true);
  });
});

describe('progression sketches (02)', () => {
  const MAJOR = [0, 2, 4, 5, 7, 9, 11];
  it('base sketches first; new ones have four slots and only reference existing swatches', () => {
    expect(SKETCHES.slice(0, BASE_SKETCHES.length).map((s) => s.id)).toEqual(BASE_SKETCHES.map((s) => s.id));
    expect(LIB01_HSKETCHES.length).toBeGreaterThanOrEqual(8);
    for (const s of LIB01_HSKETCHES) {
      expect(s.id.startsWith('l1-')).toBe(true);
      expect(s.slots.length).toBe(4);
      for (const sl of s.slots) for (const id of sl.ids ?? []) expect(SWATCHES.some((x) => x.id === id), `${s.id} ${id}`).toBe(true);
      if (s.perf) expect(PERFORMANCES.some((p) => p.id === s.perf), `${s.id} perf`).toBe(true);
    }
  });
  it('each new sketch keeps its compositional promise on real output', () => {
    const run = (id: string, root = 0, seed = 3) => buildSketch(SKETCHES.find((s) => s.id === id)!, { lengthTicks: 4 * 3840, melody: [], root, scale: MAJOR, mode: 'greenhouse', seed });
    for (const root of [0, 7]) for (const seed of [1, 3, 8]) {
      // pedal: the bass never moves
      const pj = run('l1-pedal-journey', root, seed);
      expect(new Set(pj.map((c) => c.bass === null ? null : m12(c.bass))).size).toBe(1);
      // mirror: bar 3 is bar 2's colour, bar 4 is bar 1's colour
      const mi = run('l1-mirror', root, seed);
      expect(mi[2].swatch.id).toBe(mi[1].swatch.id); expect(mi[3].swatch.id).toBe(mi[0].swatch.id); expect(mi[3].root).toBe(mi[0].root);
      // climb: roots rise by semitones into home
      expect(run('l1-chromatic-climb', root, seed).map((c) => m12(c.root - root))).toEqual([9, 10, 11, 0]);
      // plagal: IV before home, coloured minor
      const pl = run('l1-plagal-home', root, seed);
      expect(m12(pl[2].root - root)).toBe(5); expect(pl[2].intervals.some((i) => i % 12 === 3)).toBe(true); expect(m12(pl[3].root - root)).toBe(0);
      // modal shift: same root turns minor, then bVII and bVI
      expect(run('l1-modal-shift', root, seed).map((c) => m12(c.root - root))).toEqual([0, 0, 10, 8]);
      // echo: a silent bar, then the first colour again, thinner
      const ec = run('l1-echo', root, seed);
      expect(ec.map((c) => c.start)).toEqual([0, 7680, 11520]);
      expect(ec[1].swatch.id).toBe(ec[0].swatch.id); expect(ec[1].upper.length).toBeLessThanOrEqual(ec[0].upper.length);
      // bloom: grows wider
      const bl = run('l1-slow-bloom', root, seed);
      expect(bl[3].upper[bl[3].upper.length - 1] - bl[3].upper[0]).toBeGreaterThan(bl[0].upper[bl[0].upper.length - 1] - bl[0].upper[0]);
      // ladder: roots climb by fourths
      const la = run('l1-tension-ladder', root, seed);
      expect(m12(la[1].root - la[0].root)).toBe(5); expect(m12(la[2].root - la[1].root)).toBe(5);
    }
  });
  it('every 02 sketch has valid metadata and every sketch family is used', () => {
    for (const s of SKETCHES) { const m = HSKETCH_META[s.id]; expect(m, s.id).toBeTruthy(); expect(checkMeta(m)).toEqual([]); }
    for (const f of Object.keys(SKETCH_FAMILIES)) expect(SKETCHES.some((s) => HSKETCH_META[s.id].family === f), f).toBe(true);
  });
});
