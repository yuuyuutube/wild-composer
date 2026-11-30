/**
 * 「試玩一段」: an original short melody written for this tool, with an
 * original harmony under it. Loaded only when asked, as its own new work.
 */
import { newProject } from '@core/domain/project';
import type { Note, Project } from '@core/domain/types';
import { swatchById } from '@core/harmony/swatches';
import { ensureHarmony, harmonyOf, makeRegion, placeRegion, snapOf } from '@core/harmony/model';
import type { PerfId } from '@core/harmony/performance';

const MEL: Array<[number, number, number]> = [
  // [start(beats), length(beats), pitch] — a question that rises, an answer that leans and lands softly
  [0, 1.5, 69], [1.5, 0.5, 67], [2, 1, 64], [3, 1, 67],
  [4, 2.5, 72], [6.5, 0.5, 71], [7, 1, 69],
  [8, 1.5, 65], [9.5, 0.5, 67], [10, 1, 69], [11, 1, 72],
  [12, 3, 71], [15, 1, 67],
];

const HARM: Array<[string, number, PerfId]> = [['photo', 9, 'rain'], ['float', 5, 'rain'], ['letter', 2, 'ripple'], ['unsaid', 7, 'breath']];

export function demoWork(): Project {
  const base = newProject('試玩：一段旋律');
  const notes: Note[] = MEL.map(([s, d, p], i) => ({ id: `demo-${i}`, trackId: 'lead', startTick: s * 960, durationTicks: d * 960 - 30, pitch: p, velocity: 0.78 }));
  let p: Project = { ...base, tempoBpm: 80, notes, assistance: { ...base.assistance, rootPitchClass: 0, scaleIntervals: [0, 2, 4, 5, 7, 9, 11] } };
  let { project, h } = ensureHarmony(p);
  p = project;
  let prev: number[] | undefined;
  HARM.forEach(([id, root, perf], i) => {
    const def = swatchById(id)!;
    const r = makeRegion({ start: i * 3840, dur: 3840, swatch: snapOf(def), root, perf, seed: 5 + i, voicing: { spread: 'close', thickness: 0, bass: 'root', center: 60 }, source: { kind: 'swatch' } }, prev, 0);
    prev = r.upper;
    p = placeRegion(p, h, r).project!;
    h = harmonyOf(p)!;
  });
  return p;
}
