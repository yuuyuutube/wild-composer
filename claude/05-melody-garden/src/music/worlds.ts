/**
 * Nine places a melody can grow. A world is a real musical situation: its own chords, the way they are
 * played, drums, colours of sound, and `lean` — what it asks of new shoots (never of melodies that exist).
 * Chords are written as 02 harmony regions, so a world exports as harmony 02 can edit.
 */
import { DEFAULT_GROOVE, type GrooveSettings } from '@core/domain/grooves';
import { ensureHarmony, harmonyOf, makeRegion, placeRegion, snapOf } from '@core/harmony/model';
import { buildGuide } from '@core/harmony/guide';
import { withBacking } from '@core/harmony/backings';
import { swatchById } from '@core/harmony/swatches';
import { newProject } from '@core/domain/project';
import type { PerfId } from '@core/harmony/performance';
import type { BassChoice, Spread } from '@core/harmony/voicing';
import type { Note, Project } from '@core/domain/types';
import { CHROMA, guessKey, MAJOR, pcs, type Ground, type Span } from './harmony';
import { BAR, BEAT, end } from './model';

export type Mood = 'dawn' | 'rain' | 'photo' | 'letter' | 'question';
export interface Chord { root: number; iv: number[]; bass?: BassChoice; label: string; mood?: string; scale?: number[]; beats?: number }

/** What a world asks of new growth. 1 = neutral. */
export interface Lean {
  /** Fewer (<1) or more (>1) notes. */
  busy: number;
  /** How far the voice may travel, in semitones from its centre. */
  reach: number;
  step: number;
  chord: number;
  /** Off-beat starts welcome 0–1. */
  sync: number;
  /** Silence at the end of phrases, in beats. */
  breath: number;
  /** Only these pitch classes, when the place has few sounds. */
  few?: number[];
  slides?: boolean;
}
export interface WorldDef {
  id: string;
  name: string;
  hint: string;
  bpm: number;
  chords: Chord[];
  tonic: number;
  scale: number[];
  perf: PerfId;
  spread: Spread;
  center: number;
  timbre: { chords: string; bass: string; lead: string };
  groove: Pick<GrooveSettings, 'preset' | 'variant'> | null;
  grooveVol: number;
  /** Harmony level against the melody. */
  level: number;
  lean: Lean;
  free?: boolean;
}

const M = [0, 4, 7], m = [0, 3, 7], M7 = [0, 4, 7, 11], m7 = [0, 3, 7, 10], D7 = [0, 4, 7, 10], M9 = [0, 4, 7, 11, 14], m9 = [0, 3, 7, 10, 14];
const lyd = (r: number) => pcs(r, [0, 2, 4, 6, 7, 9, 11]);
const c = (root: number, iv: number[], label: string, o: Partial<Chord> = {}): Chord => ({ root, iv, label, ...o });

