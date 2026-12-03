/**
 * Render plan: the song turned into concrete, timed events. Live playback, WAV,
 * WMF and MIDI all read this one plan, so what you hear is what is exported.
 *
 * Boundary policy (one rule everywhere):
 * - a note that STARTS inside an erased / hushed range, after the clip end or after the
 *   song end is not played;
 * - a note that starts before such a boundary and would sound into it is cut at the
 *   boundary and released with its own natural release (no stuck notes, no hard click);
 * - pitch curves are sliced with interpolated boundary values (never re-quantized).
 */
import type { CurvePoint, Note, Patch } from '@core/domain/types';
import { EXT } from '@core/domain/types';
import { sliceNote } from '@core/domain/ops';
import { expandGroove, grooveById, hitsInRange, type DrumVoice } from '@core/domain/grooves';
import { patchFromTimbre, timbreById } from '@core/audio/patches';
import { BEAT, GROOVE_PART, type Clip, type Song } from './types';
import { blockOf, clipSpan, laneAudible, layout, songLength, type SectionSpan } from './song';

export interface PlanNote {
  key: string;
  clipId: string;
  laneId: string;
  start: number;
  dur: number;
  pitch: number;
  velocity: number;
  curve?: CurvePoint[];
  patch: Patch;
  /** Source track gain × clip gain. */
  gain: number;
  soft?: number;
  /** Source note id (for tracing / WMF ids). */
  srcId: string;
}

export interface PlanDrum {
  key: string;
  clipId: string;
  laneId: string;
  at: number;
  voice: DrumVoice;
  vel: number;
  /** Linear level (groove volume × clip gain). */
  gain: number;
}

export interface PlanLane {
  id: string;
  /** Static gain (lane volume; 0 when muted / not soloed in live playback). */
  gain: number;
  audible: boolean;
  pan: number;
  /** Piecewise-linear multiplier over song ticks: section gains, fades. Sorted by tick. */
  auto: Array<[number, number]>;
}

export interface RenderPlan {
  tempoBpm: number;
  lengthTicks: number;
  lanes: PlanLane[];
  notes: PlanNote[];
  drums: PlanDrum[];
  master: number;
  tail: 'natural' | 'exact';
  /** Anything the plan had to leave out or approximate, said plainly. */
  notices: string[];
}

const MIN_DUR = 15;
const RAMP = 24; // ticks for a section-gain step (≈ 15 ms at 100 BPM)

/** Song-time ranges [a, b) where a lane is hushed by a transition. */
function hushRanges(s: Song, lay: SectionSpan[]): Map<string, Array<[number, number]>> {
  const out = new Map<string, Array<[number, number]>>();
  const add = (lane: string, a: number, b: number) => { if (b > a) out.set(lane, [...(out.get(lane) ?? []), [a, b]]); };
  for (const t of s.transitions) {
    const sp = lay.find((x) => x.id === t.afterSectionId);
    if (!sp) continue;
    const lanes = affectedLanes(s, t.laneIds);
    const w = Math.round(t.beats * BEAT);
    if (t.kind === 'hush') for (const l of lanes) add(l, Math.max(sp.start, sp.end - w), sp.end);
    // the bridge replaces the earlier harmony under it (its own clips are never hushed)
    if (t.kind === 'bridge' && t.laneIds.length) for (const l of lanes) add(l, Math.max(sp.start, sp.end - w), sp.end);
    if (t.kind === 'fill') for (const l of lanes) if (s.lanes.find((x) => x.id === l)?.role === 'drums') add(l, Math.max(sp.start, sp.end - w), sp.end);
  }
  return out;
}

export function affectedLanes(s: Song, laneIds: string[]): string[] {
  const ids = laneIds.length ? laneIds : s.lanes.map((l) => l.id);
  return ids.filter((id) => s.lanes.some((l) => l.id === id && !l.locked));
}

/** Does [start, start+dur) get cut by any of these ranges? Returns the new duration, or null = drop. */
function cutBy(start: number, dur: number, ranges: Array<[number, number]>): number | null {
  let d = dur;
  for (const [a, b] of ranges) {
    if (start >= a && start < b) return null;
    if (start < a && start + d > a) d = a - start;
  }
  return d;
}

