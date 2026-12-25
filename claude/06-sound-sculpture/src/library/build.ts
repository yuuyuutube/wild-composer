/** Small words for writing sounds down. Everything here returns plain data; nothing touches audio. */
import { instrument, layer, type Fx, type FxKind, type InstLayer, type Instrument } from '@kit/instrument';
import { RECIPE_ENGINE, type Layer, type LayerShape, type Recipe } from '@core/audio/recipe';
import type { Specimen } from '../model/types';
import { SOUND_IDS, type SoundId } from './ids';
import { TRIMS } from './trims';

/** [frequency ratio, amplitude, seconds to fall by 26 dB]. */
export type Mode = [ratio: number, amp: number, decay?: number];
const r4 = (x: number) => Math.round(x * 1e4) / 1e4;
/** Partials that each die on their own (one oscillator per row). */
export const modes = (rows: Mode[], gain = 1, x: { detune?: number; shape?: LayerShape } = {}): Layer => ({ kind: 'partials', partials: rows.map(([ratio, amplitude, decay]) => ({ ratio: r4(ratio), amplitude: r4(amplitude), ...(decay ? { decay: r4(decay) } : {}) })), gain, ...x });
/** A fixed harmonic series, bar k = harmonic k+1 (one oscillator in all). */
export const harm = (amps: number[], gain = 1, x: { detune?: number; shape?: LayerShape } = {}): Layer => ({ kind: 'partials', partials: amps.flatMap((amplitude, k) => (amplitude ? [{ ratio: k + 1, amplitude }] : [])), gain, ...x });
export const wave = (w: 'sawtooth' | 'square' | 'triangle', gain: number, x: { ratio?: number; detune?: number; shape?: LayerShape } = {}): Layer => ({ kind: 'wave', wave: w, gain, ...x });
/** `carrier` / `ratio` must never be a whole number: such a pair puts energy at 0 Hz (a push of the loudspeaker, not a tone). */
export const fm = (carrier: number, ratio: number, index: number, gain: number, x: { hold?: number; decay?: number; shape?: LayerShape } = {}): Layer => ({ kind: 'fm', carrier, ratio, index, gain, indexSustain: x.hold ?? 0, indexDecay: x.decay ?? 0.3, ...(x.shape ? { shape: x.shape } : {}) });
export const noise = (filter: 'bandpass' | 'highpass' | 'lowpass', freqRatio: number, q: number, gain: number, x: { decay?: number; floor?: number; shape?: LayerShape } = {}): Layer => ({ kind: 'noise', filter, freqRatio, q, gain, ...x });
export const voice = (layers: Layer[], [a, d, s, r]: [number, number, number, number], x: Partial<Omit<Recipe, 'layers' | 'env' | 'engine'>> = {}): Recipe => ({ engine: RECIPE_ENGINE, layers, env: { a, d, s, r }, gain: 0.25, ...x });

/**
 * A string set going at one point, as its separate modes:
 * amplitude sin(nπ·at)/n^tilt (a mode with a node at that point stays silent), stiffness n·√(1+B·n²), losses growing with n².
 */
export function string(o: { n: number; at: number; tilt?: number; B?: number; t: number; loss: number; from?: number; /** Second point that listens (a pickup). */ ear?: number }): Mode[] {
  const rows: Mode[] = [];
  for (let n = 1; n <= o.n; n++) rows.push([n * Math.sqrt((1 + (o.B ?? 0) * n * n) / (1 + (o.B ?? 0))), Math.abs(Math.sin(n * Math.PI * o.at) * (o.ear ? Math.sin(n * Math.PI * o.ear) : 1)) / n ** (o.tilt ?? 1), o.t / (1 + o.loss * (n * n - 1))]);
  const top = Math.max(...rows.map((r) => r[1]));
  return rows.map(([f, a, d]): Mode => [f, a / top, d]).filter(([f, a]) => a > 0.012 && f >= (o.from ?? 0));
}

type Part = [name: string, recipe: Recipe, x?: Partial<Omit<InstLayer, 'id' | 'name' | 'recipe'>>];
export interface Draft {
  made: string; feel: string; use: string; tags: string[]; roles: Instrument['roles']; knobs: string[];
  demo: [Specimen['demo']['phrase'], number];
  parts: Part[]; fx?: Array<[FxKind, number, Record<string, number>]>; play: Partial<Instrument['play']> & Pick<Instrument['play'], 'range' | 'sweet'>;
}
export type Shelf = Partial<Record<SoundId, Draft>>;
export function specimen(id: SoundId, d: Draft, fx: (k: FxKind, p: Record<string, number>, wet: number) => Fx): Specimen {
  const nth = SOUND_IDS.findIndex((x) => x[0] === id), [, family, name] = SOUND_IDS[nth];
  return {
    id, family, made: d.made, knobs: d.knobs, demo: { phrase: d.demo[0], pitch: d.demo[1] },
    inst: instrument({
      id, name, family, feel: d.feel, use: d.use, tags: d.tags, roles: d.roles, trim: TRIMS[id] ?? 0, author: 'WILD COMPOSER 內建',
      layers: d.parts.map(([n, recipe, x], k) => layer(recipe, { id: `l${k + 1}`, name: n, ...x })),
      fx: (d.fx ?? []).map(([k, wet, p]) => fx(k, p, wet)),
      play: { touch: 0.9, human: 0.2, seed: 100 + nth, ...d.play },
    }),
  };
}