export const WORLDS: WorldDef[] = [
  {
    id: 'greenhouse', name: '明亮溫室', hint: '和聲清楚，走得平穩，句尾會換氣', bpm: 92, tonic: 0, scale: MAJOR,
    chords: [c(0, M, 'C'), c(7, M, 'G/B', { bass: 'third' }), c(9, m7, 'Am7'), c(5, M9, 'Fmaj9')],
    perf: 'l1-fingerpick', spread: 'close', center: 57, timbre: { chords: 'felt', bass: 'roundbass', lead: 'amber' },
    groove: { preset: 'l1-pillow', variant: 0 }, grooveVol: 0.34, level: 1, lean: { busy: 1, reach: 9, step: 1.15, chord: 1.1, sync: 0.25, breath: 1 },
  },
  {
    id: 'jazz', name: '爵士森林', hint: '色彩音、經過音，重音常常落在拍子後面', bpm: 116, tonic: 0, scale: MAJOR,
    chords: [c(2, m9, 'Dm9'), c(7, [0, 4, 7, 10, 14], 'G9', { scale: pcs(7, [0, 2, 4, 5, 7, 9, 10]) }), c(0, M9, 'Cmaj9'), c(9, D7, 'A7', { scale: [9, 11, 1, 2, 4, 6, 7] })],
    perf: 'l1-charleston', spread: 'open', center: 58, timbre: { chords: 'l1-tine-ep', bass: 'l1-upright-bass', lead: 'l1-vibes' },
    groove: { preset: 'l1-two-feel', variant: 0 }, grooveVol: 0.36, level: 0.82, lean: { busy: 1.1, reach: 10, step: 0.95, chord: 0.8, sync: 0.6, breath: 1 },
  },
  {
    id: 'sea', name: '海底', hint: '音很長、很少，中間隔著水', bpm: 66, tonic: 0, scale: MAJOR,
    chords: [c(5, M9, 'Fmaj9'), c(4, m7, 'Em7'), c(2, m9, 'Dm9'), c(0, M9, 'Cmaj9')],
    perf: 'l1-slow-breath', spread: 'wide', center: 59, timbre: { chords: 'l1-sweep-pad', bass: 'deep', lead: 'l1-bottle' },
    groove: { preset: 'l1-heartbeat', variant: 0 }, grooveVol: 0.22, level: 0.9, lean: { busy: 0.5, reach: 9, step: 1, chord: 1, sync: 0.1, breath: 2 },
  },
  {
    id: 'city', name: '都市', hint: '切分、短句，踩著鼓點走', bpm: 106, tonic: 0, scale: MAJOR,
    chords: [c(5, M7, 'Fmaj7'), c(7, [0, 4, 7, 9], 'G6'), c(4, m7, 'Em7'), c(9, m7, 'Am7')],
    perf: 'l1-push', spread: 'close', center: 59, timbre: { chords: 'l1-tine-ep', bass: 'l1-finger-bass', lead: 'l1-soft-lead' },
    groove: { preset: 'l1-city-lights', variant: 0 }, grooveVol: 0.46, level: 0.85, lean: { busy: 1.25, reach: 9, step: 1, chord: 1, sync: 0.8, breath: 0.5 },
  },
  {
    id: 'desert', name: '沙漠', hint: '只有五個音可以用，說一句，停很久', bpm: 84, tonic: 9, scale: [9, 10, 0, 4, 5],
    chords: [c(9, [0, 7], 'A5'), c(9, [0, 7], 'A5'), c(5, M, 'F/A', { bass: 'third' }), c(9, [0, 7], 'A5')],
    perf: 'l1-distant', spread: 'wide', center: 57, timbre: { chords: 'l1-harmonium', bass: 'deep', lead: 'l1-zither' },
    groove: { preset: 'l1-hand-circle', variant: 0 }, grooveVol: 0.3, level: 0.75, lean: { busy: 0.75, reach: 10, step: 0.9, chord: 0.7, sync: 0.4, breath: 2, few: [9, 10, 0, 4, 5] },
  },
  {
    id: 'storm', name: '暴風雨', hint: '音域拉開、音變密，一直往前推', bpm: 134, tonic: 9, scale: MAJOR,
    chords: [c(9, m, 'Am'), c(5, M, 'F'), c(2, m, 'Dm'), c(4, D7, 'E7', { scale: [4, 5, 8, 9, 11, 0, 2] })],
    perf: 'l1-332', spread: 'open', center: 57, timbre: { chords: 'l1-pizz', bass: 'l1-filter-bass', lead: 'l1-solo-string' },
    groove: { preset: 'l1-earth-drum', variant: 0 }, grooveVol: 0.42, level: 0.9, lean: { busy: 1.5, reach: 13, step: 0.75, chord: 0.95, sync: 0.45, breath: 0.25 },
  },
  {
    id: 'planet', name: '陌生星球', hint: '家的位置一直換，三拍一組跨過四拍', bpm: 104, tonic: 0, scale: lyd(0),
    chords: [c(0, M7, 'Cmaj7', { scale: lyd(0) }), c(8, M7, 'A♭maj7', { scale: lyd(8) }), c(4, M7, 'Emaj7', { scale: lyd(4) }), c(8, M7, 'A♭maj7', { scale: lyd(8) })],
    perf: 'l1-332', spread: 'open', center: 60, timbre: { chords: 'glass', bass: 'roundbass', lead: 'lantern' },
    groove: { preset: 'l1-three-over-four', variant: 0 }, grooveVol: 0.3, level: 0.7, lean: { busy: 1, reach: 13, step: 0.6, chord: 0.7, sync: 0.7, breath: 1 },
  },
  {
    id: 'zero', name: '無重力花園', hint: '沒有音階，音高可以停在任何地方，也可以滑過去', bpm: 72, tonic: 0, scale: CHROMA, free: true,
    chords: [], perf: 'held', spread: 'wide', center: 55, timbre: { chords: 'l1-bowl', bass: 'deep', lead: 'whisper' },
    groove: { preset: 'floating', variant: 0 }, grooveVol: 0.26, level: 0.6, lean: { busy: 0.6, reach: 12, step: 0.6, chord: 0, sync: 0.5, breath: 1.5, slides: true },
  },
  {
    id: 'open', name: '空地', hint: '沒有伴奏，只有旋律自己', bpm: 96, tonic: 0, scale: MAJOR, chords: [], perf: 'held', spread: 'close', center: 58,
    timbre: { chords: 'felt', bass: 'roundbass', lead: 'amber' }, groove: null, grooveVol: 0, level: 1, lean: { busy: 1, reach: 10, step: 1, chord: 1, sync: 0.3, breath: 1 },
  },
];
export const worldById = (id: string) => WORLDS.find((w) => w.id === id) ?? WORLDS[0];

