/**
 * GROOVE SCULPTOR P1 — the advanced candidates (spec §7.2) and the feel candidates (§8 P1).
 *
 * Every operation is a stated, bounded rule on concrete hits (no random sprinkling, no seed):
 * what moves, by how much, which roles, what happens at the loop edge. Each returns a NEW pattern;
 * the store keeps the source, so nothing compounds and nothing is permanent until 採用.
 * Locked hits and locked voices are never touched. Same-voice collisions merge into one hit
 * (the louder level), so no option is louder just because it doubled something.
 */
import { newId } from '@core/domain/ids';
import type { WrfRole } from '../contracts/wrf';
import { mergeHits, sortHits } from './pattern';
import {
  applySwing, inScope, isBackbeat, isCore, metricWeight, placeTick, quantize, shapeDynamics, shiftAccents, straightOf, thicken, thin, varyLastBeat,
  type Edge, type ScopeOpts,
} from './sculpt';
import { BAR, BEAT, type Hit, type PadVoice, type Pattern } from './types';

const roleMap = (voices: PadVoice[]) => new Map(voices.map((v) => [v.id, v.role] as const));
const voiceOf = (voices: PadVoice[], r: WrfRole, o: ScopeOpts = {}) =>
  voices.find((v) => v.role === r && v.pad >= 0 && !o.lockedVoices?.has(v.id)) ?? voices.find((v) => v.role === r && !o.lockedVoices?.has(v.id));
const r3 = (v: number) => Math.round(Math.max(0.02, Math.min(1, v)) * 1000) / 1000;
const HATS: WrfRole[] = ['closed-hat', 'open-hat', 'ride', 'shaker', 'tambourine'];
const BACKBEAT_ROLES: WrfRole[] = ['snare', 'clap', 'rim'];

/** Merge same-voice hits that ended up together (keeps the louder). */
function tidy(hits: Hit[]): Hit[] { return mergeHits([], sortHits(hits)); }
function moveBy(p: Pattern, pick: (h: Hit) => boolean, dt: number, edge: Edge): { p: Pattern; moved: number } {
  let moved = 0;
  const hits = p.hits.map((h) => {
    if (!pick(h)) return h;
    const t = placeTick(h.tick + dt, p.lengthTicks, edge);
    if (t === h.tick) return h;
    moved++;
    // a moved hit no longer sits on its swing grid: it keeps its new final time, swing marker dropped
    const { sw: _sw, ...rest } = h;
    return { ...rest, tick: t };
  });
  return { p: { ...p, hits: tidy(hits) }, moved };
}

// ── §7.2 ────────────────────────────────────────────────────────────────────

/** 稍微靠後: the backbeat (snare / clap / rim on 2 and 4) sits later by `ticks` (max 60 ≈ 1/64 at 4/4). */
export function laidBack(p: Pattern, voices: PadVoice[], ticks = 30, o: ScopeOpts = {}, edge: Edge = 'clamp') {
  const role = roleMap(voices);
  const t = Math.max(0, Math.min(60, Math.round(ticks)));
  return moveBy(p, (h) => inScope(h, o) && BACKBEAT_ROLES.includes(role.get(h.voiceId) ?? 'fx') && isBackbeat(straightOf(h)), t, edge);
}

/** 急著往前: the selected hits (or, with no selection, the hats) come earlier by `ticks` (max 40); never before 0 unless wrapping. */
export function rush(p: Pattern, voices: PadVoice[], ticks = 18, o: ScopeOpts = {}, edge: Edge = 'clamp') {
  const role = roleMap(voices);
  const t = Math.max(0, Math.min(40, Math.round(ticks)));
  const selected = !!o.ids?.size;
  return moveBy(p, (h) => inScope(h, o) && (selected || HATS.includes(role.get(h.voiceId) ?? 'fx')), -t, edge);
}

/** 搖擺一下: a light swing (58 %) on the subdivision the pattern actually uses (16ths if it has off-16ths, else 8ths). */
export function swingABit(p: Pattern, o: ScopeOpts = {}): { p: Pattern; grid: 240 | 480 } {
  const uses16 = p.hits.some((h) => inScope(h, o) && Math.abs((straightOf(h) % 480) - 240) <= 30);
  const grid: 240 | 480 = uses16 ? 240 : 480;
  return { p: applySwing(p, grid, 0.58, o), grid };
}

/** 留一口氣: inside [a, b) everything that is not the backbone (kick on the beat, snare on 2/4) is removed. */
export function breath(p: Pattern, voices: PadVoice[], a: number, b: number, o: ScopeOpts = {}): { p: Pattern; removed: number } {
  const role = roleMap(voices);
  const drop = new Set(p.hits.filter((h) => inScope(h, o) && h.tick >= a && h.tick < b && !isCore(h, role.get(h.voiceId) ?? 'fx')).map((h) => h.id));
  return { p: { ...p, hits: p.hits.filter((h) => !drop.has(h.id)) }, removed: drop.size };
}

