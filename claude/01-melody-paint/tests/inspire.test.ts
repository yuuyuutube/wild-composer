import { describe, expect, it } from 'vitest';
import { DEFAULT_PHRASE_OPTIONS, generateFromReference, generatePhrase, PERSONALITIES, type PhraseContext } from '../src/domain/phrase';
import { realizeStamp, STAMPS, type StampRole } from '../src/domain/stamps';
import { applyCandidate, buildCandidate, envKey, type Built, type DiceSpec, type StampSpec } from '../src/domain/inspire';
import { DEFAULT_MAGNET } from '../src/domain/magnet';
import { newProject } from '../src/domain/project';
import { isInScale } from '../src/domain/scales';
import { History } from '../src/domain/history';
import { exportWild, parseWild } from '../src/storage/wmf';
import type { Note, Project } from '../src/domain/types';

const PENTA = { pitchSnap: 'scale' as const, timeSnapTicks: 240, rootPitchClass: 0, scaleIntervals: [0, 2, 4, 7, 9] };
const ctx = (over: Partial<PhraseContext> = {}): PhraseContext => ({ assistance: PENTA, start: 0, anchorPitch: 64, low: 50, high: 78, ...over });
const legal = (evs: Array<{ tick: number; dur: number; pitch: number; vel: number }>, end = 15360) => {
  for (const e of evs) {
    expect(e.dur).toBeGreaterThan(0);
    expect(e.tick).toBeGreaterThanOrEqual(0);
    expect(e.tick + e.dur).toBeLessThanOrEqual(end);
    expect(e.pitch).toBeGreaterThanOrEqual(0);
    expect(e.pitch).toBeLessThanOrEqual(127);
    expect(e.vel).toBeGreaterThan(0);
    expect(e.vel).toBeLessThanOrEqual(1);
    expect(Number.isFinite(e.pitch)).toBe(true);
  }
};

describe('phrase generator', () => {
  for (const p of PERSONALITIES) {
    it(`${p.name}: legal, bounded, in palette, deterministic`, () => {
      const o = { ...DEFAULT_PHRASE_OPTIONS, personality: p.id };
      const a = generatePhrase(o, ctx(), 11);
      const b = generatePhrase(o, ctx(), 11);
      expect(b).toEqual(a);
      expect(a.events.length).toBeGreaterThan(0);
      expect(a.events.length).toBeLessThanOrEqual(40);
      legal(a.events, 7680);
      for (const e of a.events) expect(isInScale(e.pitch, 0, [0, 2, 4, 7, 9])).toBe(true);
      expect(Math.max(...a.events.map((e) => e.tick + e.dur))).toBeLessThanOrEqual(7680);
    });
  }
  it('10 rerolls are audibly different (contour / rhythm), not just the same notes', () => {
    const sigs = new Set<string>();
    let prev: string | undefined;
    for (let i = 0; i < 10; i++) {
      const ph = generatePhrase(DEFAULT_PHRASE_OPTIONS, ctx({ previous: prev }), 1000 + i);
      sigs.add(ph.signature);
      prev = ph.signature;
    }
    expect(sigs.size).toBeGreaterThanOrEqual(9);
  });
  it('personalities have their shape: gaze rises, sigh falls, run is dense, breathe is sparse', () => {
    const slope = (id: string, seed: number) => { const e = generatePhrase({ ...DEFAULT_PHRASE_OPTIONS, personality: id as never }, ctx(), seed).events; return e[e.length - 1].pitch - e[0].pitch; };
    let up = 0, down = 0;
    for (let s = 1; s <= 10; s++) { if (slope('gaze', s) > 0) up++; if (slope('sigh', s) < 0) down++; }
    expect(up).toBeGreaterThanOrEqual(8);
    expect(down).toBeGreaterThanOrEqual(8);
    const n = (id: string) => generatePhrase({ ...DEFAULT_PHRASE_OPTIONS, personality: id as never, bars: 1 }, ctx(), 5).events.length;
    expect(n('run')).toBeGreaterThan(n('breathe') * 3);
  });
  it('a very narrow register still yields legal notes (compressed, no infinite retry)', () => {
    const ph = generatePhrase({ ...DEFAULT_PHRASE_OPTIONS, personality: 'run' }, ctx({ low: 64, high: 65 }), 3);
    legal(ph.events);
    for (const e of ph.events) { expect(e.pitch).toBeGreaterThanOrEqual(64); expect(e.pitch).toBeLessThanOrEqual(65); }
  });
  it('zero gravity can produce slides and off-grid starts, never quantised by force', () => {
    const free = { pitchSnap: 'off' as const, timeSnapTicks: 0, rootPitchClass: 0, scaleIntervals: [0, 2, 4, 7, 9] };
    let curves = 0, offGrid = 0;
    for (let s = 1; s <= 8; s++) {
      const ph = generatePhrase({ ...DEFAULT_PHRASE_OPTIONS, personality: 'wave', surprise: 0.8 }, ctx({ assistance: free }), s);
      curves += ph.events.filter((e) => e.curve).length;
      offGrid += ph.events.filter((e) => e.tick % 60 !== 0).length;
      legal(ph.events);
    }
    expect(curves).toBeGreaterThan(0);
    expect(offGrid).toBeGreaterThan(0);
  });
  it('wild with "outside notes" opted in uses notes outside the palette; without it never', () => {
    let outside = 0, inside = 0;
    for (let s = 1; s <= 10; s++) {
      const w = generatePhrase({ ...DEFAULT_PHRASE_OPTIONS, surprise: 0.9, allowOutside: true }, ctx(), s);
      outside += w.events.filter((e) => !isInScale(e.pitch, 0, [0, 2, 4, 7, 9])).length;
      const n = generatePhrase({ ...DEFAULT_PHRASE_OPTIONS, surprise: 0.9, allowOutside: false }, ctx(), s);
      inside += n.events.filter((e) => !isInScale(e.pitch, 0, [0, 2, 4, 7, 9])).length;
    }
    expect(outside).toBeGreaterThan(0);
    expect(inside).toBe(0);
  });
});

