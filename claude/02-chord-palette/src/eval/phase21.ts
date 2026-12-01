/**
 * Phase 2.1 shared listening set (§15.1). Pure builders; main.ts renders them.
 *
 *  A01–A06  P01 P03 P08 P11 P12 P19 — whole recipe, two passes (cadences once), 84 BPM, 平塗, no drums
 *  B01–B04  P08: triads / sevenths / extensions / E7 in bar 3 — same everything else
 *  C01–C03  the reference melody with three different harmonies (貼合 / 對比 / 意外), melody untouched
 *  D01–D04  P11 in four worlds (bar / velvet / dream / odd), tempo fixed at 84
 *  E01      a three-section journey, 8 + 8 + 8 bars at 84 BPM (+ a 01-style melody on top)
 *  F01      breeding: ancestor → generation 1 → generation 2 (seeded), with the tree snapshot
 */
import { newProject } from '@core/domain/project';
import type { Note, Project } from '@core/domain/types';
import { buildGuide, guideEvents } from '@core/harmony/guide';
import { harmonyOf, refTrackIds } from '@core/harmony/model';
import { recipeById } from '../blueprint/recipes';
import { applyBlueprint, blueprintWork, captureBlueprint, realize, type Blueprint } from '../blueprint/blueprint';
import { alchemy, build, cellsIn } from '../blueprint/alchemy';
import { drawForMelody } from '../blueprint/draw';
import { enterWorld, worldById } from '../blueprint/worlds';
import { breed, startNode, NO_LOCKS, type BreedNode } from '../blueprint/breed';
import { materialize, newSection, type Journey } from '../blueprint/journey';
import { reference } from './assets';

const BPM = 84;
const FIXED = { harmony: 'felt', bass: 'roundbass' };

/** A recipe as a fixed-comparison work: 84 BPM, 平塗, fixed timbres, two passes for loops, once for cadences. */
export function recipeWork(id: string): { project: Project; passes: number } {
  const r = recipeById(id)!;
  const bp = realize(r, { tempo: BPM, perf: 'held' });
  const passes = r.ending === 'cadence' ? 1 : 2;
  const base: Project = { ...newProject(`${r.id} ${r.name}`), tempoBpm: BPM, lengthTicks: bp.lengthTicks * passes };
  return { project: applyBlueprint(base, { ...bp, timbres: FIXED }, { at: 0, fill: bp.lengthTicks * passes, timbres: true }).project, passes };
}

export function aSet() {
  return ['P01', 'P03', 'P08', 'P11', 'P12', 'P19'].map((id, i) => ({ name: `A0${i + 1}-${id}`, id, ...recipeWork(id) }));
}

/** P08 four ways: triads, sevenths, extensions, E7 in the third bar. Bass stays on the roots. */
export function bSet() {
  const { project: p } = recipeWork('P08');
  const all = { start: 0, end: p.lengthTicks };
  const a = { seed: 1, home: 0, minor: false };
  const dens = alchemy(p, all, 'density', a).variants;
  const sev = dens.find((v) => v.id === 'density:+1')!.project;
  const ext = dens.find((v) => v.id === 'density:+2')!.project;
  // E7 replaces Em7 (bars 3 and 7) in the seventh version
  const cells = cellsIn(sev, all);
  const em = new Map(cells.filter((c) => c.root === 4).map((c) => [c.r.id, { root: 4, intervals: [0, 4, 7, 10], bassPc: null }]));
  const e7 = build(sev, all, cells, em, { label: 'eval' })!.project;
  return [
    { name: 'B01-P08-triads', project: p, what: 'F G Em Am（三和弦）' },
    { name: 'B02-P08-sevenths', project: sev, what: 'Fmaj7 G7 Em7 Am7（濃淡 +1）' },
    { name: 'B03-P08-extensions', project: ext, what: 'Fmaj9 G9 Em9 Am9（濃淡 +2）' },
    { name: 'B04-P08-E7', project: e7, what: 'Fmaj7 G7 E7 Am7（第三格換成 E7）' },
  ];
}

