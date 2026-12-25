/**
 * Sixteen harmonics to carve by hand. A sound may have several pitched sources (detuned copies, waves, separate partials):
 * the bars show their sum, and moving a bar scales that harmonic in every source, so detuning and separate fading survive.
 * What does not sit on a whole-number harmonic is never touched; `inharmonicOf` says what that is.
 */
import { pitchToHz } from '@core/domain/music';
import type { Layer, RichPartial } from '@core/audio/recipe';
import type { InstLayer, Instrument } from '@kit/instrument';
import { BAND_HZ, instSlice, waveHarmonic } from './acoustics';
import { SR } from './filter';
import type { Bars } from './types';

export const BARS = 16;
/** Bars are shown on a fixed scale, so pulling the tallest one down does not push the others up. */
const SCALE_EXT = 'claude.sound-sculpture.bars';
const nOf = (ratio: number) => { const n = Math.round(ratio); return n >= 1 && Math.abs(ratio - n) <= 0.035 * Math.min(2, Math.sqrt(n)) ? n : 0; };
const pick = (i: Instrument, id: string): InstLayer => i.layers.find((l) => l.id === id) ?? i.layers[0];
/** Any harmonic source as separate partials (waves up to the 32nd); null for FM and noise. */
function split(l: Layer): RichPartial[] | null {
  if (l.kind === 'partials') return l.partials; if (l.kind !== 'wave') return null; const k = l.ratio ?? 1;
  return Array.from({ length: 32 }, (_, i) => i + 1).filter((n) => n * k <= 64 && waveHarmonic(l.wave, n)).slice(0, 32).map((n) => ({ ratio: n * k, amplitude: Math.abs(waveHarmonic(l.wave, n)) }));
}
const raw = (l: InstLayer) => { const p = new Array<number>(BARS).fill(0), d = new Array<number>(BARS).fill(0); for (const s of l.recipe.layers) for (const x of split(s) ?? []) { const n = nOf(x.ratio), a = (x.amplitude * s.gain) ** 2; if (n && n <= BARS) { p[n - 1] += a; d[n - 1] += a * (x.decay ?? 0); } } return { amp: p.map(Math.sqrt), decay: d.map((x, k) => (p[k] ? x / p[k] : 0)) }; };
export function barsOf(i: Instrument, layerId: string): Bars {
  const l = pick(i, layerId), r = raw(l), top = Math.max(...r.amp), had = (i.extensions?.[SCALE_EXT] as Record<string, number> | undefined)?.[l.id], s = had && top / had <= 1.0001 ? had : top || 1;
  return { amp: r.amp.map((a) => Math.min(1, a / s)), ...(r.decay.some((x) => x > 0) ? { decay: r.decay } : {}) };
}
const rmsOf = (a: number[]) => Math.sqrt(a.reduce((s, x) => s + x * x, 0) / 2);
/**
 * Write the bars back. Energy stays about where it was (so a full spectrum is not suddenly louder than a pure tone) and the
 * summed wave stays under full scale. Use `sameLevel` afterwards for a match by ear-weighted loudness.
 */