const lead: Note[] = [
  { id: 'a', trackId: 'lead', startTick: 0, durationTicks: 460, pitch: 60, velocity: 0.7 },
  { id: 'b', trackId: 'lead', startTick: 480, durationTicks: 460, pitch: 62, velocity: 0.7 },
  { id: 'c', trackId: 'lead', startTick: 960, durationTicks: 900, pitch: 67, velocity: 0.7 },
  { id: 'd', trackId: 'lead', startTick: 1920, durationTicks: 1800, pitch: 64, velocity: 0.7 },
];

describe('context phrases keep something of the reference', () => {
  const base = { reference: lead, start: 3840, low: 50, high: 80, assistance: PENTA, surprise: 0.3, personality: 'any' as const };
  it('continue repeats the rhythm', () => {
    const ph = generateFromReference({ ...base, use: 'continue' }, 4);
    expect(ph.events.map((e) => e.tick - 3840)).toEqual(lead.map((n) => n.startTick));
  });
  it('vary keeps rhythm or contour', () => {
    for (let s = 1; s <= 6; s++) {
      const ph = generateFromReference({ ...base, use: 'vary' }, s);
      const sameRhythm = JSON.stringify(ph.events.map((e) => e.tick - 3840)) === JSON.stringify(lead.map((n) => n.startTick));
      const sameStartEnd = Math.round(ph.events[0].pitch) === 60;
      expect(sameRhythm || sameStartEnd).toBe(true);
    }
  });
  it('answer is sparser and ornament is quiet and higher', () => {
    const ans = generateFromReference({ ...base, use: 'answer' }, 9);
    expect(ans.events.length).toBeLessThanOrEqual(lead.length);
    const orn = generateFromReference({ ...base, use: 'ornament', start: 0 }, 2);
    expect(Math.max(...orn.events.map((e) => e.vel))).toBeLessThan(0.5);
    expect(Math.min(...orn.events.map((e) => e.pitch))).toBeGreaterThan(64);
  });
});

