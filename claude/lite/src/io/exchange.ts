/**
 * Lite work → files the other Claude tools read (pure; no DOM).
 *
 *   主旋律 WMF        melody A, 4 bars, with the accompaniment (harmony + bass tracks, 02 harmony
 *                     regions so 01 / 02 show the chords) and the drums as a custom groove rhythm.
 *   第二段旋律 WMF    melody B, the same way.
 *   和聲 WMF          the 4-bar accompaniment loop (comping + bass) with harmony regions.
 *   節奏 WRF          the whole piece's drums, 32 bars, every hit and velocity.
 *   04 專案           a 04 MUSIC COLLAGE backup: 8 sections, one block per section (each block a
 *                     WMF snapshot of that section, all parts + drums), lanes by role.
 *
 * Everything uses the stored score (feel already applied), so the files play what Lite plays.
 * The fade-out ending, which Lite plays as a mix fade, is written into note / hit velocities.
 * Timbres travel as patches: the portable fallback plus the `claude-voice/1` recipe.
 */
import { EXT, type Note, type Project, type Track, type Patch } from '@core/domain/types';
import { patchFromTimbre } from '@core/audio/patches';
import type { HarmonyData, HarmonyRegion } from '@core/harmony/model';
import { semanticErrors } from '@core/storage/wmf';
import { validateWrf, WRF_FORMAT, WRF_KIND, WRF_VERSION, type WrfDoc } from '@core/storage/wrf';
import { ROLE_SOUND, SOUND_NAMES, SOUND_ROLE, WRF_OWN_EXT } from '@core/storage/wrfBridge';
import type { DrumVoice } from '@core/domain/grooves';
import { blockFromProject } from '@collage/model/blocks';
import { GROOVE_PART, SONG_FORMAT, SONG_SCHEMA, type Clip, type Lane, type Role, type Section, type Song } from '@collage/model/types';
import { makeBackup } from '@collage/model/io';
import { validateSong } from '@collage/model/song';
import { liteTimbre } from '../music/timbres';
import { genBass } from '../music/bass';
import { BAR, MAJOR, QUALITIES, chordSymbol, m12, type Chord } from '../music/theory';
import { feelSpan, feelTick } from '../music/feel';
import { ENGINE_VERSION, SECTION, loopScore, mixOf } from '../music/song';
import { genre } from '../music/genres';
import type { Feel, GNote, PartId, Score } from '../music/types';
import type { Work } from '../store/work';
import { APP_REV } from '../store/work';

export const LITE_EXT = 'claude.wild-composer.lite';

const PART_NAME: Record<PartId, string> = { lead: '主旋律', double: '回應', comp: '和聲', pad: '長音和聲', bass: '低音' };
const PART_ROLE: Record<PartId, Role> = { lead: 'melody', double: 'response', comp: 'harmony', pad: 'other', bass: 'bass' };

export function sanitizeName(s: string): string {
  return (s || '未命名作品').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '').trim().slice(0, 60) || '未命名作品';
}

/** The fade-out ending written into velocities (files have no mix automation). */
function fadeAt(score: Score, t: number): number {
  const f = score.fade;
  if (!f || t < f.from) return 1;
  const x = Math.min(1, (t - f.from) / Math.max(1, f.to - f.from));
  return Math.max(0.05, 1 - 0.9 * x);
}

/** Every pitch class the piece's chords use, relative to the key (borrowed / harmonic-minor tones kept). */
export function usedScale(chords: Chord[], key: number): number[] {
  const pcs = new Set<number>(MAJOR);
  for (const c of chords) for (const iv of QUALITIES[c.q].tones) pcs.add(m12(c.deg + iv));
  void key;
  return [...pcs].sort((a, b) => a - b);
}

function patchFor(id: string, timbre: string): Patch {
  return patchFromTimbre(liteTimbre(timbre), id);
}

interface ProjectSpec {
  id: string;
  title: string;
  tempo: number;
  key: number;
  lengthTicks: number;
  parts: Partial<Record<PartId, Array<{ t: number; d: number; p: number; v: number }>>>;
  hits?: Array<{ t: number; voice: DrumVoice; v: number }>;
  mix: Score['mix'];
  drumGain: number;
  chords?: Chord[];
  /** Region chords repeat every loopTicks (default: no repeat). */
  loopTicks?: number;
  provenance: Record<string, unknown>;
}

