import { ticksToSec } from '../domain/music';
import { EXT, type Note, type Patch, type Project, type Track, type TrackExt } from '../domain/types';
import { expandSettings, hitsInRange, type GrooveSettings } from '../domain/grooves';
import { newDrumState, playDrum } from './drums';
import { adaptHit, melodyBusyness } from '../domain/adaptive';
import { recipeOf } from './patches';
import { curveCents, isAudible } from './schedule';
import { buildVoice, createGraph, type Graph, type Voice } from './voice';

export const EXPORT_SAMPLE_RATE = 44100;
export const EXPORT_MASTER = 0.8;
export const REVERB_TAIL = 1.8;

export function releaseOf(patch: Patch, portable: boolean): number {
  const r = portable ? null : recipeOf(patch);
  if (!r) return patch.portable.releaseSec;
  return Math.max(...[r, ...(r.stack ?? []).map((x) => x.recipe)].map((x) => x.env.r * 2.5 + (x.space ? REVERB_TAIL : 0)));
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
  sendDest?: AudioNode,
): Voice {
  const soft = (n.extensions?.[EXT] as { soft?: number } | undefined)?.soft;
  const tone = (track.extensions?.[EXT] as TrackExt | undefined)?.tone;
  return buildVoice(g, patch, {
    tone,
    pitch: n.pitch,
    curve: curveCents(n, p.tempoBpm),
    on: when,
    hold: holdSec,
    velocity: n.velocity,
    gain: track.gain,
    soft: typeof soft === 'number' ? Math.max(0, Math.min(1, soft)) : undefined,
  }, dest, portable, sendDest);
}

export interface RenderOptions {
  sampleRate?: number;
  portable?: boolean;
  /** Only these tracks (default: what is audible with current mute/solo). */
  trackIds?: Set<string>;
  masterGain?: number;
  maxTailSec?: number;
  onProgress?: (fraction: number) => void;
  /** Mix the groove in (same pattern code as live playback). Never the metronome. */
  groove?: { settings: GrooveSettings; volume: number } | null;
  /** Render only the groove, no melody (A/B groove files). */
  grooveOnly?: boolean;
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
    const rel = (t.extensions?.[EXT] as TrackExt | undefined)?.tone?.release ?? 0;
    last = Math.max(last, ticksToSec(n.startTick + n.durationTicks, p.tempoBpm) + releaseOf(patch, !!opts.portable) * 2 ** (Math.max(0, rel) * 1.6));
  }
  if (opts.groove) last = Math.max(last, clip + 1.2); // drum tails past the last bar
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
  if (opts.groove) {
    const exp = expandSettings(opts.groove.settings);
    if (exp) {
      const bus = ctx.createGain();
      bus.gain.value = opts.groove.volume;
      bus.connect(g.input);
      const st = newDrumState();
      const busy = opts.groove.settings.adaptive ? melodyBusyness(p) : null;
      for (const h of hitsInRange(exp, 0, p.lengthTicks)) {
        const vel = busy ? adaptHit(h, h.at, busy) : h.vel;
        if (vel === null) continue;
        playDrum(g, h.voice, ticksToSec(h.at, p.tempoBpm), vel, bus, st);
      }
    }
  }
  for (const n of opts.grooveOnly ? [] : p.notes) {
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
