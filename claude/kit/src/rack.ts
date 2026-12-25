/** The effect chain of one instrument (kit-fx/1): native Web Audio nodes only, so live playing and WAV export are the same code. */
import { makeRng } from '@core/domain/rng';
import type { Fx, FxKind, Instrument } from './instrument';

export interface Unit { input: AudioNode; output: AudioNode; set(f: Fx, bpm: number, at: number, now: boolean): void; stop(): void; tail(f: Fx, bpm: number): number }
type Ctx = BaseAudioContext;
const SMOOTH = 0.025;
const to = (p: AudioParam, v: number, at: number, now: boolean) => { if (now) p.setValueAtTime(v, at); else { p.cancelScheduledValues(at); p.setTargetAtTime(v, at, SMOOTH); } };

const impulses = new WeakMap<Ctx, Map<string, AudioBuffer>>();
/** A seeded room: early reflections, then a tail that darkens. Same settings → same room, everywhere. */
function impulse(ctx: Ctx, size: number, tone: number): AudioBuffer {
  let m = impulses.get(ctx); if (!m) impulses.set(ctx, (m = new Map()));
  const s = Math.round(size * 10) / 10, k = `${s}`;
  const had = m.get(k); if (had) return had;
  const sr = ctx.sampleRate, n = Math.max(1, Math.floor(sr * Math.min(5.2, s * 1.05))), b = ctx.createBuffer(2, n, sr);
  let pow = 0;
  for (let c = 0; c < 2; c++) {
    const r = makeRng(9001 + c * 77), d = b.getChannelData(c); let lp = 0;
    for (let i = 0; i < n; i++) { const t = i / sr, e = Math.exp((-6.9 * t) / s) * Math.min(1, t / (0.004 + s * 0.006)); lp += (r.next() * 2 - 1 - lp) * (0.25 + 0.6 * Math.exp((-3 * t) / s)); d[i] = lp * e; }
    for (let j = 0; j < 7; j++) { const at = Math.floor(sr * (0.004 + r.next() * 0.03 * Math.min(2, s))); if (at < n) d[at] += (r.next() < 0.5 ? -1 : 1) * 0.5 * (1 - j / 9); }
    for (let i = 0; i < n; i++) pow += d[i] * d[i];
  }
  const g = 1.1 / Math.sqrt(pow / 2); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] *= g; }
  void tone; m.set(k, b); return b;
}
const curves = new Map<string, Float32Array<ArrayBuffer>>();
function curve(kind: 'soft' | 'bits', a: number): Float32Array<ArrayBuffer> {
  const q = Math.round(a * 50) / 50, k = kind + q, had = curves.get(k); if (had) return had;
  const n = 4096, c = new Float32Array(new ArrayBuffer(n * 4)), g = 1 + q * q * 24, steps = 2 ** (q - 1);
  for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = kind === 'bits' ? Math.round(x * steps) / steps : Math.tanh(g * x) / Math.tanh(g) / g ** 0.55; }
  curves.set(k, c); return c;
}

/** Dry/wet around a processor. `sum` = the wet signal is a copy (delay, reverb): the dry stays; otherwise crossfade. */
function shell(ctx: Ctx, inn: AudioNode, out: AudioNode, sum: boolean) {
  const input = ctx.createGain(), dry = ctx.createGain(), wet = ctx.createGain(), output = ctx.createGain();
  input.connect(dry).connect(output); input.connect(inn); out.connect(wet).connect(output);
  return { input, output, mix(f: Fx, at: number, now: boolean) { const w = f.on ? f.wet : 0; to(dry.gain, sum ? 1 - w * 0.35 : f.kind === 'chorus' || f.kind === 'flanger' || f.kind === 'phaser' ? 1 - w * 0.5 : 1 - w, at, now); to(wet.gain, w, at, now); }, nodes: [input, dry, wet, output] as AudioNode[] };
}
const osc = (ctx: Ctx, f: number, type: OscillatorType = 'sine') => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.start(0); return o; };
const gain = (ctx: Ctx, v: number) => { const g = ctx.createGain(); g.gain.value = v; return g; };
/** Always two channels, so nothing changes level by 3 dB when an effect turns a mono sound into a stereo one. */
export const wide = <T extends AudioNode>(n: T): T => { n.channelCount = 2; n.channelCountMode = 'explicit'; return n; };
/** Keeps a centred sound as loud when it is moved aside. */
export const panLoss = (x: number) => { const a = Math.abs(x), c = Math.cos(((1 - a) * Math.PI) / 2), q = Math.sin(((1 - a) * Math.PI) / 2); return Math.SQRT2 / Math.sqrt((1 + c) ** 2 + q ** 2); };
const filt = (ctx: Ctx, t: BiquadFilterType, f: number, q = 0.707) => { const b = ctx.createBiquadFilter(); b.type = t; b.frequency.value = f; b.Q.value = q; return b; };
const cap = (ctx: Ctx, f: number) => Math.min(f, ctx.sampleRate * 0.45);

