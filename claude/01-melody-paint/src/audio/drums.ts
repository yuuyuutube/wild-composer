/**
 * Synthesized drum kit (original, no samples) + metronome sounds.
 * Works on any BaseAudioContext so live playback and offline WAV use the same code.
 */
import type { DrumVoice, MetronomeSound } from '../domain/grooves';
import type { Graph } from './voice';

export interface DrumState {
  /** Open hi-hat that a closed hat should choke. */
  openHat: { gain: GainNode; until: number } | null;
  /** Every node started, so Stop can silence them. */
  live: Array<{ stop: (t: number) => void; start: number; end: number }>;
}

export const newDrumState = (): DrumState => ({ openHat: null, live: [] });

/** Per-voice level trim so the kit sits evenly (measured by ear-free RMS checks, see TEST-REPORT). */
const LEVEL: Record<DrumVoice, number> = {
  kick: 0.95, kickSoft: 0.85, chipKick: 0.5, taiko: 0.72,
  snare: 0.55, snareSoft: 0.5, brush: 0.62, clap: 0.5, rim: 0.4, chipSnare: 0.32,
  hatC: 0.22, hatO: 0.2, hatSoft: 0.3, chipHat: 0.16, ride: 0.55, shaker: 0.22,
  tomLow: 0.6, conga: 0.55, woodLow: 0.68, woodHigh: 0.52, knock: 0.95,
};

const SEND: Partial<Record<DrumVoice, number>> = {
  snare: 0.14, snareSoft: 0.12, brush: 0.18, clap: 0.18, ride: 0.18, knock: 0.75, conga: 0.12, taiko: 0.2, woodLow: 0.1, woodHigh: 0.1, tomLow: 0.12,
};

let hitCounter = 0;

function env(ctx: BaseAudioContext, t: number, peak: number, attack: number, decay: number): GainNode {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(Math.max(1e-4, peak * 1e-3), t + attack + decay);
  g.gain.linearRampToValueAtTime(0, t + attack + decay + 0.01);
  return g;
}

