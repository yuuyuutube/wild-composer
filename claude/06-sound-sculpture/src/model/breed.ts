/** Two parents, one child: played together, inheriting single traits, or somewhere in between. Parents are never changed, and every result says how it was really made. */
import type { Layer, Recipe, RichPartial } from '@core/audio/recipe';
import { child, db, FX, fxDef, makeFx, safeInstrument, type Fx, type InstLayer, type Instrument } from '@kit/instrument';
import { skinOf, withSkin } from '../library/skins';
import { factsOf, levelGuess } from './acoustics';
import { copyGene, GENES, takeGene } from './genes';
import { describe, fresh, sameLevel, toLevel } from './macros';
import { asPartials, cl, mainOf, voices } from './moves';
import type { Change, GeneId } from './types';

export const MAX_LAYERS = 4;
export interface Bred { inst: Instrument; /** Technique, for display: 分層, 特質繼承, 參數內插, 交叉混合. */ how: string; /** What had to be adapted or left out. */ notes: string[]; /** Against parent A. */ changes: Change[] }
const born = (a: Instrument, b: Instrument, x: Instrument, how: string, notes: string[], detail: Record<string, unknown>): Bred => {
  const inst = withSkin({ ...child(fresh(x), how, { name: `${a.name}×${b.name}`.slice(0, 60), lineage: null }), family: a.family }, skinOf(a)); inst.lineage = { how, parents: [a, b].map((p) => ({ id: p.id, name: p.name })), detail, at: inst.createdAt };
  return { inst: safeInstrument(inst), how, notes, changes: describe(a, inst) };
};
const lin = (a: number, b: number, x: number) => a + (b - a) * x;
/** Even steps for the ear: frequencies and times. */
const geo = (a: number, b: number, x: number) => (a > 0 && b > 0 ? a * (b / a) ** x : lin(a, b, x));
/** One chain for two sounds. An effect only one of them had is turned down with its parent's share. */
function blendFx(a: Fx[], b: Fx[], x: number): Fx[] {
  return FX.flatMap(({ kind, params }): Fx[] => { const p = a.find((f) => f.kind === kind && f.on && f.wet > 0), q = b.find((f) => f.kind === kind && f.on && f.wet > 0); if (!p && !q) return []; if (!p || !q) { const f = (p ?? q)!, w = p ? 1 - x : x; return w < 0.01 ? [] : [{ ...makeFx(kind, f.p), wet: f.wet * w }]; } return [{ kind, on: true, wet: lin(p.wet, q.wet, x), p: Object.fromEntries(params.map((d) => [d.id, d.log ? geo(p.p[d.id], q.p[d.id], x) : lin(p.p[d.id], q.p[d.id], x)])) }]; });
}
const soloFx = (a: Instrument, b: Instrument) => FX.map((d) => d.kind).filter((k) => a.fx.some((f) => f.kind === k && f.on && f.wet > 0) !== b.fx.some((f) => f.kind === k && f.on && f.wet > 0));
/** Both parents' layers in one list: ids stay unique, each parent's own trim is worked into its layers. */
function pool(a: Instrument, b: Instrument, ga: number, gb: number, room = MAX_LAYERS): { layers: Array<InstLayer & { of: 0 | 1 }>; trim: number; lost: string[] } {
  const top = Math.max(a.trim, b.trim), ids = new Set<string>(), take = (i: Instrument, g: number, of: 0 | 1) => voices(i).map((l) => { let id = l.id; while (ids.has(id)) id += of ? 'b' : 'a'; ids.add(id); return { ...structuredClone(l), id, name: `${i.name}・${l.name}`.slice(0, 40), gain: l.gain * g * db(i.trim - top), of }; });
  const all = [...take(a, ga, 0), ...take(b, gb, 1)], lost: string[] = [], size = (l: InstLayer) => l.gain * l.recipe.gain;
  while (all.length > room) { const many = all.filter((l) => l.of === 0).length >= all.filter((l) => l.of === 1).length ? 0 : 1, mine = all.filter((l) => l.of === many), out = mine.reduce((p, q) => (size(q) < size(p) ? q : p)); all.splice(all.indexOf(out), 1); lost.push(out.name); }
  return { layers: all, trim: top, lost };
}
const bare = (l: InstLayer & { of: 0 | 1 }): InstLayer => { const { of: _o, ...x } = l; return x; };
const lostText = (x: string[]) => (x.length ? [`一件樂器最多 ${MAX_LAYERS} 層，最小聲的先放下：${x.join('、')}`] : []);
const noteName = (p: number) => `${['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'][p % 12]}${Math.floor(p / 12) - 1}`;

