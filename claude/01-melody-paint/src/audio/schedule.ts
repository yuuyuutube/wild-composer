/**
 * Pure timing helpers shared by the live engine, the offline renderer and the
 * pure-JS portable reference renderer. No AudioContext here.
 */
import { curveAt, pitchToHz, ticksToSec } from '../domain/music';
import type { Note, PortablePatch, Project, Track } from '../domain/types';
import { EXT, type TrackExt } from '../domain/types';

export const MIN_ATTACK = 0.002; // avoids a click for attack = 0 (documented)
export const MIN_RELEASE = 0.004;

/** Linear ADSR value `t` seconds after note-on, before note-off. */
export function adsrAt(t: number, a: number, d: number, s: number): number {
  if (t < 0) return 0;
  if (t < a) return t / a;
  if (t < a + d) return 1 - (1 - s) * ((t - a) / d);
  return s;
}

export interface EnvShape { a: number; d: number; s: number; r: number }

/** Envelope at time t (seconds from on) for a note held for `hold` seconds. */
export function envAt(t: number, hold: number, e: EnvShape): number {
  const a = Math.max(MIN_ATTACK, e.a);
  const r = Math.max(MIN_RELEASE, e.r);
  if (t < hold) return adsrAt(t, a, e.d, e.s);
  const v0 = adsrAt(hold, a, e.d, e.s);
  const u = (t - hold) / r;
  return u >= 1 ? 0 : v0 * (1 - u);
}

export const portableEnv = (p: PortablePatch): EnvShape => ({ a: p.attackSec, d: p.decaySec, s: p.sustain, r: p.releaseSec });

/** Curve as (seconds from note-on, cents) points for AudioParam automation. */
export function curveCents(n: Note, bpm: number): Array<[number, number]> {
  if (!n.pitchCurve) return [];
  return n.pitchCurve.map((c) => [ticksToSec(c.tickOffset, bpm), c.semitones * 100]);
}

export function isAudible(p: Project, t: Track): boolean {
  const ext = (tr: Track) => (tr.extensions?.[EXT] as TrackExt | undefined) ?? {};
  const anySolo = p.tracks.some((x) => ext(x).solo);
  if (anySolo) return !!ext(t).solo;
  return !ext(t).mute;
}

/**
 * Reference renderer for the WMF portable semantics, sample by sample, mono.
 * Used by tests to check pitch, timing and silence without a browser.
 */
export function renderPortableReference(p: Project, sampleRate = 44100, tailSec = 1.5): Float32Array {
  const clipSec = ticksToSec(p.lengthTicks, p.tempoBpm);
  const frames = Math.ceil((clipSec + tailSec) * sampleRate);
  const out = new Float32Array(frames);
  const patches = new Map(p.patches.map((x) => [x.id, x.portable]));
  const tracks = new Map(p.tracks.map((t) => [t.id, t]));
  const nyq = sampleRate / 2;
  for (const n of p.notes) {
    const track = tracks.get(n.trackId);
    if (!track) continue;
    const pp = patches.get(track.patchId);
    if (!pp) continue;
    const env = portableEnv(pp);
    const on = ticksToSec(n.startTick, p.tempoBpm);
    const hold = ticksToSec(n.durationTicks, p.tempoBpm);
    const total = hold + Math.max(MIN_RELEASE, env.r);
    const i0 = Math.floor(on * sampleRate);
    const i1 = Math.min(frames, Math.ceil((on + total) * sampleRate));
    const amp = n.velocity * track.gain * pp.gain;
    const phases = new Float64Array(pp.partials.length);
    for (let i = i0; i < i1; i++) {
      const t = i / sampleRate - on;
      const tick = (t / hold) * n.durationTicks;
      const f0 = pitchToHz(n.pitch + curveAt(n.pitchCurve, Math.min(tick, n.durationTicks)));
      let s = 0;
      for (let k = 0; k < pp.partials.length; k++) {
        const f = f0 * pp.partials[k].ratio;
        if (f >= nyq) continue;
        s += Math.sin(phases[k]) * pp.partials[k].amplitude;
        phases[k] += (2 * Math.PI * f) / sampleRate;
      }
      out[i] += s * amp * envAt(t, hold, env);
    }
  }
  return out;
}
