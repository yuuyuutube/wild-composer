/**
 * Nine genes: every professional value belongs to exactly one of them (or to none: level, name, range).
 * Locks, inheritance, evolution and single resets all go through here, so "locked" means the same thing everywhere.
 */
import type { Layer, Recipe } from '@core/audio/recipe';
import { FX, fxDef, safeInstrument, type Fx, type FxKind, type InstLayer, type Instrument } from '@kit/instrument';
import type { GeneDef, GeneId } from './types';
import { secText, sourceName } from './params';

export const GENES: GeneDef[] = [
  { id: 'pitch', name: '音高', about: '移調、微調，還有起音時音高滑進來的樣子。' },
  { id: 'harmonics', name: '泛音', about: '有音高的聲源：波形、每根泛音的強度與衰減、失諧。' },
  { id: 'envelope', name: '生命週期', about: '起音、衰減、持續、放開後的尾音。' },
  { id: 'filter', name: '濾波與共鳴', about: '切掉或強調哪一段頻率，包含固定的共鳴與等化。' },
  { id: 'motion', name: '律動', about: '抖音、音量起伏、濾波移動、合唱，以及每個音的細小差異。' },
  { id: 'grain', name: '顆粒', about: '雜訊、敲擊的瞬間、飽和與磨損。' },
  { id: 'space', name: '空間', about: '房間、回聲與左右位置。' },
  { id: 'layers', name: '分層', about: '有幾層聲音，各自多大聲、在哪個音域和力度出現。' },
  { id: 'touch', name: '觸感', about: '輕彈和重彈差多少、一次幾個音、要不要滑音。' },
];
export const GENE_IDS = GENES.map((g) => g.id);
/** Genes that live inside each layer. */
const INNER: GeneId[] = ['pitch', 'harmonics', 'envelope', 'filter', 'motion', 'grain', 'touch'];
const FXS: Partial<Record<GeneId, FxKind[]>> = { filter: ['eq'], motion: ['chorus', 'flanger', 'phaser', 'tremolo'], grain: ['drive', 'crush', 'tape'], space: ['delay', 'reverb', 'pan'] };

const pick = (r: Recipe, ks: Array<keyof Recipe>) => Object.fromEntries(ks.filter((k) => r[k] !== undefined).map((k) => [k, r[k]]));
const drop = (r: Recipe, ks: Array<keyof Recipe>): Recipe => Object.fromEntries(Object.entries(r).filter(([k]) => !ks.includes(k as keyof Recipe))) as unknown as Recipe;
const OWN: Partial<Record<GeneId, Array<keyof Recipe>>> = { pitch: ['pitchEnv'], harmonics: ['gain', 'gm'], envelope: ['env', 'keyDecay'], filter: ['filter', 'body'], motion: ['vibrato', 'tremolo', 'filterLfo'], grain: ['drive'], touch: ['velToBright'] };
const SEAT: Array<keyof InstLayer> = ['id', 'name', 'on', 'gain', 'pan', 'delay', 'lo', 'hi', 'velLo', 'velHi'];
const seat = (l: InstLayer) => Object.fromEntries(SEAT.filter((k) => l[k] !== undefined).map((k) => [k, l[k]]));
const isNoise = (l: Layer) => l.kind === 'noise';
/** Put `mine` where the sources of that kind were, extra ones at the end. */
const weave = (all: Layer[], mine: Layer[], noise: boolean): Layer[] => { const q = [...mine], o = all.flatMap((l) => (isNoise(l) === noise ? (q.length ? [q.shift()!] : []) : [l])); return [...o, ...q]; };

