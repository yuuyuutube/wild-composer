/**
 * Everything a finished piece can leave as. All eight files are made from the stored notes; when an arrangement has no
 * plain statement of a tune (or of the band), the same choices are played once more without the arrangement.
 * File names follow 01–05: .wild.json (WMF), .wild-rhythm.json (WRF), .collage.json (04).
 */
import { ticksToSec } from '@core/domain/music';
import { newId } from '@core/domain/ids';
import type { DrumVoice } from '@core/domain/grooves';
import type { Project } from '@core/domain/types';
import { encodeWav } from '@core/storage/wav';
import { exportWild, parseWild } from '@core/storage/wmf';
import { serializeWrf, validateWrf, type WrfDoc } from '@core/storage/wrf';
import { SOUND_ROLE } from '@core/storage/wrfBridge';
import { EXPORT_RATE, renderPlan } from '@song/audio/player';
import { makeBackup } from '@song/model/io';
import { materialize } from '@song/model/materialize';
import type { Song } from '@song/model/types';
import { SCENE_NAMES, matOf } from '../music/lib';
import { patchName, patchOf } from '../music/patches';
import { basic } from '../music/render';
import { LANES, drumsToWrf, sectionProject } from '../music/song';
import { BAR, BEAT, mod, type Chord, type Key } from '../music/theory';
import { STEPS, type FormDef, type H, type LaneId, type N, type SceneId, type SecDef, type SectionMusic, type Step } from '../music/types';
import { ENGINE, barsOf, choiceOf, metaOf, songOf, type Deck, type Kept, type Piece } from '../state/piece';
import { coverSvg } from './cover';

export interface ExportFile { name: string; mime: string; bytes?: Uint8Array; text?: string }
export interface TextFile extends ExportFile { text: string }
export interface WavFile extends ExportFile { bytes: Uint8Array; seconds: number; peak: number }
export interface WavOpts { onProgress?: (f: number) => void; signal?: AbortSignal }

/** Our own notes about where a file came from; other tools keep it and ignore it. */
export const LITE_EXT = 'claude.wild-composer.lite';
const JSON_MIME = 'application/json';
export const titleOf = (p: Pick<Piece, 'title'>) => p.title.trim() || '未命名';

/** A name every system can save: no separators, control characters, leading dots or endless titles. */
export function fileName(title: string, part: string, ext: string): string {
  // eslint-disable-next-line no-control-regex
  const t = title.normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ').replace(/\s+/g, ' ').replace(/^[.\s]+|[.\s]+$/g, '');
  return `${[...t].slice(0, 60).join('').trim() || '未命名'}${part ? `・${part}` : ''}${ext}`;
}

export type Finished = Piece & { music: SectionMusic[] };
function finished(p: Piece): Finished {
  if (!p.music?.length) throw new Error('作品還沒有完成，選完六個步驟才能匯出');
  return p as Finished;
}

// ── finding the plain material inside the arrangement ──────────────────────

/** The arrangement's plan, only if it really is the one these notes were made from. */
function plan(p: Finished): SecDef[] {
  try { const s = (matOf(p.scene, 'form', p.picks.form!) as FormDef).secs; return s.every((d, i) => d.name === p.music[i]?.name) ? s : []; } catch { return []; }
}
const again = (p: Piece, on: 'A' | 'B', lead: 'A' | 'B' | '-'): SectionMusic | null => { try { return basic(choiceOf(p), on, lead); } catch { return null; } };
const notesOf = (s: SectionMusic | undefined, lane: LaneId) => s?.parts.find((x) => x.lane === lane)?.notes.length ?? 0;

