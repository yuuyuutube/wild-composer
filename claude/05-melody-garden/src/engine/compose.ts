/**
 * Melody + world → one WMF project (playback, offline render, export).
 *
 * The backing is laid under the melody with 01's own importer (`mergeIntoWork`): it is
 * repeated ('loop') or played once ('once') and cut at the melody's end, and 02's harmony
 * strips are repeated with it, so the harmony guide stays exact over the whole length.
 * The melody notes are never touched. Seed and backing share one transport (ticks).
 */
import { mergeIntoWork, type Fit } from '@core/harmony/importBacking';
import { backingOf } from '@core/harmony/backings';
import { buildGuide, type GuideProvider } from '@core/harmony/guide';
import { newProject } from '@core/domain/project';
import { DEFAULT_ASSISTANCE } from '@core/domain/scales';
import type { Assistance, Patch, Project, Track } from '@core/domain/types';
import { LEAD, type Environment, type Mel } from './types';

export const MELODY_TRACK = 'garden-melody';

const cache = new Map<string, Project>();

/** The world's backing laid over `lengthTicks` (cached; null when the world has no backing). */
export function backingFor(env: Environment | null, lengthTicks: number, tempoBpm: number): Project | null {
  if (!env?.backing || !env.backing.notes.length) return null;
  const key = `${env.id}|${env.repeat}|${lengthTicks}|${tempoBpm}|${env.backing.id}|${env.backing.notes.length}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const empty: Project = { ...newProject(env.name), tempoBpm, lengthTicks, tracks: [], patches: [], notes: [], strokes: [] };
  const src = env.backing;
  const ids = backingOf(src)?.trackIds.filter((id) => src.tracks.some((t) => t.id === id)) ?? src.tracks.map((t) => t.id);
  const fit: Fit = src.lengthTicks === lengthTicks ? 'asis' : src.lengthTicks < lengthTicks ? (env.repeat === 'loop' ? 'loop' : 'asis') : 'cut';
  const r = mergeIntoWork(empty, src, { backing: ids.length ? ids : src.tracks.map((t) => t.id), melody: [] }, fit);
  if ('error' in r) return null;
  const p = { ...r.project, assistance: src.assistance ?? empty.assistance };
  if (cache.size > 40) cache.clear();
  cache.set(key, p);
  return p;
}

/** Harmony guide over the whole length (known from 02 strips, estimated from notes, or none). */
export function guideFor(env: Environment | null, lengthTicks: number, tempoBpm: number): GuideProvider | null {
  const b = backingFor(env, lengthTicks, tempoBpm);
  return b ? buildGuide(b) : null;
}

/** The key the world says it is in (its assistance), else C major. */
export function keyOf(env: Environment | null): Pick<Assistance, 'rootPitchClass' | 'scaleIntervals'> {
  const a = env?.backing?.assistance;
  return a && Array.isArray(a.scaleIntervals) && a.scaleIntervals.length ? { rootPitchClass: a.rootPitchClass, scaleIntervals: a.scaleIntervals } : { rootPitchClass: 0, scaleIntervals: DEFAULT_ASSISTANCE.scaleIntervals };
}

export interface Layer {
  mel: Mel;
  patch: Patch;
  /** Track id inside the composed project. */
  trackId?: string;
  name?: string;
  gain?: number;
}

/**
 * Compose layers (melody lines) and, optionally, the world's backing into one project.
 * Note ids are prefixed per layer only when two layers would collide.
 */
export function compose(o: { title: string; tempoBpm: number; layers: Layer[]; env?: Environment | null; withBacking?: boolean; lengthTicks?: number }): Project {
  const L = o.lengthTicks ?? Math.max(1, ...o.layers.map((l) => l.mel.lengthTicks));
  const bk = o.withBacking ? backingFor(o.env ?? null, L, o.tempoBpm) : null;
  const base: Project = bk ? { ...bk, title: o.title, tempoBpm: o.tempoBpm, lengthTicks: L } : { ...newProject(o.title), tempoBpm: o.tempoBpm, lengthTicks: L, tracks: [], patches: [], notes: [], strokes: [] };
  const tracks: Track[] = [...base.tracks];
  const patches: Patch[] = [...base.patches];
  const notes = [...base.notes];
  const usedNote = new Set(notes.map((n) => n.id));
  o.layers.forEach((l, i) => {
    const tid = l.trackId ?? (i === 0 ? MELODY_TRACK : `${MELODY_TRACK}-${i + 1}`);
    let pid = l.patch.id;
    if (patches.some((x) => x.id === pid && JSON.stringify(x) !== JSON.stringify(l.patch))) pid = `${pid}-${i + 1}`;
    if (!patches.some((x) => x.id === pid)) patches.push({ ...l.patch, id: pid });
    tracks.push({ id: tid, name: l.name ?? (i === 0 ? '主旋律' : `旋律 ${i + 1}`), patchId: pid, gain: l.gain ?? 0.8 });
    for (const n of l.mel.notes) {
      if (n.startTick >= L) continue;
      const id = usedNote.has(n.id) ? `${tid}:${n.id}` : n.id;
      usedNote.add(id);
      notes.push(n.trackId === tid && id === n.id ? n : { ...n, id, trackId: tid });
    }
  });
  return { ...base, tracks, patches, notes };
}

/** A melody line on its own as a plain WMF project (track `lead`). */
export function melProject(mel: Mel, patch: Patch, title: string, tempoBpm: number, assistance?: Assistance): Project {
  const p = newProject(title);
  return { ...p, title, tempoBpm, lengthTicks: mel.lengthTicks, tracks: [{ id: LEAD, name: '主旋律', patchId: patch.id, gain: 0.8 }], patches: [patch], notes: mel.notes.map((n) => (n.trackId === LEAD ? n : { ...n, trackId: LEAD })), strokes: [], assistance: assistance ?? p.assistance };
}
