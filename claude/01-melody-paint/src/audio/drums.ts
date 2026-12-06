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
  /**
   * Optional per-render hit counters (one per sound) for the noise offsets. Unset = the page-wide
   * counter (live playing, and every tool that never set it, sounds exactly as before). A WAV
   * render that sets it to an empty map comes out the same however many hits were played before
   * it, and one sound's hits never shift another's.
   */
  seq?: Map<string, number>;
}

/** Drum voices added by Library Expansion Vol. 01 (the base voices never change). */
export const EXTRA_DRUM_VOICES: string[] = ['tomMid', 'tomHigh', 'cowbell', 'tambourine', 'clave', 'bongo', 'snap', 'crash', 'guiro', 'triangle'];

export const newDrumState = (): DrumState => ({ openHat: null, live: [] });

/** Per-voice level trim so the kit sits evenly (measured by ear-free RMS checks, see TEST-REPORT). */
const LEVEL: Record<DrumVoice, number> = {
  kick: 0.95, kickSoft: 0.85, chipKick: 0.5, taiko: 0.72,
  snare: 0.55, snareSoft: 0.5, brush: 0.62, clap: 0.5, rim: 0.4, chipSnare: 0.32,
  hatC: 0.22, hatO: 0.2, hatSoft: 0.3, chipHat: 0.16, ride: 0.55, shaker: 0.22,
  tomLow: 0.6, conga: 0.55, woodLow: 0.68, woodHigh: 0.52, knock: 0.95,
  // Library Expansion Vol. 01 (matched against the nearest base voice by offline peak / RMS, see docs/library-01/grooves.md)
  tomMid: 0.6, tomHigh: 0.55, cowbell: 0.42, tambourine: 0.26, clave: 0.42, bongo: 0.5, snap: 0.7, crash: 0.24, guiro: 0.33, triangle: 0.1,
};

const SEND: Partial<Record<DrumVoice, number>> = {
  snare: 0.14, snareSoft: 0.12, brush: 0.18, clap: 0.18, ride: 0.18, knock: 0.75, conga: 0.12, taiko: 0.2, woodLow: 0.1, woodHigh: 0.1, tomLow: 0.12,
  tomMid: 0.12, tomHigh: 0.12, cowbell: 0.08, tambourine: 0.1, clave: 0.1, bongo: 0.12, snap: 0.22, crash: 0.2, guiro: 0.08, triangle: 0.3,
};

