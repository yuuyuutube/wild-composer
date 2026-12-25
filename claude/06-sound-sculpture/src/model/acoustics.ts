/**
 * A quick calculation of what an instrument sounds like: which frequencies, how strong, how they change over time.
 * Synchronous, no Web Audio. It drives level matching, the calculated spectrum, and the distance between two sounds.
 * It is an estimate; docs/ENGINE.md lists how far it is from sound really rendered in Chrome.
 */
import { pitchToHz } from '@core/domain/music';
import { envAt } from '@core/audio/schedule';
import type { Layer, Recipe } from '@core/audio/recipe';
import { db, type Fx, type InstLayer, type Instrument } from '@kit/instrument';
import { speak } from '@kit/play';
import { biquad, cutoffOf, gain2, SR, type Biquad } from './filter';

const NYQ = SR / 2;
/** Noise is summed in bands this fine. */
const NB = 90, LO = 20, STEP = (20000 / LO) ** (1 / NB);
export const BAND_HZ = Array.from({ length: NB }, (_, i) => LO * STEP ** (i + 0.5));
const WIDTH = BAND_HZ.map((f) => f * (Math.sqrt(STEP) - 1 / Math.sqrt(STEP)));

/** A steady sine: complex amplitude, so equal frequencies add or cancel the way they really do. `own`: an FM sideband. Its phase depends on where the note falls inside Chrome's 128-sample blocks, so it only ever adds in power: this is the average over notes. */
export interface Tone { f: number; re: number; im: number; own?: boolean }
export interface Slice { tones: Tone[]; noise: Float64Array }
const power = (t: Tone) => (t.re * t.re + t.im * t.im) / 2;

function bessel(nMax: number, x: number): number[] {
  // downward recurrence: stable for every order we need
  if (x < 1e-6) return Array.from({ length: nMax + 1 }, (_, n) => (n ? 0 : 1));
  const m = 2 * Math.ceil((nMax + 12 + x) / 2), j = new Array<number>(m + 2).fill(0); j[m] = 1e-30; let s = 0;
  for (let n = m; n > 0; n--) { j[n - 1] = ((2 * n) / x) * j[n] - j[n + 1]; if (Math.abs(j[n - 1]) > 1e100) for (let k = n - 1; k <= m; k++) j[k] *= 1e-100; }
  for (let n = 2; n <= m; n += 2) s += 2 * j[n]; s += j[0]; return j.slice(0, nMax + 1).map((v) => v / s);
}
/** Highest value of Chrome's band-limited saw and square before it scales them to 1: their harmonics are this much quieter than the textbook ones. */
const WAVE_SCALE = { sawtooth: 0.8486, square: 0.8481, triangle: 1 } as const;
/** Signed amplitude of harmonic n of a plain wave. */
export const waveHarmonic = (w: 'sawtooth' | 'square' | 'triangle', n: number): number => WAVE_SCALE[w] * (w === 'sawtooth' ? ((n % 2 ? 1 : -1) * 2) / (Math.PI * n) : w === 'square' ? (n % 2 ? 4 / (Math.PI * n) : 0) : n % 2 ? ((n % 4 === 1 ? 1 : -1) * 8) / (Math.PI * n) ** 2 : 0);
const keyScale = (r: Recipe, p: number) => (r.keyDecay ? Math.min(3, Math.max(0.25, 2 ** ((-r.keyDecay * (p - 60)) / 12))) : 1);
const settle = (t: number, from: number, to: number, tc: number) => to + (from - to) * Math.exp(-Math.max(0, t) / tc);

