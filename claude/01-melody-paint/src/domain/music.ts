import { PPQ, type CurvePoint, type Note } from './types';

export const pitchToHz = (pitch: number): number => 440 * 2 ** ((pitch - 69) / 12);
export const hzToPitch = (hz: number): number => 69 + 12 * Math.log2(hz / 440);

export const ticksToSec = (ticks: number, bpm: number): number => (ticks / PPQ) * (60 / bpm);
export const secToTicks = (sec: number, bpm: number): number => (sec * bpm * PPQ) / 60;

export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

/** Pitch offset (semitones) of a curve at a tick offset; linear between points, held after the last. */
export function curveAt(curve: CurvePoint[] | undefined, offset: number): number {
  if (!curve || curve.length === 0) return 0;
  if (offset <= curve[0].tickOffset) return curve[0].semitones;
  for (let i = 1; i < curve.length; i++) {
    const b = curve[i];
    if (offset <= b.tickOffset) {
      const a = curve[i - 1];
      const t = (offset - a.tickOffset) / (b.tickOffset - a.tickOffset);
      return a.semitones + (b.semitones - a.semitones) * t;
    }
  }
  return curve[curve.length - 1].semitones;
}

/** Absolute sounding pitch of a note at an absolute tick. */
export function notePitchAt(note: Note, tick: number): number {
  return note.pitch + curveAt(note.pitchCurve, tick - note.startTick);
}

export const noteEnd = (n: Note): number => n.startTick + n.durationTicks;

/** Min / max effective pitch of a note including its curve. */
export function notePitchRange(n: Note): [number, number] {
  let lo = n.pitch;
  let hi = n.pitch;
  for (const p of n.pitchCurve ?? []) {
    lo = Math.min(lo, n.pitch + p.semitones);
    hi = Math.max(hi, n.pitch + p.semitones);
  }
  return [lo, hi];
}

/** Ramer–Douglas–Peucker over (tick, semitone) with a vertical tolerance. */
export function simplifyCurve(points: CurvePoint[], tolerance: number): CurvePoint[] {
  if (points.length <= 2) return points.slice();
  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;
  const stack: Array<[number, number]> = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const pa = points[a];
    const pb = points[b];
    let maxD = -1;
    let idx = -1;
    for (let i = a + 1; i < b; i++) {
      const p = points[i];
      const t = (p.tickOffset - pa.tickOffset) / (pb.tickOffset - pa.tickOffset);
      const v = pa.semitones + (pb.semitones - pa.semitones) * t;
      const d = Math.abs(p.semitones - v);
      if (d > maxD) { maxD = d; idx = i; }
    }
    if (maxD > tolerance && idx > 0) {
      keep[idx] = 1;
      stack.push([a, idx], [idx, b]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

const round4 = (v: number) => Math.round(v * 10000) / 10000;
export const roundPitch = round4;
