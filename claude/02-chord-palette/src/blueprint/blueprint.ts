/**
 * Blueprints: a playable snapshot of a progression (pure).
 *
 * A recipe is realised once into concrete chords: frozen upper pitches, a bass
 * pitch, a playing style and seed, and (for saved material) the exact note
 * events. Applying a blueprint writes ordinary 02 harmony regions and notes into
 * a work; nothing is recomputed from the recipe afterwards. Saved blueprints
 * keep their events, so a later change to the voicing or performance code can't
 * change how they sound.
 */
import { newId } from '@core/domain/ids';
import { newProject, ensureTimbrePatch, updateTrack, prunePatches } from '@core/domain/project';
import { EXT, TICKS_PER_BAR, type Note, type Project } from '@core/domain/types';
import { timbreIdOf } from '@core/audio/patches';
import {
  ensureHarmony, harmonyOf, putRegion, removeRegion, renderRegion, withHarmony,
  type HarmonyData, type HarmonyRegion, type RegionSource, type RegionVoicing, type SwatchSnap,
} from '@core/harmony/model';
import type { PerfId } from '@core/harmony/performance';
import { m12, nameChord, snapFor } from './chords';
import { lead, type LeadChord } from './lead';
import type { Recipe } from './recipes';

/** Event relative to its region (role says which voice). */
export interface BpEvent { role: 'upper' | 'bass'; start: number; dur: number; pitch: number; velocity: number; pitchCurve?: Note['pitchCurve'] }

export interface BpRegion {
  start: number;
  dur: number;
  root: number;
  intervals: number[];
  bassPc: number | null;
  sym: string | null;
  upper: number[];
  bass: number | null;
  perf: PerfId;
  velocity: number;
  seed: number;
  density?: number;
  swatch: SwatchSnap;
  center: number;
  locked?: boolean;
  bassLock?: boolean;
  /** Exact events (saved material). Absent = rendered by the performance engine when applied. */
  events?: BpEvent[];
}

export interface BpSource {
  kind: 'recipe' | 'work' | 'collection' | 'alchemy' | 'breed' | 'journey' | 'surprise' | 'world';
  id?: string;
  version?: number;
  title?: string;
  transpose?: number;
}

export interface Blueprint {
  version: 1;
  name: string;
  lengthTicks: number;
  tempoBpm: number;
  regions: BpRegion[];
  timbres: { harmony: string; bass: string };
  source: BpSource;
  ending?: 'loop' | 'cadence' | 'open';
}

/** 02 region with the extra fields this phase uses (kept in the namespaced extension as plain JSON). */
export type BpHarmonyRegion = HarmonyRegion & { bassLock?: boolean };
export type BpVoicing = RegionVoicing & { bassPc?: number };

export interface RealizeOpts {
  transpose?: number;
  perf?: PerfId;
  tempo?: number;
  register?: number;
  /** Treat as a loop for voice leading (default: the recipe's ending). */
  loop?: boolean;
}

/** Turn a recipe into concrete chords with smooth voice leading (and its loop seam). */
export function realize(recipe: Recipe, o: RealizeOpts = {}): Blueprint {
  const t = o.transpose ?? 0;
  const center = o.register ?? recipe.register;
  const chords: LeadChord[] = recipe.chords.map((c) => ({ root: c.root + t, intervals: c.intervals, bassPc: c.bassPc === null ? null : c.bassPc + t }));
  const voiced = lead(chords, { center, loop: o.loop ?? recipe.ending === 'loop' });
  const regions: BpRegion[] = recipe.chords.map((c, i) => {
    const root = m12(c.root + t);
    const bassPc = c.bassPc === null ? null : m12(c.bassPc + t);
    return {
      start: c.start, dur: c.dur, root, intervals: [...c.intervals], bassPc,
      sym: t ? nameChord(root, c.intervals, bassPc) ?? c.sym : c.sym,
      upper: voiced[i].upper, bass: voiced[i].bass, perf: o.perf ?? recipe.perf, velocity: 0.82, seed: 11 + i,
      swatch: snapFor(c.intervals), center,
    };
  });
  return {
    version: 1, name: recipe.name, lengthTicks: recipe.lengthTicks, tempoBpm: o.tempo ?? recipe.tempo, regions,
    timbres: { ...recipe.timbre }, source: { kind: 'recipe', id: recipe.id, version: recipe.version, title: recipe.name, transpose: t || undefined }, ending: recipe.ending,
  };
}

const sourceKey = (s: BpSource) => (s.id ? `${s.kind}:${s.id}` : s.kind);