function shapeAt(l: Layer, t: number, k: number): number {
  const s = l.shape; if (!s) return 1; const a = Math.max(0, s.a ?? 0), d = (s.d ?? 0) * k, to = s.s ?? 1;
  if (t < a) return t / a; return d > 0 && to !== 1 ? settle(t - a, 1, to, d / 3) : 1;
}
function addLayer(out: Slice, l: Layer, hz: number, vel: number, t: number, k: number) {
  const g = l.gain * shapeAt(l, t, k); if (g <= 1e-7) return;
  const tone = (f: number, re: number, own?: boolean) => { if (f > 8 && f < NYQ && Math.abs(re) > 1e-7) out.tones.push(own ? { f, re, im: 0, own } : { f, re, im: 0 }); };
  const det = l.kind === 'partials' || l.kind === 'wave' ? 2 ** ((l.detune ?? 0) / 1200) : 1;
  if (l.kind === 'partials') for (const p of l.partials) tone(hz * p.ratio * det, g * p.amplitude * (p.decay ? Math.exp((-3 * t) / (p.decay * k)) : 1));
  else if (l.kind === 'wave') { const f = hz * (l.ratio ?? 1) * det; for (let n = 1; n <= 64 && n * f < NYQ; n++) tone(n * f, g * waveHarmonic(l.wave, n)); }
  else if (l.kind === 'fm') {
    const fc = hz * (l.carrier ?? 1), fm = hz * l.ratio; if (fm >= NYQ) return;
    const i0 = l.index * (0.4 + 0.6 * vel), b = settle(t, i0, i0 * (l.indexSustain ?? 0.3), Math.max(0.01, (l.indexDecay ?? 0.5) / 3)), N = Math.min(40, Math.ceil(b + 6)), J = bessel(N, b);
    // the carrier line keeps its phase on average by J0(index); every sideband lands anywhere
    const hold = Math.abs(bessel(1, i0)[0]); tone(fc, g * J[0] * hold); tone(fc, g * J[0] * Math.sqrt(1 - hold * hold), true);
    for (let n = 1; n <= N; n++) { tone(fc + n * fm, g * J[n], true); tone(Math.abs(fc - n * fm), g * J[n], true); }
  } else {
    const c = Math.min(18000, hz * l.freqRatio), b = biquad(l.filter, c, l.q), e = l.decay ? settle(t, 1, l.floor ?? 0, l.decay / 3) : 1, d = ((g * e) ** 2 * (1 / 3)) / NYQ;
    // a narrow band-pass falls between the bands: its total is known exactly
    if (l.filter === 'bandpass' && l.q > 9) { const at = Math.log(c / LO) / Math.log(STEP) - 0.5, j = Math.floor(at), u = at - j, tot = (d * (Math.PI / 2) * c) / l.q; if (j >= 0 && j < NB) out.noise[j] += tot * (1 - u); if (j + 1 >= 0 && j + 1 < NB) out.noise[j + 1] += tot * u; return; }
    for (let i = 0; i < NB; i++) { const f = BAND_HZ[i], u = STEP ** 0.25; out.noise[i] += d * WIDTH[i] * 0.5 * (gain2(b, f / u) + gain2(b, f * u)); }
  }
}
/** Everything starts in step, so near-equal frequencies add up at first and only drift apart after a while: slow beating is followed until they are a third of a turn apart. */
function merge(all: Tone[], t: number): Tone[] {
  const ts = all.filter((x) => !x.own).sort((a, b) => a.f - b.f), o: Tone[] = [];
  for (const x of ts) { const p = o.at(-1), turn = p ? (x.f - p.f) * t : 1; if (p && (x.f - p.f < 0.02 || turn < 0.35)) { const c = Math.cos(2 * Math.PI * turn), d = Math.sin(2 * Math.PI * turn); p.re += x.re * c - x.im * d; p.im += x.re * d + x.im * c; } else o.push({ ...x }); }
  return o.concat(all.filter((x) => x.own));
}
function through(s: Slice, bs: Biquad[], k = 1) {
  if (!bs.length && k === 1) return; const g = (f: number) => bs.reduce((x, b) => x * gain2(b, f), k * k);
  for (const t of s.tones) { const a = Math.sqrt(g(t.f)); t.re *= a; t.im *= a; } for (let i = 0; i < NB; i++) s.noise[i] *= g(BAND_HZ[i]);
}

// ── saturation has to be worked out on a real waveform ──

