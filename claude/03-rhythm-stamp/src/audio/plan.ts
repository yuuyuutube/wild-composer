/**
 * The render plan: a work turned into concrete timed events. Live playback and WAV both read it,
 * through the same scheduling function, so what is heard is what is exported.
 *
 * Cycle rule (stated): the loop is as long as the longer of the pattern and the music (whole bars).
 * Inside it the pattern repeats every pattern length and the music every music length, each cut
 * at the cycle end — nothing is stretched, nothing re-timed.
 */
import { ticksToSec } from '@core/domain/music';
import { EXT as CORE_EXT, type CurvePoint, type Patch, type Project, type ToneTweak, type TrackExt } from '@core/domain/types';
import { expandSettings, type DrumVoice } from '@core/domain/grooves';
import { SOUND_ROLE } from '@core/storage/wrfBridge';
import { buildVoice, type Graph, type Voice } from '@core/audio/voice';
import { playDrum, type DrumState } from '@core/audio/drums';
import type { WrfRole } from '../contracts/wrf';
import { BAR, type Accompaniment, type Hit, type PadVoice, type Pattern } from '../model/types';

export interface PlanHit { at: number; voiceId: string; sound: DrumVoice; role: WrfRole; vel: number; id: string }
export interface PlanNote { start: number; dur: number; pitch: number; velocity: number; curve?: CurvePoint[]; patch: Patch; gain: number; soft?: number; tone?: ToneTweak; key: string }

export interface DrumSource { hits: PlanHit[]; length: number }

export interface RhythmPlan {
  bpm: number;
  cycle: number;
  drums: DrumSource | null;
  music: { notes: PlanNote[]; length: number } | null;
  /** The accompaniment's own drums (01/02 groove), for comparison. */
  orig: DrumSource | null;
}

export function planHits(p: Pattern, voices: PadVoice[]): PlanHit[] {
  const byId = new Map(voices.map((v) => [v.id, v]));
  const out: PlanHit[] = [];
  for (const h of p.hits) {
    const v = byId.get(h.voiceId);
    if (!v || h.muted || h.velocity <= 0 || h.tick < 0 || h.tick >= p.lengthTicks) continue;
    out.push({ at: h.tick, voiceId: v.id, sound: v.sound, role: v.role, vel: h.velocity, id: h.id });
  }
  return out.sort((a, b) => a.at - b.at);
}

export const drumSource = (p: Pattern, voices: PadVoice[]): DrumSource => ({ hits: planHits(p, voices), length: p.lengthTicks });

/** The accompaniment's notes, exactly as the WMF has them (muted tracks left out). */
export function musicNotes(wmf: Project): PlanNote[] {
  const patch = new Map(wmf.patches.map((x) => [x.id, x]));
  const solo = wmf.tracks.some((t) => (t.extensions?.[CORE_EXT] as TrackExt | undefined)?.solo);
  const out: PlanNote[] = [];
  for (const t of wmf.tracks) {
    const ext = (t.extensions?.[CORE_EXT] as TrackExt | undefined) ?? {};
    if (ext.mute || (solo && !ext.solo)) continue;
    const pa = patch.get(t.patchId);
    if (!pa) continue;
    for (const n of wmf.notes) {
      if (n.trackId !== t.id || n.velocity <= 0) continue;
      const soft = (n.extensions?.[CORE_EXT] as { soft?: number } | undefined)?.soft;
      out.push({ start: n.startTick, dur: n.durationTicks, pitch: n.pitch, velocity: n.velocity, curve: n.pitchCurve, patch: pa, gain: t.gain, soft, tone: ext.tone, key: n.id });
    }
  }
  return out.sort((a, b) => a.start - b.start);
}

export function origDrums(a: Accompaniment): DrumSource | null {
  if (!a.groove) return null;
  const exp = expandSettings(a.groove);
  if (!exp) return null;
  const vol = Math.max(0, Math.min(1, a.groove.volume ?? 0.6));
  return { length: exp.lengthTicks, hits: exp.hits.map((h, i) => ({ at: h.tick, voiceId: '__orig', sound: h.voice, role: SOUND_ROLE[h.voice] ?? 'fx', vel: Math.min(1, h.vel * (0.4 + vol)), id: `o${i}` })) };
}

export const wholeBars = (t: number): number => Math.max(BAR, Math.ceil(t / BAR) * BAR);