/** Where a tune is said plainly: its section and the player who has it. `at` is null when it had to be played once more. */
export function statement(piece: Piece, which: 'A' | 'B'): { section: SectionMusic; lane: 'lead' | 'second'; at: number | null } {
  const p = finished(piece), defs = plan(p);
  const lane = (d: SecDef) => (d.by === 'second' ? 'second' : 'lead') as 'lead' | 'second';
  for (const ok of [(d: SecDef) => d.lead === which && lane(d) === 'lead' && !d.oct, (d: SecDef) => d.lead === which && !d.oct, (d: SecDef) => d.lead === `${which}2` && !d.oct]) {
    const i = defs.findIndex((d, k) => ok(d) && notesOf(p.music[k], lane(d)) > 0);
    if (i >= 0) return { section: p.music[i], lane: lane(defs[i]), at: i };
  }
  const s = again(p, which, which);
  if (s && notesOf(s, 'lead')) return { section: s, lane: 'lead', at: null };
  const i = p.music.findIndex((x) => notesOf(x, 'lead') > 0);
  if (i < 0) throw new Error('這首作品沒有主旋律');
  return { section: p.music[i], lane: 'lead', at: i };
}
const BAND: LaneId[] = ['chords', 'chords2', 'chords3', 'bass'];
/** The full band under the first and the second melody, one after the other. */
export function band(piece: Piece): SectionMusic {
  const p = finished(piece), defs = plan(p), full = (d: SecDef | undefined, on: 'A' | 'B') => d?.on === on && d.chords === 'full' && d.bass === 'full';
  const get = (on: 'A' | 'B', i: number) => (i >= 0 ? p.music[i] : again(p, on, '-')) ?? p.music.find((s) => notesOf(s, 'chords') && notesOf(s, 'bass')) ?? p.music[0];
  const pair = defs.findIndex((d, i) => full(d, 'A') && full(defs[i + 1], 'B'));
  const a = get('A', pair >= 0 ? pair : defs.findIndex((d) => full(d, 'A'))), b = get('B', pair >= 0 ? pair + 1 : defs.findIndex((d) => full(d, 'B')));
  const off = barsOf(a) * BAR;
  return {
    name: '和聲', gain: 1, drums: [], chords: [...a.chords, ...b.chords.map((c) => ({ ...c, start: c.start + off }))],
    parts: BAND.flatMap((lane) => { const x = a.parts.find((q) => q.lane === lane), y = b.parts.find((q) => q.lane === lane), z = x ?? y; return z ? [{ ...z, notes: [...(x?.notes ?? []), ...(y?.notes ?? []).map((n) => ({ ...n, t: n.t + off }))] }] : []; }),
  };
}
/** Four bars of the groove as chosen: every drum, no fill, no cymbal left over from the section before. */
export function groove(piece: Piece): H[] {
  const p = finished(piece), defs = plan(p);
  const i = defs.findIndex((d, k) => d.drums === 'full' && !d.fill && !defs[k - 1]?.fill && p.music[k].drums.length > 0);
  if (i >= 0) return p.music[i].drums;
  return again(p, 'A', '-')?.drums ?? p.music.reduce((m, s) => (s.drums.length > m.drums.length ? s : m)).drums;
}

// ── exchange files ────────────────────────────────────────────────────────

const origin = (p: Piece, part: string) => ({ from: 'CLAUDE LITE', engine: p.engine, pieceId: p.id, part, scene: p.scene, picks: { ...p.picks } });
function wmf(p: Finished, s: SectionMusic, part: string, id: string, lanes: LaneId[], bars: number): TextFile {
  const title = `${titleOf(p)}・${part}`.slice(0, 200);
  const j: Project = sectionProject(s, metaOf(p, p.music), { bars, id: `${p.id}-${id}`.slice(0, 160), title, lanes });
  const text = exportWild({ ...j, extensions: { ...j.extensions, [LITE_EXT]: origin(p, id) } }), chk = parseWild(text);
  if (!chk.ok) throw new Error(`${part}檔案沒有通過檢查：${chk.errors.slice(0, 2).join('；')}`);
  return { name: fileName(titleOf(p), part, '.wild.json'), mime: JSON_MIME, text };
}
function melody(piece: Piece, which: 'A' | 'B', part: string, id: string): TextFile {
  const p = finished(piece), s = statement(p, which);
  return wmf(p, s.section, part, id, [s.lane], barsOf(s.section));
}
/** Four bars of the first melody alone, in its own sound. For 01 and 05. */
export const exportMelody = (p: Piece) => melody(p, 'A', '主旋律', 'melody');
export const exportSecond = (p: Piece) => melody(p, 'B', '第二段旋律', 'second');
/** Eight bars of chords and bass with 02's own regions, so 02 opens them as chords and not only as notes. */
export function exportHarmony(piece: Piece): TextFile { const p = finished(piece), s = band(p); return wmf(p, s, '和聲', 'harmony', BAND, barsOf(s)); }
export function rhythmDoc(piece: Piece): WrfDoc {
  const p = finished(piece);
  return { ...drumsToWrf(groove(p), 4, p.bpm, `${p.id}-rhythm`, `${titleOf(p)}・節奏`), extensions: { [LITE_EXT]: origin(p, 'rhythm') } };
}
export function exportRhythm(p: Piece): TextFile {
  const d = rhythmDoc(p), chk = validateWrf(d);
  if (!chk.ok) throw new Error(`節奏檔案沒有通過檢查：${chk.errors.slice(0, 2).join('；')}`);
  return { name: fileName(titleOf(p), '節奏', '.wild-rhythm.json'), mime: JSON_MIME, text: serializeWrf(d) };
}
/** The whole arrangement as a 04 song: the same object LITE plays and renders. */
export function projectSong(piece: Piece): Song {
  const p = finished(piece);
  return { ...songOf(p, p.music), createdAt: p.createdAt, updatedAt: p.updatedAt, extensions: { [LITE_EXT]: origin(p, 'project') } };
}
export const exportCollage = (p: Piece): TextFile => ({ name: fileName(titleOf(p), '04 專案', '.collage.json'), mime: JSON_MIME, text: makeBackup(projectSong(p)) });
export const exportCover = (p: Piece): TextFile => ({ name: fileName(titleOf(p), '封面', '.svg'), mime: 'image/svg+xml', text: coverSvg(finished(p)) });