const FN = 1024, FR = 22050, cosT = new Float64Array(FN), sinT = new Float64Array(FN); for (let i = 0; i < FN; i++) { cosT[i] = Math.cos((2 * Math.PI * i) / FN); sinT[i] = Math.sin((2 * Math.PI * i) / FN); }
const HANN = Float64Array.from(cosT, (c) => (0.5 - 0.5 * c) ** 2), HANNS = HANN.reduce((a, b) => a + b, 0);
function fft(re: Float64Array, im: Float64Array) {
  for (let i = 1, j = 0; i < FN; i++) { let b = FN >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let n = 2; n <= FN; n <<= 1) { const h = n >> 1, st = FN / n; for (let i = 0; i < FN; i += n) for (let k = 0; k < h; k++) { const c = cosT[k * st], s = -sinT[k * st], a = i + k, b = a + h, x = re[b] * c - im[b] * s, y = re[b] * s + im[b] * c; re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y; } }
}
/** Pass a slice through a curve. Tones that survive as the same tone stay tones; everything new becomes band energy. */
function bend(s: Slice, f: (x: number) => number): Slice {
  const x = new Float64Array(FN), all = [...s.tones.filter((t) => t.f < FR / 2).map((t, i): Tone => (t.own ? { f: t.f, re: t.re * Math.cos(i * 2.4 + 1), im: t.re * Math.sin(i * 2.4 + 1) } : t)), ...BAND_HZ.map((hz, i): Tone => { const a = Math.sqrt(2 * s.noise[i]), ph = i * i * 2.399963; return { f: hz, re: a * Math.cos(ph), im: a * Math.sin(ph) }; }).filter((t) => t.f < FR / 2 && t.re * t.re + t.im * t.im > 1e-12)];
  for (const t of all) { const w = (2 * Math.PI * t.f) / FR, c = Math.cos(w), d = Math.sin(w); let u = t.im, v = t.re; for (let i = 0; i < FN; i++) { x[i] += u; const n = u * c + v * d; v = v * c - u * d; u = n; } }
  // these phases are one throw of the dice: bring the wave to the average power before bending it
  let is = 0, want = 0; for (let i = 0; i < FN; i++) is += x[i] * x[i] * HANN[i]; for (const t of all) want += power(t); const lift = Math.sqrt((want * HANNS) / Math.max(1e-12, is));
  const re = new Float64Array(FN), im = new Float64Array(FN); let win = 0; for (let i = 0; i < FN; i++) { const w = 0.5 - 0.5 * cosT[i]; re[i] = f(x[i] * lift) * w; win += w * w; } fft(re, im);
  const o = new Float64Array(NB); for (let k = 1; k < FN / 2; k++) { const hz = (k * FR) / FN, p = (2 * (re[k] * re[k] + im[k] * im[k])) / (FN * win), at = Math.log(hz / LO) / Math.log(STEP); if (at >= 0 && at < NB) o[Math.floor(at)] += p; }
  // below 300 Hz one transform line covers several bands: share it out so nothing falls between them
  for (let i = 0; i < NB; i++) if (WIDTH[i] < FR / FN && !o[i]) { const j = Math.min(NB - 1, Math.floor(Math.log((Math.max(1, Math.round((BAND_HZ[i] * FN) / FR)) * FR) / FN / LO) / Math.log(STEP))); if (j !== i && o[j]) { const h = o[j] / 2; o[j] -= h; o[i] += h; } }
  return { tones: [], noise: o };
}
const tanhCurve = (k: number) => { const n = Math.tanh(k); return (x: number) => Math.tanh(k * Math.max(-1, Math.min(1, x))) / n; };

// ── one voice ──

/** A filter that moves by itself: the average power over one turn. */
/** Slower than this, one note only hears a part of the turn, and every note starts it anew. */
const SLOW = 1.2, swing = (m: { rate: number; delay?: number }, fade: number, t: number) => Math.sin(2 * Math.PI * m.rate * t) * (m.delay ? Math.min(1, Math.max(0, (t - m.delay) / fade)) : 1);
const SWING = [-0.98, -0.83, -0.56, -0.2, 0.2, 0.56, 0.83, 0.98];
function sweep(s: Slice, bs: Biquad[]) { const g = (f: number) => bs.reduce((x, b) => x + gain2(b, f), 0) / bs.length; for (const t of s.tones) { const a = Math.sqrt(g(t.f)); t.re *= a; t.im *= a; } for (let i = 0; i < NB; i++) if (s.noise[i]) s.noise[i] *= g(BAND_HZ[i]); }

