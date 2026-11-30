/**
 * HARMONY GUIDE (pure). Turns a backing into time regions — "which pitches sit
 * well here" — and turns those into a pitch picker for new strokes.
 *
 * - Regions are half-open [startTick, endTick), sorted, non-overlapping; lookup
 *   is a binary search by the tick where the note really lands (never the
 *   playhead).
 * - Known regions come from 02's structured harmony data. Without it, regions
 *   are ESTIMATED from the backing's actual notes per half bar (arpeggios and
 *   overlaps are pooled, so a note-off never splits a chord). Microtonal or
 *   empty spots stay unknown: no fake chord, the old assistance applies.
 * - Pitch classes are integers 0–11 in any key: a G♯ in E7 or a B♭ in C7 is a
 *   core tone, never filtered by a C-major scale afterwards.
 */
import { EXT, TICKS_PER_BAR, type Assistance, type Note, type Project } from '../domain/types';
import { notePitchAt } from '../domain/music';
import { harmonyOf, type HarmonyRegion } from './model';
import { backingOf } from './backings';

export type GuideStrength = 'strong' | 'flow' | 'wild' | 'free';

export const STRENGTHS: Array<{ id: GuideStrength; name: string; hint: string }> = [
  { id: 'strong', name: '貼著色帶畫', hint: '新的音會落在和聲裡' },
  { id: 'flow', name: '自由穿梭', hint: '停留的音靠近和聲，經過的音自由' },
  { id: 'wild', name: '偶爾出走', hint: '多保留原本畫的高度和張力' },
  { id: 'free', name: '完全自由', hint: '只看色帶，不改你畫的音' },
];

export interface GuideRegion {
  startTick: number;
  endTick: number;
  core: number[];
  color: number[];
  bass?: number;
  source: 'preset' | 'local-02' | 'inferred' | 'manual';
  confidence: 'known' | 'estimated' | 'unknown';
  label?: string;
  /** Paint colour for the band (from the swatch when known). */
  paint?: string;
  sourceTrackIds: string[];
}

export interface GuideCfg {
  version: 1;
  /** Show the band and the pitch tint. */
  show: boolean;
  strength: GuideStrength;
  /** Strength chosen by the user (otherwise it follows the mode). */
  explicit?: boolean;
}

export const defaultStrength = (mode: Assistance['mode']): GuideStrength => (mode === 'greenhouse' ? 'flow' : mode === 'wild' ? 'wild' : 'free');

const extOf = (p: Project) => (p.extensions?.[EXT] as Record<string, unknown> | undefined) ?? {};
export function guideCfg(p: Project): GuideCfg {
  const g = extOf(p).guide as Partial<GuideCfg> | undefined;
  const strength = g?.explicit && g.strength ? g.strength : defaultStrength(p.assistance.mode);
  return { version: 1, show: g?.show ?? true, strength, explicit: g?.explicit };
}
export function withGuideCfg(p: Project, patch: Partial<GuideCfg>): Project {
  const cur = (extOf(p).guide as Partial<GuideCfg> | undefined) ?? {};
  return { ...p, extensions: { ...(p.extensions ?? {}), [EXT]: { ...extOf(p), guide: { version: 1, show: true, ...cur, ...patch } } } };
}

const m12 = (v: number) => ((Math.round(v) % 12) + 12) % 12;

/** Known regions from 02 strips. A rest strip (呼吸) leaves a gap: no guide there. */
export function fromHarmony(regions: HarmonyRegion[], scale: { root: number; intervals: number[] }, trackIds: string[]): GuideRegion[] {
  const scalePcs = new Set(scale.intervals.map((i) => m12(scale.root + i)));
  const out: GuideRegion[] = [];
  for (const r of [...regions].sort((a, b) => a.start - b.start)) {
    if (!r.upper.length && r.bass === null) continue;
    const root = Math.round(r.root);
    let core: number[];
    let ext: number[] = [];
    if (r.custom) core = [...new Set([...r.upper, ...(r.bass === null ? [] : [r.bass])].map(m12))];
    else {
      core = [...new Set(r.swatch.intervals.filter((i) => i < 12).map((i) => m12(root + i)))];
      ext = [...new Set(r.swatch.intervals.filter((i) => i >= 12).map((i) => m12(root + i)))].filter((pc) => !core.includes(pc));
      if (r.bass !== null && !core.includes(m12(r.bass))) core.push(m12(r.bass));
    }
    // colour: extensions plus palette tones that don't rub a semitone above a core tone
    const color = [...new Set([...ext, ...[...scalePcs].filter((pc) => !core.includes(pc) && !core.includes(m12(pc - 1)))])].filter((pc) => !core.includes(pc));
    const frac = [...r.upper, ...(r.bass === null ? [] : [r.bass])].some((x) => Math.abs(x - Math.round(x)) > 0.2);
    out.push({
      startTick: r.start, endTick: r.start + r.dur, core: frac ? [] : core.sort((a, b) => a - b), color: frac ? [] : color.sort((a, b) => a - b),
      bass: r.bass === null ? undefined : m12(r.bass), source: 'local-02', confidence: frac ? 'unknown' : 'known',
      label: r.source?.reason && /^[A-G]/.test(r.source.reason) ? r.source.reason : r.swatch.name, paint: r.swatch.color, sourceTrackIds: trackIds,
    });
  }
  return out;
}

