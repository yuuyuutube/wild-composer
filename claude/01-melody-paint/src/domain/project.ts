import { DEFAULT_TIMBRE, patchFromTimbre, timbreById, TIMBRES } from '../audio/patches';
import { newId } from './ids';
import { DEFAULT_ASSISTANCE } from './scales';
import { EXT, TICKS_PER_BAR, type Patch, type Project, type Track, type TrackExt } from './types';

export const DEFAULT_BPM = 96;
export const DEFAULT_BARS = 4;

export function newProject(title = '未命名旋律'): Project {
  const patch = patchFromTimbre(timbreById(DEFAULT_TIMBRE)!);
  return {
    format: 'wild-music',
    version: '0.1.0',
    kind: 'melody',
    id: newId('melody'),
    title,
    ppq: 960,
    tempoBpm: DEFAULT_BPM,
    meter: [4, 4],
    lengthTicks: DEFAULT_BARS * TICKS_PER_BAR,
    tracks: [{ id: 'lead', name: '主旋律', patchId: patch.id, gain: 0.8 }],
    patches: [patch],
    notes: [],
    strokes: [],
    assistance: { ...DEFAULT_ASSISTANCE, scaleIntervals: [...DEFAULT_ASSISTANCE.scaleIntervals] },
  };
}

export const trackExt = (t: Track): TrackExt => (t.extensions?.[EXT] as TrackExt | undefined) ?? {};

export function setTrackExt(p: Project, trackId: string, patch: Partial<TrackExt>): Project {
  return {
    ...p,
    tracks: p.tracks.map((t) => (t.id === trackId ? { ...t, extensions: { ...(t.extensions ?? {}), [EXT]: { ...trackExt(t), ...patch } } } : t)),
  };
}

export function updateTrack(p: Project, trackId: string, patch: Partial<Track>): Project {
  return { ...p, tracks: p.tracks.map((t) => (t.id === trackId ? { ...t, ...patch } : t)) };
}

/** Ensure a patch for a house timbre exists; returns its id and the (maybe new) project. */
export function ensureTimbrePatch(p: Project, timbreId: string): { project: Project; patchId: string } {
  const existing = p.patches.find((x) => (x.extensions?.[EXT] as { timbre?: string } | undefined)?.timbre === timbreId && x.id === `cw-${timbreId}`);
  if (existing) return { project: p, patchId: existing.id };
  const t = timbreById(timbreId) ?? TIMBRES[0];
  let id = `cw-${t.id}`;
  let k = 2;
  while (p.patches.some((x) => x.id === id)) id = `cw-${t.id}-${k++}`;
  const patch: Patch = patchFromTimbre(t, id);
  return { project: { ...p, patches: [...p.patches, patch] }, patchId: id };
}

/** Drop patches no track references (keeps files tidy; never touches used ones). */
export function prunePatches(p: Project): Project {
  const used = new Set(p.tracks.map((t) => t.patchId));
  // only house patches are pruned; imported patches are kept even when unused
  const patches = p.patches.filter((x) => used.has(x.id) || !(x.extensions?.[EXT] as { timbre?: string } | undefined)?.timbre);
  return patches.length === p.patches.length ? p : { ...p, patches };
}

export const TRACK_NAMES = ['主旋律', '第二聲部', '第三聲部', '第四聲部', '第五聲部', '第六聲部'];

export function addTrack(p: Project, timbreId: string): { project: Project; trackId: string } {
  const { project, patchId } = ensureTimbrePatch(p, timbreId);
  let id = `voice-${project.tracks.length + 1}`;
  let k = project.tracks.length + 2;
  while (project.tracks.some((t) => t.id === id)) id = `voice-${k++}`;
  const name = TRACK_NAMES[project.tracks.length] ?? `聲部 ${project.tracks.length + 1}`;
  const track: Track = { id, name, patchId, gain: 0.7 };
  return { project: { ...project, tracks: [...project.tracks, track] }, trackId: id };
}

export function removeTrack(p: Project, trackId: string): Project {
  if (p.tracks.length <= 1) return p;
  const strokes = (p.strokes ?? []).filter((s) => s.trackId !== trackId);
  const strokeIds = new Set(strokes.map((s) => s.id));
  const notes = p.notes
    .filter((n) => n.trackId !== trackId)
    .map((n) => (n.sourceStrokeId && !strokeIds.has(n.sourceStrokeId) ? (({ sourceStrokeId: _s, ...rest }) => rest)(n) : n));
  return prunePatches({ ...p, tracks: p.tracks.filter((t) => t.id !== trackId), notes, strokes: p.strokes ? strokes : undefined });
}

export function duplicateProject(p: Project): Project {
  return { ...structuredClone(p), id: newId('melody'), title: `${p.title} 副本` };
}