let seen: WeakMap<Recipe, Map<string, Slice>> | null = null;
/** While `f` runs, no recipe may change: the raw voices are worked out once, however often the level is asked for. */
export function steady<T>(f: () => T): T { const had = seen; seen ??= new WeakMap(); try { return f(); } finally { seen = had; } }
/** The voice `t` seconds into the note, before its volume envelope. Read only: the result may be shared. */
export function sliceOf(r: Recipe, pitch: number, vel: number, t: number): Slice {
  if (!seen) return voiceAt(r, pitch, vel, t); let m = seen.get(r); if (!m) seen.set(r, (m = new Map())); const k = `${pitch} ${vel} ${t}`, had = m.get(k); if (had) return had; const s = voiceAt(r, pitch, vel, t); m.set(k, s); return s;
}
function voiceAt(r: Recipe, pitch: number, vel: number, t: number): Slice {
  const s: Slice = { tones: [], noise: new Float64Array(NB) }, k = keyScale(r, pitch), hz = pitchToHz(pitch); for (const l of r.layers) addLayer(s, l, hz, vel, t, k); s.tones = merge(s.tones, t);
  const bs: Biquad[] = [], lfo = r.filter && r.filterLfo?.depth ? r.filterLfo.depth / 1200 : 0;
  if (r.filter) { const cut = cutoffOf(r.filter, pitch, { vel, sec: t, velToBright: r.velToBright }), at = (o: number) => biquad(r.filter!.type, Math.min(20000, Math.max(20, cut * 2 ** o)), r.filter!.q); if (lfo < 0.05) bs.push(at(0)); else if (r.filterLfo!.rate < SLOW) bs.push(at(lfo * swing(r.filterLfo!, 0.6, t))); else sweep(s, SWING.map((x) => at(x * lfo))); }
  for (const b of r.body ?? []) if (b.hz < NYQ * 0.9) bs.push(biquad('peaking', b.hz, b.q, b.db));
  const tr = r.tremolo, dip = tr ? (tr.rate < SLOW ? 1 - (tr.depth / 2) * (1 - swing(tr, 0.3, t)) : Math.sqrt((1 - tr.depth / 2) ** 2 + tr.depth ** 2 / 8)) : 1; through(s, bs, dip);
  return r.drive ? bend(s, tanhCurve(Math.round((1 + r.drive * 8) * 100) / 100)) : s;
}
const highAtten = (p: number) => (p > 84 ? 2 ** (-(p - 84) / 24) : 1);
const inZone = (l: InstLayer, p: number, v: number) => l.on && p >= (l.lo ?? 0) && p <= (l.hi ?? 127) && v >= (l.velLo ?? 0) && v <= (l.velHi ?? 1);
export const soundingLayers = (i: Instrument, p: number, v: number) => i.layers.filter((l) => inZone(l, p, v));
/** Volume envelope of a layer, key-scaled, without the raw sound's own fading. */
export const loudAt = (r: Recipe, pitch: number, t: number, hold: number) => (t < 0 ? 0 : envAt(t, hold, { ...r.env, d: Math.max(0.001, r.env.d * keyScale(r, pitch)) }));
const layerGain = (i: Instrument, l: InstLayer, p: number, v: number) => l.recipe.gain * l.gain * v * db(i.trim) * highAtten(p + l.semis + Math.max(0, l.recipe.pitchEnv?.semis ?? 0));

/** Moments at which the raw sound is worked out; in between it is interpolated. */
const AT = [0.004, 0.03, 0.09, 0.22, 0.5, 1, 2];
const KW = [biquad('highshelf', 1682, 1, 4), biquad('highpass', 38, -6)];
const kGain = (f: number) => gain2(KW[0], f) * gain2(KW[1], f), KN = BAND_HZ.map(kGain);
const kPower = (s: Slice, g: (f: number) => number = () => 1) => { let p = 0; for (const t of s.tones) p += power(t) * kGain(t.f) * g(t.f); for (let i = 0; i < NB; i++) if (s.noise[i]) p += s.noise[i] * KN[i] * g(BAND_HZ[i]); return p; };
/** The seeded room is duller than white noise: its power at f against its average (kit/rack.ts builds it with a one-pole filter that closes). */
const ROOM = [0.02, 0.07, 0.14, 0.24, 0.4].map((u) => ({ w: Math.exp(-13.8 * u), k: 0.25 + 0.6 * Math.exp(-3 * u) })), ROOM_ALL = ROOM.reduce((s, x) => s + (x.w * x.k) / (2 - x.k), 0);
const roomGain = (f: number) => { const c = Math.cos((2 * Math.PI * f) / SR); return ROOM.reduce((s, x) => s + (x.w * x.k * x.k) / (1 - 2 * (1 - x.k) * c + (1 - x.k) ** 2), 0) / ROOM_ALL; };
const lerpLog = (ys: number[], t: number) => { if (t <= AT[0]) return ys[0]; for (let i = 1; i < AT.length; i++) if (t <= AT[i]) { const u = Math.log(t / AT[i - 1]) / Math.log(AT[i] / AT[i - 1]); return ys[i - 1] * (1 - u) + ys[i] * u; } return ys[ys.length - 1]; };