const ANSWER_ROLES: WrfRole[] = ['rim', 'hand-drum', 'woodblock', 'cowbell', 'clap'];
/**
 * 多說一句: one answering voice replies after each backbeat (the "a" of 2 and 4: a dotted-8th
 * after the snare), and on the last bar once more before the downbeat. The voice is the least
 * used of rim / hand drum / woodblock / cowbell / clap that the kit has.
 */
export function oneMore(p: Pattern, voices: PadVoice[], o: ScopeOpts = {}): { p: Pattern; added: number; voice: PadVoice | null } {
  const count = (v: PadVoice) => p.hits.filter((h) => h.voiceId === v.id).length;
  const opts = ANSWER_ROLES.map((r) => voiceOf(voices, r, o)).filter((v): v is PadVoice => !!v);
  if (!opts.length) return { p, added: 0, voice: null };
  const v = [...opts].sort((a, b) => count(a) - count(b) || ANSWER_ROLES.indexOf(a.role) - ANSWER_ROLES.indexOf(b.role))[0];
  const bars = p.lengthTicks / BAR;
  const spots: Array<[number, number]> = [];
  for (let k = 0; k < bars; k++) {
    spots.push([k * BAR + BEAT + 720, 0.5], [k * BAR + 3 * BEAT + 720, 0.46]);
    if (k === bars - 1) spots.push([k * BAR + 3 * BEAT + 480, 0.4]);
  }
  const add: Hit[] = [];
  for (const [t, vel] of spots) {
    if (t >= p.lengthTicks || p.hits.some((h) => h.voiceId === v.id && Math.abs(h.tick - t) < 120)) continue;
    add.push({ id: newId('h'), voiceId: v.id, tick: t, velocity: vel });
  }
  return { p: { ...p, hits: sortHits([...p.hits, ...add]) }, added: add.length, voice: v };
}

/**
 * 心跳不變: every kick stays exactly where it is; the rest changes. Three ways:
 *   hats  — the hat accents slide a 16th later and each bar's last 8th opens
 *   snare — ghost notes lead into each backbeat, the last beat answers with toms
 *   sparse — hats thin out to the quarters, a rim answers instead
 */
export function heartSame(p: Pattern, voices: PadVoice[], how: 'hats' | 'snare' | 'sparse', o: ScopeOpts = {}): Pattern {
  const kicks = new Set(voices.filter((v) => v.role === 'kick').map((v) => v.id));
  const lockedVoices = new Set([...(o.lockedVoices ?? []), ...kicks]);
  const so: ScopeOpts = { ...o, lockedVoices };
  const role = roleMap(voices);
  if (how === 'hats') {
    let q = shiftAccents(p, 1, so);
    const oh = voiceOf(voices, 'open-hat', so);
    const ch = new Set(voices.filter((v) => v.role === 'closed-hat').map((v) => v.id));
    if (oh) {
      const bars = p.lengthTicks / BAR;
      const hits = [...q.hits];
      for (let k = 0; k < bars; k++) {
        const t = k * BAR + 3 * BEAT + 480;
        const i = hits.findIndex((h) => ch.has(h.voiceId) && inScope(h, so) && Math.abs(h.tick - t) <= 30);
        if (i >= 0) hits[i] = { ...hits[i], voiceId: oh.id };
        else if (!hits.some((h) => h.voiceId === oh.id && Math.abs(h.tick - t) < 120)) hits.push({ id: newId('h'), voiceId: oh.id, tick: t, velocity: 0.55 });
      }
      q = { ...q, hits: tidy(hits) };
    }
    return q;
  }
  if (how === 'snare') {
    const sn = voiceOf(voices, 'snare', so);
    let q = varyLastBeat(p, voices, so);
    if (sn) {
      const add: Hit[] = [];
      for (let k = 0; k < p.lengthTicks / BAR; k++) for (const bb of [BEAT, 3 * BEAT]) {
        const t = k * BAR + bb - 240;
        if (!q.hits.some((h) => h.voiceId === sn.id && Math.abs(h.tick - t) < 120)) add.push({ id: newId('h'), voiceId: sn.id, tick: t, velocity: 0.2 });
      }
      q = { ...q, hits: sortHits([...q.hits, ...add]) };
    }
    return q;
  }
  // sparse: hats keep only the quarters, a rim answers on the "and" of 4
  const hats = p.hits.filter((h) => inScope(h, so) && HATS.includes(role.get(h.voiceId) ?? 'fx') && metricWeight(straightOf(h)) < 0.7);
  const drop = new Set(hats.map((h) => h.id));
  const rim = voiceOf(voices, 'rim', so) ?? voiceOf(voices, 'woodblock', so);
  const add: Hit[] = [];
  if (rim) for (let k = 0; k < p.lengthTicks / BAR; k++) {
    const t = k * BAR + 3 * BEAT + 480;
    if (!p.hits.some((h) => h.voiceId === rim.id && Math.abs(h.tick - t) < 120)) add.push({ id: newId('h'), voiceId: rim.id, tick: t, velocity: 0.45 });
  }
  return { ...p, hits: sortHits([...p.hits.filter((h) => !drop.has(h.id)), ...add]) };
}

