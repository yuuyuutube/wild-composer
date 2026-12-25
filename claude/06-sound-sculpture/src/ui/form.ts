/**
 * SOUND FORM: how a sound becomes a vessel on a potter's wheel. An artistic mapping, not a measurement:
 *   up the side = time, width = loudness (attack → decay → held → let go)
 *   cross-section = harmonics; ones that do not fit a whole turn twist the ribs and leave a seam
 *   surface = material (skins.ts), specks = noise, leaning = vibrato, breathing = tremolo, height of the shine = filter
 *   a second vessel behind = another layer, rings on the ground = room, faint copies = delay
 * Same instrument → same vessel, always. Drawing takes every clock from its caller.
 */
import type { Instrument, InstLayer } from '@kit/instrument';
import type { Layer, Recipe } from '@core/audio/recipe';
import { pitchToHz } from '@core/domain/music';
import type { Skin } from '../model/types';
import { hash, SKINS, Surf, ACCENT, INK, PAPER } from './skins';

export type Env = Recipe['env'];
/** Partial number k around the vessel, its phase, and how deep it cuts at each row (bottom → top). */
export interface Rib { k: number; phase: number; amp: number[] }
export interface Look {
  skin: Skin; env: Env;
  /** Height of attack, decay, held part, release, in units. */
  seg: [number, number, number, number]; size: number;
  /** Low sounds are wide, high ones slim. */
  girth: number;
  /** Radius 0…1 per row, bottom → top; `life` = how much of the sound is left on its own, before the envelope. */
  rad: number[]; life: number[];
  ribs: Rib[]; /** 0…1: share of the sound that fits no whole turn. */ open: number; twist: number;
  /** Noise share per row. */
  grain: number[];
  sway: { rate: number; depth: number; delay: number } | null;
  breath: { rate: number; depth: number; delay: number } | null;
  shine: { at: number; rate: number; depth: number };
  /** Rows cut into steps (bit crushing). */
  steps: number;
  /** Second outline (chorus and friends). */
  twin: number; pan: number;
  pool: { size: number; wet: number } | null;
  echo: { gap: number; back: number; wet: number; cross: number } | null;
  behind: Look[]; seed: number;
  /** Crossbreeding: the other skin covers the vessel from the top down to height `at`. */
  graft?: { skin: Skin; at: number };
}
export interface NoteState { /** Seconds since it started. */ age: number; held: boolean; /** Seconds since it was let go (0 while held). */ released: number }
export type HandleId = 'a' | 'd' | 's' | 'r';
export interface DrawState {
  spin: number; notes: NoteState[]; /** Seconds, for sway, breath and other slow movement. */ wobbleT: number;
  level: number; reduced: boolean;
  /** Show the places to pinch; `active` is the one under the hand. */
  handles: boolean; active: HandleId | null;
  /** 0…1 per handle: how far it sticks out while saying hello. */
  hint?: number[]; press?: number; wheel?: boolean; ground?: boolean;
}
export interface Box { x: number; y: number; w: number; h: number }
export const REST: DrawState = { spin: 0.5, notes: [], wobbleT: 0, level: 0, reduced: true, handles: false, active: null };

/** Rows up the side and columns around it. */
export const N = 72, M = 96;
const PAGE = '#eeeae2', NECK = 0.17, clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x)), S = (f: number) => f * f * (3 - 2 * f), lerp = (a: number, b: number, x: number) => a + (b - a) * x;