export interface LayerOptions { /** together: both always. split: A below, B from `at` up. touch: A soft, B from `at` harder. */ mode?: 'together' | 'split' | 'touch'; /** Split note (MIDI) or force (0…1). */ at?: number; /** −1 only A … 1 only B. */ balance?: number; semisB?: number; delayB?: number; /** 0…1: A to the left, B to the right. */ spread?: number }
/** Both sounds in one instrument. */
export function layerTogether(a: Instrument, b: Instrument, o: LayerOptions = {}): Bred {
  const mode = o.mode ?? 'together', bal = cl(o.balance ?? 0, -1, 1), p = pool(a, b, 1 - Math.max(0, bal), 1 + Math.min(0, bal)), notes = lostText(p.lost), sp = cl(o.spread ?? 0, 0, 1) * 0.7, mid = Math.round((a.play.sweet[0] + a.play.sweet[1] + b.play.sweet[0] + b.play.sweet[1]) / 4), at = mode === 'split' ? Math.round(cl(o.at ?? mid, 13, 115)) : cl(o.at ?? 0.6, 0.1, 0.95);
  const layers = p.layers.map((l): InstLayer => { const x = bare(l), B = l.of === 1; if (B) { x.semis = cl(Math.round(x.semis + (o.semisB ?? 0)), -36, 36); x.delay = cl(x.delay + (o.delayB ?? 0), 0, 2); } if (sp) x.pan = cl(x.pan + (B ? sp : -sp), -1, 1);
    if (mode === 'split') { if (B) x.lo = Math.max(x.lo ?? 0, at); else x.hi = Math.min(x.hi ?? 127, at - 1); } if (mode === 'touch') { if (B) x.velLo = Math.max(x.velLo ?? 0, at); else x.velHi = Math.min(x.velHi ?? 1, at - 0.0001); } return x; }).filter((l) => (l.lo ?? 0) <= (l.hi ?? 127) && (l.velLo ?? 0) <= (l.velHi ?? 1));
  if (layers.length < p.layers.length) notes.push('有些層原本的音域或力度範圍和新的分界完全錯開，已拿掉'); const only = soloFx(a, b); if (only.length) notes.push(`效果是兩邊共用的一條線，只有一邊有的${only.map((k) => `「${fxDef(k).name}」`).join('')}減半`);
  if (a.play.voices !== b.play.voices) notes.push('一個只能單音、一個可以疊音，這裡用可以疊音'); if (mode === 'split') notes.push(`${noteName(at)} 以下是${a.name}，以上是${b.name}`); if (mode === 'touch') notes.push(`力度到 ${Math.round(at * 100)}% 才換成${b.name}`);
  const pl = a.play, q = b.play, x: Instrument = { ...structuredClone(a), layers, fx: blendFx(a.fx, b.fx, 0.5), trim: p.trim, play: { ...pl, voices: pl.voices === q.voices ? pl.voices : 'poly', glide: Math.max(pl.glide, q.glide), polyphony: Math.min(pl.polyphony, q.polyphony, 10), touch: mode === 'touch' ? 1 : (pl.touch + q.touch) / 2, range: [Math.min(pl.range[0], q.range[0]), Math.max(pl.range[1], q.range[1])], sweet: mode === 'split' ? [Math.min(pl.sweet[0], at - 5), Math.max(q.sweet[1], at + 5)] : pl.sweet }, roles: [...new Set([...a.roles, ...b.roles])] };
  return born(a, b, sameLevel(a, safeInstrument(x)), '分層', notes, { mode, balance: bal, ...(mode === 'together' ? {} : { at }) });
}

