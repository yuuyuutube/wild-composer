/**
 * Voice builder shared by the live engine and OfflineAudioContext export.
 * Works on any BaseAudioContext; all timing is in context seconds.
 *
 * Pitch: every oscillator/filter `detune` is driven by one ConstantSource
 * whose offset is automated in cents with linear ramps — i.e. the WMF curve's
 * linear-in-semitones interpolation, evaluated on the audio clock.
 */
import { makeRng } from '../domain/rng';
import { pitchToHz } from '../domain/music';
import type { Patch } from '../domain/types';
import { recipeOf } from './patches';
import type { Layer, Recipe, VoiceZone } from './recipe';
import { MIN_ATTACK, MIN_RELEASE, adsrAt, portableEnv, type EnvShape } from './schedule';

export interface Graph {
  ctx: BaseAudioContext;
  input: GainNode; // everything goes here (pre master)
  master: GainNode;
  /** Limiter output = what reaches the speakers (for measurement). */
  out: AudioNode;
  /** Reverb return, ducked on Stop so the room tail doesn't linger. */
  wet: GainNode;
  reverbIn: GainNode;
  noise: AudioBuffer;
  waves: Map<string, PeriodicWave>;
}

export function createGraph(ctx: BaseAudioContext, masterGain: number): Graph {
  const master = ctx.createGain();
  master.gain.value = masterGain;
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -8;
  limiter.knee.value = 6;
  limiter.ratio.value = 12;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.2;
  const input = ctx.createGain();
  input.connect(master);
  master.connect(limiter);
  limiter.connect(ctx.destination);
  const reverbIn = ctx.createGain();
  const conv = ctx.createConvolver();
  conv.buffer = makeImpulse(ctx, 2.4, 20251128);
  const wet = ctx.createGain();
  wet.gain.value = 0.85;
  reverbIn.connect(conv).connect(wet).connect(master);
  return { ctx, input, master, out: limiter, wet, reverbIn, noise: makeNoise(ctx, 2, 7), waves: new Map() };
}

/** Deterministic stereo room impulse (seeded noise, exponential decay, early dark → bright tail filtered). */
function makeImpulse(ctx: BaseAudioContext, sec: number, seed: number): AudioBuffer {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * sec);
  const buf = ctx.createBuffer(2, len, sr);
  for (let c = 0; c < 2; c++) {
    const rng = makeRng(seed + c * 101);
    const d = buf.getChannelData(c);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const env = Math.exp(-t * 3.1) * (t < 0.012 ? t / 0.012 : 1);
      const w = rng.next() * 2 - 1;
      const k = 0.35 + 0.5 * Math.exp(-t * 2); // darker over time
      lp += (w - lp) * k;
      d[i] = lp * env * 0.6;
    }
  }
  return buf;
}

function makeNoise(ctx: BaseAudioContext, sec: number, seed: number): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * sec);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  const rng = makeRng(seed);
  for (let i = 0; i < len; i++) d[i] = rng.next() * 2 - 1;
  return buf;
}

const driveCurves = new Map<number, Float32Array<ArrayBuffer>>();
function driveCurve(amount: number): Float32Array<ArrayBuffer> {
  const k = Math.round((1 + amount * 8) * 100) / 100;
  let c = driveCurves.get(k);
  if (!c) {
    c = new Float32Array(new ArrayBuffer(1024 * 4));
    const norm = Math.tanh(k);
    for (let i = 0; i < 1024; i++) {
      const x = (i / 1023) * 2 - 1;
      c[i] = Math.tanh(k * x) / norm;
    }
    driveCurves.set(k, c);
  }
  return c;
}

export interface VoiceSpec {
  pitch: number;
  /** [seconds from on, cents] relative to `pitch`. */
  curve: Array<[number, number]>;
  on: number;
  /** Seconds the note is held; null = held until release() (live preview). */
  hold: number | null;
  velocity: number;
  /** Linear gain from the track (and anything else outside the patch). */
  gain: number;
  /** 0..1 softer attack/release (watercolor brush), rich engine only. */
  soft?: number;
  /** Force a sustaining envelope (drag preview). */
  sustainFloor?: number;
  /** P2 per-voice tone tweak (−1..1 each; 0 = the timbre as designed). */
  tone?: { bright: number; attack: number; release: number };
}

