/**
 * The pitch space a candidate is made in: the key, the environment's pitch world,
 * the harmony guide (known / estimated / unknown, never invented) and the freedom
 * mode (溫室／野生／無重力). Soft preferences only — a hard range comes from locks.
 */
import type { GuideProvider } from '@core/harmony/guide';
import type { Mode } from '@core/domain/types';
import type { PitchWorld } from './types';

export interface PitchSpace {
  freedom: Mode;
  root: number;
  intervals: number[];
  world: PitchWorld;
  guide: GuideProvider | null;
  /** Register the candidates prefer (soft). */
  low: number;
  high: number;
  /** Allowed pitch classes at a tick (null = every pitch, continuous in zero gravity). */
  pcsAt(tick: number): number[] | null;
  /** Chord tones at a tick when the harmony is known or estimated; null when unknown. */
  coreAt(tick: number): number[] | null;
  /** Colour tones the harmony allows for passing notes. */
  colorAt(tick: number): number[];
  snap(p: number, tick: number): number;
  step(p: number, k: number, tick: number): number;
  /** The nearest home tone (key root) to a pitch. */
  home(p: number): number;
}

const m12 = (v: number) => ((Math.round(v) % 12) + 12) % 12;

function worldPcs(world: PitchWorld, root: number, intervals: number[]): number[] | null {
  const minor = intervals.includes(3) && !intervals.includes(4);
  switch (world) {
    case 'pentatonic': return (minor ? [0, 3, 5, 7, 10] : [0, 2, 4, 7, 9]).map((i) => m12(root + i));
    case 'wholetone': return [0, 2, 4, 6, 8, 10].map((i) => m12(root + i));
    case 'octatonic': return [0, 1, 3, 4, 6, 7, 9, 10].map((i) => m12(root + i));
    case 'free': return null;
    default: return intervals.map((i) => m12(root + i));
  }
}

export function makeSpace(o: { freedom: Mode; root: number; intervals: number[]; world: PitchWorld; guide: GuideProvider | null; low: number; high: number }): PitchSpace {
  const base = worldPcs(o.world, o.root, o.intervals);
  // 野生 opens the plain key to all twelve semitones; a world's own colour (pentatonic, whole-tone…) stays
  const chromatic = o.freedom === 'wild' && o.world === 'scale';
  const pcsAt = (tick: number): number[] | null => {
    // 溫室 keeps the key even in a 'free' world; 野生 opens all twelve; 無重力 is continuous
    if (o.world === 'free') return o.freedom === 'zero-gravity' ? null : o.freedom === 'greenhouse' ? o.intervals.map((i) => m12(o.root + i)) : Array.from({ length: 12 }, (_, i) => i);
    if (o.world === 'guide' && o.guide) {
      const r = o.guide.at(tick);
      if (r && r.confidence !== 'unknown' && r.core.length) return [...new Set([...r.core, ...r.color])].sort((a, b) => a - b);
    }
    return chromatic ? Array.from({ length: 12 }, (_, i) => i) : base;
  };
  const coreAt = (tick: number): number[] | null => {
    const r = o.guide?.at(tick);
    return r && r.confidence !== 'unknown' && r.core.length ? r.core : null;
  };
  const colorAt = (tick: number): number[] => o.guide?.at(tick)?.color ?? [];
  const ladderAt = (tick: number): number[] => {
    const pcs = pcsAt(tick);
    const set = new Set(pcs ?? Array.from({ length: 12 }, (_, i) => i));
    const out: number[] = [];
    for (let p = 0; p <= 127; p++) if (set.has(p % 12)) out.push(p);
    return out;
  };
  const nearestIdx = (lad: number[], p: number) => {
    let best = 0;
    for (let i = 1; i < lad.length; i++) if (Math.abs(lad[i] - p) < Math.abs(lad[best] - p) - 1e-9) best = i;
    return best;
  };
  const space: PitchSpace = {
    ...o,
    pcsAt,
    coreAt,
    colorAt,
    snap(p, tick) {
      if (o.freedom === 'zero-gravity') return clampP(p);
      const lad = ladderAt(tick);
      return lad[nearestIdx(lad, p)];
    },
    step(p, k, tick) {
      if (k === 0) return o.freedom === 'zero-gravity' ? p : space.snap(p, tick);
      const lad = ladderAt(tick);
      const i = nearestIdx(lad, p);
      const frac = o.freedom === 'zero-gravity' ? p - lad[i] : 0;
      const j = Math.max(0, Math.min(lad.length - 1, i + k));
      return clampP(lad[j] + frac);
    },
    home(p) {
      let best = o.root;
      for (let q = m12(o.root); q <= 127; q += 12) if (Math.abs(q - p) < Math.abs(best - p)) best = q;
      return best;
    },
  };
  return space;
}

const clampP = (p: number) => Math.max(0, Math.min(127, Math.round(p * 10000) / 10000));

/** A plain C-major space (tests, defaults). */
export const DEFAULT_SPACE = () => makeSpace({ freedom: 'greenhouse', root: 0, intervals: [0, 2, 4, 5, 7, 9, 11], world: 'scale', guide: null, low: 52, high: 84 });
