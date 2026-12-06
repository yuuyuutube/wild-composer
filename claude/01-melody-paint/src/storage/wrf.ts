/**
 * WRF v0.1 — WILD RHYTHM FORMAT, the shared rhythm exchange file (`.wild-rhythm.json`).
 * Normative text: claude/03-rhythm-stamp/contracts/WRF-V0.1.md · schema: claude/03-rhythm-stamp/contracts/wrf-rhythm-v0.1.schema.json.
 *
 * WMF v0.1 is untouched: a rhythm is never disguised as pitched notes.
 *
 * This module is pure (no DOM): parse + validate, canonical serialise, limits.
 * Readers never execute anything found in `extensions`; unknown extension content is kept as is.
 */

export const WRF_FORMAT = 'wild-rhythm';
export const WRF_VERSION = '0.1.0';
export const WRF_KIND = 'rhythm';
export const WRF_PPQ = 960;
export const WRF_BAR = 3840;
export const WRF_EXT = '.wild-rhythm.json';

export const WRF_LIMITS = {
  bytes: 10 * 1024 * 1024,
  voices: 64,
  hits: 10000,
  minBpm: 20,
  maxBpm: 400,
  minBars: 1,
  maxBars: 64,
} as const;

export const WRF_ROLES = [
  'kick', 'snare', 'closed-hat', 'open-hat', 'clap', 'rim', 'low-tom', 'high-tom',
  'crash', 'ride', 'shaker', 'tambourine', 'cowbell', 'woodblock', 'hand-drum', 'fx',
] as const;
export type WrfRole = (typeof WRF_ROLES)[number];
export const isRole = (x: unknown): x is WrfRole => typeof x === 'string' && (WRF_ROLES as readonly string[]).includes(x);

export type Extensions = Record<string, unknown>;

export interface WrfVoice {
  id: string;
  name: string;
  role: WrfRole;
  gain: number;
  extensions?: Extensions;
}

export interface WrfHit {
  id: string;
  voiceId: string;
  tick: number;
  velocity: number;
  extensions?: Extensions;
}

export interface WrfDoc {
  format: typeof WRF_FORMAT;
  version: typeof WRF_VERSION;
  kind: typeof WRF_KIND;
  id: string;
  title: string;
  ppq: 960;
  meter: [4, 4];
  tempoBpm: number;
  lengthTicks: number;
  voices: WrfVoice[];
  hits: WrfHit[];
  extensions?: Extensions;
}

export type WrfResult = { ok: true; doc: WrfDoc; warnings: string[] } | { ok: false; errors: string[] };

const TOP_KEYS = ['format', 'version', 'kind', 'id', 'title', 'ppq', 'meter', 'tempoBpm', 'lengthTicks', 'voices', 'hits', 'extensions'];
const VOICE_KEYS = ['id', 'name', 'role', 'gain', 'extensions'];
const HIT_KEYS = ['id', 'voiceId', 'tick', 'velocity', 'extensions'];

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const finite = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const nonEmpty = (x: unknown): x is string => typeof x === 'string' && x.length > 0;