// ── time ⇄ height ──
// Each stretch has its own logarithmic ruler, so a 5 ms attack can be seen and held next to a 6 s release.
const TAU = 0.015;
const RULE = { a: [1.25, 0.82, 10], d: [0.8, 0.95, 20], r: [0.7, 0.92, 12] } as const;
export const heightOf = (p: 'a' | 'd' | 'r', sec: number) => RULE[p][0] + RULE[p][1] * Math.log1p(Math.max(0, sec) / TAU);
export const secondsOf = (p: 'a' | 'd' | 'r', h: number) => clamp(TAU * Math.expm1(Math.max(0, h - RULE[p][0]) / RULE[p][1]), 0, RULE[p][2]);
const holdOf = (s: number) => 1.6 + 1.5 * s;
/** Seconds of holding that the held part of the vessel stands for. */
const HOLD = 1.6;
const segOf = (e: Env): Look['seg'] => [heightOf('a', e.a), heightOf('d', e.d), holdOf(e.s), heightOf('r', e.r)];
/** Row fraction 0…1 → which stretch and how far into it. */
function stretch(l: Pick<Look, 'seg' | 'size'>, u: number): [number, number] {
  let h = u * l.size; for (let i = 0; i < 3; i++) { if (h <= l.seg[i]) return [i, h / l.seg[i]]; h -= l.seg[i]; } return [3, clamp(h / l.seg[3], 0, 1)];
}
const part = (f: number, sec: number) => (sec <= 0 ? 0 : TAU * Math.expm1(f * Math.log1p(sec / TAU)));
const partInv = (t: number, sec: number) => (sec <= 0 ? 1 : clamp(Math.log1p(Math.max(0, t) / TAU) / Math.log1p(sec / TAU), 0, 1));
function secondsAt(l: Pick<Look, 'seg' | 'size' | 'env'>, u: number): number {
  const [i, f] = stretch(l, u), e = l.env;
  return i === 0 ? part(f, e.a) : i === 1 ? e.a + part(f, e.d) : e.a + e.d + (i === 2 ? f * HOLD : HOLD + part(f, e.r));
}
/** Envelope level by height: the real corner points, joined the way a hand would throw them. */
function levelAt(l: Pick<Look, 'seg' | 'size' | 'env'>, u: number): number {
  const [i, f] = stretch(l, u), { a, s } = l.env;
  if (i === 0) { const slow = clamp(Math.log(Math.max(a, 0.02) / 0.02) / Math.log(60), 0, 1); return lerp(Math.sin(Math.PI * (0.13 + f * 0.37)) ** 0.9, S(f) ** 1.15, slow); }
  if (i === 1) return 1 - (1 - s) * S(f ** 0.95);
  // a sound that stops at once is cut off wide open; one that fades is drawn in to a narrow neck
  return i === 2 ? s : s * (1 - S(f ** 1.1) * clamp(Math.log1p(l.env.r / 0.03) / 4.2, 0.12, 1));
}

/** A small turned foot, so even the slowest beginning has something to stand on. */
const footAt = (h: number) => 0.44 - 0.27 * S(clamp((h - 0.08) / 0.72, 0, 1));

// ── what is inside a voice at a moment ──
interface Tone { k: number; amp: (t: number) => number }
const J: Array<(x: number) => number> = Array.from({ length: 5 }, (_, n) => (x: number) => { let s = 0, f = 1; for (let i = 1; i <= n; i++) f *= i; for (let m = 0, t = (x / 2) ** n / f; m < 14; m++) { s += t; t *= -((x / 2) ** 2) / ((m + 1) * (m + 1 + n)); } return Math.abs(s); });
const shaped = (y: Layer) => { const p = y.shape; if (!p) return () => 1; const a = p.a ?? 0, d = p.d ?? 0.5, s = p.s ?? 1; return (t: number) => (t < a ? t / a : s + (1 - s) * Math.exp((-3 * (t - a)) / Math.max(0.005, d))); };
function tonesOf(r: Recipe): { tones: Tone[]; noise: (t: number) => number } {
  const tones: Tone[] = [], hiss: Array<(t: number) => number> = [];
  for (const y of r.layers) {
    const sh = shaped(y), g = y.gain;
    if (y.kind === 'partials') for (const p of y.partials) tones.push({ k: p.ratio, amp: (t) => g * p.amplitude * sh(t) * (p.decay ? Math.exp((-3 * t) / p.decay) : 1) });
    else if (y.kind === 'wave') for (let n = 1; n <= 14; n++) { const w = y.wave === 'sawtooth' ? 1 / n : n % 2 ? (y.wave === 'square' ? 1 / n : 1 / n ** 2) : 0; if (w) tones.push({ k: n * (y.ratio ?? 1), amp: (t) => g * 0.62 * w * sh(t) }); }
    else if (y.kind === 'fm') {
      const c = y.carrier ?? 1, idx = (t: number) => { const s = y.indexSustain ?? 0.3; return y.index * (s + (1 - s) * Math.exp((-3 * t) / Math.max(0.01, y.indexDecay ?? 0.5))); };
      for (let n = -4; n <= 4; n++) { const k = Math.abs(c + n * y.ratio); if (k > 0.04) tones.push({ k, amp: (t) => g * J[Math.abs(n)](Math.min(9, idx(t))) * sh(t) }); }
    } else { const w = g * 0.5 * Math.sqrt(Math.min(1, y.freqRatio / (Math.max(0.3, y.q) * 14))), fl = y.floor ?? 0; hiss.push((t) => w * sh(t) * (y.decay ? fl + (1 - fl) * Math.exp((-3 * t) / y.decay) : 1)); }
  }
  return { tones, noise: (t) => hiss.reduce((s, f) => s + f(t), 0) };
}
/** Filter and fixed resonances at one moment, by harmonic number. */
function colour(r: Recipe, hz: number) {
  const f = r.filter;
  return (k: number, t: number) => {
    let g = 1;
    if (f) { const cut = f.base * (1 + (f.env ?? 0) * Math.exp((-3 * t) / Math.max(0.02, f.envDecay ?? 0.3))), x = k / Math.max(0.05, cut); g *= f.type === 'lowpass' ? 1 / Math.sqrt(1 + x ** 4) : f.type === 'highpass' ? x ** 2 / Math.sqrt(1 + x ** 4) : 1 / Math.sqrt(1 + (f.q * (x - 1 / Math.max(0.05, x))) ** 2); }
    for (const b of r.body ?? []) { const x = (k * hz) / b.hz; g *= 10 ** ((b.db / 20) / (1 + (b.q * (x - 1 / x)) ** 2)); }
    return g;
  };
}
/** Small irregularities (knots, cracks, drips) come from what the sound is built of, not from its id: editing it or making a child keeps them. */
const seedOf = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0) % 9973; };