const patchCache = new Map<string, Patch>();
function timbrePatch(id: string): Patch | null {
  if (patchCache.has(id)) return patchCache.get(id)!;
  const t = timbreById(id);
  if (!t) return null;
  const p = patchFromTimbre(t, `lane-${t.id}`);
  patchCache.set(id, p);
  return p;
}

/** Notes of one clip, in song time, before lane-level gating. */
export function clipNotes(s: Song, c: Clip, start: number): Array<Omit<PlanNote, 'laneId' | 'patch'> & { trackId: string }> {
  const b = blockOf(s, c.blockId);
  if (!b || c.partId === GROOVE_PART) return [];
  const snap = b.snapshot;
  const track = snap.tracks.find((t) => t.id === c.partId);
  if (!track) return [];
  const out: Array<Omit<PlanNote, 'laneId' | 'patch'> & { trackId: string }> = [];
  const lo = c.offset;
  const hi = c.offset + c.length;
  const k = c.scale;
  for (const n of snap.notes) {
    if (n.trackId !== c.partId || n.velocity <= 0) continue;
    if (n.startTick + n.durationTicks <= lo || n.startTick >= hi) continue;
    // a note that began before the window is not re-attacked at the window start
    if (n.startTick < lo) continue;
    const sl: Note | null = n.startTick + n.durationTicks > hi ? sliceNote(n, lo, hi) : n;
    if (!sl) continue;
    const st = start + Math.round((sl.startTick - lo) * k);
    const dur = Math.max(1, Math.round(sl.durationTicks * k));
    const curve = sl.pitchCurve?.map((p) => ({ tickOffset: Math.round(p.tickOffset * k), semitones: p.semitones }))
      .filter((p, i, arr) => i === 0 || p.tickOffset > arr[i - 1].tickOffset)
      .filter((p) => p.tickOffset <= dur);
    const soft = (n.extensions?.[EXT] as { soft?: number } | undefined)?.soft;
    out.push({ key: `${c.id}:${n.id}`, clipId: c.id, trackId: n.trackId, start: st, dur, pitch: sl.pitch, velocity: sl.velocity, curve: curve?.length ? curve : undefined, gain: track.gain * c.gain, soft, srcId: n.id });
  }
  return out;
}

function clipDrums(s: Song, c: Clip, start: number): Array<Omit<PlanDrum, 'laneId'>> {
  const b = blockOf(s, c.blockId);
  if (!b || c.partId !== GROOVE_PART || !b.groove) return [];
  const preset = grooveById(b.groove.preset);
  if (!preset) return [];
  const exp = expandGroove(preset, b.groove);
  const out: Array<Omit<PlanDrum, 'laneId'>> = [];
  const lo = c.offset;
  const hi = c.offset + c.length;
  let i = 0;
  for (const h of hitsInRange(exp, lo, hi)) {
    out.push({ key: `${c.id}:d${i++}`, clipId: c.id, at: start + Math.round((h.at - lo) * c.scale), voice: h.voice, vel: h.vel, gain: b.groove.volume * c.gain });
  }
  return out;
}

