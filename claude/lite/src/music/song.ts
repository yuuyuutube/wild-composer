/**
 * Sections → a 04 MUSIC COLLAGE song. LITE has no player of its own: what you hear, the WAV and the 04 project all
 * come from this one object through 04's own planner and player.
 */
import { newId } from '@core/domain/ids';
import { type HarmonyData, type HarmonyRegion } from '@core/harmony/model';
import { swatchById } from '@core/harmony/swatches';
import { EXT, type Note, type Patch, type Project } from '@core/domain/types';
import { SOUND_NAMES, SOUND_ROLE, WRF_OWN_EXT } from '@core/storage/wrfBridge';
import type { DrumVoice } from '@core/domain/grooves';
import type { WrfDoc } from '@core/storage/wrf';
import { blockFromProject, blockFromRhythm } from '@song/model/blocks';
import { newSong } from '@song/model/song';
import { GROOVE_PART, type Block, type Clip, type Lane, type Role, type Song } from '@song/model/types';
import { patchOf } from './patches';
import { BAR, type Chord, type Key } from './theory';
import type { H, LaneId, SceneId, SectionMusic } from './types';

export interface SongMeta { id: string; title: string; bpm: number; key: Key; drums?: number; sectionBars?: number[] }
export const LANES: Array<{ id: LaneId; role: Role; name: string }> = [
  { id: 'lead', role: 'melody', name: '主旋律' }, { id: 'second', role: 'response', name: '第二段旋律' },
  { id: 'chords', role: 'harmony', name: '和聲' }, { id: 'chords2', role: 'harmony', name: '和聲 2' }, { id: 'chords3', role: 'harmony', name: '和聲 3' },
  { id: 'bass', role: 'bass', name: '低音' }, { id: 'drums', role: 'drums', name: '鼓' },
];
export const DRUM_LEVEL = 0.72;
export const DRUMS_OF: Record<SceneId, number> = { bistro: 1, fest: 0.72, isekai: 0.8 };
/** Low enough that a full band stays under the shared limiter (checked in tests by rendering). */
export const MASTER = 0.5;
export const assistance = (k: Key): Project['assistance'] => ({ mode: 'greenhouse', pitchSnap: 'scale', timeSnapTicks: 240, rootPitchClass: k.root, scaleIntervals: [...k.scale] });

/** Chords as 02 regions, so the harmony opens in 02 as editable colour, with exactly these notes. */
export function harmonyExt(chords: Chord[], notes: Note[], harmonyTrackId: string, bassTrackId: string): HarmonyData {
  const near = (ints: number[]) => ['dawn', 'rain', 'photo', 'letter', 'question', 'float', 'amber', 'clear', 'thinice', 'darkdoor', 'crack', 'afternoon', 'breeze', 'unsaid', 'window'].map((id) => swatchById(id)!).sort((a, b) => diff(a.intervals, ints) - diff(b.intervals, ints))[0];
  const regions: HarmonyRegion[] = chords.map((c, i) => {
    const mine = notes.filter((n) => (n.trackId === harmonyTrackId || n.trackId === bassTrackId) && n.startTick >= c.start && n.startTick < c.start + c.dur);
    const up = [...new Set(mine.filter((n) => n.trackId === harmonyTrackId).map((n) => n.pitch))].sort((a, b) => a - b).slice(0, 6), s = near(c.ints);
    return { id: `r${i + 1}`, start: c.start, dur: c.dur, swatch: { id: s.id, name: s.name, color: s.color, intervals: [...c.ints], family: s.family }, root: c.root, voicing: { spread: 'close', thickness: 0, bass: 'root', center: 62 }, upper: up, bass: mine.find((n) => n.trackId === bassTrackId)?.pitch ?? null, perf: 'held', velocity: 0.6, seed: 1, noteIds: mine.map((n) => n.id), source: { kind: 'import' }, edited: true };
  });
  return { version: 1, harmonyTrackId, bassTrackId, regions };
}
const diff = (a: number[], b: number[]) => { const m = (x: number[]) => new Set(x.map((i) => i % 12)); const A = m(a), B = m(b); return [...A].filter((x) => !B.has(x)).length + [...B].filter((x) => !A.has(x)).length; };

/** One section's pitched parts as a legal WMF project. `lanes` limits it (exports). */
export function sectionProject(s: SectionMusic, meta: SongMeta, o: { bars: number; id: string; title: string; lanes?: LaneId[]; harmony?: boolean }): Project {
  const parts = s.parts.filter((p) => !o.lanes || o.lanes.includes(p.lane));
  const patches: Patch[] = [];
  const idOf = (pid: string) => { const p = patchOf(pid); if (!patches.some((x) => x.id === p.id)) patches.push(structuredClone(p)); return p.id; };
  const tracks: Project['tracks'] = parts.map((p) => ({ id: p.lane, name: p.name, patchId: idOf(p.patch), gain: Math.min(1, p.gain) }));
  const notes: Note[] = parts.flatMap((p) => p.notes.map((n, i) => ({ id: `${p.lane}-${i + 1}`, trackId: p.lane, startTick: n.t, durationTicks: Math.max(1, n.d), pitch: n.p, velocity: Math.min(1, n.v), ...(n.c ? { pitchCurve: n.c.map(([tickOffset, semitones]) => ({ tickOffset, semitones })) } : {}) })));
  if (!tracks.length) tracks.push({ id: 'empty', name: '（空）', patchId: idOf('felt'), gain: 0.5 });
  const p: Project = { format: 'wild-music', version: '0.1.0', kind: 'melody', id: o.id, title: o.title, ppq: 960, tempoBpm: meta.bpm, meter: [4, 4], lengthTicks: o.bars * BAR, tracks, patches, notes, assistance: assistance(meta.key) };
  if (o.harmony !== false && tracks.some((t) => t.id === 'chords') && tracks.some((t) => t.id === 'bass')) p.extensions = { [EXT]: { harmony: harmonyExt(s.chords, notes, 'chords', 'bass') } };
  return p;
}