const fxOf = (i: Instrument, k: Fx['kind']) => i.fx.find((f) => f.kind === k && f.on && f.wet > 0);
/** Power at frequency f after the effects that colour the sound without smearing it in time. */
function colour(i: Instrument): (f: number) => number {
  const gs: Array<(f: number) => number> = [];
  for (const f of i.fx) { if (!f.on || f.wet <= 0) continue; const w = f.wet;
    if (f.kind === 'eq') { const b = [biquad('lowshelf', 180, 1, f.p.low), biquad('peaking', f.p.freq, 0.9, f.p.mid), biquad('highshelf', 4500, 1, f.p.high)]; gs.push((x) => (1 - w + w * Math.sqrt(b.reduce((p, q) => p * gain2(q, x), 1))) ** 2); }
    else if (f.kind === 'tape') { const b = biquad('lowpass', f.p.dull, 0.5); gs.push((x) => (1 - w) ** 2 + w * w * gain2(b, x)); }
    else if (f.kind === 'chorus') gs.push(() => (1 - w / 2) ** 2 + w * w);
    else if (f.kind === 'flanger') { // a comb: a note may sit right on one of its peaks, so follow it through the first seconds and over the notes around
      const ds = REF.flatMap(([e, st]) => [0.1, 0.4].map((u) => (0.0036 + f.p.depth * 0.003 * Math.sin(2 * Math.PI * f.p.rate * (e * EIGHTH + u))) * 2 ** ((st - 3) / 12))), b = Math.min(0.8, f.p.back), a = 1 - w / 2;
      gs.push((x) => ds.reduce((p, d) => { const u = Math.cos(2 * Math.PI * x * d), v = Math.sin(2 * Math.PI * x * d), n = 1 - 2 * b * u + b * b; return p + (a + (w * (u - b)) / n) ** 2 + ((w * v) / n) ** 2; }, 0) / ds.length); }
    else if (f.kind === 'phaser') gs.push(() => (1 - w / 2) ** 2 + (w * w) / (1 - f.p.back ** 2));
    else if (f.kind === 'tremolo') gs.push(() => (1 - w / 2) ** 2 + (w * w) / 8);
  }
  return (x) => gs.reduce((p, g) => p * g(x), 1);
}
const bitsCurve = (b: number) => { const s = 2 ** (Math.round(b * 50) / 50 - 1); return (x: number) => Math.round(Math.max(-1, Math.min(1, x)) * s) / s; };
const softCurve = (a: number) => { const q = Math.round(a * 50) / 50, g = 1 + q * q * 24, n = Math.tanh(g) * g ** 0.55; return (x: number) => Math.tanh(g * Math.max(-1, Math.min(1, x))) / n; };
/** The whole instrument `t` seconds into a held note, envelope and colouring effects on. */
export function instSlice(i: Instrument, pitch: number, vel: number, t: number, hold: number, o: { fx?: boolean } = {}): Slice {
  let s: Slice = { tones: [], noise: new Float64Array(NB) };
  for (const l of soundingLayers(i, pitch, vel)) { const p = pitch + l.semis + l.cents / 100, u = t - l.delay; if (u < 0) continue; const k = layerGain(i, l, pitch, vel) * loudAt(l.recipe, p, u, hold); if (k < 1e-7) continue; const x = sliceOf(l.recipe, p, vel, u); for (const q of x.tones) s.tones.push({ f: q.f, re: q.re * k, im: q.im * k }); for (let j = 0; j < NB; j++) s.noise[j] += x.noise[j] * k * k; }
  if (i.layers.length > 1) s.tones = merge(s.tones, t); if (o.fx === false) return s;
  for (const f of i.fx) if (f.on && f.wet > 0) { const w = f.wet;
    if (f.kind === 'crush') { const c = bitsCurve(f.p.bits); s = bend(s, (x) => (1 - w) * x + w * c(x)); }
    // the oversampled shaper comes out 192 samples late, so dry and wet add in power, not in phase
    if (f.kind === 'drive') { const y = bend(s, softCurve(f.p.amount)), lp = biquad('lowpass', f.p.tone, 0.707); s = { tones: s.tones.map((q) => ({ ...q, re: q.re * (1 - w), im: q.im * (1 - w) })), noise: s.noise.map((x, j) => x * (1 - w) ** 2 + y.noise[j] * w * w * gain2(lp, BAND_HZ[j])) }; } }
  const g = colour(i); for (const q of s.tones) { const a = Math.sqrt(g(q.f)); q.re *= a; q.im *= a; } for (let j = 0; j < NB; j++) s.noise[j] *= g(BAND_HZ[j]); return s;
}