export function withBars(i: Instrument, layerId: string, bars: Bars): Instrument {
  const l = pick(i, layerId), old = raw(l), want = Array.from({ length: BARS }, (_, k) => Math.min(1, Math.max(0, Number.isFinite(bars.amp[k]) ? bars.amp[k] : 0))), was = rmsOf(old.amp), sum = rmsOf(want), pk = peakOf(want);
  const s = sum > 1e-6 ? Math.min((was > 0.02 ? was : 0.3) / sum, 1.6 / Math.max(1e-6, pk), 2) : 1, oldTail = old.amp.slice(12).reduce((a, b) => a + b, 0), tail = oldTail > 1e-6 ? (want.slice(12).reduce((a, b) => a + b, 0) * s) / oldTail : 1;
  const missing = new Set(want.flatMap((a, k) => (a > 0 && old.amp[k] < 1e-7 ? [k] : []))), dec = (n: number) => bars.decay?.[n - 1], fade = (x: RichPartial, n: number): RichPartial => { const d = dec(n); if (d === undefined) return x; const { decay: _d, ...y } = x; return d > 0 ? { ...y, decay: Math.min(30, Math.max(0.01, d)) } : y; };
  let main = -1, best = -1; l.recipe.layers.forEach((x, k) => { const p = split(x)?.some((q) => nOf(q.ratio)) ? x.gain : -1; if (p > best) { best = p; main = k; } });
  const layers = l.recipe.layers.map((x, k): Layer => {
    const ps = split(x); if (!ps || !ps.some((q) => nOf(q.ratio))) return x;
    const next = ps.map((p) => { const n = nOf(p.ratio); if (!n) return p; return n > BARS ? { ...p, amplitude: p.amplitude * Math.min(4, tail) } : fade({ ...p, amplitude: old.amp[n - 1] > 1e-7 ? (p.amplitude * want[n - 1] * s) / old.amp[n - 1] : p.amplitude }, n); });
    if (k === main) for (const m of missing) next.push(fade({ ratio: m + 1, amplitude: (want[m] * s) / Math.max(1e-4, x.gain) }, m + 1));
    const top = Math.max(1, ...next.map((p) => p.amplitude / 2)), keep = next.filter((p) => p.amplitude > 1e-6).sort((a, b) => b.amplitude - a.amplitude).slice(0, 32).sort((a, b) => a.ratio - b.ratio).map((p) => ({ ...p, amplitude: p.amplitude / top }));
    return { kind: 'partials', partials: keep.length ? keep : [{ ratio: 1, amplitude: 0 }], gain: Math.min(4, x.gain * top), ...((x.kind === 'partials' || x.kind === 'wave') && x.detune !== undefined ? { detune: x.detune } : {}), ...(x.shape ? { shape: x.shape } : {}) };
  });
  if (main < 0 && missing.size) layers.unshift({ kind: 'partials', partials: [...missing].map((m) => fade({ ratio: m + 1, amplitude: want[m] * s }, m + 1)), gain: 1 });
  const scales = { ...(i.extensions?.[SCALE_EXT] as Record<string, number> | undefined), [l.id]: s };
  return { ...i, layers: i.layers.map((x) => (x.id === l.id ? { ...x, recipe: { ...x.recipe, layers } } : x)), extensions: { ...i.extensions, [SCALE_EXT]: scales } };
}
export interface Rest { /** Partials between the harmonics: [times the note, amplitude]. */ partials: Array<{ ratio: number; amplitude: number }>; fm: number; noise: number; text: string }
/** What the sixteen bars do not show and editing them leaves alone. `text` is empty when there is nothing. */
export function inharmonicOf(i: Instrument, layerId: string): Rest {
  const l = pick(i, layerId), partials = l.recipe.layers.flatMap((s) => (s.kind === 'partials' ? s.partials.filter((p) => !nOf(p.ratio) && p.amplitude * s.gain > 1e-4).map((p) => ({ ratio: p.ratio, amplitude: p.amplitude * s.gain })) : [])), fm = l.recipe.layers.filter((s) => s.kind === 'fm').length, noise = l.recipe.layers.filter((s) => s.kind === 'noise').length;
  const parts = [partials.length ? `${partials.length} 根不在整數倍上的泛音` : '', fm ? '頻率調變產生的泛音' : '', noise ? '雜訊' : ''].filter(Boolean); return { partials, fm, noise, text: parts.length ? `這個聲音還有${parts.join('、')}，不在這 16 根裡，改泛音時會原樣留著。` : '' };
}

/** One period of the wave these bars add up to, scaled so its peak is 1 at most. Every harmonic starts at zero, as in the engine. */
export function waveOf(bars: Bars, n = 256): number[] { const o = sumOf(bars.amp, n), pk = Math.max(1e-9, ...o.map(Math.abs)), k = pk > 1 ? 1 / pk : 1; return o.map((x) => x * k); }
const sumOf = (amp: number[], n: number) => Array.from({ length: n }, (_, k) => amp.reduce((s, a, h) => s + a * Math.sin((2 * Math.PI * (h + 1) * k) / n), 0));
/** Highest point of the summed wave: how much headroom it needs. */
export const peakOf = (amp: number[]) => Math.max(0, ...sumOf(amp, 256).map(Math.abs));

export interface Spectrum { /** Calculated from the sound's data, not measured. */ lines: Array<{ hz: number; db: number }>; floor: Array<{ hz: number; db: number }> }
/**
 * The calculated spectrum `sec` seconds into a held note, filter, body and colouring effects included. 0 dB = the strongest line or band.
 * With saturation everything is in `floor`: new frequencies appear between the old ones.
 */
