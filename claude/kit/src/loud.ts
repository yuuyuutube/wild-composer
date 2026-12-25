/** Loudness (ITU-R BS.1770 style K-weighting) and other measurements, for fair comparison and for honest reports. Not a judgement of beauty. */
import type { Instrument } from './instrument';
import { plan, render } from './play';

export interface Measure { lufs: number; peakDb: number; rmsDb: number; crestDb: number; seconds: number }
const dB = (x: number) => 20 * Math.log10(Math.max(1e-6, x));
/** Integrated loudness: 400 ms blocks, −70 and −10 gates. Short sounds use their loudest blocks. */
export async function measure(b: AudioBuffer): Promise<Measure> {
  const n = Math.max(b.length, Math.ceil(b.sampleRate * 0.5)), c = new OfflineAudioContext(b.numberOfChannels, n, b.sampleRate), s = c.createBufferSource(), a = c.createBiquadFilter(), h = c.createBiquadFilter(); s.buffer = b; a.type = 'highshelf'; a.frequency.value = 1682; a.gain.value = 4; h.type = 'highpass'; h.frequency.value = 38; h.Q.value = -6; s.connect(a).connect(h).connect(c.destination); s.start();
  const o = await c.startRendering(), ks = Array.from({ length: o.numberOfChannels }, (_, i) => o.getChannelData(i)), w = Math.round(b.sampleRate * 0.4), e: number[] = []; for (let i = 0; i + w <= o.length; i += w >> 2) { let q = 0; for (const d of ks) for (let k = i; k < i + w; k++) q += d[k] * d[k]; e.push(q / w); }
  const L = (v: number) => -0.691 + 10 * Math.log10(Math.max(1e-12, v)), mean = (v: number[]) => v.reduce((p, q) => p + q, 0) / v.length, one = e.filter((v) => L(v) > -70), gate = one.length ? L(mean(one)) - 10 : 0;
  let peak = 0, sum = 0, m = 0; for (let i = 0; i < b.numberOfChannels; i++) for (const v of b.getChannelData(i)) { const x = Math.abs(v); if (x > peak) peak = x; sum += v * v; m++; }
  const rms = Math.sqrt(sum / Math.max(1, m)); return { lufs: one.length ? L(mean(one.filter((v) => L(v) > gate))) : -99, peakDb: dB(peak), rmsDb: dB(rms), crestDb: dB(peak) - dB(rms), seconds: b.duration };
}
/** Level every built-in instrument is trimmed to: this phrase, in its sweet range, effects on. */
export const REF_LUFS = -22;
export function refPlan(i: Instrument) {
  const [lo, hi] = i.play.sweet, mid = Math.round((lo + hi) / 2), at = (k: number) => Math.max(i.play.range[0], Math.min(i.play.range[1], mid + k)), q = 480;
  return plan({ bpm: 100, len: 3840 * 2, lanes: [{ id: 'x', name: '', role: 'melody', inst: i, gain: 0.8, pan: 0, notes: ([[0, 0, 2], [2, 4, 1], [3, 7, 1], [4, 5, 3], [7, 4, 1], [8, 2, 2], [10, -1, 2], [12, 0, 4]] as const).map(([t, p, d], k) => ({ id: `r${k}`, t: t * q, d: d * q * 0.95, p: at(p), v: 0.75 })) }] });
}
/** dB to add so this instrument compares fairly with the others (limited, so near-silent sounds are not blown up). */
export async function matchTrim(i: Instrument): Promise<{ trim: number; at: Measure }> { const at = await measure(await render(refPlan({ ...i, trim: 0 }), { rate: 44100 })); return { trim: Math.round(Math.max(-24, Math.min(18, REF_LUFS - at.lufs)) * 10) / 10, at }; }
