/**
 * GROOVE SCULPTOR — explainable, bounded, testable transforms. Every function is pure and
 * computes a NEW pattern from an explicit source pattern, so moving a slider never compounds
 * (the store always recomputes from the source the panel opened with). Locked hits and locked
 * voices are never changed. Nothing is random unless a seed is passed, and then the result is
 * stored as concrete hits.
 *
 * Time model
 *   straight time = where a hit would be without swing; final time = what is stored and heard.
 *   swing is a piecewise-linear, invertible warp inside each pair of subdivisions; each hit
 *   remembers the swing it carries (`hit.sw`), so swinging again first un-swings — never twice.
 *   Quantize works in straight time, so 「整齊」 keeps the swing feel.
 */
import { newId } from '@core/domain/ids';
import type { WrfRole } from '../contracts/wrf';
import { SAME_HIT, sortHits } from './pattern';
import { BAR, BEAT, type Hit, type PadVoice, type Pattern } from './types';

export type Edge = 'wrap' | 'clamp';

export interface ScopeOpts {
  /** Only these hits (empty / undefined = every unlocked hit). */
  ids?: Set<string>;
  /** Voices the sculptor must not touch. */
  lockedVoices?: Set<string>;
}

export const inScope = (h: Hit, o: ScopeOpts) => !h.locked && !o.lockedVoices?.has(h.voiceId) && (!o.ids || o.ids.size === 0 || o.ids.has(h.id));

export function placeTick(t: number, len: number, edge: Edge): number {
  const r = Math.round(t);
  if (r >= 0 && r < len) return r;
  return edge === 'wrap' ? ((r % len) + len) % len : Math.max(0, Math.min(len - 1, r));
}

// ── swing warp ──────────────────────────────────────────────────────────────

/** straight → swung. r = 0.5 is straight; 0.667 ≈ triplet feel; 0.75 = dotted. */
export function swingWarp(x: number, g: number, r: number): number {
  if (r === 0.5) return x;
  const pair = 2 * g;
  const base = Math.floor(x / pair) * pair;
  const u = x - base;
  return base + (u < g ? u * 2 * r : 2 * g * r + (u - g) * (2 - 2 * r));
}

/** swung → straight (exact inverse of swingWarp). */
export function swingUnwarp(y: number, g: number, r: number): number {
  if (r === 0.5) return y;
  const pair = 2 * g;
  const base = Math.floor(y / pair) * pair;
  const u = y - base;
  const knee = 2 * g * r;
  return base + (u < knee ? u / (2 * r) : g + (u - knee) / (2 - 2 * r));
}

export const straightOf = (h: Hit): number => (h.sw ? swingUnwarp(h.tick, h.sw.g, h.sw.r) : h.tick);

/**
 * Swing: hits in scope move to the new feel (ratio 0.5 = straight, which removes swing).
 * Computed from each hit's straight time, so applying it again never adds more swing.
 */
export function applySwing(p: Pattern, grid: 240 | 480, ratio: number, o: ScopeOpts = {}, edge: Edge = 'clamp'): Pattern {
  const r = Math.max(0.5, Math.min(0.75, ratio));
  const hits = p.hits.map((h) => {
    if (!inScope(h, o)) return h;
    const s = straightOf(h);
    const t = placeTick(swingWarp(s, grid, r), p.lengthTicks, edge);
    return { ...h, tick: t, sw: r === 0.5 ? undefined : { g: grid, r } };
  });
  return { ...p, hits: sortHits(hits), swing: r === 0.5 ? null : { grid, ratio: r } };
}

// ── quantize ────────────────────────────────────────────────────────────────

/** The nearest grid point; an exact tie goes to the EARLIER point (stated rule). */
export function nearestGrid(t: number, g: number): number {
  const lo = Math.floor(t / g) * g;
  const hi = lo + g;
  return t - lo <= hi - t ? lo : hi;
}

export interface QuantizeResult { p: Pattern; merged: number; moved: number }

/**
 * Pull hits toward the grid by `strength` (0 = unchanged, 1 = exactly on the grid), in straight
 * time (swing kept). Grid points at the pattern end wrap to the start (the next downbeat) or are
 * clamped. Two hits of one voice landing together become one (the louder level).
 */
