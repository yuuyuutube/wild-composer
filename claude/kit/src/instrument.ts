/**
 * WILD INSTRUMENT v0.1 (`.wild-instrument.json`): a playable instrument as plain data, shared by 06, 07 and 08.
 * Contract and compatibility rules: kit/docs/INSTRUMENT-CONTRACT.md.
 *
 *   layers   how the sound is made. Each layer is a `claude-voice/1` recipe (the voice engine every Claude tool has).
 *   fx       what happens to it afterwards, in order. Never part of the "raw" sound.
 *   play     how it is played: range, one voice or many, glide, touch.
 *
 * Note data, arrangement and mix never live here.
 */
import { EXT, type Patch, type PortablePatch } from '@core/domain/types';
import { patchFromTimbre, recipeOf, TIMBRES, timbreById } from '@core/audio/patches';
import { RECIPE_ENGINE, type Layer, type Recipe, type VoiceZone } from '@core/audio/recipe';
import { newId } from '@core/domain/ids';

export const WIF_FORMAT = 'wild-instrument', WIF_VERSION = '0.1.0', WIF_KIND = 'instrument', WIF_EXT = '.wild-instrument.json';
/** The complete instrument travels inside a WMF patch under this key, so it survives a trip through 01–05. */
export const WIF_PATCH_EXT = 'claude.wild-composer.instrument';
/** Bump when the same data would sound different. */
export const FX_ENGINE = 'kit-fx/1';

export interface InstLayer extends VoiceZone {
  id: string; name: string; on: boolean;
  /** One complete voice. `space`, `stack` and `zone` are not used here (room → fx, zones → lo/hi/velLo/velHi). */
  recipe: Recipe;
  /** Linear. */
  gain: number;
  /** −1…1. */
  pan: number;
  /** Semitones (whole) and cents from the written note. */
  semis: number; cents: number;
  /** Seconds after the note starts. */
  delay: number;
}
export type FxKind = 'eq' | 'drive' | 'crush' | 'tape' | 'chorus' | 'flanger' | 'phaser' | 'tremolo' | 'delay' | 'reverb' | 'pan';
/** One of each kind at most. `wet` 0…1; parameters and their ranges are in FX below. */
export interface Fx { kind: FxKind; on: boolean; wet: number; p: Record<string, number> }

export interface FxParam { id: string; name: string; min: number; max: number; def: number; unit?: string; log?: boolean }
export interface FxDef { kind: FxKind; name: string; wet: number; params: FxParam[] }
const P = (id: string, name: string, min: number, max: number, def: number, unit?: string, log?: boolean): FxParam => ({ id, name, min, max, def, ...(unit ? { unit } : {}), ...(log ? { log } : {}) });
/** The usual order from first to last. */
export const FX: FxDef[] = [
  { kind: 'eq', name: '等化', wet: 1, params: [P('low', '低音', -12, 12, 0, 'dB'), P('mid', '中音', -12, 12, 0, 'dB'), P('freq', '中音位置', 200, 5000, 900, 'Hz', true), P('high', '高音', -12, 12, 0, 'dB')] },
  { kind: 'drive', name: '飽和', wet: 0.6, params: [P('amount', '力道', 0, 1, 0.3), P('tone', '亮度', 800, 12000, 6000, 'Hz', true)] },
  { kind: 'crush', name: '位元粉碎', wet: 0.5, params: [P('bits', '位元', 2, 12, 6)] },
  { kind: 'tape', name: '磁帶', wet: 1, params: [P('wow', '慢搖', 0, 1, 0.35), P('flutter', '快顫', 0, 1, 0.2), P('dull', '高音磨損', 1500, 14000, 6500, 'Hz', true)] },
  { kind: 'chorus', name: '合唱', wet: 0.45, params: [P('rate', '速度', 0.05, 4, 0.7, 'Hz', true), P('depth', '深度', 0, 1, 0.45)] },
  { kind: 'flanger', name: '鑲邊', wet: 0.45, params: [P('rate', '速度', 0.03, 2, 0.18, 'Hz', true), P('depth', '深度', 0, 1, 0.6), P('back', '回授', 0, 0.8, 0.45)] },
  { kind: 'phaser', name: '相位', wet: 0.5, params: [P('rate', '速度', 0.03, 4, 0.35, 'Hz', true), P('depth', '深度', 0, 1, 0.6), P('back', '回授', 0, 0.75, 0.3)] },
  { kind: 'tremolo', name: '顫音', wet: 0.6, params: [P('rate', '速度', 0.1, 14, 4.5, 'Hz', true), P('spread', '左右交錯', 0, 1, 0)] },
  { kind: 'delay', name: '延遲', wet: 0.28, params: [P('beats', '間隔', 0.125, 2, 0.75, '拍'), P('back', '重複', 0, 0.75, 0.35), P('tone', '亮度', 500, 9000, 3200, 'Hz', true), P('cross', '左右來回', 0, 1, 0.4)] },
  { kind: 'reverb', name: '空間', wet: 0.22, params: [P('size', '大小', 0.3, 5, 1.8, '秒', true), P('tone', '亮度', 800, 12000, 5200, 'Hz', true), P('pre', '距離', 0, 0.12, 0.012, '秒')] },
  { kind: 'pan', name: '左右位置', wet: 1, params: [P('at', '位置', -1, 1, 0)] },
];
export const fxDef = (k: FxKind) => FX.find((f) => f.kind === k)!;
export const makeFx = (kind: FxKind, p: Record<string, number> = {}, wet?: number): Fx => ({ kind, on: true, wet: wet ?? fxDef(kind).wet, p: { ...Object.fromEntries(fxDef(kind).params.map((x) => [x.id, x.def])), ...p } });