/** Ready-made ways to inherit. `a` and `b` in the text are the two parents. */
export const TRAITS: Array<{ id: string; name: string; about: string; genes?: GeneId[] }> = [
  { id: 'attack-tail', name: '甲的起音＋乙的尾巴', about: '甲只留下開頭的一瞬間，乙從它底下浮上來接手。做成兩層。' },
  { id: 'harmonics-life', name: '甲的泛音＋乙的一生', about: '聽起來還是甲的材質，但像乙那樣開始、停留和消失，也照乙的方式動。', genes: ['envelope', 'motion'] },
  { id: 'life-harmonics', name: '甲的一生＋乙的泛音', about: '手感和長短是甲的，裡面的聲源換成乙。', genes: ['harmonics'] },
  { id: 'source-filter', name: '甲的聲源＋乙的濾波', about: '甲的聲源穿過乙的身體：乙的切點和共鳴。', genes: ['filter'] },
  { id: 'body-grain', name: '甲的身體＋乙的表面', about: '甲加上乙的雜訊、碰撞和飽和。', genes: ['grain'] },
  { id: 'voice-place', name: '甲的聲音＋乙的房間和手勢', about: '甲被放進乙待的地方，用乙的方式彈。', genes: ['space', 'touch', 'pitch'] },
];
const fadesItself = (i: Instrument) => voices(i).every((l) => l.recipe.layers.filter((s) => s.kind !== 'noise').every((s) => s.kind === 'partials' && s.partials.every((p) => p.decay)));
/** `plan`: a TRAITS id, or the genes to take from B (everything else stays A's). */
export function inherit(a: Instrument, b: Instrument, plan: string | GeneId[]): Bred {
  const t = typeof plan === 'string' ? TRAITS.find((x) => x.id === plan) : undefined, genes = Array.isArray(plan) ? plan : t?.genes, notes: string[] = [];
  if (!genes) {
    const p = pool({ ...a, layers: [mainOf(a), ...voices(a).filter((l) => l !== mainOf(a)).slice(0, 1)] }, { ...b, layers: [mainOf(b), ...voices(b).filter((l) => l !== mainOf(b)).slice(0, 1)] }, 1, 1);
    const brief = factsOf(b).fall20 < 0.3; if (brief) notes.push(`${b.name}本身很短，能接的尾巴不多`);
    const layers = p.layers.map((l): InstLayer => { const x = bare(l), r = x.recipe; if (l.of === 0) { const cut = cl(r.env.a + 0.16, 0.12, 0.4); r.env = { a: Math.min(r.env.a, 0.12), d: cut, s: 0, r: 0.08 }; for (const s of r.layers) if (s.kind === 'partials') for (const q of s.partials) q.decay = Math.min(q.decay ?? 9, cut * 1.6); } else { r.env = { ...r.env, a: Math.max(r.env.a, brief ? 0.02 : 0.1), r: Math.max(r.env.r, 0.12) }; r.layers = r.layers.filter((s) => !(s.kind === 'noise' && s.decay && s.decay < 0.15 && !s.floor) || r.layers.length === 1); } return x; });
    if (voices(b).some((l) => l.recipe.env.s < 0.03)) notes.push(`${b.name}本來就會自己消失，所以尾巴的長度由它決定`); const only = soloFx(a, b); if (only.length) notes.push('兩邊的效果合成一條線，只有一邊有的減半');
    return born(a, b, sameLevel(a, safeInstrument({ ...structuredClone(a), layers, fx: blendFx(a.fx, b.fx, 0.5), trim: p.trim, play: { ...a.play, voices: b.play.voices, glide: b.play.glide } })), '特質繼承', notes, { plan: 'attack-tail' });
  }
  let x = structuredClone(a); for (const g of genes) x = takeGene(b, x, g);
  if (genes.includes('envelope') && !genes.includes('harmonics') && fadesItself(a) && voices(b).some((l) => l.recipe.env.s > 0.3)) { for (const l of x.layers) for (const s of l.recipe.layers) if (s.kind === 'partials') for (const p of s.partials) { if (p.decay) { p.amplitude /= 1 + 0.3 / p.decay; delete p.decay; } } notes.push(`${a.name}的泛音原本會各自消失，為了像${b.name}那樣持續，改成一直留著`); }
  if (genes.includes('harmonics') && fadesItself(b) && voices(a).some((l) => l.recipe.env.s > 0.3)) notes.push(`${b.name}的泛音會各自消失，所以按再久也會慢慢變小`);
  if (genes.includes('motion') && voices(b).some((l) => l.recipe.filterLfo && l.recipe.filter) && voices(x).some((l) => l.recipe.filterLfo && !l.recipe.filter)) { for (const l of x.layers) if (l.recipe.filterLfo && !l.recipe.filter) l.recipe.filter = { type: 'lowpass', base: 5, q: 0.7, keytrack: 0.8 }; notes.push(`${b.name}的律動需要濾波器，${a.name}沒有，加了一個開著的低通`); }
  if (a.layers.length !== b.layers.length && !genes.includes('layers')) notes.push(`${a.name}有 ${a.layers.length} 層、${b.name}有 ${b.layers.length} 層，按順序配對，不夠的用最後一層`);
  const same = genes.filter((g) => JSON.stringify(copyGene(b, a, g)) === JSON.stringify(a)); if (same.length) notes.push(`兩邊的${same.map((g) => GENES.find((d) => d.id === g)!.name).join('、')}本來就一樣`);
  return born(a, b, sameLevel(a, safeInstrument(x)), '特質繼承', notes, { ...(typeof plan === 'string' ? { plan } : {}), fromB: genes });
}