export function makePlan(bpm: number, drums: DrumSource | null, acc: Accompaniment | null, withOrig = false): RhythmPlan {
  const music = acc ? { notes: musicNotes(acc.wmf), length: wholeBars(acc.wmf.lengthTicks) } : null;
  const cycle = Math.max(drums?.length ?? BAR, music?.length ?? 0, BAR);
  return { bpm, cycle, drums, music, orig: withOrig && acc ? origDrums(acc) : null };
}

/** Hits of a repeating source whose cycle position lies in [a, b) (cut at the cycle end). */
export function sourceHitsIn(src: DrumSource, cycle: number, a: number, b: number): Array<PlanHit & { pos: number }> {
  const out: Array<PlanHit & { pos: number }> = [];
  if (b <= a || src.length <= 0) return out;
  for (let base = Math.floor(a / src.length) * src.length; base < b && base < cycle; base += src.length) {
    for (const h of src.hits) {
      const pos = base + h.at;
      if (pos >= a && pos < b && pos < cycle) out.push({ ...h, pos });
    }
  }
  return out;
}

export interface Sinks {
  g: Graph;
  /** Per-voice destination (voice gain · mute/solo already applied). */
  voiceDest: (voiceId: string) => AudioNode;
  origDest: AudioNode;
  musicDest: AudioNode;
  musicSend: AudioNode;
  /** Per-voice reverb send (follows the voice's level, mute and solo, so a muted voice leaves no room). */
  voiceSend?: (voiceId: string) => GainNode;
  /** Reverb send of the accompaniment's own drums. */
  origSend?: GainNode;
  drumState: DrumState;
  /** Closed hats choke a ringing open hat whatever sounds the roles use. */
  portable: boolean;
  onVoice?: (v: Voice) => void;
  onHit?: (h: PlanHit, when: number) => void;
}

const proxies = new WeakMap<GainNode, Graph>();
/** The same graph with another reverb input: the core drum voices send there instead of the shared room. */
export function withSend(g: Graph, send: GainNode): Graph {
  let p = proxies.get(send);
  if (!p || p.input !== g.input) { p = { ...g, reverbIn: send }; proxies.set(send, p); }
  return p;
}

/** Schedule cycle positions [a, b) of one cycle. `when(pos)` maps a cycle tick to audio time. */
export function scheduleCycle(plan: RhythmPlan, s: Sinks, a: number, b: number, when: (pos: number) => number, notBefore: number, drums: DrumSource | null, useOrig: boolean, holdLimit: number) {
  const ctx = s.g.ctx;
  const src = useOrig ? plan.orig : drums;
  if (src) {
    for (const h of sourceHitsIn(src, plan.cycle, a, b)) {
      const t = when(h.pos);
      if (t < notBefore - 0.005) continue;
      if (h.role === 'closed-hat' && s.drumState.openHat && s.drumState.openHat.until > t) {
        // role-based choke: a closed hat silences the ringing open hat (any kit)
        s.drumState.openHat.gain.gain.setTargetAtTime(0, Math.max(t, ctx.currentTime), 0.008);
        s.drumState.openHat = null;
      }
      const send = useOrig ? s.origSend : s.voiceSend?.(h.voiceId);
      playDrum(send ? withSend(s.g, send) : s.g, h.sound, t, h.vel, useOrig ? s.origDest : s.voiceDest(h.voiceId), s.drumState);
      s.onHit?.(h, t);
    }
  }
  if (plan.music) {
    const L = plan.music.length;
    for (let base = Math.floor(a / L) * L; base < b && base < plan.cycle; base += L) {
      for (const n of plan.music.notes) {
        const pos = base + n.start;
        if (pos < a) continue;
        if (pos >= b || pos >= plan.cycle) break;
        if (n.start >= L) continue;
        const t = when(pos);
        if (t < notBefore - 0.01) continue;
        const hold = Math.max(1, Math.min(n.dur, holdLimit - pos, base + L - pos));
        const v = buildVoice(s.g, n.patch, {
          pitch: n.pitch,
          curve: (n.curve ?? []).map((c) => [ticksToSec(c.tickOffset, plan.bpm), c.semitones * 100] as [number, number]),
          on: t, hold: ticksToSec(hold, plan.bpm), velocity: n.velocity, gain: n.gain, soft: n.soft, tone: n.tone,
        }, s.musicDest, s.portable, s.musicSend);
        s.onVoice?.(v);
      }
    }
  }
}

export const hitKey = (h: Hit) => h.id;
