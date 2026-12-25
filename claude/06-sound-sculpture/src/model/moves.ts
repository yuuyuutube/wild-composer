/**
 * Hand tools for changing a sound, and the one gate every generated sound passes through.
 * The tools write on a working copy; `gather` makes the copies, enforces locks, matches level, and throws away anything
 * that did not really change, sounds like another candidate, or does not do what its sentence says.
 */
import { makeRng, type Rng } from '@core/domain/rng';
import type { Layer, Recipe, RichPartial } from '@core/audio/recipe';
import { makeFx, safeInstrument, type Fx, type FxKind, type InstLayer, type Instrument, child } from '@kit/instrument';
import { levelGuess, distance, factsOf, printOf, waveHarmonic, type Facts, type Print } from './acoustics';
import { skinOf, withSkin } from '../library/skins';
import { GENE_IDS, geneKey, keep } from './genes';
import { describe, fresh, sameLevel } from './macros';
import { secText } from './params';
import type { Candidate, GeneId } from './types';

export const cl = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const r3 = (x: number) => Math.round(x * 1000) / 1000;
export const voices = (i: Instrument) => i.layers.filter((l) => l.on);
const power = (l: InstLayer) => l.gain * l.recipe.gain * Math.max(0.01, ...l.recipe.layers.map(sizeOf));
/** The layer that carries the note. */
export const mainOf = (i: Instrument): InstLayer => (voices(i).length ? voices(i) : i.layers).reduce((a, b) => (power(b) * (b.semis > 0 ? 0.3 : 1) > power(a) * (a.semis > 0 ? 0.3 : 1) ? b : a));
export const sizeOf = (l: Layer) => (l.kind === 'partials' ? Math.max(0, ...l.partials.map((p) => p.amplitude)) * l.gain : l.kind === 'noise' ? l.gain * 0.3 : l.gain);
export const refOf = (r: Recipe) => cl(Math.max(0.05, ...r.layers.filter((l) => l.kind !== 'noise').map(sizeOf)), 0.1, 1.2);
export const isHit = (l: Layer) => l.kind === 'noise' && !!l.decay && l.decay <= 0.15 && (l.floor ?? 0) < 0.05;
export const each = (i: Instrument, f: (r: Recipe, l: InstLayer) => void) => i.layers.forEach((l) => f(l.recipe, l));
const room = (r: Recipe) => r.layers.length < 8;