/**
 * Estimate regions from the backing's notes: one window per half bar, weights by
 * overlap (long and on-beat notes count more); windows with the same core are
 * merged, so an arpeggio over a bar is one region.
 */
export function inferRegions(notes: Note[], lengthTicks: number, trackIds: string[], win = TICKS_PER_BAR / 2): GuideRegion[] {
  const out: GuideRegion[] = [];
  for (let t = 0; t < lengthTicks; t += win) {
    const end = Math.min(lengthTicks, t + win);
    const w = new Array(12).fill(0);
    let micro = 0;
    let total = 0;
    let lowest = Infinity;
    let lowestPc: number | undefined;
    for (const n of notes) {
      const s = Math.max(t, n.startTick);
      const e = Math.min(end, n.startTick + n.durationTicks);
      if (e <= s) continue;
      const p = notePitchAt(n, s);
      const weight = ((e - s) / 480) * (n.startTick % 960 === 0 ? 1.3 : 1);
      total += weight;
      if (Math.abs(p - Math.round(p)) > 0.2 || n.pitchCurve?.length) { micro += weight; continue; }
      w[m12(p)] += weight;
      if (p < lowest) { lowest = p; lowestPc = m12(p); }
    }
    if (total === 0) continue;
    const max = Math.max(...w);
    let core = w.map((v, pc) => ({ v, pc })).filter((x) => x.v > 0 && x.v >= max * 0.3).sort((a, b) => b.v - a.v).slice(0, 5).map((x) => x.pc);
    const unknown = micro > total * 0.5 || core.length === 0;
    if (unknown) core = [];
    const reg: GuideRegion = { startTick: t, endTick: end, core: core.sort((a, b) => a - b), color: [], bass: unknown ? undefined : lowestPc, source: 'inferred', confidence: unknown ? 'unknown' : 'estimated', sourceTrackIds: trackIds };
    const last = out[out.length - 1];
    if (last && last.endTick === t && last.confidence === reg.confidence && last.core.join() === reg.core.join()) last.endTick = end;
    else out.push(reg);
  }
  return out;
}

export class GuideProvider {
  readonly regions: GuideRegion[];
  constructor(regions: GuideRegion[]) {
    // sorted, non-empty, half-open; an overlap is resolved in favour of the earlier region (stable)
    const sorted = regions.filter((r) => r.endTick > r.startTick).sort((a, b) => a.startTick - b.startTick);
    const clean: GuideRegion[] = [];
    for (const r of sorted) {
      const prev = clean[clean.length - 1];
      if (prev && r.startTick < prev.endTick) {
        if (r.endTick <= prev.endTick) continue;
        clean.push({ ...r, startTick: prev.endTick });
      } else clean.push(r);
    }
    this.regions = clean;
  }
  /** Region containing `tick` (start ≤ tick < end), by binary search. */
  at(tick: number): GuideRegion | null {
    const rs = this.regions;
    let lo = 0;
    let hi = rs.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const r = rs[mid];
      if (tick < r.startTick) hi = mid - 1;
      else if (tick >= r.endTick) lo = mid + 1;
      else return r;
    }
    return null;
  }
  between(a: number, b: number): GuideRegion[] { return this.regions.filter((r) => r.startTick < b && r.endTick > a); }
}

/** The guide for a work: known regions from 02 strips, estimated ones for other backing voices. Null without a backing. */
export function buildGuide(p: Project): GuideProvider | null {
  const b = backingOf(p);
  if (!b || !b.trackIds.length) return null;
  const h = harmonyOf(p);
  const harmIds = h ? [h.harmonyTrackId, h.bassTrackId] : [];
  const usesHarmony = !!h && b.trackIds.some((id) => harmIds.includes(id)) && h.regions.length > 0;
  const scale = { root: p.assistance.rootPitchClass, intervals: p.assistance.scaleIntervals };
  const known = usesHarmony ? fromHarmony(h!.regions.filter((r) => !r.edited), scale, harmIds) : [];
  // estimated: other backing tracks, plus 02 strips whose notes were edited elsewhere
  const otherIds = b.trackIds.filter((id) => !usesHarmony || !harmIds.includes(id));
  const editedIds = new Set(usesHarmony ? h!.regions.filter((r) => r.edited).flatMap((r) => r.noteIds) : []);
  const est = inferRegions(p.notes.filter((n) => otherIds.includes(n.trackId) || editedIds.has(n.id)), p.lengthTicks, otherIds.length ? otherIds : harmIds);
  // known regions win where both exist
  const merged = [...known, ...est.filter((e) => !known.some((k) => k.startTick < e.endTick && k.endTick > e.startTick))];
  return new GuideProvider(merged);
}

