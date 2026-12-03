/**
 * Exchange and backup.
 *
 * - WMF (pitched): the accepted arrangement made concrete as a legal WMF v0.1 melody
 *   project (960 PPQ, fixed tempo, 4/4). Players become tracks (one per player and sound).
 *   Volumes, section gains and fades are folded into note velocities (measured at each
 *   note's start); drums, pan, room and fade curves are NOT exchanged and are listed.
 *   Over the 10,000-note limit, the song is split into legal parts at bar lines.
 * - MIDI: same pitched notes; drums on the GM drum channel with a fixed, documented map.
 * - Backup: the complete 04 song (sections, players, clips, erasures, transitions, every
 *   block snapshot with its family links). Only this app reads it; it is not WMF.
 */
import type { Note, Patch, Project, Track } from '@core/domain/types';
import { EXT } from '@core/domain/types';
import { parseWild, semanticErrors, MAX_NOTES } from '@core/storage/wmf';
import { curveAt } from '@core/domain/music';
import type { DrumVoice } from '@core/domain/grooves';
import { autoAt, materialize, windowPlan, type RenderPlan } from './materialize';
import { BAR, SONG_FORMAT, SONG_SCHEMA, ROLE_NAMES, type Song } from './types';
import { validateSong } from './song';

export const COLLAGE_EXT = 'claude.wild-composer.collage';

export interface FlatResult {
  project: Project;
  /** What did not travel or was approximated. */
  notes: string[];
}

/** One legal WMF project from a plan (whole song or a window already applied). */
export function planToWmf(song: Song, plan: RenderPlan, opts: { title?: string; range?: { a: number; b: number } } = {}): FlatResult {
  const info: string[] = [];
  const tracks: Track[] = [];
  const patches: Patch[] = [];
  const notes: Note[] = [];
  const trackKey = new Map<string, string>();
  const patchIds = new Map<Patch, string>();
  const laneName = (id: string) => song.lanes.find((l) => l.id === id)?.name ?? '聲部';
  const laneGain = (id: string) => plan.lanes.find((l) => l.id === id)?.gain ?? 1;
  // reference level per (lane, patch): the loudest note gain there (≤ 1) becomes the track gain
  const ref = new Map<string, number>();
  for (const n of plan.notes) {
    const k = `${n.laneId}|${n.patch.id}|${n.patch.name}`;
    ref.set(k, Math.max(ref.get(k) ?? 0, n.gain));
  }
  let clipped = 0;
  let faded = 0;
  for (const n of plan.notes) {
    const k = `${n.laneId}|${n.patch.id}|${n.patch.name}`;
    let pid = patchIds.get(n.patch);
    if (!pid) {
      pid = `p${patches.length + 1}`;
      // the same sound used twice keeps one patch
      const same = patches.find((p) => JSON.stringify({ ...p, id: '' }) === JSON.stringify({ ...n.patch, id: '' }));
      if (same) pid = same.id;
      else patches.push({ ...structuredClone(n.patch), id: pid });
      patchIds.set(n.patch, pid);
    }
    let tid = trackKey.get(k);
    const r = Math.min(1, Math.max(1e-3, ref.get(k)!));
    if (!tid) {
      tid = `t${tracks.length + 1}`;
      const same = tracks.filter((t) => t.extensions?.[COLLAGE_EXT] && (t.extensions[COLLAGE_EXT] as { lane: string }).lane === n.laneId).length;
      tracks.push({ id: tid, name: same ? `${laneName(n.laneId)}（音色 ${same + 1}）` : laneName(n.laneId), patchId: pid, gain: Math.min(1, Math.round(r * Math.min(1, laneGain(n.laneId)) * 1000) / 1000), extensions: { [COLLAGE_EXT]: { lane: n.laneId, role: song.lanes.find((l) => l.id === n.laneId)?.role } } });
      trackKey.set(k, tid);
    }
    const lane = plan.lanes.find((l) => l.id === n.laneId);
    const a = lane ? autoAt(lane.auto, n.start) : 1;
    if (a < 0.999) faded++;
    const want = n.velocity * (n.gain / r) * a * (laneGain(n.laneId) > 1 ? laneGain(n.laneId) : 1);
    if (want > 1) clipped++;
    const velocity = Math.round(Math.max(0, Math.min(1, want)) * 1000) / 1000;
    if (velocity <= 0) continue;
    const note: Note = { id: `n${notes.length + 1}`, trackId: tid, startTick: n.start, durationTicks: n.dur, pitch: n.pitch, velocity };
    if (n.curve?.length) note.pitchCurve = n.curve.map((c) => ({ ...c }));
    if (n.soft !== undefined) note.extensions = { [EXT]: { soft: n.soft } };
    notes.push(note);
  }
  if (!tracks.length) {
    patches.push({ id: 'p1', name: '無', portable: { partials: [{ ratio: 1, amplitude: 0.2 }], attackSec: 0.01, decaySec: 0.1, sustain: 0.6, releaseSec: 0.2, gain: 0.5 } });
    tracks.push({ id: 't1', name: '（空）', patchId: 'p1', gain: 0.5 });
  }
  if (plan.drums.length) info.push('鼓點不在 WMF v0.1 的交換範圍內，沒有帶進去（WAV 與 MIDI 有）');
  if (faded) info.push(`段落音量與淡入淡出用 ${faded} 個音符的力度近似（每個音只取開始時的音量）`);
  if (clipped) info.push(`${clipped} 個音符太大聲，力度只能到 1`);
  if (song.lanes.some((l) => Math.abs(l.pan) > 0.01)) info.push('左右位置（聲像）不交換');
  info.push('房間殘響、淡出曲線、段落與轉場的結構只存在 04 的完整備份裡');
  const project: Project = {
    format: 'wild-music', version: '0.1.0', kind: 'melody',
    id: `${song.id}${opts.range ? `-${opts.range.a}-${opts.range.b}` : ''}`.slice(0, 160),
    title: (opts.title ?? song.title).slice(0, 200) || '未命名作品',
    ppq: 960, tempoBpm: plan.tempoBpm, meter: [4, 4], lengthTicks: Math.max(1, plan.lengthTicks),
    tracks, patches, notes,
    assistance: song.blocks[0]?.snapshot.assistance ?? { mode: 'greenhouse', pitchSnap: 'scale', timeSnapTicks: 240, rootPitchClass: 0, scaleIntervals: [0, 2, 4, 5, 7, 9, 11] },
    extensions: { [COLLAGE_EXT]: { from: 'claude 04 MUSIC COLLAGE', songId: song.id, songTitle: song.title, range: opts.range ?? null, sections: song.sections.map((s) => s.title) } },
  };
  const errs = semanticErrors(project);
  if (errs.length) throw new Error(`輸出檢查沒有通過：${errs.slice(0, 2).join('；')}`);
  return { project, notes: info };
}