/** Validate an already-parsed value. Errors are plain Chinese sentences, at most 12 listed. */
export function validateWrf(x: unknown): WrfResult {
  const errors: string[] = [];
  const err = (m: string) => { if (errors.length < 12) errors.push(m); };
  if (!isObj(x)) return { ok: false, errors: ['不是節奏檔：內容不是 JSON 物件。'] };
  if (x.format !== WRF_FORMAT) return { ok: false, errors: [`不是 WRF 節奏檔（format 應為 "${WRF_FORMAT}"）。`] };
  if (x.version !== WRF_VERSION) return { ok: false, errors: [`不支援的 WRF 版本：${String(x.version)}（這裡只讀 ${WRF_VERSION}）。`] };
  if (x.kind !== WRF_KIND) return { ok: false, errors: [`不支援的 kind：${String(x.kind)}（應為 "${WRF_KIND}"）。`] };
  for (const k of Object.keys(x)) if (!TOP_KEYS.includes(k)) err(`多了規格沒有的欄位「${k}」（私有資料請放在 extensions）。`);
  if (!nonEmpty(x.id)) err('id 必須是非空字串。');
  if (typeof x.title !== 'string') err('title 必須是字串。');
  if (x.ppq !== WRF_PPQ) err('ppq 必須是 960。');
  if (!Array.isArray(x.meter) || x.meter.length !== 2 || x.meter[0] !== 4 || x.meter[1] !== 4) err('meter 必須是 [4, 4]。');
  if (!finite(x.tempoBpm) || x.tempoBpm <= 0) err('tempoBpm 必須是正數。');
  else if (x.tempoBpm < WRF_LIMITS.minBpm || x.tempoBpm > WRF_LIMITS.maxBpm) err(`tempoBpm ${x.tempoBpm} 超出 ${WRF_LIMITS.minBpm}–${WRF_LIMITS.maxBpm}。`);
  const len = x.lengthTicks;
  const lenOk = Number.isInteger(len) && (len as number) > 0 && (len as number) % WRF_BAR === 0 && (len as number) / WRF_BAR >= WRF_LIMITS.minBars && (len as number) / WRF_BAR <= WRF_LIMITS.maxBars;
  if (!lenOk) err(`lengthTicks 必須是 3840 的整數倍（${WRF_LIMITS.minBars}–${WRF_LIMITS.maxBars} 小節）。`);
  if (x.extensions !== undefined && !isObj(x.extensions)) err('extensions 必須是物件。');
  if (!Array.isArray(x.voices)) err('voices 必須是陣列。');
  if (!Array.isArray(x.hits)) err('hits 必須是陣列。');
  if (errors.length) return { ok: false, errors };
  const voices = x.voices as unknown[];
  const hits = x.hits as unknown[];
  if (voices.length > WRF_LIMITS.voices) return { ok: false, errors: [`聲部太多：${voices.length} 個（上限 ${WRF_LIMITS.voices}）。`] };
  if (hits.length > WRF_LIMITS.hits) return { ok: false, errors: [`敲擊太多：${hits.length} 個（上限 ${WRF_LIMITS.hits}）。`] };
  const vids = new Set<string>();
  voices.forEach((v, i) => {
    if (!isObj(v)) { err(`第 ${i + 1} 個聲部不是物件。`); return; }
    for (const k of Object.keys(v)) if (!VOICE_KEYS.includes(k)) err(`聲部 ${String(v.id ?? i + 1)} 多了欄位「${k}」。`);
    if (!nonEmpty(v.id)) err(`第 ${i + 1} 個聲部沒有 id。`);
    else if (vids.has(v.id)) err(`聲部 id 重複：${v.id}。`);
    else vids.add(v.id);
    if (!nonEmpty(v.name)) err(`聲部 ${String(v.id ?? i + 1)} 沒有名稱。`);
    if (!isRole(v.role)) err(`聲部 ${String(v.id ?? i + 1)} 的 role「${String(v.role)}」不在共通列表中。`);
    if (!finite(v.gain) || v.gain < 0 || v.gain > 1) err(`聲部 ${String(v.id ?? i + 1)} 的 gain 必須在 0–1。`);
    if (v.extensions !== undefined && !isObj(v.extensions)) err(`聲部 ${String(v.id ?? i + 1)} 的 extensions 必須是物件。`);
  });
  const hids = new Set<string>();
  hits.forEach((h, i) => {
    if (!isObj(h)) { err(`第 ${i + 1} 個敲擊不是物件。`); return; }
    for (const k of Object.keys(h)) if (!HIT_KEYS.includes(k)) err(`敲擊 ${String(h.id ?? i + 1)} 多了欄位「${k}」。`);
    if (!nonEmpty(h.id)) err(`第 ${i + 1} 個敲擊沒有 id。`);
    else if (hids.has(h.id)) err(`敲擊 id 重複：${h.id}。`);
    else hids.add(h.id);
    if (!nonEmpty(h.voiceId) || !vids.has(h.voiceId)) err(`敲擊 ${String(h.id ?? i + 1)} 指向不存在的聲部「${String(h.voiceId)}」。`);
    if (!Number.isInteger(h.tick) || (h.tick as number) < 0 || (h.tick as number) >= (len as number)) err(`敲擊 ${String(h.id ?? i + 1)} 的 tick ${String(h.tick)} 超出 0–${(len as number) - 1}。`);
    if (!finite(h.velocity) || h.velocity < 0 || h.velocity > 1) err(`敲擊 ${String(h.id ?? i + 1)} 的 velocity 必須在 0–1。`);
    if (h.extensions !== undefined && !isObj(h.extensions)) err(`敲擊 ${String(h.id ?? i + 1)} 的 extensions 必須是物件。`);
  });
  if (errors.length) return { ok: false, errors };
  const warnings: string[] = [];
  if (!hits.length) warnings.push('這個節奏沒有任何敲擊（留白）。');
  return { ok: true, doc: x as unknown as WrfDoc, warnings };
}