export interface Lineage { how: string; parents: Array<{ id: string; name: string }>; detail?: Record<string, unknown>; at: number }
export interface Instrument {
  format: typeof WIF_FORMAT; version: typeof WIF_VERSION; kind: typeof WIF_KIND;
  id: string; name: string;
  /** Material or instrument family id (06 sound library). */
  family: string;
  engine: { voice: typeof RECIPE_ENGINE; fx: typeof FX_ENGINE };
  layers: InstLayer[];
  fx: Fx[];
  play: {
    voices: 'poly' | 'mono';
    /** 1…16. */
    polyphony: number;
    /** Seconds to slide between connected notes (mono only). */
    glide: number;
    /** Where it can be played, and where it sounds best (MIDI). */
    range: [number, number]; sweet: [number, number];
    /** false = struck sound without a clear pitch. */
    pitched: boolean;
    /** 0 = every touch equally loud, 1 = full range from soft to hard. */
    touch: number;
    /** 0…1 small repeatable differences between notes, from `seed`. */
    human: number; seed: number;
  };
  /** Level trim in dB, so instruments compare at a similar loudness. */
  trim: number;
  /** What it is good at in an arrangement. */
  roles: Array<'lead' | 'harmony' | 'bass' | 'pad' | 'rhythm' | 'answer' | 'deco' | 'fx'>;
  feel: string; use: string; tags: string[];
  /** Your own words. */
  note?: string;
  /** Values of the intuitive controls, or null for one that no longer describes the sound (edited by hand). 06 only. */
  macros?: Record<string, number | null>;
  /** Files needed to play it. Everything built in is synthesised, so this is empty. */
  assets: Array<{ id: string; name: string; license: string; included: boolean }>;
  license: string; author: string;
  lineage: Lineage | null;
  createdAt: number;
  /** Unknown keys from another version are kept. */
  extensions?: Record<string, unknown>;
}

export const DEFAULT_PLAY: Instrument['play'] = { voices: 'poly', polyphony: 10, glide: 0, range: [36, 96], sweet: [48, 84], pitched: true, touch: 0.8, human: 0.15, seed: 1 };
export const layer = (recipe: Recipe, x: Partial<InstLayer> = {}): InstLayer => { const { space: _s, stack: _t, zone: _z, ...r } = recipe; return { id: newId('ly'), name: '主體', on: true, gain: 1, pan: 0, semis: 0, cents: 0, delay: 0, ...x, recipe: r }; };
export function instrument(x: Partial<Omit<Instrument, 'play'>> & { layers: InstLayer[]; play?: Partial<Instrument['play']> }): Instrument {
  return {
    format: WIF_FORMAT, version: WIF_VERSION, kind: WIF_KIND, id: newId('inst'), name: '新的聲音', family: 'electric', engine: { voice: RECIPE_ENGINE, fx: FX_ENGINE },
    fx: [], trim: 0, roles: ['lead'], feel: '', use: '', tags: [], assets: [], license: '自行合成，無外部素材', author: '', lineage: null, createdAt: 0,
    ...x, play: { ...DEFAULT_PLAY, ...x.play },
  };
}
/** A new instrument made from another: new id, old one noted as its parent. The parent is never changed. */
export const child = (of: Instrument, how: string, x: Partial<Instrument> = {}, others: Instrument[] = [], detail?: Record<string, unknown>): Instrument => ({
  ...structuredClone(of), id: newId('inst'), createdAt: Date.now(), ...x,
  lineage: { how, parents: [of, ...others].map((p) => ({ id: p.id, name: p.name })), ...(detail ? { detail } : {}), at: Date.now() },
});