export function quantize(p: Pattern, grid: number, strength: number, o: ScopeOpts = {}, edge: Edge = 'wrap'): QuantizeResult {
  const s = Math.max(0, Math.min(1, strength));
  if (s === 0 || grid <= 0) return { p, merged: 0, moved: 0 };
  let moved = 0;
  const hits = p.hits.map((h) => {
    if (!inScope(h, o)) return h;
    const st = straightOf(h);
    const q = nearestGrid(st, grid);
    const ns = st + (q - st) * s;
    const fin = h.sw ? swingWarp(ns, h.sw.g, h.sw.r) : ns;
    const t = placeTick(fin, p.lengthTicks, edge);
    if (t !== h.tick) moved++;
    return { ...h, tick: t };
  });
  // merge same-voice collisions created by the pull (never double a sound)
  const out: Hit[] = [];
  let merged = 0;
  for (const h of sortHits(hits)) {
    const j = out.findIndex((x) => x.voiceId === h.voiceId && Math.abs(x.tick - h.tick) < (s === 1 ? 1 : SAME_HIT) && (inScope(x, o) || inScope(h, o)));
    if (j >= 0) { merged++; if (h.velocity > out[j].velocity) out[j] = { ...out[j], velocity: h.velocity }; continue; }
    out.push(h);
  }
  return { p: { ...p, hits: out }, merged, moved };
}

export const QUANTIZE_PRESETS = [
  { id: 'raw', name: '原始', strength: 0 },
  { id: 'tidy', name: '輕微整理', strength: 0.4 },
  { id: 'neat', name: '整齊', strength: 1 },
] as const;

// ── density ─────────────────────────────────────────────────────────────────

const ROLE_WEIGHT: Record<WrfRole, number> = {
  kick: 1, snare: 0.95, clap: 0.8, crash: 0.85, 'low-tom': 0.6, 'high-tom': 0.6, rim: 0.5, 'open-hat': 0.45,
  ride: 0.4, 'closed-hat': 0.3, shaker: 0.25, tambourine: 0.3, cowbell: 0.45, woodblock: 0.45, 'hand-drum': 0.5, fx: 0.4,
};

/** How strongly a position sits in the bar: downbeat > beat > 8th > 16th > anything else. */
export function metricWeight(t: number): number {
  const m = t % BAR;
  const near = (g: number) => Math.min(m % g, g - (m % g)) <= 30;
  if (m <= 30 || BAR - m <= 30) return 1;
  if (near(BEAT * 2)) return 0.8;
  if (near(BEAT)) return 0.7;
  if (near(480)) return 0.45;
  if (near(240)) return 0.25;
  return 0.15;
}

export const isBackbeat = (t: number) => { const m = t % BAR; return Math.abs(m - 960) <= 60 || Math.abs(m - 2880) <= 60; };
export const isCore = (h: Hit, role: WrfRole) => (role === 'kick' && metricWeight(h.tick) >= 0.7) || ((role === 'snare' || role === 'clap') && isBackbeat(h.tick));

/** Fewer hits: the least important go first; the kick/snare backbone stays unless `keepCore` is off. */
export function thin(p: Pattern, voices: PadVoice[], amount: number, o: ScopeOpts = {}, keepCore = true): { p: Pattern; removed: number } {
  const roleOf = new Map(voices.map((v) => [v.id, v.role]));
  const cands = p.hits.filter((h) => inScope(h, o) && !(keepCore && isCore(h, roleOf.get(h.voiceId) ?? 'fx')));
  const score = (h: Hit) => (ROLE_WEIGHT[roleOf.get(h.voiceId) ?? 'fx'] ?? 0.4) + metricWeight(h.tick) + h.velocity * 0.5;
  const n = Math.round(Math.max(0, Math.min(1, amount)) * cands.length);
  const drop = new Set([...cands].sort((a, b) => score(a) - score(b) || (a.id < b.id ? -1 : 1)).slice(0, n).map((h) => h.id));
  return { p: { ...p, hits: p.hits.filter((h) => !drop.has(h.id)) }, removed: drop.size };
}

interface Cand { role: WrfRole; tick: number; vel: number; prio: number; why: string }