function putInner(to: InstLayer, from: InstLayer, g: GeneId): InstLayer {
  let c = { ...drop(to.recipe, OWN[g] ?? []), ...pick(from.recipe, OWN[g] ?? []) } as Recipe;
  if (g === 'harmonics' || g === 'grain') { const n = g === 'grain', ls = weave(c.layers, from.recipe.layers.filter((l) => isNoise(l) === n), n); if (ls.length) c = { ...c, layers: ls }; }
  return { ...to, recipe: c, ...(g === 'pitch' ? { semis: from.semis, cents: from.cents } : {}) };
}
function putFx(to: Fx[], from: Fx[], ks: FxKind[]): Fx[] {
  const q = from.filter((f) => ks.includes(f.kind)), o = to.flatMap((f) => (ks.includes(f.kind) ? (q.length ? [q.shift()!] : []) : [f])), at = (k: FxKind) => FX.findIndex((d) => d.kind === k);
  for (const f of q) { const i = o.findIndex((x) => at(x.kind) > at(f.kind)); if (i < 0) o.push(f); else o.splice(i, 0, f); } return o;
}
function putOuter(to: Instrument, from: Instrument, g: GeneId): Instrument {
  const ks = FXS[g], a = ks ? { ...to, fx: putFx(to.fx, from.fx, ks) } : to, p = from.play;
  if (g === 'motion') return { ...a, play: { ...a.play, human: p.human, seed: p.seed } };
  if (g === 'touch') return { ...a, play: { ...a.play, touch: p.touch, voices: p.voices, glide: p.glide, polyphony: p.polyphony } };
  return a;
}
const stable = (x: unknown): unknown => (Array.isArray(x) ? x.map(stable) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, stable(v)])) : x);
/** The data of one gene as text: two sounds have the same gene exactly when these are equal. */
export function geneKey(i: Instrument, g: GeneId): string {
  const fx = i.fx.filter((f) => FXS[g]?.includes(f.kind)), p = i.play;
  if (g === 'layers') return JSON.stringify(i.layers.map((l) => stable(seat(l))));
  return JSON.stringify(stable([INNER.includes(g) ? i.layers.map((l) => [pick(l.recipe, OWN[g] ?? []), g === 'harmonics' || g === 'grain' ? l.recipe.layers.filter((s) => isNoise(s) === (g === 'grain')) : 0, g === 'pitch' ? [l.semis, l.cents] : 0]) : 0, fx, g === 'motion' ? [p.human, p.seed] : g === 'touch' ? [p.touch, p.voices, p.glide, p.polyphony] : 0]));
}
/** Same number of layers: copy a gene exactly, layer by layer. */
export function copyGene(from: Instrument, to: Instrument, g: GeneId): Instrument {
  if (g === 'layers') return { ...to, layers: from.layers.map((l, k) => ({ ...seat(l), semis: (to.layers[k] ?? l).semis, cents: (to.layers[k] ?? l).cents, recipe: (to.layers[k] ?? l).recipe }) as InstLayer) };
  const a = INNER.includes(g) ? { ...to, layers: to.layers.map((l, k) => putInner(l, from.layers[k] ?? from.layers[from.layers.length - 1], g)) } : to; return putOuter(a, from, g);
}
/**
 * `to` with one gene of `from`. Layer 1 takes from layer 1 and so on; extra layers of `to` take from the last layer of `from`.
 * Layers: `to` keeps its first voice and gets the further voices of `from` whole, because a layer without its voice means nothing.
 */
export function takeGene(from: Instrument, to: Instrument, g: GeneId): Instrument {
  if (g === 'layers') { const ids = new Set(to.layers.slice(0, 1).map((l) => l.id)), more = from.layers.slice(1).map((l) => { let id = l.id; while (ids.has(id)) id += 'b'; ids.add(id); return { ...structuredClone(l), id }; }), f = seat(from.layers[0]); return safeInstrument({ ...to, layers: [{ ...to.layers[0], ...f, id: to.layers[0].id, name: to.layers[0].name }, ...more] }); }
  return safeInstrument(structuredClone(copyGene(from, to, g)));
}
/**
 * `after`, except that every locked gene is exactly what it was in `before`.
 * If a gene that lives inside the layers is locked, the number of layers cannot change either.
 */
export function keep(locks: readonly GeneId[], before: Instrument, after: Instrument): Instrument {
  if (!locks.length) return after; let o = after;
  const same = before.layers.length === after.layers.length && before.layers.every((l, k) => l.id === after.layers[k].id);
  if (!same && locks.some((g) => g === 'layers' || INNER.includes(g))) { const twin = (l: InstLayer, k: number) => after.layers.find((x) => x.id === l.id) ?? after.layers[Math.min(k, after.layers.length - 1)]; o = { ...after, layers: before.layers.map((l, k) => { const t = twin(l, k); return { ...t, id: l.id, name: l.name }; }) }; if (!locks.includes('layers')) o = copyGene({ ...before, layers: before.layers.map((l, k) => { const t = after.layers.find((x) => x.id === l.id); return t ? { ...t } : { ...l, gain: Math.min(l.gain, after.layers[Math.min(k, after.layers.length - 1)].gain) }; }) }, o, 'layers'); }
  for (const g of locks) o = copyGene(before, o, g); return o;
}
export const sameGene = (a: Instrument, b: Instrument, g: GeneId) => geneKey(a, g) === geneKey(b, g);