/** The world as it is used in one garden: which bar of its chords comes first, or your own music. */
export interface World {
  id: string;
  /** Start the chord loop from this bar. */
  turn: number;
  /** 我的世界: a work brought in from 01 / 02 / 04 (or a file), its backing voices, and / or a rhythm from 03. */
  mine?: { project: Project; trackIds: string[]; title: string } | null;
  rhythm?: GrooveSettings['rhythm'];
  /** Keep the drums off. */
  noDrums?: boolean;
}
export const HOME: World = { id: 'greenhouse', turn: 0 };

const loopBars = (w: World) => (w.mine ? Math.max(1, Math.ceil(w.mine.project.lengthTicks / BAR)) : worldById(w.id).chords.length || 4);

const groundCache = new WeakMap<object, Ground>();
export function groundOf(w: World): Ground {
  const hit = groundCache.get(w);
  if (hit) return hit;
  const g = w.mine ? groundOfWork(w.mine.project, w.mine.trackIds) : groundOfDef(worldById(w.id), w.turn);
  groundCache.set(w, g);
  return g;
}
function groundOfDef(d: WorldDef, turn: number): Ground {
  const n = d.chords.length;
  const spans: Span[] = d.chords.map((_, i) => {
    const ch = d.chords[(i + turn) % n];
    const core = pcs(ch.root, ch.iv);
    return { a: i * BAR, b: (i + 1) * BAR, core, scale: ch.scale ?? d.scale, bass: ch.root, sure: 'known', label: ch.label };
  });
  return { len: Math.max(1, n) * BAR, spans, tonic: d.tonic, scale: d.scale, free: !!d.free };
}

/** Ground under imported music: 02's own chords are known; anything read off the notes is an estimate; the rest stays unknown. */
export function groundOfWork(p: Project, trackIds: string[]): Ground {
  const regions = buildGuide(withBacking(p, { version: 1, trackIds, source: 'import', title: p.title }))?.regions ?? [];
  const backing = p.notes.filter((n) => trackIds.includes(n.trackId));
  const own = p.assistance.scaleIntervals.map((i) => (p.assistance.rootPitchClass + i) % 12);
  const key = guessKey(backing.map((n) => ({ p: n.pitch, d: n.durationTicks })));
  // a five-note palette has no leading tones; when the backing itself tells more, use the fuller scale
  const inOwn = backing.length ? backing.filter((n) => own.includes(((Math.round(n.pitch) % 12) + 12) % 12)).length / backing.length : 1;
  const scale = own.length >= 7 && inOwn > 0.9 ? own : key?.scale ?? own;
  const tonic = own.length >= 5 && inOwn > 0.9 && own.length !== 12 ? p.assistance.rootPitchClass : key?.tonic ?? p.assistance.rootPitchClass;
  const spans: Span[] = regions.map((r) => ({ a: r.startTick, b: r.endTick, core: r.core, scale: [...new Set([...scale.filter((x) => !r.core.some((k) => !scale.includes(k) && (Math.abs(k - x) === 1 || Math.abs(k - x) === 11))), ...r.core])].sort((a, b) => a - b), bass: r.bass, sure: r.confidence, label: r.label ?? '' }));
  return { len: p.lengthTicks, spans, tonic, scale, free: false };
}

export const leanOf = (w: World): Lean => (w.mine ? worldById('open').lean : worldById(w.id).lean);
export const nameOfWorld = (w: World) => (w.mine ? w.mine.title || '我的世界' : worldById(w.id).name);
export const bpmOf = (w: World) => (w.mine ? w.mine.project.tempoBpm : worldById(w.id).bpm);

export function grooveOf(w: World): { settings: GrooveSettings; volume: number } | null {
  if (w.noDrums) return null;
  const d = worldById(w.id);
  if (w.rhythm) return { settings: { ...DEFAULT_GROOVE, rhythm: w.rhythm }, volume: 0.5 };
  if (w.mine || !d.groove) return null;
  return { settings: { ...DEFAULT_GROOVE, ...d.groove }, volume: d.grooveVol };
}

