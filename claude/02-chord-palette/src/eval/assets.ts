/**
 * The listening deliverables, built with the same operations a user triggers
 * (place a chip at a span → the context engine picks its root and voicing;
 * accept a suggestion; mix; save a private swatch). Pure: no audio here.
 * Every choice of swatch below is mine, written down so it can be reproduced.
 */
import refFixture from '../../../../docs/wild-composer-kit/fixtures/melody-reference.wild.json';
import freeFixture from '../../../../docs/wild-composer-kit/fixtures/free-pitch.wild.json';
import { parseWild } from '@core/storage/wmf';
import { newProject, updateTrack } from '@core/domain/project';
import type { Note, Project } from '@core/domain/types';
import { swatchById } from '@core/harmony/swatches';
import { harmonyOf, makeRegion, putRegion, snapOf, type HarmonyRegion, type RegionVoicing } from '@core/harmony/model';
import { mixOptions } from '@core/harmony/mixer';
import type { PerfId } from '@core/harmony/performance';
import { place, regionForSwatch, regionFromCandidate, regionsOf, setVoiceTimbre, suggestFor, editRegion, neighbours } from '../app/ops';

export const fixture = (src: unknown): Project => {
  const r = parseWild(JSON.stringify(src));
  if (!r.ok || !r.project) throw new Error(r.errors.join('; '));
  return r.project;
};
export const reference = () => fixture(refFixture);
export const freePitch = () => fixture(freeFixture);

const HALF = 1920;

/** Place chips one after another, each on its own span (like tapping a slot, then a chip). */
/** plan: [swatch, start, length, root?] — a root given here is what the user would set with 「整組高／低」. */
export function paint(p: Project, plan: Array<[string, number, number, number?]>, perf: PerfId = 'held', voicing?: Partial<RegionVoicing>, seed = 11): Project {
  let q = p;
  for (const [id, start, dur, root] of plan) {
    const def = swatchById(id);
    if (!def) throw new Error(`no swatch ${id}`);
    let r = regionForSwatch(q, def, { start, end: start + dur }, { perf, seed: seed + start, voicing: voicing ? { spread: 'close', thickness: 0, bass: 'root', center: 64, ...voicing } : undefined });
    if (root !== undefined && ((r.root - root) % 12 + 12) % 12 !== 0) {
      const { prev } = neighbours(q, { start, end: start + dur });
      r = makeRegion({ start, dur, swatch: r.swatch, root, voicing: r.voicing, perf, seed: seed + start, source: r.source }, prev?.upper, q.assistance.rootPitchClass);
    }
    const res = place(q, r);
    if (!res.project) throw new Error(res.error);
    q = res.project;
  }
  return q;
}

/** Same melody, three stories. Fixed: harmony timbre (氈毯琴), bass (圓木低音), performance (雨落), half-bar spans. */
export const STORIES: Record<'clear' | 'tender' | 'unresolved', { title: string; plan: Array<[string, number, number, number?]>; why: string }> = {
  clear: {
    title: '清澈',
    plan: [['window', 0, HALF, 0], ['water', HALF, HALF, 7], ['clear', 2 * HALF, HALF, 9], ['dawn', 3 * HALF, HALF, 5]],
    why: 'add9、sus2、空五度、三和弦：少張力、空間大，最後落在明亮的三和弦上。',
  },
  tender: {
    title: '溫柔曖昧',
    plan: [['photo', 0, HALF, 0], ['letter', HALF, HALF, 2], ['amber', 2 * HALF, HALF, 9], ['float', 3 * HALF, HALF, 5]],
    why: 'maj7、m7、m9、maj9：每個顏色都帶一點延伸音，柔軟但不完全說清楚。',
  },
  unresolved: {
    title: '懸而未決',
    plan: [['moonedge', 0, HALF, 0], ['darkdoor', HALF, HALF, 2], ['bluepane', 2 * HALF, HALF, 4], ['unsaid', 3 * HALF, HALF, 2]],
    why: '#11、半減七、明暗同在的藍窗，最後停在 7sus4：刻意不回家。不是一般的四三和弦循環。',
  },
};

export function story(kind: keyof typeof STORIES): Project {
  const s = STORIES[kind];
  let p = reference();
  p = { ...p, title: `參考旋律 · ${s.title}` };
  p = paint(p, s.plan, 'rain');
  p = setVoiceTimbre(p, 'harmony', 'felt');
  p = setVoiceTimbre(p, 'bass', 'roundbass');
  // the reference melody uses quiet portable patches: the harmony sits under it, same gains in all three
  const h = harmonyOf(p)!;
  p = updateTrack(updateTrack(p, h.harmonyTrackId, { gain: 0.22 }), h.bassTrackId, { gain: 0.26 });
  return p;
}