// ── sound ─────────────────────────────────────────────────────────────────

export const aborted = (e: unknown) => (e as Error | undefined)?.name === 'AbortError';
const stopError = () => new DOMException('已取消', 'AbortError');
/** Any 04 song to a 16-bit stereo file at 44.1 kHz, exactly as mixed, with its natural tail. Browser only. */
export async function wavOf(song: Song, name: string, o: WavOpts = {}): Promise<WavFile> {
  if (o.signal?.aborted) throw stopError();
  let quit: () => void = () => {};
  const cancel = new Promise<never>((_, no) => { quit = () => no(stopError()); o.signal?.addEventListener('abort', quit, { once: true }); });
  cancel.catch(() => undefined);
  try {
    // an error thrown from the progress call leaves the offline context suspended, so a cancelled render stops working
    const buf = await Promise.race([renderPlan(materialize(song, { forExport: true }), { sampleRate: EXPORT_RATE, onProgress: (f) => { if (o.signal?.aborted) throw stopError(); o.onProgress?.(f); } }), cancel]);
    const ch = [buf.getChannelData(0), buf.getChannelData(1)];
    let peak = 0; for (const c of ch) for (let i = 0; i < c.length; i++) { const v = Math.abs(c[i]); if (v > peak) peak = v; else if (v !== v) throw new Error('聲音資料有錯，沒有輸出'); }
    return { name, mime: 'audio/wav', bytes: encodeWav(ch, buf.sampleRate), seconds: buf.length / buf.sampleRate, peak };
  } finally { o.signal?.removeEventListener('abort', quit); }
}
export const exportWav = async (p: Piece, o: WavOpts = {}): Promise<WavFile> => wavOf(projectSong(p), fileName(titleOf(p), '', '.wav'), o);
/** Music length without the tail, for the interface. */
export const secondsOf = (p: Piece) => ticksToSec(finished(p).music.reduce((m, s) => m + barsOf(s) * BAR, 0), p.bpm);


// ── what to know before opening it elsewhere ───────────────────────────────