export function playDrum(g: Graph, voice: DrumVoice, when: number, vel: number, dest: AudioNode, st: DrumState): void {
  const ctx = g.ctx;
  const t = Math.max(when, ctx.currentTime);
  const amp = Math.pow(Math.max(0, Math.min(1, vel)), 1.6) * LEVEL[voice];
  if (amp <= 0) return;
  const out = ctx.createGain();
  out.gain.value = 1;
  out.connect(dest);
  const send = SEND[voice];
  if (send) { const s = ctx.createGain(); s.gain.value = send; out.connect(s).connect(g.reverbIn); }
  const nodes: AudioScheduledSourceNode[] = [];
  let end = t;
  const osc = (type: OscillatorType, f0: number, f1: number | null, fall: number) => {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== null) o.frequency.exponentialRampToValueAtTime(f1, t + fall);
    nodes.push(o);
    return o;
  };
  const noise = () => {
    const n = ctx.createBufferSource();
    n.buffer = g.noise;
    n.loop = true;
    (n as AudioBufferSourceNode & { __off?: number }).__off = ((hitCounter++ * 0.173) % 1.7);
    nodes.push(n);
    return n;
  };
  const filt = (type: BiquadFilterType, f: number, q = 0.7) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
  const tone = (src: AudioNode, e: GainNode, dur: number) => { src.connect(e).connect(out); end = Math.max(end, t + dur + 0.05); };

  switch (voice) {
    case 'kick':
    case 'kickSoft': {
      const soft = voice === 'kickSoft';
      const o = osc('sine', soft ? 118 : 158, soft ? 46 : 50, soft ? 0.09 : 0.075);
      const e = env(ctx, t, amp, 0.002, soft ? 0.3 : 0.36);
      if (soft) { const lp = filt('lowpass', 900); o.connect(lp); tone(lp, e, 0.32); } else tone(o, e, 0.38);
      if (!soft) {
        const n = noise(); const hp = filt('highpass', 3000);
        n.connect(hp); tone(hp, env(ctx, t, amp * 0.25, 0.001, 0.012), 0.02);
      }
      break;
    }
    case 'chipKick': {
      const o = osc('square', 210, 42, 0.06);
      const lp = filt('lowpass', 2400);
      o.connect(lp); tone(lp, env(ctx, t, amp, 0.001, 0.12), 0.13);
      break;
    }
    case 'taiko': {
      const o = osc('sine', 72, 44, 0.2);
      tone(o, env(ctx, t, amp, 0.003, 1.0), 1.0);
      const b = osc('triangle', 142, 110, 0.12);
      tone(b, env(ctx, t, amp * 0.35, 0.002, 0.22), 0.25);
      const n = noise(); const lp = filt('lowpass', 420);
      n.connect(lp); tone(lp, env(ctx, t, amp * 0.5, 0.001, 0.14), 0.16);
      break;
    }
    case 'snare':
    case 'snareSoft': {
      const soft = voice === 'snareSoft';
      const n = noise();
      const bp = filt(soft ? 'lowpass' : 'bandpass', soft ? 3400 : 1900, soft ? 0.6 : 0.9);
      n.connect(bp); tone(bp, env(ctx, t, amp, 0.001, soft ? 0.2 : 0.16), 0.22);
      const body = osc('triangle', soft ? 172 : 188, soft ? 150 : 160, 0.08);
      tone(body, env(ctx, t, amp * 0.55, 0.001, soft ? 0.12 : 0.1), 0.14);
      if (!soft) { const n2 = noise(); const hp = filt('highpass', 5200); n2.connect(hp); tone(hp, env(ctx, t, amp * 0.4, 0.001, 0.05), 0.06); }
      break;
    }
    case 'brush': {
      const n = noise(); const bp = filt('bandpass', 3000, 0.5);
      n.connect(bp); tone(bp, env(ctx, t, amp, 0.02, 0.22), 0.26);
      break;
    }
    case 'clap': {
      const n = noise(); const bp = filt('bandpass', 1150, 1.2);
      const e = ctx.createGain();
      e.gain.setValueAtTime(0, t);
      for (const d of [0, 0.011, 0.023]) {
        e.gain.setValueAtTime(amp, t + d);
        e.gain.exponentialRampToValueAtTime(amp * 0.08, t + d + 0.009);
      }
      e.gain.setValueAtTime(amp * 0.7, t + 0.032);
      e.gain.exponentialRampToValueAtTime(1e-4, t + 0.22);
      e.gain.linearRampToValueAtTime(0, t + 0.23);
      n.connect(bp); tone(bp, e, 0.24);
      break;
    }
    case 'rim': {
      const a = osc('sine', 1650, null, 0);
      tone(a, env(ctx, t, amp, 0.001, 0.03), 0.04);
      const b = osc('square', 820, null, 0); const hp = filt('highpass', 500);
      b.connect(hp); tone(hp, env(ctx, t, amp * 0.3, 0.001, 0.02), 0.03);
      break;
    }
    case 'chipSnare':
    case 'chipHat': {
      const hat = voice === 'chipHat';
      const n = noise(); const ws = ctx.createWaveShaper();
      const c = new Float32Array(new ArrayBuffer(256 * 4));
      for (let i = 0; i < 256; i++) c[i] = Math.round(((i / 255) * 2 - 1) * 6) / 6; // 6-level crush
      ws.curve = c;
      const f = filt(hat ? 'highpass' : 'bandpass', hat ? 6500 : 2600, 0.7);
      n.connect(ws).connect(f); tone(f, env(ctx, t, amp, 0.001, hat ? 0.025 : 0.09), hat ? 0.04 : 0.1);
      break;
    }
    case 'hatC':
    case 'hatO':
    case 'hatSoft': {
      if (st.openHat && st.openHat.until > t) {
        // a closed (or new) hat chokes the ringing open hat
        st.openHat.gain.gain.setTargetAtTime(0, t, 0.008);
        st.openHat = null;
      }
      const n = noise();
      const hp = filt('highpass', voice === 'hatSoft' ? 5200 : 7200);
      const peak = filt('peaking', 10000, 1); peak.gain.value = 4;
      const decay = voice === 'hatO' ? 0.42 : voice === 'hatSoft' ? 0.06 : 0.045;
      let last: AudioNode = hp;
      if (voice === 'hatSoft') { const lp = filt('lowpass', 9000); hp.connect(lp); last = lp; }
      n.connect(hp);
      last.connect(peak);
      const e = env(ctx, t, amp, 0.001, decay);
      tone(peak, e, decay + 0.02);
      if (voice === 'hatO') { const choke = ctx.createGain(); e.disconnect(); e.connect(choke).connect(out); st.openHat = { gain: choke, until: t + decay }; }
      break;
    }
    case 'ride': {
      const ratios = [205.3, 304.4, 369.6, 522.7, 540, 800];
      const mix = ctx.createGain(); mix.gain.value = 0.5;
      for (const r of ratios) { const o = osc('square', r * 1.6, null, 0); o.connect(mix); }
      const bp = filt('bandpass', 8200, 0.7); const hp = filt('highpass', 5600);
      mix.connect(bp).connect(hp); tone(hp, env(ctx, t, amp, 0.001, 1.1), 1.1);
      const bell = osc('sine', 2430, null, 0);
      tone(bell, env(ctx, t, amp * 0.25, 0.001, 0.4), 0.42);
      break;
    }
    case 'shaker': {
      const n = noise(); const bp = filt('bandpass', 7000, 1.5);
      n.connect(bp); tone(bp, env(ctx, t, amp, 0.012, 0.07), 0.09);
      break;
    }
    case 'tomLow':
    case 'conga': {
      const low = voice === 'tomLow';
      const o = osc('sine', low ? 128 : 262, low ? 96 : 220, low ? 0.12 : 0.06);
      tone(o, env(ctx, t, amp, 0.002, low ? 0.42 : 0.22), low ? 0.45 : 0.25);
      const n = noise(); const bp = filt('bandpass', low ? 600 : 1300, 1);
      n.connect(bp); tone(bp, env(ctx, t, amp * 0.3, 0.001, 0.03), 0.04);
      break;
    }
    case 'woodLow':
    case 'woodHigh':
    case 'knock': {
      const f = voice === 'woodHigh' ? 1240 : voice === 'woodLow' ? 760 : 520;
      const a = osc('sine', f, null, 0);
      tone(a, env(ctx, t, amp, 0.001, voice === 'knock' ? 0.09 : 0.06), 0.1);
      const b = osc('sine', f * 2.37, null, 0);
      tone(b, env(ctx, t, amp * 0.35, 0.001, 0.025), 0.04);
      break;
    }
  }
  for (const s of nodes) {
    const off = (s as AudioBufferSourceNode & { __off?: number }).__off;
    if (off !== undefined) (s as AudioBufferSourceNode).start(t, off); else s.start(t);
    s.stop(end);
  }
  if (nodes[0]) nodes[0].onended = () => { try { out.disconnect(); } catch { /* */ } };
  const stop = (at: number) => {
    out.gain.cancelScheduledValues(at);
    out.gain.setValueAtTime(out.gain.value, at);
    out.gain.linearRampToValueAtTime(0, at + 0.012);
    for (const s of nodes) { try { s.stop(at + 0.02); } catch { /* */ } }
  };
  st.live.push({ stop, start: t, end });
  if (st.live.length > 96) st.live = st.live.filter((x) => x.end > ctx.currentTime);
}