describe('stamps', () => {
  it('at least 16 stamps, 4 per role, all four roles present (29 designed)', () => {
    const by = (r: StampRole) => STAMPS.filter((s) => s.role === r).length;
    expect(STAMPS.length).toBeGreaterThanOrEqual(29);
    for (const r of ['lead', 'bg', 'deco', 'form'] as StampRole[]) expect(by(r)).toBeGreaterThanOrEqual(4);
  });
  it('the reference stamps match the spec in greenhouse C pentatonic', () => {
    const hill = realizeStamp(STAMPS.find((s) => s.id === 'hill')!, { anchorTick: 0, anchorPitch: 60, stretch: 1, steps: 0, variant: 0, assistance: PENTA, lengthTicks: 15360 });
    expect(hill.map((e) => [e.tick, e.dur, e.pitch])).toEqual([[0, 720, 60], [960, 480, 62], [1440, 720, 67], [2400, 480, 62], [2880, 480, 60]]);
    const period = realizeStamp(STAMPS.find((s) => s.id === 'period')!, { anchorTick: 3840, anchorPitch: 60, stretch: 1, steps: 0, variant: 0, assistance: PENTA, lengthTicks: 15360 });
    expect(period.map((e) => [e.tick, e.dur, e.pitch])).toEqual([[3840, 480, 64], [4800, 1440, 60]]);
  });
  it('every stamp realises legally in all three modes, stretched and mirrored, and keeps its rests', () => {
    const modes = [PENTA, { ...PENTA, pitchSnap: 'chromatic' as const }, { ...PENTA, pitchSnap: 'off' as const, timeSnapTicks: 0 }];
    for (const st of STAMPS) for (const a of modes) for (const stretch of [0.5, 1, 2]) {
      const evs = realizeStamp(st, { anchorTick: 1920, anchorPitch: 60.5, stretch, steps: 1, mirrorTime: stretch === 2, mirrorPitch: stretch === 0.5, variant: 0, assistance: a, lengthTicks: 15360 });
      legal(evs);
      if (a.pitchSnap === 'scale') for (const e of evs) if (!st.events.some((x) => 's' in x[2])) expect(isInScale(e.pitch, 0, [0, 2, 4, 7, 9])).toBe(true);
      if (stretch === 1 && evs.length > 1) expect(evs[0].tick).toBe(1920 + st.events[0][0]);
    }
  });
  it('zero gravity keeps a microtonal anchor instead of quantising it', () => {
    const evs = realizeStamp(STAMPS.find((s) => s.id === 'horizon')!, { anchorTick: 0, anchorPitch: 47.3, stretch: 1, steps: 0, variant: 0, assistance: { ...PENTA, pitchSnap: 'off', timeSnapTicks: 0 }, lengthTicks: 15360 });
    expect(evs[0].pitch).toBeCloseTo(47.3, 4);
  });
  it('relative stamps grow from the selected phrase and never modify it', () => {
    const copy = JSON.stringify(lead);
    const tail = realizeStamp(STAMPS.find((s) => s.id === 'tail')!, { anchorTick: 0, anchorPitch: 60, stretch: 1, steps: 0, variant: 0, assistance: PENTA, lengthTicks: 15360, reference: lead });
    expect(tail[0].tick).toBe(3720);
    expect(JSON.stringify(lead)).toBe(copy);
  });
  it('a stamp near the clip end is clipped, never past it', () => {
    const evs = realizeStamp(STAMPS.find((s) => s.id === 'stars')!, { anchorTick: 14000, anchorPitch: 72, stretch: 2, steps: 0, variant: 3, assistance: PENTA, lengthTicks: 15360 });
    legal(evs);
  });
});

const ctxB = { view: { low: 48, high: 76 }, magnet: DEFAULT_MAGNET, activeTrackId: 'lead', cursorTick: 0 };
const withLead = (): Project => ({ ...newProject(), notes: lead.map((n) => ({ ...n })) });

