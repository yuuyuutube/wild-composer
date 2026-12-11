/**
 * Files in and out of the garden.
 *  · WMF in: the person picks which track is the melody (and optionally a range); every
 *    other track can become the world it grows in («我的世界»). The file is never changed.
 *  · WMF out: a revision or a journey, alone or with its world; the garden's own facts
 *    (revision id, parents, how it was made) ride in ONE namespaced extension that other
 *    tools may drop. 04's way-back extension is carried through untouched.
 *  · Garden backup: the whole garden (family tree, worlds, journeys, wizard) as one JSON,
 *    validated on the way back in (size, counts, every line, the family tree).
 */
import { parseWild, semanticErrors } from '@core/storage/wmf';
import { backingOf, withBacking } from '@core/harmony/backings';
import { harmonyOf, withHarmony } from '@core/harmony/model';
import { newId } from '@core/domain/ids';
import type { Patch, Project } from '@core/domain/types';
import { compose, melProject } from './compose';
import { dagErrors, leadPatch, revById } from './garden';
import { materialize } from './journey';
import { NEUTRAL } from './envs';
import { melErrors, slice, MAX_NOTES } from './mel';
import { GARDEN_FORMAT, GARDEN_SCHEMA, LEAD, type Environment, type Garden, type Journey, type Mel, type Revision } from './types';

export const GARDEN_EXT = 'claude.wild-composer.melody-garden';
export const BACKUP_EXT = '.wild-garden.json';
export const MAX_BACKUP_BYTES = 20 * 1024 * 1024;
export const MAX_REVISIONS = 2000;

// ── WMF in ──────────────────────────────────────────────────────────────

export interface TrackInfo { id: string; name: string; notes: number; low: number; high: number; isBacking: boolean; isHarmony: boolean }

export function tracksOf(p: Project): TrackInfo[] {
  const b = backingOf(p);
  const h = harmonyOf(p);
  return p.tracks.map((t) => {
    const ns = p.notes.filter((n) => n.trackId === t.id);
    return {
      id: t.id, name: t.name, notes: ns.length,
      low: ns.length ? Math.min(...ns.map((n) => n.pitch)) : 0, high: ns.length ? Math.max(...ns.map((n) => n.pitch)) : 0,
      isBacking: !!b?.trackIds.includes(t.id), isHarmony: !!h && (h.harmonyTrackId === t.id || h.bassTrackId === t.id),
    };
  });
}

/** The track most likely to be the melody: not backing / harmony, most notes, highest centre on ties. */
export function guessMelodyTrack(p: Project): string | null {
  const ts = tracksOf(p).filter((t) => t.notes > 0);
  const pool = ts.filter((t) => !t.isBacking && !t.isHarmony);
  const list = pool.length ? pool : ts;
  list.sort((a, b) => b.notes - a.notes || (b.low + b.high) - (a.low + a.high));
  return list[0]?.id ?? null;
}

export interface Imported { mel: Mel; patch: Patch; env: Environment | null; notes: string[] }

/**
 * One track (optionally a range [a, b) — crossing notes cut and said so) as a seed line;
 * the other tracks (chosen) as the world, with 02 harmony / 01 backing info kept.
 */
