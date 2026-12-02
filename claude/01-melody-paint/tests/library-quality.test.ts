/**
 * LIBRARY EXPANSION VOL. 01 — quality gate for 01 / core materials (§13).
 * Programmatic checks only (legality, duplicates, range, loop seams, claimed
 * use, adaptation, metadata). Audio checks (peaks, clipping, loudness) are done
 * by rendering in the eval page; subjective quality is the user's ears.
 */
import { describe, expect, it } from 'vitest';
import { STAMPS, BASE_STAMPS, realizeStamp, type StampDef } from '../src/domain/stamps';
import { GROOVES, BASE_GROOVES, expandGroove, type DrumVoice } from '../src/domain/grooves';
import { TIMBRES, HARMONY_TIMBRES } from '../src/audio/patches';
import { SWATCHES } from '../src/harmony/swatches';
import { SKETCHES } from '../src/domain/sketch';
import { SKETCHES as HSKETCHES } from '../src/harmony/sketches';
import { STAMP_META } from '../src/library/stamps-lib01';
import { GROOVE_META } from '../src/library/grooves-lib01';
import { TIMBRE_META } from '../src/library/timbres-lib01';
import { SWATCH_META } from '../src/harmony/swatches-lib01';
import { SKETCH_META } from '../src/library/sketches-lib01';
import { HSKETCH_META } from '../src/harmony/sketches-lib01';
import { checkMeta, type MaterialMeta } from '../src/library/meta';
import { EXTRA_DRUM_VOICES } from '../src/audio/drums';

const EXTRA_VOICES = new Set<string>(EXTRA_DRUM_VOICES);

const metaOk = (items: Array<{ id: string }>, meta: Record<string, MaterialMeta>, kind: string) => {
  const problems: string[] = [];
  for (const it of items) {
    const m = meta[it.id];
    if (!m) { problems.push(`${kind}:${it.id} has no metadata`); continue; }
    if (m.id !== it.id || m.kind !== kind) problems.push(`${kind}:${it.id} meta id/kind mismatch`);
    for (const p of checkMeta(m)) problems.push(`${kind}:${it.id} ${p}`);
  }
  for (const id of Object.keys(meta)) if (!items.some((x) => x.id === id)) problems.push(`${kind}: metadata for unknown id ${id}`);
  return problems;
};
const uniqueIds = (items: Array<{ id: string }>) => items.length === new Set(items.map((x) => x.id)).size;

// ── stamps ──
const val = (c: { d: number } | { s: number }) => ('d' in c ? c.d : c.s * 0.58);
/** Rhythm + contour, independent of transposition, tempo stretch and velocity. */
const stampShape = (s: StampDef) => {
  const len = s.lengthTicks;
  const ev = [...s.events].sort((a, b) => a[0] - b[0]);
  const base = ev.length ? val(ev[0][2]) : 0;
  return ev.map((e) => `${Math.round((e[0] / len) * 96)}:${Math.round((e[1] / len) * 96)}:${Math.round((val(e[2]) - base) * 2)}`).join(' ');
};

