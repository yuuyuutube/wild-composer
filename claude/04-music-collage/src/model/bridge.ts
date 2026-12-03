/**
 * 和聲橋梁 (P1 seam): a short chord in the last beats before a seam that leans into the next
 * section's first chord. It is a SUGGESTION, never a rewrite:
 *
 *   - the two sections' own music is untouched; the bridge is one new small block placed at the
 *     end of the earlier section, and the earlier harmony / bass is only hushed under it
 *     (a transition effect, removed with the transition, one Undo);
 *   - three ways to lean, shown side by side with no "best" score:
 *       dominant  – 02's 「平滑銜接」 rule: the dominant seventh of the next chord
 *       chromatic – a seventh chord a half step above the next chord (slides down into it)
 *       sus       – the dominant with a suspended fourth (waits at the door)
 *   - voiced close to the chord it replaces (core voicing, smallest movement), on the same
 *     instruments, in the same comping rhythm.
 *
 * Chord names come from 02's chord helpers; what is played is the concrete notes.
 */
import type { Note, Project, Track } from '@core/domain/types';
import { newId } from '@core/domain/ids';
import { semanticErrors } from '@core/storage/wmf';
import { voice } from '@core/harmony/voicing';
import { m12, nameChord } from '@palette/blueprint/chords';
import { blockFromProject } from './blocks';
import { clipNotes } from './materialize';
import { blockOf, clipSpan, layout, placeBlock, setTransition } from './song';
import { BEAT, GROOVE_PART, type Block, type Lane, type Song } from './types';

export type BridgeStyle = 'dominant' | 'chromatic' | 'sus';
export const BRIDGE_STYLES: BridgeStyle[] = ['dominant', 'chromatic', 'sus'];
export const BRIDGE_HINTS: Record<BridgeStyle, string> = {
  dominant: '最後幾拍換成「往下一段走」的和弦（02 的平滑銜接）',
  chromatic: '最後幾拍從高半音的和弦滑進下一段',
  sus: '最後幾拍懸著，在下一段門口等一下',
};

interface SNote { start: number; end: number; pitch: number; velocity: number }

const TEMPLATES: Array<{ iv: number[] }> = [
  { iv: [0, 4, 7] }, { iv: [0, 3, 7] }, { iv: [0, 4, 7, 10] }, { iv: [0, 4, 7, 11] }, { iv: [0, 3, 7, 10] },
  { iv: [0, 3, 6] }, { iv: [0, 5, 7] }, { iv: [0, 2, 7] },
];

/** Best root for a set of pitch classes (template fit, the bass breaks ties). */
export function chordRoot(pitches: number[]): number | null {
  if (!pitches.length) return null;
  const pcs = new Set(pitches.map(m12));
  const bass = m12(Math.min(...pitches));
  let best: { root: number; score: number } | null = null;
  for (const r of pcs) {
    for (const t of TEMPLATES) {
      const tones = new Set(t.iv.map((i) => m12(r + i)));
      let score = 0;
      for (const pc of pcs) score += tones.has(pc) ? 1 : -0.6;
      score -= (t.iv.length - [...tones].filter((x) => pcs.has(x)).length) * 0.35;
      if (r === bass) score += 0.5;
      if (!best || score > best.score) best = { root: r, score };
    }
  }
  return best?.root ?? null;
}

/** Notes heard on one lane in [a, b), song time (erased parts and transition-added clips left out). */
function laneNotes(s: Song, laneId: string, a: number, b: number): SNote[] {
  const lay = layout(s);
  const added = new Set(s.transitions.flatMap((t) => t.addedClipIds ?? []));
  const out: SNote[] = [];
  for (const c of s.clips) {
    if (c.laneId !== laneId || c.partId === GROOVE_PART || added.has(c.id)) continue;
    const sp = clipSpan(s, c, lay);
    if (sp.end <= a || sp.start >= b) continue;
    for (const n of clipNotes(s, c, sp.start)) {
      const end = Math.min(n.start + n.dur, sp.end);
      if (end <= a || n.start >= b) continue;
      const rel = n.start - sp.start;
      if (c.erased.some(([x, y]) => rel >= x && rel < y)) continue;
      out.push({ start: n.start, end, pitch: n.pitch, velocity: n.velocity });
    }
  }
  return out.sort((x, y) => x.start - y.start || x.pitch - y.pitch);
}

const stacked = (ns: SNote[]) => {
  let most = 0;
  for (const n of ns) most = Math.max(most, ns.filter((m) => m.start < n.end && m.end > n.start).length);
  return most;
};

