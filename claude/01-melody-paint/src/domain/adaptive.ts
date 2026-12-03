/**
 * 可選自適應節奏 (Phase 1.1 P2): the drums give the melody room.
 * Where the melody is busy, the small off-beat cymbal hits step back and
 * ghost notes drop out; in a bar where the melody rests, the drums speak
 * a little louder. Kick and main snare hits always stay, so the groove is
 * still the groove. Deterministic: no randomness, same work → same drums.
 */
import { harmonyOf } from '../harmony/model';
import type { DrumVoice, Hit } from './grooves';
import { PARTNER_TRACK } from './partner';
import type { Project } from './types';

const BEAT = 960;
const BAR = 3840;
const CYMBALS = new Set<DrumVoice>(['hatC', 'hatO', 'hatSoft', 'chipHat', 'ride', 'shaker']);

/** Melody onsets per beat (backing, companion and muted voices excluded). */
export function melodyBusyness(p: Project): Uint8Array {
  const beats = Math.max(1, Math.ceil(p.lengthTicks / BEAT));
  const out = new Uint8Array(beats);
  const h = harmonyOf(p);
  const skip = new Set<string>([PARTNER_TRACK, ...(h ? [h.harmonyTrackId, h.bassTrackId] : [])]);
  const anySolo = p.tracks.some((t) => (t.extensions?.['claude.wild-composer'] as { solo?: boolean } | undefined)?.solo);
  const audible = new Set(p.tracks.filter((t) => {
    const e = (t.extensions?.['claude.wild-composer'] as { solo?: boolean; mute?: boolean } | undefined) ?? {};
    return anySolo ? !!e.solo : !e.mute;
  }).map((t) => t.id));
  for (const n of p.notes) {
    if (skip.has(n.trackId) || !audible.has(n.trackId) || n.velocity <= 0) continue;
    const b = Math.floor(n.startTick / BEAT);
    if (b >= 0 && b < beats && out[b] < 255) out[b]++;
  }
  return out;
}

/** New velocity for a hit at clip tick `at`, or null to leave it out. */
export function adaptHit(h: Pick<Hit, 'voice' | 'vel'>, at: number, busy: Uint8Array): number | null {
  const beat = Math.floor(at / BEAT);
  if (beat < 0 || beat >= busy.length) return h.vel;
  const bar0 = Math.floor(at / BAR) * (BAR / BEAT);
  let barOnsets = 0;
  for (let i = bar0; i < Math.min(busy.length, bar0 + BAR / BEAT); i++) barOnsets += busy[i];
  if (barOnsets === 0) return Math.min(1, h.vel * 1.12);
  const b = busy[beat];
  const cymbal = CYMBALS.has(h.voice);
  if (b >= 3) {
    if (cymbal && at % 480 !== 0) return null;
    if (!cymbal && h.vel < 0.35) return null;
    return cymbal ? h.vel * 0.72 : h.vel;
  }
  if (b === 2 && cymbal) return h.vel * 0.88;
  return h.vel;
}
