/** What a filter does to each frequency, computed with the same formulas Web Audio uses (checked against getFrequencyResponse). */
import { pitchToHz } from '@core/domain/music';
import type { BodyResonance, Recipe } from '@core/audio/recipe';

export type Filter = NonNullable<Recipe['filter']>;
export type Biquad = [b0: number, b1: number, b2: number, a1: number, a2: number];
export type BiquadKind = 'lowpass' | 'highpass' | 'bandpass' | 'peaking' | 'lowshelf' | 'highshelf';
/** Sample rate the numbers are worked out for: what offline rendering uses. */
export const SR = 44100;
/** Low- and high-pass Q is in dB, band-pass Q is a plain ratio: that is how the Web Audio nodes read it. */
export function biquad(kind: BiquadKind, hz: number, q: number, db = 0, sr = SR): Biquad {
  const w = 2 * Math.PI * Math.min(0.4999, Math.max(1e-5, hz / sr)), c = Math.cos(w), s = Math.sin(w), A = 10 ** (db / 40);
  const n = (b0: number, b1: number, b2: number, a0: number, a1: number, a2: number): Biquad => [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
  if (kind === 'lowpass' || kind === 'highpass') { const al = s / (2 * 10 ** (q / 20)); return kind === 'lowpass' ? n((1 - c) / 2, 1 - c, (1 - c) / 2, 1 + al, -2 * c, 1 - al) : n((1 + c) / 2, -(1 + c), (1 + c) / 2, 1 + al, -2 * c, 1 - al); }
  if (kind === 'bandpass') { const al = s / (2 * Math.max(1e-4, q)); return n(al, 0, -al, 1 + al, -2 * c, 1 - al); }
  if (kind === 'peaking') { const al = s / (2 * Math.max(1e-4, q)); return n(1 + al * A, -2 * c, 1 - al * A, 1 + al / A, -2 * c, 1 - al / A); }
  const k = 2 * Math.sqrt(A) * (s / 2) * Math.SQRT2, p = A + 1, m = A - 1;
  return kind === 'lowshelf' ? n(A * (p - m * c + k), 2 * A * (m - p * c), A * (p - m * c - k), p + m * c + k, -2 * (m + p * c), p + m * c - k)
    : n(A * (p + m * c + k), -2 * A * (m + p * c), A * (p + m * c - k), p - m * c + k, 2 * (m - p * c), p - m * c - k);
}
/** Power gain |H|² at one frequency. */
export function gain2(b: Biquad, hz: number, sr = SR): number {
  const w = (2 * Math.PI * Math.min(hz, sr / 2)) / sr, c = Math.cos(w), c2 = 2 * c * c - 1, [p, q, r, u, v] = b;
  return Math.max(0, (p * p + q * q + r * r + 2 * (p * q + q * r) * c + 2 * p * r * c2) / Math.max(1e-18, 1 + u * u + v * v + 2 * (u + u * v) * c + 2 * v * c2));
}
/** Where the filter really stands (Hz) `sec` seconds into a note, the way the voice engine works it out. */
export function cutoffOf(f: Filter, pitch: number, o: { vel?: number; sec?: number; velToBright?: number } = {}): number {
  const vb = o.velToBright ?? 0, bright = 1 - vb + vb * (o.vel ?? 0.75), ref = 440 * (pitchToHz(pitch) / 440) ** (f.keytrack ?? 1);
  const cut = Math.min(18000, Math.max(40, f.base * ref * (0.55 + 0.45 * bright))), peak = Math.min(18000, cut * (1 + (f.env ?? 0) * bright)), t = o.sec ?? Infinity;
  if (!f.env || t === Infinity) return f.env || t !== 0 ? cut : peak;
  return t <= 0.004 ? peak : cut + (peak - cut) * Math.exp(-(t - 0.004) / Math.max(0.01, (f.envDecay ?? 0.3) / 3));
}
/** The inverse: the `base` that puts the settled cutoff at `hz` for this note. */
export function baseFor(f: Filter, hz: number, pitch: number, o: { vel?: number; velToBright?: number } = {}): number {
  const vb = o.velToBright ?? 0, bright = 1 - vb + vb * (o.vel ?? 0.75); return Math.min(64, Math.max(0.05, hz / (440 * (pitchToHz(pitch) / 440) ** (f.keytrack ?? 1) * (0.55 + 0.45 * bright))));
}
const dB = (p: number) => 10 * Math.log10(Math.max(1e-12, p));
/** dB at each frequency for the main filter. Without `sec` it is the settled filter; `sec: 0` is the moment the note starts. */
export function responseOf(f: Filter | undefined, pitch: number, freqs: ArrayLike<number>, o: { vel?: number; sec?: number; velToBright?: number; sr?: number } = {}): number[] {
  if (!f) return Array.from(freqs, () => 0);
  const b = biquad(f.type, cutoffOf(f, pitch, o), f.q, 0, o.sr); return Array.from(freqs, (x) => dB(gain2(b, x, o.sr)));
}
/** dB of the fixed resonances (body, formants). They stay where they are when the note changes. */
export function bodyResponse(body: BodyResonance[] | undefined, freqs: ArrayLike<number>, sr = SR): number[] {
  const bs = (body ?? []).filter((b) => b.hz < sr * 0.45).map((b) => biquad('peaking', b.hz, b.q, b.db, sr)); return Array.from(freqs, (x) => bs.reduce((s, b) => s + dB(gain2(b, x, sr)), 0));
}
/** Filter and body together: what this voice does to its raw sound. */
export function voiceResponse(r: Recipe, pitch: number, freqs: ArrayLike<number>, o: { vel?: number; sec?: number; sr?: number } = {}): number[] {
  const a = responseOf(r.filter, pitch, freqs, { ...o, velToBright: r.velToBright }), b = bodyResponse(r.body, freqs, o.sr); return a.map((x, i) => x + b[i]);
}
/** Evenly spaced on the ear's scale, for drawing. */
export const logFreqs = (n = 128, lo = 20, hi = 20000) => Array.from({ length: n }, (_, i) => lo * (hi / lo) ** (i / (n - 1)));
export const FILTERS: Array<{ type: Filter['type']; name: string; about: string }> = [
  { type: 'lowpass', name: '低通', about: '讓低的通過，切點以上越高越小聲。' },
  { type: 'highpass', name: '高通', about: '讓高的通過，切點以下越低越小聲。' },
  { type: 'bandpass', name: '帶通', about: '只留切點附近的一段，兩邊都變小聲。' },
];
