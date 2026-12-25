/**
 * Music blocks: immutable snapshots of a work (from 02, 01, a file, the shared
 * reference or a groove preset). Roles are read from what the source tool
 * actually recorded; anything unknown stays 「未分類」 until the user says.
 */
import { EXT, type Project, type Track } from '@core/domain/types';
import { harmonyOf } from '@core/harmony/model';
import { backingTrackIds } from '@core/harmony/backings';
import { grooveById, isCustomRhythm, type GrooveSettings } from '@core/domain/grooves';
import { rhythmFromWrf } from '@core/storage/wrfBridge';
import type { WrfDoc } from '@core/storage/wrf';
import { newId } from '@core/domain/ids';
import { BAR, BEAT, GROOVE_PART, type Block, type BlockGroove, type Part, type Role, type SourceTool } from './types';

const ROLE_WORDS: Array<[RegExp, Role]> = [
  [/低音|bass/i, 'bass'],
  [/和聲|和弦|chord|harmony|pad/i, 'harmony'],
  [/回應|對位|response|counter/i, 'response'],
  [/鼓|drum|perc/i, 'drums'],
  [/主旋律|旋律|melody|lead|vocal|主唱/i, 'melody'],
];

/** The groove a work played with (01 and 02 store it the same way), or null. */
export function grooveOf(p: Project): BlockGroove | null {
  const g = (p.extensions?.[EXT] as { groove?: Partial<BlockGroove & { on: boolean }> } | undefined)?.groove;
  if (!g || !g.on) return null;
  const rhythm = isCustomRhythm(g.rhythm) ? g.rhythm : null;
  if (!rhythm && (typeof g.preset !== 'string' || !grooveById(g.preset))) return null;
  return {
    preset: typeof g.preset === 'string' && grooveById(g.preset) ? g.preset : 'velvet',
    ...(rhythm ? { rhythm } : {}),
    variant: typeof g.variant === 'number' ? g.variant : 0,
    swing: typeof g.swing === 'number' ? g.swing : null,
    density: typeof g.density === 'number' ? g.density : 1,
    dynamics: typeof g.dynamics === 'number' ? g.dynamics : 0.5,
    volume: typeof g.volume === 'number' ? g.volume : 0.5,
  };
}

/**
 * Roles from what the tools recorded:
 * - 02 / 01 harmony data: the harmony and bass tracks; the other tracks are the melody.
 * - 01 backing: the backing tracks are accompaniment; 01's own tracks are melodies.
 * - anything else: a track name that clearly says it, otherwise 未分類.
 */
export function detectRoles(p: Project, tool: SourceTool): Record<string, Role> {
  const out: Record<string, Role> = {};
  const h = harmonyOf(p);
  const backing = backingTrackIds(p);
  const used = new Set(p.notes.map((n) => n.trackId));
  for (const t of p.tracks) {
    if (h && t.id === h.harmonyTrackId) { out[t.id] = 'harmony'; continue; }
    if (h && t.id === h.bassTrackId) { out[t.id] = 'bass'; continue; }
    const named = ROLE_WORDS.find(([re]) => re.test(t.name))?.[1];
    if (named) { out[t.id] = named; continue; }
    if (backing.has(t.id)) { out[t.id] = 'other'; continue; }
    // the melody tools: 01's tracks and 02's reference tracks are melodies
    if ((tool === '01' || tool === '02' || h) && used.has(t.id)) {
      const melodic = p.tracks.filter((x) => used.has(x.id) && (!h || (x.id !== h.harmonyTrackId && x.id !== h.bassTrackId)) && !backing.has(x.id));
      out[t.id] = melodic[0]?.id === t.id ? 'melody' : 'response';
      continue;
    }
    out[t.id] = 'unknown';
  }
  return out;
}

export function partsOf(p: Project, roles: Record<string, Role>, groove: BlockGroove | null): Part[] {
  const count = new Map<string, number>();
  for (const n of p.notes) count.set(n.trackId, (count.get(n.trackId) ?? 0) + 1);
  const parts: Part[] = p.tracks
    .filter((t) => (count.get(t.id) ?? 0) > 0)
    .map((t: Track) => ({ id: t.id, name: t.name || '聲部', role: roles[t.id] ?? 'unknown', noteCount: count.get(t.id) ?? 0 }));
  if (groove) parts.push({ id: GROOVE_PART, name: `鼓：${groove.rhythm?.title ?? grooveById(groove.preset)?.name ?? groove.preset}`, role: 'drums', noteCount: 0 });
  return parts;
}

