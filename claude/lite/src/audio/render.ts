/**
 * Score → audio, with the shared core voices and drum kit (same code as 01–05 export).
 *
 * The core graph has a limiter at −8 dB for live playing. Lite renders offline and sets it to a
 * safety-only level (−1 dBFS, fast): the mix is balanced by part gains so the limiter normally
 * does nothing; `renderScore` reports the pre-limiter peak so tests can check it.
 */
import { createGraph } from '@core/audio/voice';
import { buildVoice } from '@core/audio/voice';
import { newDrumState, playDrum } from '@core/audio/drums';
import { patchFromTimbre } from '@core/audio/patches';
import type { Patch } from '@core/domain/types';
import { liteTimbre } from '../music/timbres';
import type { PartId, Score } from '../music/types';

export const SAMPLE_RATE = 44100;
export const MASTER = 0.8;

export const tickSec = (ticks: number, tempo: number): number => (ticks / 960) * (60 / tempo);
export const scoreSeconds = (s: Score): number => tickSec(s.lengthTicks, s.tempo);

const patchCache = new Map<string, Patch>();
export function patchOf(timbre: string): Patch {
  let p = patchCache.get(timbre);
  if (!p) { p = patchFromTimbre(liteTimbre(timbre)); patchCache.set(timbre, p); }
  return p;
}

export interface RenderOpts { sampleRate?: number; master?: number; tailSec?: number }

/** Part of a score: events starting in [from, to) ticks, rendered from `from` with `ring` seconds after `to`. */
async function renderPart(s: Score, from: number, to: number, ring: number, sr: number, master: number): Promise<AudioBuffer> {
  const t0 = tickSec(from, s.tempo);
  const len = tickSec(to - from, s.tempo) + ring;
  const ctx = new OfflineAudioContext(2, Math.max(1, Math.ceil(len * sr)), sr);
  const g = createGraph(ctx, master);
  // no limiter: parts are summed afterwards and one static gain keeps the sum below full scale
  const lim = g.out as DynamicsCompressorNode;
  lim.threshold.value = 0; lim.knee.value = 0; lim.ratio.value = 1;
  const buses = {} as Record<PartId, AudioNode>;
  for (const part of Object.keys(s.mix) as PartId[]) {
    const m = s.mix[part];
    const gain = ctx.createGain();
    gain.gain.value = m.gain;
    const pan = ctx.createStereoPanner();
    pan.pan.value = m.pan;
    gain.connect(pan).connect(g.input);
    buses[part] = gain;
  }
  const drumBus = ctx.createGain();
  drumBus.gain.value = s.drumGain;
  drumBus.connect(g.input);
  const st = newDrumState();
  st.seq = new Map();
  // the drum kit varies hits by their count per voice: start the counts where the whole piece is
  const allHits = [...s.hits].sort((a, b) => a.t - b.t);
  for (const h of allHits) if (h.t < from) st.seq.set(h.voice, (st.seq.get(h.voice) ?? 0) + 1);
  const hits = allHits.filter((h) => h.t >= from && h.t < to);
  const notes = s.notes.filter((n) => n.v > 0 && n.t >= from && n.t < to).sort((a, b) => a.t - b.t);
  // schedule a few seconds ahead at each suspension (as 04's renderPlan does): the graph only holds
  // the voices that are sounding or about to
  let hi = 0, ni = 0;
  const at = (t: number) => tickSec(t, s.tempo) - t0;
  const scheduleTo = (sec: number) => {
    while (hi < hits.length && at(hits[hi].t) < sec) {
      const h = hits[hi++];
      playDrum(g, h.voice, at(h.t), h.v, drumBus, st);
    }
    while (ni < notes.length && at(notes[ni].t) < sec) {
      const n = notes[ni++];
      buildVoice(g, patchOf(s.mix[n.part].timbre), {
        pitch: n.p, curve: [], on: at(n.t), hold: tickSec(n.d, s.tempo), velocity: n.v, gain: 1,
      }, buses[n.part], false, g.reverbIn);
    }
  };
  const STEP = 3;
  scheduleTo(STEP * 2);
  const steps = Math.floor((len - 0.05) / STEP);
  for (let i = 1; i <= steps; i++) {
    const t = i * STEP;
    ctx.suspend(t).then(() => { scheduleTo(t + STEP * 2); void ctx.resume(); }).catch(() => undefined);
  }
  return ctx.startRendering();
}

