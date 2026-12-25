/**
 * Eleven intuitive controls. −1 = the left word, 0 = the sound as it was, +1 = the right word.
 *
 * The sound is always worked out from the starting point plus where the controls stand, never from the last result, so
 * dragging back and forth changes nothing in the end. The starting point travels in `inst.extensions[MACRO_EXT]`.
 * A professional value edited by hand is taken into the starting point: the control that owns that value then reads null
 * (custom), the others keep their number and stay exactly reversible from there.
 */
import { pitchToHz } from '@core/domain/music';
import type { Layer, Recipe } from '@core/audio/recipe';
import { makeFx, safeInstrument, type Fx, type FxKind, type InstLayer, type Instrument } from '@kit/instrument';
import { distance, levelGuess, printOf, steady } from './acoustics';
import { copyGene, GENE_IDS, geneKey } from './genes';
import { describe, paramsOf } from './params';
import type { Change, GeneId, MacroDef, MacroId, MacroValues } from './types';

export { describe, visible } from './params';
export const MACRO_EXT = 'claude.sound-sculpture.macros';
export const MACROS: MacroDef[] = [
  { id: 'soft', name: '柔硬', lo: '柔軟', hi: '堅硬', how: '起音多快、撞擊的瞬間多大、一開始亮多少。' },
  { id: 'warm', name: '暖冷', lo: '溫暖', hi: '冰冷', how: '中低頻和高頻的共鳴，一邊多一邊少。' },
  { id: 'smooth', name: '光滑粗糙', lo: '光滑', hi: '粗糙', how: '持續的雜訊，還有和音高不合、會互相打架的泛音。' },
  { id: 'thick', name: '透明濃厚', lo: '透明', hi: '濃厚', how: '疊了幾份聲源、彼此差幾音分、上面有多少泛音。' },
  { id: 'bright', name: '黯亮', lo: '黯淡', hi: '明亮', how: '濾波器的切點，還有高的泛音比低的弱多少。' },
  { id: 'long', name: '短長', lo: '短促', hi: '綿長', how: '衰減、持續音量、放開後的尾音，以及每根泛音自己的長度。' },
  { id: 'move', name: '靜流動', lo: '靜止', hi: '流動', how: '濾波器慢慢開合、合唱的量：同一個音自己會變。' },
  { id: 'sway', name: '穩搖曳', lo: '穩定', hi: '搖曳', how: '抖音（音高）和音量起伏的深度。' },
  { id: 'weight', name: '輕重', lo: '輕盈', hi: '厚重', how: '基音底下的低頻：低八度的一根，和最低那段的共鳴。' },
  { id: 'pure', name: '純淨破碎', lo: '純淨', hi: '破碎', how: '飽和、位元粉碎和頻率調變的深度。' },
  { id: 'far', name: '遠近', lo: '靠近', hi: '遙遠', how: '房間的量、大小和暗度。這是空間，不是音色本身。' },
];
export const MACRO_IDS = MACROS.map((m) => m.id);
type Nums = Record<MacroId, number>;
interface Sound { layers: InstLayer[]; fx: Fx[]; trim: number; play: Instrument['play'] }
/** `from`: control positions already contained in the base of that gene. `held`: positions a locked gene stayed at. */
interface State { v: 1; base: Sound; at: Nums; from: Partial<Record<GeneId, Nums>>; held: Partial<Record<GeneId, Nums>>; /** The trim that was written last: a different one means it was set by hand. */ out: number }
const zero = (): Nums => Object.fromEntries(MACRO_IDS.map((m) => [m, 0])) as Nums;
const soundOf = (i: Instrument): Sound => structuredClone({ layers: i.layers, fx: i.fx, trim: i.trim, play: i.play });

// ── the working copy the controls write on ──

