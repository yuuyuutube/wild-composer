/**
 * 02 operations on a WMF project (pure; no DOM, no audio). The controller and
 * the wizard both build on these, so flow logic, UI and engine stay separate.
 */
import { newId } from '@core/domain/ids';
import { EXT, TICKS_PER_BAR, type Note, type Project } from '@core/domain/types';
import { ensureTimbrePatch, updateTrack, prunePatches } from '@core/domain/project';
import { TIMBRES } from '@core/audio/patches';
import { TIMBRE_META } from '@core/library/timbres-lib01';
import { SWATCHES, swatchById, type SwatchDef, type SwatchFamily } from '@core/harmony/swatches';
import { bestRoot, signature, suggest, drawOne, type ContextInput, type HarmonyCandidate, type Neighbour, type Category } from '@core/harmony/context';
import {
  DEFAULT_REGION_VOICING, ensureHarmony, harmonyOf, makeRegion, placeRegion, putRegion, refTrackIds, snapOf, voiceSpec,
  withHarmony, type HarmonyData, type HarmonyRegion, type Overlap, type RegionVoicing, type SwatchSnap,
} from '@core/harmony/model';
import type { PerfId } from '@core/harmony/performance';
import type { SketchChord } from '@core/harmony/sketches';
import type { PrivateSwatch } from './db';

export interface Span { start: number; end: number }

/** Per-work 02 settings (namespaced extension next to `harmony`). */
export interface PaletteCfg {
  magnet: boolean;
  voicing: RegionVoicing;
  perf: PerfId;
  version: 1;
}
export const DEFAULT_PALETTE_CFG: PaletteCfg = { magnet: true, voicing: DEFAULT_REGION_VOICING, perf: 'held', version: 1 };

const extOf = (p: Project) => (p.extensions?.[EXT] as Record<string, unknown> | undefined) ?? {};
export function paletteCfg(p: Project): PaletteCfg {
  const c = extOf(p).palette as Partial<PaletteCfg> | undefined;
  return { ...DEFAULT_PALETTE_CFG, ...(c ?? {}), voicing: { ...DEFAULT_REGION_VOICING, ...(c?.voicing ?? {}) } };
}
export function withPaletteCfg(p: Project, patch: Partial<PaletteCfg>): Project {
  return { ...p, extensions: { ...(p.extensions ?? {}), [EXT]: { ...extOf(p), palette: { ...paletteCfg(p), ...patch } } } };
}

export const regionsOf = (p: Project): HarmonyRegion[] => harmonyOf(p)?.regions ?? [];

export function melodyNotes(p: Project): Note[] {
  const ids = new Set(refTrackIds(p));
  return p.notes.filter((n) => ids.has(n.trackId));
}

export const neighbourOf = (r: HarmonyRegion | undefined | null): Neighbour | null =>
  r && r.upper.length ? { upper: r.upper, bass: r.bass, root: r.root, swatchId: r.swatch.id, family: r.swatch.family, intervals: r.swatch.intervals } : null;

export function neighbours(p: Project, span: Span, exceptId?: string) {
  const rs = regionsOf(p).filter((r) => r.id !== exceptId);
  const prev = [...rs].filter((r) => r.start + r.dur <= span.start).sort((a, b) => b.start - a.start)[0];
  const next = rs.filter((r) => r.start >= span.end).sort((a, b) => a.start - b.start)[0];
  return { prev, next };
}

export function privateToDef(s: PrivateSwatch): SwatchDef {
  return { id: `mine:${s.id}`, name: s.name, family: 'soft' as SwatchFamily, intervals: s.intervals, color: s.color, hint: s.mode === 'fixed' ? '固定的聲音' : '會跟著位置移動', theory: 'private' };
}

export function contextFor(p: Project, span: Span, seed: number, extra: Partial<ContextInput> = {}, exceptId?: string): ContextInput {
  const { prev, next } = neighbours(p, span, exceptId);
  const cfg = paletteCfg(p);
  const cur = exceptId ? regionsOf(p).find((r) => r.id === exceptId) : undefined;
  return {
    start: span.start,
    end: span.end,
    melody: melodyNotes(p),
    prev: neighbourOf(prev),
    next: neighbourOf(next),
    isLast: span.end >= p.lengthTicks - 1,
    mode: p.assistance.mode,
    magnet: cfg.magnet,
    root: p.assistance.rootPitchClass,
    scale: p.assistance.scaleIntervals,
    voicing: cfg.voicing,
    seed,
    avoid: cur ? [signature(cur.upper, cur.bass)] : [],
    ...extra,
  };
}

