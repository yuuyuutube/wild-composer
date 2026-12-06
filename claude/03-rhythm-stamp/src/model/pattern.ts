/**
 * Pure pattern operations and the WRF ⇄ native mapping.
 *
 * Rules kept everywhere:
 * - a tick is an integer in [0, lengthTicks); nothing silently moves out of the pattern;
 * - changing the edit grid never changes a hit (snapping happens only when an edit asks for it);
 * - two hits of the same voice closer than SAME_HIT ticks are one hit when merged (the louder
 *   level wins), so stamping or overdubbing never doubles a sound's volume by accident;
 * - WRF ids, names, gains and unknown extensions survive an unedited round trip.
 */
import { newId } from '@core/domain/ids';
import type { DrumVoice } from '@core/domain/grooves';
import { SOUND_NAMES } from './kits';
import { WRF_BAR, canonicalWrf, type Extensions, type WrfDoc, type WrfHit, type WrfVoice } from '../contracts/wrf';
import { ROLE_FALLBACK, kitVoices } from './kits';
import { BAR, DEFAULT_SETTINGS, EXT, GRID_TICKS, WORK_FORMAT, WORK_SCHEMA, type GridId, type Hit, type PadVoice, type Pattern, type Work } from './types';

/** Same voice, this close → the same hit when merging (≈ 8 ms at 120 BPM). */
export const SAME_HIT = 16;

export const sortHits = (hits: Hit[]): Hit[] => [...hits].sort((a, b) => a.tick - b.tick || (a.voiceId < b.voiceId ? -1 : a.voiceId > b.voiceId ? 1 : 0) || (a.id < b.id ? -1 : 1));
export const clampTick = (t: number, len: number): number => Math.max(0, Math.min(len - 1, Math.round(t)));
export const wrapTick = (t: number, len: number): number => ((Math.round(t) % len) + len) % len;

export function snapTick(t: number, grid: GridId | number): number {
  const g = typeof grid === 'number' ? grid : GRID_TICKS[grid];
  return g > 0 ? Math.round(t / g) * g : Math.round(t);
}

export function newPattern(name: string, bars: number, extra: Partial<Pattern> = {}): Pattern {
  return {
    id: newId('pat'), name, lengthTicks: bars * BAR, hits: [], takes: [], swing: null,
    parentId: null, familyRole: 'original', lineage: null, source: { kind: 'blank', title: name }, createdAt: Date.now(),
    ...extra,
  };
}

export function newWork(title = '未命名節奏', kitId = 'paper', bars = 2, tempoBpm = 100): Work {
  const p = newPattern('原版', bars);
  return {
    format: WORK_FORMAT, schema: WORK_SCHEMA, id: newId('rw'), title, tempoBpm, kitId,
    voices: kitVoices(kitId), patterns: [p], activeId: p.id, accompaniment: null,
    settings: { ...DEFAULT_SETTINGS }, wizard: null, createdAt: Date.now(), updatedAt: Date.now(),
  };
}

/**
 * Merge incoming hits into a list. Same voice within SAME_HIT → one hit: the existing id and
 * position stay, the louder level wins (an overdub that hits the same spot never stacks).
 */
export function mergeHits(base: Hit[], incoming: Hit[]): Hit[] {
  const out = [...base];
  for (const h of incoming) {
    const i = out.findIndex((x) => x.voiceId === h.voiceId && Math.abs(x.tick - h.tick) < SAME_HIT);
    if (i < 0) out.push(h);
    else if (h.velocity > out[i].velocity) out[i] = { ...out[i], velocity: h.velocity, muted: false };
  }
  return sortHits(out);
}

export const withHits = (p: Pattern, hits: Hit[]): Pattern => ({ ...p, hits: sortHits(hits) });

export function addHit(p: Pattern, voiceId: string, tick: number, velocity: number): { p: Pattern; hit: Hit } {
  const hit: Hit = { id: newId('h'), voiceId, tick: clampTick(tick, p.lengthTicks), velocity };
  return { p: withHits(p, mergeHits(p.hits, [hit])), hit };
}

export const removeHits = (p: Pattern, ids: Set<string>): Pattern => withHits(p, p.hits.filter((h) => !ids.has(h.id)));