export interface WmfExport { parts: Array<{ name: string; project: Project; range: { a: number; b: number } }>; notes: string[] }

/** Whole song or a range → one WMF, or several legal parts split at bar lines when over the limits. */
export function exportWmf(song: Song, opts: { range?: { a: number; b: number }; laneIds?: Set<string> } = {}): WmfExport {
  const full = materialize(song, { forExport: true, laneIds: opts.laneIds });
  const a = opts.range?.a ?? 0;
  const b = opts.range?.b ?? full.lengthTicks;
  const plan = a === 0 && b === full.lengthTicks ? full : windowPlan(full, a, b);
  if (plan.notes.length <= MAX_NOTES) {
    const r = planToWmf(song, plan, { range: opts.range });
    return { parts: [{ name: song.title, project: r.project, range: { a, b } }], notes: r.notes };
  }
  // split at bar lines so each part stays under the limit
  const parts: WmfExport['parts'] = [];
  let notes: string[] = [];
  let lo = a;
  while (lo < b) {
    let hi = lo + BAR;
    while (hi < b && full.notes.filter((n) => n.start >= lo && n.start < hi + BAR).length <= MAX_NOTES * 0.95) hi += BAR;
    hi = Math.min(hi, b);
    const r = planToWmf(song, windowPlan(full, lo, hi), { title: `${song.title}（第 ${parts.length + 1} 段）`, range: { a: lo, b: hi } });
    parts.push({ name: `${song.title}-part${parts.length + 1}`, project: r.project, range: { a: lo, b: hi } });
    notes = r.notes;
    lo = hi;
  }
  return { parts, notes: [`超過一份 WMF 的上限（${MAX_NOTES} 個音），分成 ${parts.length} 份，每份都是合法檔案`, ...notes] };
}

// ── MIDI ──────────────────────────────────────────────────────────────────

/** Fixed General MIDI drum map (documented; closest GM key per voice). */
export const GM_DRUMS: Record<DrumVoice, number> = {
  kick: 36, kickSoft: 35, chipKick: 36, taiko: 41, snare: 38, snareSoft: 40, brush: 38, clap: 39, rim: 37, chipSnare: 40,
  hatC: 42, hatO: 46, hatSoft: 44, chipHat: 42, ride: 51, shaker: 70, tomLow: 45, conga: 63, woodLow: 77, woodHigh: 76, knock: 75,
  tomMid: 47, tomHigh: 50, cowbell: 56, tambourine: 54, clave: 75, bongo: 60, snap: 39, crash: 49, guiro: 73, triangle: 81,
};