export function importFromProject(p: Project, o: { melodyTrack: string; range?: { a: number; b: number } | null; backingTracks?: string[]; title?: string; fileName?: string; kind?: 'wmf' | 'sibling' | 'handoff'; tool?: string }): Imported | { error: string } {
  const t = p.tracks.find((x) => x.id === o.melodyTrack);
  if (!t) return { error: '找不到選取的旋律聲部' };
  const patch = p.patches.find((x) => x.id === t.patchId);
  if (!patch) return { error: '旋律聲部沒有音色' };
  const notes: string[] = [];
  let mel: Mel = { notes: p.notes.filter((n) => n.trackId === t.id).map((n) => ({ ...n, trackId: LEAD })), lengthTicks: p.lengthTicks };
  if (o.range && (o.range.a > 0 || o.range.b < p.lengthTicks)) {
    const s = slice(mel, o.range.a, o.range.b, 'cut');
    mel = s.mel;
    if (s.cut) notes.push(`${s.cut} 個跨過範圍邊界的音被切在邊界上`);
  }
  for (const n of mel.notes) { if (n.sourceStrokeId !== undefined) delete (n as { sourceStrokeId?: string }).sourceStrokeId; }
  if (!mel.notes.length) notes.push('這個範圍裡沒有音：從空白開始也可以');
  if (mel.notes.length > MAX_NOTES) return { error: `音太多（${mel.notes.length}），上限 ${MAX_NOTES}` };
  const e = melErrors(mel);
  if (e.length) return { error: e[0] };
  const others = (o.backingTracks ?? p.tracks.filter((x) => x.id !== t.id && p.notes.some((n) => n.trackId === x.id)).map((x) => x.id)).filter((id) => id !== t.id);
  let env: Environment | null = null;
  if (others.length) {
    const keep = new Set(others);
    let bp: Project = {
      ...p, tracks: p.tracks.filter((x) => keep.has(x.id)), notes: p.notes.filter((n) => keep.has(n.trackId)).map((n) => { const { sourceStrokeId: _s, ...r } = n; return r; }), strokes: [],
    };
    bp = { ...bp, patches: p.patches.filter((x) => bp.tracks.some((tt) => tt.patchId === x.id)) };
    if (o.range && (o.range.a > 0 || o.range.b < p.lengthTicks)) {
      const a = o.range.a, b = o.range.b;
      bp = { ...bp, lengthTicks: b - a, notes: bp.notes.filter((n) => n.startTick < b && n.startTick + n.durationTicks > a).map((n) => { const s = Math.max(a, n.startTick); const x = { ...n, startTick: s - a, durationTicks: Math.min(b, n.startTick + n.durationTicks) - s }; if (x.pitchCurve) { x.pitchCurve = x.pitchCurve.filter((c) => c.tickOffset <= x.durationTicks && c.tickOffset >= 0); if (!x.pitchCurve.length || x.pitchCurve[0].tickOffset !== 0) delete x.pitchCurve; } return x; }) };
      // a range cuts 02's strips: they come along only when the range is the whole work
      if (harmonyOf(bp)) { bp = withHarmony(bp, null); notes.push('只取一段時，02 的和弦條不帶過來；和聲改由伴奏的音推測'); }
    }
    bp = withBacking(bp, { version: 1, trackIds: bp.tracks.map((x) => x.id), source: 'import', title: p.title, repeats: 1, from: { id: p.id, title: p.title, tempoBpm: p.tempoBpm, lengthTicks: p.lengthTicks } } as never);
    env = {
      id: newId('env'), presetId: 'mine', name: `我的世界・${o.title ?? p.title}`, backing: bp, groove: null, repeat: 'loop', prefs: { ...NEUTRAL, world: harmonyOf(bp) ? 'guide' : 'scale' }, tempoBpm: p.tempoBpm,
      conditions: [`伴奏：${bp.tracks.map((x) => x.name).join('、')}（照原樣）`, harmonyOf(bp) ? '和聲：02 的和弦條（已知）' : '和聲：由伴奏的音推測（可能不準）'],
      source: { kind: o.kind ?? 'wmf', title: p.title, fileName: o.fileName, tool: o.tool, trackIds: others },
    };
  }
  return { mel, patch: structuredClone(patch), env, notes };
}

export function parseWmfText(text: string): { project: Project } | { error: string } {
  const r = parseWild(text);
  return r.ok && r.project ? { project: r.project } : { error: r.errors.join(' ') };
}

// ── WMF out ─────────────────────────────────────────────────────────────

export interface GardenMeta { v: 1; revisionId?: string; parentIds?: string[]; origin?: string; op?: string; journeyId?: string; clips?: number; envName?: string }

/** A revision as WMF (with its world when asked). Unknown extensions of its source are kept. */
export function revisionProject(g: Garden, rev: Revision, o: { withWorld?: boolean; env?: Environment | null } = {}): Project {
  const env = o.env !== undefined ? o.env : (revById(g, rev.id) && g.envId ? g.environments.find((e) => e.id === g.envId) ?? null : null);
  const base = o.withWorld && env?.backing ? compose({ title: rev.name, tempoBpm: g.tempoBpm, layers: [{ mel: rev.mel, patch: rev.patch, trackId: LEAD, name: '主旋律' }], env, withBacking: true }) : melProject(rev.mel, rev.patch, rev.name, g.tempoBpm, env?.backing?.assistance);
  const meta: GardenMeta = { v: 1, revisionId: rev.id, parentIds: rev.parentIds, origin: rev.origin, op: rev.op.label, envName: o.withWorld ? env?.name : undefined };
  return { ...base, id: rev.id, extensions: { ...(rev.source?.extensions ?? {}), ...(base.extensions ?? {}), [GARDEN_EXT]: meta } };
}