describe('stamps', () => {
  it('ids unique; every stamp legal (times, lengths, velocities, range)', () => {
    expect(uniqueIds(STAMPS)).toBe(true);
    for (const s of STAMPS) {
      expect(s.lengthTicks % (s.relative ? 60 : 240), s.id).toBe(0);
      expect(s.events.length, s.id).toBeGreaterThan(0);
      for (const [t, d, c, v] of s.events) {
        expect(t >= 0 && d >= 30 && t + d <= s.lengthTicks, `${s.id} event ${t}+${d}`).toBe(true);
        expect(v > 0 && v <= 1, `${s.id} velocity`).toBe(true);
        expect(Number.isFinite(val(c)), s.id).toBe(true);
      }
      const vs = s.events.map((e) => val(e[2]));
      expect(Math.max(...vs) - Math.min(...vs), `${s.id} span`).toBeLessThanOrEqual(15);
    }
  });
  it('no stamp is a transposed / re-timed / re-weighted copy of another', () => {
    const seen = new Map<string, string>();
    const dups: string[] = [];
    for (const s of STAMPS) { if (s.relative) continue; const k = `${s.role}|${stampShape(s)}`; if (seen.has(k)) dups.push(`${s.id} = ${seen.get(k)}`); else seen.set(k, s.id); }
    expect(dups).toEqual([]);
  });
  it('family promises are kept (questions stay open, answers and endings settle, rising rises, falling falls, leaps leap)', () => {
    const bad: string[] = [];
    for (const s of STAMPS) {
      const m = STAMP_META[s.id];
      if (!m || s.relative) continue;
      const ev = [...s.events].sort((a, b) => a[0] - b[0]);
      const first = val(ev[0][2]); const last = val(ev[ev.length - 1][2]);
      const lastDur = ev[ev.length - 1][1];
      const steps = ev.slice(1).map((e, i) => val(e[2]) - val(ev[i][2]));
      switch (m.family) {
        // 'd' units are palette steps; home = 0 or one octave (5 steps in a pentatonic palette, 7 in a seven-note one)
        case 'question': case 'tobe': if ([0, 5, -5, 7, -7].includes(last)) bad.push(`${s.id}: ends at home`); break;
        case 'answer': case 'ending': if (![0, 5, -5, 7, -7].includes(last)) bad.push(`${s.id}: ends at ${last}, not home`); if (m.family === 'ending' && lastDur < 480) bad.push(`${s.id}: ending too short`); break;
        case 'rising': if (!(last - first >= 2)) bad.push(`${s.id}: does not rise`); break;
        case 'falling': if (!(first - last >= 2)) bad.push(`${s.id}: does not fall`); break;
        case 'leap': if (!steps.some((x) => Math.abs(x) >= 3)) bad.push(`${s.id}: no leap`); break;
        case 'sigh': if (!ev.some((e) => e[1] >= 720)) bad.push(`${s.id}: no long note`); break;
        case 'ostinato': case 'riff': case 'bass': if (s.lengthTicks % 960 !== 0) bad.push(`${s.id}: loop not on a beat`); break;
      }
    }
    expect(bad).toEqual([]);
  });
  it('adapting to another palette keeps the contour (direction of every step)', () => {
    const palettes = [[0, 2, 4, 7, 9], [0, 2, 3, 5, 7, 8, 10], [0, 2, 4, 5, 7, 9, 11]];
    const bad: string[] = [];
    for (const s of STAMPS) {
      if (s.relative) continue;
      const want = [...s.events].sort((a, b) => a[0] - b[0]).map((e) => val(e[2]));
      for (const sc of palettes) {
        const r = realizeStamp(s, { anchorTick: 0, anchorPitch: 67, stretch: 1, steps: 0, mirrorTime: false, mirrorPitch: false, variant: 0, assistance: { pitchSnap: 'scale', timeSnapTicks: 240, rootPitchClass: 0, scaleIntervals: sc }, lengthTicks: 8 * 3840 });
        const got = [...r].sort((a, b) => a.tick - b.tick).map((e) => e.pitch);
        let agree = 0; let n = 0;
        for (let i = 1; i < Math.min(want.length, got.length); i++) { const a = Math.sign(want[i] - want[i - 1]); const b = Math.sign(got[i] - got[i - 1]); if (a !== 0) { n++; if (a === b) agree++; } }
        if (n && agree / n < 0.8) bad.push(`${s.id} in ${sc.join('.')}: ${agree}/${n}`);
      }
    }
    expect(bad).toEqual([]);
  });
  it('every stamp has valid metadata (base ones too)', () => { expect(metaOk(STAMPS, STAMP_META, 'stamp')).toEqual([]); });
  it('base stamps are still first and unchanged in order', () => { expect(STAMPS.slice(0, BASE_STAMPS.length).map((s) => s.id)).toEqual(BASE_STAMPS.map((s) => s.id)); });
});

// ── grooves ──
const KNOWN_VOICES = new Set<DrumVoice>(['kick', 'kickSoft', 'chipKick', 'taiko', 'snare', 'snareSoft', 'brush', 'clap', 'rim', 'chipSnare', 'hatC', 'hatO', 'hatSoft', 'chipHat', 'ride', 'shaker', 'tomLow', 'conga', 'woodLow', 'woodHigh', 'knock']);
describe('grooves', () => {
  it('ids unique; patterns legal (digits / rests, grid divides the loop, ≥ 2 voices)', () => {
    expect(uniqueIds(GROOVES)).toBe(true);
    for (const g of GROOVES) {
      const len = g.bars * 3840;
      expect(g.variants.length, g.id).toBeGreaterThan(0);
      expect(g.suggestedBpm >= 40 && g.suggestedBpm <= 200, g.id).toBe(true);
      for (const v of g.variants) {
        expect(Object.keys(v.steps).length, `${g.id} ${v.name}`).toBeGreaterThanOrEqual(2);
        for (const [voice, str] of Object.entries(v.steps)) {
          expect(/^[.1-9]+$/.test(str!), `${g.id} ${voice}`).toBe(true);
          expect(len % str!.length, `${g.id} ${voice} grid`).toBe(0);
        }
      }
      if (g.micro) for (const m of g.micro) expect(Math.abs(m) <= 120, `${g.id} micro`).toBe(true);
    }
  });
  it('no groove is a copy of another (same hits), and none is fully mechanical (accents exist)', () => {
    const seen = new Map<string, string>();
    const bad: string[] = [];
    for (const g of GROOVES) {
      const e = expandGroove(g, { variant: 0, swing: 0, density: 1, dynamics: 0.5 });
      const k = e.hits.map((x) => `${x.voice}@${Math.round((x.tick / e.lengthTicks) * 192)}`).join(' ');
      if (seen.has(k)) bad.push(`${g.id} = ${seen.get(k)}`); else seen.set(k, g.id);
      const vels = new Set(e.hits.map((x) => x.vel));
      if (vels.size < 2) bad.push(`${g.id}: every hit at the same velocity`);
    }
    expect(bad).toEqual([]);
  });
  it('new grooves use known voices (drum synthesis exists for them)', () => {
    for (const g of GROOVES) for (const v of g.variants) for (const voice of Object.keys(v.steps)) expect(KNOWN_VOICES.has(voice as DrumVoice) || EXTRA_VOICES.has(voice), `${g.id} ${voice}`).toBe(true);
  });
  it('every groove has valid metadata', () => { expect(metaOk(GROOVES, GROOVE_META, 'groove')).toEqual([]); });
  it('base grooves are still first', () => { expect(GROOVES.slice(0, BASE_GROOVES.length).map((g) => g.id)).toEqual(BASE_GROOVES.map((g) => g.id)); });
});