/** A region for a chosen swatch at a span: root picked for this spot (unless fixed), voiced from the previous region. */
export function regionForSwatch(p: Project, def: SwatchDef, span: Span, opts: { seed?: number; fixed?: PrivateSwatch; exceptId?: string; perf?: PerfId; voicing?: RegionVoicing } = {}): HarmonyRegion {
  const cfg = paletteCfg(p);
  const voicing = opts.voicing ?? cfg.voicing;
  const { prev } = neighbours(p, span, opts.exceptId);
  const snap: SwatchSnap = { ...snapOf(def), private: def.id.startsWith('mine:') || undefined };
  if (opts.fixed && opts.fixed.mode === 'fixed') {
    return makeRegion({ start: span.start, dur: span.end - span.start, swatch: snap, root: opts.fixed.root, voicing, upper: opts.fixed.upper, bass: opts.fixed.bass, custom: true, perf: opts.perf ?? cfg.perf, seed: opts.seed ?? 1, source: { kind: 'private' } });
  }
  const ctx = contextFor(p, span, opts.seed ?? 1, {}, opts.exceptId);
  const { root, intervals } = bestRoot(def, ctx);
  snap.intervals = intervals;
  const center = centerUnder(p, span, voicing.center);
  return makeRegion({ start: span.start, dur: span.end - span.start, swatch: snap, root, voicing: { ...voicing, center }, perf: opts.perf ?? cfg.perf, seed: opts.seed ?? 1, source: { kind: def.id.startsWith('mine:') ? 'private' : 'swatch' } }, prev?.upper, p.assistance.rootPitchClass);
}

/** Keep chords under the melody that sounds in this span. */
export function centerUnder(p: Project, span: Span, center: number): number {
  const mel = melodyNotes(p).filter((n) => n.startTick < span.end && n.startTick + n.durationTicks > span.start);
  if (!mel.length) return center;
  const lo = Math.min(...mel.map((n) => n.pitch));
  return Math.min(center, Math.max(56, Math.round(lo - 5)));
}

export function regionFromCandidate(p: Project, c: HarmonyCandidate, span: Span, perf?: PerfId): HarmonyRegion {
  const cfg = paletteCfg(p);
  return makeRegion({
    start: span.start, dur: span.end - span.start,
    swatch: { ...snapOf(c.swatch, c.intervals), private: c.swatch.id.startsWith('mine:') || undefined },
    root: c.root, voicing: cfg.voicing, upper: c.upper, bass: c.bass, perf: perf ?? cfg.perf, seed: c.seed,
    source: { kind: 'context', reason: c.reason },
  });
}

/** Place a region; adds the harmony voices on first use. */
export function place(p: Project, r: HarmonyRegion, overlap: Overlap = 'replace'): { project?: Project; error?: string } {
  const { project, h } = ensureHarmony(p);
  return placeRegion(project, h, r, overlap);
}