/** Pitch picker for a strength: raw pitch at a tick → guided pitch, or null to fall back to the normal snapping. */
export function makePicker(provider: GuideProvider | null, strength: GuideStrength) {
  return (raw: number, tick: number, dur: number): number | null => {
    if (!provider || strength === 'free') return null;
    const r = provider.at(tick);
    if (!r || r.confidence === 'unknown' || !r.core.length) return null;
    const stay = tick % 960 === 0 || dur >= 720;
    const core = new Set(r.core);
    const color = new Set(r.color);
    let range = 4;
    let ok: (pc: number) => boolean;
    if (strength === 'strong') { range = 7; ok = (pc) => core.has(pc); }
    else if (strength === 'flow') { range = 3; ok = stay ? (pc) => core.has(pc) : (pc) => core.has(pc) || color.has(pc); }
    else {
      // wild: only a held / on-beat note that is already close to a chord tone is pulled in
      if (!stay) return Math.round(raw);
      range = 0.75; ok = (pc) => core.has(pc);
    }
    let best: number | null = null;
    let bestCost = Infinity;
    for (let p = Math.floor(raw - range); p <= Math.ceil(raw + range); p++) {
      if (p < 0 || p > 127 || Math.abs(p - raw) > range) continue;
      const pc = m12(p);
      if (!ok(pc)) continue;
      const cost = Math.abs(p - raw) - (core.has(pc) ? 0.15 : 0);
      if (cost < bestCost) { bestCost = cost; best = p; }
    }
    if (best === null && strength === 'wild') return Math.round(raw);
    return best;
  };
}

/** Guide generated material (dice, stamps): important notes move to a chord tone nearby, passing notes may use colour tones. */
export function guideEvents<T extends { tick: number; dur: number; pitch: number }>(evs: T[], provider: GuideProvider | null, strength: GuideStrength): T[] {
  if (!provider || strength === 'free') return evs;
  const pick = makePicker(provider, strength === 'strong' ? 'strong' : 'flow');
  return evs.map((e) => {
    if (Math.abs(e.pitch - Math.round(e.pitch)) > 1e-6) return e; // microtonal material is left as it is
    const p = pick(e.pitch, e.tick, e.dur);
    return p === null || Math.abs(p - e.pitch) > 2 ? e : { ...e, pitch: p };
  });
}

/**
 * 「跟著和聲走」 for chosen notes that cross chord changes (an explicit action,
 * previewed before it is applied):
 *  - split: the note becomes one note per region, each on the nearest chord tone;
 *  - glide: the note keeps its start and length and slides to the nearest chord
 *    tone of each new region (a real pitch curve).
 * Notes that don't cross a boundary, and notes without a known harmony, are left alone.
 * Velocity, track and source stroke are kept; no zero-length notes, nothing outside the clip.
 */
export function followHarmony(notes: Note[], ids: Set<string>, provider: GuideProvider, mode: 'split' | 'glide'): Note[] {
  const out: Note[] = [];
  const nearestCore = (pitch: number, r: GuideRegion): number => {
    let best = pitch;
    let bestD = Infinity;
    for (let p = Math.floor(pitch) - 6; p <= Math.ceil(pitch) + 6; p++) {
      if (!r.core.includes(m12(p))) continue;
      const d = Math.abs(p - pitch);
      if (d < bestD) { bestD = d; best = p; }
    }
    return best;
  };
  for (const n of notes) {
    if (!ids.has(n.id) || n.pitchCurve?.length) { out.push(n); continue; }
    const end = n.startTick + n.durationTicks;
    const regs = provider.between(n.startTick, end).filter((r) => r.confidence !== 'unknown' && r.core.length);
    if (regs.length < 2) { out.push(n); continue; }
    if (mode === 'split') {
      regs.forEach((r, i) => {
        const s = Math.max(n.startTick, r.startTick);
        const e = Math.min(end, r.endTick);
        if (e - s < 30) return;
        const pitch = i === 0 ? n.pitch : nearestCore(n.pitch, r);
        out.push({ ...n, id: i === 0 ? n.id : `${n.id}.h${i}`, startTick: s, durationTicks: e - s, pitch });
      });
    } else {
      const curve: Array<{ tickOffset: number; semitones: number }> = [{ tickOffset: 0, semitones: 0 }];
      let cur = n.pitch;
      for (const r of regs.slice(1)) {
        const target = nearestCore(n.pitch, r);
        if (target === cur) continue;
        const at = r.startTick - n.startTick;
        curve.push({ tickOffset: Math.max(1, at - 60), semitones: cur - n.pitch });
        curve.push({ tickOffset: Math.min(n.durationTicks, at + 60), semitones: target - n.pitch });
        cur = target;
      }
      out.push(curve.length > 1 ? { ...n, pitchCurve: curve } : n);
    }
  }
  return out;
}