type Curve = (v: number) => number;
/** How far this control pushes in one gene: 0 = not at all. */
type Push = (g: GeneId, c: Curve) => number;
interface Work { l: InstLayer; r: Recipe; /** The voice that carries the note: added partials go only here. */ main: boolean; f0: number; /** Loudness of the strongest pitched source: added parts are measured against it. */ ref: number; /** Its own fading, so added parts fade with it. */ fade?: number; add: Layer & { kind: 'partials' } }
const up = (v: number) => Math.max(0, v), dn = (v: number) => Math.min(0, v), clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const inharmonic = (r: number) => r < 0.97 || Math.abs(r - Math.round(r)) > 0.03;
const tonal = (l: Layer) => l.kind !== 'noise', isHit = (l: Layer) => l.kind === 'noise' && !!l.decay && l.decay <= 0.15 && (l.floor ?? 0) < 0.05;
const sizeOf = (l: Layer) => (l.kind === 'partials' ? Math.max(0, ...l.partials.map((p) => p.amplitude)) * l.gain : l.kind === 'noise' ? 0 : l.gain);
/** Add to one partial of the added set; taking away also reaches one that an earlier step already made part of the sound. */
function extra(w: Work, ratio: number, amt: number) {
  if (!amt || !w.main) return; const a = amt * w.ref, near = (l: Layer) => (l.kind === 'partials' ? l.partials.find((p) => Math.abs(p.ratio - ratio) < 1e-9) : undefined);
  if (amt < 0) { for (const l of [w.add, ...w.r.layers.slice().reverse()]) { const p = near(l); if (p && l.kind === 'partials' && l.gain > 0) { p.amplitude = Math.max(0, p.amplitude + a / l.gain); return; } } return; }
  const p = near(w.add); if (p) p.amplitude += a; else w.add.partials.push({ ratio, amplitude: a, ...(w.fade ? { decay: w.fade } : {}) });
}
function body(w: Work, hz: number, q: number, db: number) { if (Math.abs(db) < 1e-9) return; const b = (w.r.body ??= []), at = b.find((x) => Math.abs(x.hz - hz) < 1e-6 && x.q === q); if (at) at.db += db; else if (b.length < 6) b.push({ hz, q, db }); }
function fx(o: Sound, k: FxKind): Fx { let f = o.fx.find((x) => x.kind === k); if (!f) { f = { ...makeFx(k), wet: 0 }; const order: FxKind[] = ['eq', 'drive', 'crush', 'tape', 'chorus', 'flanger', 'phaser', 'tremolo', 'delay', 'reverb', 'pan'], at = o.fx.findIndex((x) => order.indexOf(x.kind) > order.indexOf(k)); if (at < 0) o.fx.push(f); else o.fx.splice(at, 0, f); } else if (!f.on) { f.on = true; f.wet = 0; } return f; }

