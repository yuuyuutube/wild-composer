import type { Assistance, Mode, PitchSnap } from './types';

/**
 * Pitch palettes. Names describe a texture/image, never a fixed emotion.
 * The theory name is optional detail. Every palette is saved as root + intervals.
 */
export interface Palette {
  id: string;
  name: string;
  theory: string;
  intervals: number[];
}

export const PALETTES: Palette[] = [
  { id: 'open', name: '空地', theory: '大調五聲音階', intervals: [0, 2, 4, 7, 9] },
  { id: 'stone', name: '石徑', theory: '小調五聲音階', intervals: [0, 3, 5, 7, 10] },
  { id: 'bamboo', name: '竹影', theory: '平調子（日本五聲）', intervals: [0, 2, 3, 7, 8] },
  { id: 'porcelain', name: '白瓷', theory: '大調（Ionian）', intervals: [0, 2, 4, 5, 7, 9, 11] },
  { id: 'well', name: '深井', theory: '自然小調（Aeolian）', intervals: [0, 2, 3, 5, 7, 8, 10] },
  { id: 'oldwood', name: '舊木', theory: 'Dorian 調式', intervals: [0, 2, 3, 5, 7, 9, 10] },
  { id: 'float', name: '浮光', theory: 'Lydian 調式', intervals: [0, 2, 4, 6, 7, 9, 11] },
  { id: 'dust', name: '午後塵', theory: 'Mixolydian 調式', intervals: [0, 2, 4, 5, 7, 9, 10] },
  { id: 'sand', name: '沙', theory: 'Phrygian 調式', intervals: [0, 1, 3, 5, 7, 8, 10] },
  { id: 'fog', name: '霧中', theory: '全音音階', intervals: [0, 2, 4, 6, 8, 10] },
  { id: 'all', name: '全部', theory: '十二半音', intervals: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] },
];

export const NOTE_NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];

export function paletteFor(intervals: number[]): Palette | undefined {
  const key = [...intervals].sort((a, b) => a - b).join(',');
  return PALETTES.find((p) => p.intervals.join(',') === key);
}

export function isInScale(pitch: number, root: number, intervals: number[]): boolean {
  const pc = (((Math.round(pitch) - root) % 12) + 12) % 12;
  return Math.abs(pitch - Math.round(pitch)) < 1e-9 && intervals.includes(pc);
}

/** All allowed integer pitches in [lo, hi] for a scale. */
export function scalePitches(root: number, intervals: number[], lo: number, hi: number): number[] {
  const out: number[] = [];
  for (let p = Math.ceil(lo); p <= Math.floor(hi); p++) {
    const pc = (((p - root) % 12) + 12) % 12;
    if (intervals.includes(pc)) out.push(p);
  }
  return out;
}

/**
 * Nearest allowed pitch. Ties resolve DOWNWARD, always, so a line drawn exactly
 * between two allowed pitches never flickers between them.
 */
export function snapToScale(pitch: number, root: number, intervals: number[]): number {
  const base = Math.floor(pitch);
  let best = NaN;
  let bestD = Infinity;
  for (let p = base - 12; p <= base + 13; p++) {
    const pc = (((p - root) % 12) + 12) % 12;
    if (!intervals.includes(pc)) continue;
    const d = Math.abs(p - pitch);
    if (d < bestD - 1e-9) { bestD = d; best = p; }
  }
  return best;
}

export function snapPitch(pitch: number, a: Pick<Assistance, 'pitchSnap' | 'rootPitchClass' | 'scaleIntervals'>): number {
  switch (a.pitchSnap) {
    case 'scale': return snapToScale(pitch, a.rootPitchClass, a.scaleIntervals);
    case 'chromatic': {
      // tie (x.5) goes down, matching the scale rule
      const f = Math.floor(pitch);
      return pitch - f > 0.5 ? f + 1 : f;
    }
    default: return pitch;
  }
}

/** Step to the next allowed pitch above/below (keyboard editing). */
export function stepPitch(pitch: number, dir: 1 | -1, a: Pick<Assistance, 'pitchSnap' | 'rootPitchClass' | 'scaleIntervals'>): number {
  if (a.pitchSnap === 'off') return pitch + dir * 0.25;
  if (a.pitchSnap === 'chromatic') return Math.round(pitch) + dir;
  let p = Math.round(pitch);
  for (let i = 0; i < 13; i++) {
    p += dir;
    if (isInScale(p, a.rootPitchClass, a.scaleIntervals)) return p;
  }
  return Math.round(pitch) + dir;
}

export const MODE_DEFAULTS: Record<Mode, { pitchSnap: PitchSnap; timeSnapTicks: number }> = {
  greenhouse: { pitchSnap: 'scale', timeSnapTicks: 240 },
  wild: { pitchSnap: 'chromatic', timeSnapTicks: 120 },
  'zero-gravity': { pitchSnap: 'off', timeSnapTicks: 0 },
};

export const DEFAULT_ASSISTANCE: Assistance = {
  mode: 'greenhouse',
  pitchSnap: 'scale',
  timeSnapTicks: 240,
  rootPitchClass: 0,
  scaleIntervals: [0, 2, 4, 7, 9],
};

/** A fixed short motif used to audition palettes (scale degrees, durations in 1/8 notes). */
export function paletteMotif(root: number, intervals: number[]): Array<{ pitch: number; start: number; dur: number }> {
  const base = 60 + root;
  const pts = scalePitches(root, intervals, base, base + 13);
  const deg = (i: number) => pts[Math.min(pts.length - 1, Math.max(0, i))];
  const shape = [0, 1, 2, 4, 3, 1, 2, 0];
  const durs = [1, 1, 1, 2, 1, 1, 1, 3];
  let t = 0;
  return shape.map((d, i) => {
    const r = { pitch: deg(d), start: t, dur: durs[i] };
    t += durs[i];
    return r;
  });
}
