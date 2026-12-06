/**
 * 我的印章 (spec §6, P1): a piece of YOUR pattern kept as a stamp — a selection, a bar, or one
 * recorded take. Stamps are stored by ROLE (not by this work's voice ids), so they work with any
 * kit and in any work; the source (work, pattern, take, when) is kept with it.
 */
import { newId } from '@core/domain/ids';
import type { Stamp, StampFamily, StampHit } from './stamps';
import { BAR, BEAT, type Hit, type PadVoice } from './types';

export const MY_STAMP_LIMIT = 120;

/** Hits → a stamp starting at `from` (whole beats), at most `maxTicks` long. */
export function stampFromHits(hits: Hit[], voices: PadVoice[], name: string, source: Extract<Stamp['source'], { kind: 'mine' }>, from?: number, len?: number): Stamp | null {
  const byId = new Map(voices.map((v) => [v.id, v]));
  const live = hits.filter((h) => !h.muted && h.velocity > 0 && byId.has(h.voiceId));
  if (!live.length) return null;
  const first = Math.min(...live.map((h) => h.tick));
  const a = from ?? Math.floor(first / BEAT) * BEAT;
  const last = Math.max(...live.map((h) => h.tick));
  const length = len ?? Math.max(BEAT, Math.ceil((last - a + 1) / BEAT) * BEAT);
  const shits: StampHit[] = live.filter((h) => h.tick >= a && h.tick < a + length).map((h) => ({ role: byId.get(h.voiceId)!.role, tick: h.tick - a, velocity: h.velocity, sound: byId.get(h.voiceId)!.sound })).sort((x, y) => x.tick - y.tick);
  if (!shits.length) return null;
  const roles = [...new Set(shits.map((h) => h.role))];
  return { id: newId('my'), name: name.trim().slice(0, 40) || '我的印章', family: guessFamily(roles, shits, length), hint: `${shits.length} 下 · ${roles.length} 種聲音`, lengthTicks: length, hits: shits, source, density: shits.length / (length / BAR), roles, version: 1 };
}

/** A family by what is in it (only for filtering; you can see it was yours by the source). */
function guessFamily(roles: string[], hits: StampHit[], len: number): StampFamily {
  if (len <= BAR / 2 && roles.some((r) => r.includes('tom'))) return 'fill';
  if (roles.length === 1 && roles[0] === 'kick') return 'heart';
  if (roles.every((r) => ['closed-hat', 'open-hat', 'shaker', 'tambourine', 'ride'].includes(r))) return 'tiny';
  if (roles.length === 2 && !roles.includes('kick')) return 'talk';
  const off = hits.filter((h) => h.tick % 480 !== 0).length / hits.length;
  return off > 0.45 ? 'sync' : 'step';
}

/** Saved stamps are plain data (localStorage): drop anything malformed. */
export function readMyStamps(raw: unknown): Stamp[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((s): s is Stamp => !!s && typeof s === 'object' && typeof (s as Stamp).id === 'string' && Array.isArray((s as Stamp).hits) && (s as Stamp).source?.kind === 'mine' && typeof (s as Stamp).lengthTicks === 'number').slice(0, MY_STAMP_LIMIT);
}