export function drumsToWrf(hits: H[], bars: number, bpm: number, id: string, title: string): WrfDoc {
  const kinds = [...new Set(hits.map((h) => h.s))];
  const end = bars * BAR;
  return {
    format: 'wild-rhythm', version: '0.1.0', kind: 'rhythm', id, title, ppq: 960, meter: [4, 4], tempoBpm: bpm, lengthTicks: end,
    voices: kinds.map((k) => ({ id: k, name: SOUND_NAMES[k], role: SOUND_ROLE[k as DrumVoice], gain: 1, extensions: { [WRF_OWN_EXT]: { sound: k } } })),
    hits: hits.filter((h) => h.t < end).map((h, i) => ({ id: `h${i + 1}`, voiceId: h.s, tick: Math.max(0, Math.round(h.t)), velocity: Math.max(0.01, Math.min(1, h.v)) })),
  };
}

export function toSong(sections: SectionMusic[], meta: SongMeta): Song {
  const base = newSong(meta.title, meta.bpm);
  const bars = (i: number) => meta.sectionBars?.[i] ?? 4;
  const used = new Set<LaneId>([...sections.flatMap((s) => s.parts.map((p) => p.lane)), ...(sections.some((s) => s.drums.length) ? ['drums' as const] : [])]);
  const lanes: Lane[] = LANES.filter((l) => used.has(l.id)).map((l) => ({ id: `lane-${l.id}`, role: l.role, name: l.name, gain: l.id === 'drums' ? meta.drums ?? DRUM_LEVEL : 1, mute: false, solo: false, pan: sections.flatMap((s) => s.parts).find((p) => p.lane === l.id)?.pan ?? 0, locked: false, timbre: null }));
  const blocks: Block[] = [], clips: Clip[] = [], byKey = new Map<string, Block>();
  const share = (key: string, make: () => Block) => { let b = byKey.get(key); if (!b) { b = make(); b.color = blocks.length % 8; byKey.set(key, b); blocks.push(b); } return b; };
  const secs = sections.map((s, i) => ({ id: `sec-${i + 1}`, title: s.name || `段落 ${i + 1}`, lengthTicks: bars(i) * BAR, gain: s.gain, color: i % 8 }));
  sections.forEach((s, i) => {
    const place = (b: Block, partId: string, lane: LaneId) => clips.push({ id: newId('clip'), groupId: `g-${i + 1}`, blockId: b.id, partId, laneId: `lane-${lane}`, sectionId: `sec-${i + 1}`, at: 0, offset: 0, length: bars(i) * BAR, scale: 1, gain: 1, erased: [] });
    // the melody and the band are separate blocks, so 04 can move them apart
    const groups: Array<{ name: string; lanes: LaneId[] }> = [{ name: '旋律', lanes: ['lead', 'second'] }, { name: '伴奏', lanes: ['chords', 'chords2', 'chords3', 'bass'] }];
    for (const g of groups) {
      const mine = s.parts.filter((p) => g.lanes.includes(p.lane));
      if (!mine.length) continue;
      const roles = Object.fromEntries(mine.map((p) => [p.lane, p.role]));
      const b = share(`${bars(i)}|${JSON.stringify(mine)}|${g.name === '伴奏' ? JSON.stringify(s.chords) : ''}`, () => blockFromProject(sectionProject({ ...s, parts: mine }, meta, { bars: bars(i), id: `${meta.id}-${i + 1}-${g.lanes[0]}`, title: `${s.name}・${g.name}` }), { tool: 'file', title: 'CLAUDE LITE' }, { roles, name: `${s.name}・${g.name}`, color: 0 }));
      for (const p of mine) place(b, p.lane, p.lane);
    }
    if (s.drums.length) {
      const b = share(`d${bars(i)}|${JSON.stringify(s.drums)}`, () => blockFromRhythm(drumsToWrf(s.drums, bars(i), meta.bpm, `${meta.id}-${i + 1}-d`, `${s.name}・鼓`), { tool: '03', title: 'CLAUDE LITE' }, 1));
      place(b, GROOVE_PART, 'drums');
    }
  });
  const transitions = sections.flatMap((s, i) => (s.fade ? [{ id: `tr-${i + 1}`, afterSectionId: `sec-${i + 1}`, kind: 'fadeout' as const, beats: s.fade, laneIds: [] }] : []));
  return { ...base, id: meta.id, sections: secs, lanes, clips, blocks, transitions, master: MASTER, tail: 'natural' };
}