let colorTurn = 0;

export function blockFromProject(p: Project, source: Block['source'], opts: { name?: string; roles?: Record<string, Role>; color?: number } = {}): Block {
  const groove = grooveOf(p);
  const roles = { ...detectRoles(p, source.tool), ...(opts.roles ?? {}) };
  const id = newId('blk');
  return {
    id,
    familyId: id,
    parentIds: [],
    name: (opts.name ?? p.title ?? '').trim() || '未命名片段',
    createdAt: Date.now(),
    source,
    snapshot: structuredClone(p),
    parts: partsOf(p, roles, groove),
    groove,
    tempoBpm: p.tempoBpm,
    lengthTicks: p.lengthTicks,
    color: opts.color ?? colorTurn++ % 8,
    tags: [],
    fav: false,
  };
}

/** A drums-only block from a shared groove preset (Groove Companion adapter, not a drum machine). */
export function blockFromGroove(presetId: string, bars: number, tempoBpm: number, settings: Partial<GrooveSettings> = {}): Block | null {
  const preset = grooveById(presetId);
  if (!preset) return null;
  const groove: BlockGroove = { preset: presetId, variant: settings.variant ?? 0, swing: settings.swing ?? null, density: settings.density ?? 1, dynamics: settings.dynamics ?? 0.5, volume: 0.55 };
  const lengthTicks = Math.max(1, bars) * BAR;
  const snapshot: Project = {
    format: 'wild-music', version: '0.1.0', kind: 'melody', id: newId('grv'), title: preset.name, ppq: 960, tempoBpm, meter: [4, 4], lengthTicks,
    tracks: [{ id: 'silent', name: '（只有鼓）', patchId: 'p0', gain: 0 }],
    patches: [{ id: 'p0', name: '無', portable: { partials: [{ ratio: 1, amplitude: 0.1 }], attackSec: 0.01, decaySec: 0.1, sustain: 0.5, releaseSec: 0.1, gain: 0 } }],
    notes: [],
    assistance: { mode: 'greenhouse', pitchSnap: 'scale', timeSnapTicks: 240, rootPitchClass: 0, scaleIntervals: [0, 2, 4, 5, 7, 9, 11] },
    extensions: { [EXT]: { groove: { on: true, ...groove } } },
  };
  const id = newId('blk');
  return {
    id, familyId: `groove-${presetId}`, parentIds: [], name: preset.name, createdAt: Date.now(),
    source: { tool: 'groove', title: preset.name }, snapshot, parts: partsOf(snapshot, {}, groove), groove,
    tempoBpm, lengthTicks, color: 7, tags: [], fav: false,
  };
}

/**
 * A drums-only block from a WRF rhythm (03 RHYTHM STAMP or a .wild-rhythm.json): played exactly as
 * written by the shared drum engine; the WRF is kept inside so it can go back to 03.
 */
export function blockFromRhythm(doc: WrfDoc, source: Block['source'], volume = 0.6): Block {
  const rhythm = rhythmFromWrf(doc, source.title);
  const groove: BlockGroove = { preset: 'velvet', variant: 0, swing: null, density: 1, dynamics: 0.5, volume, rhythm };
  const snapshot: Project = {
    format: 'wild-music', version: '0.1.0', kind: 'melody', id: newId('rhy'), title: doc.title || '我的節奏', ppq: 960, tempoBpm: doc.tempoBpm, meter: [4, 4], lengthTicks: doc.lengthTicks,
    tracks: [{ id: 'silent', name: '（只有鼓）', patchId: 'p0', gain: 0 }],
    patches: [{ id: 'p0', name: '無', portable: { partials: [{ ratio: 1, amplitude: 0.1 }], attackSec: 0.01, decaySec: 0.1, sustain: 0.5, releaseSec: 0.1, gain: 0 } }],
    notes: [],
    assistance: { mode: 'greenhouse', pitchSnap: 'scale', timeSnapTicks: 240, rootPitchClass: 0, scaleIntervals: [0, 2, 4, 5, 7, 9, 11] },
    extensions: { [EXT]: { groove: { on: true, ...groove } } },
  };
  const id = newId('blk');
  return {
    id, familyId: `rhythm-${doc.id}`, parentIds: [], name: doc.title || '我的節奏', createdAt: Date.now(),
    source, snapshot, parts: partsOf(snapshot, {}, groove), groove,
    tempoBpm: doc.tempoBpm, lengthTicks: doc.lengthTicks, color: 7, tags: ['節奏'], fav: false,
  };
}