/** The 02 region for a blueprint region at an absolute start (new id, notes not yet attached). */
export function toRegion(r: BpRegion, start: number, dur: number, src: BpSource): BpHarmonyRegion {
  const voicing: BpVoicing = { spread: 'close', thickness: 0, bass: r.bass === null ? 'none' : r.bassPc !== null && r.bassPc !== m12(r.root) ? 'pedal' : 'root', center: r.center };
  if (r.bassPc !== null) voicing.bassPc = r.bassPc;
  return {
    id: newId('hr'), start, dur, swatch: { ...r.swatch, intervals: [...r.intervals] }, root: r.root, voicing,
    upper: [...r.upper], bass: r.bass, perf: r.perf, velocity: r.velocity, seed: r.seed, density: r.density,
    noteIds: [], source: { kind: 'recipe' as RegionSource['kind'], sketch: sourceKey(src), reason: r.sym ?? undefined },
    locked: r.locked || undefined, bassLock: r.bassLock || undefined,
  };
}

function notesFor(region: BpHarmonyRegion, r: BpRegion, h: HarmonyData, lengthTicks: number, exact: boolean): Note[] {
  if (exact && r.events) {
    return r.events.map((e, i) => ({
      id: `${region.id}.${i.toString(36)}`, trackId: e.role === 'bass' ? h.bassTrackId : h.harmonyTrackId,
      startTick: region.start + e.start, durationTicks: e.dur, pitch: e.pitch, velocity: e.velocity, ...(e.pitchCurve ? { pitchCurve: structuredClone(e.pitchCurve) } : {}),
    }));
  }
  return renderRegion(region, h, lengthTicks);
}

export interface ApplyOpts {
  /** Where the blueprint starts. */
  at: number;
  /** How much time to fill (looping or cutting the blueprint). Default: its own length. */
  fill?: number;
  /** Grow the work if the filled time goes past its end. */
  grow?: boolean;
  /** Use the blueprint's tempo. */
  tempo?: boolean;
  /** Use the blueprint's timbres for the harmony voices. */
  timbres?: boolean;
  /** Keep locked strips (blueprint chords that would cover them are skipped). Default true. */
  respectLocks?: boolean;
}

export interface ApplyResult { project: Project; repeats: number; cut: boolean; regionIds: string[]; skipped: number; error?: string }

/** Put a blueprint into a work. The melody and every note outside the filled span stay untouched. */
export function applyBlueprint(p: Project, bp: Blueprint, o: ApplyOpts): ApplyResult {
  const fill = Math.max(0, Math.round(o.fill ?? bp.lengthTicks));
  const at = Math.max(0, Math.round(o.at));
  const end = at + fill;
  let q: Project = p;
  if (o.tempo) q = { ...q, tempoBpm: bp.tempoBpm };
  if (end > q.lengthTicks) {
    if (!o.grow) return { project: p, repeats: 0, cut: false, regionIds: [], skipped: 0, error: '超出作品長度' };
    q = { ...q, lengthTicks: Math.ceil(end / TICKS_PER_BAR) * TICKS_PER_BAR };
  }
  const had = !!harmonyOf(q);
  let { project, h } = ensureHarmony(q, bp.timbres);
  q = project;
  if (had && o.timbres) {
    for (const [which, tid] of [['harmony', bp.timbres.harmony], ['bass', bp.timbres.bass]] as const) {
      const r = ensureTimbrePatch(q, tid);
      q = updateTrack(r.project, which === 'harmony' ? h.harmonyTrackId : h.bassTrackId, { patchId: r.patchId });
    }
    q = prunePatches(q);
  }
  h = harmonyOf(q)!;
  // clear the span (locked strips stay; partly covered strips are trimmed)
  const keepLocked = o.respectLocks !== false;
  const locked = h.regions.filter((x) => keepLocked && x.locked && x.start < end && x.start + x.dur > at);
  for (const x of [...h.regions]) {
    const xe = x.start + x.dur;
    if (xe <= at || x.start >= end || locked.includes(x)) continue;
    if (x.start >= at && xe <= end) { q = removeRegion(q, h, x.id); h = harmonyOf(q)!; continue; }
    if (x.start < at) {
      q = putRegion(q, h, { ...x, dur: at - x.start }); h = harmonyOf(q)!;
      if (xe > end) { q = putRegion(q, h, { ...x, id: newId('hr'), start: end, dur: xe - end, noteIds: [] }); h = harmonyOf(q)!; }
    } else {
      q = putRegion(q, h, { ...x, start: end, dur: xe - end }); h = harmonyOf(q)!;
    }
  }
  const added: BpHarmonyRegion[] = [];
  const notes: Note[] = [];
  let skipped = 0;
  let cut = false;
  const len = Math.max(1, bp.lengthTicks);
  let repeats = 0;
  for (let rep = 0; at + rep * len < end; rep++) {
    repeats++;
    for (const r of bp.regions) {
      const s = at + rep * len + r.start;
      if (s >= end) { cut = true; break; }
      const dur = Math.min(r.dur, end - s);
      if (dur < r.dur) cut = true;
      if (dur < 120) continue;
      if (locked.some((x) => x.start < s + dur && x.start + x.dur > s)) { skipped++; continue; }
      const region = toRegion(r, s, dur, bp.source);
      const ns = notesFor(region, r, h, q.lengthTicks, dur === r.dur);
      region.noteIds = ns.map((n) => n.id);
      added.push(region);
      notes.push(...ns);
    }
  }
  q = withHarmony({ ...q, notes: [...q.notes, ...notes] }, { ...h, regions: [...h.regions, ...added] });
  q = logApplied(q, { source: bp.source, name: bp.name, start: at, end, repeats, at: Date.now() });
  return { project: q, repeats, cut, regionIds: added.map((r) => r.id), skipped };
}

