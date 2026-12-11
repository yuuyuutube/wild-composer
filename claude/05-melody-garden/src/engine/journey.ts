/**
 * 樂句旅程: phrases laid end to end on a strip (§8.1). A clip is a range of a revision
 * plus the silence after it. The strip is turned into one melody line only when it is
 * played or exported; the revisions themselves are never changed by the strip.
 */
import { newId } from '@core/domain/ids';
import { slice } from './mel';
import { BAR, type Clip, type Garden, type Journey, type Mel } from './types';
import { revById } from './garden';

export const clipLength = (c: Clip) => Math.max(0, c.b - c.a) + Math.max(0, c.gapAfter);

export function newJourney(title = '樂句旅程'): Journey {
  return { id: newId('journey'), title, clips: [] };
}

export function clipOf(g: Garden, revId: string, label?: string): Clip | null {
  const r = revById(g, revId);
  if (!r) return null;
  return { id: newId('clip'), revId, a: 0, b: r.mel.lengthTicks, gapAfter: 0, label: label ?? r.name };
}

export const restClip = (ticks: number): Clip => ({ id: newId('clip'), revId: null, a: 0, b: 0, gapAfter: Math.max(240, ticks), label: '留白' });

export interface Laid { clip: Clip; at: number; len: number; missing: boolean }

/** Where each clip starts on the strip. A clip whose revision is gone is laid as silence and flagged. */
export function layout(g: Garden, j: Journey): Laid[] {
  let at = 0;
  return j.clips.map((clip) => {
    const r = clip.revId ? revById(g, clip.revId) : null;
    const missing = !!clip.revId && !r;
    const len = clipLength(clip);
    const out = { clip, at, len, missing };
    at += len;
    return out;
  });
}

export const journeyLength = (g: Garden, j: Journey) => layout(g, j).reduce((s, l) => s + l.len, 0);

/** The whole strip as one line (fresh ids per clip so a revision can appear twice). */
export function materialize(g: Garden, j: Journey): { mel: Mel; cut: number; missing: number } {
  const notes: Mel['notes'] = [];
  let cut = 0, missing = 0;
  for (const l of layout(g, j)) {
    if (l.missing) { missing++; continue; }
    const r = l.clip.revId ? revById(g, l.clip.revId) : null;
    if (!r || l.clip.b <= l.clip.a) continue;
    const s = slice(r.mel, l.clip.a, l.clip.b, 'cut');
    cut += s.cut;
    for (const n of s.mel.notes) notes.push({ ...n, id: `${l.clip.id}:${n.id}`, startTick: n.startTick + l.at });
  }
  return { mel: { notes, lengthTicks: Math.max(1, journeyLength(g, j)) }, cut, missing };
}

export function updateJourney(g: Garden, j: Journey): Garden {
  const exists = g.journeys.some((x) => x.id === j.id);
  return { ...g, journeys: exists ? g.journeys.map((x) => (x.id === j.id ? j : x)) : [...g.journeys, j], journeyId: j.id, updatedAt: Date.now() };
}

export function addClip(j: Journey, c: Clip, index = j.clips.length): Journey {
  const clips = [...j.clips];
  clips.splice(Math.max(0, Math.min(clips.length, index)), 0, c);
  return { ...j, clips };
}

export const removeClip = (j: Journey, id: string): Journey => ({ ...j, clips: j.clips.filter((c) => c.id !== id) });

export function moveClip(j: Journey, id: string, delta: number): Journey {
  const i = j.clips.findIndex((c) => c.id === id);
  const k = i + delta;
  if (i < 0 || k < 0 || k >= j.clips.length) return j;
  const clips = [...j.clips];
  const [c] = clips.splice(i, 1);
  clips.splice(k, 0, c);
  return { ...j, clips };
}

export function setClip(g: Garden, j: Journey, id: string, patch: Partial<Pick<Clip, 'a' | 'b' | 'gapAfter' | 'label'>>): Journey {
  return {
    ...j,
    clips: j.clips.map((c) => {
      if (c.id !== id) return c;
      const r = c.revId ? revById(g, c.revId) : null;
      const L = r?.mel.lengthTicks ?? 0;
      const n = { ...c, ...patch };
      n.a = Math.max(0, Math.min(L, Math.round(n.a)));
      n.b = Math.max(n.a, Math.min(L, Math.round(n.b)));
      n.gapAfter = Math.max(0, Math.round(n.gapAfter));
      return n;
    }),
  };
}

/** Bars, for the UI («共 8 小節»). */
export const bars = (ticks: number) => Math.round((ticks / BAR) * 100) / 100;

/**
 * A starting shape for 8 or 16 bars built ONLY from the person's own revisions
 * (statement, statement again, a contrasting one, the closing one). It is a draft
 * on the strip: every clip can be moved, trimmed or removed.
 */
export function draftShape(g: Garden, ids: { statement: string; answer?: string | null; contrast?: string | null; close?: string | null }, targetBars: 8 | 16): Journey {
  const j0 = newJourney(`${targetBars} 小節草稿`);
  const order = [ids.statement, ids.answer ?? ids.statement, ids.contrast ?? ids.statement, ids.close ?? ids.answer ?? ids.statement];
  let j = j0;
  let total = 0;
  for (let k = 0; total < targetBars * BAR && k < 32; k++) {
    const id = order[k % order.length];
    const c = clipOf(g, id, ['陳述', '回應', '對比', '收尾'][k % 4]);
    if (!c) break;
    const room = targetBars * BAR - total;
    if (c.b > room) c.b = room;
    j = addClip(j, c);
    total += clipLength(c);
  }
  return j;
}