// ── loudness ──

/** The same eight notes kit/loud.ts measures with: [eighth, step, length]. */
const REF = [[0, 0, 2], [2, 4, 1], [3, 7, 1], [4, 5, 3], [7, 4, 1], [8, 2, 2], [10, -1, 2], [12, 0, 4]] as const, EIGHTH = 0.3;
/**
 * About how loud this is (LUFS-like, the reference phrase of kit/loud.ts). Fast enough to call while a control moves.
 * Use the difference between two sounds of the same family: that is what it is accurate for.
 */
export function levelGuess(i: Instrument): number {
  const [lo, hi] = i.play.sweet, mid = Math.round((lo + hi) / 2), pitchOf = (k: number) => Math.max(i.play.range[0], Math.min(i.play.range[1], mid + k)), pc = pitchOf(3), one = speak({ ...i, play: { ...i.play, human: 0 } }, { d: 480, v: 0.75, p: pc }, 100, 0).vel;
  const D = 0.05, N = 140, dry = new Float64Array(N), wetIn = new Float64Array(N), rv = fxOf(i, 'reverb'), dl = fxOf(i, 'delay'), drv = fxOf(i, 'drive'), cr = fxOf(i, 'crush'), col = colour(i);
  const send = rv ? [biquad('highpass', 160, 0.5), biquad('lowpass', rv.p.tone, 0.4)] : null, taps = dl ? [biquad('lowpass', dl.p.tone, 0.5), biquad('highpass', 140, 0.5)] : null, echo = new Float64Array(N);
  const seen = new Map<number, Array<{ l: InstLayer; k: number; p: number; dry: number[]; rv: number[]; dl: number[] }>>();
  const curves = (at: number) => { const ls = soundingLayers(i, at, one), key = ls.reduce((s, l) => s + 2 ** i.layers.indexOf(l), 0), had = seen.get(key); if (had) return had; const o = ls.map((l) => { const p = pc + l.semis + l.cents / 100, ss = AT.map((t) => sliceOf(l.recipe, p, one, t)); return { l, p, k: layerGain(i, l, at, one) ** 2, dry: ss.map((s) => kPower(s, col)), rv: send ? ss.map((s) => kPower(s, (f) => col(f) * roomGain(f) * gain2(send[0], f) * gain2(send[1], f))) : [], dl: taps ? ss.map((s) => kPower(s, (f) => col(f) * gain2(taps[0], f) * gain2(taps[1], f))) : [] }; }); seen.set(key, o); return o; };
  // saturation after the envelope depends on how hard it is hit: work out its gain at three moments of a typical note
  const bendAt = drv || cr ? AT.map((t) => { const x = { ...i, fx: i.fx.filter((f) => f.kind === 'drive' || f.kind === 'crush') }, a = kPower(instSlice(x, pc, one, t, 0.6, { fx: false })), b = kPower(instSlice(x, pc, one, t, 0.6)); return a > 1e-10 ? b / a : 1; }) : null;
  for (const [e, st, len] of REF) { const p = pitchOf(st), on = e * EIGHTH, hold = len * EIGHTH * 0.95;
    for (const c of curves(p)) for (let j = Math.floor(on / D); j < N; j++) { const t = (j + 0.5) * D - on - c.l.delay; if (t < 0) continue; const env = (loudAt(c.l.recipe, p, t - D / 4, hold) ** 2 + loudAt(c.l.recipe, p, t + D / 4, hold) ** 2) / 2; if (!env) { if (t > hold) break; continue; } const g = env * c.k * (bendAt ? lerpLog(bendAt, t) : 1); dry[j] += g * lerpLog(c.dry, t); if (send) wetIn[j] += g * lerpLog(c.rv, t); if (taps) echo[j] += g * lerpLog(c.dl, t); } }
  const k = Math.exp((-13.8 * D) / (rv?.p.size ?? 1)), w = rv?.wet ?? 0, dw = dl?.wet ?? 0, wide = 2; /* the kit always plays two channels, and panning keeps the power */ let room = 0; const out = new Float64Array(N);
  const step = dl ? Math.max(1, Math.round((dl.p.beats * 0.6) / D)) : 0, keep = (rv ? (1 - w * 0.35) ** 2 : 1) * (dl ? (1 - dw * 0.35) ** 2 : 1);
  for (let j = 0; j < N; j++) { out[j] = dry[j] * keep * wide; if (rv) { room = room * k + wetIn[j] * (1 - k); out[j] += room * w * w * 3.4; } if (dl) for (let n = 1; n <= 8; n++) { const at = j - step * n; if (at < 0) break; out[j] += echo[at] * dw * dw * dl.p.back ** (2 * Math.floor((n - 1) / 2)); } }
  const bl: number[] = []; for (let j = 0; j + 8 <= N; j += 2) { let q = 0; for (let m = 0; m < 8; m++) q += out[j + m]; bl.push(q / 8); }
  const L = (v: number) => 10 * Math.log10(Math.max(1e-12, v)), mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / Math.max(1, v.length), a = bl.filter((v) => L(v) > -72), gate = L(mean(a)) - 10;
  return a.length ? L(mean(a.filter((v) => L(v) > gate))) + OFFSET : -99;
}
/** Fixed gain between this sum and kit/loud.ts: lane and master level, and the limiter's own make-up gain. Fitted in Chrome. */
const OFFSET = -1.4;

