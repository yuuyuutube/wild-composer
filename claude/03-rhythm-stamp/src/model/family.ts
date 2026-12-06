/**
 * SECTION GROOVE — one song's drummer. From a pattern, grow a family of versions with clear jobs:
 * 安靜版 (fewer, softer, cymbals back), 高潮版 (fuller, open hats, a crash on the one), 過門
 * (the last bar leads somewhere), 結尾 (a full stop). The original is never changed: each
 * version is a NEW pattern whose parentId / lineage point back.
 */
import { newId } from '@core/domain/ids';
import type { WrfRole } from '../contracts/wrf';
import { sortHits } from './pattern';
import { metricWeight, shapeDynamics, thicken, thin, varyLastBeat } from './sculpt';
import { BAR, FAMILY_NAMES, type FamilyRole, type Hit, type PadVoice, type Pattern } from './types';

const roleOf = (voices: PadVoice[], id: string): WrfRole | undefined => voices.find((v) => v.id === id)?.role;
const firstVoice = (voices: PadVoice[], r: WrfRole) => voices.filter((v) => v.pad >= 0).find((v) => v.role === r) ?? voices.find((v) => v.role === r);

function derive(p: Pattern, role: FamilyRole, op: string, label: string, hits: Hit[], params?: Record<string, unknown>): Pattern {
  return {
    ...p,
    id: newId('pat'),
    name: FAMILY_NAMES[role],
    hits: sortHits(hits.map((h) => ({ ...h, id: newId('h'), takeId: undefined }))),
    takes: [],
    parentId: p.id,
    familyRole: role,
    lineage: { op, label, from: p.id, params },
    source: { kind: 'derived', title: `${p.name} → ${FAMILY_NAMES[role]}` },
    createdAt: Date.now(),
  };
}

/** 安靜版: about 40% fewer hits (the backbone stays), softer, cymbals pulled back. */
export function quietVersion(p: Pattern, voices: PadVoice[]): Pattern {
  const t = thin(p, voices, 0.4).p;
  const s = shapeDynamics(t, voices, 'soft');
  const hits = s.hits.filter((h) => roleOf(voices, h.voiceId) !== 'crash').map((h) => {
    const r = roleOf(voices, h.voiceId);
    return r === 'closed-hat' || r === 'open-hat' || r === 'ride' || r === 'shaker' ? { ...h, velocity: Math.round(h.velocity * 0.78 * 1000) / 1000 } : h;
  });
  return derive(p, 'quiet', 'quiet', '少一點、輕一點、鈸退後', hits, { thin: 0.4 });
}

/** 高潮版: fuller (hats, ghosts, pickups), firmer, open hat on the last 8th, a crash on bar 1. */
export function peakVersion(p: Pattern, voices: PadVoice[]): Pattern {
  const t = thicken(p, voices, 0.7).p;
  const s = shapeDynamics(t, voices, 'firm');
  // the section lifts: the backbone (kick, snare, clap on the strong positions) digs in, the rest a little more
  const BACKBONE = new Set<WrfRole>(['kick', 'snare', 'clap']);
  const hits = s.hits.map((h) => {
    const strong = metricWeight(h.tick % BAR) >= 0.45 && BACKBONE.has(roleOf(voices, h.voiceId) as WrfRole);
    const v = strong ? Math.max(0.92, h.velocity * 1.1) : h.velocity * 1.08;
    return { ...h, velocity: Math.round(Math.min(1, v) * 1000) / 1000 };
  });
  const crash = firstVoice(voices, 'crash');
  if (crash && !hits.some((h) => h.voiceId === crash.id && h.tick < 60)) hits.push({ id: newId('h'), voiceId: crash.id, tick: 0, velocity: 0.8 });
  const oh = firstVoice(voices, 'open-hat');
  const bars = p.lengthTicks / BAR;
  if (oh) for (let b = 0; b < bars; b++) {
    const t0 = b * BAR + 3360;
    if (!hits.some((h) => h.voiceId === oh.id && Math.abs(h.tick - t0) < 120)) hits.push({ id: newId('h'), voiceId: oh.id, tick: t0, velocity: 0.62 });
  }
  return derive(p, 'peak', 'peak', '多一點、站穩、加開放鈸與碎音鈸', hits, { thicken: 0.7 });
}

/** 過門: the same pattern whose last beat turns into a lead-in. */
export function fillVersion(p: Pattern, voices: PadVoice[]): Pattern {
  const f = varyLastBeat(p, voices);
  return derive(p, 'fill', 'fill', '最後一拍變成過門', f.hits);
}

/** 結尾: the first bar's backbone, then one accent and silence. */
export function endingVersion(p: Pattern, voices: PadVoice[]): Pattern {
  const kick = firstVoice(voices, 'kick');
  const crash = firstVoice(voices, 'crash');
  const len = p.lengthTicks;
  const lastBar = len - BAR;
  const stop = lastBar + BAR / 2; // the groove carries on to beat 3 of the last bar, then lands
  // the groove up to beat 3, easing off a little across the last bar's first half
  const keep = p.hits.filter((h) => h.tick < stop).map((h) => (h.tick < lastBar ? h : { ...h, velocity: Math.max(0.12, Math.round(h.velocity * (1 - 0.18 * ((h.tick - lastBar) / (BAR / 2))) * 1000) / 1000) }));
  const end: Hit[] = [];
  if (kick) end.push({ id: newId('h'), voiceId: kick.id, tick: stop, velocity: 0.94 });
  if (crash) end.push({ id: newId('h'), voiceId: crash.id, tick: stop, velocity: 0.8 });
  if (!kick && !crash) end.push(...p.hits.filter((h) => h.tick >= stop && h.tick < stop + 60));
  return derive(p, 'ending', 'ending', '最後一小節在第三拍收成一聲句點，後面留白', [...keep.filter((h) => !(h.tick === stop)), ...end]);
}

export const FAMILY_MAKERS: Record<Exclude<FamilyRole, 'original' | 'variant'>, (p: Pattern, v: PadVoice[]) => Pattern> = {
  quiet: quietVersion,
  peak: peakVersion,
  fill: fillVersion,
  ending: endingVersion,
};

/** The family a pattern belongs to (its root and every descendant), root first. */
export function familyOf(all: Pattern[], id: string): Pattern[] {
  const byId = new Map(all.map((p) => [p.id, p]));
  let root = byId.get(id);
  while (root?.parentId && byId.get(root.parentId)) root = byId.get(root.parentId);
  if (!root) return [];
  const out: Pattern[] = [root];
  for (let i = 0; i < out.length; i++) for (const p of all) if (p.parentId === out[i].id) out.push(p);
  return out;
}
