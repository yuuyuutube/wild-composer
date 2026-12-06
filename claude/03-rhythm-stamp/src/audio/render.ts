/**
 * WAV: rendered offline from the same plan and the same scheduling function as live playback.
 * The metronome, previews and candidates are never in it — only the pattern you chose (and the
 * accompaniment when you ask for it).
 */
import { createGraph } from '@core/audio/voice';
import { newDrumState } from '@core/audio/drums';
import { encodeWav } from '@core/storage/wav';
import { ticksToSec } from '@core/domain/music';
import { audibleVoices } from '../model/kits';
import type { Accompaniment, PadVoice, Pattern } from '../model/types';
import { drumSource, makePlan, scheduleCycle } from './plan';

export const EXPORT_RATE = 44100;
export const MAX_SECONDS = 6 * 60;
export const NATURAL_TAIL = 1.6;

export interface WavOpts {
  withMusic: boolean;
  /** How many loops. */
  repeats: number;
  /** 'exact' = exactly N loops (a 30 ms fade); 'natural' = let the last sounds ring. */
  tail: 'exact' | 'natural';
  master?: number;
  sampleRate?: number;
  signal?: AbortSignal;
}

export function wavSeconds(bpm: number, cycle: number, o: Pick<WavOpts, 'repeats' | 'tail'>): number {
  return ticksToSec(cycle * o.repeats, bpm) + (o.tail === 'natural' ? NATURAL_TAIL : 0);
}

export async function renderRhythm(bpm: number, p: Pattern | null, voices: PadVoice[], acc: Accompaniment | null, o: WavOpts): Promise<AudioBuffer> {
  const sr = o.sampleRate ?? EXPORT_RATE;
  const plan = makePlan(bpm, p ? drumSource(p, voices) : null, o.withMusic ? acc : null);
  const loopSec = ticksToSec(plan.cycle, bpm);
  const sec = wavSeconds(bpm, plan.cycle, o);
  if (sec > MAX_SECONDS) throw new Error(`太長了（${Math.round(sec)} 秒），一次最多輸出 ${MAX_SECONDS / 60} 分鐘。`);
  const ctx = new OfflineAudioContext(2, Math.max(1, Math.ceil(sec * sr)), sr);
  const g = createGraph(ctx, o.master ?? 0.7);
  const out = ctx.createGain();
  out.connect(g.input);
  if (o.tail === 'exact') {
    const end = loopSec * o.repeats;
    out.gain.setValueAtTime(1, Math.max(0, end - 0.03));
    out.gain.linearRampToValueAtTime(0, end);
  }
  const aud = audibleVoices(voices);
  const gains = new Map<string, GainNode>();
  const sends = new Map<string, GainNode>();
  // the room follows the dry level: a muted voice leaves no reverb either
  const roomIn = ctx.createGain();
  roomIn.connect(g.reverbIn);
  if (o.tail === 'exact') {
    const end = loopSec * o.repeats;
    roomIn.gain.setValueAtTime(1, Math.max(0, end - 0.03));
    roomIn.gain.linearRampToValueAtTime(0, end);
  }
  for (const v of voices) {
    const level = aud.has(v.id) ? v.gain : 0;
    const n = ctx.createGain();
    n.gain.value = level;
    n.connect(out);
    gains.set(v.id, n);
    const r = ctx.createGain();
    r.gain.value = level;
    r.connect(roomIn);
    sends.set(v.id, r);
  }
  const silent = ctx.createGain();
  silent.gain.value = 0;
  const music = ctx.createGain();
  music.gain.value = acc?.gain ?? 0.8;
  music.connect(out);
  const musicSend = ctx.createGain();
  musicSend.gain.value = acc?.gain ?? 0.8;
  musicSend.connect(roomIn);
  const st = newDrumState();
  st.seq = new Map(); // the noise offsets restart with every render: the file never depends on what was played before
  for (let k = 0; k < o.repeats; k++) {
    if (o.signal?.aborted) throw new DOMException('cancelled', 'AbortError');
    const base = k * plan.cycle;
    scheduleCycle(plan, {
      g, voiceDest: (id) => gains.get(id) ?? silent, voiceSend: (id) => sends.get(id) ?? silent, origDest: out, origSend: roomIn, musicDest: music, musicSend, drumState: st, portable: false,
    }, 0, plan.cycle, (pos) => ticksToSec(base + pos, bpm), 0, plan.drums, false, plan.cycle);
  }
  if (o.signal) o.signal.addEventListener('abort', () => { void ctx.suspend(0).catch(() => undefined); }, { once: true });
  const buf = await ctx.startRendering();
  if (o.signal?.aborted) throw new DOMException('cancelled', 'AbortError');
  return buf;
}

export function bufferToWav(buf: AudioBuffer): Uint8Array {
  const ch: Float32Array[] = [];
  for (let i = 0; i < buf.numberOfChannels; i++) ch.push(buf.getChannelData(i));
  return encodeWav(ch, buf.sampleRate);
}

/**
 * Stems (P1): one WAV per voice that has hits (solo, with its own reverb), plus the music when it
 * is included. Each stem goes through the same output chain, so the limiter acts on each one alone:
 * stacked, they come close to the full mix but are not sample-identical to it (said in the dialog).
 */
export async function renderStems(bpm: number, p: Pattern, voices: PadVoice[], acc: Accompaniment | null, o: WavOpts): Promise<Array<{ voice: PadVoice | null; buf: AudioBuffer }>> {
  const used = new Set(p.hits.filter((h) => !h.muted && h.velocity > 0).map((h) => h.voiceId));
  const aud = audibleVoices(voices);
  const out: Array<{ voice: PadVoice | null; buf: AudioBuffer }> = [];
  for (const v of voices) {
    if (!used.has(v.id) || !aud.has(v.id)) continue;
    if (o.signal?.aborted) throw new DOMException('cancelled', 'AbortError');
    const only = voices.map((x) => ({ ...x, solo: x.id === v.id, mute: x.id === v.id ? false : x.mute }));
    out.push({ voice: v, buf: await renderRhythm(bpm, p, only, acc, { ...o, withMusic: false }) });
  }
  if (o.withMusic && acc) out.push({ voice: null, buf: await renderRhythm(bpm, null, voices, acc, { ...o, withMusic: true }) });
  return out;
}