export interface Rendered { buffer: AudioBuffer; prePeak: number; gain: number }
const lastInfo = new WeakMap<AudioBuffer, Rendered>();
export const renderInfo = (b: AudioBuffer): Rendered | undefined => lastInfo.get(b);

/** Longest note in seconds (+ the room's 2.4 s): how far one part's sound can reach past its end. */
function ringOf(s: Score, from: number, to: number): number {
  let r = 0;
  for (const n of s.notes) if (n.t >= from && n.t < to) r = Math.max(r, tickSec(n.t + n.d - to, s.tempo));
  return Math.max(0, r) + 2.8;
}

/**
 * Render a score. Long scores are cut at section starts into parts that render at the same time
 * (each offline context runs on its own audio thread) and are summed: the voices and the room are
 * linear, so the sum is the same sound. A whole-mix fade is applied to the sum; if the sum would
 * pass −0.2 dBFS, the whole piece is turned down by one fixed amount (no compression).
 */
export async function renderScore(s: Score, opts: RenderOpts = {}): Promise<AudioBuffer> {
  const sr = opts.sampleRate ?? SAMPLE_RATE;
  const master = opts.master ?? MASTER;
  const total = scoreSeconds(s) + (opts.tailSec ?? s.tailSec);
  const N = Math.ceil(total * sr);
  const cuts = [0];
  const per = 1;
  if (scoreSeconds(s) > 20) for (let i = per; i < s.sections.length; i += per) cuts.push(s.sections[i].at);
  cuts.push(s.lengthTicks);
  const parts = await Promise.all(cuts.slice(0, -1).map((a, i) => {
    const b = cuts[i + 1];
    const last = i === cuts.length - 2;
    const ring = last ? total - scoreSeconds(s) : ringOf(s, a, b);
    return renderPart(s, a, b, ring, sr, master);
  }));
  const out = new AudioBuffer({ length: N, numberOfChannels: 2, sampleRate: sr });
  for (let c = 0; c < 2; c++) {
    const d = out.getChannelData(c);
    parts.forEach((buf, i) => {
      const off = Math.round(tickSec(cuts[i], s.tempo) * sr);
      const src = buf.getChannelData(c);
      const n = Math.min(src.length, N - off);
      for (let k = 0; k < n; k++) d[off + k] += src[k];
    });
  }
  if (s.fade) {
    const a = tickSec(s.fade.from, s.tempo), b = tickSec(s.fade.to, s.tempo);
    const env = (t: number) => (t <= a ? 1 : t >= b + 0.4 ? 0 : t < (a + b) / 2 ? 1 - 0.5 * (t - a) / ((b - a) / 2) : t < b - 0.05 ? 0.5 - 0.38 * (t - (a + b) / 2) / ((b - a) / 2 - 0.05) : 0.12 * (1 - (t - (b - 0.05)) / 0.45));
    for (let c = 0; c < 2; c++) {
      const d = out.getChannelData(c);
      for (let k = Math.floor(a * sr); k < N; k++) d[k] *= env(k / sr);
    }
  }
  let peak = 0;
  for (let c = 0; c < 2; c++) { const d = out.getChannelData(c); for (let k = 0; k < N; k++) { const v = Math.abs(d[k]); if (v > peak) peak = v; } }
  const CEIL = 0.977; // −0.2 dBFS
  const gain = peak > CEIL ? CEIL / peak : 1;
  if (gain < 1) for (let c = 0; c < 2; c++) { const d = out.getChannelData(c); for (let k = 0; k < N; k++) d[k] *= gain; }
  // a 30 ms fade at the very end so a cut-off never clicks
  const fadeN = Math.min(N, Math.round(0.03 * sr));
  for (let c = 0; c < 2; c++) { const d = out.getChannelData(c); for (let k = 0; k < fadeN; k++) d[N - 1 - k] *= k / fadeN; }
  lastInfo.set(out, { buffer: out, prePeak: peak, gain });
  return out;
}

export interface Stats { peak: number; rms: number; nonFinite: number; seconds: number }
export function stats(buf: AudioBuffer): Stats {
  let peak = 0, sum = 0, nonFinite = 0, n = 0;
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < d.length; i++) {
      const v = d[i];
      if (!Number.isFinite(v)) { nonFinite++; continue; }
      const a = Math.abs(v);
      if (a > peak) peak = a;
      sum += v * v; n++;
    }
  }
  return { peak, rms: Math.sqrt(sum / Math.max(1, n)), nonFinite, seconds: buf.duration };
}