const DO: Record<MacroId, (o: Sound, ws: Work[], p: Push) => void> = {
  soft(_, ws, p) {
    const a = p('envelope', (v) => -3.5 * up(v) - 2.4 * dn(v)), late = p('envelope', (v) => 0.05 * dn(v) ** 2), hit = p('grain', (v) => 2.2 * v), knock = p('grain', (v) => 4.5 * up(v)), open = p('filter', (v) => 1.5 * v), tine = p('harmonics', (v) => 1.6 * v);
    for (const { r, ref, main } of ws) {
      r.env.a = Math.max(0.001, r.env.a * 2 ** a + late);
      for (const l of r.layers) { if (isHit(l)) l.gain *= 2 ** hit; if (l.kind === 'partials') for (const q of l.partials) if (q.decay && q.decay < 0.2 && q.ratio > 2) q.amplitude *= 2 ** tine; }
      if (knock > 0 && main && r.layers.length < 8) r.layers.push({ kind: 'noise', filter: 'bandpass', freqRatio: 6, q: 0.8, gain: knock * Math.max(0.2, ref), decay: 0.03 });
      if (r.filter?.type === 'lowpass' && (r.filter.env ?? 0) >= 0) r.filter.env = (r.filter.env ?? 0) * 2 ** open + Math.max(0, open) * 0.4;
    }
  },
  warm(_, ws, p) { const lo = p('filter', (v) => -6 * v), hi = p('filter', (v) => 7 * v); for (const w of ws) { body(w, Math.round(clamp(w.f0 * 1.05, 70, 900)), 0.55, lo); body(w, Math.round(clamp(w.f0 * 9, 900, 6500)), 0.5, hi); } },
  smooth(_, ws, p) {
    const n = p('grain', (v) => 2.2 * up(v) + 3.5 * dn(v)), q = p('grain', (v) => -0.8 * v), air = p('grain', (v) => 0.4 * up(v)), odd = p('harmonics', (v) => 0.8 * up(v) + 3 * dn(v)), rub = p('harmonics', (v) => 0.2 * up(v));
    for (const w of ws) {
      for (const l of w.r.layers) { if (l.kind === 'noise' && !isHit(l)) { l.gain *= 2 ** n; if (l.filter === 'bandpass') l.q = clamp(l.q * 2 ** q, 0.3, 30); } if (l.kind === 'partials') for (const x of l.partials) if (inharmonic(x.ratio) && Math.abs(x.ratio - Math.round(x.ratio)) > 0.05) x.amplitude *= 2 ** odd; }
      if (air > 0) w.r.layers.push({ kind: 'noise', filter: 'bandpass', freqRatio: 3, q: 0.6, gain: air * Math.max(0.25, w.ref) }); else if (air < 0) for (const l of w.r.layers) if (l.kind === 'noise' && l.freqRatio === 3 && l.q === 0.6) l.gain = Math.max(0, l.gain + air * Math.max(0.25, w.ref));
      // partials a semitone or so away from the real ones beat fast enough to be heard as roughness
      extra(w, 1.07, rub * 0.8); extra(w, 2.13, rub); extra(w, 3.21, rub * 0.8); extra(w, 5.33, rub * 0.5);
    }
  },
  thick(_, ws, p) {
    const more = p('harmonics', (v) => 0.42 * up(v)), thin = p('harmonics', (v) => 2.2 * dn(v)), side = p('harmonics', (v) => 0.6 * up(v) + 2.4 * dn(v)), core = p('harmonics', (v) => -0.45 * dn(v));
    for (const w of ws) {
      const main = w.r.layers.filter(tonal).reduce<Layer | null>((m, l) => (!m || sizeOf(l) > sizeOf(m) ? l : m), null);
      for (const l of w.r.layers) { if (l.kind === 'noise') continue; if (l !== main) l.gain *= 2 ** side; else if (l.kind !== 'partials' && thin) l.gain *= 2 ** (thin * 0.7); if (l.kind === 'partials') { const top = Math.max(...l.partials.map((x) => x.amplitude)); for (const x of l.partials) if (x.amplitude < top || x.ratio > 1.5) x.amplitude *= 2 ** (thin * Math.min(1, Math.log2(Math.max(1, x.ratio)) * 0.6)); } }
      if (main && main.kind !== 'partials') extra(w, main.kind === 'wave' ? main.ratio ?? 1 : (main as Extract<Layer, { kind: 'fm' }>).carrier ?? 1, core);
      for (const [q, a] of [[1.0061, 1], [0.9943, 1], [2.0107, 0.7], [1.9889, 0.7], [3.0149, 0.42], [4.0211, 0.26], [5.0263, 0.18]] as const) extra(w, q, more * a);
    }
  },
  bright(_, ws, p) {
    const cut = p('filter', (v) => 1.9 * v), tilt = p('harmonics', (v) => 0.75 * v), idx = p('harmonics', (v) => 0.9 * v), more = p('harmonics', (v) => 0.16 * up(v));
    for (const w of ws) {
      const f = w.r.filter; if (f) { const floor = f.type === 'lowpass' ? Math.min(f.base, 0.9) : 0; f.base = floor + (f.base - floor) * 2 ** (f.type === 'lowpass' ? cut : cut * 0.55); } else if (cut < 0) w.r.filter = { type: 'lowpass', base: 1.3 + 30 * 2 ** (cut * 2.6), q: 0.3, keytrack: 0.9 };
      for (const l of w.r.layers) { if (l.kind === 'partials') for (const x of l.partials) if (x.ratio > 1) x.amplitude = Math.min(2, x.amplitude * x.ratio ** (tilt * (x.ratio > 8 ? 0.7 : 1))); if (l.kind === 'fm') l.index *= 2 ** idx; }
      extra(w, 3, more); extra(w, 4, more * 0.9); extra(w, 6, more * 0.7); extra(w, 8, more * 0.5);
    }
  },
  long(_, ws, p) {
    const d = p('envelope', (v) => 2.1 * v), t = p('envelope', (v) => 1.8 * v), s = p('envelope', (v) => 2.6 * dn(v)), hold = p('envelope', (v) => 0.35 * up(v)), own = p('harmonics', (v) => 1.5 * v), n = p('grain', (v) => 1.3 * v);
    for (const { r } of ws) {
      r.env.d = clamp(r.env.d * 2 ** d, 0.02, 20); r.env.r = clamp(r.env.r * 2 ** t, 0.02, 12); r.env.s = clamp(r.env.s * 2 ** s + (r.env.s > 0.05 ? (1 - r.env.s) * hold : 0), 0, 1);
      for (const l of r.layers) { if (l.kind === 'partials') for (const x of l.partials) if (x.decay && x.decay > 0.15) x.decay *= 2 ** own; if (l.kind === 'noise' && l.decay && l.decay > 0.15) l.decay *= 2 ** n; if (l.kind === 'fm' && l.indexDecay && l.indexDecay > 0.15) l.indexDecay *= 2 ** (own * 0.6); }
    }
  },
  move(o, ws, p) {
    const add = p('motion', (v) => 2100 * up(v)), less = p('motion', (v) => 5 * dn(v)), wide = p('motion', (v) => 0.3 * up(v)), near = p('filter', (v) => up(v));
    for (const { r } of ws) {
      if (add > 0) { if (near > 0) r.filter ??= { type: 'lowpass', base: 7, q: 0.7, keytrack: 0.8 }; r.filterLfo ??= { rate: Math.round(clamp(r.env.s > 0.05 ? 0.45 : 0.9 / r.env.d, 0.45, 4) * 100) / 100, depth: 0 }; }
      // an open filter moves above everything there is to hear: bring it down to where the harmonics are
      if (near && r.filter?.type === 'lowpass' && r.filter.base > 3.2) r.filter.base *= 2 ** (-Math.log2(r.filter.base / 3.2) * near * 0.75);
      if (r.filterLfo) { r.filterLfo.depth = clamp(r.filterLfo.depth * 2 ** less + add, 0, 4800); if (r.filterLfo.delay && add > 0) r.filterLfo.delay *= 1 - Math.min(0.8, add / 2600); }
      if (r.tremolo && r.tremolo.rate < 2) r.tremolo.depth *= 2 ** less;
    }
    if (less) for (const f of o.fx) if (f.kind === 'chorus' || f.kind === 'flanger' || f.kind === 'phaser') f.wet *= 2 ** less;
    if (wide) { const c = fx(o, 'chorus'); c.wet = clamp(c.wet + wide, 0, 0.8); }
  },
  sway(o, ws, p) {
    const vib = p('motion', (v) => 42 * up(v)), trem = p('motion', (v) => 0.34 * up(v)), less = p('motion', (v) => 5 * dn(v)), soon = p('motion', (v) => -1.5 * up(v)), wow = p('grain', (v) => 4 * dn(v));
    for (const { r } of ws) {
      if (vib > 0) r.vibrato ??= { rate: 5.1, depth: 0, delay: 0.25 }; if (trem > 0) r.tremolo ??= { rate: 4.4, depth: 0, delay: 0.2 };
      if (r.vibrato) { r.vibrato.depth = Math.max(0, r.vibrato.depth * 2 ** less + vib); r.vibrato.delay *= 2 ** soon; } if (r.tremolo && (r.tremolo.rate >= 2 || trem > 0)) r.tremolo.depth = clamp(r.tremolo.depth * 2 ** less + trem, 0, 0.9);
    }
    for (const f of o.fx) { if (f.kind === 'tremolo') f.wet *= 2 ** less; if (f.kind === 'tape' && wow) { f.p.wow *= 2 ** wow; f.p.flutter *= 2 ** wow; } }
  },
  weight(_, ws, p) {
    const sub = p('harmonics', (v) => 0.75 * up(v)), low = p('filter', (v) => 4 * up(v) + 11 * dn(v)), light = p('harmonics', (v) => 0.9 * dn(v));
    for (const w of ws) {
      extra(w, w.f0 > 105 ? 0.5 : 1, sub); body(w, Math.round(clamp(w.f0 * 0.8, 55, 700)) + 0.5, 0.5, low);
      if (light) for (const l of w.r.layers) if (l.kind === 'partials') { const n = l.partials.length; for (const x of l.partials) if (x.ratio < 1.5 && n > 1) x.amplitude *= 2 ** light; }
    }
  },
  pure(o, ws, p) {
    const d = p('grain', (v) => 0.75 * up(v)), less = p('grain', (v) => 5 * dn(v)), n = p('grain', (v) => 2.5 * dn(v)), bits = p('grain', (v) => 0.75 * up(v)), idx = p('harmonics', (v) => 0.8 * up(v) + 2 * dn(v)), odd = p('harmonics', (v) => 2 * dn(v)), edge = p('harmonics', (v) => 0.8 * dn(v));
    for (const w of ws) {
      if (d > 0 || w.r.drive) w.r.drive = clamp((w.r.drive ?? 0) * 2 ** less + d, 0, 2);
      for (const l of w.r.layers) { if (l.kind === 'fm') l.index = clamp(l.index * 2 ** idx + Math.max(0, idx) * 0.8, 0, 20); if (l.kind === 'noise' && !isHit(l)) l.gain *= 2 ** n; if (l.kind === 'partials') for (const x of l.partials) if (Math.abs(x.ratio - Math.round(x.ratio)) > 0.05) x.amplitude *= 2 ** odd; else if (x.ratio > 1.5) x.amplitude *= x.ratio ** edge; if (l.kind === 'wave' && edge) l.gain *= 2 ** (edge * 1.6); }
      const wave = w.r.layers.find((l) => l.kind === 'wave'); if (wave?.kind === 'wave') extra(w, wave.ratio ?? 1, -edge * 0.9);
    }
    for (const f of o.fx) if (f.kind === 'drive' || f.kind === 'crush') f.wet *= 2 ** less;
    if (bits) { const c = fx(o, 'crush'); if (c.wet === 0) c.p.bits = 7; c.wet = clamp(c.wet + bits, 0, 1); }
  },
  far(o, _, p) {
    const wet = p('space', (v) => 0.62 * up(v)), less = p('space', (v) => 5 * dn(v)), size = p('space', (v) => 0.9 * up(v) + 0.7 * dn(v)), dull = p('space', (v) => -1 * up(v));
    if (wet || o.fx.some((f) => f.kind === 'reverb')) { const r = fx(o, 'reverb'); r.wet = clamp(r.wet * 2 ** less + wet, 0, 0.95); r.p.size = clamp(r.p.size * 2 ** size, 0.3, 5); r.p.tone = clamp(r.p.tone * 2 ** dull, 800, 12000); r.p.pre = Math.max(0, r.p.pre * 2 ** (-2 * Math.max(0, wet))); }
    for (const f of o.fx) if (f.kind === 'delay') f.wet = clamp(f.wet * 2 ** less, 0, 1);
  },
};