/** 交換角色: the same rhythm played by another instrument (every hit of `from` moves to `to`). */
export const ROLE_SWAPS: Array<{ from: WrfRole; to: WrfRole; label: string }> = [
  { from: 'closed-hat', to: 'shaker', label: '鈸換成沙鈴' },
  { from: 'closed-hat', to: 'ride', label: '鈸換成叮叮鈸' },
  { from: 'snare', to: 'clap', label: '小鼓換成拍手' },
  { from: 'snare', to: 'rim', label: '小鼓換成鼓邊' },
  { from: 'kick', to: 'hand-drum', label: '大鼓換成手鼓' },
  { from: 'low-tom', to: 'hand-drum', label: '筒鼓換成手鼓' },
];
export function swapRole(p: Pattern, voices: PadVoice[], from: WrfRole, to: WrfRole, o: ScopeOpts = {}): { p: Pattern; moved: number } | null {
  const target = voiceOf(voices, to, o);
  const src = new Set(voices.filter((v) => v.role === from && !o.lockedVoices?.has(v.id)).map((v) => v.id));
  if (!target || !src.size) return null;
  let moved = 0;
  const hits = p.hits.map((h) => (src.has(h.voiceId) && inScope(h, o) ? (moved++, { ...h, voiceId: target.id }) : h));
  if (!moved) return null;
  return { p: { ...p, hits: tidy(hits) }, moved };
}

/** 移動重心: the loop's phase rotates by `ticks` (wrap): the same pattern, starting somewhere else. */
export function rotate(p: Pattern, ticks: number, o: ScopeOpts = {}): Pattern {
  return moveBy(p, (h) => inScope(h, o), ticks, 'wrap').p;
}

/**
 * 小小變奏: the pattern stays; ONE thing changes in the chosen bar.
 *   open   — the bar's last off-beat hat opens
 *   kick   — the kick nearest beat 3 slides a 16th later (syncopation)
 *   swell  — the bar's hats swell from soft to firm
 */
export function smallVariation(p: Pattern, voices: PadVoice[], bar: number, how: 'open' | 'kick' | 'swell', o: ScopeOpts = {}): { p: Pattern; changed: number } {
  const a = bar * BAR, b = a + BAR;
  const role = roleMap(voices);
  const inBar = (h: Hit) => inScope(h, o) && h.tick >= a && h.tick < b;
  if (how === 'open') {
    const oh = voiceOf(voices, 'open-hat', o);
    const cands = p.hits.filter((h) => inBar(h) && role.get(h.voiceId) === 'closed-hat' && metricWeight(straightOf(h)) < 0.7).sort((x, y) => y.tick - x.tick);
    if (!oh || !cands.length) return { p, changed: 0 };
    return { p: { ...p, hits: tidy(p.hits.map((h) => (h.id === cands[0].id ? { ...h, voiceId: oh.id, velocity: r3(Math.max(h.velocity, 0.5)) } : h))) }, changed: 1 };
  }
  if (how === 'kick') {
    const k = p.hits.filter((h) => inBar(h) && role.get(h.voiceId) === 'kick').sort((x, y) => Math.abs(x.tick - (a + 2 * BEAT)) - Math.abs(y.tick - (a + 2 * BEAT)))[0];
    if (!k) return { p, changed: 0 };
    const t = Math.min(b - 1, k.tick + 240);
    return { p: { ...p, hits: tidy(p.hits.map((h) => (h.id === k.id ? { ...h, tick: t } : h))) }, changed: 1 };
  }
  const hats = p.hits.filter((h) => inBar(h) && HATS.includes(role.get(h.voiceId) ?? 'fx'));
  if (!hats.length) return { p, changed: 0 };
  const vel = new Map(hats.map((h) => [h.id, r3(0.25 + 0.55 * ((h.tick - a) / BAR))]));
  return { p: { ...p, hits: p.hits.map((h) => (vel.has(h.id) ? { ...h, velocity: vel.get(h.id)! } : h)) }, changed: hats.length };
}

/**
 * 結尾過門: the end of the pattern leads somewhere. The hats inside the fill are taken out and
 *   half  — the last two beats: 16th snares rising, two toms to finish
 *   bar   — the whole last bar: snare 8ths, then 16ths in the last beat, rising
 *   beat  — the last beat only (snare + toms down)
 */