/** Parse text (size limit first, then JSON, then validation). */
export function parseWrf(text: string): WrfResult {
  const bytes = typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(text).length : text.length;
  if (bytes > WRF_LIMITS.bytes) return { ok: false, errors: [`檔案太大：${(bytes / 1048576).toFixed(1)} MiB（上限 10 MiB）。`] };
  let x: unknown;
  try { x = JSON.parse(text); } catch { return { ok: false, errors: ['檔案損毀：不是有效的 JSON。'] }; }
  return validateWrf(x);
}

/** Canonical order: fields in spec order, hits sorted by (tick, id). Unknown extensions kept verbatim. */
export function canonicalWrf(d: WrfDoc): WrfDoc {
  const voice = (v: WrfVoice): WrfVoice => ({ id: v.id, name: v.name, role: v.role, gain: v.gain, ...(v.extensions ? { extensions: v.extensions } : {}) });
  const hit = (h: WrfHit): WrfHit => ({ id: h.id, voiceId: h.voiceId, tick: h.tick, velocity: h.velocity, ...(h.extensions ? { extensions: h.extensions } : {}) });
  return {
    format: WRF_FORMAT,
    version: WRF_VERSION,
    kind: WRF_KIND,
    id: d.id,
    title: d.title,
    ppq: 960,
    meter: [4, 4],
    tempoBpm: d.tempoBpm,
    lengthTicks: d.lengthTicks,
    voices: d.voices.map(voice),
    hits: [...d.hits].sort((a, b) => a.tick - b.tick || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)).map(hit),
    ...(d.extensions ? { extensions: d.extensions } : {}),
  };
}

export function serializeWrf(d: WrfDoc): string {
  return JSON.stringify(canonicalWrf(d), null, 2) + '\n';
}

/** Semantic equality: same top fields, voices and hits compared by id (order-free), extensions deep-equal. */
export function sameWrf(a: WrfDoc, b: WrfDoc): { same: boolean; diffs: string[] } {
  const diffs: string[] = [];
  const eq = (x: unknown, y: unknown) => JSON.stringify(sortKeys(x)) === JSON.stringify(sortKeys(y));
  for (const k of ['format', 'version', 'kind', 'id', 'title', 'ppq', 'meter', 'tempoBpm', 'lengthTicks', 'extensions'] as const) if (!eq(a[k], b[k])) diffs.push(k);
  const byId = <T extends { id: string }>(xs: T[]) => new Map(xs.map((x) => [x.id, x]));
  const va = byId(a.voices), vb = byId(b.voices);
  if (va.size !== vb.size) diffs.push(`voices ${va.size} ≠ ${vb.size}`);
  for (const [id, v] of va) if (!eq(v, vb.get(id))) diffs.push(`voice ${id}`);
  const ha = byId(a.hits), hb = byId(b.hits);
  if (ha.size !== hb.size) diffs.push(`hits ${ha.size} ≠ ${hb.size}`);
  for (const [id, h] of ha) if (!eq(h, hb.get(id))) diffs.push(`hit ${id}`);
  return { same: diffs.length === 0, diffs };
}

function sortKeys(x: unknown): unknown {
  if (Array.isArray(x)) return x.map(sortKeys);
  if (isObj(x)) return Object.fromEntries(Object.keys(x).sort().map((k) => [k, sortKeys(x[k])]));
  return x;
}

/** General MIDI percussion keys (channel 10). */
export const GM_DRUM: Record<WrfRole, number | null> = {
  kick: 36, snare: 38, 'closed-hat': 42, 'open-hat': 46, clap: 39, rim: 37, 'low-tom': 45, 'high-tom': 50,
  crash: 49, ride: 51, shaker: 82, tambourine: 54, cowbell: 56, woodblock: 76, 'hand-drum': 64, fx: null,
};