/** Metronome tick (never part of the music; never exported). */
export function playClick(g: Graph, sound: MetronomeSound, when: number, accent: boolean, dest: AudioNode): void {
  if (sound === 'visual') return;
  const ctx = g.ctx;
  const t = Math.max(when, ctx.currentTime);
  const out = ctx.createGain();
  out.connect(dest);
  const nodes: AudioScheduledSourceNode[] = [];
  const blip = (f: number, peak: number, decay: number, at = t, type: OscillatorType = 'sine') => {
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = f;
    const e = ctx.createGain();
    e.gain.setValueAtTime(0, at); e.gain.linearRampToValueAtTime(peak, at + 0.002);
    e.gain.exponentialRampToValueAtTime(1e-4, at + decay); e.gain.linearRampToValueAtTime(0, at + decay + 0.005);
    o.connect(e).connect(out); o.start(at); o.stop(at + decay + 0.02); nodes.push(o);
  };
  if (sound === 'click') blip(accent ? 1760 : 1320, 0.5, 0.035);
  else if (sound === 'wood') { blip(accent ? 1180 : 880, 0.6, 0.06); blip((accent ? 1180 : 880) * 2.37, 0.18, 0.02); }
  else if (sound === 'heart') { blip(accent ? 62 : 56, 0.95, 0.12, t, 'sine'); blip(accent ? 58 : 52, 0.6, 0.1, t + 0.13, 'sine'); }
  else if (sound === 'snap') {
    const n = ctx.createBufferSource(); n.buffer = g.noise;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = accent ? 2900 : 2400; bp.Q.value = 3;
    const e = ctx.createGain();
    e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(accent ? 1.2 : 0.9, t + 0.001);
    e.gain.exponentialRampToValueAtTime(1e-4, t + 0.04); e.gain.linearRampToValueAtTime(0, t + 0.045);
    n.connect(bp).connect(e).connect(out); n.start(t, (hitCounter++ * 0.31) % 1.5); n.stop(t + 0.06); nodes.push(n);
  }
  if (nodes[0]) nodes[nodes.length - 1].onended = () => { try { out.disconnect(); } catch { /* */ } };
}