describe('candidates: preview is separate, accept is one atomic step', () => {
  it('building never touches the project; applying adds notes (and a new voice) in one change; undo restores all', () => {
    const p = withLead();
    const before = JSON.stringify(p);
    const spec: StampSpec = { kind: 'stamp', group: 'g1', stamp: STAMPS.find((s) => s.id === 'horizon')!, adapt: 'context', explicitHeight: false, stretch: 1, steps: 0, mirrorTime: false, mirrorPitch: false, variant: 0, refIds: [], overlap: 'layer' };
    const b = buildCandidate(p, spec, ctxB) as Built;
    expect(JSON.stringify(p)).toBe(before);
    expect(b.newTracks).toHaveLength(1);
    expect(b.notes.every((n) => n.trackId === b.newTracks[0].id)).toBe(true);
    // space magnet: background sits below the lead
    expect(Math.max(...b.notes.map((n) => n.pitch))).toBeLessThan(60);
    const h = new History();
    const next = applyCandidate(p, b, 'layer');
    h.push(p, 'stamp');
    expect(next.tracks).toHaveLength(2);
    expect(next.notes.filter((n) => n.trackId === 'lead')).toEqual(p.notes);
    const undone = h.undo(next)!;
    expect(JSON.stringify(undone)).toBe(before);
    expect(JSON.stringify(h.redo(undone))).toBe(JSON.stringify(next));
    // the accepted file is valid WMF
    expect(parseWild(exportWild(next)).errors).toEqual([]);
  });
  it('dice on an empty canvas makes a phrase; same seed → same notes; the base project is untouched', () => {
    const p = newProject();
    const spec: DiceSpec = { kind: 'dice', group: 'g2', use: 'inspire', options: DEFAULT_PHRASE_OPTIONS, seed: 42, refIds: [], steps: 0, overlap: 'layer' };
    const a = buildCandidate(p, spec, ctxB) as Built;
    const b = buildCandidate(p, spec, ctxB) as Built;
    expect(a.notes.length).toBeGreaterThan(1);
    expect(b.notes).toEqual(a.notes);
    expect(p.notes).toHaveLength(0);
  });
  it('dice does not silently overwrite: it finds the free space after existing notes', () => {
    const p = withLead();
    const spec: DiceSpec = { kind: 'dice', group: 'g3', use: 'inspire', options: { ...DEFAULT_PHRASE_OPTIONS, bars: 1 }, seed: 7, refIds: [], steps: 0, overlap: 'layer' };
    const b = buildCandidate(p, spec, ctxB) as Built;
    expect(b.start).toBeGreaterThanOrEqual(3720);
    expect(b.overlapCount).toBe(0);
  });
  it('context uses without a reference give a clear message, not a fake result', () => {
    const r = buildCandidate(newProject(), { kind: 'dice', group: 'g4', use: 'continue', options: DEFAULT_PHRASE_OPTIONS, seed: 1, refIds: [], steps: 0, overlap: 'layer' }, ctxB);
    expect('error' in r).toBe(true);
  });
  it('a full clip reports the lack of room instead of overwriting', () => {
    const p = { ...newProject(), notes: [{ id: 'x', trackId: 'lead', startTick: 0, durationTicks: 15360, pitch: 60, velocity: 0.5 }] };
    const b = buildCandidate(p, { kind: 'dice', group: 'g5', use: 'inspire', options: DEFAULT_PHRASE_OPTIONS, seed: 1, refIds: [], steps: 0, overlap: 'layer' }, ctxB) as Built;
    expect(b.message).toBeTruthy();
    expect(applyCandidate(p, b, 'layer').notes.find((n) => n.id === 'x')!.durationTicks).toBe(15360);
  });
  it('magnet on vs off changes the candidate; existing events stay identical either way', () => {
    const p = withLead();
    const spec: StampSpec = { kind: 'stamp', group: 'g6', stamp: STAMPS.find((s) => s.id === 'flash')!, adapt: 'context', explicitHeight: false, stretch: 1, steps: 0, mirrorTime: false, mirrorPitch: false, variant: 0, refIds: [], overlap: 'layer', anchorTick: 0 };
    const on = buildCandidate(p, spec, ctxB) as Built;
    const off = buildCandidate(p, spec, { ...ctxB, magnet: { ...DEFAULT_MAGNET, on: false } }) as Built;
    expect(JSON.stringify(on.notes.map((n) => [n.pitch, n.velocity]))).not.toBe(JSON.stringify(off.notes.map((n) => [n.pitch, n.velocity])));
    expect(applyCandidate(p, on, 'layer').notes.slice(0, 4)).toEqual(p.notes);
  });
  it('the environment key changes with tempo, palette or magnet (stale detection)', () => {
    const p = newProject();
    const k = envKey(p, DEFAULT_MAGNET);
    expect(envKey({ ...p, tempoBpm: 120 }, DEFAULT_MAGNET)).not.toBe(k);
    expect(envKey({ ...p, assistance: { ...p.assistance, scaleIntervals: [0, 3, 5, 7, 10] } }, DEFAULT_MAGNET)).not.toBe(k);
    expect(envKey(p, { ...DEFAULT_MAGNET, flavor: 'raw' })).not.toBe(k);
  });
});

