/**
 * Harmony regions on top of an ordinary WMF melody project (pure functions).
 *
 * - The project's `notes` stay the single source of playback. A region is the
 *   editable *recipe* that produced some of those notes (swatch snapshot, root,
 *   voicing, frozen pitches, performance, seed) plus the ids of the notes.
 * - Region metadata lives in `project.extensions[EXT].harmony`; another
 *   implementation sees plain multi-voice notes.
 * - Editing a region replaces exactly that region's notes. Neighbours and all
 *   other tracks are never regenerated.
 */
import { newId } from '../domain/ids';
import { EXT, TICKS_PER_BAR, type Note, type Project, type Track } from '../domain/types';
import { ensureTimbrePatch } from '../domain/project';
import { perform, type PerfId } from './performance';
import { voice, type BassChoice, type Spread } from './voicing';
import { homeIntervals, type SwatchDef, type SwatchFamily, type SwatchKind } from './swatches';

export interface RegionVoicing {
  spread: Spread;
  thickness: number;
  bass: BassChoice;
  center: number;
}

export const DEFAULT_REGION_VOICING: RegionVoicing = { spread: 'close', thickness: 0, bass: 'root', center: 64 };

export interface SwatchSnap {
  id: string;
  name: string;
  color: string;
  intervals: number[];
  kind?: SwatchKind;
  family?: SwatchFamily;
  private?: boolean;
}

export interface RegionSource {
  kind: 'swatch' | 'context' | 'draw' | 'sketch' | 'mix' | 'private' | 'edit' | 'import';
  reason?: string;
  sketch?: string;
}

export interface HarmonyRegion {
  id: string;
  start: number;
  dur: number;
  swatch: SwatchSnap;
  root: number;
  voicing: RegionVoicing;
  /** Frozen pitches: what really sounds. Re-voicing writes new ones; opening a work never recomputes them. */
  upper: number[];
  bass: number | null;
  /** Upper voices edited by hand (voicing controls then start from these). */
  custom?: boolean;
  perf: PerfId;
  density?: number;
  velocity: number;
  seed: number;
  noteIds: string[];
  source?: RegionSource;
  /** Set when this region's notes were changed outside 02 (e.g. in 01). Its notes are kept as they are. */
  edited?: boolean;
  /** Kept as it is by whole-piece recolouring and sketches. */
  locked?: boolean;
}

export interface HarmonyData {
  version: 1;
  harmonyTrackId: string;
  bassTrackId: string;
  regions: HarmonyRegion[];
}

export const HARMONY_TIMBRE = 'felt';
export const BASS_TIMBRE = 'roundbass';

interface ProjectExt { harmony?: HarmonyData; [k: string]: unknown }

const extOf = (p: Project): ProjectExt => (p.extensions?.[EXT] as ProjectExt | undefined) ?? {};

export function harmonyOf(p: Project): HarmonyData | null {
  const h = extOf(p).harmony;
  if (!h || h.version !== 1 || !Array.isArray(h.regions)) return null;
  if (!p.tracks.some((t) => t.id === h.harmonyTrackId) || !p.tracks.some((t) => t.id === h.bassTrackId)) return null;
  return h;
}

export function withHarmony(p: Project, h: HarmonyData | null): Project {
  const ext = { ...extOf(p) };
  if (h) ext.harmony = { ...h, regions: [...h.regions].sort((a, b) => a.start - b.start) };
  else delete ext.harmony;
  return { ...p, extensions: { ...(p.extensions ?? {}), [EXT]: ext } };
}

/** Tracks that are not the harmony layer: the melody reference. */
export function refTrackIds(p: Project): string[] {
  const h = harmonyOf(p);
  return p.tracks.filter((t) => !h || (t.id !== h.harmonyTrackId && t.id !== h.bassTrackId)).map((t) => t.id);
}

const uniqueTrackId = (p: Project, base: string) => {
  let id = base;
  let k = 2;
  while (p.tracks.some((t) => t.id === id)) id = `${base}-${k++}`;
  return id;
};

