/** What moves inside a held note. Three different things that are easy to mix up, and the small differences between one note and the next. */
import type { Recipe } from '@core/audio/recipe';
import type { Instrument } from '@kit/instrument';
import { speak } from '@kit/play';

export type MotionId = 'vibrato' | 'tremolo' | 'filter';
export interface Motion { rate: number; depth: number; delay: number }
interface MotionDef { id: MotionId; name: string; /** What it moves. */ moves: string; about: string; unit: string; rate: [number, number]; depth: [number, number]; delay: [number, number]; def: Motion }
export const MOTIONS: MotionDef[] = [
  { id: 'vibrato', name: '抖音', moves: '音高', about: '音高上上下下，音量不變。像唱歌時聲音的顫動。', unit: '音分', rate: [0.1, 12], depth: [0, 200], delay: [0, 3], def: { rate: 5.2, depth: 18, delay: 0.3 } },
  { id: 'tremolo', name: '音量起伏', moves: '音量', about: '音量大大小小，音高不變。慢的像呼吸，快的像顫動。', unit: '', rate: [0.05, 16], depth: [0, 0.95], delay: [0, 3], def: { rate: 4.2, depth: 0.35, delay: 0 } },
  { id: 'filter', name: '濾波移動', moves: '亮度', about: '濾波器自己開開合合，音高和音量大致不動，亮度一直在變。', unit: '音分', rate: [0.03, 10], depth: [0, 4000], delay: [0, 3], def: { rate: 0.35, depth: 900, delay: 0 } },
];
const defOf = (id: MotionId) => MOTIONS.find((m) => m.id === id)!, clamp = (x: number, [a, b]: [number, number], d: number) => (Number.isFinite(x) ? Math.min(b, Math.max(a, x)) : d);
const KEY = { vibrato: 'vibrato', tremolo: 'tremolo', filter: 'filterLfo' } as const;
const read = (r: Recipe, id: MotionId): Motion | null => { const m = r[KEY[id]]; return m && m.depth > 0 && (id !== 'filter' || r.filter) ? { rate: m.rate, depth: m.depth, delay: m.delay ?? 0 } : null; };
/** The three movements of one layer (the first that is on, if none is named). null = this one stands still. */
export function motionOf(i: Instrument, layerId?: string): Record<MotionId, Motion | null> { const l = i.layers.find((x) => (layerId ? x.id === layerId : x.on)) ?? i.layers[0]; return { vibrato: read(l.recipe, 'vibrato'), tremolo: read(l.recipe, 'tremolo'), filter: read(l.recipe, 'filter') }; }
/** Layers of one sound that move differently from each other: the interface should then show them one by one. */
export const motionDiffers = (i: Instrument, id: MotionId) => new Set(i.layers.filter((l) => l.on).map((l) => JSON.stringify(read(l.recipe, id)))).size > 1;
/** Set or remove one movement, on every layer or on one. A filter movement needs a filter, so an open one is added where there is none. */
export function withMotion(i: Instrument, id: MotionId, m: Partial<Motion> | null, layerId?: string): Instrument {
  const d = defOf(id);
  return { ...i, layers: i.layers.map((l) => {
    if (layerId && l.id !== layerId) return l; const { [KEY[id]]: had, ...rest } = l.recipe; if (!m) return had ? { ...l, recipe: rest as Recipe } : l;
    const now = had ? { rate: had.rate, depth: had.depth, delay: had.delay ?? 0 } : d.def, next = { rate: clamp(m.rate ?? now.rate, d.rate, d.def.rate), depth: clamp(m.depth ?? now.depth, d.depth, d.def.depth), delay: clamp(m.delay ?? now.delay, d.delay, 0) };
    return { ...l, recipe: { ...rest, ...(id === 'filter' && !l.recipe.filter ? { filter: { type: 'lowpass' as const, base: 5, q: 0.7, keytrack: 0.8 } } : {}), [KEY[id]]: next } as Recipe };
  }) };
}
/** One sentence about this movement as it is set now. */
export function motionText(id: MotionId, m: Motion | null): string {
  if (!m) return `${defOf(id).name}：沒有。`; const f = (x: number) => String(Number(x.toFixed(2))), pace = m.rate < 1 ? `每 ${f(1 / m.rate)} 秒一個來回` : `每秒 ${f(m.rate)} 次`, late = m.delay > 0.02 ? `，按下 ${f(m.delay)} 秒後才開始` : '';
  return id === 'vibrato' ? `音高${pace}，上下各 ${f(m.depth)} 音分${late}。100 音分是半音。` : id === 'tremolo' ? `音量${pace}，最小時剩 ${Math.round((1 - m.depth) * 100)}%${late}。` : `濾波器${pace}，切點上下各移 ${f(m.depth / 1200)} 個八度${late}。`;
}

// ── small differences between notes ──

export const HUMAN = { name: '人味', about: '每個音的力度、亮度、時間和音準有一點點不同。同一顆種子永遠演奏成一樣，換種子就換一位演奏者。不會改動你寫的音。' };
export const withHuman = (i: Instrument, amount: number, seed = i.play.seed): Instrument => ({ ...i, play: { ...i.play, human: Math.min(1, Math.max(0, Number.isFinite(amount) ? amount : 0)), seed: Math.max(0, Math.round(seed)) % 2 ** 31 } });
/** The next player: a new seed that follows from the old one, so undo and redo land on the same ones. */
export const nextSeed = (seed: number) => (Math.imul(seed ^ 0x5bd1e995, 48271) >>> 1) % 1_000_000;
/** What the first n notes really get: louder or softer (dB), sharper or flatter (cents), later (ms), brighter (−1…1). */
export function humanOf(i: Instrument, n = 8): Array<{ db: number; cents: number; ms: number; bright: number }> {
  const flat = speak({ ...i, play: { ...i.play, human: 0 } }, { d: 960, v: 0.75, p: 60 }, 100, 0); return Array.from({ length: n }, (_, k) => { const s = speak(i, { d: 960, v: 0.75, p: 60 }, 100, k); return { db: 20 * Math.log10(s.vel / flat.vel), cents: s.curve[0]?.[1] ?? 0, ms: s.late * 1000, bright: s.tone?.bright ?? 0 }; });
}
