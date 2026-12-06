/**
 * The existing groove library (01/02 groove companion + Library Expansion Vol. 01) as editable
 * patterns. Each groove is materialized with the shared expandGroove (its own swing, micro-timing
 * and hand drift included), so the pattern IS what 01/02 play — concrete hits, nothing re-generated.
 * Library ids are never changed; the pattern records which groove and variant it came from.
 */
import { GROOVES, expandGroove, grooveById, type DrumVoice, type GroovePreset } from '@core/domain/grooves';
import { newId } from '@core/domain/ids';
import { ROLE_NAMES, SOUND_NAMES, SOUND_ROLE } from './kits';
import { newPattern, newWork, sortHits } from './pattern';
import type { Hit, PadVoice, Pattern, Work } from './types';

export const LIBRARY = GROOVES;

export interface GrooveImport { voices: PadVoice[]; pattern: Pattern; notes: string[] }

/**
 * A groove as a pattern over `base` voices. Each sound becomes the voice of its role (the pad
 * takes the groove's exact sound when `adoptSounds`); a second sound of an already-used role gets
 * an extra voice so nothing is merged or lost.
 */
export function grooveToPattern(g: GroovePreset, variant: number, base: PadVoice[], adoptSounds: boolean, settings?: { swing?: number | null; density?: number; dynamics?: number }): GrooveImport {
  const exp = expandGroove(g, { variant, swing: settings?.swing ?? null, density: settings?.density ?? 1, dynamics: settings?.dynamics ?? 0.5 });
  let voices = [...base];
  const notes: string[] = [];
  const voiceFor = new Map<DrumVoice, string>();
  const usedRole = new Map<string, DrumVoice>();
  for (const sound of [...new Set(exp.hits.map((h) => h.voice))]) {
    const role = SOUND_ROLE[sound];
    const prior = usedRole.get(role);
    const pad = voices.find((v) => v.pad >= 0 && v.role === role);
    if (!prior && pad) {
      usedRole.set(role, sound);
      voiceFor.set(sound, pad.id);
      if (adoptSounds && pad.sound !== sound) voices = voices.map((v) => (v.id === pad.id ? { ...v, sound } : v));
      else if (!adoptSounds && pad.sound !== sound) notes.push(`${SOUND_NAMES[sound]} 用這裡的「${pad.name}」演奏。`);
      continue;
    }
    // a second sound of the same role (e.g. low + high wood): its own voice
    const id = `g-${sound}`;
    if (!voices.some((v) => v.id === id)) voices.push({ id, name: SOUND_NAMES[sound], role, sound, gain: 0.8, mute: false, solo: false, pad: -1 });
    voiceFor.set(sound, id);
    if (prior) notes.push(`${SOUND_NAMES[sound]} 和 ${SOUND_NAMES[prior]} 都是${ROLE_NAMES[role]}，各自保留一個聲部。`);
  }
  const hits: Hit[] = exp.hits.map((h) => ({ id: newId('h'), voiceId: voiceFor.get(h.voice)!, tick: h.tick, velocity: h.vel }));
  const pattern = newPattern(`${g.name}${g.variants.length > 1 ? `・${g.variants[variant]?.name ?? ''}` : ''}`, g.bars, {
    hits: sortHits(hits),
    source: { kind: 'groove', title: g.name, grooveId: g.id, variant },
  });
  return { voices, pattern, notes };
}

/** A fresh work that starts from a library groove: its tempo, its sounds on the pads. */
export function workFromGroove(id: string, variant = 0): { work: Work; notes: string[] } {
  const g = grooveById(id) ?? GROOVES[0];
  const w = newWork(g.name, 'paper', g.bars, g.suggestedBpm);
  const r = grooveToPattern(g, variant, w.voices, true);
  r.pattern.name = '原版';
  return { work: { ...w, voices: r.voices, patterns: [r.pattern], activeId: r.pattern.id }, notes: r.notes };
}