export function endingFill(p: Pattern, voices: PadVoice[], how: 'half' | 'bar' | 'beat', o: ScopeOpts = {}): Pattern {
  if (how === 'beat') return varyLastBeat(p, voices, o);
  const end = p.lengthTicks;
  const a = how === 'half' ? end - 2 * BEAT : end - BAR;
  const role = roleMap(voices);
  const keep = p.hits.filter((h) => !(h.tick >= a && inScope(h, o) && (HATS.includes(role.get(h.voiceId) ?? 'fx') || role.get(h.voiceId) === 'snare')));
  const sn = voiceOf(voices, 'snare', o), hi = voiceOf(voices, 'high-tom', o) ?? sn, lo = voiceOf(voices, 'low-tom', o) ?? hi;
  if (!sn) return p;
  const fig: Array<[PadVoice, number]> = [];
  if (how === 'half') {
    for (let i = 0; i < 6; i++) fig.push([sn, a + i * 240]);
    fig.push([hi!, a + 6 * 240], [lo!, a + 7 * 240]);
  } else {
    for (let i = 0; i < 6; i++) fig.push([sn, a + i * 480]);
    for (let i = 0; i < 4; i++) fig.push([i < 2 ? sn : i === 2 ? hi! : lo!, a + 3 * BEAT + i * 240]);
  }
  const add: Hit[] = fig.map(([v, t], i) => ({ id: newId('h'), voiceId: v.id, tick: t, velocity: r3(0.36 + (0.5 * i) / Math.max(1, fig.length - 1)) }));
  return { ...p, hits: tidy([...keep, ...add]) };
}

// ── §8 P1: feel candidates ─────────────────────────────────────────────────

export type Feel = 'tight' | 'lazy' | 'bouncy' | 'light' | 'minimal' | 'intense' | 'strange';
export const FEELS: Array<{ id: Feel; name: string; how: string }> = [
  { id: 'tight', name: '緊緻', how: '往 1/16 靠 85%、力度站穩' },
  { id: 'lazy', name: '慵懶', how: '二、四拍晚一點、八分音符輕輕搖擺、整體柔和' },
  { id: 'bouncy', name: '彈跳', how: '十六分音符搖擺 62%、強弱交替' },
  { id: 'light', name: '輕盈', how: '拿掉三成小聲音（骨架留著）、鈸換成沙鈴、柔和' },
  { id: 'minimal', name: '極簡', how: '只留骨架和少數幾下' },
  { id: 'intense', name: '劇烈', how: '加有作用的小聲音、鈸急一點、小節頭重音' },
  { id: 'strange', name: '奇異', how: '鈸的相位錯開一個十六分、小鼓換成木魚或牛鈴、重音往後三格' },
];

/** One feel = a stated chain of the operations above (each step listed in FEELS.how). */
export function feelOf(p: Pattern, voices: PadVoice[], feel: Feel, o: ScopeOpts = {}): Pattern {
  const hatsOnly: ScopeOpts = { ...o, lockedVoices: new Set([...(o.lockedVoices ?? []), ...voices.filter((v) => !HATS.includes(v.role)).map((v) => v.id)]) };
  switch (feel) {
    case 'tight': return shapeDynamics(quantize(p, 240, 0.85, o).p, voices, 'firm', o);
    case 'lazy': return shapeDynamics(applySwing(laidBack(p, voices, 36, o).p, 480, 0.57, o), voices, 'soft', o);
    case 'bouncy': return shapeDynamics(applySwing(p, 240, 0.62, o), voices, 'alternate', o);
    case 'light': {
      const t = thin(p, voices, 0.3, o, true).p;
      const s = swapRole(t, voices, 'closed-hat', 'shaker', o)?.p ?? t;
      return shapeDynamics(s, voices, 'soft', o);
    }
    case 'minimal': return thin(p, voices, 0.72, o, true).p;
    case 'intense': return shapeDynamics(rush(thicken(p, voices, 0.55, o).p, voices, 10, hatsOnly).p, voices, 'downbeats', o);
    case 'strange': {
      const r = rotate(p, 240, hatsOnly);
      const sw = swapRole(r, voices, 'snare', voices.some((v) => v.role === 'woodblock') ? 'woodblock' : 'cowbell', o)?.p ?? r;
      return shiftAccents(sw, 3, o);
    }
  }
}

/** Adopt a candidate only inside [a, b) (逐小節採用): outside, the source pattern stays exactly as it was. */
export function onlyInRange(base: Pattern, cand: Pattern, a: number, b: number): Pattern {
  const inside = (h: Hit) => h.tick >= a && h.tick < b;
  return { ...cand, hits: sortHits([...base.hits.filter((h) => !inside(h)), ...cand.hits.filter(inside)]) };
}