/** Change a region's voicing / bass / performance / velocity in one step. Only that region's notes change. */
export function editRegion(p: Project, id: string, patch: { voicing?: Partial<RegionVoicing>; perf?: PerfId; velocity?: number; density?: number; upper?: number[]; bass?: number | null; transpose?: number }): Project {
  const h = harmonyOf(p);
  const r = h?.regions.find((x) => x.id === id);
  if (!h || !r) return p;
  let next: HarmonyRegion = { ...r };
  if (patch.transpose) {
    // the whole colour moves: same shape, another height (hand-placed voices move with it)
    const d = patch.transpose;
    if (r.custom) next = { ...next, root: r.root + d, upper: r.upper.map((x) => x + d), bass: r.bass === null ? null : r.bass + d };
    else {
      const { prev } = neighbours(p, { start: r.start, end: r.start + r.dur }, r.id);
      const bpc = (r.voicing as RegionVoicing & { bassPc?: number }).bassPc;
      const v = voiceSpec({ intervals: r.swatch.intervals, root: r.root + d, voicing: r.voicing, prev: prev?.upper, pedalPc: bpc === undefined ? p.assistance.rootPitchClass : bpc + d });
      if (bpc !== undefined) next = { ...next, voicing: { ...r.voicing, bassPc: (((bpc + d) % 12) + 12) % 12 } as RegionVoicing };
      next = { ...next, root: r.root + d, upper: v.upper, bass: v.bass };
    }
  }
  if (patch.perf) next.perf = patch.perf;
  if (patch.velocity !== undefined) next.velocity = patch.velocity;
  if (patch.density !== undefined) next.density = patch.density;
  if (patch.upper) { next.upper = patch.upper; next.custom = true; }
  if (patch.bass !== undefined) next.bass = patch.bass;
  if (patch.voicing) {
    const voicing = { ...r.voicing, ...patch.voicing };
    const { prev } = neighbours(p, { start: r.start, end: r.start + r.dur }, r.id);
    const intervals = effectiveIntervals(r);
    // a slash chord keeps its own bass pitch class (stored with the voicing) under 「不動的底」
    const bpc = (voicing as RegionVoicing & { bassPc?: number }).bassPc;
    const v = voiceSpec({ intervals, root: r.root, voicing, prev: prev?.upper, pedalPc: bpc ?? p.assistance.rootPitchClass });
    const onlyBass = Object.keys(patch.voicing).every((k) => k === 'bass');
    next = { ...next, voicing, bass: v.bass, upper: onlyBass ? r.upper : v.upper, custom: onlyBass ? r.custom : undefined };
  }
  return putRegion(p, h, next);
}

/** The chord as heard: hand-edited pitches become the template for re-voicing. */
export function effectiveIntervals(r: HarmonyRegion): number[] {
  if (!r.custom || !r.upper.length) return r.swatch.intervals;
  const root = Math.round(r.root);
  return [...new Set(r.upper.map((p) => { let i = Math.round(p) - root; while (i < 0) i += 12; return i; }))].sort((a, b) => a - b);
}

export const hasFreePitch = (r: HarmonyRegion) => [...r.upper, ...(r.bass === null ? [] : [r.bass])].some((p) => Math.abs(p - Math.round(p)) > 1e-6);

/** Replace every region with a sketch's chords (or only the ones inside `only`). */
export function applySketch(p: Project, chords: SketchChord[], sketchId: string, only?: Span): Project {
  let { project: q, h } = ensureHarmony(p);
  const locked = regionsOf(p).filter((r) => r.locked);
  for (const c of chords) {
    if (only && (c.start < only.start || c.start >= only.end)) continue;
    if (locked.some((r) => r.start < c.start + c.dur && r.start + r.dur > c.start)) continue;
    const r = makeRegion({
      start: c.start, dur: c.dur, swatch: snapOf(c.swatch, c.intervals), root: c.root, voicing: c.voicing,
      upper: c.upper, bass: c.bass, perf: c.perf, seed: 1 + c.start, source: { kind: 'sketch', sketch: sketchId, reason: c.reason },
    });
    const res = placeRegion(q, h, r, 'replace');
    if (res.project) { q = res.project; h = harmonyOf(q)!; }
  }
  return q;
}

export function suggestFor(p: Project, span: Span, seed: number, opts: { exceptId?: string; privateDefs?: SwatchDef[]; want?: Category[] } = {}): HarmonyCandidate[] {
  const ctx = contextFor(p, span, seed, { swatches: [...SWATCHES, ...(opts.privateDefs ?? [])], want: opts.want }, opts.exceptId);
  return suggest(ctx);
}

export function drawFor(p: Project, span: Span, seed: number, exceptId?: string): HarmonyCandidate | null {
  return drawOne(contextFor(p, span, seed, {}, exceptId));
}

/** The free span at a tick: from the end of the region before to the start of the one after, at most one bar, snapped to bars. */
export function slotAt(p: Project, tick: number): Span | null {
  const rs = regionsOf(p);
  if (rs.some((r) => tick >= r.start && tick < r.start + r.dur)) return null;
  const barStart = Math.floor(tick / TICKS_PER_BAR) * TICKS_PER_BAR;
  let start = barStart;
  let end = Math.min(p.lengthTicks, barStart + TICKS_PER_BAR);
  for (const r of rs) {
    const re = r.start + r.dur;
    if (re > start && re <= tick) start = re;
    if (r.start < end && r.start > tick) end = r.start;
  }
  return end > start ? { start, end } : null;
}