/** The vessel of one layer (the first sounding one, or `layerId`), with the other layers standing behind it. */
export function lookOf(inst: Instrument, skin: Skin, layerId?: string): Look {
  const on = inst.layers.filter((l) => l.on), main = inst.layers.find((l) => l.id === layerId) ?? on[0] ?? inst.layers[0];
  const look = one(inst, main, skin);
  look.behind = on.filter((l) => l !== main).slice(0, 3).map((l) => { const b = one(inst, l, skin); b.girth *= 0.78 + 0.24 * clamp(l.gain / Math.max(0.05, main.gain), 0, 1.3); return b; });
  return look;
}
function one(inst: Instrument, ly: InstLayer, skin: Skin): Look {
  const r = ly.recipe, env = r.env, fx = (k: string) => inst.fx.find((f) => f.kind === k && f.on && f.wet > 0), seed = seedOf(inst.family + JSON.stringify(r.layers.map((y) => (y.kind === 'partials' ? y.partials.map((q) => q.ratio) : y.kind === 'wave' ? [y.wave, y.ratio] : y.kind === 'fm' ? [y.ratio, y.carrier] : [y.filter, y.freqRatio]))));
  const mid = (inst.play.sweet[0] + inst.play.sweet[1]) / 2 + ly.semis, seg = segOf(env), size = seg[0] + seg[1] + seg[2] + seg[3], g = { seg, size, env };
  const { tones, noise } = tonesOf(r), col = colour(r, pitchToHz(mid)), drive = (r.drive ?? 0) + (fx('drive')?.p.amount ?? 0) * (fx('drive')?.wet ?? 0), dull = fx('tape') ? 0.7 : 1;
  const ts = Array.from({ length: N + 1 }, (_, i) => secondsAt(g, i / N));
  const amps = tones.map((x) => ts.map((t) => x.amp(t) * col(x.k, t)));
  const power = ts.map((_, i) => Math.sqrt(amps.reduce((s, a) => s + a[i] ** 2, 0))), hiss = ts.map(noise), all = power.map((p, i) => Math.hypot(p, hiss[i])), from = Math.min(N, Math.ceil((seg[0] / size) * N)), top = Math.max(1e-6, ...all.slice(from));
  // never below 0.4: the held part must stay wide enough to pull
  const life = all.map((p) => 0.4 + 0.6 * Math.min(1, p / top) ** 0.8);
  // the belly, where the attack arrives, is always full width; the body only shrinks with its own decay after that
  const peak = Math.max(from, all.lastIndexOf(top)); for (let i = 0; i < peak; i++) life[i] = 1;
  const steps = fx('crush') ? Math.round(5 + fx('crush')!.p.bits * 1.3) : 0;
  const rad = ts.map((_, i) => { const u = steps ? Math.min(1, (Math.floor((i / N) * steps) + 0.5) / steps) : i / N; return Math.max(footAt((i / N) * size), NECK + (1 - NECK) * levelAt(g, u) * life[Math.round(u * N)]) + 0.05 * S(clamp((i / N - 0.965) / 0.035, 0, 1)); });
  // harmonics → ribs. Partials that land on the same number are added together.
  const by = new Map<number, number[]>(); let off = 0, sum = 0;
  tones.forEach((x, j) => {
    const w = amps[j].reduce((s, a) => s + a, 0), near = Math.round(x.k), whole = near >= 1 && Math.abs(x.k - near) < 0.025 * Math.max(1, near); sum += w; if (!whole && x.k > 1) off += w;
    if (x.k < 1.05) return; const k = whole ? near : Math.round(x.k * 50) / 50, old = by.get(k); by.set(k, old ? old.map((v, i) => v + amps[j][i]) : amps[j].slice());
  });
  const strong = [...by].map(([k, a]) => ({ k, a, w: Math.max(...a) })).filter((x) => x.k < 40).sort((p, q) => q.w - p.w).slice(0, 11);
  const open = sum ? clamp((off / sum) * 1.6 - 0.15, 0, 1) : 0;
  const ribs: Rib[] = strong.map(({ k, a }) => ({ k: k > 18 ? 18 + (k % 1) : k, phase: (hash(Math.round(k * 50), 3) * 6.283), amp: a.map((v, i) => Math.min((0.4 / k) * Math.min(1, 7 / k), 0.17 * (1 + drive * 0.5) * dull * (v / Math.max(1e-6, power[i])) ** 0.75)) }));
  const deep = Math.max(0.0001, ...ts.map((_, i) => ribs.reduce((s, b) => s + b.amp[i], 0))); if (deep > 0.3) ribs.forEach((b) => { b.amp = b.amp.map((v) => (v * 0.3) / deep); });
  const cut = r.filter ? r.filter.base : 14, rv = fx('reverb'), dl = fx('delay'), tr = fx('tremolo'), tp = fx('tape'), ph = fx('phaser') ?? fx('flanger'), ch = fx('chorus');
  const vib = r.vibrato && r.vibrato.depth > 0 ? r.vibrato : null, trm = r.tremolo && r.tremolo.depth > 0 ? r.tremolo : null;
  return {
    skin, env, seg, size, girth: clamp(1.16 - (mid - 38) * 0.0125, 0.52, 1.08), rad, life, ribs, open, twist: open * 2.4,
    grain: hiss.map((h, i) => clamp(h / Math.max(1e-6, h + power[i] * 1.4), 0, 1) * Math.min(1, all[i] / top + 0.15)),
    sway: vib ? { rate: vib.rate, depth: clamp(vib.depth / 60, 0, 1), delay: vib.delay } : tp ? { rate: 0.6, depth: tp.p.wow * 0.4 * tp.wet, delay: 0 } : null,
    breath: trm ? { rate: trm.rate, depth: trm.depth, delay: trm.delay ?? 0 } : tr ? { rate: tr.p.rate, depth: tr.wet, delay: 0 } : null,
    shine: { at: clamp(0.2 + 0.2 * Math.log2(Math.max(1, cut)), 0.18, 0.82), rate: r.filterLfo?.rate ?? ph?.p.rate ?? 0, depth: r.filterLfo ? clamp(r.filterLfo.depth / 2400, 0.05, 0.35) : ph ? ph.p.depth * 0.25 : 0 },
    steps, twin: ch ? ch.wet * (0.4 + ch.p.depth) : 0, pan: clamp(ly.pan + (fx('pan')?.p.at ?? 0), -1, 1),
    pool: rv ? { size: rv.p.size, wet: rv.wet } : null, echo: dl ? { gap: dl.p.beats, back: dl.p.back, wet: dl.wet, cross: dl.p.cross } : null, behind: [], seed,
  };
}