/** Add the harmony + bass voices if the project has none (ids never collide with existing ones). */
export function ensureHarmony(p: Project, timbres: { harmony?: string; bass?: string } = {}): { project: Project; h: HarmonyData } {
  const existing = harmonyOf(p);
  if (existing) return { project: p, h: existing };
  let q = p;
  const a = ensureTimbrePatch(q, timbres.harmony ?? HARMONY_TIMBRE);
  q = a.project;
  const b = ensureTimbrePatch(q, timbres.bass ?? BASS_TIMBRE);
  q = b.project;
  const hId = uniqueTrackId(q, 'harmony');
  // levels: chords sit a few dB under a typical melody (measured: see 02 docs/TEST-REPORT)
  const harmonyTrack: Track = { id: hId, name: '和聲', patchId: a.patchId, gain: 0.42 };
  q = { ...q, tracks: [...q.tracks, harmonyTrack] };
  const bId = uniqueTrackId(q, 'bass');
  const bassTrack: Track = { id: bId, name: '低音', patchId: b.patchId, gain: 0.45 };
  q = { ...q, tracks: [...q.tracks, bassTrack] };
  const h: HarmonyData = { version: 1, harmonyTrackId: hId, bassTrackId: bId, regions: [] };
  return { project: withHarmony(q, h), h };
}

export function snapOf(s: SwatchDef, intervals = s.intervals): SwatchSnap {
  return { id: s.id, name: s.name, color: s.color, intervals: [...intervals], kind: s.kind, family: s.family };
}

/** Real intervals of a swatch in this project's context (「回家」 follows the palette). */
export function intervalsFor(s: SwatchDef, scaleIntervals: number[]): number[] {
  return s.kind === 'home' ? homeIntervals(scaleIntervals) : [...s.intervals];
}

export interface VoiceSpec {
  intervals: number[];
  root: number;
  voicing: RegionVoicing;
  prev?: number[];
  pedalPc?: number;
}

export function voiceSpec(v: VoiceSpec): { upper: number[]; bass: number | null } {
  return voice(v.intervals, v.root, { ...v.voicing, bassCenter: 43, prev: v.prev, pedalPc: v.pedalPc });
}

/** Render a region's notes (new ids). Pure; the notes are the playable truth once committed. */
export function renderRegion(r: HarmonyRegion, h: HarmonyData, lengthTicks: number): Note[] {
  const dur = Math.max(0, Math.min(r.dur, lengthTicks - r.start));
  const events = perform(r.upper, r.bass, dur, r.perf, r.seed, { density: r.density });
  return events.map((e, i) => ({
    id: `${r.id}.${i.toString(36)}`,
    trackId: e.role === 'bass' ? h.bassTrackId : h.harmonyTrackId,
    startTick: r.start + e.start,
    durationTicks: e.dur,
    pitch: e.pitch,
    velocity: Math.max(0.02, Math.min(1, Math.round(e.vel * r.velocity * 1000) / 1000)),
  }));
}

export const regionAt = (h: HarmonyData, tick: number) => h.regions.find((r) => tick >= r.start && tick < r.start + r.dur);
export const regionById = (h: HarmonyData, id: string) => h.regions.find((r) => r.id === id);

/** Replace one region's notes and metadata in a single step (other notes untouched). */
export function putRegion(p: Project, h: HarmonyData, r: HarmonyRegion, rerender = true): Project {
  const old = regionById(h, r.id);
  const drop = new Set(old?.noteIds ?? []);
  let notes = p.notes;
  let region = r;
  if (rerender || !old) {
    const fresh = renderRegion(r, h, p.lengthTicks);
    notes = [...p.notes.filter((n) => !drop.has(n.id)), ...fresh];
    region = { ...r, noteIds: fresh.map((n) => n.id), edited: false };
  }
  const regions = old ? h.regions.map((x) => (x.id === r.id ? region : x)) : [...h.regions, region];
  return withHarmony({ ...p, notes }, { ...h, regions });
}

export function removeRegion(p: Project, h: HarmonyData, id: string): Project {
  const r = regionById(h, id);
  if (!r) return p;
  const drop = new Set(r.noteIds);
  return withHarmony({ ...p, notes: p.notes.filter((n) => !drop.has(n.id)) }, { ...h, regions: h.regions.filter((x) => x.id !== id) });
}

export interface RegionInit {
  start: number;
  dur: number;
  swatch: SwatchSnap;
  root: number;
  voicing?: RegionVoicing;
  upper?: number[];
  bass?: number | null;
  perf?: PerfId;
  velocity?: number;
  seed?: number;
  source?: RegionSource;
  custom?: boolean;
  density?: number;
}