// ── morphing ──

const fmOf = (r: Recipe) => r.layers.filter((l): l is Extract<Layer, { kind: 'fm' }> => l.kind === 'fm');
/** Can every value of one be moved to the other without passing through a third, unrelated sound? */
function mismatch(a: Instrument, b: Instrument): string | null {
  const p = voices(a), q = voices(b); if (p.length !== q.length) return `層數不同（${p.length} 和 ${q.length}）`;
  for (let k = 0; k < p.length; k++) {
    const r = p[k].recipe, s = q[k].recipe, f = fmOf(r), g = fmOf(s); if (f.length !== g.length || f.some((x, n) => Math.abs(x.ratio / g[n].ratio - 1) > 0.02 || Math.abs((x.carrier ?? 1) / (g[n].carrier ?? 1) - 1) > 0.02)) return '頻率調變的結構不同，中間會經過不相干的聲音';
    if (r.filter && s.filter && r.filter.type !== s.filter.type) return '濾波器的種類不同'; if (p[k].semis !== q[k].semis) return '各層的移調不同，中間會走音'; if (r.layers.some((l) => l.kind === 'noise') !== s.layers.some((l) => l.kind === 'noise') && !r.layers.some((l) => l.kind !== 'noise') !== !s.layers.some((l) => l.kind !== 'noise')) return `第 ${k + 1} 層一個只有雜訊、一個有音高`;
  } return null;
}
function morphPartials(a: RichPartial[], b: RichPartial[], x: number): RichPartial[] {
  const used = new Set<number>(), o: RichPartial[] = a.map((p) => { const k = b.findIndex((q, n) => !used.has(n) && Math.abs(q.ratio - p.ratio) < 0.12 * Math.sqrt(p.ratio)); if (k < 0) return { ...p, amplitude: p.amplitude * (1 - x) }; used.add(k); const q = b[k], d = p.decay || q.decay ? geo(p.decay ?? 12, q.decay ?? 12, x) : 0; return { ratio: geo(p.ratio, q.ratio, x), amplitude: lin(p.amplitude, q.amplitude, x), ...(d ? { decay: d } : {}) }; });
  b.forEach((q, n) => { if (!used.has(n)) o.push({ ...q, amplitude: q.amplitude * x }); }); return o.sort((p, q) => q.amplitude - p.amplitude).slice(0, 32).sort((p, q) => p.ratio - q.ratio);
}
function morphSource(a: Layer | undefined, b: Layer | undefined, x: number): Layer[] {
  if (!a || !b) { const l = (a ?? b)!, g = l.gain * (a ? 1 - x : x); return g > 1e-5 ? [{ ...l, gain: g }] : []; }
  const sh = a.shape || b.shape ? { shape: { a: lin(a.shape?.a ?? 0, b.shape?.a ?? 0, x), d: geo(a.shape?.d ?? 1, b.shape?.d ?? 1, x), s: lin(a.shape?.s ?? 1, b.shape?.s ?? 1, x) } } : {}, gain = lin(a.gain, b.gain, x);
  if (a.kind === 'fm' && b.kind === 'fm') return [{ kind: 'fm', ratio: geo(a.ratio, b.ratio, x), carrier: geo(a.carrier ?? 1, b.carrier ?? 1, x), index: lin(a.index, b.index, x), indexSustain: lin(a.indexSustain ?? 0.3, b.indexSustain ?? 0.3, x), indexDecay: geo(a.indexDecay ?? 0.5, b.indexDecay ?? 0.5, x), gain, ...sh }];
  if (a.kind === 'noise' && b.kind === 'noise') { if (a.filter !== b.filter) return [...morphSource(a, undefined, x), ...morphSource(undefined, b, x)]; const d = a.decay || b.decay ? { decay: geo(a.decay ?? 6, b.decay ?? 6, x), floor: lin(a.decay ? a.floor ?? 0 : 1, b.decay ? b.floor ?? 0 : 1, x) } : {}; return [{ kind: 'noise', filter: a.filter, freqRatio: geo(a.freqRatio, b.freqRatio, x), q: geo(a.q, b.q, x), gain, ...d, ...sh }]; }
  if (a.kind === 'wave' && b.kind === 'wave' && a.wave === b.wave) return [{ ...a, ratio: geo(a.ratio ?? 1, b.ratio ?? 1, x), detune: lin(a.detune ?? 0, b.detune ?? 0, x), gain, ...sh }];
  const p = asPartials(a, 24), q = asPartials(b, 24); if (p.kind !== 'partials' || q.kind !== 'partials') return [...morphSource(a, undefined, x), ...morphSource(undefined, b, x)];
  const scale = (l: typeof p) => l.partials.map((y) => ({ ...y, amplitude: y.amplitude * l.gain })); return [{ kind: 'partials', partials: morphPartials(scale(p), scale(q), x), gain: 1, detune: lin(p.detune ?? 0, q.detune ?? 0, x), ...sh }];
}
function morphRecipe(a: Recipe, b: Recipe, x: number): Recipe {
  const of = (r: Recipe, f: (l: Layer) => boolean) => r.layers.filter(f), pairs = (f: (l: Layer) => boolean) => { const p = of(a, f), q = of(b, f); return Array.from({ length: Math.max(p.length, q.length) }, (_, k) => morphSource(p[k], q[k], x)).flat(); };
  const lfo = (p: { rate: number; depth: number; delay?: number } | undefined, q: typeof p) => (p || q ? { rate: geo((p ?? q)!.rate, (q ?? p)!.rate, x), depth: lin(p?.depth ?? 0, q?.depth ?? 0, x), delay: lin((p ?? q)!.delay ?? 0, (q ?? p)!.delay ?? 0, x) } : undefined);
  const f = a.filter, g = b.filter, open = (y: NonNullable<Recipe['filter']>) => ({ ...y, base: y.type === 'lowpass' ? 40 : y.type === 'highpass' ? 0.06 : y.base, q: y.type === 'bandpass' ? 0.05 : 0, env: 0 }), u = f ?? (g && open(g)), v = g ?? (f && open(f));
  const body = [...(a.body ?? []).map((y, k) => { const z = b.body?.[k]; return z ? { hz: geo(y.hz, z.hz, x), q: geo(y.q, z.q, x), db: lin(y.db, z.db, x) } : { ...y, db: y.db * (1 - x) }; }), ...(b.body ?? []).slice(a.body?.length ?? 0).map((z) => ({ ...z, db: z.db * x }))];
  const vib = lfo(a.vibrato, b.vibrato), trem = lfo(a.tremolo, b.tremolo), fl = lfo(a.filterLfo, b.filterLfo), env = { a: geo(Math.max(0.001, a.env.a), Math.max(0.001, b.env.a), x), d: geo(a.env.d, b.env.d, x), s: lin(a.env.s, b.env.s, x), r: geo(a.env.r, b.env.r, x) };
  return { engine: a.engine, layers: [...pairs((l) => l.kind === 'partials' || l.kind === 'wave'), ...pairs((l) => l.kind === 'fm'), ...pairs((l) => l.kind === 'noise')].slice(0, 8), env, gain: geo(Math.max(1e-3, a.gain), Math.max(1e-3, b.gain), x), drive: lin(a.drive ?? 0, b.drive ?? 0, x), velToBright: lin(a.velToBright ?? 0, b.velToBright ?? 0, x), keyDecay: lin(a.keyDecay ?? 0, b.keyDecay ?? 0, x),
    ...(u && v ? { filter: { type: u.type, base: geo(u.base, v.base, x), q: lin(u.q, v.q, x), env: lin(u.env ?? 0, v.env ?? 0, x), envDecay: geo(u.envDecay ?? 0.3, v.envDecay ?? 0.3, x), keytrack: lin(u.keytrack ?? 1, v.keytrack ?? 1, x) } } : {}), ...(body.length ? { body } : {}), ...(vib ? { vibrato: vib } : {}), ...(trem ? { tremolo: trem } : {}), ...(fl ? { filterLfo: fl } : {}),
    ...(a.pitchEnv || b.pitchEnv ? { pitchEnv: { semis: lin(a.pitchEnv?.semis ?? 0, b.pitchEnv?.semis ?? 0, x), decay: geo(a.pitchEnv?.decay ?? b.pitchEnv!.decay, b.pitchEnv?.decay ?? a.pitchEnv!.decay, x) } } : {}) };
}
export type MorphMode = 'auto' | 'params' | 'blend';
/**
 * `x` 0 = A, 1 = B, both exactly. Same structure: every value moves (參數內插), one sound in between.
 * Different structure: both play and trade places at equal power (交叉混合). `how` says which it really was.
 */