/** Move hits by dt ticks and to other voices (row offset over `order`); off-pattern hits are clamped, never wrapped. */
export function moveHits(p: Pattern, ids: Set<string>, dt: number, rowDelta: number, order: string[], grid: GridId | number = 0): Pattern {
  const moved = p.hits.map((h) => {
    if (!ids.has(h.id)) return h;
    const r = order.indexOf(h.voiceId);
    const nr = r < 0 ? r : Math.max(0, Math.min(order.length - 1, r + rowDelta));
    const t = grid ? snapTick(h.tick + dt, grid) : h.tick + dt;
    return { ...h, tick: clampTick(t, p.lengthTicks), voiceId: nr < 0 ? h.voiceId : order[nr] };
  });
  return withHits(p, moved);
}

export const setVelocity = (p: Pattern, ids: Set<string>, f: (v: number, h: Hit) => number): Pattern =>
  withHits(p, p.hits.map((h) => (ids.has(h.id) ? { ...h, velocity: Math.round(Math.max(0.02, Math.min(1, f(h.velocity, h))) * 1000) / 1000 } : h)));

export const toggleMute = (p: Pattern, ids: Set<string>): Pattern => {
  const all = p.hits.filter((h) => ids.has(h.id)).every((h) => h.muted);
  return withHits(p, p.hits.map((h) => (ids.has(h.id) ? { ...h, muted: !all } : h)));
};

/** 回到原本的時間: hits that were played go back to where they were played. */
export const restoreRaw = (p: Pattern, ids: Set<string>): Pattern =>
  withHits(p, p.hits.map((h) => (ids.has(h.id) && h.raw !== undefined ? { ...h, tick: clampTick(h.raw, p.lengthTicks) } : h)));

/** Copy bar `from` over every other bar (or just `to`), replacing what was there. */
export function repeatBar(p: Pattern, from: number, to?: number[]): Pattern {
  const bars = p.lengthTicks / BAR;
  const targets = to ?? Array.from({ length: bars }, (_, i) => i).filter((i) => i !== from);
  const src = p.hits.filter((h) => Math.floor(h.tick / BAR) === from);
  let hits = p.hits.filter((h) => !targets.includes(Math.floor(h.tick / BAR)));
  for (const b of targets) hits = hits.concat(src.map((h) => ({ ...h, id: newId('h'), tick: h.tick + (b - from) * BAR, raw: undefined, takeId: undefined })));
  return withHits(p, hits);
}

export interface Clipboard { hits: Array<Omit<Hit, 'id'>>; span: number }

export function copyHits(p: Pattern, ids: Set<string>): Clipboard | null {
  const sel = p.hits.filter((h) => ids.has(h.id));
  if (!sel.length) return null;
  const t0 = Math.floor(Math.min(...sel.map((h) => h.tick)) / 960) * 960;
  const t1 = Math.max(...sel.map((h) => h.tick));
  return { hits: sel.map(({ id: _id, ...h }) => ({ ...h, tick: h.tick - t0, raw: undefined, takeId: undefined })), span: Math.max(960, Math.ceil((t1 - t0 + 1) / 960) * 960) };
}

/** Paste at `at`; hits past the pattern end are left out (said by the caller). */
export function pasteHits(p: Pattern, c: Clipboard, at: number): { p: Pattern; ids: string[]; dropped: number } {
  const add: Hit[] = [];
  let dropped = 0;
  for (const h of c.hits) {
    const t = h.tick + at;
    if (t >= p.lengthTicks) { dropped++; continue; }
    add.push({ ...h, id: newId('h'), tick: t });
  }
  return { p: withHits(p, mergeHits(p.hits, add)), ids: add.map((h) => h.id), dropped };
}

/** Change the pattern length; shortening drops hits past the end (the caller previews first). */
export function resizePattern(p: Pattern, bars: number, mode: 'loop' | 'empty'): Pattern {
  const len = bars * BAR;
  if (len <= p.lengthTicks) return { ...p, lengthTicks: len, hits: p.hits.filter((h) => h.tick < len) };
  let hits = [...p.hits];
  if (mode === 'loop') for (let base = p.lengthTicks; base < len; base += p.lengthTicks) hits = hits.concat(p.hits.filter((h) => h.tick + base < len).map((h) => ({ ...h, id: newId('h'), tick: h.tick + base, raw: undefined, takeId: undefined })));
  return { ...p, lengthTicks: len, hits: sortHits(hits) };
}