let hitCounter = 0;
const nextHit = (st: DrumState, voice: string): number => {
  if (!st.seq) return hitCounter++;
  const n = st.seq.get(voice) ?? 0;
  st.seq.set(voice, n + 1);
  return n;
};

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
    (n as AudioBufferSourceNode & { __off?: number }).__off = ((nextHit(st, voice) * 0.173) % 1.7);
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
    // ── Library Expansion Vol. 01 voices (new cases only; every case above is unchanged) ──
    case 'tomMid':
    case 'tomHigh': {
      // same family as tomLow (pitched sine with a downward glide + stick noise), higher and shorter,
      // plus a faint second membrane mode (~1.59×) so the higher toms do not sound like pure beeps
      const high = voice === 'tomHigh';
      const f0 = high ? 224 : 168, f1 = high ? 172 : 126;
      const o = osc('sine', f0, f1, high ? 0.09 : 0.11);
      tone(o, env(ctx, t, amp, 0.002, high ? 0.3 : 0.36), high ? 0.33 : 0.4);
      const m = osc('sine', f0 * 1.59, f1 * 1.59, 0.08);
      tone(m, env(ctx, t, amp * 0.12, 0.002, 0.12), 0.14);
      const n = noise(); const bp = filt('bandpass', high ? 1500 : 950, 1);
      n.connect(bp); tone(bp, env(ctx, t, amp * 0.3, 0.001, 0.03), 0.04);
      break;
    }
    case 'cowbell': {
      // two square partials a non-octave apart (≈1 : 1.48) through a band-pass; a fast first drop then a
      // short ring — the drum-machine bell recipe rather than a sampled bell
      const mix = ctx.createGain(); mix.gain.value = 0.5;
      osc('square', 560, null, 0).connect(mix);
      osc('square', 828, null, 0).connect(mix);
      const bp = filt('bandpass', 1650, 1.4);
      const e = ctx.createGain();
      e.gain.setValueAtTime(0, t);
      e.gain.linearRampToValueAtTime(amp, t + 0.001);
      e.gain.exponentialRampToValueAtTime(amp * 0.28, t + 0.04);
      e.gain.exponentialRampToValueAtTime(1e-4, t + 0.32);
      e.gain.linearRampToValueAtTime(0, t + 0.33);
      mix.connect(bp); tone(bp, e, 0.34);
      break;
    }
    case 'tambourine': {
      // jingles: high band-passed noise with three quick re-strikes (the zils settling), then a short shimmer
      const n = noise(); const hp = filt('highpass', 6200); const bp = filt('bandpass', 9800, 1.1);
      const e = ctx.createGain();
      e.gain.setValueAtTime(0, t);
      for (const [d, k] of [[0, 1], [0.009, 0.7], [0.021, 0.5]] as const) {
        e.gain.setValueAtTime(amp * k, t + d);
        e.gain.exponentialRampToValueAtTime(amp * k * 0.25, t + d + 0.007);
      }
      e.gain.setValueAtTime(amp * 0.35, t + 0.03);
      e.gain.exponentialRampToValueAtTime(1e-4, t + 0.19);
      e.gain.linearRampToValueAtTime(0, t + 0.2);
      n.connect(hp).connect(bp); tone(bp, e, 0.21);
      break;
    }
    case 'clave': {
      // hard wood on hard wood: one bright resonant mode, very short, with a dry click on top
      const a = osc('sine', 2480, null, 0);
      tone(a, env(ctx, t, amp, 0.0005, 0.05), 0.06);
      const n = noise(); const hp = filt('highpass', 3500);
      n.connect(hp); tone(hp, env(ctx, t, amp * 0.4, 0.0005, 0.004), 0.01);
      break;
    }
    case 'bongo': {
      // small high hand drum: short pitched body with a quick drop, faint second mode, and a palm slap
      const o = osc('sine', 410, 352, 0.05);
      tone(o, env(ctx, t, amp, 0.001, 0.13), 0.15);
      const m = osc('sine', 410 * 1.59, 352 * 1.59, 0.04);
      tone(m, env(ctx, t, amp * 0.15, 0.001, 0.05), 0.06);
      const n = noise(); const bp = filt('bandpass', 2400, 1.2);
      n.connect(bp); tone(bp, env(ctx, t, amp * 0.35, 0.001, 0.018), 0.03);
      break;
    }
    case 'snap': {
      // finger snap: a narrow noise band around 2.3 kHz, very fast decay, with a tiny bright edge
      const n = noise(); const bp = filt('bandpass', 2350, 2.6);
      n.connect(bp); tone(bp, env(ctx, t, amp, 0.0008, 0.038), 0.05);
      const n2 = noise(); const hp = filt('highpass', 6000);
      n2.connect(hp); tone(hp, env(ctx, t, amp * 0.25, 0.0005, 0.008), 0.015);
      break;
    }
    case 'crash': {
      // the ride's metallic square cluster, pitched up and opened, plus a noise wash; long, low level
      const ratios = [205.3, 304.4, 369.6, 522.7, 540, 800];
      const mix = ctx.createGain(); mix.gain.value = 0.45;
      for (const r of ratios) osc('square', r * 2.3, null, 0).connect(mix);
      const bp = filt('bandpass', 6400, 0.5); const hp = filt('highpass', 3800);
      mix.connect(bp).connect(hp); tone(hp, env(ctx, t, amp, 0.002, 1.7), 1.7);
      const n = noise(); const nh = filt('highpass', 4800);
      n.connect(nh); tone(nh, env(ctx, t, amp * 0.55, 0.003, 1.2), 1.25);
      break;
    }
    case 'guiro': {
      // a stick drawn over ridges: a quick train of band-passed noise ticks (slightly accelerating),
      // swelling and fading across the scrape — not one burst
      const n = noise(); const bp = filt('bandpass', 3300, 2.2);
      const e = ctx.createGain();
      e.gain.setValueAtTime(0, t);
      const teeth = 9;
      let d = 0;
      for (let i = 0; i < teeth; i++) {
        const k = 0.55 + 0.45 * Math.sin((Math.PI * (i + 0.5)) / teeth);
        e.gain.setValueAtTime(amp * k, t + d);
        e.gain.exponentialRampToValueAtTime(amp * k * 0.12, t + d + 0.0075);
        d += 0.0125 - i * 0.0004;
      }
      e.gain.linearRampToValueAtTime(0, t + d + 0.01);
      n.connect(bp); tone(bp, e, d + 0.02);
      break;
    }
    case 'triangle': {
      // the orchestral triangle: a few high inharmonic sine modes ringing long, struck by a bright click
      const modes: Array<[number, number, number]> = [[2960, 1, 1.3], [7420, 0.45, 0.9], [10350, 0.25, 0.6]];
      for (const [f, k, dec] of modes) { const o = osc('sine', f, null, 0); tone(o, env(ctx, t, amp * k, 0.001, dec), dec); }
      const n = noise(); const hp = filt('highpass', 7000);
      n.connect(hp); tone(hp, env(ctx, t, amp * 0.3, 0.0005, 0.006), 0.01);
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