function rebuild(i: Instrument, st: State): Instrument {
  const val = (g: GeneId) => st.held[g] ?? st.at, was = (g: GeneId) => st.from[g];
  const still = GENE_IDS.every((g) => MACRO_IDS.every((m) => val(g)[m] === (was(g)?.[m] ?? 0)));
  const put = (s: Sound): Instrument => ({ ...i, layers: s.layers, fx: s.fx, trim: s.trim, play: { ...i.play, touch: s.play.touch, voices: s.play.voices, glide: s.play.glide, polyphony: s.play.polyphony, human: s.play.human, seed: s.play.seed } });
  if (still) return put(structuredClone(st.base));
  const o = structuredClone(st.base), mid = pitchToHz(Math.round((i.play.sweet[0] + i.play.sweet[1]) / 2));
  const size = (l: InstLayer) => (l.on ? l.gain * l.recipe.gain * Math.max(0.01, ...l.recipe.layers.map(sizeOf)) * (l.semis > 0 ? 0.25 : 1) : 0), lead = o.layers.reduce((a, b) => (size(b) > size(a) ? b : a)).id;
  const ws = o.layers.map((l): Work => { const t = l.recipe.layers.filter(tonal), m = t.reduce<Layer | null>((a, b) => (!a || sizeOf(b) > sizeOf(a) ? b : a), null), f = m?.kind === 'partials' ? m.partials.reduce((a, b) => (b.amplitude > a.amplitude ? b : a)).decay : undefined; return { l, r: l.recipe, main: l.id === lead, f0: mid * 2 ** ((l.semis + l.cents / 100) / 12), ref: clamp(m ? sizeOf(m) : 0.25, 0.05, 1.2), ...(f ? { fade: f } : {}), add: { kind: 'partials', partials: [], gain: 1 } }; });
  for (const m of MACRO_IDS) { const push: Push = (g, c) => c(val(g)[m]) - c(was(g)?.[m] ?? 0); DO[m](o, ws, push); }
  for (const w of ws) if (w.add.partials.length) w.r.layers.push(w.add);
  return safeInstrument(put(o));
}