/** Gain automation per lane: section gains × transition fades. */
function automation(s: Song, lay: SectionSpan[], laneId: string, end: number): Array<[number, number]> {
  const fades: Array<(t: number) => number> = [];
  for (const t of s.transitions) {
    const sp = lay.find((x) => x.id === t.afterSectionId);
    if (!sp || !affectedLanes(s, t.laneIds).includes(laneId)) continue;
    const w = Math.round(t.beats * BEAT);
    const next = lay[sp.index + 1];
    if (t.kind === 'fadein' && next) {
      const a = next.start;
      const b = Math.min(next.end, a + w);
      fades.push((x) => (x < a || x >= next.end ? 1 : x >= b ? 1 : 0.04 + 0.96 * ((x - a) / Math.max(1, b - a)) ** 1.6));
    }
    if (t.kind === 'fadeout' || t.kind === 'falseend') {
      const fw = t.kind === 'falseend' ? Math.min(w, 2 * BEAT) : w;
      const a = Math.max(sp.start, sp.end - fw);
      const b = sp.end;
      fades.push((x) => (x < a || x >= b ? 1 : 1 - 0.97 * ((x - a) / Math.max(1, b - a)) ** 0.8));
    }
  }
  const secGain = (x: number) => {
    for (const sp of lay) if (x >= sp.start && x < sp.end + sp.restAfter) return s.sections[sp.index].gain;
    return 1;
  };
  const val = (x: number) => fades.reduce((v, f) => v * f(x), secGain(x));
  // breakpoints: section edges (with a short ramp) and dense samples inside fade windows
  const pts = new Set<number>([0, end]);
  for (const sp of lay) { pts.add(sp.start); pts.add(Math.max(0, sp.start - RAMP)); }
  for (const t of s.transitions) {
    const sp = lay.find((x) => x.id === t.afterSectionId);
    if (!sp) continue;
    const w = Math.round(t.beats * BEAT);
    const next = lay[sp.index + 1];
    const windows: Array<[number, number]> = [];
    if (t.kind === 'fadein' && next) windows.push([next.start, Math.min(next.end, next.start + w)]);
    if (t.kind === 'fadeout' || t.kind === 'falseend') windows.push([Math.max(sp.start, sp.end - w), sp.end]);
    for (const [a, b] of windows) {
      for (let k = 0; k <= 16; k++) pts.add(Math.round(a + ((b - a) * k) / 16));
      pts.add(Math.max(0, b - 1));
      pts.add(b);
    }
  }
  const sorted = [...pts].filter((x) => x >= 0 && x <= end).sort((a, b) => a - b);
  const out: Array<[number, number]> = [];
  for (const x of sorted) {
    // at a section start the new value applies; just before it, the old one
    const v = lay.some((sp) => sp.start - RAMP === x) ? val(Math.max(0, x - 1)) : val(x);
    const last = out[out.length - 1];
    if (last && last[0] === x) last[1] = v;
    else out.push([x, Math.round(v * 10000) / 10000]);
  }
  // drop redundant middle points
  return out.filter((p, i, arr) => i === 0 || i === arr.length - 1 || !(arr[i - 1][1] === p[1] && arr[i + 1][1] === p[1]));
}

export interface MaterializeOpts {
  /** Live playback keeps every lane (mute/solo act on the lane gain); export drops what is not heard. */
  forExport?: boolean;
  /** Export only these lanes. */
  laneIds?: Set<string>;
}

export function materialize(s: Song, opts: MaterializeOpts = {}): RenderPlan {
  const lay = layout(s);
  const end = songLength(s);
  const hush = hushRanges(s, lay);
  const notices: string[] = [];
  const lanes: PlanLane[] = s.lanes.map((l) => {
    const audible = laneAudible(s, l);
    return { id: l.id, gain: l.gain, audible, pan: l.pan, auto: automation(s, lay, l.id, end) };
  });
  const keepLane = (id: string) => {
    if (opts.laneIds && !opts.laneIds.has(id)) return false;
    if (opts.forExport && !lanes.find((l) => l.id === id)?.audible) return false;
    return true;
  };
  const notes: PlanNote[] = [];
  const drums: PlanDrum[] = [];
  let spilled = 0;
  const added = new Set(s.transitions.flatMap((t) => t.addedClipIds ?? []));
  for (const c of s.clips) {
    const lane = s.lanes.find((l) => l.id === c.laneId);
    if (!lane || !keepLane(lane.id)) continue;
    const span = clipSpan(s, c, lay);
    const gates: Array<[number, number]> = [
      ...c.erased.map(([a, b]) => [span.start + a, span.start + b] as [number, number]),
      ...(added.has(c.id) ? [] : hush.get(lane.id) ?? []),
      [span.end, Number.POSITIVE_INFINITY],
      [end, Number.POSITIVE_INFINITY],
    ];
    if (span.end > end) spilled++;
    const b = blockOf(s, c.blockId);
    if (!b) continue;
    const override = lane.timbre ? timbrePatch(lane.timbre) : null;
    for (const n of clipNotes(s, c, span.start)) {
      const d = cutBy(n.start, n.dur, gates);
      if (d === null || d < MIN_DUR) continue;
      const track = b.snapshot.tracks.find((t) => t.id === n.trackId);
      const patch = override ?? b.snapshot.patches.find((p) => p.id === track?.patchId);
      if (!patch) continue;
      const curve = d < n.dur && n.curve ? n.curve.filter((p) => p.tickOffset <= d) : n.curve;
      const { trackId: _t, ...rest } = n;
      notes.push({ ...rest, dur: d, curve: curve?.length ? curve : undefined, laneId: lane.id, patch });
    }
    for (const h of clipDrums(s, c, span.start)) {
      if (cutBy(h.at, 1, gates) === null) continue;
      drums.push({ ...h, laneId: lane.id });
    }
  }
  // transition-made drum fills (鼓手過門): real drum events in the last beats before the seam
  for (const t of s.transitions) {
    if (t.kind !== 'fill') continue;
    const sp = lay.find((x) => x.id === t.afterSectionId);
    if (!sp) continue;
    const drumLane = affectedLanes(s, t.laneIds).map((id) => s.lanes.find((l) => l.id === id)!).find((l) => l.role === 'drums');
    if (!drumLane || !keepLane(drumLane.id)) continue;
    const w = Math.round(t.beats * BEAT);
    for (const h of fillHits(Math.max(sp.start, sp.end - w), sp.end)) drums.push({ ...h, key: `${t.id}:${h.at}`, clipId: t.id, laneId: drumLane.id });
  }
  if (spilled) notices.push(`${spilled} 個片段超出段落或歌曲結尾的部分不會發聲`);
  notes.sort((a, b) => a.start - b.start || a.key.localeCompare(b.key));
  drums.sort((a, b) => a.at - b.at);
  return { tempoBpm: s.tempoBpm, lengthTicks: end, lanes, notes, drums, master: s.master, tail: s.tail, notices };
}