const outside = (k: Key, c: Chord) => c.ints.map((i) => mod(c.root + i)).filter((pc) => !k.scale.some((s) => mod(k.root + s) === pc));
export function notices(piece: Piece): string[] {
  const p = finished(piece), out: string[] = [], k = p.key, minor = k.scale.includes(3) && !k.scale.includes(11), lead = mod(k.root + 11);
  const chords = [...new Map(p.music.flatMap((s) => s.chords).map((c) => [c.sym, c])).values()];
  const list = (cs: Chord[]) => `${cs.slice(0, 5).map((c) => c.sym).join('、')}${cs.length > 5 ? ' 等' : ''}`;
  const raised = minor ? chords.filter((c) => c.ints.some((i) => mod(c.root + i) === lead)) : [];
  const borrowed = chords.filter((c) => outside(k, c).some((pc) => !minor || pc !== lead));
  if (raised.length) out.push(`${list(raised)} 用了升高的第七音。音符照原樣存成調外音，不會被改回音階裡。`);
  if (borrowed.length) out.push(`${list(borrowed)} 有這個調以外的音。檔案裡保留實際的音；在 01 開著音階吸附時，新畫的音不會自動用到它們。`);
  let swing = false;
  try { swing = choiceOf(p).comp.feel === 'swing'; } catch { swing = p.music.flatMap((s) => s.parts.filter((x) => x.role !== 'melody').flatMap((x) => x.notes)).some((n) => n.t % BEAT === 640); }
  if (swing) out.push('長短拍已經寫進每個音的時間。在其他工具不要再加搖擺，否則會加兩次。');
  const sounds = [...new Set(p.music.flatMap((s) => s.parts.map((x) => x.patch)))].map(patchName);
  out.push(`音色是合成的，不是樂器錄音，設定都存在檔案裡：${sounds.join('、')}。`);
  if (p.music.some((s) => s.parts.some((x) => x.lane === 'chords2' || x.lane === 'chords3'))) out.push('和聲檔有兩層以上的伴奏。在 02 改和弦時只會改第一層和低音，其他層要自己調整或關掉。');
  out.push('旋律檔與和聲檔不含鼓、左右位置和段落音量；這些在 04 專案裡。');
  if (p.music.some((s) => s.fade)) out.push('結尾的淡出只在音檔和 04 專案裡。');
  return out;
}

// ── backup ────────────────────────────────────────────────────────────────

export const BACKUP_FORMAT = 'claude-lite.backup';
export const BACKUP_VERSION = 1;
export const MAX_BACKUP_BYTES = 25 * 1024 * 1024;
const MAX_PIECES = 500, MAX_EVENTS = 400_000;
export interface LiteBackup { format: typeof BACKUP_FORMAT; version: typeof BACKUP_VERSION; savedAt: string; app: string; engine: string; pieces: Piece[] }

/** One piece or the whole shelf; unfinished pieces are welcome. */
export function exportBackup(ps: Piece | Piece[]): TextFile {
  const pieces = Array.isArray(ps) ? ps : [ps];
  const b: LiteBackup = { format: BACKUP_FORMAT, version: BACKUP_VERSION, savedAt: new Date().toISOString(), app: 'WILD COMPOSER CLAUDE LITE', engine: ENGINE, pieces };
  return { name: fileName(pieces.length === 1 ? titleOf(pieces[0]) : '全部作品', '備份', '.claude-lite.json'), mime: JSON_MIME, text: JSON.stringify(b) };
}

export type BackupResult = { ok: true; pieces: Piece[]; warnings: string[] } | { ok: false; error: string };
class Bad extends Error {}
type Obj = Record<string, unknown>;
const bad = (m: string): never => { throw new Bad(m); };
const obj = (x: unknown, w: string): Obj => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Obj) : bad(`${w}的內容不對`));
const arr = (x: unknown, w: string, max: number): unknown[] => (Array.isArray(x) ? (x.length <= max ? x : bad(`${w}太多（${x.length}，上限 ${max}）`)) : bad(`${w}的內容不對`));
const num = (x: unknown, lo: number, hi: number, w: string): number => (typeof x === 'number' && Number.isFinite(x) && x >= lo && x <= hi ? x : bad(`${w}的數值不對`));
const int = (x: unknown, lo: number, hi: number, w: string): number => (Number.isInteger(num(x, lo, hi, w)) ? (x as number) : bad(`${w}的數值不對`));
const str = (x: unknown, max: number, w: string): string => (typeof x === 'string' && x.length <= max ? x : bad(`${w}的文字不對`));
const ident = (x: unknown, w: string): string => (typeof x === 'string' && /^[\w.-]{1,120}$/.test(x) ? x : bad(`${w}的代號不對`));
const strs = (x: unknown, w: string) => arr(x, w, 200).map((s) => ident(s, w));
const ROLES_OF: Record<string, true> = { melody: true, response: true, harmony: true, bass: true };