/** Two vessels on their way into each other: x = 0 is all `a`, 1 is all `b`. */
export function morphLook(a: Look, b: Look, x: number): Look {
  if (x <= 0) return a; if (x >= 1) return b;
  const n = (p: number, q: number) => lerp(p, q, x), arr = (p: number[], q: number[]) => p.map((v, i) => n(v, q[i])), seg = a.seg.map((v, i) => n(v, b.seg[i])) as Look['seg'], env = { a: secondsOf('a', seg[0]), d: secondsOf('d', seg[1]), s: n(a.env.s, b.env.s), r: secondsOf('r', seg[3]) };
  const pick = <T extends object>(p: T | null, q: T | null): T | null => (p && q ? (Object.fromEntries(Object.keys(p).map((k) => [k, n((p as Record<string, number>)[k], (q as Record<string, number>)[k])])) as T) : x < 0.5 ? p : q);
  return {
    ...(x < 0.5 ? a : b), seg, env, size: n(a.size, b.size), girth: n(a.girth, b.girth), rad: arr(a.rad, b.rad), life: arr(a.life, b.life), grain: arr(a.grain, b.grain), open: n(a.open, b.open), twist: n(a.twist, b.twist),
    ribs: [...a.ribs.map((r) => ({ ...r, amp: r.amp.map((v) => v * (1 - x)) })), ...b.ribs.map((r) => ({ ...r, amp: r.amp.map((v) => v * x) }))],
    sway: pick(a.sway, b.sway), breath: pick(a.breath, b.breath), shine: pick(a.shine, b.shine)!, steps: 0, twin: n(a.twin, b.twin), pan: n(a.pan, b.pan), pool: pick(a.pool, b.pool), echo: pick(a.echo, b.echo),
    skin: a.skin, seed: a.seed, ...(a.skin === b.skin ? {} : { graft: { skin: b.skin, at: 1.06 - 1.12 * x } }), behind: [...a.behind.map((q) => ({ ...q, girth: q.girth * (1 - x) })), ...b.behind.map((q) => ({ ...q, girth: q.girth * x }))].filter((q) => q.girth > 0.3),
  };
}