export interface Gene { id: GeneId; /** Equal text = equal gene. */ key: string; /** One short line about what it is now. */ text: string }
const T: Record<GeneId, (i: Instrument, l: InstLayer) => string> = {
  pitch: (_, l) => [l.semis || l.cents ? `移 ${l.semis} 半音${l.cents ? ` ${Math.round(l.cents)} 音分` : ''}` : '照譜面', l.recipe.pitchEnv && Math.abs(l.recipe.pitchEnv.semis) > 0.05 ? `從${l.recipe.pitchEnv.semis > 0 ? '上' : '下'}面滑進來` : ''].filter(Boolean).join('，'),
  harmonics: (_, l) => { const s = l.recipe.layers.filter((x) => !isNoise(x)); return s.length ? [...new Set(s.map((x) => (x.kind === 'partials' ? `${x.partials.length} 根泛音` : sourceName(x))))].slice(0, 3).join('＋') : '沒有固定音高的聲源'; },
  envelope: (_, l) => `起音 ${secText(l.recipe.env.a)}，${l.recipe.env.s < 0.02 ? `${secText(l.recipe.env.d)} 內消失` : `停在 ${Math.round(l.recipe.env.s * 100)}%`}，尾音 ${secText(l.recipe.env.r)}`,
  filter: (_, l) => { const f = l.recipe.filter, b = l.recipe.body?.length ?? 0; return [f ? { lowpass: '低通', highpass: '高通', bandpass: '帶通' }[f.type] : '沒有濾波', b ? `${b} 個共鳴` : ''].filter(Boolean).join('，'); },
  motion: (i, l) => [l.recipe.vibrato?.depth ? '抖音' : '', l.recipe.tremolo?.depth ? '音量起伏' : '', l.recipe.filter && l.recipe.filterLfo?.depth ? '濾波移動' : '', ...fxNames(i, 'motion')].filter(Boolean).join('、') || '靜止',
  grain: (i, l) => { const n = l.recipe.layers.filter((x) => x.kind === 'noise'); return [n.some((x) => x.kind === 'noise' && !(x.decay && x.decay < 0.15 && !x.floor)) ? '持續的雜訊' : '', n.some((x) => x.kind === 'noise' && x.decay && x.decay < 0.15 && !x.floor) ? '起音的碰撞' : '', l.recipe.drive ? '飽和' : '', ...fxNames(i, 'grain')].filter(Boolean).join('、') || '乾淨'; },
  space: (i) => fxNames(i, 'space').join('、') || '沒有空間',
  layers: (i) => `${i.layers.filter((l) => l.on).length} 層`,
  touch: (i) => `力度反應 ${Math.round(i.play.touch * 100)}%，${i.play.voices === 'mono' ? `一次一個音${i.play.glide > 0.004 ? '、會滑' : ''}` : '可以疊音'}`,
};
const fxNames = (i: Instrument, g: GeneId) => i.fx.filter((f) => f.on && f.wet > 0 && FXS[g]?.includes(f.kind)).map((f) => fxDef(f.kind).name);
export const genesOf = (i: Instrument): Record<GeneId, Gene> => Object.fromEntries(GENE_IDS.map((g) => [g, { id: g, key: geneKey(i, g), text: T[g](i, i.layers[0]) }])) as Record<GeneId, Gene>;
/** Which gene a professional value belongs to (null: level, range and other values no gene owns). */
export function geneOfPath(path: string, i: Instrument): GeneId | null {
  const fx = /^fx\.(\w+)/.exec(path)?.[1] as FxKind | undefined; if (fx) return (Object.keys(FXS) as GeneId[]).find((g) => FXS[g]!.includes(fx)) ?? null;
  if (path.startsWith('play.')) return /touch|voices|glide|polyphony/.test(path) ? 'touch' : /human|seed/.test(path) ? 'motion' : null; if (!path.startsWith('layers.')) return null;
  const at = path.indexOf('.recipe.'); if (at < 0) return /\.(semis|cents)$/.test(path) ? 'pitch' : 'layers'; const k = path.slice(at + 8), s = /^layers\.(\d+)/.exec(k), id = path.slice(7, at);
  if (s) return i.layers.find((l) => l.id === id)?.recipe.layers[Number(s[1])]?.kind === 'noise' ? 'grain' : 'harmonics'; return (Object.keys(OWN) as GeneId[]).find((g) => OWN[g]!.includes(k.split('.')[0] as keyof Recipe)) ?? null;
}