/** The control that explains a professional value. Values without one (level, pan, touch…) can be edited without any control noticing. */
function ownerOf(path: string, kind: string | undefined): MacroId[] {
  if (/^fx\.(reverb|delay)/.test(path)) return ['far']; if (/^fx\.(chorus|flanger|phaser)/.test(path) || /filterLfo/.test(path)) return ['move']; if (/^fx\.tremolo|vibrato|tremolo/.test(path)) return ['sway']; if (/^fx\.(drive|crush|tape)|recipe\.drive/.test(path)) return ['pure']; if (/^fx\.eq|recipe\.body/.test(path)) return ['warm'];
  if (/env\.a$|filter\.env/.test(path)) return ['soft']; if (/recipe\.filter\./.test(path)) return ['bright']; if (/recipe\.env\.|keyDecay|\.decay$|\.shape\./.test(path) && !/pitchEnv/.test(path)) return ['long'];
  if (/\.semis$/.test(path) && !/pitchEnv/.test(path)) return ['weight']; if (/recipe\.layers\./.test(path)) return kind === 'noise' ? ['smooth'] : kind === 'fm' && /index/.test(path) ? ['pure'] : ['bright', 'thick']; if (/^layers\.[^.]+\.(on|gain|lo|hi|velLo|velHi)$/.test(path)) return ['thick']; return [];
}
function sync(i: Instrument): { st: State; custom: Set<MacroId> } {
  const s = i.extensions?.[MACRO_EXT] as State | undefined, custom = new Set<MacroId>(MACRO_IDS.filter((m) => i.macros?.[m] === null));
  if (!s?.base?.layers || s.v !== 1) return { st: { v: 1, base: soundOf(i), at: zero(), from: {}, held: {}, out: i.trim }, custom: new Set() };
  const now = rebuild(i, s), off = GENE_IDS.filter((g) => geneKey(now, g) !== geneKey(i, g)); if (!off.length && s.out === i.trim) return { st: s, custom };
  const st = structuredClone(s), val = (g: GeneId) => ({ ...(s.held[g] ?? s.at) }), ids = (x: Instrument) => x.layers.map((l) => l.id).join();
  if (off.length) {
    const A = new Map(paramsOf(now).map((p) => [p.path, p.value])), B = new Map(paramsOf(i).map((p) => [p.path, p.value])), kind = (p: string) => { const m = /^layers\.([^.]+)\.recipe\.layers\.(\d+)/.exec(p); return m ? (i.layers.find((l) => l.id === m[1]) ?? now.layers.find((l) => l.id === m[1]))?.recipe.layers[Number(m[2])]?.kind : undefined; };
    if (ids(now) !== ids(i)) { custom.add('thick'); st.base = soundOf(i); st.from = Object.fromEntries(GENE_IDS.map((g) => [g, val(g)])); }
    else {
      for (const p of new Set([...A.keys(), ...B.keys()])) if (A.get(p) !== B.get(p)) ownerOf(p, kind(p)).forEach((m) => custom.add(m));
      let b: Instrument = { ...i, layers: st.base.layers, fx: st.base.fx, play: st.base.play, trim: st.base.trim }; for (const g of off) { b = copyGene(i, b, g); st.from[g] = val(g); } st.base = soundOf(b);
    }
  }
  // a level set by hand stays: the starting point's own trim moves with it
  st.base.trim = i.trim; for (let k = 0; k < 2; k++) st.base.trim = i.trim - compensation(i, st); st.out = i.trim; return { st, custom };
}
let memo: [string, number] = ['', 0];
const baseLevel = (i: Instrument) => { const k = JSON.stringify([i.layers, i.fx, i.trim, i.play]); if (memo[0] !== k) memo = [k, levelGuess(i)]; return memo[1]; };
/** What the level match adds: the difference between the starting sound and the sound now. */
function compensation(i: Instrument, st: State): number {
  const now = rebuild(i, st); if (MACRO_IDS.every((m) => GENE_IDS.every((g) => (st.held[g] ?? st.at)[m] === (st.from[g]?.[m] ?? 0)))) return 0;
  // saturation answers to level, so the match is worked out at the level it will really play at
  const want = baseLevel({ ...now, layers: st.base.layers, fx: st.base.fx, trim: st.base.trim }), again = now.fx.some((f) => f.kind === 'crush' || f.kind === 'drive') ? 3 : 1; let d = 0;
  steady(() => { for (let k = 0; k < again; k++) { const e = want - levelGuess({ ...now, trim: st.base.trim + d }); d = clamp(d + e, -14, 14); if (Math.abs(e) < 0.05) break; } }); return Math.round(d * 10) / 10;
}