/** Every value is checked and copied by name, so nothing unexpected in a file reaches the shelf. */
function readSection(x: unknown, w: string, count: { n: number }): SectionMusic {
  const s = obj(x, w);
  const chords = arr(s.chords, `${w}的和弦`, 64).map((y): Chord => { const c = obj(y, `${w}的和弦`); return { sym: str(c.sym, 24, `${w}的和弦`), root: int(c.root, 0, 11, `${w}的和弦`), bass: int(c.bass, 0, 11, `${w}的和弦`), ints: arr(c.ints, `${w}的和弦`, 12).map((i) => int(i, 0, 36, `${w}的和弦`)), start: num(c.start, 0, 16 * BAR, `${w}的和弦`), dur: num(c.dur, 1, 16 * BAR, `${w}的和弦`) }; });
  if (!chords.length) bad(`${w}沒有和弦`);
  const end = barsOf({ chords } as SectionMusic) * BAR;
  const notes = (y: unknown, q: string): N[] => arr(y, q, 5000).map((z) => {
    const n = obj(z, q); count.n++;
    const t = int(n.t, 0, end - 1, q), d = num(n.d, 0, end, q); if (t + d > end + 1) bad(`${q}超出段落長度`);
    const o: N = { t, d, p: num(n.p, 0, 127, q), v: num(n.v, 0, 2, q) };
    if (n.c !== undefined) o.c = arr(n.c, q, 256).map((c) => { const a = arr(c, q, 2); return [int(a[0], 0, end, q), num(a[1], -48, 48, q)]; });
    return o;
  });
  const lanes = new Set<string>();
  const parts = arr(s.parts, `${w}的聲部`, 8).map((y) => {
    const q = obj(y, `${w}的聲部`), lane = str(q.lane, 20, `${w}的聲部`), patch = ident(q.patch, `${w}的音色`), role = str(q.role, 20, `${w}的聲部`);
    if (lane === 'drums' || lanes.has(lane) || !LANES.some((l) => l.id === lane) || !Object.hasOwn(ROLES_OF, role)) bad(`${w}有不認得的聲部「${lane}」`);
    lanes.add(lane);
    try { patchOf(patch); } catch { bad(`${w}用到這個版本沒有的音色「${patch}」`); }
    return { notes: notes(q.notes, `${w}的音符`), patch, gain: num(q.gain, 0, 2, `${w}的音量`), pan: num(q.pan, -1, 1, `${w}的左右位置`), name: str(q.name, 60, `${w}的聲部`), role: role as SectionMusic['parts'][number]['role'], lane: lane as LaneId };
  });
  const drums = arr(s.drums, `${w}的鼓點`, 5000).map((y): H => { const h = obj(y, `${w}的鼓點`), v = str(h.s, 24, `${w}的鼓點`); count.n++; if (!Object.hasOwn(SOUND_ROLE, v)) bad(`${w}有不認得的鼓聲「${v}」`); return { t: num(h.t, 0, end, `${w}的鼓點`), s: v as DrumVoice, v: num(h.v, 0, 2, `${w}的鼓點`) }; });
  if (count.n > MAX_EVENTS) bad(`音符太多，上限 ${MAX_EVENTS}`);
  return { name: str(s.name, 60, w), chords, parts, drums, gain: num(s.gain, 0, 4, `${w}的音量`), ...(s.fade === undefined ? {} : { fade: num(s.fade, 0, 64, `${w}的淡出`) }) };
}
function readDeck(x: unknown, w: string, count: { n: number }): Deck {
  const d = obj(x, w);
  return { order: strs(d.order, w), at: int(d.at, 0, 1000, w), shown: strs(d.shown, w), seen: strs(d.seen, w), draws: int(d.draws, 0, 1e6, w), kept: arr(d.kept, `${w}的保留卡片`, 24).map((y): Kept => { const k = obj(y, `${w}的保留卡片`); return { id: ident(k.id, `${w}的保留卡片`), bpm: num(k.bpm, 20, 400, `${w}的速度`), music: arr(k.music, `${w}的保留卡片`, 16).map((m, i) => readSection(m, `${w}的保留卡片第 ${i + 1} 段`, count)) }; }) };
}
const STEP_NAMES: Record<Step, string> = { comp: '伴奏', rhythm: '節奏', melody: '主旋律', second: '第二段旋律', form: '整首安排', ending: '結尾' };
function readPiece(x: unknown, w: string, count: { n: number }, warn: Set<string>): Piece {
  const p = obj(x, w);
  if (p.format !== 'claude-lite.piece') bad(`${w}不是 LITE 作品`);
  if (p.schema !== 2) bad(`${w}是第 ${String(p.schema).slice(0, 12)} 版格式，這裡只能讀第 2 版`);
  const scene = str(p.scene, 20, `${w}的場景`) as SceneId;
  if (!Object.hasOwn(SCENE_NAMES, scene)) bad(`${w}的場景「${scene}」這個版本沒有`);
  const k = obj(p.key, `${w}的調`), scale = arr(k.scale, `${w}的調`, 12).map((i) => int(i, 0, 11, `${w}的調`));
  if (!scale.includes(0) || new Set(scale).size !== scale.length) bad(`${w}的調不對`);
  const pk = obj(p.picks, `${w}的選擇`), dk = obj(p.decks, `${w}的卡片`), picks: Piece['picks'] = {}, decks: Piece['decks'] = {};
  for (const s of STEPS) {
    if (pk[s] !== undefined) { const id = (picks[s] = ident(pk[s], `${w}的${STEP_NAMES[s]}`)); try { matOf(scene, s, id); } catch { warn.add(`有些素材這個版本已經沒有。作品照原本的音符播放，修改${STEP_NAMES[s]}時要重新選。`); } }
    if (dk[s] !== undefined) decks[s] = readDeck(dk[s], `${w}的${STEP_NAMES[s]}卡片`, count);
  }
  const all = STEPS.every((s) => picks[s]), music = p.music === null ? null : arr(p.music, `${w}的段落`, 8).map((s, i) => readSection(s, `${w}第 ${i + 1} 段`, count));
  if (all !== !!music || (music && music.length !== 8)) bad(`${w}缺少音符或選擇，不完整`);
  const f = p.from === undefined ? null : obj(p.from, `${w}的來源`);
  return {
    format: 'claude-lite.piece', schema: 2, engine: ident(p.engine, `${w}的版本`), id: ident(p.id, w), title: str(p.title, 400, `${w}的名稱`), createdAt: num(p.createdAt, 0, 8.64e15, `${w}的日期`), updatedAt: num(p.updatedAt, 0, 8.64e15, `${w}的日期`),
    scene, shift: int(p.shift, -12, 12, `${w}的調`), seed: int(p.seed, 0, 0xffffffff, `${w}的種子`), bpm: num(p.bpm, 20, 400, `${w}的速度`), key: { root: int(k.root, 0, 11, `${w}的調`), scale }, picks, decks, music,
    ...(f ? { from: { id: ident(f.id, `${w}的來源`), title: str(f.title, 400, `${w}的來源`) } } : {}),
  };
}