// ── where it stands ──
export interface Place { cx: number; foot: number; /** Height and full radius in px. */ H: number; R: number; /** px per unit is H / size. */ full: number; k: number; wheel: number; /** Top and bottom of the box: lugs stay inside. */ y0: number; y1: number }
export const TILT = 0.23;
const TALL = 24;
export function place(box: Box, look: Look, o: { wheel?: boolean } = {}): Place {
  const wheel = o.wheel ?? true, top = wheel ? Math.min(46, box.h * 0.08) : box.h * 0.05, low = wheel ? Math.min(122, box.h * 0.205) : box.h * 0.09, full = (box.h - top - low) / 0.505, base = Math.min(box.w * (wheel ? 0.255 : 0.4), (box.h - top - low) * (wheel ? 0.355 : 0.44));
  const R = base * look.girth;
  return { cx: box.x + box.w / 2 + look.pan * box.w * (wheel ? 0.12 : 0.05), foot: box.y + box.h - low, H: (full * look.size) / (look.size + TALL), R, full, k: base / 118, wheel: base * 1.42, y0: box.y, y1: box.y + box.h };
}
const radAt = (l: Look, u: number) => { const f = clamp(u, 0, 1) * N, i = Math.min(N - 1, Math.floor(f)); return lerp(l.rad[i], l.rad[i + 1], f - i); };
/** A finger needs this much, whatever the shape. */
export const GRIP = 44;
/** Lugs in the order bottom → top, moved apart as little as possible until each has its own finger's height. */
export function fan(ys: number[], y0: number, y1: number): number[] {
  const gap = Math.min(GRIP, (y1 - y0) / ys.length), z = ys.map((y, i) => ({ v: -y - i * gap, n: 1 })), out: Array<{ v: number; n: number }> = [];
  for (const b of z) { out.push({ ...b }); while (out.length > 1 && out.at(-2)!.v > out.at(-1)!.v) { const q = out.pop()!, r = out.pop()!; out.push({ v: (q.v * q.n + r.v * r.n) / (q.n + r.n), n: q.n + r.n }); } }
  const y = out.flatMap((b) => Array<number>(b.n).fill(b.v)).map((v, i) => -(v + i * gap)), n = y.length; for (let i = 0; i < n; i++) y[i] = Math.min(y1 - gap * (i + 0.5), Math.max(y0 + gap * (n - i - 0.5), y[i])); return y;
}
export interface Handle { /** Where the lug itself sits: beside its place on the body, or a little apart when the neighbours are too close. */ lx: number; ly: number; id: HandleId; u: number; x: number; y: number; /** px away from the outline, sideways and up. */ nx: number; ny: number }
export function handlesOf(l: Look, p: Place): Handle[] {
  const [a, d, h] = l.seg, at = (id: HandleId, u: number): Omit<Handle, 'lx' | 'ly'> => { const dx = (radAt(l, u + 0.02) - radAt(l, u - 0.02)) * p.R, dy = 0.04 * p.H, n = Math.hypot(dx, dy) || 1; return { id, u, x: p.cx + radAt(l, u) * p.R, y: p.foot - u * p.H, nx: dy / n, ny: clamp(-dx / n, -0.5, 0.5) }; };
  const hs = [at('a', a / l.size), at('d', (a + d) / l.size), at('s', (a + d + h) / l.size), at('r', 1)], ys = fan(hs.map((q) => q.y), p.y0, p.y1);
  return hs.map((q, i) => { const off = Math.abs(ys[i] - q.y) > 3, u = (p.foot - ys[i]) / p.H; return { ...q, ly: ys[i], lx: off ? Math.max(q.x, u >= 0 && u <= 1 ? p.cx + radAt(l, u) * p.R : 0) + 9 * clamp(p.k, 0.75, 1.1) : q.x }; });
}
/** What the envelope becomes when handle `id` is pulled to (x, y). The exact inverse of the drawing. */
export function pull(l: Look, p: Place, id: HandleId, x: number, y: number): Env {
  const e = { ...l.env }, [a, d, h, r] = l.seg, up = clamp((p.foot - y) / p.full, 0, 0.98);
  if (id === 'd' || id === 's') e.s = Math.round(clamp(((x - p.cx) / p.R - NECK) / (1 - NECK) / l.life[Math.round(((a + d + (id === 's' ? h : 0)) / l.size) * N)], 0, 1) * 200) / 200;
  const hold = holdOf(e.s);
  // height of the handle = full·below/(size + TALL): solve for its own stretch
  const solve = (under: number, over: number) => (up * (under + over + TALL) - under) / (1 - up), nice = (t: number) => (t < 0.1 ? Math.round(t * 1000) / 1000 : Math.round(t * 100) / 100);
  if (id === 'a') e.a = nice(secondsOf('a', solve(0, d + h + r)));
  if (id === 'd') e.d = Math.max(0.005, nice(secondsOf('d', solve(a, hold + r))));
  if (id === 'r') e.r = Math.max(0.005, nice(secondsOf('r', solve(a + d + h, 0))));
  return e;
}
/** Height 0…1 a sounding note has climbed to, or null once it is over. */
export function climb(l: Look, n: NoteState): number | null {
  const [a, d, h, r] = l.seg, e = l.env, on = n.held ? n.age : Math.max(0, n.age - n.released);
  const y = on < e.a ? a * partInv(on, e.a) : on < e.a + e.d ? a + d * partInv(on - e.a, e.d) : a + d + h * 0.92 * (1 - Math.exp(-(on - e.a - e.d) / HOLD));
  if (n.held) return y / l.size;
  if (n.released >= Math.max(0.05, e.r)) return null;
  return lerp(y, a + d + h + r, partInv(n.released, Math.max(0.05, e.r))) / l.size;
}