/** The next free slot after a span (for 「下一個顏色」). */
export function nextSlot(p: Project, after: number): Span | null {
  for (let t = after; t < p.lengthTicks; t += 240) {
    const s = slotAt(p, t);
    if (s && s.start >= after) return s;
  }
  return null;
}

// ── harmony timbre ──

const BASE_HARMONY_CHOICES = ['felt', 'amber', 'velvet', 'mist', 'glass', 'lantern', 'wood'];
const BASE_BASS_CHOICES = ['roundbass', 'deep', 'felt'];
const CHORD_FAMILIES = ['piano', 'epiano', 'organ', 'pad', 'strings', 'mallet', 'guitar', 'texture', 'brass', 'woodwind'];
/** The 2.0 voices first, then library timbres that can hold chords (Library Expansion Vol. 01); hidden ones left out. */
export const HARMONY_TIMBRE_CHOICES = [...BASE_HARMONY_CHOICES, ...TIMBRES.filter((t) => TIMBRE_META[t.id]?.added === 'lib-01' && CHORD_FAMILIES.includes(TIMBRE_META[t.id]!.family) && TIMBRE_META[t.id]!.role !== 'bass').map((t) => t.id)];
export const BASS_TIMBRE_CHOICES = [...BASE_BASS_CHOICES, ...TIMBRES.filter((t) => TIMBRE_META[t.id]?.added === 'lib-01' && (TIMBRE_META[t.id]!.family === 'bass' || TIMBRE_META[t.id]!.role === 'bass')).map((t) => t.id)];

export function setVoiceTimbre(p: Project, which: 'harmony' | 'bass', timbreId: string): Project {
  const { project, h } = ensureHarmony(p);
  const { project: q, patchId } = ensureTimbrePatch(project, timbreId);
  return prunePatches(updateTrack(q, which === 'harmony' ? h.harmonyTrackId : h.bassTrackId, { patchId }));
}

// ── export ──

/** Harmony-only asset: just the harmony + bass voices, same tempo and length; nothing from the melody's private data. */
export function harmonyOnly(p: Project): Project | null {
  const h = harmonyOf(p);
  if (!h) return null;
  const keep = new Set([h.harmonyTrackId, h.bassTrackId]);
  const tracks = p.tracks.filter((t) => keep.has(t.id));
  const patchIds = new Set(tracks.map((t) => t.patchId));
  const notes = p.notes.filter((n) => keep.has(n.trackId)).map((n) => (n.sourceStrokeId ? (({ sourceStrokeId: _s, ...rest }) => rest)(n) : n));
  const own: Record<string, unknown> = { harmony: h };
  const cfg = extOf(p).palette;
  if (cfg) own.palette = cfg;
  if (extOf(p).groove) own.groove = extOf(p).groove;
  return {
    format: 'wild-music', version: '0.1.0', kind: 'melody',
    id: newId('harmony'), title: `${p.title} · 和聲`, ppq: 960, tempoBpm: p.tempoBpm, meter: [4, 4], lengthTicks: p.lengthTicks,
    tracks, patches: p.patches.filter((x) => patchIds.has(x.id)), notes, strokes: [],
    assistance: structuredClone(p.assistance),
    extensions: { [EXT]: { ...own, source: { id: p.id, title: p.title } } },
  };
}

export function regionCount(p: Project): number { return regionsOf(p).length; }

export function swatchOrPrivate(id: string, privates: PrivateSwatch[]): { def: SwatchDef; fixed?: PrivateSwatch } | null {
  if (id.startsWith('mine:')) {
    const s = privates.find((x) => `mine:${x.id}` === id);
    return s ? { def: privateToDef(s), fixed: s } : null;
  }
  const def = swatchById(id);
  return def ? { def } : null;
}

export { withHarmony, type HarmonyData };

// ── versions: up to three harmonies for the same melody (P1) ──

export interface HarmonyVersion { name: string; regions: HarmonyRegion[]; notes: Note[] }
export interface VersionsCfg { active: number; list: HarmonyVersion[]; version: 1 }
export const VERSION_NAMES = ['A', 'B', 'C'];
export const MAX_VERSIONS = 3;

export function versionsOf(p: Project): VersionsCfg | null {
  const v = extOf(p).versions as VersionsCfg | undefined;
  return v && Array.isArray(v.list) && v.list.length ? v : null;
}