/**
 * Reads a LITE backup. Pieces come back with new ids, so nothing on the shelf can be overwritten and the same file may be
 * opened twice. One bad piece refuses the whole file: a half-read shelf would look like a full one.
 */
export function readLiteBackup(text: string): BackupResult {
  const no = (error: string): BackupResult => ({ ok: false, error });
  if (text.length > MAX_BACKUP_BYTES || new TextEncoder().encode(text).length > MAX_BACKUP_BYTES) return no('檔案太大，上限 25 MB。');
  let d: Obj;
  try { d = JSON.parse(text) as Obj; } catch { return no('檔案打不開，內容可能不完整。'); }
  const f = d && typeof d === 'object' ? d.format : undefined;
  if (f !== BACKUP_FORMAT) {
    if (f === 'wild-music' || f === 'wild-rhythm') return no('這是給 01–05 用的交換檔，不是 LITE 備份。');
    if (typeof f === 'string' && f.startsWith('claude.wild-composer.collage')) return no('這是 04 的專案，請在 04 開啟。');
    return no('這不是 LITE 的備份檔。');
  }
  if (d.version !== BACKUP_VERSION) return no(`備份是第 ${String(d.version).slice(0, 12)} 版，這裡只能讀第 ${BACKUP_VERSION} 版。檔案沒有被更改，請保留。`);
  try {
    const list = arr(d.pieces, '作品', MAX_PIECES), count = { n: 0 }, warn = new Set<string>();
    if (!list.length) return no('備份裡沒有作品。');
    const got = list.map((x, i) => readPiece(x, list.length > 1 ? `第 ${i + 1} 首` : '作品', count, warn));
    const ids = new Map(got.map((p) => [p.id, newId('lite')]));
    if (ids.size !== got.length) return no('備份裡有兩首作品的代號相同，檔案可能被改過。');
    const pieces = got.map((p) => ({ ...p, id: ids.get(p.id)!, ...(p.from ? { from: { ...p.from, id: ids.get(p.from.id) ?? p.from.id } } : {}) }));
    return { ok: true, pieces, warnings: [...warn] };
  } catch (e) { if (e instanceof Bad) return no(`${e.message}。沒有匯入任何作品。`); throw e; }
}
