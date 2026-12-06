/**
 * RHYTHM FIRST (spec §9, P1) — a rhythm becomes the time shape of a new melody; the pitches are
 * the person's choice.
 *
 * Rules (stated, tested):
 *   · Onsets come from the chosen voice(s) or chosen hits. Hits of different voices within 30 ticks
 *     of each other are ONE onset (the earliest time, the loudest level). Muted hits are skipped.
 *     Times are copied exactly (off-grid stays off-grid); nothing is re-timed.
 *   · Duration: up to the next onset (or the pattern end) × the gate (連起來 0.94 / 一半 0.5 /
 *     短 min(0.25, 240 ticks)), at least 60 ticks.
 *   · Pitch paths: 同一個音 (every onset on one pitch) · 三個音 (strong / middle / weak positions get
 *     three scale tones) · 跟著和聲 (a chord tone of the music sounding there, the one nearest the
 *     previous note) · 起伏 (a few contour candidates over the scale). Then each note can go up /
 *     down a scale step, copy the previous pitch, tie into the previous note, or rest.
 *   · The rhythm pattern itself is never changed; the result is a separate WMF melody.
 */
import { newId } from '@core/domain/ids';
import { patchFromTimbre, timbreById } from '@core/audio/patches';
import { newProject } from '@core/domain/project';
import { scalePitches } from '@core/domain/scales';
import type { Project } from '@core/domain/types';
import { metricWeight, straightOf } from './sculpt';
import { BAR, type Accompaniment, type Pattern } from './types';

export type PitchPath = 'same' | 'three' | 'chord' | 'contour';
export type Gate = 'legato' | 'half' | 'short';
export type Contour = 'arc' | 'rise' | 'fall' | 'wave';
export const THREE_SETS: Array<{ id: string; name: string; steps: [number, number, number] }> = [
  { id: 'dms', name: 'Do Mi Sol', steps: [0, 2, 4] },
  { id: 'drm', name: 'Do Re Mi', steps: [0, 1, 2] },
  { id: 'ldr', name: 'La Do Re', steps: [-1, 0, 1] },
];
export const CONTOURS: Array<{ id: Contour; name: string }> = [
  { id: 'arc', name: '上去再下來' },
  { id: 'rise', name: '一路往上' },
  { id: 'fall', name: '一路往下' },
  { id: 'wave', name: '波浪' },
];

export interface Onset { id: string; tick: number; vel: number; hits: string[] }
export interface NoteEdit { step?: number; same?: boolean; tie?: boolean; rest?: boolean }
export interface RfConfig {
  /** Voices whose hits are the onsets (null = every voice). */
  voiceIds: string[] | null;
  /** Or: exactly these hits (overrides voiceIds when non-empty). */
  hitIds?: string[];
  path: PitchPath;
  three: string;
  contour: Contour;
  gate: Gate;
  /** Centre pitch (MIDI). */
  center: number;
  /** Per-onset edits, by onset id. */
  edits: Record<string, NoteEdit>;
}
export const DEFAULT_RF: RfConfig = { voiceIds: null, path: 'same', three: 'dms', contour: 'arc', gate: 'legato', center: 64, edits: {} };

export interface RfNote { onsetId: string; tick: number; dur: number; pitch: number; vel: number }
export interface Key { root: number; intervals: number[] }

export const MERGE = 30;

export function onsetsOf(p: Pattern, voiceIds: string[] | null, hitIds?: string[]): Onset[] {
  const pick = hitIds?.length ? new Set(hitIds) : null;
  const vs = voiceIds ? new Set(voiceIds) : null;
  const hits = p.hits.filter((h) => !h.muted && h.velocity > 0 && (pick ? pick.has(h.id) : !vs || vs.has(h.voiceId))).sort((a, b) => a.tick - b.tick || (a.id < b.id ? -1 : 1));
  const out: Onset[] = [];
  for (const h of hits) {
    const last = out[out.length - 1];
    if (last && h.tick - last.tick < MERGE) { last.vel = Math.max(last.vel, h.velocity); last.hits.push(h.id); continue; }
    out.push({ id: `o-${h.id}`, tick: h.tick, vel: h.velocity, hits: [h.id] });
  }
  return out;
}