// ── to and from the patches 01–05 play ──

/** A house timbre (01's sound library) as an instrument; its room becomes a reverb you can see and turn off. */
export function fromTimbre(id: string): Instrument | null {
  const t = timbreById(id);
  return t ? fromPatch(patchFromTimbre(t), { id: `core-${id}`, name: t.name, feel: t.feel }) : null;
}
export const CORE_TIMBRES = () => TIMBRES.map((t) => t.id);
/** Any WMF patch as an instrument. One that carries its full instrument gives that back exactly. */
export function fromPatch(p: Patch, x: Partial<Instrument> = {}): Instrument {
  const own = p.extensions?.[WIF_PATCH_EXT];
  if (own) { const r = readInstrument(own); if (r.ok) return { ...r.inst, ...x }; }
  const r = recipeOf(p) ?? portableRecipe(p.portable);
  const parts: Array<[Recipe, Partial<InstLayer>]> = [[r, r.zone ?? {}], ...(r.stack ?? []).map((s, i): [Recipe, Partial<InstLayer>] => [s.recipe, { name: `第 ${i + 2} 層`, gain: s.gain ?? 1, semis: Math.round(s.semis ?? 0), cents: ((s.semis ?? 0) - Math.round(s.semis ?? 0)) * 100, delay: s.delay ?? 0, ...zoneOf(s) }])];
  return instrument({ id: `patch-${p.id}`, name: p.name, layers: parts.map(([q, l], i) => layer(q, { id: `l${i + 1}`, ...l })), fx: r.space ? [makeFx('reverb', { size: 2.4 }, Math.min(0.6, r.space * 0.8))] : [], ...x });
}
const zoneOf = (z: VoiceZone): VoiceZone => ({ ...(z.lo !== undefined ? { lo: z.lo } : {}), ...(z.hi !== undefined ? { hi: z.hi } : {}), ...(z.velLo !== undefined ? { velLo: z.velLo } : {}), ...(z.velHi !== undefined ? { velHi: z.velHi } : {}) });
const portableRecipe = (q: PortablePatch): Recipe => ({ engine: RECIPE_ENGINE, layers: [{ kind: 'partials', partials: q.partials.map((h) => ({ ...h })), gain: 1 }], env: { a: q.attackSec, d: q.decaySec, s: q.sustain, r: q.releaseSec }, gain: q.gain });

export const db = (x: number) => 10 ** (x / 20);
/**
 * The patch 01–05 can play: layers as a stack, the reverb as the shared room, drive on the main voice.
 * `lost` names, in plain words, what those tools will not reproduce.
 */