// ── drawing ──
export function drawVessel(c: CanvasRenderingContext2D, box: Box, look: Look, st: DrawState): void {
  const wheel = st.wheel ?? true, p = place(box, look, { wheel }), t = st.reduced ? 0 : st.wobbleT, k = p.k, live = st.notes.filter((n) => climb(look, n) !== null), age = live.length ? Math.max(...live.map((n) => n.age)) : 0;
  c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
  if (st.ground ?? wheel) { if (look.pool) pool(c, box, p, look, st, t); }
  const inhale = (b: Look['breath']) => (b ? (live.length ? clamp((age - b.delay) / 0.4, 0, 1) : 0.12) * b.depth * 0.09 * Math.sin(6.2832 * b.rate * t) : 0);
  const lean = (b: Look['sway']) => (b ? (live.length ? clamp((age - b.delay) / 0.5, 0, 1) : 0.1) * (0.02 + b.depth * 0.1) * Math.sin(6.2832 * b.rate * t) * p.R : 0);
  const mk = (l: Look, dx = 0, dy = 0, q = p) => new Surf(c, l, { ...q, cx: q.cx + dx, foot: q.foot + dy }, st.spin, t, { breath: inhale(l.breath), lean: st.reduced ? 0 : lean(l.sway), swell: st.reduced ? 0 : st.level * 0.35, press: st.press ?? 0 });
  const body = mk(look);
  if (look.echo) echoes(c, body, look, k, wheel);
  if (wheel) turntable(c, p, st.spin, look.seed); else shelf(c, p, look);
  // other layers: on the same axis but out of register, like a second and third printing plate
  const others = look.behind.slice(0, wheel ? 3 : 1).map((b, i) => mk(b, (i % 2 ? 1 : -1) * (9 + i * 4) * k + b.pan * 30 * k, -7 * k - i * 3 * k, { ...place(box, { ...b, pan: 0 }, { wheel }), cx: p.cx }));
  others.forEach((o, i) => o.ghost(i, SKINS[look.skin].plate === false));
  if (look.twin > 0) { const w = mk(look, -5.5 * k * Math.min(1.4, 0.5 + look.twin), 0); w.contour(SKINS[look.skin].tint, 1.6); }
  body.draw(SKINS[look.skin]);
  if (look.graft) body.graft(SKINS[look.graft.skin], look.graft.at);
  if (wheel && SKINS[look.skin].plate !== false) others.slice(0, 2).forEach((o, i) => { if (o.R * Math.max(...o.l.rad) < body.R * 0.96 && o.H < body.H) o.through(body, i); });
  for (const n of live) { const u = climb(look, n)!; body.ring(u, ACCENT, n.held ? 3.4 : 2.4); }
  if (st.handles) nubs(c, look, p, st, body);
  c.restore();
}
/** Water rings on the ground around the wheel: farther for a bigger room, stronger for a wetter one. */
function pool(c: CanvasRenderingContext2D, box: Box, p: Place, l: Look, st: DrawState, t: number) {
  const { size, wet } = l.pool!, reach = clamp(0.22 + 0.42 * Math.log2(1 + size), 0.3, 1.2), n = 2 + Math.round(reach * 5), y = p.foot + 34 * p.k, max = Math.max(p.wheel * 1.25, box.w * 0.49);
  c.save(); c.beginPath(); c.rect(box.x, box.y, box.w, box.h); c.clip(); c.strokeStyle = INK;
  for (let i = 1; i <= n; i++) {
    const f = (i / n) ** 0.85, rx = p.wheel * 1.06 + (max * Math.min(1, reach) - p.wheel * 0.75) * f, live = st.reduced ? 0 : st.level * 5 * Math.sin(t * 5 - i * 1.1) * (1 - f * 0.6);
    c.globalAlpha = clamp(0.25 + wet * 1.3, 0, 0.85) * (1 - f * 0.72); c.lineWidth = Math.max(0.7, (2.1 - f * 1.3) * Math.min(1.1, p.k + 0.25));
    c.beginPath(); let down = false;
    for (let j = 0; j <= 90; j++) { const v = (j / 90) * 6.2832, gap = hash(Math.floor(j / 9) + i * 37, l.seed) < 0.2 + f * 0.3, q = rx + live + (hash(i, 5) - 0.5) * 4 + Math.sin(v * 3 + i * 2.1) * (1.2 + f * 3), X = p.cx + Math.cos(v) * q, Y = y + Math.sin(v) * q * TILT * 0.92; if (gap || Y > box.y + box.h - 5) { down = false; continue; } if (down) c.lineTo(X, Y); else c.moveTo(X, Y); down = true; }
    c.stroke();
  }
  c.restore();
}
/** The wheel itself. Its clay smears turn with it, so you can see it move. */
function turntable(c: CanvasRenderingContext2D, p: Place, spin: number, seed: number) {
  const { cx, wheel: R } = p, k = p.k, y = p.foot + 7 * k, th = 13 * k, el = (r: number, yy: number, a0 = 0, a1 = 6.2832, wob = 0.6) => { for (let j = 0; j <= 60; j++) { const v = a0 + ((a1 - a0) * j) / 60, q = r + Math.sin(v * 3 + 1) * wob * k; const X = cx + Math.cos(v) * q, Y = yy + Math.sin(v) * q * TILT; if (j) c.lineTo(X, Y); else c.moveTo(X, Y); } };
  // column and foot plate
  c.fillStyle = INK; c.beginPath(); c.moveTo(cx - R * 0.17, y + R * TILT * 0.9); c.quadraticCurveTo(cx - R * 0.13, y + R * TILT + th + 8 * k, cx - R * 0.27, y + R * TILT + th + 15 * k); c.quadraticCurveTo(cx, y + R * TILT + th + 25 * k, cx + R * 0.28, y + R * TILT + th + 14 * k); c.quadraticCurveTo(cx + R * 0.13, y + R * TILT + th + 8 * k, cx + R * 0.18, y + R * TILT * 0.9); c.fill();
  // rim: a thick inked edge, open on the lit side
  const drum = (r: number, y0: number, y1: number) => { c.beginPath(); el(r, y0, Math.PI, Math.PI * 2); for (let j = 0; j <= 60; j++) { const v = (j / 60) * Math.PI, q = r + Math.sin(v * 3 + 1) * 0.6 * k; c.lineTo(cx + Math.cos(v) * q, y1 + Math.sin(v) * q * TILT); } c.closePath(); };
  drum(R + 1.7 * k, y - 1.2 * k, y + th + 1.8 * k); c.fill(); c.fillStyle = '#d9cfbd'; drum(R, y, y + th - 1.4 * k); c.fill();
  c.fillStyle = INK; c.beginPath(); el(R + 0.2 * k, y + 1.7 * k); c.fill(); c.fillStyle = PAPER; c.beginPath(); el(R - 0.3 * k, y + 0.2 * k); c.fill();
  c.strokeStyle = INK; c.lineWidth = Math.max(0.6, 1.1 * k);
  for (let i = 0; i < 5; i++) { const r = R * (0.55 + i * 0.095 + hash(i, seed) * 0.02), a = 0.3 + hash(i, 9) * 1.2; c.globalAlpha = 0.5; c.beginPath(); el(r, y, a, a + 1 + hash(i, 4) * 1.5); c.stroke(); }
  c.globalAlpha = 1; c.fillStyle = '#b9ab93';
  for (let i = 0; i < 5; i++) { const v = spin + i * 1.31 + hash(i, 21), r0 = R * (0.7 + hash(i, 22) * 0.16), w = 0.1 + hash(i, 23) * 0.24, tk = R * (0.02 + hash(i, 24) * 0.05); c.beginPath(); for (let j = 0; j <= 12; j++) { const f = j / 12, q = r0 + tk * Math.sin(f * 3.14); const X = cx + Math.cos(v + w * f) * q, Y = y + Math.sin(v + w * f) * q * TILT; if (j) c.lineTo(X, Y); else c.moveTo(X, Y); } for (let j = 12; j >= 0; j--) { const f = j / 12, q = r0 - tk * 0.5 * Math.sin(f * 3.14); c.lineTo(cx + Math.cos(v + w * f) * q, y + Math.sin(v + w * f) * q * TILT); } c.fill(); }
}
/** Small specimens stand on one short stroke of ink. */
function shelf(c: CanvasRenderingContext2D, p: Place, l: Look) {
  const w = p.R * 0.9 + 9, y = p.foot + p.R * 0.5 * TILT + 2.4, j = (n: number) => (hash(n, l.seed) - 0.5) * 7; c.fillStyle = INK; c.beginPath(); c.moveTo(p.cx - w + j(1), y); c.quadraticCurveTo(p.cx, y - 0.9, p.cx + w + j(2), y - 0.3); c.quadraticCurveTo(p.cx, y + 1.5, p.cx - w + j(1), y); c.fill();
}
function echoes(c: CanvasRenderingContext2D, b: Surf, l: Look, k: number, wide: boolean) {
  const e = l.echo!, n = wide ? clamp(1 + Math.round(e.back * 6), 1, 5) : 1, step = (22 + 60 * Math.min(1.5, e.gap)) * k * (wide ? 1 : 0.6);
  for (let i = n; i >= 1; i--) { const side = e.cross > 0.5 && i % 2 === 0 ? -1 : 1; c.fillStyle = PAGE; c.fill(b.hull(0, side * step * i, -2 * k * i)); c.globalAlpha = clamp(clamp(e.wet * 2.4, 0.35, 1) * (0.3 + 0.7 * e.back) ** (i - 1), 0.16, 1); b.contour('#8f877c', 1.6, side * step * i, -2 * k * i); c.globalAlpha = 1; }
  c.globalAlpha = 1;
}
/** Little lugs of clay pinched out of the side: no two alike, and they lean the way they can be pulled. */
function nubs(c: CanvasRenderingContext2D, l: Look, p: Place, st: DrawState, b: Surf) {
  const k = clamp(p.k, 0.75, 1.1);
  handlesOf(l, p).forEach((h, i) => {
    const hot = st.active === h.id, out = (20 + hash(i, l.seed) * 3) * k * (1 + (st.hint?.[i] ?? 0) * 0.45 + (hot ? 0.22 : 0)), w = (10.5 + hash(i, 77) * 2) * k * (hot ? 1.08 : 1);
    const x = h.lx + b.leanAt(h.u) - 0.6 * k, y = h.ly, off = Math.abs(h.ly - h.y) > 3; if (off) { c.strokeStyle = hot ? ACCENT : INK; c.lineWidth = 1.6 * k; c.beginPath(); c.moveTo(h.x + b.leanAt(h.u), h.y); c.lineTo(x, y); c.stroke(); } c.save(); c.translate(x, y); if (!off) c.rotate(Math.atan2(h.ny, h.nx) * 0.8);
    c.beginPath(); c.moveTo(0, -w * 0.98); c.bezierCurveTo(out * 0.22, -w * 0.66, out * 0.36, -w * 0.98, out * 0.74, -w * 0.94); c.bezierCurveTo(out * 1.16, -w * 0.86, out * 1.2, w * 0.72, out * 0.76, w * 0.9); c.bezierCurveTo(out * 0.38, w * 1.02, out * 0.24, w * 0.64, 0, w * 1.04); c.quadraticCurveTo(out * 0.07, 0, 0, -w * 0.98); c.closePath(); c.fillStyle = hot ? ACCENT : PAPER; c.strokeStyle = hot ? ACCENT : INK; c.lineWidth = 2.1 * k; c.fill(); c.stroke();
    // two finger dents
    c.strokeStyle = hot ? PAPER : INK; c.lineWidth = 1.5 * k; c.beginPath(); c.moveTo(out * 0.55, -w * 0.42); c.quadraticCurveTo(out * 0.68, 0, out * 0.54, w * 0.42); c.moveTo(out * 0.84, -w * 0.34); c.quadraticCurveTo(out * 0.94, 0, out * 0.83, w * 0.32); c.stroke(); c.restore();
  });
}
/** Is this point on the vessel? */
export const hits = (l: Look, p: Place, x: number, y: number) => { const u = (p.foot - y) / p.H; return u > -0.08 && u < 1.05 && Math.abs(x - p.cx) < radAt(l, u) * p.R + 10; };
/** A small specimen for the shelf (60–90 px). The size difference between sounds is kept. */
export function drawThumb(c: CanvasRenderingContext2D, w: number, h: number, look: Look): void { drawVessel(c, { x: 0, y: 0, w, h }, look, { ...REST, spin: 0.5, wheel: false }); }