export function morph(a: Instrument, b: Instrument, x: number, mode: MorphMode = 'auto'): Bred {
  const t = cl(Number.isFinite(x) ? x : 0, 0, 1), why = mismatch(a, b), blend = mode === 'blend' || !!why, how = blend ? '交叉混合' : '參數內插', notes = blend ? [`兩個聲音同時在響，一個退一個進，不是真的變形${why ? `：${why}` : ''}`] : ['每一個參數都在兩邊之間，是一個新的聲音，不是兩個聲音疊在一起'], detail = { x: t, how: blend ? 'blend' : 'params' };
  if (t === 0 || t === 1) { const s = t ? b : a; return born(a, b, structuredClone(s), how, notes, detail); }
  const n = t < 0.5 ? a : b, play: Instrument['play'] = { ...n.play, glide: lin(a.play.glide, b.play.glide, t), touch: lin(a.play.touch, b.play.touch, t), human: lin(a.play.human, b.play.human, t), range: [Math.min(a.play.range[0], b.play.range[0]), Math.max(a.play.range[1], b.play.range[1])], sweet: [Math.round(lin(a.play.sweet[0], b.play.sweet[0], t)), Math.round(lin(a.play.sweet[1], b.play.sweet[1], t))] };
  let out: Instrument; const fx = blendFx(a.fx, b.fx, t);
  if (blend) { const p = pool(a, b, Math.cos((t * Math.PI) / 2), Math.sin((t * Math.PI) / 2)); notes.push(...lostText(p.lost)); out = { ...structuredClone(a), layers: p.layers.map(bare), fx, trim: p.trim, play }; }
  else { const p = voices(a), q = voices(b); out = { ...structuredClone(a), layers: p.map((l, k) => { const m = q[k]; return { id: l.id, name: l.name, on: true, recipe: morphRecipe(l.recipe, m.recipe, t), gain: geo(Math.max(1e-3, l.gain), Math.max(1e-3, m.gain), t), pan: lin(l.pan, m.pan, t), semis: l.semis, cents: lin(l.cents, m.cents, t), delay: lin(l.delay, m.delay, t), ...zone(l, m, t) }; }), fx, trim: lin(a.trim, b.trim, t), play }; }
  return born(a, b, toLevel(safeInstrument(out), lin(levelGuess(a), levelGuess(b), t)), how, notes, detail);
}
const zone = (l: InstLayer, m: InstLayer, x: number) => { const lo = Math.round(lin(l.lo ?? 0, m.lo ?? 0, x)), hi = Math.round(lin(l.hi ?? 127, m.hi ?? 127, x)), vl = lin(l.velLo ?? 0, m.velLo ?? 0, x), vh = lin(l.velHi ?? 1, m.velHi ?? 1, x); return { ...(lo > 0 ? { lo } : {}), ...(hi < 127 ? { hi } : {}), ...(vl > 0 ? { velLo: vl } : {}), ...(vh < 1 ? { velHi: vh } : {}) }; };