// ── WRF ⇄ native ─────────────────────────────────────────────────────────────

const isSound = (x: unknown): x is DrumVoice => typeof x === 'string' && x in SOUND_NAMES;
const extOf = (e: Extensions | undefined): Record<string, unknown> => ((e?.[EXT] as Record<string, unknown> | undefined) ?? {});
const withoutOwn = (e: Extensions | undefined): Extensions | undefined => {
  if (!e) return undefined;
  const { [EXT]: _own, ...rest } = e;
  return Object.keys(rest).length ? rest : undefined;
};
const merge = (rest: Extensions | undefined, own: Record<string, unknown> | null): Extensions | undefined => {
  if (!own || !Object.keys(own).length) return rest;
  return { ...(rest ?? {}), [EXT]: own };
};

/** The voices a pattern exports: its own (from an import) plus every voice it uses, in kit order. */
export function exportVoices(w: Work, p: Pattern): PadVoice[] {
  const used = new Set([...(p.voiceIds ?? []), ...p.hits.map((h) => h.voiceId)]);
  return w.voices.filter((v) => used.has(v.id));
}

export function toWrf(w: Work, p: Pattern): WrfDoc {
  const voices: WrfVoice[] = exportVoices(w, p).map((v) => ({
    id: v.id, name: v.name, role: v.role, gain: Math.round(v.gain * 1000) / 1000,
    // the exact sound travels as a private hint only when it differs from the shared fallback
    extensions: merge(withoutOwn(v.extensions), v.sound !== ROLE_FALLBACK[v.role] ? { sound: v.sound } : null),
  }));
  const hits: WrfHit[] = p.hits.map((h) => ({
    id: h.id, voiceId: h.voiceId, tick: h.tick, velocity: h.muted ? 0 : h.velocity,
    extensions: merge(withoutOwn(h.extensions), h.muted ? { mutedVelocity: h.velocity } : null),
  }));
  const own: Record<string, unknown> = {};
  if (p.lineage || p.parentId) own.lineage = { familyRole: p.familyRole, parentId: p.parentId, op: p.lineage?.op ?? null, label: p.lineage?.label ?? null };
  if (p.swing) own.swing = p.swing;
  return canonicalWrf({
    format: 'wild-rhythm', version: '0.1.0', kind: 'rhythm', id: p.id, title: p.name, ppq: 960, meter: [4, 4],
    tempoBpm: w.tempoBpm, lengthTicks: p.lengthTicks, voices, hits,
    extensions: merge(withoutOwn(p.extensions), Object.keys(own).length ? own : null),
  });
}

export interface ImportNotes { notes: string[] }

/**
 * A WRF document as a pattern + the voices it needs. New voices take the pad of their role
 * when that pad is still free in `base` (first voice of each role), otherwise they become extra
 * voices. A voice id that already exists with the same role is reused.
 */