// ── time ──
export const attack = (i: Instrument, sec: number, how: 'atLeast' | 'atMost' = 'atLeast') => each(i, (r) => { r.env.a = r3(how === 'atLeast' ? Math.max(r.env.a, sec) : Math.min(r.env.a, sec)); });
export const life = (i: Instrument, o: { d?: number; r?: number; s?: (s: number) => number; own?: number }) => each(i, (r) => { r.env.d = r3(cl(r.env.d * (o.d ?? 1), 0.03, 14)); r.env.r = r3(cl(r.env.r * (o.r ?? 1), 0.02, 9)); if (o.s) r.env.s = r3(cl(o.s(r.env.s), 0, 1)); if (o.own) for (const l of r.layers) if (l.kind === 'partials') for (const p of l.partials) if (p.decay && p.decay > 0.1) p.decay = r3(p.decay * o.own); });
/** Let a struck or plucked sound go on: its partials stop fading and the level is held. */
export const sustain = (i: Instrument, s: number) => each(i, (r) => { r.env.s = r3(Math.max(r.env.s, s)); r.env.r = r3(Math.max(r.env.r, 0.15)); for (const l of r.layers) if (l.kind === 'partials') for (const p of l.partials) if (p.decay) { if (p.decay > 0.25 && p.ratio < 9) { p.amplitude = r3(p.amplitude / (1 + 0.25 / p.decay)); delete p.decay; } } });
// ── spectrum ──
export const cutoff = (i: Instrument, oct: number, o: { q?: number; floor?: number } = {}) => each(i, (r) => { const f = (r.filter ??= oct < 0 ? { type: 'lowpass', base: 9, q: 0.6, keytrack: 0.85 } : { type: 'lowpass', base: 14, q: 0.4, keytrack: 0.85 }); if (f.type === 'lowpass') f.base = r3(cl(f.base * 2 ** oct, o.floor ?? 0.9, 60)); else f.base = r3(cl(f.base * 2 ** (oct * 0.5), 0.2, 40)); if (o.q !== undefined && f.type !== 'bandpass') f.q = o.q; });
export const sweep = (i: Instrument, env: number, decay: number, base?: number, q?: number) => each(i, (r) => { const f = (r.filter ??= { type: 'lowpass', base: 6, q: 0.7, keytrack: 0.8 }); if (f.type !== 'lowpass') return; f.env = r3(env); f.envDecay = r3(decay); if (base !== undefined) f.base = r3(Math.min(f.base, base)); if (q !== undefined) f.q = q; });
export const tilt = (i: Instrument, e: number) => each(i, (r) => { for (const l of r.layers) { if (l.kind === 'partials') for (const p of l.partials) if (p.ratio > 1) p.amplitude = r3(Math.min(1.6, p.amplitude * p.ratio ** e)); if (l.kind === 'fm') l.index = r3(cl(l.index * 2 ** (e * 1.2), 0, 12)); } });
export const resonate = (i: Instrument, hz: number, q: number, db: number) => each(i, (r) => { const b = (r.body ??= []); if (b.length >= 6) b.pop(); b.push({ hz: Math.round(cl(hz, 40, 14000)), q: r3(q), db: r3(db) }); });
/** Any wave as partials, so it can be reshaped. */
export const asPartials = (l: Layer, n = 16): Layer => { if (l.kind !== 'wave') return l; const k = l.ratio ?? 1; return { kind: 'partials', partials: Array.from({ length: n }, (_, j) => j + 1).filter((h) => waveHarmonic(l.wave, h) && h * k <= 64).map((h) => ({ ratio: r3(h * k), amplitude: r3(Math.abs(waveHarmonic(l.wave, h))) })), gain: l.gain, ...(l.detune ? { detune: l.detune } : {}), ...(l.shape ? { shape: l.shape } : {}) }; };
export const reshape = (i: Instrument, f: (p: RichPartial) => RichPartial | null, main = false) => { const m = mainOf(i); i.layers.forEach((l) => { if (main && l !== m) return; l.recipe.layers = l.recipe.layers.map((x) => { const y = asPartials(x); if (y.kind !== 'partials') return y; const ps = y.partials.flatMap((p) => { const q = f({ ...p }); return q ? [{ ...q, ratio: r3(cl(q.ratio, 0.05, 64)), amplitude: r3(cl(q.amplitude, 0, 1.6)), ...(q.decay ? { decay: r3(q.decay) } : {}) }] : []; }); return ps.length ? { ...y, partials: ps } : y; }); }); };
export const addPartials = (i: Instrument, ps: RichPartial[], gain: number, x: { shape?: Layer['shape']; detune?: number } = {}) => { const r = mainOf(i).recipe; if (room(r)) r.layers.push({ kind: 'partials', partials: ps.map((p) => ({ ...p, amplitude: r3(p.amplitude) })), gain: r3(gain * refOf(r)), ...x }); };
/** Replace every pitched source of the main layer. */
export const setSource = (i: Instrument, ls: Layer[]) => { const r = mainOf(i).recipe, top = refOf(r), k = top / Math.max(0.05, ...ls.map(sizeOf)); r.layers = [...ls.map((l) => ({ ...l, gain: r3(l.gain * k) })), ...r.layers.filter((l) => l.kind === 'noise')]; };
export const detune = (i: Instrument, c: number, gain = 0.6) => { const r = mainOf(i).recipe, m = r.layers.filter((l) => l.kind === 'partials' || l.kind === 'wave').sort((a, b) => sizeOf(b) - sizeOf(a))[0]; if (!m) return false; for (const s of [-1, 1]) if (room(r)) r.layers.push({ ...structuredClone(m), detune: r3((m.detune ?? 0) + s * c), gain: r3(m.gain * gain) }); return true; };
// ── grain ──
export const hits = (i: Instrument, k: number) => { let n = 0; each(i, (r) => { for (const l of r.layers) if (isHit(l)) { l.gain = r3(Math.min(10, l.gain * k)); n++; } }); return n; };
export const air = (i: Instrument, k: number) => { let n = 0; each(i, (r) => { for (const l of r.layers) if (l.kind === 'noise' && !isHit(l)) { l.gain = r3(Math.min(10, l.gain * k)); n++; } }); return n; };
export const noise = (i: Instrument, filter: 'bandpass' | 'highpass' | 'lowpass', freqRatio: number, q: number, gain: number, x: { decay?: number; floor?: number; shape?: Layer['shape'] } = {}) => { const r = mainOf(i).recipe; if (room(r)) r.layers.push({ kind: 'noise', filter, freqRatio, q, gain: r3(gain * refOf(r)), ...x }); };
export const drive = (i: Instrument, d: number) => each(i, (r) => { r.drive = r3(cl(d, 0, 1.6)); });
// ── movement ──
export const vibrato = (i: Instrument, rate: number, depth: number, delay: number) => each(i, (r) => { r.vibrato = { rate: r3(rate), depth: r3(depth), delay: r3(delay) }; });
export const tremolo = (i: Instrument, rate: number, depth: number, delay = 0) => each(i, (r) => { r.tremolo = { rate: r3(rate), depth: r3(cl(depth, 0, 0.92)), ...(delay ? { delay } : {}) }; });
export const wander = (i: Instrument, rate: number, depth: number) => each(i, (r) => { if (r.filter) r.filterLfo = { rate: r3(rate), depth: Math.round(depth) }; });
export const bend = (i: Instrument, semis: number, decay: number) => each(i, (r) => { r.pitchEnv = { semis: r3(semis), decay: r3(decay) }; });
export const effect = (i: Instrument, k: FxKind, p: Record<string, number>, wet: number) => { const had = i.fx.findIndex((f) => f.kind === k), f: Fx = makeFx(k, p, r3(wet)); if (had >= 0) i.fx[had] = { ...f, p: { ...i.fx[had].p, ...p } }; else { const order: FxKind[] = ['eq', 'drive', 'crush', 'tape', 'chorus', 'flanger', 'phaser', 'tremolo', 'delay', 'reverb', 'pan'], at = i.fx.findIndex((x) => order.indexOf(x.kind) > order.indexOf(k)); if (at < 0) i.fx.push(f); else i.fx.splice(at, 0, f); } };
export const wetOf = (i: Instrument, k: FxKind) => i.fx.find((f) => f.kind === k && f.on)?.wet ?? 0;
export const f0Of = (i: Instrument) => 440 * 2 ** (((i.play.sweet[0] + i.play.sweet[1]) / 2 - 69) / 12);