/**
 * More hits, each with a job: hats fill the 8ths (then 16ths), ghost snares lead into the
 * backbeats, a kick pickup leans into the next bar, a shaker fills where nothing moves.
 * Only roles that have a voice are used; occupied spots are skipped.
 */
export function thicken(p: Pattern, voices: PadVoice[], amount: number, o: ScopeOpts = {}): { p: Pattern; added: number } {
  const byRole = (r: WrfRole) => voices.find((v) => v.role === r && v.pad >= 0 && !o.lockedVoices?.has(v.id)) ?? voices.find((v) => v.role === r && !o.lockedVoices?.has(v.id));
  const has = (role: WrfRole) => p.hits.some((h) => voices.find((v) => v.id === h.voiceId)?.role === role);
  const bars = p.lengthTicks / BAR;
  const cands: Cand[] = [];
  const hatRole: WrfRole = has('ride') && !has('closed-hat') ? 'ride' : 'closed-hat';
  for (let b = 0; b < bars; b++) {
    const B = b * BAR;
    for (let i = 0; i < 8; i++) cands.push({ role: hatRole, tick: B + i * 480, vel: i % 2 ? 0.38 : 0.55, prio: (has(hatRole) ? 3 : 1.5) - (i % 2) * 0.3, why: '8 分音符的鈸' });
    for (const bb of [960, 2880]) cands.push({ role: 'snare', tick: B + bb - 240, vel: 0.2, prio: 2.4, why: '小鼓前的鬼音' });
    cands.push({ role: 'snare', tick: B + 3840 - 240, vel: 0.24, prio: 1.6, why: '小節尾的鬼音' });
    cands.push({ role: 'kick', tick: B + 2880 + 480, vel: 0.55, prio: b === bars - 1 ? 2.2 : 1.4, why: '帶進下一小節的大鼓' });
    cands.push({ role: 'kick', tick: B + 1440, vel: 0.5, prio: 1.2, why: '切分的大鼓' });
    for (let i = 0; i < 16; i++) if (i % 2) cands.push({ role: hatRole, tick: B + i * 240, vel: 0.26, prio: 0.9, why: '16 分音符的鈸' });
    for (let i = 0; i < 8; i++) cands.push({ role: 'shaker', tick: B + i * 480 + 240, vel: 0.3, prio: has('shaker') ? 1.1 : 0.4, why: '沙鈴填空' });
  }
  const free = (role: WrfRole, t: number) => {
    const v = byRole(role);
    if (!v) return null;
    return p.hits.some((h) => h.voiceId === v.id && Math.abs(h.tick - t) < 120) ? null : v;
  };
  cands.sort((a, b) => b.prio - a.prio || a.tick - b.tick);
  const usable = cands.filter((c) => c.tick < p.lengthTicks && free(c.role, c.tick));
  const n = Math.round(Math.max(0, Math.min(1, amount)) * Math.min(usable.length, Math.max(4, p.hits.length)));
  const add: Hit[] = [];
  for (const c of usable) {
    if (add.length >= n) break;
    const v = free(c.role, c.tick);
    if (!v || add.some((h) => h.voiceId === v.id && Math.abs(h.tick - c.tick) < 120)) continue;
    add.push({ id: newId('h'), voiceId: v.id, tick: c.tick, velocity: c.vel });
  }
  return { p: { ...p, hits: sortHits([...p.hits, ...add]) }, added: add.length };
}

// ── velocity & accents ──────────────────────────────────────────────────────

export type Dynamics = 'alternate' | 'soft' | 'firm' | 'ghost' | 'downbeats';
export const DYNAMICS: Array<{ id: Dynamics; name: string; hint: string }> = [
  { id: 'alternate', name: '強弱交替', hint: '拍子上強、拍子之間輕' },
  { id: 'soft', name: '柔和', hint: '整體輕一點，差距也小一點' },
  { id: 'firm', name: '堅定', hint: '每一下都站得穩' },
  { id: 'ghost', name: '鬼音', hint: '二、四拍以外的小鼓變成很輕的鬼音' },
  { id: 'downbeats', name: '小節頭重音', hint: '每小節第一拍特別清楚' },
];

const r3 = (v: number) => Math.round(Math.max(0.02, Math.min(1, v)) * 1000) / 1000;