/** Where every control stands. A sound nobody touched reads 0 everywhere; null = edited in a way this control cannot describe. */
export function readMacros(i: Instrument): MacroValues { const { st, custom } = sync(i); return Object.fromEntries(MACRO_IDS.map((m) => [m, custom.has(m) ? null : st.at[m]])) as MacroValues; }
/** Move one control to `value` (−1…1). Locked genes stay exactly as they are; loudness is matched with the instrument's trim. */
export function applyMacro(i: Instrument, id: MacroId, value: number, locks: readonly GeneId[] = []): { inst: Instrument; changes: Change[] } {
  const { st: s0, custom } = sync(i), st = structuredClone(s0), v = clamp(Number.isFinite(value) ? value : 0, -1, 1);
  if (custom.has(id)) {
    // the number no longer meant anything: start again from what is heard now
    const old = (g: GeneId): Nums => ({ ...(st.held[g] ?? st.at), [id]: 0 }), trim = i.trim; st.from = Object.fromEntries(GENE_IDS.map((g) => [g, old(g)])); for (const g of GENE_IDS) if (st.held[g]) st.held[g] = old(g); st.at = { ...st.at, [id]: 0 }; st.base = { ...soundOf(i), trim };
    custom.delete(id);
  }
  const before = { ...st.at }; for (const g of GENE_IDS) { if (locks.includes(g)) st.held[g] ??= before; else delete st.held[g]; }
  st.at = { ...st.at, [id]: v };
  let out = rebuild(i, st); const trim = clamp(st.base.trim + compensation(i, st), -36, 24); st.out = Math.round(trim * 1000) / 1000; out = { ...out, trim: st.out };
  const idle = MACRO_IDS.every((m) => st.at[m] === 0) && !Object.keys(st.held).length && !Object.keys(st.from).length && !custom.size;
  const { [MACRO_EXT]: _old, ...rest } = i.extensions ?? {}, { macros: _m, extensions: _e, ...core } = out;
  const inst: Instrument = idle ? { ...core, ...(Object.keys(rest).length ? { extensions: rest } : {}) } : { ...core, macros: Object.fromEntries(MACRO_IDS.map((m) => [m, custom.has(m) ? null : st.at[m]])), extensions: { ...rest, [MACRO_EXT]: st } };
  return { inst, changes: describe(i, inst) };
}
/** Whether each end of a control still does something to this sound. A flute without vibrato cannot get steadier: say so instead of pretending. */
export function macroReach(i: Instrument, id: MacroId): { lo: boolean; hi: boolean } {
  const { st, custom } = sync(i), at = custom.has(id) ? 0 : st.at[id], p = (v: number) => printOf(rebuild(i, { ...st, at: { ...st.at, [id]: v } })), here = p(at), far = (v: number) => distance(here, p(v)) > 0.5;
  return { lo: far(-1), hi: far(1) };
}
/** A sound that starts its own life: every control at 0, no memory of an earlier starting point. */
export function fresh(i: Instrument): Instrument { const { macros: _m, extensions: e, ...core } = i, { [MACRO_EXT]: _x, ...rest } = e ?? {}; return { ...core, ...(Object.keys(rest).length ? { extensions: rest } : {}) }; }
/** What `levelGuess` reads for a library sound at its own trim (kit REF_LUFS). */
export const REF_LEVEL = -22;
/** Set the trim so that `levelGuess` reads `target`. Saturation answers to level and very short sounds jump over the loudness gate, so this closes in step by step. */
export function toLevel(i: Instrument, target: number): Instrument {
  let t = clamp(i.trim, -36, 24), lo = -36, hi = 24, best = t, off = Infinity;
  steady(() => { for (let k = 0; k < 7; k++) { const d = target - levelGuess({ ...i, trim: t }); if (Math.abs(d) < off) { off = Math.abs(d); best = t; } if (off < 0.05) break; if (d > 0) lo = t; else hi = t; const n = t + d; t = n > lo && n < hi ? n : (lo + hi) / 2; } }); return { ...i, trim: Math.round(best * 10) / 10 };
}
/** Match the level of a changed sound to the one it came from, at once. kit's `matchTrim` (or `exactTrim` here) measures exactly, but takes a moment. */
export const sameLevel = (of: Instrument, changed: Instrument): Instrument => toLevel({ ...changed, trim: of.trim }, levelGuess(of));
/** The same, by really rendering both (browser only, about half a second). For when a control is let go, not while it moves. */
export async function exactTrim(of: Instrument, changed: Instrument): Promise<Instrument> { const { measure, refPlan } = await import('@kit/loud'), { render } = await import('@kit/play'), lufs = async (i: Instrument) => (await measure(await render(refPlan(i), { rate: 44100, master: 0.4 }))).lufs, want = await lufs(of); let out = changed; for (let k = 0; k < 2; k++) out = { ...out, trim: clamp(Math.round((out.trim + want - (await lufs(out))) * 10) / 10, -36, 24) }; return out; }