// ── words made from the finished sound ──
type Say = (a: Instrument, b: Instrument) => string;
const R = (i: Instrument) => mainOf(i).recipe, pctOf = (x: number) => `${Math.round(x * 100)}%`;
const from = (a: string, b: string) => (a === b ? b : `從 ${a} 到 ${b}`);
export const say = { attack: ((a, b) => `起音${from(secText(R(a).env.a), secText(R(b).env.a))}`) as Say, tail: ((a, b) => `尾音${from(secText(R(a).env.r), secText(R(b).env.r))}`) as Say, hold: ((a, b) => `持續音量${from(pctOf(R(a).env.s), pctOf(R(b).env.s))}`) as Say };

// ── the gate ──
export interface Move { id: string; /** Genes it writes on: if one is locked, this move is not offered. */ genes: GeneId[]; /** Change the copy. false = makes no sense for this sound. */ do: (i: Instrument, k: number, r: Rng) => void | false; why: string | Say }
export interface Gate { seed: number; locks?: readonly GeneId[]; n?: number; strength?: number; how: string; detail?: Record<string, unknown>; /** > 0 when the result really went where the direction points. */ goal?: (a: Facts, b: Facts, pa: Print, pb: Print) => boolean; /** Least audible change, and least difference between two candidates (units of `distance`). */ min?: number; apart?: number; others?: Instrument[]; /** Nothing outside the genes a move names may change at all. */ strict?: boolean }
export const shuffle = <T,>(xs: readonly T[], r: Rng): T[] => { const o = [...xs]; for (let k = o.length - 1; k > 0; k--) { const j = r.int(0, k); [o[k], o[j]] = [o[j], o[k]]; } return o; };
/** Safe, level-matched and honest about locks: what every generated sound goes through. Null when a lock could not be kept, or when so little is left that no trim brings it back. */
export function finish(of: Instrument, made: Instrument, locks: readonly GeneId[]): Instrument | null { const s = keep(locks, of, safeInstrument(made)), t = safeInstrument(sameLevel(of, { ...s, trim: of.trim })); return locks.every((g) => geneKey(t, g) === geneKey(of, g)) && Math.abs(levelGuess(t) - levelGuess(of)) < 2 ? t : null; }
export function gather(of: Instrument, moves: Move[], o: Gate): Candidate[] {
  const r = makeRng(o.seed), locks = o.locks ?? [], n = o.n ?? 4, base = fresh(of), pa = printOf(base), fa = factsOf(base), out: Array<Candidate & { p: Print }> = [], min = o.min ?? 1.6, apart = o.apart ?? 1.8;
  const open = shuffle(moves.filter((m) => !m.genes.some((g) => locks.includes(g))), r), start = cl(o.strength ?? 0.5, 0.05, 1);
  let left = 99;
  const attempt = (ms: Move[], k0: number, gap: number, need = min * (0.5 + start)): boolean => {
    if (--left < 0) return false;
    for (const push of [1, 1.35, 1.8]) {
      const c = structuredClone(base), k = cl(k0 * push * r.range(0.88, 1.12), 0.05, 1.25); if (ms.some((m) => m.do(c, k, r) === false)) return false;
      const b = finish(base, c, o.strict ? GENE_IDS.filter((g) => !ms.some((m) => m.genes.includes(g))) : locks); if (!b) return false; const p = printOf(b); if (distance(pa, p) < need) continue; if (o.goal && !o.goal(fa, factsOf(b), pa, p)) continue; if (out.some((x) => distance(x.p, p) < gap)) continue;
      const why = ms.map((m) => (typeof m.why === 'string' ? m.why : m.why(base, b))).join('，'), inst = withSkin(child(b, o.how, { name: of.name, lineage: null }, []), skinOf(of)); inst.lineage = { how: o.how, parents: [of, ...(o.others ?? [])].map((x) => ({ id: x.id, name: x.name })), detail: { ...o.detail, move: ms.map((m) => m.id).join('+'), seed: o.seed }, at: inst.createdAt };
      out.push({ inst, why: `${why}。`, changes: describe(base, inst), p }); return true;
    } return false;
  };
  for (const m of open) { if (out.length >= n) break; attempt([m], start, apart); }
  // still short: two moves at once (a limited number of tries: better a short honest list than a long wait)
  left = 10; for (let a = 0; a < open.length && out.length < n; a++) for (let b = a + 1; b < open.length && out.length < n; b++) if (!open[a].genes.some((g) => open[b].genes.includes(g))) attempt([open[a], open[b]], start * 0.85, apart);
  // nearly there already (a mist asked to be softer), or few genes left open: go all the way, then let moves share a gene
  left = 99; if (out.length < 3) for (const m of open) { if (out.length >= n) break; if (!out.some((x) => x.inst.lineage?.detail?.move === m.id)) attempt([m], 1, apart * 0.6, min * 0.6); }
  left = 10; if (out.length < 3) for (let a = 0; a < open.length && out.length < 3; a++) for (let b = a + 1; b < open.length && out.length < 3; b++) attempt([open[a], open[b]], Math.max(start, 0.75), apart * 0.6, min * 0.6);
  return out.map(({ p: _p, ...c }) => c);
}