export function shapeDynamics(p: Pattern, voices: PadVoice[], kind: Dynamics, o: ScopeOpts = {}): Pattern {
  const roleOf = new Map(voices.map((v) => [v.id, v.role]));
  const hits = p.hits.map((h) => {
    if (!inScope(h, o)) return h;
    const w = metricWeight(straightOf(h));
    let v = h.velocity;
    switch (kind) {
      case 'alternate': v = w >= 0.7 ? Math.max(v, 0.7) * 1.1 : w >= 0.45 ? v * 0.85 : v * 0.66; break;
      case 'soft': v = (0.3 + (v - 0.3) * 0.6) * 0.82; break;
      case 'firm': v = 0.8 + (v - 0.8) * 0.4; break;
      case 'ghost': { const role = roleOf.get(h.voiceId); if ((role === 'snare' || role === 'rim') && !isBackbeat(straightOf(h))) v = Math.min(v, 0.22); break; }
      case 'downbeats': v = w === 1 ? Math.max(v, 0.85) * 1.12 : v * 0.9; break;
    }
    return { ...h, velocity: r3(v) };
  });
  return { ...p, hits };
}

/**
 * 重音偏移: the accent pattern (which hits are loud) slides by `steps` sixteenths while every hit
 * stays where it is — same notes, a different lean.
 */
export function shiftAccents(p: Pattern, steps: number, o: ScopeOpts = {}): Pattern {
  const byVoice = new Map<string, Hit[]>();
  for (const h of p.hits) if (inScope(h, o)) byVoice.set(h.voiceId, [...(byVoice.get(h.voiceId) ?? []), h]);
  const vel = new Map<string, number>();
  for (const list of byVoice.values()) {
    const L = p.lengthTicks;
    for (const h of list) {
      const from = (((h.tick - steps * 240) % L) + L) % L;
      const src = list.reduce((best, x) => (Math.abs(x.tick - from) < Math.abs(best.tick - from) ? x : best), list[0]);
      vel.set(h.id, Math.abs(src.tick - from) <= 120 ? src.velocity : h.velocity);
    }
  }
  return { ...p, hits: p.hits.map((h) => (vel.has(h.id) ? { ...h, velocity: vel.get(h.id)! } : h)) };
}

/** 最後一拍換個說法: the last beat of the last bar answers differently (toms/snare lead-in, hats out). */
export function varyLastBeat(p: Pattern, voices: PadVoice[], o: ScopeOpts = {}): Pattern {
  const end = p.lengthTicks;
  const a = end - BEAT;
  const by = (r: WrfRole) => voices.find((v) => v.role === r && !o.lockedVoices?.has(v.id));
  const hat = new Set(voices.filter((v) => v.role === 'closed-hat' || v.role === 'open-hat' || v.role === 'ride').map((v) => v.id));
  const keep = p.hits.filter((h) => !(h.tick >= a && inScope(h, o) && hat.has(h.voiceId)));
  const add: Hit[] = [];
  const s = by('snare'), t1 = by('high-tom'), t2 = by('low-tom');
  const fig: Array<[WrfRole, number, number]> = [['snare', 0, 0.62], ['high-tom', 240, 0.6], ['high-tom', 480, 0.66], ['low-tom', 720, 0.74]];
  for (const [role, off, vel] of fig) {
    const v = role === 'snare' ? s : role === 'high-tom' ? t1 ?? s : t2 ?? s;
    if (!v) continue;
    const t = a + off;
    if (keep.some((h) => h.voiceId === v.id && Math.abs(h.tick - t) < 120)) continue;
    add.push({ id: newId('h'), voiceId: v.id, tick: t, velocity: vel });
  }
  return { ...p, hits: sortHits([...keep, ...add]) };
}

/** Silence a range for some voices (留白). Hits are muted, not deleted, so it can be undone by eye. */
export function hushRange(p: Pattern, a: number, b: number, voiceIds: Set<string> | null): Pattern {
  return { ...p, hits: p.hits.map((h) => (h.tick >= a && h.tick < b && (!voiceIds || voiceIds.has(h.voiceId)) && !h.locked ? { ...h, muted: true } : h)) };
}
