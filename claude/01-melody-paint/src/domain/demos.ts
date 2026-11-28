/**
 * Three original example pieces (written for this tool; no existing melodies).
 * They are ordinary projects: load, clear, edit, export.
 */
import { patchFromTimbre, timbreById } from '../audio/patches';
import { compileStroke } from './compile';
import { defaultParams, type BrushId } from './brushes';
import { EXT, type Note, type Project, type Stroke, type Track } from './types';

const BAR = 3840;

function base(id: string, title: string, bpm: number, timbres: Array<[string, string, number]>, assistance: Project['assistance']): Project {
  const patches = timbres.map(([, t]) => patchFromTimbre(timbreById(t)!));
  const tracks: Track[] = timbres.map(([name, t, gain], i) => ({ id: i === 0 ? 'lead' : `voice-${i + 1}`, name, patchId: `cw-${t}`, gain }));
  const uniq = patches.filter((p, i) => patches.findIndex((q) => q.id === p.id) === i);
  return {
    format: 'wild-music', version: '0.1.0', kind: 'melody', id, title, ppq: 960, tempoBpm: bpm, meter: [4, 4],
    lengthTicks: 4 * BAR, tracks, patches: uniq, notes: [], strokes: [], assistance,
  };
}

type N = [number, number, number, number]; // start, dur, pitch, velocity
const notes = (track: string, prefix: string, list: N[]): Note[] =>
  list.map(([s, d, p, v], i) => ({ id: `${prefix}${i + 1}`, trackId: track, startTick: s, durationTicks: d, pitch: p, velocity: v }));

/** 留白 — quiet: few notes, long silences, a falling figure that answers itself. */
export function demoQuiet(): Project {
  const p = base('demo-quiet', '示例：留白', 72, [['主旋律', 'glass', 0.8], ['低語', 'whisper', 0.55]], {
    mode: 'greenhouse', pitchSnap: 'scale', timeSnapTicks: 240, rootPitchClass: 2, scaleIntervals: [0, 2, 3, 7, 8],
  });
  p.notes = [
    ...notes('lead', 'q', [
      [0, 720, 74, 0.62], [960, 480, 70, 0.5], [1440, 1440, 69, 0.44],
      [BAR + 480, 480, 77, 0.55], [BAR + 960, 960, 76, 0.48], [BAR + 1920, 1680, 74, 0.4],
      [2 * BAR + 2400, 240, 81, 0.28], [2 * BAR + 2880, 240, 82, 0.22],
      [3 * BAR, 480, 70, 0.5], [3 * BAR + 480, 2400, 69, 0.42],
    ]),
    ...notes('voice-2', 'w', [
      [0, 3360, 50, 0.4], [BAR + 1920, 3600, 53, 0.34], [3 * BAR, 3000, 45, 0.3],
    ]),
  ];
  return p;
}

/** 轉折 — groove: a syncopated motif, repeated, then turned somewhere unexpected. */
export function demoTurn(): Project {
  const p = base('demo-turn', '示例：轉折', 108, [['主旋律', 'amber', 0.8], ['低音', 'deep', 0.62]], {
    mode: 'greenhouse', pitchSnap: 'scale', timeSnapTicks: 240, rootPitchClass: 9, scaleIntervals: [0, 2, 3, 5, 7, 9, 10],
  });
  const motif: N[] = [[0, 200, 69, 0.78], [240, 200, 72, 0.62], [720, 220, 76, 0.86], [960, 440, 74, 0.7], [1440, 200, 72, 0.6], [1680, 200, 69, 0.66]];
  const lead: N[] = [
    ...motif, [2160, 640, 67, 0.7],
    ...motif.map(([s, d, pp, v]) => [BAR + s, d, pp, v * 0.95] as N), [BAR + 2160, 1200, 64, 0.62],
    // the turn: up a fourth, a raised step, landing on an unexpected colour
    [2 * BAR, 200, 74, 0.8], [2 * BAR + 240, 200, 78, 0.66], [2 * BAR + 720, 220, 81, 0.9], [2 * BAR + 960, 440, 79, 0.72],
    [2 * BAR + 1440, 200, 78, 0.62], [2 * BAR + 1680, 200, 76, 0.66], [2 * BAR + 2160, 360, 74, 0.7], [2 * BAR + 2640, 900, 72.5, 0.6],
    [3 * BAR, 240, 69, 0.74], [3 * BAR + 480, 240, 71, 0.6], [3 * BAR + 720, 1680, 72, 0.7],
    [3 * BAR + 960, 160, 84, 0.24], [3 * BAR + 1440, 160, 84, 0.16],
  ];
  p.notes = [
    ...notes('lead', 't', lead),
    ...notes('voice-2', 'b', [
      [0, 360, 45, 0.7], [1440, 360, 45, 0.55], [2880, 600, 43, 0.6],
      [BAR, 360, 45, 0.7], [BAR + 1440, 360, 45, 0.55], [BAR + 2880, 600, 40, 0.6],
      [2 * BAR, 360, 50, 0.72], [2 * BAR + 1440, 360, 50, 0.56], [2 * BAR + 2880, 600, 48, 0.62],
      [3 * BAR, 2400, 45, 0.6],
    ]),
  ];
  // one microtonal bend in the turn makes it lean
  const bend = p.notes.find((n) => n.id === 't22');
  if (bend) bend.pitchCurve = [{ tickOffset: 0, semitones: 0 }, { tickOffset: 400, semitones: -0.5 }, { tickOffset: 900, semitones: -0.5 }];
  return p;
}