export function keyOf(acc: Accompaniment | null): Key {
  const a = acc?.wmf.assistance;
  return a && Array.isArray(a.scaleIntervals) && a.scaleIntervals.length ? { root: a.rootPitchClass ?? 0, intervals: a.scaleIntervals } : { root: 0, intervals: [0, 2, 4, 5, 7, 9, 11] };
}

/** The scale around the centre, as a ladder; index 0 = the scale tone nearest the centre (prefers the root). */
function ladder(key: Key, center: number): { tones: number[]; home: number } {
  const tones = scalePitches(key.root, key.intervals, center - 14, center + 16);
  let home = 0, best = Infinity;
  tones.forEach((t, i) => { const d = Math.abs(t - center) - ((((t - key.root) % 12) + 12) % 12 === 0 ? 2.5 : 0); if (d < best) { best = d; home = i; } });
  return { tones, home };
}
const at = (tones: number[], i: number) => tones[Math.max(0, Math.min(tones.length - 1, i))];

/** Notes of the music sounding at `tick` (pitch classes), looping the music under the pattern. */
function soundingAt(acc: Accompaniment | null, tick: number): number[] {
  if (!acc?.wmf.notes.length) return [];
  const L = Math.max(BAR, acc.wmf.lengthTicks);
  const t = tick % L;
  return acc.wmf.notes.filter((n) => n.startTick <= t + 20 && n.startTick + n.durationTicks > t + 20).map((n) => n.pitch);
}

export function rhythmToMelody(p: Pattern, acc: Accompaniment | null, cfg: RfConfig): { notes: RfNote[]; onsets: Onset[]; key: Key } {
  const onsets = onsetsOf(p, cfg.voiceIds, cfg.hitIds);
  const key = keyOf(acc);
  const { tones, home } = ladder(key, cfg.center);
  const three = THREE_SETS.find((x) => x.id === cfg.three) ?? THREE_SETS[0];
  const n = onsets.length;
  const base: number[] = [];
  let prev = at(tones, home);
  onsets.forEach((o, i) => {
    let pitch = at(tones, home);
    if (cfg.path === 'three') {
      const w = metricWeight(o.tick);
      pitch = at(tones, home + (w >= 0.7 ? three.steps[0] : w >= 0.45 ? three.steps[2] : three.steps[1]));
    } else if (cfg.path === 'chord') {
      const pcs = soundingAt(acc, o.tick).map((x) => ((x % 12) + 12) % 12);
      if (pcs.length) {
        const strong = metricWeight(o.tick) >= 0.7;
        const cands = tones.filter((t) => pcs.includes(((t % 12) + 12) % 12));
        const pool = cands.length ? cands : tones;
        pitch = pool.reduce((b, t) => (Math.abs(t - (strong ? at(tones, home) : prev)) < Math.abs(b - (strong ? at(tones, home) : prev)) ? t : b), pool[0]);
      } else pitch = prev;
    } else if (cfg.path === 'contour') {
      const x = n > 1 ? i / (n - 1) : 0;
      const steps = cfg.contour === 'rise' ? Math.round(x * 5) : cfg.contour === 'fall' ? Math.round((1 - x) * 5) - 1 : cfg.contour === 'arc' ? Math.round(Math.sin(x * Math.PI) * 4) : [0, 2, 1, 3, 2, 4, 3, 1][i % 8];
      pitch = at(tones, home + steps);
    }
    base.push(pitch);
    prev = pitch;
  });
  // per-note edits, in order (a step is in scale degrees from the path's pitch)
  const notes: RfNote[] = [];
  let last: RfNote | null = null;
  onsets.forEach((o, i) => {
    const e = cfg.edits[o.id] ?? {};
    if (e.rest) { last = null; return; }
    if (e.tie && last) { last.dur = -1; return; } // the previous note will run through this onset
    let pitch = base[i];
    if (e.same && last) pitch = last.pitch;
    else if (e.step) { const j = tones.indexOf(pitch); pitch = j >= 0 ? at(tones, j + e.step) : pitch + e.step; }
    const note: RfNote = { onsetId: o.id, tick: o.tick, dur: 0, pitch, vel: Math.round(Math.max(0.15, Math.min(1, 0.35 + o.vel * 0.6)) * 1000) / 1000 };
    notes.push(note);
    last = note;
  });
  // durations: to the next sounding onset (ties extend through), times the gate
  const nextStart = (k: number): number => {
    const t = notes[k].tick;
    const after = onsets.filter((o) => o.tick > t);
    for (const o of after) {
      const e = cfg.edits[o.id] ?? {};
      if (e.tie) continue;
      return o.tick;
    }
    return p.lengthTicks;
  };
  for (let k = 0; k < notes.length; k++) {
    const gap = Math.max(1, nextStart(k) - notes[k].tick);
    const g = cfg.gate === 'legato' ? Math.max(gap - 20, gap * 0.94) : cfg.gate === 'half' ? gap * 0.5 : Math.min(gap * 0.25, 240);
    notes[k].dur = Math.max(60, Math.round(Math.min(gap, g)));
  }
  return { notes, onsets, key };
}