export function toPatch(i: Instrument, id = `wif-${i.id}`): { patch: Patch; lost: string[] } {
  const on = i.layers.filter((l) => l.on), use = on.length ? on : i.layers.slice(0, 1), lost: string[] = [];
  const rv = i.fx.find((f) => f.kind === 'reverb' && f.on && f.wet > 0), space = rv ? Math.min(0.7, rv.wet * 1.2) : 0, trim = db(i.trim);
  const bake = (l: InstLayer): Recipe => ({ ...structuredClone(l.recipe), gain: l.recipe.gain * l.gain * trim, ...(space ? { space } : {}) });
  const main = bake(use[0]);
  // the first layer is the note itself: put its own transposition on its oscillators only when it has one
  const shifted = use[0].semis || use[0].cents || use[0].delay;
  const stackOf = (l: InstLayer) => ({ recipe: bake(l), semis: l.semis + l.cents / 100, ...(l.delay ? { delay: l.delay } : {}), ...zoneOf(l) });
  const recipe: Recipe = shifted
    ? { ...main, gain: 0, stack: use.map(stackOf) }
    : { ...main, ...(Object.keys(zoneOf(use[0])).length ? { zone: zoneOf(use[0]) } : {}), ...(use.length > 1 ? { stack: use.slice(1).map(stackOf) } : {}) };
  const gone = i.fx.filter((f) => f.on && f.wet > 0 && f.kind !== 'reverb').map((f) => fxDef(f.kind).name);
  if (gone.length) lost.push(`效果：${gone.join('、')}`);
  if (rv) lost.push('空間改用共用的房間，大小與亮度會不同');
  if (use.some((l) => l.pan)) lost.push('每一層的左右位置');
  if (i.play.voices === 'mono') lost.push('單音滑行');
  return { patch: { id, name: i.name.slice(0, 80) || '聲音', portable: portableOf(use[0], trim), extensions: { [EXT]: { recipe }, [WIF_PATCH_EXT]: i } }, lost };
}
/** The simplest description every WMF reader understands: sine partials and one envelope. Amplitudes round down: readers refuse a sum above 1. */
export function portableOf(l: InstLayer, k = 1): PortablePatch {
  const amp = new Map<number, number>(), add = (r: number, a: number) => { if (r > 0 && r <= 64 && a > 0.004) amp.set(r, (amp.get(r) ?? 0) + a); };
  for (const y of l.recipe.layers) {
    if (y.kind === 'partials') y.partials.forEach((p) => add(p.ratio, p.amplitude * y.gain));
    else if (y.kind === 'wave') for (let n = 1; n <= 9; n++) add(n * (y.ratio ?? 1), y.gain * 0.6 * (y.wave === 'sawtooth' ? 1 / n : n % 2 ? (y.wave === 'square' ? 1 / n : 1 / n ** 2) : 0));
    else if (y.kind === 'fm') { add(y.carrier ?? 1, y.gain * 0.8); add((y.carrier ?? 1) + y.ratio, y.gain * Math.min(0.5, y.index * 0.18)); }
  }
  const all = [...amp].sort((a, b) => b[1] - a[1]).slice(0, 12).sort((a, b) => a[0] - b[0]), sum = all.reduce((s, x) => s + x[1], 0) || 1, e = l.recipe.env;
  return { partials: (all.length ? all : [[1, 1] as [number, number]]).map(([ratio, a]) => ({ ratio, amplitude: Math.floor((a / Math.max(1, sum)) * 999) / 1000 })).filter((p) => p.amplitude > 0), attackSec: e.a, decaySec: e.d, sustain: e.s, releaseSec: e.r, gain: Math.min(1, Math.max(0, l.recipe.gain * l.gain * k * 0.7)) };
}

// ── reading files ──

