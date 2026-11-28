import { ticksToSec } from '../domain/music';
import { EXT, type Note, type Patch, type Project, type Track } from '../domain/types';
import { recipeOf } from './patches';
import { curveCents, isAudible } from './schedule';
import { buildVoice, createGraph, type Graph, type Voice } from './voice';

export const EXPORT_SAMPLE_RATE = 44100;
export const EXPORT_MASTER = 0.8;
export const REVERB_TAIL = 1.8;

export function releaseOf(patch: Patch, portable: boolean): number {
  const r = portable ? null : recipeOf(patch);
  if (!r) return patch.portable.releaseSec;
  return r.env.r * 2.5 + (r.space ? REVERB_TAIL : 0);
}

/** Schedule one note on a graph. Shared by live playback and offline export. */
export function scheduleNote(
  g: Graph,
  p: Project,
  n: Note,
  track: Track,
  patch: Patch,
  when: number,
  holdSec: number,
  dest: AudioNode,
  portable: boolean,
): Voice {
  const soft = (n.extensions?.[EXT] as { soft?: number } | undefined)?.soft;
  return buildVoice(g, patch, {
    pitch: n.pitch,
    curve: curveCents(n, p.tempoBpm),
    on: when,
    hold: holdSec,
    velocity: n.velocity,
    gain: track.gain,
    soft: typeof soft === 'number' ? Math.max(0, Math.min(1, soft)) : undefined,
  }, dest, portable);
}

export interface RenderOptions {
  sampleRate?: number;
  portable?: boolean;
  /** Only these tracks (default: what is audible with current mute/solo). */
  trackIds?: Set<string>;
  masterGain?: number;
  maxTailSec?: number;
  onProgress?: (fraction: number) => void;
}

export function renderSeconds(p: Project, opts: RenderOptions = {}): number {
  const clip = ticksToSec(p.lengthTicks, p.tempoBpm);
  const tracks = new Map(p.tracks.map((t) => [t.id, t]));
  const patches = new Map(p.patches.map((x) => [x.id, x]));
  let last = 0;
  for (const n of p.notes) {
    const t = tracks.get(n.trackId);
    if (!t || !includeTrack(p, t, opts)) continue;
    const patch = patches.get(t.patchId);
    if (!patch) continue;
    last = Math.max(last, ticksToSec(n.startTick + n.durationTicks, p.tempoBpm) + releaseOf(patch, !!opts.portable));
  }
  return Math.min(Math.max(clip, last) + 0.05, clip + (opts.maxTailSec ?? 8));
}

function includeTrack(p: Project, t: Track, opts: RenderOptions) {
  return opts.trackIds ? opts.trackIds.has(t.id) : isAudible(p, t);
}

export async function renderProject(p: Project, opts: RenderOptions = {}): Promise<AudioBuffer> {
  const sr = opts.sampleRate ?? EXPORT_SAMPLE_RATE;
  const sec = renderSeconds(p, opts);
  const ctx = new OfflineAudioContext(2, Math.ceil(sec * sr), sr);
  const g = createGraph(ctx, opts.masterGain ?? EXPORT_MASTER);
  const tracks = new Map(p.tracks.map((t) => [t.id, t]));
  const patches = new Map(p.patches.map((x) => [x.id, x]));
  for (const n of p.notes) {
    const t = tracks.get(n.trackId);
    if (!t || !includeTrack(p, t, opts) || n.velocity <= 0) continue;
    const patch = patches.get(t.patchId);
    if (!patch) continue;
    scheduleNote(g, p, n, t, patch, ticksToSec(n.startTick, p.tempoBpm), ticksToSec(n.durationTicks, p.tempoBpm), g.input, !!opts.portable);
  }
  if (opts.onProgress) {
    const steps = 10;
    for (let i = 1; i < steps; i++) {
      const at = (sec * i) / steps;
      ctx.suspend(at).then(() => { opts.onProgress!(i / steps); ctx.resume(); }).catch(() => undefined);
    }
  }
  const buf = await ctx.startRendering();
  opts.onProgress?.(1);
  return buf;
}

export function bufferChannels(buf: AudioBuffer): Float32Array[] {
  return Array.from({ length: buf.numberOfChannels }, (_, i) => buf.getChannelData(i));
}

/** Last-resort safety: scale down if anything exceeds `ceiling`. Returns the factor applied. */
export function safetyScale(chs: Float32Array[], ceiling = 0.98): number {
  let peak = 0;
  for (const c of chs) for (let i = 0; i < c.length; i++) peak = Math.max(peak, Math.abs(c[i]));
  if (peak <= ceiling || peak === 0) return 1;
  const k = ceiling / peak;
  for (const c of chs) for (let i = 0; i < c.length; i++) c[i] *= k;
  return k;
}