/** A WMF v0.1 melody project. */
export function makeProject(spec: ProjectSpec): Project {
  const tracks: Track[] = [];
  const patches: Patch[] = [];
  const notes: Note[] = [];
  let k = 0;
  for (const part of ['lead', 'double', 'comp', 'pad', 'bass'] as PartId[]) {
    const ns = spec.parts[part];
    if (!ns || !ns.length) continue;
    const pid = `lite-${part}`;
    patches.push(patchFor(pid, spec.mix[part].timbre));
    tracks.push({ id: part, name: PART_NAME[part], patchId: pid, gain: Math.round(spec.mix[part].gain * 1000) / 1000 });
    for (const n of ns) {
      const start = Math.max(0, Math.round(n.t));
      const dur = Math.max(1, Math.min(Math.round(n.d), spec.lengthTicks - start));
      if (start >= spec.lengthTicks) continue;
      notes.push({ id: `n${++k}`, trackId: part, startTick: start, durationTicks: dur, pitch: Math.max(0, Math.min(127, Math.round(n.p))), velocity: Math.round(Math.max(0.01, Math.min(1, n.v)) * 1000) / 1000 });
    }
  }
  notes.sort((a, b) => a.startTick - b.startTick || a.pitch - b.pitch);
  const ext: Record<string, unknown> = {};
  if (spec.hits && spec.hits.length) {
    ext.groove = {
      on: true, preset: 'velvet', variant: 0, swing: null, density: 1, dynamics: 0.5, volume: Math.round(spec.drumGain * 1000) / 1000,
      rhythm: { title: '鼓', lengthTicks: spec.lengthTicks, hits: spec.hits.map((h) => ({ tick: Math.round(h.t), voice: h.voice, vel: Math.round(h.v * 1000) / 1000 })).sort((a, b) => a.tick - b.tick), source: 'CLAUDE LITE' },
    };
  }
  if (spec.chords && tracks.some((t) => t.id === 'comp') && tracks.some((t) => t.id === 'bass')) {
    ext.harmony = harmonyData(spec, notes);
  }
  const scale = spec.chords ? usedScale(spec.chords, spec.key) : [...MAJOR];
  return {
    format: 'wild-music', version: '0.1.0', kind: 'melody', id: spec.id, title: spec.title, ppq: 960, tempoBpm: spec.tempo, meter: [4, 4],
    lengthTicks: spec.lengthTicks, tracks, patches, notes,
    assistance: { mode: 'greenhouse', pitchSnap: 'scale', timeSnapTicks: 240, rootPitchClass: m12(spec.key), scaleIntervals: scale },
    extensions: { [EXT]: ext, [LITE_EXT]: spec.provenance },
  };
}

/** 02 / 01 harmony regions (one per chord; `edited` so the notes are kept exactly as Lite wrote them). */
function harmonyData(spec: ProjectSpec, notes: Note[]): HarmonyData {
  const loop = spec.loopTicks ?? spec.lengthTicks;
  const regions: HarmonyRegion[] = [];
  for (let base = 0; base < spec.lengthTicks; base += loop) {
    for (const c of spec.chords!) {
      const start = base + c.at;
      if (start >= spec.lengthTicks) continue;
      const dur = Math.min(c.dur, spec.lengthTicks - start);
      const inR = (n: Note) => n.startTick >= start && n.startTick < start + dur;
      const comp = notes.filter((n) => n.trackId === 'comp' && inR(n));
      const bass = notes.filter((n) => n.trackId === 'bass' && inR(n));
      const rootPc = m12(spec.key + c.deg);
      const first = comp.length ? comp.filter((n) => n.startTick === comp[0].startTick).map((n) => n.pitch) : [];
      regions.push({
        id: `r${regions.length + 1}`, start, dur,
        swatch: { id: `lite-${c.q}`, name: chordSymbol(c, spec.key), color: '#4b9790', intervals: [...QUALITIES[c.q].tones, ...QUALITIES[c.q].tensions] },
        root: 48 + rootPc,
        voicing: { spread: 'close', thickness: 0, bass: c.bassDeg !== undefined ? 'third' : 'root', center: 62 },
        upper: first, bass: bass[0]?.pitch ?? null,
        perf: 'held', velocity: 0.7, seed: 1,
        noteIds: [...comp, ...bass].map((n) => n.id),
        source: { kind: 'import', reason: 'CLAUDE LITE' },
        edited: true,
      });
    }
  }
  return { version: 1, harmonyTrackId: 'comp', bassTrackId: 'bass', regions };
}