// ── timbres ──
describe('timbres', () => {
  const all = [...TIMBRES, ...HARMONY_TIMBRES];
  it('ids unique; recipes sane (envelopes, gains, layers); portable fallback present', () => {
    expect(uniqueIds(all)).toBe(true);
    for (const t of all) {
      const r = t.recipe;
      expect(r.layers.length, t.id).toBeGreaterThan(0);
      expect(r.env.a >= 0 && r.env.d > 0 && r.env.s >= 0 && r.env.s <= 1 && r.env.r > 0, `${t.id} env`).toBe(true);
      expect(r.gain > 0 && r.gain <= 4, `${t.id} gain`).toBe(true);
      expect(t.portable.partials.length, `${t.id} portable`).toBeGreaterThan(0);
      expect(typeof r.gm === 'number' && r.gm >= 0 && r.gm <= 127, `${t.id} gm`).toBe(true);
    }
  });
  it('no timbre differs from another only by its oscillator wave or gain', () => {
    const norm = (t: (typeof all)[number]) => JSON.stringify({ ...t.recipe, gain: 0, layers: t.recipe.layers.map((l) => ({ ...l, wave: undefined, gain: 0 })) });
    const seen = new Map<string, string>(); const bad: string[] = [];
    for (const t of all) { const k = norm(t); if (seen.has(k)) bad.push(`${t.id} ~ ${seen.get(k)}`); else seen.set(k, t.id); }
    expect(bad).toEqual([]);
  });
  it('every timbre has valid metadata', () => { expect(metaOk(all, TIMBRE_META, 'timbre')).toEqual([]); });
});

// ── swatches ──
describe('swatches', () => {
  it('ids unique; intervals sane; no duplicate interval sets with the same voicing kind', () => {
    expect(uniqueIds(SWATCHES)).toBe(true);
    const seen = new Map<string, string>(); const bad: string[] = [];
    for (const s of SWATCHES) {
      for (const i of s.intervals) expect(Number.isFinite(i) && i >= 0 && i <= 36, s.id).toBe(true);
      const k = `${s.kind ?? ''}|${[...s.intervals].sort((a, b) => a - b).join('.')}`;
      if (seen.has(k) && s.kind !== 'rest') bad.push(`${s.id} = ${seen.get(k)}`); else seen.set(k, s.id);
    }
    expect(bad).toEqual([]);
  });
  it('every swatch has valid metadata', () => { expect(metaOk(SWATCHES, SWATCH_META, 'swatch')).toEqual([]); });
});

// ── sketches ──
describe('sketches', () => {
  it('01 sketches: sections ordered inside 0…1, ids unique', () => {
    expect(uniqueIds(SKETCHES)).toBe(true);
    for (const s of SKETCHES) { let t = 0; for (const x of s.sections) { expect(x.from >= t - 1e-9 && x.to > x.from && x.to <= 1, s.id).toBe(true); t = x.to; } }
  });
  it('02 sketches: four slots, ids unique', () => {
    expect(uniqueIds(HSKETCHES)).toBe(true);
    for (const s of HSKETCHES) expect(s.slots.length, s.id).toBe(4);
  });
  it('every sketch has valid metadata', () => {
    expect(metaOk(SKETCHES, SKETCH_META, 'sketch')).toEqual([]);
    expect(metaOk(HSKETCHES, HSKETCH_META, 'sketch')).toEqual([]);
  });
});