// ── comparing sounds ──

const FB = 30, bandOf = (f: number) => Math.min(FB - 1, Math.max(0, Math.floor((Math.log(f / 40) / Math.log(400)) * FB)));
export interface Print { spec: number[][]; env: number[]; move: number[] }
/** A small fingerprint: spectrum at three moments, loudness over time, movement and room. */
export function printOf(i: Instrument): Print {
  const p = Math.round((i.play.sweet[0] + i.play.sweet[1]) / 2), hold = 1, v = 0.75, spec = [0.02, 0.2, 0.9].map((t) => { const s = instSlice(i, p, v, t, hold), b = new Array<number>(FB).fill(1e-9); let sum = 1e-9; for (const q of s.tones) { const x = power(q); b[bandOf(q.f)] += x; sum += x; } s.noise.forEach((x, k) => { b[bandOf(BAND_HZ[k])] += x; sum += x; }); return b.map((x) => Math.max(-50, 10 * Math.log10(x / sum))); });
  const at = [0.004, 0.012, 0.03, 0.07, 0.15, 0.3, 0.5, 0.75, 0.98, 1.05, 1.15, 1.35, 1.7, 2.3, 3.2], raw = at.map((t) => { const s = instSlice(i, p, v, t, hold); let e = 1e-12; for (const q of s.tones) e += power(q); for (const x of s.noise) e += x; return e; }), top = Math.max(...raw);
  const rs = i.layers.filter((l) => l.on).map((l) => l.recipe), mx = (f: (r: Recipe) => number) => Math.max(0, ...rs.map(f)), rv = fxOf(i, 'reverb'), dl = fxOf(i, 'delay'), ch = fxOf(i, 'chorus') ?? fxOf(i, 'flanger') ?? fxOf(i, 'phaser'), tr = fxOf(i, 'tremolo'), tp = fxOf(i, 'tape');
  return { spec, env: raw.map((e) => Math.max(-50, 10 * Math.log10(e / top))), move: [mx((r) => r.vibrato?.depth ?? 0) / 5 + (tp ? tp.p.wow * 6 : 0), mx((r) => r.tremolo?.depth ?? 0) * 14 + (tr ? tr.wet * 14 : 0), mx((r) => (r.filter ? r.filterLfo?.depth ?? 0 : 0)) / 110, (rv ? rv.wet * 22 * Math.sqrt(rv.p.size) : 0) + (dl ? dl.wet * 16 : 0), ch ? ch.wet * 12 : 0, mx((r) => Math.abs(r.pitchEnv?.semis ?? 0) * Math.min(1, (r.pitchEnv?.decay ?? 0) * 6)) * 2] };
}
/** How different two sounds are, in dB-like units: 0 = the same; under 2 is hard to tell apart; library neighbours are 6–12 apart. */
export function distance(a: Print, b: Print): number {
  const rms = (x: number[], y: number[]) => Math.sqrt(x.reduce((s, v, k) => s + (v - y[k]) ** 2, 0) / x.length), sp = a.spec.map((x, k) => rms(x, b.spec[k])), mv = Math.sqrt(a.move.reduce((s, v, k) => s + Math.min(18, Math.abs(v - b.move[k])) ** 2, 0));
  return Math.sqrt(((sp[0] + sp[1] + sp[2]) / 3) ** 2 + (rms(a.env, b.env) * 0.8) ** 2 + (mv * 0.7) ** 2);
}
/** Plain numbers for one held note: used to check that "brighter" really is brighter. All at 0.25 s unless said. */
export interface Facts { centroid: number; attack: number; fall20: number; noise: number; odd: number; tones: number; low: number; /** Saturation and bit crushing, 0 = none. */ grit: number; level: number }
export function factsOf(i: Instrument, pitch = Math.round((i.play.sweet[0] + i.play.sweet[1]) / 2), vel = 0.75): Facts {
  // saturation turns every line into energy between the lines: look at what goes into it, and count it by itself
  const on = i.layers.filter((l) => l.on), grit = on.reduce((x, l) => x + (l.recipe.drive ?? 0), 0) / Math.max(1, on.length) + i.fx.reduce((x, f) => x + (f.on && f.kind === 'drive' ? f.wet * f.p.amount : f.on && f.kind === 'crush' ? (f.wet * (12 - f.p.bits)) / 8 : 0), 0), plain: Instrument = { ...i, layers: i.layers.map((l) => ({ ...l, recipe: { ...l.recipe, drive: 0 } })), fx: i.fx.filter((f) => f.kind !== 'drive' && f.kind !== 'crush') };
  const s = instSlice(plain, pitch, vel, 0.12, 1), f0 = pitchToHz(pitch); let e = 1e-12, c = 0, n = 0, odd = 0, low = 0, m = 0; for (const t of s.tones) m = Math.max(m, power(t));
  const kinds = new Set<number>(); for (const t of s.tones) { const p = power(t), r = t.f / f0; e += p; c += p * t.f; if (Math.abs(r - Math.round(r)) > 0.03 || r < 0.9) odd += p; if (t.f < Math.max(130, f0 * 1.2)) low += p; if (p > m * 1e-4) kinds.add(Math.round(t.f)); } s.noise.forEach((p, k) => { e += p; c += p * BAND_HZ[k]; n += p; if (BAND_HZ[k] < Math.max(130, f0 * 1.2)) low += p; });
  const ts = Array.from({ length: 44 }, (_, k) => 0.002 * 1.21 ** k), ev = ts.map((t) => { const q = instSlice(plain, pitch, vel, t, 0.25, { fx: false }); return q.tones.reduce((x, y) => x + power(y), 0) + q.noise.reduce((x, y) => x + y, 0); }), top = Math.max(1e-12, ...ev), pk = ev.indexOf(top), up = ev.findIndex((x) => x >= top * 0.7), dn = ev.findIndex((x, k) => k > pk && x < top * 0.01);
  return { centroid: c / e, attack: ts[Math.max(0, up)], fall20: dn < 0 ? 8 : ts[dn], noise: n / e, odd: odd / e, tones: kinds.size, low: low / e, grit, level: 10 * Math.log10(e) };
}