const provenance = (w: Work, what: string) => ({
  what, workId: w.id, workName: w.name, genre: w.genre, scene: genre(w.genre).scene, key: w.key,
  materials: Object.fromEntries(Object.entries(w.picks).map(([k, v]) => [k, (v as { materialId: string }).materialId])),
  engine: ENGINE_VERSION, app: APP_REV, version: w.version, exportedAt: new Date().toISOString(),
});

/** A 4-bar loop of melody (A or B) with the accompaniment and drums, feel applied. */
export function melodyWmf(w: Work, which: 'melodyA' | 'melodyB'): Project {
  const g = genre(w.genre);
  const h = w.picks.harmony!, r = w.picks.rhythm!, m = w.picks[which]!;
  const s = loopScore(g, { lead: m.notes, comp: h.comp, bass: gridBass(w) }, mainHits(w, 4), r.tempo, r.feel, h.key, 4, h.compTimbre);
  return makeProject({
    id: `lite-${w.id}-${which}`, title: `${sanitizeName(w.name)}・${which === 'melodyA' ? '主旋律' : '第二段旋律'}`,
    tempo: r.tempo, key: h.key, lengthTicks: 4 * BAR, parts: partsOf(s), hits: s.hits, mix: s.mix, drumGain: s.drumGain,
    chords: feltChords(h.chords, r.feel), provenance: provenance(w, which),
  });
}

/** The 4-bar accompaniment loop (comping + bass), harmony regions, drums. */
export function harmonyWmf(w: Work): Project {
  const g = genre(w.genre);
  const h = w.picks.harmony!, r = w.picks.rhythm!;
  const s = loopScore(g, { comp: h.comp, bass: gridBass(w) }, mainHits(w, 4), r.tempo, r.feel, h.key, 4, h.compTimbre);
  return makeProject({
    id: `lite-${w.id}-harmony`, title: `${sanitizeName(w.name)}・伴奏`, tempo: r.tempo, key: h.key, lengthTicks: 4 * BAR,
    parts: partsOf(s), hits: s.hits, mix: s.mix, drumGain: s.drumGain, chords: feltChords(h.chords, r.feel), provenance: provenance(w, 'harmony'),
  });
}

function partsOf(s: Score) {
  const out: Partial<Record<PartId, GNote[]>> = {};
  for (const n of s.notes) (out[n.part] ??= []).push(n);
  return out;
}

/** Chords on the felt time line (a swung chord change stays where the music has it). */
function feltChords(chords: Chord[], feel: Feel): Chord[] {
  return chords.map((c) => { const sp = feelSpan(c.at, c.dur, feel); return { ...c, at: sp.t, dur: sp.d }; });
}

/** The bass of the loop: the same pure line the arrangement plays in its first plain section. */
function gridBass(w: Work): GNote[] {
  const g = genre(w.genre);
  const plans = w.picks.arrange!.sections;
  const i = Math.max(0, plans.findIndex((x) => x.bass && !x.alt));
  const h = w.picks.harmony!, r = w.picks.rhythm!;
  return bassFor(g, h, r, plans[i]?.bassMode ?? r.bassMode ?? h.bassMode, i);
}

function bassFor(g: ReturnType<typeof genre>, h: NonNullable<Work['picks']['harmony']>, r: NonNullable<Work['picks']['rhythm']>, mode: NonNullable<Work['picks']['harmony']>['bassMode'], index: number): GNote[] {
  return genBass(h.chords, h.key, mode, r.main, h.seed + index * 7, g.bass.center);
}

function mainHits(w: Work, bars: number) {
  const r = w.picks.rhythm!;
  const out = [];
  for (let b = 0; b < bars; b += 2) for (const h of r.main) out.push({ ...h, t: h.t + b * BAR });
  return out;
}

/** The whole piece's drums as WRF v0.1 (32 bars). */
export function rhythmWrf(w: Work): WrfDoc {
  const s = w.score!;
  const sounds = [...new Set(s.hits.map((h) => h.voice))];
  const vid = (x: DrumVoice) => `v-${x}`;
  const voices = sounds.map((x) => {
    const role = SOUND_ROLE[x];
    return { id: vid(x), name: SOUND_NAMES[x], role, gain: 1, ...(ROLE_SOUND[role] !== x ? { extensions: { [WRF_OWN_EXT]: { sound: x } } } : {}) };
  });
  const hits = s.hits.map((h, i) => ({ id: `h${i + 1}`, voiceId: vid(h.voice), tick: Math.round(h.t), velocity: Math.round(Math.max(0.001, Math.min(1, h.v * fadeAt(s, h.t))) * 1000) / 1000 }));
  const doc: WrfDoc = {
    format: WRF_FORMAT, version: WRF_VERSION, kind: WRF_KIND, id: `lite-${w.id}-rhythm`, title: `${sanitizeName(w.name)}・節奏`, ppq: 960, meter: [4, 4],
    tempoBpm: s.tempo, lengthTicks: s.lengthTicks, voices, hits,
    extensions: { [LITE_EXT]: provenance(w, 'rhythm') },
  };
  const v = validateWrf(doc);
  if (!v.ok) throw new Error(`WRF: ${v.errors.join('; ')}`);
  return v.doc;
}