function synthStroke(id: string, track: string, brush: BrushId, pts: Array<[number, number]>, low = 36, high = 84): Stroke {
  const s = Math.min(...pts.map((x) => x[0]));
  const e = Math.max(...pts.map((x) => x[0]));
  return {
    id, trackId: track, brushId: brush, startTick: s, endTick: e, pitchLow: low, pitchHigh: high,
    points: pts.map(([t, pp], i) => ({ x: Math.round(((t - s) / (e - s)) * 1e5) / 1e5, y: Math.round(((high - pp) / (high - low)) * 1e5) / 1e5, pressure: 0.45 + 0.2 * Math.sin(i / 5) })),
  };
}

function wave(t0: number, t1: number, p0: number, amp: number, cycles: number, drift: number, n = 60): Array<[number, number]> {
  return Array.from({ length: n }, (_, i) => {
    const u = i / (n - 1);
    return [Math.round(t0 + (t1 - t0) * u), p0 + drift * u + amp * Math.sin(u * Math.PI * 2 * cycles)];
  });
}

/** 漂流 — zero gravity: continuous glides between the semitones, grains, one tuned-down bell. */
export function demoDrift(): Project {
  const p = base('demo-drift', '示例：漂流', 84, [['主旋律', 'reed', 0.8], ['顆粒', 'paper', 0.5], ['鐘', 'metal', 0.42]], {
    mode: 'zero-gravity', pitchSnap: 'off', timeSnapTicks: 0, rootPitchClass: 0, scaleIntervals: [0, 2, 4, 7, 9],
  });
  const a = p.assistance;
  const strokes: Stroke[] = [
    synthStroke('drift-s1', 'lead', 'ink', wave(130, 2 * BAR - 400, 62, 2.2, 1.3, 3.6)),
    synthStroke('drift-s2', 'lead', 'ink', wave(2 * BAR + 300, 4 * BAR - 900, 70.5, 1.6, 2.1, -8.2)),
    synthStroke('drift-s3', 'voice-2', 'spray', wave(BAR, 3 * BAR, 74, 3, 0.5, -6, 30)),
  ];
  const params: Record<string, Record<string, number>> = { ink: { ...defaultParams('ink'), glide: 0.6, force: 0.7 }, spray: { ...defaultParams('spray'), density: 0.35, scatter: 0.55, grain: 0.15, force: 0.6 } };
  const seeds: Record<string, number> = { 'drift-s3': 90210 };
  const out: Note[] = [];
  for (const s of strokes) {
    const r = compileStroke(s, { assistance: a, lengthTicks: p.lengthTicks, params: params[s.brushId], seed: seeds[s.id] ?? 1, idPrefix: s.id });
    s.extensions = { [EXT]: { brushVersion: 1, params: params[s.brushId], ...(seeds[s.id] ? { seed: seeds[s.id] } : {}) } };
    out.push(...r.notes);
  }
  out.push({ id: 'drift-bell', trackId: 'voice-3', startTick: 2 * BAR - 220, durationTicks: 2 * BAR, pitch: 43.25, velocity: 0.55 });
  p.notes = out;
  p.strokes = strokes;
  p.seed = 90210;
  return p;
}

export const DEMOS = [
  { id: 'quiet', name: '留白', make: demoQuiet },
  { id: 'turn', name: '轉折', make: demoTurn },
  { id: 'drift', name: '漂流', make: demoDrift },
];