export function spectrumOf(i: Instrument, pitch: number, o: { sec?: number; vel?: number } = {}): Spectrum {
  const s = instSlice(i, pitch, o.vel ?? 0.75, o.sec ?? 0.15, 60), at = new Map<number, number>(); for (const t of s.tones) { const k = Math.round(t.f * 2) / 2; at.set(k, (at.get(k) ?? 0) + (t.re * t.re + t.im * t.im) / 2); }
  const top = Math.max(1e-14, ...at.values(), ...s.noise), db = (p: number) => 10 * Math.log10(Math.max(1e-12, p / top)); return { lines: [...at].map(([hz, p]) => ({ hz, db: db(p) })).filter((x) => x.db > -80).sort((a, b) => a.hz - b.hz), floor: BAND_HZ.map((hz, k) => ({ hz, db: Math.max(-90, db(s.noise[k])) })) };
}
export interface Alias { /** Highest harmonic that can sound at this note, of those the sound has. */ highest: number; dropped: number; /** FM or saturation can make frequencies past the limit that fold back down. */ folds: boolean; text: string }
/** What happens near the top: harmonics past half the sample rate cannot exist, so the engine leaves them out instead of letting them fold back as wrong notes. */
export function aliasOf(i: Instrument, pitch: number, sr = SR): Alias {
  let highest = 0, dropped = 0, folds = false; const nyq = sr / 2;
  for (const l of i.layers) { if (!l.on) continue; const hz = pitchToHz(pitch + l.semis + l.cents / 100); for (const s of l.recipe.layers) { for (const p of split(s) ?? []) { if (p.amplitude < 1e-4) continue; if (hz * p.ratio < nyq) highest = Math.max(highest, Math.round(p.ratio)); else dropped++; } if (s.kind === 'fm' && hz * ((s.carrier ?? 1) + s.ratio * (s.index + 2)) > nyq) folds = true; } if ((l.recipe.drive ?? 0) > 0.3 && hz * 5 > nyq) folds = true; }
  return { highest, dropped, folds, text: [dropped ? `這個音太高，最上面 ${dropped} 根泛音超過 ${Math.round(nyq / 1000)} kHz，直接不發聲，免得折回來變成錯的音。` : '', folds ? '這麼高的音加上調變或飽和，可能有少量頻率折回來，聽起來會有點沙。' : ''].join('') };
}

const f = (n: number, g: (h: number) => number) => { const a = Array.from({ length: BARS }, (_, k) => (k < n ? g(k + 1) : 0)), m = Math.max(...a); return a.map((x) => Math.round((x / m) * 1000) / 1000); };
/** Resonances of a voice at a middle note (200 Hz). Real ones stay put when the note changes, bars move along: right around that note, stranger further away. */
const vowel = (fs: Array<[hz: number, width: number, amp: number]>) => f(16, (h) => (1 / h ** 0.6) * fs.reduce((s, [c, w, a]) => s + a / (1 + ((h * 200 - c) / w) ** 2), 0.012));
export const SHAPES: Array<{ id: string; name: string; about: string; bars: Bars }> = [
  { id: 'pure', name: '純音', about: '只有基音，像音叉。', bars: { amp: f(1, () => 1) } },
  { id: 'saw', name: '鋸齒', about: '每根都有，越高越小：第 n 根是 1/n。亮，有顆粒。', bars: { amp: f(16, (h) => 1 / h) } },
  { id: 'square', name: '方波', about: '只有單數根，第 n 根是 1/n。中間空空的，像老遊戲機。', bars: { amp: f(16, (h) => (h % 2 ? 1 / h : 0)) } },
  { id: 'triangle', name: '三角', about: '只有單數根，而且縮得很快：第 n 根是 1/n²。圓。', bars: { amp: f(16, (h) => (h % 2 ? 1 / h ** 2 : 0)) } },
  { id: 'odd', name: '只有單數', about: '單數根差不多大聲，雙數根全空。鼻音很重。', bars: { amp: f(16, (h) => (h % 2 ? 1 / h ** 0.35 : 0)) } },
  { id: 'octaves', name: '只有八度', about: '第 1、2、4、8、16 根，像好幾個八度一起彈。', bars: { amp: f(16, (h) => (Number.isInteger(Math.log2(h)) ? 1 / h ** 0.4 : 0)) } },
  { id: 'bell', name: '像鐘', about: '稀疏、高低不平，上面的先消失。真的鐘泛音不在整數倍上，這裡只是接近。', bars: { amp: [0.7, 0.25, 0.9, 0, 0.55, 0, 0, 0.45, 0, 0, 0.3, 0, 0, 0.2, 0, 0], decay: [3, 2.4, 1.8, 0, 1.2, 0, 0, 0.8, 0, 0, 0.5, 0, 0, 0.35, 0, 0] } },
  { id: 'a', name: '母音「啊」', about: '第 4 到第 6 根特別大，是張開嘴的共鳴。在 G3 附近最像。', bars: { amp: vowel([[850, 130, 1], [1200, 150, 0.7], [2700, 250, 0.2]]) } },
  { id: 'i', name: '母音「衣」', about: '最低的一兩根，加上很高的一群。在 G3 附近最像。', bars: { amp: vowel([[290, 90, 1], [2300, 220, 0.55], [3000, 260, 0.45]]) } },
  { id: 'u', name: '母音「嗚」', about: '幾乎只有最低的幾根，嘴巴圓起來。在 G3 附近最像。', bars: { amp: vowel([[310, 90, 1], [720, 110, 0.4], [2300, 200, 0.03]]) } },
  { id: 'hollow', name: '空心', about: '沒有基音，耳朵還是會自己補上它。', bars: { amp: f(16, (h) => (h === 1 ? 0 : 1 / h ** 0.8)) } },
  { id: 'empty', name: '全空', about: '全部歸零，從頭畫起。', bars: { amp: new Array<number>(BARS).fill(0) } },
];