describe('stacking stamps never pushes them off the clip', () => {
  it('background stamps accompany the selection; a late default spot is pulled back inside', () => {
    let p = withLead();
    const st = (id: string, refIds: string[] = []): StampSpec => ({ kind: 'stamp', group: `s-${id}-${refIds.length}`, stamp: STAMPS.find((s) => s.id === id)!, adapt: 'context', explicitHeight: false, stretch: 1, steps: 0, mirrorTime: false, mirrorPitch: false, variant: 0, refIds, overlap: 'layer' });
    // selection at the very end of the clip
    p = { ...p, notes: [...p.notes, { id: 'late', trackId: 'lead', startTick: 13440, durationTicks: 1900, pitch: 64, velocity: 0.6 }] };
    const hz = buildCandidate(p, st('horizon', ['late']), ctxB) as Built;
    expect(hz.start).toBe(11520); // bar 4, under the selection
    p = applyCandidate(p, hz, 'layer');
    const stars = buildCandidate(p, st('stars', hz.notes.map((n) => n.id)), ctxB) as Built;
    expect('error' in stars).toBe(false);
    expect(stars.end).toBeLessThanOrEqual(15360);
    expect(stars.notes.length).toBeGreaterThan(3);
  });
});

import { harmonize } from '../src/domain/magnet';
describe('harmony magnet (P1)', () => {
  const held: Note[] = [{ id: 'h', trackId: 'bg', startTick: 0, durationTicks: 3840, pitch: 48, velocity: 0.5 }];
  const tenseNote = [{ tick: 960, dur: 960, pitch: 66, vel: 0.7 }]; // F# over C: tritone (not in C pentatonic, use chromatic)
  const A = { pitchSnap: 'chromatic' as const, rootPitchClass: 0, scaleIntervals: [0, 2, 4, 7, 9] };
  it('soft: a long tense note over a held note moves to a steadier neighbour', () => {
    const out = harmonize(tenseNote, held, A, { ...DEFAULT_MAGNET, flavor: 'soft' });
    expect(out[0].pitch).not.toBe(66);
    expect([3, 4, 7, 8, 9, 0]).toContain(Math.abs(out[0].pitch - 48) % 12);
  });
  it('raw / surprise / zero gravity / magnet off leave the tension alone', () => {
    for (const m of [{ ...DEFAULT_MAGNET, flavor: 'raw' as const }, { ...DEFAULT_MAGNET, flavor: 'surprise' as const }, { ...DEFAULT_MAGNET, on: false }, { ...DEFAULT_MAGNET, harmony: false }]) {
      expect(harmonize(tenseNote, held, A, m)[0].pitch).toBe(66);
    }
    expect(harmonize(tenseNote, held, { ...A, pitchSnap: 'off' }, DEFAULT_MAGNET)[0].pitch).toBe(66);
  });
  it('short passing tones are not corrected', () => {
    const passing = [{ tick: 1080, dur: 120, pitch: 66, vel: 0.5 }];
    expect(harmonize(passing, held, A, DEFAULT_MAGNET)[0].pitch).toBe(66);
  });
});
