/**
 * Musical magnetism (pure, no side effects). Works ONLY on new candidate
 * material; existing notes are read, never changed. Pitch/time snapping stays
 * in `assistance` (phase 1) and is not duplicated here.
 */
import { noteEnd, notePitchAt, roundPitch, clamp } from './music';
import { scalePitches, snapToScale, stepPitch } from './scales';
import type { Assistance, Note, Project } from './types';
import { EXT, type TrackExt } from './types';
import type { PhraseEvent } from './phrase';

export type Flavor = 'raw' | 'soft' | 'surprise';

export interface MagnetSettings {
  /** Master switch for the context magnets below (pitch/time snapping is separate). */
  on: boolean;
  flavor: Flavor;
  rhythm: boolean;
  space: boolean;
  harmony: boolean;
  phrase: boolean;
  answer: boolean;
}

export const DEFAULT_MAGNET: MagnetSettings = { on: true, flavor: 'soft', rhythm: true, space: true, harmony: true, phrase: true, answer: true };

export const FLAVORS: Array<{ id: Flavor; name: string; hint: string }> = [
  { id: 'raw', name: '原樣', hint: '只對齊拍子和音域，不改音' },
  { id: 'soft', name: '柔和搭配', hint: '和同時響著的音盡量穩定地相處' },
  { id: 'surprise', name: '更多意外', hint: '保留更多張力與出乎意料的位置' },
];

export type VoiceRole = 'lead' | 'bg' | 'deco' | 'answer';

export const roleOf = (p: Project, trackId: string): VoiceRole => {
  const t = p.tracks.find((x) => x.id === trackId);
  const r = (t?.extensions?.[EXT] as (TrackExt & { role?: VoiceRole }) | undefined)?.role;
  if (r) return r;
  return p.tracks[0]?.id === trackId ? 'lead' : 'lead';
};

const audibleTracks = (p: Project): Set<string> => {
  const ext = (id: string) => (p.tracks.find((t) => t.id === id)?.extensions?.[EXT] as TrackExt | undefined) ?? {};
  const anySolo = p.tracks.some((t) => ext(t.id).solo);
  return new Set(p.tracks.filter((t) => (anySolo ? ext(t.id).solo : !ext(t.id).mute)).map((t) => t.id));
};

/** Audible notes overlapping [a, b), optionally excluding one track. */
export function nearbyNotes(p: Project, a: number, b: number, exceptTrack?: string): Note[] {
  const aud = audibleTracks(p);
  return p.notes.filter((n) => aud.has(n.trackId) && n.trackId !== exceptTrack && n.startTick < b && noteEnd(n) > a);
}

/** Free gaps on a track (sorted), clipped to [from, clipLen). */
export function freeSpans(p: Project, trackId: string, from: number, clipLen: number): Array<[number, number]> {
  const ns = p.notes.filter((n) => n.trackId === trackId).sort((x, y) => x.startTick - y.startTick);
  const spans: Array<[number, number]> = [];
  let cur = from;
  for (const n of ns) {
    if (noteEnd(n) <= cur) continue;
    if (n.startTick > cur) spans.push([cur, n.startTick]);
    cur = Math.max(cur, noteEnd(n));
  }
  if (cur < clipLen) spans.push([cur, clipLen]);
  return spans;
}

export interface PlacementResult {
  start: number;
  fit: 'ok' | 'shortened' | 'overlap';
  /** Bars that actually fit when shortened. */
  bars?: number;
}

/**
 * Where a phrase of `length` should start on a track: the first gap at or after
 * `from` that holds it (rhythm magnet: on a bar line if possible, else a beat).
 * If nothing fits, reports it instead of overwriting.
 */