/** A simple, real drum fill: snare/tom figures building to a crash on the downbeat after the seam. */
export function fillHits(a: number, b: number): Array<{ at: number; voice: DrumVoice; vel: number; gain: number }> {
  const out: Array<{ at: number; voice: DrumVoice; vel: number; gain: number }> = [];
  const n = Math.max(1, Math.floor((b - a) / 240));
  // sixteenths walking down the toms, a snare on every beat, louder towards the seam
  const toms: DrumVoice[] = ['tomHigh', 'tomHigh', 'tomMid', 'tomMid', 'tomLow', 'tomLow'];
  for (let i = 0; i < n; i++) {
    const t = a + i * 240;
    const prog = i / Math.max(1, n - 1);
    const onBeat = (t - a) % 960 === 0;
    const voice: DrumVoice = onBeat ? 'snare' : toms[Math.min(toms.length - 1, Math.floor(prog * toms.length))];
    out.push({ at: t, voice, vel: 0.42 + 0.5 * prog, gain: 0.6 });
  }
  out.push({ at: b, voice: 'crash', vel: 0.75, gain: 0.6 }, { at: b, voice: 'kick', vel: 0.8, gain: 0.6 });
  return out;
}

/** Value of a lane's automation at a tick. */
export function autoAt(auto: Array<[number, number]>, x: number): number {
  if (!auto.length) return 1;
  if (x <= auto[0][0]) return auto[0][1];
  for (let i = 1; i < auto.length; i++) {
    const [b, vb] = auto[i];
    if (x <= b) {
      const [a, va] = auto[i - 1];
      return b === a ? vb : va + (vb - va) * ((x - a) / (b - a));
    }
  }
  return auto[auto.length - 1][1];
}

/** Only [a, b) of a plan, re-based to 0 (選段 export / section preview). */
export function windowPlan(p: RenderPlan, a: number, b: number): RenderPlan {
  const lo = Math.max(0, a);
  const hi = Math.min(p.lengthTicks, b);
  const notes = p.notes.filter((n) => n.start >= lo && n.start < hi).map((n) => {
    const d = Math.min(n.dur, hi - n.start);
    return { ...n, start: n.start - lo, dur: d, curve: n.curve?.filter((c) => c.tickOffset <= d) };
  });
  const drums = p.drums.filter((d) => d.at >= lo && d.at < hi).map((d) => ({ ...d, at: d.at - lo }));
  const lanes = p.lanes.map((l) => {
    const pts = l.auto.filter(([x]) => x > lo && x < hi).map(([x, v]) => [x - lo, v] as [number, number]);
    return { ...l, auto: [[0, autoAt(l.auto, lo)] as [number, number], ...pts, [hi - lo, autoAt(l.auto, hi)] as [number, number]] };
  });
  return { ...p, lengthTicks: hi - lo, notes, drums, lanes };
}