/** The whole piece as a 04 MUSIC COLLAGE project (backup text 04 opens with 「匯入備份」). */
export function collageSong(w: Work): Song {
  const s = w.score!;
  const plans = w.picks.arrange!.sections;
  const now = Date.now();
  const lanes: Lane[] = [];
  const laneOf = new Map<string, string>();
  const addLane = (key: string, role: Role, name: string, pan = 0, gain = 1) => {
    if (laneOf.has(key)) return laneOf.get(key)!;
    const id = `lane-${key}`;
    lanes.push({ id, role, name, gain, mute: false, solo: false, pan, locked: false, timbre: null });
    laneOf.set(key, id);
    return id;
  };
  const sections: Section[] = [];
  const clips: Clip[] = [];
  const blocks = [];
  for (let i = 0; i < plans.length; i++) {
    const from = i * SECTION, to = from + SECTION;
    const parts: Partial<Record<PartId, GNote[]>> = {};
    for (const n of s.notes) if (n.t >= from && n.t < to) (parts[n.part] ??= []).push({ t: n.t - from, d: Math.min(n.d, to - n.t), p: n.p, v: n.v * fadeAt(s, n.t) });
    const hits = s.hits.filter((h) => h.t >= from && h.t < to).map((h) => ({ ...h, t: h.t - from, v: h.v * fadeAt(s, h.t) }));
    const proj = makeProject({
      id: `lite-${w.id}-s${i + 1}`, title: `${i + 1}. ${plans[i].label}`, tempo: s.tempo, key: s.key, lengthTicks: SECTION,
      parts, hits, mix: s.mix, drumGain: s.drumGain, provenance: provenance(w, `section ${i + 1}`),
    });
    const roles = Object.fromEntries(proj.tracks.map((t) => [t.id, PART_ROLE[t.id as PartId]])) as Record<string, Role>;
    const b = blockFromProject(proj, { tool: 'file', title: `CLAUDE LITE・${sanitizeName(w.name)}`, fileName: 'lite' }, { name: `${i + 1}. ${plans[i].label}`, roles, color: i % 8 });
    b.tags = ['CLAUDE LITE'];
    blocks.push(b);
    const sec: Section = { id: `sec-${i + 1}`, title: plans[i].label, lengthTicks: SECTION, gain: 1, color: i % 8 };
    sections.push(sec);
    const groupId = `grp-${i + 1}`;
    for (const part of b.parts) {
      const laneId = part.id === GROOVE_PART ? addLane('drums', 'drums', '鼓', 0, 1) : addLane(part.id, PART_ROLE[part.id as PartId], PART_NAME[part.id as PartId], s.mix[part.id as PartId]?.pan ?? 0);
      clips.push({ id: `clip-${i + 1}-${part.id}`, groupId, blockId: b.id, partId: part.id, laneId, sectionId: sec.id, at: 0, offset: 0, length: SECTION, scale: 1, gain: 1, erased: [] });
    }
  }
  const song: Song = {
    format: SONG_FORMAT, schema: SONG_SCHEMA, id: `song-lite-${w.id}`, title: sanitizeName(w.name), tempoBpm: s.tempo, ppq: 960, meter: [4, 4],
    sections, lanes, clips, transitions: [], blocks, master: 0.8, tail: 'natural', themeId: null, seedIds: [],
    createdAt: now, updatedAt: now,
    extensions: { [LITE_EXT]: provenance(w, 'collage') },
  };
  const errs = validateSong(song);
  if (errs.length) throw new Error(`04: ${errs.join('; ')}`);
  return song;
}

export const collageBackup = (w: Work): string => makeBackup(collageSong(w));

export function checkProject(p: Project): string[] {
  return semanticErrors(p);
}

export function mixFor(w: Work) { return mixOf(genre(w.genre), w.picks.harmony!.compTimbre); }
export { feelTick };