export function journeyProject(g: Garden, j: Journey, o: { withWorld?: boolean; env?: Environment | null } = {}): { project: Project; notes: string[] } {
  const m = materialize(g, j);
  const first = j.clips.map((c) => revById(g, c.revId)).find(Boolean) ?? null;
  const patch = first?.patch ?? g.revisions[0]?.patch;
  const notes: string[] = [];
  if (m.missing) notes.push(`${m.missing} 段找不到原本的版本，用留白代替`);
  const patches = new Set(j.clips.map((c) => revById(g, c.revId)?.patch.id).filter(Boolean));
  if (patches.size > 1) notes.push('旅程裡的段落用了不同音色：匯出時統一用第一段的音色');
  if (!patch) return { project: melProject(m.mel, leadPatch(g.timbre), j.title, g.tempoBpm), notes };
  const env = o.env !== undefined ? o.env : g.environments.find((e) => e.id === g.envId) ?? null;
  const base = o.withWorld && env?.backing ? compose({ title: j.title, tempoBpm: g.tempoBpm, layers: [{ mel: m.mel, patch, trackId: LEAD, name: '主旋律' }], env, withBacking: true }) : melProject(m.mel, patch, j.title, g.tempoBpm, env?.backing?.assistance);
  const meta: GardenMeta = { v: 1, journeyId: j.id, clips: j.clips.length, envName: o.withWorld ? env?.name : undefined };
  return { project: { ...base, extensions: { ...(base.extensions ?? {}), [GARDEN_EXT]: meta } }, notes };
}

/** Last check before anything leaves: the core's own semantic rules. */
export const exportErrors = (p: Project) => semanticErrors(p);

// ── garden backup ───────────────────────────────────────────────────────

export function serializeGarden(g: Garden): string {
  return JSON.stringify({ ...g, exportedAt: Date.now() }, null, 1) + '\n';
}

export type GardenParse = { ok: true; garden: Garden; warnings: string[] } | { ok: false; errors: string[] };

/** Read a backup. Refused as a whole when any part is wrong (the file is never changed). */
export function parseGarden(text: string): GardenParse {
  if (new TextEncoder().encode(text).length > MAX_BACKUP_BYTES) return { ok: false, errors: ['檔案太大（上限 20 MB）'] };
  let d: unknown;
  try { d = JSON.parse(text); } catch { return { ok: false, errors: ['這不是有效的 JSON 檔案'] }; }
  const g = d as Garden;
  if (!g || typeof g !== 'object') return { ok: false, errors: ['檔案內容不是一座花園'] };
  if (g.format !== GARDEN_FORMAT) return { ok: false, errors: ['這不是旋律花園的備份檔'] };
  if (g.localSchemaVersion !== GARDEN_SCHEMA) return { ok: false, errors: [`不支援的備份版本 ${String(g.localSchemaVersion)}`] };
  if (!Array.isArray(g.revisions) || !Array.isArray(g.environments) || !Array.isArray(g.journeys)) return { ok: false, errors: ['備份缺少家族樹、世界或旅程'] };
  if (g.revisions.length > MAX_REVISIONS) return { ok: false, errors: [`版本太多（上限 ${MAX_REVISIONS}）`] };
  const errors: string[] = [];
  for (const r of g.revisions) {
    if (!r || typeof r.id !== 'string' || !Array.isArray(r.parentIds) || !r.mel || !r.patch) { errors.push('有一個版本缺少必要欄位'); continue; }
    const e = melErrors(r.mel);
    if (e.length) errors.push(`版本「${r.name}」：${e[0]}`);
    const pe = semanticErrors(melProject(r.mel, r.patch, r.name ?? '', 100));
    if (pe.length) errors.push(`版本「${r.name}」：${pe[0]}`);
  }
  errors.push(...dagErrors(g.revisions.filter((r) => r && typeof r.id === 'string' && Array.isArray(r.parentIds))));
  for (const env of g.environments) if (env.backing) { const pe = semanticErrors(env.backing); if (pe.length) errors.push(`世界「${env.name}」：${pe[0]}`); }
  const ids = new Set(g.revisions.map((r) => r.id));
  for (const j of g.journeys) for (const c of j.clips ?? []) if (c.revId && !ids.has(c.revId)) errors.push(`旅程「${j.title}」用到不存在的版本`);
  if (errors.length) return { ok: false, errors: errors.slice(0, 8) };
  const warnings: string[] = [];
  const garden: Garden = { ...g, selectedId: g.selectedId && ids.has(g.selectedId) ? g.selectedId : g.revisions[g.revisions.length - 1]?.id ?? null, envId: g.envId && g.environments.some((e) => e.id === g.envId) ? g.envId : null };
  delete (garden as { exportedAt?: unknown }).exportedAt;
  return { ok: true, garden, warnings };
}