export function placePhrase(p: Project, trackId: string, from: number, length: number, m: MagnetSettings): PlacementResult {
  const L = p.lengthTicks;
  const align = (t: number, unit: number) => Math.ceil(t / unit) * unit;
  for (const [a, b] of freeSpans(p, trackId, Math.max(0, from), L)) {
    const units = m.on && m.rhythm ? [3840, 1920, 960] : [960, 240];
    for (const u of units) {
      const s = align(a, u);
      if (s + length <= b && s + length <= L) return { start: s, fit: 'ok' };
    }
  }
  // wrap around once from the clip start
  if (from > 0) {
    const r = placePhrase(p, trackId, 0, length, m);
    if (r.fit === 'ok') return r;
  }
  // biggest gap: offer a shorter phrase there
  const spans = freeSpans(p, trackId, 0, L).map(([a, b]) => [Math.ceil(a / 960) * 960, b] as [number, number]).filter(([a, b]) => b - a >= 1920);
  if (spans.length) {
    const [a, b] = spans.sort((x, y) => (y[1] - y[0]) - (x[1] - x[0]))[0];
    return { start: a, fit: 'shortened', bars: Math.max(0.5, Math.floor(((b - a) / 3840) * 2) / 2) };
  }
  return { start: Math.min(Math.ceil(from / 960) * 960, Math.max(0, L - length)), fit: 'overlap' };
}

export interface Register { anchor: number; low: number; high: number }

/**
 * Space magnet: lead in the middle, background below the lead, decoration above
 * it (or wherever there is room). Without the magnet: the visible register.
 */
export function registerFor(p: Project, role: VoiceRole, a: number, b: number, view: { low: number; high: number }, m: MagnetSettings, targetTrack?: string): Register {
  const root = p.assistance.rootPitchClass;
  const mid = Math.round((view.low + view.high) / 2);
  const def: Register = { anchor: mid, low: view.low + 1, high: view.high - 1 };
  if (!m.on || !m.space) return role === 'bg' ? { anchor: Math.max(view.low + 3, mid - 10), low: view.low, high: view.high } : role === 'deco' ? { anchor: Math.min(view.high - 3, mid + 8), low: view.low, high: view.high } : def;
  const others = nearbyNotes(p, a, b, targetTrack);
  const lead = others.filter((n) => roleOf(p, n.trackId) === 'lead');
  const ref = lead.length ? lead : others;
  if (!ref.length) {
    if (role === 'bg') return { anchor: 48 + root - (root > 6 ? 12 : 0), low: 36, high: 57 };
    if (role === 'deco') return { anchor: 79, low: 72, high: 88 };
    return def;
  }
  const lo = Math.min(...ref.map((n) => n.pitch));
  const hi = Math.max(...ref.map((n) => n.pitch));
  const avg = ref.reduce((s, n) => s + n.pitch, 0) / ref.length;
  if (role === 'bg') {
    // below the lead; the palette's home note is the default anchor (only a default)
    const top = Math.max(30, lo - 4);
    let anchor = clamp(top - 5, 30, 60);
    for (let p = top - 2; p >= top - 14; p--) if ((((p - root) % 12) + 12) % 12 === 0) { anchor = p; break; }
    return { anchor, low: Math.max(24, top - 16), high: top };
  }
  if (role === 'deco') { const bottom = Math.min(100, hi + 5); return { anchor: clamp(bottom + 5, 60, 96), low: bottom, high: Math.min(108, bottom + 14) }; }
  if (role === 'answer') return { anchor: Math.round(avg) - 5, low: Math.max(30, lo - 12), high: hi + 2 };
  return { anchor: Math.round(avg), low: Math.max(24, lo - 7), high: Math.min(108, hi + 7) };
}

/** Velocity scale per role, so accompaniment sits behind the lead. */
export const ROLE_VELOCITY: Record<VoiceRole, number> = { lead: 1, answer: 0.85, bg: 0.72, deco: 0.6 };

/**
 * Density/space: decoration and background step out of the way of a busy lead —
 * notes that would land right on a lead onset are dropped (never the first).
 */