export interface BridgePlan {
  style: BridgeStyle;
  chord: string;
  root: number;
  intervals: number[];
  /** The lanes hushed under the bridge. */
  laneIds: string[];
  block: Block;
  /** part → lane */
  laneMap: Record<string, string>;
  /** Ticks before the seam where the bridge starts. */
  width: number;
}

/** Work out a bridge before the seam after `afterId`. Null when there is no harmony to lean with. */
export function planBridge(s: Song, afterId: string, beats: number, style: BridgeStyle): BridgePlan | null {
  const i = s.sections.findIndex((x) => x.id === afterId);
  const sec = s.sections[i];
  const next = s.sections[i + 1];
  if (!sec || !next) return null;
  const lay = layout(s);
  const sp = lay[i];
  const np = lay[i + 1];
  const w = Math.min(sec.lengthTicks, Math.max(BEAT, Math.round(beats * BEAT)));
  const a = sp.end - w;
  // lanes that carry harmony at the seam
  const chordLanes: Array<{ lane: Lane; ns: SNote[] }> = [];
  const bassLanes: Array<{ lane: Lane; ns: SNote[] }> = [];
  for (const l of s.lanes) {
    if (l.locked || ['melody', 'response', 'drums'].includes(l.role)) continue;
    const ns = laneNotes(s, l.id, a, sp.end);
    if (!ns.length) continue;
    if (l.role === 'bass') bassLanes.push({ lane: l, ns });
    else if (l.role === 'harmony' || stacked(ns) >= 2) chordLanes.push({ lane: l, ns });
  }
  if (!chordLanes.length) return null;
  chordLanes.sort((x, y) => y.ns.length - x.ns.length);
  const main = chordLanes[0];
  // the chord we replace (sounding at the bridge start, or the first one inside it)
  const at = (ns: SNote[], x: number) => ns.filter((n) => n.start <= x && n.end > x);
  let prev = at(main.ns, a);
  if (!prev.length) prev = main.ns.filter((n) => n.start === main.ns[0].start);
  const prevUpper = prev.map((n) => n.pitch).sort((x, y) => x - y);
  const bassNotes = bassLanes[0] ? at(bassLanes[0].ns, a).concat(bassLanes[0].ns.slice(0, 1)) : [];
  // the chord the next section starts with (all harmony lanes, first beat)
  const target: number[] = [];
  for (const l of s.lanes) {
    if (['melody', 'response', 'drums'].includes(l.role)) continue;
    const ns = laneNotes(s, l.id, np.start, np.start + BEAT).filter((n) => n.start <= np.start + BEAT / 2);
    if (l.role === 'harmony' || l.role === 'bass' || stacked(ns) >= 2) target.push(...ns.map((n) => n.pitch));
  }
  const nextRoot = chordRoot(target);
  if (nextRoot === null) return null;
  const root = style === 'chromatic' ? m12(nextRoot + 1) : m12(nextRoot + 7);
  const intervals = style === 'sus' ? [0, 5, 7, 10] : [0, 4, 7, 10];
  const want = new Set(intervals.map((x) => m12(root + x)));
  const have = new Set(prevUpper.map(m12));
  if (want.size === have.size && [...want].every((x) => have.has(x))) return null; // it already leans there
  // voicing: close to the chord it replaces
  const center = prevUpper.length ? prevUpper.reduce((x, y) => x + y, 0) / prevUpper.length : 62;
  const lowInChord = prevUpper.length > 2 && prevUpper[0] < 53 && prevUpper[1] - prevUpper[0] >= 5;
  const upperSrc = lowInChord ? prevUpper.slice(1) : prevUpper;
  const v = voice(intervals, root, { spread: 'close', thickness: 0, bass: 'root', center: Math.round(center), bassCenter: Math.round(bassNotes[0]?.pitch ?? (lowInChord ? prevUpper[0] : 43)), prev: upperSrc });
  // the comping rhythm of the replaced bars
  const onsets = [...new Set(main.ns.filter((n) => n.start >= a).map((n) => n.start))].sort((x, y) => x - y);
  if (!onsets.length || onsets[0] > a) onsets.unshift(a);
  const origDur = (on: number) => Math.max(0, ...main.ns.filter((n) => n.start === on).map((n) => n.end - n.start));
  const vel = Math.max(0.3, Math.min(0.9, prev.reduce((x, n) => x + n.velocity, 0) / Math.max(1, prev.length) || 0.6));
  const notes: Note[] = [];
  onsets.forEach((on, k) => {
    const nextOn = onsets[k + 1] ?? sp.end;
    const gap = nextOn - on;
    const dur = Math.max(120, Math.min(gap - 20, origDur(on) || gap - 20));
    for (const p of v.upper) notes.push({ id: newId('n'), trackId: 'bridge-chord', startTick: on - a, durationTicks: dur, pitch: p, velocity: vel });
  });
  const sepBass = bassLanes[0] && v.bass !== null;
  if (v.bass !== null && (sepBass || lowInChord)) {
    const bOn = sepBass ? [...new Set(bassLanes[0].ns.filter((n) => n.start >= a).map((n) => n.start))].sort((x, y) => x - y) : [a];
    if (!bOn.length || bOn[0] > a) bOn.unshift(a);
    bOn.forEach((on, k) => {
      const nextOn = bOn[k + 1] ?? sp.end;
      notes.push({ id: newId('n'), trackId: sepBass ? 'bridge-bass' : 'bridge-chord', startTick: on - a, durationTicks: Math.max(120, nextOn - on - 20), pitch: v.bass!, velocity: Math.min(0.9, vel + 0.05) });
    });
  }
  // instruments: the ones that were playing
  const srcTrack = (laneId: string): { track: Track; snap: Project } | null => {
    const c = s.clips.find((x) => x.laneId === laneId && x.partId !== GROOVE_PART);
    const b = c && blockOf(s, c.blockId);
    const t = b?.snapshot.tracks.find((x) => x.id === c!.partId);
    return b && t ? { track: t, snap: b.snapshot } : null;
  };
  const ch = srcTrack(main.lane.id);
  if (!ch) return null;
  const bs = sepBass ? srcTrack(bassLanes[0].lane.id) : null;
  const patches = [ch.snap.patches.find((p) => p.id === ch.track.patchId)!];
  const tracks: Track[] = [{ id: 'bridge-chord', name: '和聲橋梁', patchId: ch.track.patchId, gain: ch.track.gain }];
  if (sepBass && bs) {
    const bp = bs.snap.patches.find((p) => p.id === bs.track.patchId)!;
    const pid = patches.some((p) => p.id === bp.id) ? (JSON.stringify(patches.find((p) => p.id === bp.id)) === JSON.stringify(bp) ? bp.id : `${bp.id}-b`) : bp.id;
    if (!patches.some((p) => p.id === pid)) patches.push({ ...bp, id: pid });
    tracks.push({ id: 'bridge-bass', name: '橋梁低音', patchId: pid, gain: bs.track.gain });
  }
  if (patches.some((p) => !p)) return null;
  const chord = nameChord(root, intervals, null) ?? '';
  const project: Project = {
    format: 'wild-music', version: '0.1.0', kind: 'melody', id: newId('brg'), title: `和聲橋梁 ${chord}`.trim(), ppq: 960, tempoBpm: s.tempoBpm, meter: [4, 4],
    lengthTicks: w, tracks, patches, notes, assistance: { ...ch.snap.assistance },
  };
  if (semanticErrors(project).length) return null;
  const block = blockFromProject(project, { tool: '04', title: '和聲橋梁' }, { name: `和聲橋梁 ${chord}`.trim(), roles: { 'bridge-chord': 'harmony', 'bridge-bass': 'bass' } });
  block.transform = { op: 'bridge', label: `和聲橋梁（${chord}）`, params: { style, root, intervals } };
  const laneMap: Record<string, string> = { 'bridge-chord': main.lane.id };
  if (sepBass) laneMap['bridge-bass'] = bassLanes[0].lane.id;
  const laneIds = [...chordLanes.map((x) => x.lane.id), ...(sepBass ? [bassLanes[0].lane.id] : [])];
  return { style, chord, root, intervals, laneIds, block, laneMap, width: w };
}

/** The song with a harmony bridge at the seam after `afterId` (null = not possible here). */
export function withBridge(s: Song, afterId: string, beats: number, style: BridgeStyle): { song: Song; plan: BridgePlan } | null {
  const plan = planBridge(s, afterId, beats, style);
  if (!plan) return null;
  const sec = s.sections.find((x) => x.id === afterId)!;
  // drop an earlier transition here first (its added clips go with it)
  const base = setTransition(s, afterId, 'direct', 0);
  const r = placeBlock(base, plan.block, afterId, sec.lengthTicks - plan.width, { laneMap: plan.laneMap });
  const song = setTransition(r.song, afterId, 'bridge', plan.width / BEAT, plan.laneIds, r.clipIds);
  return { song: { ...song, transitions: song.transitions.map((t) => (t.afterSectionId === afterId ? { ...t, style, chord: plan.chord } : t)) }, plan };
}