/** Per-work record of what was applied (references; the strips themselves are the snapshot). */
export interface AppliedLog { source: BpSource; name: string; start: number; end: number; repeats: number; at: number }

const extOf = (p: Project) => (p.extensions?.[EXT] as Record<string, unknown> | undefined) ?? {};
function logApplied(p: Project, entry: AppliedLog): Project {
  const prev = (extOf(p).blueprint as { version: 1; applied: AppliedLog[] } | undefined)?.applied ?? [];
  const applied = [...prev, entry].slice(-40);
  return { ...p, extensions: { ...(p.extensions ?? {}), [EXT]: { ...extOf(p), blueprint: { version: 1, applied } } } };
}
export function appliedLog(p: Project): AppliedLog[] {
  return (extOf(p).blueprint as { applied?: AppliedLog[] } | undefined)?.applied ?? [];
}

/** A standalone work that only holds this blueprint (for previews and harmony-only export). */
export function blueprintWork(bp: Blueprint, opts: { tempo?: number; timbres?: { harmony: string; bass: string }; title?: string } = {}): Project {
  const base: Project = { ...newProject(opts.title ?? bp.name), tempoBpm: opts.tempo ?? bp.tempoBpm, lengthTicks: Math.max(TICKS_PER_BAR, bp.lengthTicks) };
  const r = applyBlueprint(base, { ...bp, timbres: opts.timbres ?? bp.timbres }, { at: 0, timbres: true });
  return r.project;
}

/** Interval set of a region as it sounds (hand-edited pitches win). */
export function regionIntervals(r: HarmonyRegion): number[] {
  if (!r.custom || !r.upper.length) return [...r.swatch.intervals];
  const root = Math.round(r.root);
  return [...new Set(r.upper.map((p) => { let i = Math.round(p) - root; while (i < 0) i += 12; return i; }))].sort((a, b) => a - b);
}

/** Read a span of a work back into a blueprint, with its exact events (for saving and breeding). */
export function captureBlueprint(p: Project, span: { start: number; end: number }, name: string, source: BpSource): Blueprint | null {
  const h = harmonyOf(p);
  if (!h) return null;
  const byId = new Map(p.notes.map((n) => [n.id, n]));
  const regions: BpRegion[] = h.regions
    .filter((r) => r.start >= span.start && r.start < span.end)
    .sort((a, b) => a.start - b.start)
    .map((r) => {
      const v = r.voicing as BpVoicing;
      const dur = Math.min(r.dur, span.end - r.start);
      const events: BpEvent[] = r.noteIds.map((id) => byId.get(id)).filter((n): n is Note => !!n && n.startTick < r.start + dur).map((n) => ({
        role: n.trackId === h.bassTrackId ? 'bass' : 'upper', start: n.startTick - r.start, dur: Math.min(n.durationTicks, r.start + dur - n.startTick),
        pitch: n.pitch, velocity: n.velocity, ...(n.pitchCurve ? { pitchCurve: structuredClone(n.pitchCurve) } : {}),
      }));
      const intervals = regionIntervals(r);
      const bassPc = v.bassPc ?? (r.bass !== null && m12(r.bass) !== m12(r.root) ? m12(r.bass) : null);
      return {
        start: r.start - span.start, dur, root: r.root, intervals, bassPc,
        sym: r.source?.reason && /^[A-G]/.test(r.source.reason) ? r.source.reason : nameChord(r.root, intervals, bassPc),
        upper: [...r.upper], bass: r.bass, perf: r.perf, velocity: r.velocity, seed: r.seed, density: r.density,
        swatch: { ...r.swatch }, center: r.voicing.center, locked: r.locked, bassLock: (r as BpHarmonyRegion).bassLock, events,
      };
    });
  if (!regions.length) return null;
  const patchOf = (tid: string) => { const t = p.tracks.find((x) => x.id === tid); const pt = t ? p.patches.find((x) => x.id === t.patchId) : null; return pt ? timbreIdOf(pt) : null; };
  return {
    version: 1, name, lengthTicks: span.end - span.start, tempoBpm: p.tempoBpm, regions,
    timbres: { harmony: patchOf(h.harmonyTrackId) ?? 'felt', bass: patchOf(h.bassTrackId) ?? 'roundbass' }, source,
  };
}

/** Normalised signature of a blueprint's harmony (roots, sets, bass, timing, pitches) for de-duplication. */
export function blueprintSignature(bp: Blueprint): string {
  return bp.regions.map((r) => `${r.start}+${r.dur}:${m12(r.root)}[${[...r.intervals].sort((a, b) => a - b).join('.')}]/${r.bass ?? '-'}|${r.upper.join('.')}`).join(' ');
}