export function thinAgainst(evs: PhraseEvent[], others: Note[], role: VoiceRole, m: MagnetSettings): PhraseEvent[] {
  if (!m.on || !m.space || role === 'lead' || evs.length < 3) return evs;
  const onsets = others.map((n) => n.startTick);
  const busy = others.length / Math.max(1, (Math.max(...evs.map((e) => e.tick + e.dur)) - evs[0].tick) / 960);
  if (busy < 1.5) return evs;
  return evs.filter((e, i) => i === 0 || !onsets.some((t) => Math.abs(t - e.tick) < 90));
}

/**
 * Harmony magnet (P1): a new note that overlaps a sustained / strong-beat note of
 * another voice at a tense interval (semitone, tritone, major 7th) moves one
 * palette step to a steadier one — only when such a step exists, only in the
 * "soft" flavour, never in zero gravity. Brief passing tones are left alone.
 */
export function harmonize(evs: PhraseEvent[], others: Note[], a: Pick<Assistance, 'pitchSnap' | 'rootPitchClass' | 'scaleIntervals'>, m: MagnetSettings): PhraseEvent[] {
  if (!m.on || !m.harmony || m.flavor !== 'soft' || a.pitchSnap === 'off' || !others.length) return evs;
  const tense = new Set([1, 6, 11]);
  const stable = new Set([0, 3, 4, 7, 8, 9]);
  const intervalOK = (p: number, t: number) => {
    let worst = 0;
    for (const n of others) {
      if (t < n.startTick || t >= noteEnd(n)) continue;
      const ic = ((Math.round(Math.abs(p - notePitchAt(n, t)))) % 12);
      if (tense.has(ic)) worst = Math.max(worst, 2);
      else if (!stable.has(ic)) worst = Math.max(worst, 1);
    }
    return worst;
  };
  return evs.map((e) => {
    const important = e.dur >= 360 || e.tick % 960 === 0;
    if (!important) return e;
    const probe = e.tick + Math.min(e.dur / 2, 240);
    if (intervalOK(e.pitch, probe) < 2) return e;
    const up = stepPitch(e.pitch, 1, a);
    const dn = stepPitch(e.pitch, -1, a);
    // steadiest neighbour first (stable before mild), downward on ties
    const cands = [dn, up].map((p) => ({ p, w: intervalOK(p, probe) })).filter((c) => c.w < 2).sort((x, y) => x.w - y.w);
    if (!cands.length) return e;
    return { ...e, pitch: roundPitch(cands[0].p) };
  });
}

/** Rhythm magnet for stamps dropped at a tap: snap the anchor to a beat (bar for form stamps). */
export function alignStart(tick: number, unit: number, m: MagnetSettings, timeSnap: number): number {
  if (m.on && m.rhythm) return Math.round(tick / unit) * unit;
  if (timeSnap > 0) return Math.round(tick / timeSnap) * timeSnap;
  return Math.round(tick);
}

/** Pitch anchor for a tap at `pitch` respecting the user's snapping. */
export function anchorAt(pitch: number, a: Pick<Assistance, 'pitchSnap' | 'rootPitchClass' | 'scaleIntervals'>): number {
  if (a.pitchSnap === 'scale') return snapToScale(pitch, a.rootPitchClass, a.scaleIntervals);
  if (a.pitchSnap === 'chromatic') return Math.round(pitch);
  return roundPitch(pitch);
}

/** Keep events inside the register by octaves (space magnet for stamps placed without an explicit height). */
export function fitRegister(evs: PhraseEvent[], r: Register): PhraseEvent[] {
  if (!evs.length) return evs;
  const lo = Math.min(...evs.map((e) => e.pitch));
  const hi = Math.max(...evs.map((e) => e.pitch));
  let shift = 0;
  while (hi + shift > r.high && lo + shift - 12 >= r.low - 12) shift -= 12;
  while (lo + shift < r.low && hi + shift + 12 <= r.high + 12) shift += 12;
  if (!shift) return evs;
  return evs.map((e) => ({ ...e, pitch: roundPitch(clamp(e.pitch + shift, 0, 127)) }));
}

export { scalePitches };