const MAKE: Record<FxKind, (ctx: Ctx, f: Fx) => Omit<Unit, 'tail'>> = {
  eq(ctx) {
    const l = filt(ctx, 'lowshelf', 180), m = filt(ctx, 'peaking', 900, 0.9), h = filt(ctx, 'highshelf', cap(ctx, 4500)); l.connect(m).connect(h); const s = shell(ctx, l, h, false);
    return { ...s, set(f, _b, at, now) { to(l.gain, f.p.low, at, now); to(m.gain, f.p.mid, at, now); to(m.frequency, f.p.freq, at, now); to(h.gain, f.p.high, at, now); s.mix(f, at, now); }, stop: () => s.nodes.forEach((n) => n.disconnect()) };
  },
  drive(ctx) {
    const w = ctx.createWaveShaper(), t = filt(ctx, 'lowpass', 6000); w.oversample = '4x'; w.connect(t); const s = shell(ctx, w, t, false);
    return { ...s, set(f, _b, at, now) { w.curve = curve('soft', f.p.amount); to(t.frequency, cap(ctx, f.p.tone), at, now); s.mix(f, at, now); }, stop: () => s.nodes.forEach((n) => n.disconnect()) };
  },
  crush(ctx) {
    const w = ctx.createWaveShaper(), s = shell(ctx, w, w, false);
    return { ...s, set(f, _b, at, now) { w.curve = curve('bits', f.p.bits); s.mix(f, at, now); }, stop: () => s.nodes.forEach((n) => n.disconnect()) };
  },
  tape(ctx) {
    const d = ctx.createDelay(0.05), t = filt(ctx, 'lowpass', 6500, 0.5), a = osc(ctx, 0.55), b = osc(ctx, 6.3), ga = gain(ctx, 0), gb = gain(ctx, 0); d.delayTime.value = 0.012; a.connect(ga).connect(d.delayTime); b.connect(gb).connect(d.delayTime); d.connect(t); const s = shell(ctx, d, t, false);
    return { ...s, set(f, _b, at, now) { to(ga.gain, f.p.wow * 0.0042, at, now); to(gb.gain, f.p.flutter * 0.00016, at, now); to(t.frequency, cap(ctx, f.p.dull), at, now); s.mix(f, at, now); }, stop: () => { a.stop(); b.stop(); s.nodes.forEach((n) => n.disconnect()); } };
  },
  chorus(ctx) {
    const inn = gain(ctx, 1), mg = ctx.createChannelMerger(2), parts = [0, 1].map((c) => { const d = ctx.createDelay(0.06), o = osc(ctx, 0.7), g = gain(ctx, 0); d.delayTime.value = 0.016 + c * 0.006; o.connect(g).connect(d.delayTime); inn.connect(d).connect(mg, 0, c); return { d, o, g }; }); const s = shell(ctx, inn, mg, false);
    return { ...s, set(f, _b, at, now) { parts.forEach((x, c) => { to(x.o.frequency, f.p.rate * (1 + c * 0.13), at, now); to(x.g.gain, (0.0006 + f.p.depth * 0.0052) * (c ? -1 : 1), at, now); }); s.mix(f, at, now); }, stop: () => { parts.forEach((x) => x.o.stop()); s.nodes.forEach((n) => n.disconnect()); } };
  },
  flanger(ctx) {
    const inn = gain(ctx, 1), d = ctx.createDelay(0.03), fb = gain(ctx, 0), o = osc(ctx, 0.18), g = gain(ctx, 0); d.delayTime.value = 0.0036; o.connect(g).connect(d.delayTime); inn.connect(d); d.connect(fb).connect(d); const s = shell(ctx, inn, d, false);
    return { ...s, set(f, _b, at, now) { to(o.frequency, f.p.rate, at, now); to(g.gain, f.p.depth * 0.003, at, now); to(fb.gain, Math.min(0.8, f.p.back), at, now); s.mix(f, at, now); }, stop: () => { o.stop(); s.nodes.forEach((n) => n.disconnect()); fb.disconnect(); } };
  },
  phaser(ctx) {
    const inn = gain(ctx, 1), o = osc(ctx, 0.35), g = gain(ctx, 0), fb = gain(ctx, 0), hold = ctx.createDelay(0.02), a = [350, 700, 1400, 2800].map((f) => { const b = filt(ctx, 'allpass', f, 0.6); g.connect(b.detune); return b; }); hold.delayTime.value = 0.003; o.connect(g); inn.connect(a[0]); a.reduce((x, y) => { x.connect(y); return y; }); a[3].connect(fb).connect(hold).connect(a[0]); const s = shell(ctx, inn, a[3], false);
    return { ...s, set(f, _b, at, now) { to(o.frequency, f.p.rate, at, now); to(g.gain, f.p.depth * 1900, at, now); to(fb.gain, Math.min(0.75, f.p.back), at, now); s.mix(f, at, now); }, stop: () => { o.stop(); fb.disconnect(); s.nodes.forEach((n) => n.disconnect()); } };
  },
  tremolo(ctx) {
    const inn = gain(ctx, 1), sp = ctx.createChannelSplitter(2), mg = ctx.createChannelMerger(2), o = osc(ctx, 4.5), up = ctx.createGain(); up.channelCount = 2; up.channelCountMode = 'explicit'; inn.connect(up).connect(sp);
    const l = gain(ctx, 0.5), r = gain(ctx, 0.5), ml = gain(ctx, 0.5), mr = gain(ctx, 0.5); o.connect(ml).connect(l.gain); o.connect(mr).connect(r.gain); sp.connect(l, 0).connect(mg, 0, 0); sp.connect(r, 1).connect(mg, 0, 1); const s = shell(ctx, inn, mg, false);
    return { ...s, set(f, _b, at, now) { to(o.frequency, f.p.rate, at, now); to(mr.gain, 0.5 - f.p.spread, at, now); s.mix(f, at, now); }, stop: () => { o.stop(); s.nodes.forEach((n) => n.disconnect()); } };
  },
  delay(ctx) {
    const inn = gain(ctx, 1), l = ctx.createDelay(4), r = ctx.createDelay(4), t = filt(ctx, 'lowpass', 3200, 0.5), hp = filt(ctx, 'highpass', 140, 0.5), fb = gain(ctx, 0), pl = wide(ctx.createStereoPanner()), pr = wide(ctx.createStereoPanner()), out = gain(ctx, 1);
    inn.connect(t).connect(hp).connect(l); l.connect(pl).connect(out); l.connect(r).connect(pr).connect(out); r.connect(fb).connect(t); const s = shell(ctx, inn, out, true);
    return { ...s, set(f, bpm, at, now) { const sec = Math.min(3.9, (f.p.beats * 60) / bpm); to(l.delayTime, sec, at, now); to(r.delayTime, sec, at, now); to(fb.gain, Math.min(0.75, f.p.back), at, now); to(pr.pan, f.p.cross, at, now); to(pl.pan, -f.p.cross, at, now); to(t.frequency, cap(ctx, f.p.tone), at, now); s.mix(f, at, now); }, stop: () => { fb.disconnect(); s.nodes.forEach((n) => n.disconnect()); } };
  },
  reverb(ctx) {
    const pre = ctx.createDelay(0.2), c = ctx.createConvolver(), t = filt(ctx, 'lowpass', 5200, 0.4), hp = filt(ctx, 'highpass', 160, 0.5); c.normalize = false; pre.connect(hp).connect(c).connect(t); const s = shell(ctx, pre, t, true); let size = 0;
    return { ...s, set(f, _b, at, now) { const z = Math.round(f.p.size * 10) / 10; if (z !== size) { size = z; c.buffer = impulse(ctx, z, 0); } to(pre.delayTime, f.p.pre, at, now); to(t.frequency, cap(ctx, f.p.tone), at, now); s.mix(f, at, now); }, stop: () => s.nodes.forEach((n) => n.disconnect()) };
  },
  pan(ctx) {
    const input = wide(gain(ctx, 1)), p = wide(ctx.createStereoPanner()); input.connect(p);
    return { input, output: p, set(f, _b, at, now) { const x = f.on ? f.p.at * f.wet : 0; to(p.pan, x, at, now); to(input.gain, panLoss(x), at, now); }, stop: () => { input.disconnect(); p.disconnect(); } };
  },
};
const TAIL: Partial<Record<FxKind, (f: Fx, bpm: number) => number>> = {
  reverb: (f) => f.p.size * 1.05 + f.p.pre,
  delay: (f, bpm) => { const s = (f.p.beats * 60) / bpm; return Math.min(12, 2 * s * (1 + (f.p.back > 0.02 ? Math.log(0.002) / Math.log(Math.min(0.75, f.p.back)) : 0))); },
};
/** Seconds the effects keep ringing after the last note. */
export const fxTail = (i: Instrument, bpm: number) => i.fx.reduce((s, f) => s + (f.on && f.wet > 0.001 ? TAIL[f.kind]?.(f, bpm) ?? 0.05 : 0), 0);