/** A blank 2-bar work of the same tempo (for voicing / performance comparisons). */
function blank(title: string, bars = 2, bpm = 84): Project {
  const p = newProject(title);
  return { ...p, tempoBpm: bpm, lengthTicks: bars * 3840 };
}

/** 04–06: the same chord group; close vs open only moves voices; bass only changes the lowest voice. */
export function voicingSet(): Record<'close' | 'open' | 'bass', Project> {
  const plan: Array<[string, number, number, number?]> = [['letter', 0, 3840, 2], ['photo', 3840, 3840, 5]];
  const make = (title: string, v: Partial<RegionVoicing>) => {
    let p = blank(title);
    p = paint(p, plan, 'held', { spread: 'close', thickness: 0, bass: 'root', center: 62, ...v });
    return p;
  };
  return {
    close: make('排列比較 · 靠近', {}),
    open: make('排列比較 · 展開', { spread: 'open' }),
    bass: make('排列比較 · 換底色', { bass: 'third' }),
  };
}

/** 07–09: one progression, three ways of playing it (no drums). */
export function performanceSet(): Record<'held' | 'flow' | 'groove', Project> {
  const plan: Array<[string, number, number, number?]> = [['afternoon', 0, 3840, 0], ['letter', 3840, 3840, 9], ['unsaid', 7680, 3840, 7], ['photo', 11520, 3840, 5]];
  const base = paint(blank('演奏比較', 4, 88), plan, 'held', { spread: 'close', thickness: 0, bass: 'root', center: 62 });
  const withPerf = (perf: PerfId, title: string) => {
    let p = { ...base, title };
    for (const r of regionsOf(p)) p = editRegion(p, r.id, { perf });
    return p;
  };
  return { held: withPerf('held', '演奏比較 · 平塗'), flow: withPerf('rain', '演奏比較 · 雨落'), groove: withPerf('swing', '演奏比較 · 搖擺') };
}

/** 10: the free-pitch fixture with a zero-gravity suggestion per bar (fractional roots allowed). */
export function freePitchHarmony(): Project {
  let p = freePitch();
  p = { ...p, title: `${p.title} · 和聲`, assistance: { ...p.assistance, mode: 'zero-gravity' } };
  for (let t = 0; t < p.lengthTicks; t += 3840) {
    const span = { start: t, end: Math.min(p.lengthTicks, t + 3840) };
    const c = suggestFor(p, span, 21 + t)[0];
    p = place(p, regionFromCandidate(p, c, span, 'breath')).project!;
  }
  // the assistance edit above is an editing default only; restore the file's own value in the export
  return { ...p, assistance: freePitch().assistance };
}