const vlq = (v: number): number[] => { const out = [v & 0x7f]; v >>>= 7; while (v > 0) { out.unshift((v & 0x7f) | 0x80); v >>>= 7; } return out; };
const u32 = (v: number) => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
const u16 = (v: number) => [(v >>> 8) & 255, v & 255];
const txt = (s: string) => Array.from(new TextEncoder().encode(s));
const meta = (type: number, data: number[]) => [0xff, type, ...vlq(data.length), ...data];
interface Ev { tick: number; order: number; bytes: number[] }
function trk(evs: Ev[], end: number): number[] {
  evs.sort((a, b) => a.tick - b.tick || a.order - b.order);
  const body: number[] = [];
  let last = 0;
  for (const e of evs) { body.push(...vlq(e.tick - last), ...e.bytes); last = e.tick; }
  body.push(...vlq(Math.max(0, end - last)), 0xff, 0x2f, 0x00);
  return [...txt('MTrk'), ...u32(body.length), ...body];
}

export interface MidiExport { bytes: Uint8Array; notes: string[] }

/** Format 1, PPQ 960, tempo, one track per player/sound, drums on channel 10 when asked. */
export function exportCollageMidi(song: Song, opts: { range?: { a: number; b: number }; withDrums?: boolean; laneIds?: Set<string> } = {}): MidiExport {
  const full = materialize(song, { forExport: true, laneIds: opts.laneIds });
  const a = opts.range?.a ?? 0;
  const b = opts.range?.b ?? full.lengthTicks;
  const plan = a === 0 && b === full.lengthTicks ? full : windowPlan(full, a, b);
  const { project } = planToWmf(song, { ...plan, drums: [] });
  const end = project.lengthTicks;
  const info: string[] = [];
  const frac = project.notes.filter((n) => Math.abs(n.pitch - Math.round(n.pitch)) > 1e-6).length;
  const curved = project.notes.filter((n) => n.pitchCurve?.some((c) => Math.abs(c.semitones) > 1e-6)).length;
  if (frac) info.push(`${frac} 個音符介於兩個半音之間，MIDI 會四捨五入到最近的半音`);
  if (curved) info.push(`${curved} 個音符有滑音，MIDI 只保留起音的音高`);
  info.push('音色不會帶進 MIDI，其他軟體會用自己的樂器');
  if (song.lanes.some((l) => Math.abs(l.pan) > 0.01)) info.push('左右位置（聲像）沒有寫進 MIDI');
  if (opts.withDrums && plan.drums.length) info.push('鼓點放在第 10 軌（GM 鼓組），每種鼓對應最接近的 GM 樂器');
  const mpq = Math.round(60_000_000 / project.tempoBpm);
  const chunks: number[][] = [trk([
    { tick: 0, order: 0, bytes: meta(0x03, txt(project.title)) },
    { tick: 0, order: 1, bytes: meta(0x51, [(mpq >> 16) & 255, (mpq >> 8) & 255, mpq & 255]) },
    { tick: 0, order: 2, bytes: meta(0x58, [4, 2, 24, 8]) },
  ], end)];
  project.tracks.forEach((t, i) => {
    let ch = i % 15;
    if (ch >= 9) ch += 1;
    const evs: Ev[] = [{ tick: 0, order: 0, bytes: meta(0x03, txt(t.name)) }];
    for (const n of project.notes) {
      if (n.trackId !== t.id) continue;
      const key = Math.max(0, Math.min(127, Math.round(n.pitch + curveAt(n.pitchCurve, 0))));
      const vel = Math.max(1, Math.min(127, Math.round(n.velocity * t.gain * 127)));
      evs.push({ tick: n.startTick, order: 3, bytes: [0x90 | ch, key, vel] });
      evs.push({ tick: n.startTick + n.durationTicks, order: 2, bytes: [0x80 | ch, key, 0] });
    }
    chunks.push(trk(evs, end));
  });
  if (opts.withDrums && plan.drums.length) {
    const evs: Ev[] = [{ tick: 0, order: 0, bytes: meta(0x03, txt('鼓')) }];
    for (const d of plan.drums) {
      if (d.at >= end) continue;
      const key = GM_DRUMS[d.voice] ?? 38;
      const vel = Math.max(1, Math.min(127, Math.round(d.vel * Math.min(1, d.gain * 1.6) * 127)));
      evs.push({ tick: d.at, order: 3, bytes: [0x99, key, vel] });
      evs.push({ tick: Math.min(end, d.at + 120), order: 2, bytes: [0x89, key, 0] });
    }
    chunks.push(trk(evs, end));
  }
  const header = [...txt('MThd'), ...u32(6), ...u16(1), ...u16(chunks.length), ...u16(960)];
  return { bytes: new Uint8Array([...header, ...chunks.flat()]), notes: info };
}