export interface Rack { input: GainNode; output: GainNode; set(i: Instrument, bpm: number): void; stop(): void }
/** Input → effects in order → output. Moving a control glides; adding, removing or reordering cross-fades in 30 ms. */
export function makeRack(ctx: Ctx, first: Instrument, bpm: number, bypass = false): Rack {
  const input = wide(gain(ctx, 1)), output = wide(gain(ctx, 1)); let units: Array<{ k: FxKind; u: Omit<Unit, 'tail'> }> = [], end: GainNode | null = null, head: GainNode | null = null;
  const build = (fx: Fx[], b: number, at: number) => { units = fx.map((f) => ({ k: f.kind, u: MAKE[f.kind](ctx, f) })); units.forEach((x, i) => x.u.set(fx[i], b, at, true)); head = gain(ctx, 1); end = gain(ctx, 1); let n: AudioNode = head; for (const { u } of units) { n.connect(u.input); n = u.output; } n.connect(end).connect(output); input.connect(head); };
  build(bypass ? [] : first.fx, bpm, ctx.currentTime);
  return {
    input, output,
    set(i, b) {
      const at = ctx.currentTime, fx = bypass ? [] : i.fx;
      if (fx.length === units.length && fx.every((f, k) => f.kind === units[k].k)) { units.forEach((x, k) => x.u.set(fx[k], b, at, false)); return; }
      const old = units, oh = head!, oe = end!; build(fx, b, at);
      end!.gain.setValueAtTime(0, at); end!.gain.linearRampToValueAtTime(1, at + 0.03); oe.gain.setValueAtTime(1, at); oe.gain.linearRampToValueAtTime(0, at + 0.03);
      setTimeout(() => { try { input.disconnect(oh); } catch { /* gone */ } old.forEach((x) => x.u.stop()); oe.disconnect(); }, 80);
    },
    stop() { units.forEach((x) => x.u.stop()); input.disconnect(); end?.disconnect(); output.disconnect(); },
  };
}