/** The reference melody with three tendencies (draw seed fixed so it is reproducible). */
export function cSet() {
  const ref = reference();
  const r = drawForMelody(ref, { mode: 'melody', seed: 21 });
  return r.cards.map((c, i) => {
    const bp = realize(recipeById(c.recipeId)!, { transpose: c.transpose, perf: 'held' });
    const res = applyBlueprint(ref, { ...bp, timbres: FIXED }, { at: 0, fill: ref.lengthTicks, timbres: true });
    return { name: `C0${i + 1}-${c.tendency}-${c.recipeId}`, project: res.project, card: c, repeats: res.repeats, cut: res.cut };
  });
}

/** P11 in four worlds; the chord skeleton, tempo and boundaries are the controlled variables. */
export function dSet() {
  const { project: p } = recipeWork('P11');
  return ['bar', 'velvet', 'dream', 'odd'].map((id, i) => {
    const w = worldById(id)!;
    return { name: `D0${i + 1}-P11-${id}`, project: enterWorld(p, w).project, world: w };
  });
}

/** Three sections of 8 bars at 84 BPM: 出發 (P01 ×2) → 迷失 (P15 ×2) → 歸途 (P19 ×2). */
export function eSet(): { journey: Project; withMelody: Project; j: Journey } {
  const sec = (name: string, id: string): Journey['sections'][number] => ({ ...newSection(name, realize(recipeById(id)!, { tempo: BPM })), repeats: 2 });
  const j: Journey = { version: 1, ending: 'home', sections: [{ ...sec('出發', 'P01'), junction: 'space' }, { ...sec('迷失', 'P15'), junction: 'smooth' }, sec('歸途', 'P19')] };
  const base: Project = { ...newProject('和聲旅程：出發・迷失・歸途'), tempoBpm: BPM, lengthTicks: 3840 };
  const journey = materialize(base, j);
  // an original contour (mine), shaped by 01's guide exactly as 01 shapes a drawn stroke (自由穿梭)
  const provider = buildGuide(journey);
  const contour: Array<{ tick: number; dur: number; pitch: number }> = [];
  const bars = journey.lengthTicks / 3840;
  for (let b = 0; b < bars; b++) {
    const sectionShape = b < 8 ? [72, 74, 76, 74] : b < 16 ? [69, 71, 72.4, 70] : [76, 74, 72, 71];
    const lift = (b % 4) === 3 ? -2 : (b % 2) * 1.5;
    const rhythm = b % 4 === 3 ? [[0, 2880]] : [[0, 1440], [1440, 480], [1920, 960], [2880, 960]];
    rhythm.forEach(([t, d], k) => contour.push({ tick: b * 3840 + t, dur: d, pitch: sectionShape[k % 4] + lift }));
  }
  const guided = provider ? guideEvents(contour, provider, 'flow') : contour;
  const lead = journey.tracks.find((t) => refTrackIds(journey).includes(t.id))!;
  const notes: Note[] = guided.map((e, i) => ({ id: `e01m${i}`, trackId: lead.id, startTick: e.tick, durationTicks: e.dur, pitch: Math.round(e.pitch * 100) / 100, velocity: 0.72 }));
  const withMelody: Project = { ...journey, title: '和聲旅程＋旋律（腳本示範）', notes: [...journey.notes, ...notes] };
  return { journey, withMelody, j };
}

/** Breeding: P21 → gen 1 (strength 2, first strip and bass line kept) → gen 2 (strength 3). Seeds fixed. */
export function fSet(): { nodes: BreedNode[]; picks: BreedNode[] } {
  const anc = startNode(realize(recipeById('P21')!, { tempo: BPM }), '轉個彎');
  const locks = { ...NO_LOCKS, first: true, bass: true };
  const g1 = breed(anc, 2, 2101, locks, 0).children;
  const p1 = g1[1];
  const g2 = breed(p1, 3, 2102, locks, 0).children;
  const p2 = g2[0];
  return { nodes: [anc, ...g1, ...g2], picks: [anc, p1, p2] };
}

export function nodeWork(n: BreedNode): Project { return blueprintWork(n.blueprint, { tempo: BPM, timbres: FIXED, title: n.name }); }

/** Chords as written in the strips (for the manifest). */
export function chordLine(p: Project): string[] {
  return (harmonyOf(p)?.regions ?? []).slice().sort((a, b) => a.start - b.start).map((r) => `${r.start / 3840}+${r.dur / 3840}:${r.source?.reason ?? r.swatch.name}${r.upper.length ? '' : '（休止）'}`);
}

export type { Blueprint };
export { captureBlueprint };