export interface Compat { morph: 'params' | 'blend'; /** One sentence for the interface. */ text: string; ways: Array<{ id: string; name: string; ok: boolean; why: string }> }
/** What this pair can do together, and why not where it cannot. */
export function compat(a: Instrument, b: Instrument): Compat {
  const why = mismatch(a, b), n = voices(a).length + voices(b).length, twin = JSON.stringify([a.layers, a.fx]) === JSON.stringify([b.layers, b.fx]);
  return { morph: why ? 'blend' : 'params', text: twin ? '這兩個聲音一模一樣，配不出新的。' : why ? `${why}，所以中間地帶用交叉混合：兩個聲音同時在響。` : '結構相同，每個參數都可以走到兩邊之間。', ways: [
    { id: 'layer', name: '分層', ok: !twin, why: n > MAX_LAYERS ? `合起來有 ${n} 層，超過 ${MAX_LAYERS} 層，會放下最小聲的` : '兩邊完整保留' },
    ...TRAITS.map((t) => { const gs = t.genes ?? [], same = gs.length > 0 && gs.every((g) => JSON.stringify(copyGene(b, a, g)) === JSON.stringify(a)); return { id: t.id, name: t.name, ok: !twin && !same, why: same ? '這些特質兩邊本來就一樣' : t.about }; }),
    { id: 'params', name: '參數內插', ok: !twin && !why, why: why ?? '每個參數都有對應' }, { id: 'blend', name: '交叉混合', ok: !twin, why: '兩個聲音一起響，一個退一個進' },
  ] };
}