// ── backup ────────────────────────────────────────────────────────────────

export const BACKUP_FORMAT = 'claude.wild-composer.collage-backup';
export const BACKUP_VERSION = 1;
export const BACKUP_MAX_BYTES = 40 * 1024 * 1024;
export const BACKUP_MAX_NOTES = 200_000;

export interface Backup {
  format: typeof BACKUP_FORMAT;
  version: typeof BACKUP_VERSION;
  savedAt: string;
  app: string;
  song: Song;
  /** Earlier versions of this song (optional). */
  versions?: Array<{ savedAt: number; label: string; song: Song }>;
}

export function makeBackup(song: Song, versions: Backup['versions'] = []): string {
  const b: Backup = { format: BACKUP_FORMAT, version: BACKUP_VERSION, savedAt: new Date().toISOString(), app: 'WILD COMPOSER 04 MUSIC COLLAGE (claude)', song, versions };
  return JSON.stringify(b);
}

export interface BackupRead { ok: boolean; song?: Song; versions?: Backup['versions']; errors: string[] }

function checkSong(s: unknown, where: string): { song?: Song; errors: string[] } {
  if (!s || typeof s !== 'object') return { errors: [`${where}不是一首作品`] };
  const song = s as Song;
  if (song.format !== SONG_FORMAT) return { errors: [`${where}的格式不對`] };
  if (song.schema !== SONG_SCHEMA) return { errors: [`${where}是第 ${String(song.schema)} 版，這個版本只能讀第 ${SONG_SCHEMA} 版；原檔不會被改，請保留它`] };
  for (const k of ['sections', 'lanes', 'clips', 'transitions', 'blocks'] as const) if (!Array.isArray(song[k])) return { errors: [`${where}缺少 ${k}`] };
  let total = 0;
  for (const b of song.blocks) {
    const r = parseWild(b.snapshot);
    if (!r.ok) return { errors: [`素材「${String(b.name)}」不是合法的 WMF：${r.errors.slice(0, 2).join('；')}`] };
    total += b.snapshot.notes.length;
    if (b.lengthTicks !== b.snapshot.lengthTicks || b.tempoBpm !== b.snapshot.tempoBpm) return { errors: [`素材「${b.name}」的長度或速度和內容不一致`] };
  }
  if (total > BACKUP_MAX_NOTES) return { errors: [`音符太多（${total}），上限 ${BACKUP_MAX_NOTES}`] };
  const errs = validateSong(song);
  if (errs.length) return { errors: errs.slice(0, 6) };
  return { song, errors: [] };
}

export function readBackup(text: string): BackupRead {
  if (new TextEncoder().encode(text).length > BACKUP_MAX_BYTES) return { ok: false, errors: ['檔案太大（上限 40 MB）'] };
  let data: unknown;
  try { data = JSON.parse(text); } catch { return { ok: false, errors: ['這不是有效的 JSON，檔案可能已損毀'] }; }
  const d = data as Partial<Backup>;
  if (!d || typeof d !== 'object' || d.format !== BACKUP_FORMAT) return { ok: false, errors: ['這不是 04 的完整備份檔'] };
  if (d.version !== BACKUP_VERSION) return { ok: false, errors: [`備份是第 ${String(d.version)} 版，這個版本只能讀第 ${BACKUP_VERSION} 版`] };
  const main = checkSong(d.song, '作品');
  if (!main.song) return { ok: false, errors: main.errors };
  const versions: NonNullable<Backup['versions']> = [];
  for (const v of d.versions ?? []) {
    const r = checkSong(v?.song, '舊版本');
    if (!r.song) return { ok: false, errors: r.errors };
    versions.push({ savedAt: Number(v.savedAt) || 0, label: String(v.label ?? '').slice(0, 80), song: r.song });
  }
  return { ok: true, song: main.song, versions, errors: [] };
}

export const roleName = (r: keyof typeof ROLE_NAMES) => ROLE_NAMES[r];