const num = (x: unknown, lo: number, hi: number, d: number) => (typeof x === 'number' && Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d);
const str = (x: unknown, max: number, d = '') => (typeof x === 'string' ? x.slice(0, max) : d);
const opt = <T,>(k: string, v: T | undefined) => (v === undefined ? {} : { [k]: v });
/** Keeps every sound inside what the engine can play safely (resonance, feedback, levels, lengths). Same data in range → same data out. */
export function safeRecipe(r: Recipe): Recipe {
  const lay = (Array.isArray(r.layers) ? r.layers : []).slice(0, 8).flatMap((l): Layer[] => {
    const shape = l.shape && typeof l.shape === 'object' ? { shape: { ...opt('a', l.shape.a === undefined ? undefined : num(l.shape.a, 0, 10, 0)), ...opt('d', l.shape.d === undefined ? undefined : num(l.shape.d, 0, 20, 0)), ...opt('s', l.shape.s === undefined ? undefined : num(l.shape.s, 0, 4, 1)) } } : {};
    const det = l.kind === 'partials' || l.kind === 'wave' ? opt('detune', l.detune === undefined ? undefined : num(l.detune, -1200, 1200, 0)) : {};
    switch (l.kind) {
      case 'partials': return Array.isArray(l.partials) && l.partials.length ? [{ kind: 'partials', partials: l.partials.slice(0, 32).map((p) => ({ ratio: num(p.ratio, 0.05, 64, 1), amplitude: num(p.amplitude, 0, 2, 0), ...opt('decay', p.decay === undefined ? undefined : num(p.decay, 0.005, 30, 1)) })), gain: num(l.gain, 0, 4, 0.5), ...det, ...shape }] : [];
      case 'wave': return ['sawtooth', 'square', 'triangle'].includes(l.wave) ? [{ kind: 'wave', wave: l.wave, gain: num(l.gain, 0, 4, 0.3), ...opt('ratio', l.ratio === undefined ? undefined : num(l.ratio, 0.05, 32, 1)), ...det, ...shape }] : [];
      case 'fm': return [{ kind: 'fm', ratio: num(l.ratio, 0.05, 32, 1), index: num(l.index, 0, 20, 1), gain: num(l.gain, 0, 4, 0.3), ...opt('indexSustain', l.indexSustain === undefined ? undefined : num(l.indexSustain, 0, 2, 0.3)), ...opt('indexDecay', l.indexDecay === undefined ? undefined : num(l.indexDecay, 0.005, 20, 0.5)), ...opt('carrier', l.carrier === undefined ? undefined : num(l.carrier, 0.05, 32, 1)), ...shape }];
      case 'noise': return [{ kind: 'noise', filter: ['bandpass', 'highpass', 'lowpass'].includes(l.filter) ? l.filter : 'bandpass', freqRatio: num(l.freqRatio, 0.05, 64, 1), q: num(l.q, 0.05, 40, 1), gain: num(l.gain, 0, 12, 0.1), ...opt('decay', l.decay === undefined ? undefined : num(l.decay, 0.004, 20, 0.1)), ...opt('floor', l.floor === undefined ? undefined : num(l.floor, 0, 1, 0)), ...shape }];
      default: return [];
    }
  });
  const e = r.env ?? { a: 0.01, d: 0.5, s: 0.5, r: 0.3 }, f = r.filter;
  return {
    engine: RECIPE_ENGINE, layers: lay.length ? lay : [{ kind: 'partials', partials: [{ ratio: 1, amplitude: 1 }], gain: 0.6 }],
    env: { a: num(e.a, 0, 10, 0.01), d: num(e.d, 0.002, 20, 0.5), s: num(e.s, 0, 1, 0.5), r: num(e.r, 0.004, 12, 0.3) },
    ...(f ? { filter: { type: ['lowpass', 'bandpass', 'highpass'].includes(f.type) ? f.type : 'lowpass', base: num(f.base, 0.05, 64, 6), q: num(f.q, 0.0001, 18, 0.7), ...opt('env', f.env === undefined ? undefined : num(f.env, -0.95, 24, 0)), ...opt('envDecay', f.envDecay === undefined ? undefined : num(f.envDecay, 0.005, 20, 0.3)), ...opt('keytrack', f.keytrack === undefined ? undefined : num(f.keytrack, 0, 1.5, 1)) } } : {}),
    ...(r.pitchEnv ? { pitchEnv: { semis: num(r.pitchEnv.semis, -36, 36, 0), decay: num(r.pitchEnv.decay, 0.005, 8, 0.05) } } : {}),
    ...(r.vibrato ? { vibrato: { rate: num(r.vibrato.rate, 0.02, 14, 5), depth: num(r.vibrato.depth, 0, 400, 8), delay: num(r.vibrato.delay, 0, 8, 0.3) } } : {}),
    ...(r.tremolo ? { tremolo: { rate: num(r.tremolo.rate, 0.02, 20, 4), depth: num(r.tremolo.depth, 0, 1, 0.3), ...opt('delay', r.tremolo.delay === undefined ? undefined : num(r.tremolo.delay, 0, 8, 0)) } } : {}),
    ...(r.filterLfo ? { filterLfo: { rate: num(r.filterLfo.rate, 0.02, 14, 1), depth: num(r.filterLfo.depth, 0, 4800, 400), ...opt('delay', r.filterLfo.delay === undefined ? undefined : num(r.filterLfo.delay, 0, 8, 0)) } } : {}),
    ...(r.body ? { body: r.body.slice(0, 6).map((b) => ({ hz: num(b.hz, 40, 14000, 500), q: num(b.q, 0.2, 24, 2), db: num(b.db, -24, 18, 3) })) } : {}),
    ...opt('drive', r.drive === undefined ? undefined : num(r.drive, 0, 2, 0)), ...opt('velToBright', r.velToBright === undefined ? undefined : num(r.velToBright, 0, 1, 0.5)), ...opt('keyDecay', r.keyDecay === undefined ? undefined : num(r.keyDecay, 0, 2, 0)), ...opt('gm', r.gm === undefined ? undefined : Math.round(num(r.gm, 0, 127, 0))),
    gain: num(r.gain, 0, 4, 0.5),
  };
}
export function safeInstrument(i: Instrument): Instrument {
  const seen = new Set<string>(), rg = (x: unknown, d: [number, number]): [number, number] => { const a = Array.isArray(x) ? x : d, lo = Math.round(num(a[0], 0, 127, d[0])), hi = Math.round(num(a[1], 0, 127, d[1])); return lo <= hi ? [lo, hi] : [hi, lo]; }, p = i.play ?? DEFAULT_PLAY;
  return {
    ...i, name: str(i.name, 60) || '沒有名字的聲音', family: str(i.family, 40, 'electric'),
    layers: i.layers.slice(0, 4).map((l, k) => ({ id: str(l.id, 60) || `l${k + 1}`, name: str(l.name, 40, `第 ${k + 1} 層`), on: l.on !== false, recipe: safeRecipe(l.recipe), gain: num(l.gain, 0, 2, 1), pan: num(l.pan, -1, 1, 0), semis: Math.round(num(l.semis, -36, 36, 0)), cents: num(l.cents, -100, 100, 0), delay: num(l.delay, 0, 2, 0), ...zoneOf(l) })),
    fx: (Array.isArray(i.fx) ? i.fx : []).filter((f) => FX.some((d) => d.kind === f.kind) && !seen.has(f.kind) && !!seen.add(f.kind)).map((f) => ({ kind: f.kind, on: f.on !== false, wet: num(f.wet, 0, 1, fxDef(f.kind).wet), p: Object.fromEntries(fxDef(f.kind).params.map((q) => [q.id, num(f.p?.[q.id], q.min, q.max, q.def)])) })),
    play: { voices: p.voices === 'mono' ? 'mono' : 'poly', polyphony: Math.round(num(p.polyphony, 1, 16, 10)), glide: num(p.glide, 0, 2, 0), range: rg(p.range, [36, 96]), sweet: rg(p.sweet, [48, 84]), pitched: p.pitched !== false, touch: num(p.touch, 0, 1, 0.8), human: num(p.human, 0, 1, 0), seed: Math.round(num(p.seed, 0, 2 ** 31, 1)) },
    trim: num(i.trim, -36, 24, 0), roles: Array.isArray(i.roles) ? i.roles : ['lead'], tags: Array.isArray(i.tags) ? i.tags.map((t) => str(t, 30)).slice(0, 20) : [], assets: Array.isArray(i.assets) ? i.assets : [],
  };
}
export type ReadResult = { ok: true; inst: Instrument; warnings: string[] } | { ok: false; error: string };
export function readInstrument(input: unknown): ReadResult {
  let x = input;
  if (typeof x === 'string') { if (x.length > 2_000_000) return { ok: false, error: '檔案太大' }; try { x = JSON.parse(x); } catch { return { ok: false, error: '不是完整的檔案，可能已經損毀' }; } }
  const d = x as Partial<Instrument> | null;
  if (!d || typeof d !== 'object' || d.format !== WIF_FORMAT) return { ok: false, error: '這不是樂器檔' };
  const v = /^(\d+)\.(\d+)\./.exec(String(d.version));
  if (!v || v[1] !== '0') return { ok: false, error: `這個樂器檔的版本是 ${String(d.version)}，這裡只讀得懂 0.x` };
  if (!Array.isArray(d.layers) || !d.layers.length || d.layers.some((l) => !l?.recipe || typeof l.recipe !== 'object')) return { ok: false, error: '樂器檔裡沒有聲音資料' };
  const w: string[] = [];
  if (Number(v[2]) > 1) w.push('這個樂器檔來自比較新的版本，看不懂的部分會原樣保留');
  if (d.layers.some((l) => l.recipe.engine !== RECIPE_ENGINE)) return { ok: false, error: '這件樂器需要的聲音引擎這裡沒有' };
  if (d.engine?.fx && d.engine.fx !== FX_ENGINE) w.push('效果器的版本不同，聽起來可能有一點差別');
  const miss = (d.assets ?? []).filter((a) => !a.included);
  if (miss.length) w.push(`缺少素材：${miss.map((a) => a.name).join('、')}`);
  const base = instrument({ layers: d.layers });
  const inst = safeInstrument({ ...base, ...d, id: str(d.id, 80) || base.id, format: WIF_FORMAT, version: WIF_VERSION, kind: WIF_KIND, engine: { voice: RECIPE_ENGINE, fx: FX_ENGINE }, play: { ...DEFAULT_PLAY, ...d.play }, feel: str(d.feel, 400), use: str(d.use, 400), license: str(d.license, 300), author: str(d.author, 100), lineage: d.lineage ?? null, createdAt: num(d.createdAt, 0, 9e15, 0) } as Instrument);
  return { ok: true, inst, warnings: w };
}
export const writeInstrument = (i: Instrument) => `${JSON.stringify(i, null, 1)}\n`;