export function fromWrf(doc: WrfDoc, base: PadVoice[], opts: { fileName?: string; replacePads?: boolean } = {}): { voices: PadVoice[]; pattern: Pattern; notes: string[] } {
  const notes: string[] = [];
  let voices = [...base];
  const idMap = new Map<string, string>();
  const taken = new Set<number>();
  let fallbackUsed = false;
  for (const v of doc.voices) {
    const own = extOf(v.extensions);
    const sound = isSound(own.sound) ? own.sound : ROLE_FALLBACK[v.role];
    if (!isSound(own.sound) && Object.keys(v.extensions ?? {}).some((k) => k !== EXT)) fallbackUsed = true;
    const same = voices.find((x) => x.id === v.id);
    if (same && same.role === v.role) {
      idMap.set(v.id, v.id);
      if (opts.replacePads) voices = voices.map((x) => (x.id === v.id ? { ...x, name: v.name, gain: v.gain, sound, extensions: withoutOwn(v.extensions) } : x));
      continue;
    }
    const id = same ? `${v.id}-${v.role}` : v.id;
    if (same) notes.push(`聲部 ${v.id} 和這裡的 ${same.name} 同名但角色不同，改名為 ${id}。`);
    idMap.set(v.id, id);
    const nv: PadVoice = { id, name: v.name, role: v.role, sound, gain: v.gain, mute: false, solo: false, pad: -1, extensions: withoutOwn(v.extensions) };
    // take the pad of this role if it still plays the plain kit voice
    const padIdx = opts.replacePads ? voices.findIndex((x) => x.pad >= 0 && x.role === v.role && !taken.has(x.pad) && x.id === `p-${v.role}`) : -1;
    if (padIdx >= 0) { nv.pad = voices[padIdx].pad; taken.add(nv.pad); voices[padIdx] = nv; }
    else voices.push(nv);
  }
  if (fallbackUsed) notes.push('這個檔案帶有別的工具的音色設定，這裡用相同角色的本地音色播放（節奏資料完整保留）。');
  const hits: Hit[] = doc.hits.map((h) => {
    const own = extOf(h.extensions);
    const mutedVel = typeof own.mutedVelocity === 'number' && h.velocity === 0 ? own.mutedVelocity : null;
    return {
      id: h.id, voiceId: idMap.get(h.voiceId) ?? h.voiceId, tick: h.tick,
      velocity: mutedVel ?? h.velocity, ...(mutedVel !== null ? { muted: true } : {}),
      ...(withoutOwn(h.extensions) ? { extensions: withoutOwn(h.extensions) } : {}),
    };
  });
  const own = extOf(doc.extensions);
  const lin = own.lineage as { familyRole?: string; parentId?: string | null; op?: string; label?: string } | undefined;
  const sw = own.swing as Pattern['swing'] | undefined;
  const pattern: Pattern = {
    id: doc.id, name: doc.title || '匯入的節奏', lengthTicks: doc.lengthTicks, hits: sortHits(hits),
    voiceIds: doc.voices.map((v) => idMap.get(v.id) ?? v.id), takes: [], swing: sw && (sw.grid === 240 || sw.grid === 480) ? sw : null,
    parentId: lin?.parentId ?? null,
    familyRole: (['original', 'quiet', 'peak', 'fill', 'ending', 'variant'] as const).find((r) => r === lin?.familyRole) ?? 'original',
    lineage: lin?.op ? { op: lin.op, label: lin.label ?? lin.op, from: lin.parentId ?? null } : null,
    source: { kind: 'wrf', title: doc.title, fileName: opts.fileName },
    createdAt: Date.now(),
    ...(withoutOwn(doc.extensions) ? { extensions: withoutOwn(doc.extensions) } : {}),
  };
  return { voices, pattern, notes };
}

/** A fresh work built around one WRF file (its tempo, its voices on the pads). */
export function workFromWrf(doc: WrfDoc, fileName?: string): { work: Work; notes: string[] } {
  const w = newWork(doc.title || '匯入的節奏', 'paper', doc.lengthTicks / WRF_BAR, doc.tempoBpm);
  const { voices, pattern, notes } = fromWrf(doc, w.voices, { fileName, replacePads: true });
  return { work: { ...w, voices, patterns: [pattern], activeId: pattern.id }, notes };
}

export const patternOf = (w: Work, id = w.activeId): Pattern => w.patterns.find((p) => p.id === id) ?? w.patterns[0];
export const replacePattern = (w: Work, p: Pattern): Work => ({ ...w, patterns: w.patterns.map((x) => (x.id === p.id ? p : x)) });

/** Voices shown as canvas rows: pads first (pad order), then extra voices. */
export const rowOrder = (w: Work): PadVoice[] => [...w.voices.filter((v) => v.pad >= 0).sort((a, b) => a.pad - b.pad), ...w.voices.filter((v) => v.pad < 0)];
export const padVoice = (w: Work, pad: number): PadVoice | undefined => w.voices.find((v) => v.pad === pad);
export const voiceOfRole = (w: Work, role: string): PadVoice | undefined => rowOrder(w).find((v) => v.role === role);