/** 「A・倒影」; a longer chain keeps its first name and the newest step: 「A・…・育種」. */
export function derivedName(parent: string, label: string): string {
  const parts = parent.split('・');
  return parts.length >= 2 ? `${parts[0]}・…・${label}` : `${parent}・${label}`;
}

/** A new revision made from `parent`: same family, its own id, the parent's music untouched. */
export function deriveBlock(parent: Block, snapshot: Project, transform: NonNullable<Block['transform']>, name?: string): Block {
  const groove = parent.groove;
  const roles: Record<string, Role> = Object.fromEntries(parent.parts.map((x) => [x.id, x.role]));
  return {
    id: newId('blk'),
    familyId: parent.familyId,
    parentIds: [parent.id],
    name: name ?? derivedName(parent.name, transform.label),
    createdAt: Date.now(),
    source: { tool: '04', title: parent.source.title },
    transform,
    snapshot,
    parts: partsOf(snapshot, roles, groove).map((p) => ({ ...p, name: parent.parts.find((x) => x.id === p.id)?.name ?? p.name })),
    groove,
    tempoBpm: snapshot.tempoBpm,
    lengthTicks: snapshot.lengthTicks,
    color: parent.color,
    tags: [...parent.tags],
    fav: false,
  };
}

export const barsOf = (ticks: number) => ticks / BAR;
export const secondsOf = (ticks: number, bpm: number) => (ticks / 960) * (60 / bpm);

export function fmtBars(ticks: number): string {
  const b = ticks / BAR;
  if (Number.isInteger(b)) return `${b} 小節`;
  const beats = ticks / 960;
  if (Number.isInteger(beats)) return `${Math.floor(b)} 小節 ${beats % 4} 拍`;
  return `${b.toFixed(2)} 小節`;
}

export function fmtSec(ticks: number, bpm: number): string {
  const s = secondsOf(ticks, bpm);
  if (s < 60) return `${s.toFixed(1)} 秒`;
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.round(s - m * 60)).padStart(2, '0')}`;
}

/** Family members of a block in a list (ancestors and descendants). */
export function familyOf(blocks: Block[], b: Block): Block[] {
  return blocks.filter((x) => x.familyId === b.familyId);
}

/** 08 can say who leads where. Returns sections that cover the whole block, on whole beats, or null when there is nothing to split. */
export const TURN_EXT = 'claude.wild-composer.turns';
export function turnsOf(b: Block): Array<{ title: string; lengthTicks: number }> | null {
  const raw = (b.snapshot.extensions?.[TURN_EXT] as { sections?: unknown } | undefined)?.sections;
  if (!Array.isArray(raw)) return null;
  const cuts = raw.flatMap((x: { at?: unknown; title?: unknown }) => (typeof x?.at === 'number' && Number.isFinite(x.at) ? [{ a: Math.round(x.at / BEAT) * BEAT, title: typeof x.title === 'string' && x.title.trim() ? x.title.trim().slice(0, 40) : '段落' }] : []))
    .filter((x) => x.a >= 0 && x.a < b.lengthTicks).sort((x, y) => x.a - y.a).filter((x, i, all) => !i || x.a > all[i - 1].a).slice(0, 64);
  if (cuts.length < 2) return null;
  cuts[0] = { ...cuts[0], a: 0 };
  return cuts.map((x, i) => ({ title: x.title, lengthTicks: (cuts[i + 1]?.a ?? b.lengthTicks) - x.a }));
}