const toneActive = (t: VoiceSpec['tone']): t is NonNullable<VoiceSpec['tone']> => !!t && (Math.abs(t.bright) > 1e-3 || Math.abs(t.attack) > 1e-3 || Math.abs(t.release) > 1e-3);

/** Envelope with the tone tweak applied: attack ×(1/6..6), release ×(1/3..3). */
export function toneEnv<E extends { a: number; r: number }>(e: E, t: VoiceSpec['tone']): E {
  if (!toneActive(t)) return e;
  const at = Math.max(-1, Math.min(1, t.attack));
  const rl = Math.max(-1, Math.min(1, t.release));
  return { ...e, a: e.a * 2 ** (at * 2.6) + Math.max(0, at) * 0.04, r: e.r * 2 ** (rl * 1.6) };
}

export interface Voice {
  start: number;
  end: number;
  release(at: number): void;
  kill(at: number): void;
  setPitch(pitch: number, at: number, glide: number): void;
  retrigger(at: number): void;
}

/** Schedule linear ADSR on a gain param exactly as the WMF portable semantics describe. */
function scheduleEnv(param: AudioParam, on: number, hold: number | null, e: EnvShape, peak: number): number {
  const a = Math.max(MIN_ATTACK, e.a);
  const r = Math.max(MIN_RELEASE, e.r);
  param.setValueAtTime(0, on);
  if (hold === null) {
    param.linearRampToValueAtTime(peak, on + a);
    param.linearRampToValueAtTime(peak * e.s, on + a + Math.max(0.001, e.d));
    return Infinity;
  }
  const off = on + hold;
  if (hold <= a) {
    param.linearRampToValueAtTime(peak * adsrAt(hold, a, e.d, e.s), off);
  } else {
    param.linearRampToValueAtTime(peak, on + a);
    if (hold <= a + e.d) {
      param.linearRampToValueAtTime(peak * adsrAt(hold, a, e.d, e.s), off);
    } else {
      param.linearRampToValueAtTime(peak * e.s, on + a + Math.max(0.001, e.d));
      param.setValueAtTime(peak * e.s, off);
    }
  }
  param.linearRampToValueAtTime(0, off + r);
  return off + r;
}

const highAtten = (pitch: number) => (pitch > 84 ? 2 ** (-(pitch - 84) / 24) : 1);

export function buildVoice(g: Graph, patch: Patch, spec: VoiceSpec, dest: AudioNode, portableOnly: boolean, sendDest: AudioNode = g.reverbIn): Voice {
  const recipe = portableOnly ? null : recipeOf(patch);
  if (!recipe?.stack?.length) return buildOne(g, patch, recipe, spec, dest, sendDest);
  // 06: a layered instrument is several complete voices driven as one
  const inside = (z: VoiceZone | undefined) => !z || (spec.pitch >= (z.lo ?? 0) && spec.pitch <= (z.hi ?? 127) && spec.velocity >= (z.velLo ?? 0) && spec.velocity <= (z.velHi ?? 1));
  const more = recipe.stack.filter(inside);
  const vs = (inside(recipe.zone) || !more.length ? [{ v: buildOne(g, patch, recipe, spec, dest, sendDest), semis: 0 }] : [])
    .concat(more.map((x) => ({ semis: x.semis ?? 0, v: buildOne(g, patch, x.recipe, { ...spec, pitch: spec.pitch + (x.semis ?? 0), on: spec.on + Math.max(0, x.delay ?? 0), gain: spec.gain * (x.gain ?? 1) }, dest, sendDest) })));
  return {
    start: vs[0].v.start,
    get end() { return Math.max(...vs.map((x) => x.v.end)); },
    release: (at) => vs.forEach((x) => x.v.release(at)),
    kill: (at) => vs.forEach((x) => x.v.kill(at)),
    setPitch: (p, at, gl) => vs.forEach((x) => x.v.setPitch(p + x.semis, at, gl)),
    retrigger: (at) => vs.forEach((x) => x.v.retrigger(at)),
  };
}