/** Build a region (not yet in a project). Pitches come from the voicing engine unless given. */
export function makeRegion(init: RegionInit, prevUpper?: number[], pedalPc?: number): HarmonyRegion {
  const voicing = init.voicing ?? DEFAULT_REGION_VOICING;
  const pitches = init.upper
    ? { upper: init.upper, bass: init.bass ?? null }
    : voiceSpec({ intervals: init.swatch.intervals, root: init.root, voicing, prev: prevUpper, pedalPc });
  return {
    id: newId('hr'),
    start: init.start,
    dur: init.dur,
    swatch: init.swatch,
    root: init.root,
    voicing,
    upper: pitches.upper,
    bass: pitches.bass,
    custom: init.custom,
    perf: init.perf ?? 'held',
    density: init.density,
    velocity: init.velocity ?? 0.85,
    seed: init.seed ?? 1,
    noteIds: [],
    source: init.source,
  };
}

export type Overlap = 'replace' | 'insert';

export interface PlaceResult { project: Project; error?: undefined }
export interface PlaceError { project?: undefined; error: string }

/**
 * Place a region. Regions in the harmony layer never overlap:
 *  - replace: trims (re-renders) or removes the regions it covers;
 *  - insert:  shifts the later regions right (refuses if they would leave the clip).
 */
export function placeRegion(p: Project, h: HarmonyData, r: HarmonyRegion, overlap: Overlap = 'replace'): PlaceResult | PlaceError {
  const end = r.start + r.dur;
  if (r.start < 0 || r.dur <= 0 || end > p.lengthTicks) return { error: '超出片段範圍' };
  let q = p;
  let hh = h;
  if (overlap === 'insert') {
    const later = h.regions.filter((x) => x.start + x.dur > r.start).sort((a, b) => b.start - a.start);
    if (later.some((x) => x.start + x.dur + r.dur > p.lengthTicks)) return { error: '後面放不下了' };
    for (const x of later) {
      if (x.start < r.start) { // the insert point is inside x: x is split, its right part moves after r
        q = putRegion(q, hh, { ...x, dur: r.start - x.start }); hh = harmonyOf(q)!;
        q = putRegion(q, hh, { ...x, id: newId('hr'), start: end, dur: x.start + x.dur - r.start, noteIds: [] }); hh = harmonyOf(q)!;
        continue;
      }
      q = shiftRegion(q, hh, x.id, r.dur); hh = harmonyOf(q)!;
    }
  } else {
    for (const x of [...h.regions]) {
      const xe = x.start + x.dur;
      if (xe <= r.start || x.start >= end) continue;
      if (x.start >= r.start && xe <= end) { q = removeRegion(q, hh, x.id); hh = harmonyOf(q)!; continue; }
      if (x.start < r.start && xe > end) {
        // r sits inside x: x becomes two pieces
        const left = { ...x, dur: r.start - x.start };
        q = putRegion(q, hh, left); hh = harmonyOf(q)!;
        const right = { ...x, id: newId('hr'), start: end, dur: xe - end, noteIds: [] };
        q = putRegion(q, hh, right); hh = harmonyOf(q)!;
        continue;
      }
      if (x.start < r.start) { q = putRegion(q, hh, { ...x, dur: r.start - x.start }); hh = harmonyOf(q)!; }
      else { q = putRegion(q, hh, { ...x, start: end, dur: xe - end }); hh = harmonyOf(q)!; }
    }
  }
  return { project: putRegion(q, hh, r) };
}

/** Move a region's notes by `delta` ticks without re-rendering (hand edits survive). */
export function shiftRegion(p: Project, h: HarmonyData, id: string, delta: number): Project {
  const r = regionById(h, id);
  if (!r || !delta) return p;
  const ids = new Set(r.noteIds);
  const notes = p.notes.map((n) => (ids.has(n.id) ? { ...n, startTick: n.startTick + delta } : n));
  return withHarmony({ ...p, notes }, { ...h, regions: h.regions.map((x) => (x.id === id ? { ...x, start: x.start + delta } : x)) });
}

/** Free space around a region (for move/resize limits). */
export function freeSpan(h: HarmonyData, id: string | null, lengthTicks: number, at: number): { lo: number; hi: number } {
  let lo = 0;
  let hi = lengthTicks;
  for (const x of h.regions) {
    if (x.id === id) continue;
    if (x.start + x.dur <= at) lo = Math.max(lo, x.start + x.dur);
    if (x.start >= at) hi = Math.min(hi, x.start);
  }
  return { lo, hi };
}

