/**
 * Rhythms (WRF v0.1) in the garden:
 *  · as the drums of a world («我的世界» with my own rhythm), played exactly as written;
 *  · as the time shape of a new seed — with 03 RHYTHM STAMP's own RHYTHM FIRST rules
 *    (the same onsets, merging and gates; pitches are the person's choice);
 *  · a melody's rhythm taken out as a WRF (one woodblock voice) for 03.
 * WRF files are never rewritten; the one we read is kept for re-export.
 */
import { rhythmFromWrf } from '@core/storage/wrfBridge';
import { canonicalWrf, type WrfDoc } from '@core/storage/wrf';
import { DEFAULT_GROOVE } from '@core/domain/grooves';
import { newId } from '@core/domain/ids';
import { rhythmToMelody, type Contour, type Gate, type PitchPath } from '@rhythm/model/melody';
import type { Pattern } from '@rhythm/model/types';
import { NEUTRAL } from './envs';
import { mkNote, sorted } from './mel';
import { BAR, type Environment, type Mel } from './types';

/** A rhythm file as the drums of a world (no harmony: the melody decides the pitches). */
export function envFromWrf(doc: WrfDoc, o: { envId?: string; fileName?: string; volume?: number } = {}): Environment {
  return {
    id: o.envId ?? newId('env'), presetId: 'mine', name: doc.title || '我的節奏', backing: null,
    groove: { on: true, settings: { ...DEFAULT_GROOVE, rhythm: rhythmFromWrf(doc, o.fileName ?? doc.title) }, volume: o.volume ?? 0.5 },
    repeat: 'loop', prefs: { ...NEUTRAL }, tempoBpm: doc.tempoBpm,
    conditions: [`鼓：${doc.title || '我的節奏'}（照檔案原樣演奏，${doc.lengthTicks / BAR} 小節一循環）`, '沒有和聲：音高照目前的調與自由度'],
    source: { kind: 'wrf', title: doc.title, fileName: o.fileName }, wrf: doc,
  };
}

function patternOf(doc: WrfDoc): Pattern {
  return {
    id: doc.id, name: doc.title, lengthTicks: doc.lengthTicks,
    hits: doc.hits.map((h) => ({ id: h.id, voiceId: h.voiceId, tick: h.tick, velocity: h.velocity })),
    voiceIds: doc.voices.map((v) => v.id), takes: [], parentId: null, familyRole: 'original', lineage: null,
    source: { kind: 'wrf', title: doc.title }, createdAt: 0,
  };
}

export interface RhythmSeedCfg {
  voiceIds: string[] | null;
  path: PitchPath;
  contour?: Contour;
  three?: string;
  gate: Gate;
  center: number;
  key?: { root: number; intervals: number[] };
}

/**
 * The chosen voices' onsets → a pitched seed (03's RHYTHM FIRST: onsets within 30 ticks are one,
 * muted / silent hits are skipped, times copied exactly). The key comes from the world when given.
 */
export function seedFromWrf(doc: WrfDoc, cfg: RhythmSeedCfg): { mel: Mel; onsets: number; notes: string[] } {
  const acc = cfg.key ? { title: '', source: { tool: 'file' as const }, wmf: { assistance: { rootPitchClass: cfg.key.root, scaleIntervals: cfg.key.intervals }, notes: [], lengthTicks: doc.lengthTicks } as never, gain: 1, groove: null } : null;
  const r = rhythmToMelody(patternOf(doc), acc, { voiceIds: cfg.voiceIds, path: cfg.path, three: cfg.three ?? 'dms', contour: cfg.contour ?? 'arc', gate: cfg.gate, center: cfg.center, edits: {} });
  const notes = r.notes.map((n, i) => mkNote(n.tick, Math.max(1, Math.min(n.dur, doc.lengthTicks - n.tick)), n.pitch, n.vel, `rs-${i + 1}`)).filter((n) => n.startTick < doc.lengthTicks);
  const msg: string[] = [];
  const hitsUsed = r.onsets.reduce((s, o) => s + o.hits.length, 0);
  if (hitsUsed > r.onsets.length) msg.push(`${hitsUsed - r.onsets.length} 個幾乎同時（30 tick 內）的擊打合成一個起音`);
  return { mel: { notes, lengthTicks: doc.lengthTicks }, onsets: r.onsets.length, notes: msg };
}

/** The melody's onsets as a rhythm for 03 (one woodblock voice; velocity kept; length rounded up to whole bars, stated). */
export function rhythmOfMel(mel: Mel, title: string, tempoBpm: number): { doc: WrfDoc; note: string | null } {
  const L = Math.max(BAR, Math.ceil(mel.lengthTicks / BAR) * BAR);
  const seen = new Set<number>();
  const hits = sorted(mel).filter((n) => { if (seen.has(n.startTick)) return false; seen.add(n.startTick); return true; })
    .map((n, i) => ({ id: `h${i + 1}`, voiceId: 'melody-rhythm', tick: n.startTick, velocity: Math.round(Math.max(0.05, Math.min(1, n.velocity)) * 1000) / 1000 }));
  const doc = canonicalWrf({
    format: 'wild-rhythm', version: '0.1.0', kind: 'rhythm', id: newId('rhythm'), title, ppq: 960, meter: [4, 4], tempoBpm: Math.max(20, Math.min(400, tempoBpm)), lengthTicks: Math.min(64 * BAR, L),
    voices: [{ id: 'melody-rhythm', name: '旋律的節奏', role: 'woodblock', gain: 1 }], hits: hits.filter((h) => h.tick < 64 * BAR),
  });
  return { doc, note: L !== mel.lengthTicks ? `旋律長 ${(mel.lengthTicks / BAR).toFixed(2)} 小節，節奏檔補成 ${L / BAR} 小節（WRF 以整小節為單位）` : null };
}