/** Originals made with the tool's own operations. */
export function originals(): Array<{ name: string; project: Project; how: string }> {
  // 1) sparse: two colours, rests between, 留白 performance
  const mel1: Array<[number, number, number]> = [[0, 2, 74], [2, 1, 72], [4, 3, 69], [8, 1.5, 71], [9.5, 0.5, 72], [10, 2, 67], [13, 3, 69]];
  let a = blank('留白的房間', 4, 72);
  a = { ...a, notes: mel1.map(([s, d, pitch], i): Note => ({ id: `o1-${i}`, trackId: 'lead', startTick: s * 960, durationTicks: d * 960 - 40, pitch, velocity: 0.7 })), assistance: { ...a.assistance, rootPitchClass: 2, scaleIntervals: [0, 2, 3, 5, 7, 9, 10] } };
  a = paint(a, [['clear', 0, 3840], ['breath', 3840, 3840], ['farhills', 7680, 3840], ['breath', 11520, 1920], ['thinice', 13440, 1920]], 'sparse', { spread: 'open', thickness: 0, bass: 'root', center: 60 });
  a = setVoiceTimbre(a, 'harmony', 'velvet');

  // 2) extended / atypical: context suggestions accepted per bar, then one bar mixed with 藍窗 and kept as a private swatch
  const mel2: Array<[number, number, number]> = [[0, 1, 64], [1, 1, 67], [2, 1.5, 71], [3.5, 0.5, 69], [4, 2, 66], [6, 1, 64], [7, 1, 62], [8, 3, 63], [11, 1, 66], [12, 4, 64]];
  let b = blank('藍窗後面', 4, 76);
  b = { ...b, notes: mel2.map(([s, d, pitch], i): Note => ({ id: `o2-${i}`, trackId: 'lead', startTick: s * 960, durationTicks: d * 960 - 30, pitch, velocity: 0.74 })), assistance: { ...b.assistance, mode: 'wild', rootPitchClass: 4, scaleIntervals: [0, 2, 3, 5, 7, 8, 10] } };
  const picks = [1, 0, 2, 0]; // which suggestion was accepted in each bar (換個方向 / 自然延續 / 懸念 / 自然延續)
  for (let i = 0; i < 4; i++) {
    const span = { start: i * 3840, end: (i + 1) * 3840 };
    const c = suggestFor(b, span, 300 + i)[picks[i]];
    b = place(b, regionFromCandidate(b, c, span, i % 2 ? 'ripple' : 'rain')).project!;
  }
  const r2 = regionsOf(b)[2];
  const bp = swatchById('bluepane')!;
  const bChord = regionForSwatch(b, bp, { start: r2.start, end: r2.start + r2.dur }, { exceptId: r2.id });
  const mix = mixOptions({ upper: r2.upper, bass: r2.bass }, { upper: bChord.upper, bass: bChord.bass });
  const chosen = mix.options.find((o) => o.id.startsWith('add-')) ?? mix.options[0];
  b = putRegion(b, harmonyOf(b)!, { ...r2, upper: chosen.chord.upper, bass: chosen.chord.bass, custom: true, source: { kind: 'mix', reason: chosen.name } });
  b = setVoiceTimbre(b, 'harmony', 'lantern');
  return [
    { name: 'original-1-sparse', project: a, how: '手寫原創旋律（D Dorian 色票）；色票：透明 → 呼吸 → 遠山 → 呼吸 → 薄冰，全部用「留白」演奏、展開排列、絲絨音色。休止是真正的空白（沒有 notes）。' },
    { name: 'original-2-extended', project: b, how: `手寫原創旋律（野生模式）；每小節按「找搭配」，依序採用第 ${picks.map((x) => x + 1).join('、')} 個候選；第 3 小節再和「藍窗」混色（${chosen.name}），紙燈籠音色。` },
  ];
}

export function describe(p: Project) {
  const h = harmonyOf(p);
  return {
    tempoBpm: p.tempoBpm,
    lengthTicks: p.lengthTicks,
    tracks: p.tracks.map((t) => ({ id: t.id, name: t.name, patch: t.patchId, gain: t.gain })),
    regions: (h?.regions ?? []).map((r: HarmonyRegion) => ({ start: r.start, dur: r.dur, swatch: r.swatch.name, root: r.root, upper: r.upper, bass: r.bass, perf: r.perf, seed: r.seed, source: r.source?.kind })),
  };
}

export { makeRegion, snapOf };

/** STEP 2: pieces made by walking the guided flow (same calls the wizard makes); `picks` = which card on each step. */
import { optionsFor, stepsFor } from '../wizard/flow';
export function wizardWalk(start: Project, picks: number[], seed: number, title: string): { project: Project; path: string[] } {
  let p = { ...start, title };
  const path: string[] = [];
  stepsFor(start).forEach((st, i) => {
    if (st.kind === 'done') return;
    const opts = optionsFor(p, st, { seed: seed + i, page: 0 });
    const o = opts[Math.min(picks[i % picks.length], opts.length - 1)];
    if (!o) return;
    path.push(`${st.name}：${o.name || o.id.slice(2)}`);
    if (o.result) p = o.result;
  });
  return { project: p, path };
}
export function wizardSet() {
  const blank = { ...newProject('精靈'), tempoBpm: 84 };
  return [
    { name: 'wizard-a', ...wizardWalk(blank, [0, 0, 0, 0, 0, 0, 0, 0], 101, '精靈 A') },
    { name: 'wizard-b', ...wizardWalk(blank, [2, 1, 1, 1, 2, 2, 1, 1], 202, '精靈 B') },
    { name: 'wizard-c', ...wizardWalk(blank, [3, 2, 2, 2, 1, 1, 2, 2], 303, '精靈 C') },
    { name: 'wizard-reference-melody', ...wizardWalk(reference(), [1, 0, 1, 1, 1, 0], 404, '參考旋律 · 精靈') },
  ];
}