function buildOne(g: Graph, patch: Patch, recipe: Recipe | null, spec: VoiceSpec, dest: AudioNode, sendDest: AudioNode): Voice {
  const ctx = g.ctx;
  const on = Math.max(spec.on, ctx.currentTime);
  const sources: AudioScheduledSourceNode[] = [];
  const nodes: AudioNode[] = [];
  const track = <T extends AudioNode>(n: T): T => { nodes.push(n); return n; };
  const nyq = ctx.sampleRate / 2;
  const baseHz = pitchToHz(spec.pitch);
  let maxCents = 0;
  for (const [, c] of spec.curve) maxCents = Math.max(maxCents, c);

  // pitch control (cents)
  const det = track(ctx.createConstantSource());
  det.offset.setValueAtTime(spec.curve.length ? spec.curve[0][1] : 0, on);
  for (const [t, c] of spec.curve) det.offset.linearRampToValueAtTime(c, on + t);
  sources.push(det);
  const pitchTargets: AudioParam[] = [];
  const kt: GainNode[] = [];
  const connectPitch = (param: AudioParam, amount = 1) => {
    if (amount === 1) { det.connect(param); pitchTargets.push(param); return; }
    const gn = track(ctx.createGain());
    gn.gain.value = amount;
    det.connect(gn).connect(param);
    kt.push(gn);
  };

  const sum = track(ctx.createGain());
  const env = track(ctx.createGain());
  // P2 tone tweak: a gentle high-shelf tilt before the envelope (±9 dB at 2.2 kHz)
  let tilt: BiquadFilterNode | null = null;
  if (toneActive(spec.tone) && Math.abs(spec.tone.bright) > 1e-3) {
    tilt = track(ctx.createBiquadFilter());
    tilt.type = 'highshelf';
    tilt.frequency.value = 2200;
    tilt.gain.value = Math.max(-1, Math.min(1, spec.tone.bright)) * 9;
    tilt.connect(env);
  }
  const intoEnv = tilt ?? env;
  const out = track(ctx.createGain());
  const killer = track(ctx.createGain());
  killer.gain.value = 1;

  let envShape: EnvShape;
  let outGain: number;
  let effMax = spec.pitch + maxCents / 100;

  if (!recipe) {
    const pp = patch.portable;
    for (const h of pp.partials) {
      if (baseHz * h.ratio * 2 ** (maxCents / 1200) >= nyq || h.amplitude <= 0) continue;
      const o = track(ctx.createOscillator());
      o.type = 'sine';
      o.frequency.value = baseHz * h.ratio;
      connectPitch(o.detune);
      const gn = track(ctx.createGain());
      gn.gain.value = h.amplitude;
      o.connect(gn).connect(sum);
      sources.push(o);
    }
    envShape = portableEnv(pp);
    outGain = spec.velocity * spec.gain * pp.gain;
    sum.connect(intoEnv);
  } else {
    const r = recipe;
    let pe: ConstantSourceNode | null = null;
    if (r.pitchEnv) {
      pe = track(ctx.createConstantSource());
      pe.offset.setValueAtTime(r.pitchEnv.semis * 100, on);
      pe.offset.setTargetAtTime(0, on, Math.max(0.005, r.pitchEnv.decay / 3));
      sources.push(pe);
      if (r.pitchEnv.semis > 0) effMax += r.pitchEnv.semis;
    }
    let vib: OscillatorNode | null = null;
    let vibGain: GainNode | null = null;
    if (r.vibrato) {
      vib = track(ctx.createOscillator());
      vib.frequency.value = r.vibrato.rate;
      vibGain = track(ctx.createGain());
      vibGain.gain.setValueAtTime(0, on);
      vibGain.gain.setValueAtTime(0, on + r.vibrato.delay);
      vibGain.gain.linearRampToValueAtTime(r.vibrato.depth, on + r.vibrato.delay + 0.5);
      vib.connect(vibGain);
      sources.push(vib);
    }
    const pitchAll = (param: AudioParam, amount = 1) => {
      connectPitch(param, amount);
      if (pe) {
        if (amount === 1) pe.connect(param);
        else { const gn = track(ctx.createGain()); gn.gain.value = amount; pe.connect(gn).connect(param); }
      }
      if (vibGain && amount === 1) vibGain.connect(param);
    };
    const v = spec.velocity;
    const bright = 1 - (r.velToBright ?? 0) + (r.velToBright ?? 0) * v;
    // lib-01: key-tracked decay (1 when absent, so every decay below is unchanged)
    const dScale = r.keyDecay ? Math.min(3, Math.max(0.25, 2 ** (-r.keyDecay * (spec.pitch - 60) / 12))) : 1;
    for (const L of r.layers) buildLayer(g, L, baseHz, maxCents, on, spec.hold, v, sum, pitchAll, sources, track, dScale);

    let chain: AudioNode = sum;
    if (r.filter) {
      const f = track(ctx.createBiquadFilter());
      f.type = r.filter.type;
      f.Q.value = r.filter.q;
      const k = r.filter.keytrack ?? 1;
      const ref = 440 * (baseHz / 440) ** k;
      const cut = Math.min(18000, Math.max(40, r.filter.base * ref * (0.55 + 0.45 * bright)));
      const peak = Math.min(18000, cut * (1 + (r.filter.env ?? 0) * bright));
      f.frequency.setValueAtTime(peak, on);
      if (r.filter.env) f.frequency.setTargetAtTime(cut, on + 0.004, Math.max(0.01, (r.filter.envDecay ?? 0.3) / 3));
      pitchAll(f.detune, k);
      if (r.filterLfo) {
        const lfo = track(ctx.createOscillator());
        lfo.frequency.value = r.filterLfo.rate;
        const lg = track(ctx.createGain());
        const dl = r.filterLfo.delay ?? 0;
        lg.gain.setValueAtTime(dl > 0 ? 0 : r.filterLfo.depth, on);
        if (dl > 0) { lg.gain.setValueAtTime(0, on + dl); lg.gain.linearRampToValueAtTime(r.filterLfo.depth, on + dl + 0.6); }
        lfo.connect(lg).connect(f.detune);
        sources.push(lfo);
      }
      chain.connect(f);
      chain = f;
    }
    if (r.body) {
      for (const b of r.body) {
        if (b.hz >= nyq * 0.9) continue;
        const bf = track(ctx.createBiquadFilter());
        bf.type = 'peaking';
        bf.frequency.value = b.hz;
        bf.Q.value = b.q;
        bf.gain.value = b.db;
        chain.connect(bf);
        chain = bf;
      }
    }
    if (r.tremolo) {
      const tg = track(ctx.createGain());
      const depth = Math.min(1, Math.max(0, r.tremolo.depth));
      tg.gain.value = 1 - depth / 2;
      const lfo = track(ctx.createOscillator());
      lfo.frequency.value = r.tremolo.rate;
      const lg = track(ctx.createGain());
      const dl = r.tremolo.delay ?? 0;
      lg.gain.setValueAtTime(dl > 0 ? 0 : depth / 2, on);
      if (dl > 0) { lg.gain.setValueAtTime(0, on + dl); lg.gain.linearRampToValueAtTime(depth / 2, on + dl + 0.3); }
      lfo.connect(lg).connect(tg.gain);
      sources.push(lfo);
      chain.connect(tg);
      chain = tg;
    }
    if (r.drive) {
      const ws = track(ctx.createWaveShaper());
      ws.curve = driveCurve(r.drive);
      ws.oversample = '2x';
      chain.connect(ws);
      chain = ws;
    }
    chain.connect(intoEnv);
    const soft = spec.soft ?? 0;
    envShape = { a: r.env.a * (1 + soft * 5) + soft * 0.03, d: r.env.d * dScale, s: r.env.s, r: r.env.r * (1 + soft * 1.5) };
    outGain = r.gain * v * spec.gain * highAtten(effMax);
    if (r.space) {
      const send = track(ctx.createGain());
      send.gain.value = r.space;
      killer.connect(send).connect(sendDest);
    }
  }
  envShape = toneEnv(envShape, spec.tone);
  if (spec.sustainFloor !== undefined) {
    envShape = { ...envShape, s: Math.max(envShape.s, spec.sustainFloor), d: Math.max(envShape.d, 0.4) };
  }

  const endEnv = scheduleEnv(env.gain, on, spec.hold, envShape, 1);
  out.gain.value = outGain;
  env.connect(out).connect(killer).connect(dest);

  let end = Number.isFinite(endEnv) ? endEnv + 0.03 : Infinity;
  for (const s of sources) {
    const off = (s as AudioBufferSourceNode & { __offset?: number }).__offset;
    if (off !== undefined) (s as AudioBufferSourceNode).start(on, off);
    else s.start(on);
    if (Number.isFinite(end)) s.stop(end);
  }
  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    for (const n of nodes) { try { n.disconnect(); } catch { /* already */ } }
  };
  if (sources[0]) sources[0].onended = cleanup;

  const voice: Voice = {
    start: on,
    get end() { return end; },
    release(at: number) {
      const t = Math.max(at, ctx.currentTime);
      const rr = Math.max(MIN_RELEASE, envShape.r);
      const held = adsrAt(t - on, Math.max(MIN_ATTACK, envShape.a), envShape.d, envShape.s);
      env.gain.cancelScheduledValues(t);
      env.gain.setValueAtTime(held, t);
      env.gain.linearRampToValueAtTime(0, t + rr);
      end = t + rr + 0.03;
      for (const s of sources) { try { s.stop(end); } catch { /* */ } }
    },
    kill(at: number) {
      const t = Math.max(at, ctx.currentTime);
      killer.gain.cancelScheduledValues(t);
      killer.gain.setValueAtTime(killer.gain.value, t);
      killer.gain.linearRampToValueAtTime(0, t + 0.015);
      end = Math.min(end, t + 0.03);
      for (const s of sources) { try { s.stop(t + 0.03); } catch { /* */ } }
    },
    setPitch(pitch: number, at: number, glide: number) {
      const t = Math.max(at, ctx.currentTime);
      det.offset.cancelScheduledValues(t);
      det.offset.setTargetAtTime((pitch - spec.pitch) * 100, t, Math.max(0.002, glide));
    },
    retrigger(at: number) {
      const t = Math.max(at, ctx.currentTime);
      env.gain.cancelScheduledValues(t);
      env.gain.setTargetAtTime(0.3, t, 0.006);
      env.gain.setTargetAtTime(1, t + 0.02, 0.008);
      env.gain.setTargetAtTime(Math.max(envShape.s, spec.sustainFloor ?? 0), t + 0.06, Math.max(0.02, envShape.d / 3));
    },
  };
  void pitchTargets; void kt;
  return voice;
}