export function moveRegion(p: Project, h: HarmonyData, id: string, newStart: number): PlaceResult | PlaceError {
  const r = regionById(h, id);
  if (!r) return { error: '找不到這一格' };
  const s = Math.max(0, Math.min(p.lengthTicks - r.dur, Math.round(newStart)));
  const blocked = h.regions.some((x) => x.id !== id && x.start < s + r.dur && x.start + x.dur > s);
  if (blocked) return { error: '那裡已經有顏色了' };
  return { project: shiftRegion(p, h, id, s - r.start) };
}

export function resizeRegion(p: Project, h: HarmonyData, id: string, newDur: number): PlaceResult | PlaceError {
  const r = regionById(h, id);
  if (!r) return { error: '找不到這一格' };
  const { hi } = freeSpan(h, id, p.lengthTicks, r.start + 1);
  const dur = Math.max(240, Math.min(hi - r.start, Math.round(newDur)));
  if (dur === r.dur) return { project: p };
  return { project: putRegion(p, h, { ...r, dur }) };
}

export function duplicateRegion(p: Project, h: HarmonyData, id: string): PlaceResult | PlaceError {
  const r = regionById(h, id);
  if (!r) return { error: '找不到這一格' };
  const start = r.start + r.dur;
  if (start + r.dur > p.lengthTicks) return { error: '後面沒有空間了' };
  if (h.regions.some((x) => x.start < start + r.dur && x.start + x.dur > start)) return { error: '後面已經有顏色了，先移開或刪掉' };
  const copy: HarmonyRegion = { ...structuredClone(r), id: newId('hr'), start, noteIds: [] };
  // a hand-edited region keeps its exact notes when copied
  if (r.edited) {
    const ids = new Set(r.noteIds);
    const notes = p.notes.filter((n) => ids.has(n.id)).map((n, i) => ({ ...structuredClone(n), id: `${copy.id}.${i.toString(36)}`, startTick: n.startTick + r.dur }));
    return { project: withHarmony({ ...p, notes: [...p.notes, ...notes] }, { ...h, regions: [...h.regions, { ...copy, noteIds: notes.map((n) => n.id) }] }) };
  }
  return { project: putRegion(p, h, copy) };
}

export function splitRegion(p: Project, h: HarmonyData, id: string, at: number): PlaceResult | PlaceError {
  const r = regionById(h, id);
  if (!r) return { error: '找不到這一格' };
  const cut = Math.round(at);
  if (cut - r.start < 240 || r.start + r.dur - cut < 240) return { error: '太短了，不能再分' };
  let q = putRegion(p, h, { ...r, dur: cut - r.start });
  const right = { ...r, id: newId('hr'), start: cut, dur: r.start + r.dur - cut, noteIds: [] };
  q = putRegion(q, harmonyOf(q)!, right);
  return { project: q };
}

/**
 * After opening a work, check each region against its notes. Regions whose
 * notes were changed elsewhere are marked `edited` (their notes stay exactly as
 * they are); regions whose notes are all gone are dropped (the user deleted them).
 */
export function reconcile(p: Project): Project {
  const h = harmonyOf(p);
  if (!h) return p;
  const byId = new Map(p.notes.map((n) => [n.id, n]));
  let changed = false;
  const regions: HarmonyRegion[] = [];
  for (const r of h.regions) {
    const live = r.noteIds.filter((id) => byId.has(id));
    if (r.noteIds.length && !live.length) { changed = true; continue; }
    const expect = renderRegion(r, h, p.lengthTicks);
    const same = live.length === expect.length && expect.every((e) => {
      const n = byId.get(e.id);
      return n && n.startTick === e.startTick && n.durationTicks === e.durationTicks && n.pitch === e.pitch && n.trackId === e.trackId && Math.abs(n.velocity - e.velocity) < 1e-6 && !n.pitchCurve;
    });
    const edited = !same || !!r.edited;
    if (edited !== !!r.edited || live.length !== r.noteIds.length) changed = true;
    regions.push({ ...r, noteIds: live, edited: edited || undefined });
  }
  return changed ? withHarmony(p, { ...h, regions }) : p;
}

/** Notes belonging to the harmony layer (both voices). */
export function harmonyNoteIds(h: HarmonyData): Set<string> {
  return new Set(h.regions.flatMap((r) => r.noteIds));
}

export const barsOf = (p: Project) => p.lengthTicks / TICKS_PER_BAR;