export const RF_EXT = 'claude.wild-composer.rhythm-first';
export const RF_TRACK = 'rhythm-first';

/**
 * The melody as a WMF work: the music (when there is one) kept exactly, plus ONE new melody track
 * with every note concrete. The rhythm drums are not notes (they travel as the groove).
 */
export function melodyProject(notes: RfNote[], p: Pattern, acc: Accompaniment | null, title: string, tempoBpm: number, key: Key): Project {
  const patch = { ...patchFromTimbre(timbreById('wood')!), id: newId('patch') };
  const base: Project = acc ? structuredClone(acc.wmf) : { ...newProject(title), notes: [], tracks: [], patches: [] };
  const trackId = base.tracks.some((t) => t.id === RF_TRACK) ? newId('rf') : RF_TRACK;
  const project: Project = {
    ...base,
    id: newId('melody'),
    title,
    tempoBpm: acc ? base.tempoBpm : tempoBpm,
    // with music: the music's length (never shorter than the rhythm); alone: exactly the rhythm, so it loops with the drums
    lengthTicks: acc ? Math.max(base.lengthTicks || 0, Math.ceil(p.lengthTicks / BAR) * BAR) : Math.ceil(p.lengthTicks / BAR) * BAR,
    tracks: [...base.tracks, { id: trackId, name: '節奏長出的旋律', patchId: patch.id, gain: 0.85 }],
    patches: [...base.patches, patch],
    notes: [...base.notes, ...notes.map((n) => ({ id: newId('n'), trackId, startTick: n.tick, durationTicks: n.dur, pitch: n.pitch, velocity: n.vel }))],
    assistance: acc ? base.assistance : { ...base.assistance, rootPitchClass: key.root, scaleIntervals: [...key.intervals] },
    extensions: { ...(base.extensions ?? {}), [RF_EXT]: { version: 1, trackId, fromPattern: p.name, patternId: p.id, onsets: notes.length } },
  };
  return project;
}

/**
 * The other way (P1): the onsets of a melody in the music become a rhythm candidate on one voice.
 * The melody track is the one with the most notes that is not the harmony / bass.
 */
export function onsetsFromMusic(acc: Accompaniment, voiceId: string, lengthTicks: number): Array<{ tick: number; velocity: number }> {
  const harm = acc.wmf.extensions?.['claude.wild-composer'] as { harmony?: { harmonyTrackId?: string; bassTrackId?: string } } | undefined;
  const skip = new Set([harm?.harmony?.harmonyTrackId, harm?.harmony?.bassTrackId].filter(Boolean) as string[]);
  const counts = new Map<string, number>();
  for (const n of acc.wmf.notes) if (!skip.has(n.trackId)) counts.set(n.trackId, (counts.get(n.trackId) ?? 0) + 1);
  const track = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  if (!track) return [];
  const out: Array<{ tick: number; velocity: number }> = [];
  for (const n of acc.wmf.notes.filter((x) => x.trackId === track).sort((a, b) => a.startTick - b.startTick)) {
    if (n.startTick >= lengthTicks) break;
    if (out.length && n.startTick - out[out.length - 1].tick < MERGE) continue;
    out.push({ tick: n.startTick, velocity: Math.max(0.3, Math.min(1, n.velocity)) });
  }
  void voiceId;
  return out;
}

/** Is a note's time exactly the onset's time (tests / the panel's honesty line)? */
export const keepsTiming = (notes: RfNote[], onsets: Onset[]) => notes.every((n) => onsets.some((o) => o.id === n.onsetId && o.tick === n.tick));
export { straightOf };