function buildLayer(
  g: Graph,
  L: Layer,
  baseHz: number,
  maxCents: number,
  on: number,
  hold: number | null,
  vel: number,
  sum: AudioNode,
  pitchAll: (p: AudioParam, amount?: number) => void,
  sources: AudioScheduledSourceNode[],
  track: <T extends AudioNode>(n: T) => T,
  dScale = 1,
) {
  const ctx = g.ctx;
  const nyq = ctx.sampleRate / 2;
  const up = 2 ** (maxCents / 1200);
  const lg = track(ctx.createGain());
  lg.gain.value = L.gain;
  if (L.shape) {
    // lib-01 per-layer amplitude shape (absent: constant gain, as before)
    const a = Math.max(0, L.shape.a ?? 0);
    const s = L.shape.s ?? 1;
    const d = (L.shape.d ?? 0) * dScale;
    lg.gain.setValueAtTime(a > 0 ? 0 : L.gain, on);
    if (a > 0) lg.gain.linearRampToValueAtTime(L.gain, on + a);
    if (d > 0 && s !== 1) lg.gain.setTargetAtTime(L.gain * s, on + a, d / 3);
  }
  lg.connect(sum);
  switch (L.kind) {
    case 'partials': {
      const simple = L.partials.every((p) => !p.decay && Number.isInteger(p.ratio) && p.ratio <= 32) && baseHz * Math.max(...L.partials.map((p) => p.ratio)) * up < nyq;
      if (simple) {
        const key = L.partials.map((p) => `${p.ratio}:${p.amplitude}`).join('|');
        let wave = g.waves.get(key);
        if (!wave) {
          const n = Math.max(...L.partials.map((p) => p.ratio)) + 1;
          const real = new Float32Array(n);
          const imag = new Float32Array(n);
          for (const p of L.partials) imag[p.ratio] += p.amplitude;
          wave = ctx.createPeriodicWave(real, imag, { disableNormalization: true });
          g.waves.set(key, wave);
        }
        const o = track(ctx.createOscillator());
        o.setPeriodicWave(wave);
        o.frequency.value = baseHz;
        o.detune.value = L.detune ?? 0;
        pitchAll(o.detune);
        o.connect(lg);
        sources.push(o);
      } else {
        for (const p of L.partials) {
          if (baseHz * p.ratio * up >= nyq) continue;
          const o = track(ctx.createOscillator());
          o.frequency.value = baseHz * p.ratio;
          o.detune.value = L.detune ?? 0;
          pitchAll(o.detune);
          const pg = track(ctx.createGain());
          pg.gain.setValueAtTime(p.amplitude, on);
          if (p.decay) pg.gain.setTargetAtTime(0, on, (p.decay * dScale) / 3);
          o.connect(pg).connect(lg);
          sources.push(o);
        }
      }
      break;
    }
    case 'wave': {
      const o = track(ctx.createOscillator());
      o.type = L.wave;
      o.frequency.value = baseHz * (L.ratio ?? 1);
      o.detune.value = L.detune ?? 0;
      pitchAll(o.detune);
      o.connect(lg);
      sources.push(o);
      break;
    }
    case 'fm': {
      const car = track(ctx.createOscillator());
      const fc = baseHz * (L.carrier ?? 1);
      car.frequency.value = fc;
      const mod = track(ctx.createOscillator());
      const fm = baseHz * L.ratio;
      if (fm * up >= nyq) break;
      mod.frequency.value = fm;
      const mg = track(ctx.createGain());
      const idx = L.index * (0.4 + 0.6 * vel);
      mg.gain.setValueAtTime(idx * fm, on);
      mg.gain.setTargetAtTime(idx * fm * (L.indexSustain ?? 0.3), on, Math.max(0.01, (L.indexDecay ?? 0.5) / 3));
      mod.connect(mg).connect(car.frequency);
      pitchAll(car.detune);
      pitchAll(mod.detune);
      car.connect(lg);
      sources.push(car, mod);
      break;
    }
    case 'noise': {
      const src = track(ctx.createBufferSource());
      src.buffer = g.noise;
      src.loop = true;
      src.loopStart = 0;
      src.loopEnd = g.noise.duration;
      const f = track(ctx.createBiquadFilter());
      f.type = L.filter;
      f.frequency.value = Math.min(18000, baseHz * L.freqRatio);
      f.Q.value = L.q;
      pitchAll(f.detune);
      const ng = track(ctx.createGain());
      if (L.decay) {
        ng.gain.setValueAtTime(1, on);
        ng.gain.setTargetAtTime(L.floor ?? 0, on, L.decay / 3);
      }
      src.connect(f).connect(ng).connect(lg);
      // stagger the loop start so stacked notes don't share identical noise
      (src as AudioBufferSourceNode & { __offset?: number }).__offset = (baseHz * 0.0137) % 1.5;
      sources.push(src);
      break;
    }
  }
  void hold;
}

export type { Recipe };