/** The accompaniment for `len` ticks as an ordinary WMF project with 02 regions (no melody in it). Loops are cut at the clip end. */
export function backingFor(w: World, len: number, bpm: number): Project {
  const d = worldById(w.id);
  let p: Project = { ...newProject('伴奏'), id: `world-${w.id}`, tempoBpm: bpm, lengthTicks: len, tracks: [], patches: [], notes: [], assistance: { mode: d.free ? 'zero-gravity' : 'greenhouse', pitchSnap: d.free ? 'off' : 'scale', timeSnapTicks: 240, rootPitchClass: d.tonic, scaleIntervals: [...new Set(d.scale.map((x) => (x - d.tonic + 12) % 12))].sort((a, b) => a - b) } };
  if (w.mine) {
    const src = w.mine.project;
    const ids = new Set(w.mine.trackIds);
    const tracks = src.tracks.filter((t) => ids.has(t.id));
    const notes: Note[] = [];
    for (let k = 0, off = 0; off < len; k++, off += src.lengthTicks) for (const n of src.notes) {
      if (!ids.has(n.trackId) || n.startTick + off >= len) continue;
      const dur = Math.min(n.durationTicks, len - n.startTick - off);
      const { sourceStrokeId: _drop, ...rest } = n;
      notes.push({ ...rest, id: k ? `${n.id}~${k}` : n.id, startTick: n.startTick + off, durationTicks: dur, ...(n.pitchCurve ? { pitchCurve: n.pitchCurve.filter((c) => c.tickOffset <= dur) } : {}) });
    }
    return { ...p, id: src.id, title: src.title, tracks, patches: src.patches.filter((x) => tracks.some((t) => t.patchId === x.id)), notes, assistance: src.assistance, ...(src.lengthTicks === len && src.extensions ? { extensions: src.extensions } : {}) };
  }
  if (!d.chords.length) {
    if (d.id !== 'zero') return p;
    // one open fifth, very quiet, breathing every four bars: something to float over, not a key
    const e = ensureHarmony(p, { harmony: d.timbre.chords, bass: d.timbre.bass });
    let q = e.project;
    for (let t = 0; t < len; t += BAR * 4) {
      const r = makeRegion({ start: t, dur: Math.min(BAR * 4, len - t), swatch: snapOf(swatchById('horizon') ?? swatchById('dawn')!, [0, 7]), root: 0, upper: [48, 55], bass: null, perf: 'breath', velocity: 0.5, seed: 1, custom: true });
      const x = placeRegion(q, harmonyOf(q)!, r); if (x.project) q = x.project;
    }
    return trackLevel(q, d.level);
  }
  const e = ensureHarmony(p, { harmony: d.timbre.chords, bass: d.timbre.bass });
  p = e.project;
  let prev: number[] | undefined;
  const n = d.chords.length;
  for (let i = 0; i * BAR < len; i++) {
    const ch = d.chords[(i + w.turn) % n];
    const mood = ch.mood ?? (ch.iv.length <= 2 ? 'horizon' : ch.iv.includes(10) && ch.iv.includes(4) ? 'question' : ch.iv.includes(3) ? (ch.iv.length > 3 ? 'letter' : 'rain') : ch.iv.length > 3 ? 'photo' : 'dawn');
    const sw = swatchById(mood) ?? swatchById('dawn')!;
    const r = makeRegion({
      start: i * BAR, dur: Math.min(BAR, len - i * BAR), swatch: snapOf(sw, ch.iv), root: ch.root,
      voicing: { spread: d.spread, thickness: 0, bass: ch.bass ?? 'root', center: d.center }, perf: d.perf, velocity: 0.78, seed: 11 + (i % n), source: { kind: 'swatch', reason: ch.label.replace('♭', 'b') },
    }, prev, d.tonic);
    prev = r.upper;
    const x = placeRegion(p, harmonyOf(p)!, r);
    if (x.project) p = x.project;
  }
  return trackLevel(p, d.level);
}
const trackLevel = (p: Project, k: number): Project => ({ ...p, tracks: p.tracks.map((t) => ({ ...t, gain: Math.round(t.gain * k * 1000) / 1000 })) });

/** Loop length that keeps the world's chords whole for a phrase of this length. */
export const loopFor = (len: number) => Math.max(BAR, Math.ceil(len / BAR - 1e-9) * BAR);
export const worldBars = loopBars;
export { BEAT, end };
