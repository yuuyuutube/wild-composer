/**
 * Parallel worlds, taken apart (P2, pure).
 *
 * A world is five parts: the harmony's sound, the bass's sound, the playing (pattern,
 * density, loudness), the bass line's strategy and the drums. A mix takes each part from
 * any world, or keeps the work's own. It obeys the same rules as a whole world: the chord
 * skeleton (roots, upper pitches, boundaries) and the melody never change, locked strips
 * are not touched, a locked bass keeps its pitch, tempo is kept.
 *
 * Applied to a selection, only the parts that belong to strips (playing and bass line)
 * can change there: the two sounds and the drums belong to the whole work, so they are
 * left out and said, never silently applied everywhere.
 */
import type { Project } from '@core/domain/types';
import { EXT } from '@core/domain/types';
import { ensureHarmony, harmonyOf, putRegion } from '@core/harmony/model';
import { setVoiceTimbre } from '../app/ops';
import { facts, m12 } from './chords';
import { regionIntervals, type BpHarmonyRegion } from './blueprint';
import { worldById, WORLDS, type World } from './worlds';

export type WorldPart = 'sound' | 'bassSound' | 'playing' | 'bassline' | 'drums';
export const WORLD_PARTS: Array<{ id: WorldPart; name: string; whole: boolean }> = [
  { id: 'sound', name: '和聲的聲音', whole: true },
  { id: 'bassSound', name: '低音的聲音', whole: true },
  { id: 'playing', name: '彈法', whole: false },
  { id: 'bassline', name: '低音怎麼走', whole: false },
  { id: 'drums', name: '鼓', whole: true },
];
export const partName = (p: WorldPart) => WORLD_PARTS.find((x) => x.id === p)!.name;

/** World id per part; null = keep the work's own. */
export type Mix = Record<WorldPart, string | null>;
export const KEEP_ALL: Mix = { sound: null, bassSound: null, playing: null, bassline: null, drums: null };
export const mixOf = (worldId: string): Mix => ({ sound: worldId, bassSound: worldId, playing: worldId, bassline: worldId, drums: worldId });

/** The one world every part comes from, if there is one. */
export function uniformWorld(mix: Mix): string | null {
  const ids = new Set(Object.values(mix));
  return ids.size === 1 && !ids.has(null) ? [...ids][0] : null;
}

export function describeMix(mix: Mix): string {
  const u = uniformWorld(mix);
  if (u) return worldById(u)?.name ?? u;
  const parts = WORLD_PARTS.filter((p) => mix[p.id]).map((p) => `${p.name}：${worldById(mix[p.id]!)?.name ?? '？'}`);
  return parts.length ? parts.join('・') : '原本的';
}

/** Only known world ids survive (a stored or imported mix may name a world that no longer exists). */
export function cleanMix(raw: unknown): Mix {
  const m = (raw ?? {}) as Record<string, unknown>;
  const out = { ...KEEP_ALL };
  for (const p of WORLD_PARTS) { const v = m[p.id]; if (typeof v === 'string' && worldById(v)) out[p.id] = v; }
  return out;
}

export interface Span { start: number; end: number }

const extOf = (p: Project) => (p.extensions?.[EXT] as Record<string, unknown> | undefined) ?? {};

function bassFor(r: BpHarmonyRegion, style: World['bassStyle']): number | null {
  let bass = r.bass;
  if (r.bassLock || bass === null) return bass;
  if (style === 'fifth') {
    const f = facts(regionIntervals(r)).fifth;
    if (f !== null) { const pc = m12(r.root + f); let b = bass - 12; while (m12(b) !== pc) b++; bass = b < 33 ? b + 12 : b; }
  } else if (style === 'low' && bass - 12 >= 31) bass -= 12;
  return bass;
}

/**
 * The work with a mix applied, to the whole work (span null) or to the strips inside a span.
 * `skipped`: parts asked for that could not apply there (whole-work parts with a span).
 */
export function applyMix(p: Project, mix: Mix, span: Span | null = null): { project: Project; changed: string[]; skipped: WorldPart[] } {
  if (!harmonyOf(p)) return { project: p, changed: [], skipped: [] };
  const w = (part: WorldPart) => (mix[part] ? worldById(mix[part]!) ?? null : null);
  const skipped = span ? WORLD_PARTS.filter((x) => x.whole && mix[x.id]).map((x) => x.id) : [];
  let q = p;
  if (!span && w('sound')) q = setVoiceTimbre(q, 'harmony', w('sound')!.harmony);
  if (!span && w('bassSound')) q = setVoiceTimbre(q, 'bass', w('bassSound')!.bass);
  q = ensureHarmony(q).project;
  const play = w('playing');
  const line = w('bassline');
  const changed: string[] = [];
  if (play || line) {
    for (const r0 of [...harmonyOf(q)!.regions]) {
      const r = r0 as BpHarmonyRegion;
      if (r.locked || !r.upper.length) continue;
      if (span && (r.start < span.start || r.start + r.dur > span.end)) continue;
      const next: BpHarmonyRegion = { ...r };
      if (play) { next.perf = play.perf; next.density = play.density; next.velocity = play.velocity; }
      if (line) next.bass = bassFor(r, line.bassStyle);
      q = putRegion(q, harmonyOf(q)!, { ...next, source: { ...(r.source ?? { kind: 'swatch' }) } });
      changed.push(r.id);
    }
  }
  const drums = !span ? w('drums') : null;
  const uni = uniformWorld(mix);
  const ext = { ...extOf(q) };
  if (drums) {
    const g = (ext.groove as Record<string, unknown> | undefined) ?? {};
    ext.groove = { version: 1, volume: 0.5, preset: 'velvet', variant: 0, swing: null, density: 1, dynamics: 0.5, ...g, on: drums.groove.on, ...(drums.groove.preset ? { preset: drums.groove.preset } : {}) };
  }
  if (!span) ext.world = uni ? { id: uni, version: 1 } : { id: 'mix', version: 1, mix: { ...mix } };
  q = { ...q, extensions: { ...(q.extensions ?? {}), [EXT]: ext } };
  return { project: q, changed, skipped };
}

/** The drums a mix asks the engine for while previewing (null = the work's own). */
export function mixDrums(mix: Mix): World['groove'] | null {
  const d = mix.drums ? worldById(mix.drums) : null;
  return d ? d.groove : null;
}

/** A personal world (個人化場景): a named mix, kept in 02's own database. */
export interface PersonalWorld { id: string; name: string; mix: Mix; createdAt: number; updatedAt: number; version: 1 }

export { WORLDS };
