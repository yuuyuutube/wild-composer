/**
 * WMF v0.1 adapter: parse → schema → semantic checks → asset.
 * Nothing in a file is ever executed; strings are treated as plain data.
 * Unknown extensions are kept byte-for-byte (we keep the parsed objects as-is).
 */
import Ajv2020 from 'ajv/dist/2020';
import schema from '../contracts/wmf-melody-v0.1.schema.json';
import { noteEnd } from '../domain/music';
import type { Project } from '../domain/types';

export const MAX_BYTES = 10 * 1024 * 1024;
export const MAX_NOTES = 10_000;
export const MAX_POINTS = 100_000;

const ajv = new Ajv2020({ allErrors: true, strict: false });
const validateSchema = ajv.compile(schema);

export interface ImportResult {
  ok: boolean;
  project?: Project;
  errors: string[];
  warnings: string[];
}

function fail(...errors: string[]): ImportResult {
  return { ok: false, errors, warnings: [] };
}

export function parseWild(input: string | ArrayBuffer | unknown): ImportResult {
  let data: unknown = input;
  if (typeof input === 'string' || input instanceof ArrayBuffer) {
    const text = typeof input === 'string' ? input : new TextDecoder('utf-8', { fatal: false }).decode(input);
    const bytes = typeof input === 'string' ? new TextEncoder().encode(input).length : input.byteLength;
    if (bytes > MAX_BYTES) return fail(`檔案太大（${(bytes / 1048576).toFixed(1)} MB），上限 10 MB。`);
    try {
      data = JSON.parse(text);
    } catch {
      return fail('這不是有效的 JSON 檔案，可能已損毀。');
    }
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return fail('檔案內容不是一份作品。');
  const d = data as Record<string, unknown>;
  if (d.format !== 'wild-music') return fail('這不是 WILD COMPOSER 的作品檔（format 不是 wild-music）。');
  if (d.version !== '0.1.0') return fail(`不支援的版本「${String(d.version)}」。目前只能開啟 0.1.0；原檔不會被修改，請保留備份。`);
  if (d.kind !== 'melody') return fail(`這份檔案的類型是「${String(d.kind)}」，旋律畫布只能開啟 melody。`);

  if (!validateSchema(data)) {
    const errs = (validateSchema.errors ?? []).slice(0, 6).map((e) => `${e.instancePath || '(根)'} ${e.message ?? ''}`.trim());
    return fail('檔案格式不符合 WMF v0.1：', ...errs);
  }
  const p = data as unknown as Project;
  const errors = semanticErrors(p);
  if (errors.length) return fail('檔案內容有矛盾：', ...errors.slice(0, 8));
  return { ok: true, project: p, errors: [], warnings: [] };
}

export function semanticErrors(p: Project): string[] {
  const errors: string[] = [];
  const dup = (kind: string, ids: string[]) => {
    const seen = new Set<string>();
    for (const id of ids) {
      if (seen.has(id)) errors.push(`${kind} id「${id}」重複`);
      seen.add(id);
    }
    return seen;
  };
  const patchIds = dup('patch', p.patches.map((x) => x.id));
  const trackIds = dup('track', p.tracks.map((x) => x.id));
  dup('note', p.notes.map((x) => x.id));
  const strokeIds = dup('stroke', (p.strokes ?? []).map((x) => x.id));

  for (const t of p.tracks) if (!patchIds.has(t.patchId)) errors.push(`track「${t.id}」引用不存在的 patch「${t.patchId}」`);
  for (const pa of p.patches) {
    const sum = pa.portable.partials.reduce((s, x) => s + x.amplitude, 0);
    if (!(sum > 0 && sum <= 1 + 1e-9)) errors.push(`patch「${pa.id}」的 partial 振幅總和必須介於 0 與 1 之間（目前 ${sum.toFixed(3)}）`);
  }
  for (const n of p.notes) {
    if (!trackIds.has(n.trackId)) errors.push(`note「${n.id}」引用不存在的 track「${n.trackId}」`);
    if (n.sourceStrokeId !== undefined && !strokeIds.has(n.sourceStrokeId)) errors.push(`note「${n.id}」引用不存在的 stroke「${n.sourceStrokeId}」`);
    if (noteEnd(n) > p.lengthTicks) errors.push(`note「${n.id}」超出片段長度`);
    if (n.pitchCurve) {
      const c = n.pitchCurve;
      if (c[0].tickOffset !== 0) errors.push(`note「${n.id}」的音高曲線第一點必須在 0`);
      for (let i = 1; i < c.length; i++) if (c[i].tickOffset <= c[i - 1].tickOffset) { errors.push(`note「${n.id}」的音高曲線時間必須嚴格遞增`); break; }
      if (c[c.length - 1].tickOffset > n.durationTicks) errors.push(`note「${n.id}」的音高曲線超過音符長度`);
      for (const pt of c) {
        const eff = n.pitch + pt.semitones;
        if (eff < 0 || eff > 127) { errors.push(`note「${n.id}」的音高曲線超出 0–127`); break; }
      }
    }
  }
  let points = 0;
  for (const s of p.strokes ?? []) {
    if (!trackIds.has(s.trackId)) errors.push(`stroke「${s.id}」引用不存在的 track「${s.trackId}」`);
    if (s.startTick > s.endTick) errors.push(`stroke「${s.id}」的 startTick 大於 endTick`);
    if (s.endTick > p.lengthTicks) errors.push(`stroke「${s.id}」超出片段長度`);
    if (s.pitchLow > s.pitchHigh) errors.push(`stroke「${s.id}」的 pitchLow 大於 pitchHigh`);
    points += s.points.length;
  }
  if (p.notes.length > MAX_NOTES) errors.push(`音符數量超過 ${MAX_NOTES}`);
  if (points > MAX_POINTS) errors.push(`筆觸點數超過 ${MAX_POINTS}`);
  return errors;
}

/** Serialise. Field order may change; content never does. */
export function exportWild(p: Project): string {
  return JSON.stringify(p, null, 2) + '\n';
}

// ── semantic equality (used by tests and the round-trip report) ─────────

const ID_COLLECTIONS = new Set(['tracks', 'patches', 'notes', 'strokes']);

export function semanticEqual(a: unknown, b: unknown, key = ''): boolean {
  if (a === b) return true;
  if (typeof a === 'number' && typeof b === 'number') return a === b;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    if (ID_COLLECTIONS.has(key)) {
      const mb = new Map(b.map((x) => [(x as { id: string }).id, x]));
      return a.every((x) => mb.has((x as { id: string }).id) && semanticEqual(x, mb.get((x as { id: string }).id)));
    }
    return a.every((x, i) => semanticEqual(x, b[i]));
  }
  if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) {
    const ka = Object.keys(a as object).filter((k) => (a as Record<string, unknown>)[k] !== undefined);
    const kb = Object.keys(b as object).filter((k) => (b as Record<string, unknown>)[k] !== undefined);
    if (ka.length !== kb.length) return false;
    return ka.every((k) => semanticEqual((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], k));
  }
  return false;
}

/** What will be approximate when this file plays here. */
export function fallbackNotes(p: Project, understood: (patchId: string) => boolean): string[] {
  return p.patches.filter((x) => !understood(x.id)).map((x) => x.name);
}

export function safeFileName(title: string, ext: string): string {
  const base = title.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').trim().slice(0, 80) || 'melody';
  return `${base}${ext}`;
}