function liveHarmony(p: Project): HarmonyVersion {
  const h = harmonyOf(p);
  const ids = new Set((h?.regions ?? []).flatMap((r) => r.noteIds));
  return { name: '', regions: structuredClone(h?.regions ?? []), notes: p.notes.filter((n) => ids.has(n.id)) };
}

function withVersions(p: Project, v: VersionsCfg | null): Project {
  const ext = { ...extOf(p) };
  if (v) ext.versions = v; else delete ext.versions;
  return { ...p, extensions: { ...(p.extensions ?? {}), [EXT]: ext } };
}

/** Load a stored harmony into the work (replacing the live one). The melody is never touched. */
function loadHarmony(p: Project, v: HarmonyVersion): Project {
  const { project, h } = ensureHarmony(p);
  const drop = new Set(h.regions.flatMap((r) => r.noteIds));
  const notes = [...project.notes.filter((n) => !drop.has(n.id)), ...v.notes.map((n) => structuredClone(n))];
  return withHarmony({ ...project, notes }, { ...h, regions: structuredClone(v.regions) });
}

/** Start versions (if needed) and add a copy of the current harmony as a new version; it becomes active. */
export function addVersion(p: Project): Project {
  const cur = versionsOf(p) ?? { active: 0, list: [{ ...liveHarmony(p), name: VERSION_NAMES[0] }], version: 1 as const };
  if (cur.list.length >= MAX_VERSIONS) return p;
  const list = cur.list.map((x, i) => (i === cur.active ? { ...liveHarmony(p), name: x.name } : x));
  const copy = { ...liveHarmony(p), name: VERSION_NAMES[list.length] };
  return withVersions(p, { active: list.length, list: [...list, copy], version: 1 });
}

/** Switch to another version: the live harmony is stored, the chosen one is loaded. */
export function switchVersion(p: Project, i: number): Project {
  const cur = versionsOf(p);
  if (!cur || i === cur.active || !cur.list[i]) return p;
  const list = cur.list.map((x, k) => (k === cur.active ? { ...liveHarmony(p), name: x.name } : x));
  return withVersions(loadHarmony(p, list[i]), { active: i, list, version: 1 });
}

export function removeVersion(p: Project, i: number): Project {
  const cur = versionsOf(p);
  if (!cur || cur.list.length <= 1 || !cur.list[i]) return p;
  let q = p;
  let active = cur.active;
  let list = cur.list.map((x, k) => (k === cur.active ? { ...liveHarmony(p), name: x.name } : x));
  if (i === cur.active) { const next = i === 0 ? 1 : i - 1; q = loadHarmony(q, list[next]); active = next; }
  list = list.filter((_, k) => k !== i);
  if (active > i) active--;
  return withVersions(q, list.length > 1 ? { active, list, version: 1 } : null);
}

/** Take the colours of one span from another version (fresh note ids). */
export function takeFromVersion(p: Project, i: number, span: Span): Project {
  const cur = versionsOf(p);
  const v = cur?.list[i];
  if (!cur || !v || i === cur.active) return p;
  let q = p;
  for (const r of v.regions.filter((x) => x.start < span.end && x.start + x.dur > span.start)) {
    const start = Math.max(r.start, span.start);
    const end = Math.min(r.start + r.dur, span.end);
    const nr = { ...structuredClone(r), id: newId('hr'), start, dur: end - start, noteIds: [], edited: undefined };
    const res = place(q, nr, 'replace');
    if (res.project) q = res.project;
  }
  return q;
}

/** Recolour every unlocked strip with a fresh suggestion (in order, so each one leads from the new previous one). */
export function recolour(p: Project, seed: number, privateDefs: SwatchDef[] = []): Project {
  let q = p;
  const order = [...regionsOf(p)].sort((a, b) => a.start - b.start);
  order.forEach((r, k) => {
    if (r.locked || !r.upper.length) return;
    const span = { start: r.start, end: r.start + r.dur };
    const cats: Category[] = k === order.length - 1 ? ['settle', 'suspend'] : ['continue', 'turn', 'suspend'];
    const items = suggestFor(q, span, seed + k * 7919, { exceptId: r.id, privateDefs, want: cats });
    const pick = items[(seed + k) % Math.max(1, items.length)];
    if (!pick) return;
    const nr = regionFromCandidate(q, pick, span, r.perf);
    const res = place(q, { ...nr, velocity: r.velocity, density: r.density }, 'replace');
    if (res.project) q = res.project;
  });
  return q;
}
