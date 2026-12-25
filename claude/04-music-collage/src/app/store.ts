/**
 * The collage studio's state: one song, the block library, Undo/Redo, the selection,
 * candidates (things to listen to before they change anything), the transport and
 * persistence. Studio and Wizard both work on THIS object — there is no second copy.
 *
 * Every change is a new immutable Song pushed through `commit`, so Undo is exact and a
 * candidate is simply "the song as it would be". Candidates remember the revision they
 * were made from; if the song changed meanwhile they are marked stale and must be
 * remade before they can be accepted.
 */
import { useEffect, useState } from 'preact/hooks';
import { engine } from '@core/audio/engine';
import { newId } from '@core/domain/ids';
import type { Project } from '@core/domain/types';
import { parseWild, exportWild, safeFileName } from '@core/storage/wmf';
import { encodeWav } from '@core/storage/wav';
import { backingOf } from '@core/harmony/backings';
import { harmonyOf } from '@core/harmony/model';
import { putHandoff, toolUrl, takeHandoff, handoffFromHash, clearHandoffHash } from '@core/storage/handoff';
import { returnInfoOf, withReturnInfo, type CollageReturn } from '@core/storage/collageReturn';
import { parseWrf, serializeWrf } from '@core/storage/wrf';
import { wrfFromGroove } from '@core/storage/wrfBridge';
import type { Handoff } from '@core/storage/handoff';
import { BAR, BEAT, GROOVE_PART, MAX_TO_01, type Block, type Clip, type Role, type Song, type TransitionKind } from '../model/types';
import {
  addLane, addSection, blockOf, clipById, copyClipsTo, deleteClips, deleteSection, duplicateSection, layout, moveClips, moveSection,
  newSong, placeBlock, removeLane, renameSection, repeatClips, resizeSection, secondsScale, setClipGain, setClipScale, clampScale, setErased, setLane, setSectionGain, setTempo,
  setTransition, sliceClips, songLength, spanOf, splitSection, swapBlock, transitionAfter, trimClip, validateSong, withBlock, pruneBlocks,
  type ExtendMode,
} from '../model/song';
import { blockFromGroove, blockFromProject, blockFromRhythm, turnsOf } from '../model/blocks';
import { materialize, windowPlan, type RenderPlan } from '../model/materialize';
import { planSeconds, player, renderPlan } from '../audio/player';
import { referenceProject, REF_NAMES } from '../model/reference';
import { buildLayout, LAYOUTS } from '../model/templates';
import { applySculpt, rangeOf, SCULPTS, toggleCell } from '../model/sculpt';
import { canGrow, GROW_LOCKS, growCandidates, partnerParts, type GrowLock, type GrowOp, type Partner } from '../model/grow';
import { BRIDGE_HINTS, BRIDGE_STYLES, withBridge } from '../model/bridge';
import { applyBlueprint, blueprintBars, BP_FORMAT, fromMarks, fromSong, newBlueprint, readBlueprint, writeBlueprint, type Blueprint, type BpMark } from '../model/blueprint';
import { COLLAGE_EXT, exportCollageMidi, exportWmf, makeBackup, readBackup } from '../model/io';
import * as db from './db';
import { WIZ_EXT, wizOf, type Entry, type WizState } from '../wizard/flow';

export type Tone = 'info' | 'warn' | 'error';
export interface Notice { id: number; text: string; kind: Tone }

export interface AskOption { id: string; label: string; hint?: string; primary?: boolean; danger?: boolean }
export interface AskReq { title: string; body?: string; options: AskOption[]; resolve: (id: string | null) => void }

export interface CandOption {
  id: string;
  label: string;
  note?: string;
  /** The song as it would be with this option. */
  song: Song;
  /** A derived block this option would add to the library. */
  block?: Block | null;
}
export type CandKind = 'grow' | 'sculpt' | 'layout' | 'transition' | 'return' | 'arrange' | 'map';
export interface Candidate {
  kind: CandKind;
  title: string;
  options: CandOption[];
  index: number;
  /** The song revision the options were made from. */
  baseRev: number;
  /** What to audition (song ticks of the CANDIDATE song); null = the whole song. */
  range: { a: number; b: number } | null;
  /** A = the song as it is, B = the chosen option. */
  listen: 'A' | 'B';
  /** Remake the options from the current song (for stale candidates and 「再來一組」). */
  remake?: (seed: number) => Candidate | null;
  seed: number;
  /** Called after the option was committed (e.g. to save a derived block). */
  after?: (opt: CandOption) => void;
}

export type Selection = { sectionId: string | null; clipIds: string[] };
export type View = 'studio' | 'wizard';
export type PlayScope = 'song' | 'section' | 'selection';

const HISTORY_LIMIT = 120;
const SAVE_DELAY = 700;
export const MAX_SONG_BARS = 200;

function planCache() {
  const m = new WeakMap<Song, RenderPlan>();
  return (s: Song) => {
    let p = m.get(s);
    if (!p) { p = materialize(s); m.set(s, p); }
    return p;
  };
}

export class Collage {
  song: Song = newSong();
  key = newId('song');
  ready = false;
  saveState: 'idle' | 'saving' | 'saved' | 'error' = 'idle';
  saveError = '';
  library: Block[] = [];
  siblings: db.SiblingWork[] = [];
  songs: Array<Omit<db.SongRecord, 'song'>> = [];
  settings: db.Settings = db.loadSettings();
  sel: Selection = { sectionId: null, clipIds: [] };
  view: View = 'studio';
  candidate: Candidate | null = null;
  notice: Notice | null = null;
  askReq: AskReq | null = null;
  rev = 0;
  playing = false;
  playMode: 'song' | 'preview' = 'song';
  loopOn = false;
  scope: PlayScope = 'song';
  cursor = 0;
  audio: 'off' | 'running' | 'suspended' | 'error' = 'off';
  /** What is being auditioned in preview mode (a block id, 'cand', 'seam:<id>' …). */
  auditioning: string | null = null;
  busy: string | null = null;
  /** Sculpt brush on the timeline. */
  sculptMode = false;
  /** GROW locks (P1): kept by every variation and 育種 child until turned off. */
  growLocks: GrowLock[] = [];
  /** The family shown in the 家族樹 dialog. */
  treeFor: Block | null = null;
  /** 構圖觀察簿 (P2): the personal layout collection, the dialog, the card being edited. */
  blueprints: Blueprint[] = [];
  bpOpen = false;
  bpView: 'list' | 'observe' | 'edit' = 'list';
  bpDraft: Blueprint | null = null;
  /** Seeds chosen in the 構圖 tool (A, A′, A″) for 「用它排我的素材」. */
  bpSeeds: string[] = [];
  snap = true;
  zoom = 1;

  private past: Array<{ s: Song; label: string }> = [];
  private future: Array<{ s: Song; label: string }> = [];
  private subs = new Set<() => void>();
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private noticeTimer: ReturnType<typeof setTimeout> | null = null;
  readonly plan = planCache();

  constructor() {
    player.portable = !!this.settings.portable;
    player.onTransport = (t) => {
      this.playing = t.playing;
      this.playMode = t.mode;
      if (!t.playing) { this.auditioning = null; if (player.endedAt !== null) this.cursor = 0; }
      this.emit();
    };
    engine.onStatus = (st) => { this.audio = st === 'off' ? 'off' : st; this.emit(); };
  }

  // ── subscription ──
  subscribe(fn: () => void) { this.subs.add(fn); return () => { this.subs.delete(fn); }; }
  emit() { for (const f of this.subs) f(); }

  say(text: string, kind: Tone = 'info', ms = 4200) {
    this.notice = { id: Date.now() + Math.random(), text, kind };
    if (this.noticeTimer) clearTimeout(this.noticeTimer);
    this.noticeTimer = setTimeout(() => { this.notice = null; this.emit(); }, ms);
    this.emit();
  }

  ask(title: string, options: AskOption[], body?: string): Promise<string | null> {
    return new Promise((resolve) => {
      this.askReq?.resolve(null);
      this.askReq = { title, body, options, resolve: (id) => { this.askReq = null; this.emit(); resolve(id); } };
      this.emit();
    });
  }

  // ── history ──
  get canUndo() { return this.past.length > 0; }
  get canRedo() { return this.future.length > 0; }
  get undoLabel() { return this.past[this.past.length - 1]?.label; }
  get redoLabel() { return this.future[this.future.length - 1]?.label; }

  commit(next: Song, label: string) {
    if (next === this.song) return;
    const errs = validateSong(next);
    if (errs.length) { this.say(`這個動作會讓作品出錯，已取消：${errs[0]}`, 'error', 6000); return; }
    this.past.push({ s: this.song, label });
    if (this.past.length > HISTORY_LIMIT) this.past.shift();
    this.future = [];
    this.setSong(next);
  }

  private setSong(next: Song) {
    this.song = next;
    this.rev++;
    this.fixSelection();
    if (this.playing && this.playMode === 'song') player.refresh();
    this.scheduleSave();
    this.emit();
  }

  undo() {
    const e = this.past.pop();
    if (!e) return;
    this.future.push({ s: this.song, label: e.label });
    this.setSong(e.s);
    this.say(`復原：${e.label}`);
  }
  redo() {
    const e = this.future.pop();
    if (!e) return;
    this.past.push({ s: this.song, label: e.label });
    this.setSong(e.s);
    this.say(`重做：${e.label}`);
  }

  private fixSelection() {
    const s = this.song;
    const sectionId = this.sel.sectionId && s.sections.some((x) => x.id === this.sel.sectionId) ? this.sel.sectionId : null;
    const clipIds = this.sel.clipIds.filter((id) => s.clips.some((c) => c.id === id));
    if (sectionId !== this.sel.sectionId || clipIds.length !== this.sel.clipIds.length) this.sel = { sectionId, clipIds };
  }

  // ── persistence ──
  private initP: Promise<void> | null = null;
  init(): Promise<void> {
    if (!this.initP) this.initP = this.doInit();
    return this.initP;
  }
  private async doInit() {
    try {
      this.library = await db.listBlocks();
      const key = this.settings.lastSong;
      const s = key ? await db.loadSong(key) : null;
      if (s && key) { this.key = key; this.song = s; }
      else {
        const list = await db.listSongs();
        const first = list[0] ? await db.loadSong(list[0].key) : null;
        if (first && list[0]) { this.key = list[0].key; this.song = first; }
      }
      this.songs = await db.listSongs();
      try { this.blueprints = await db.listBlueprints(); } catch { this.blueprints = []; }
      this.saveState = 'saved';
    } catch (e) {
      this.saveState = 'error';
      this.saveError = (e as Error).message;
    }
    if (typeof this.settings.master === 'number') player.setMaster(this.settings.master);
    this.ready = true;
    this.emit();
    void this.refreshSiblings();
  }

  async refreshSiblings() {
    try { this.siblings = await db.siblingWorks(); } catch { this.siblings = []; }
    this.emit();
  }

  private scheduleSave() {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveState = 'saving';
    this.saveTimer = setTimeout(() => void this.saveNow(), SAVE_DELAY);
  }

  async saveNow() {
    if (this.saveTimer) { clearTimeout(this.saveTimer); this.saveTimer = null; }
    const pristine = !this.song.sections.length && !this.song.blocks.length && !Object.keys(this.song.extensions ?? {}).length;
    if (pristine && !this.songs.some((x) => x.key === this.key)) { this.saveState = 'saved'; this.emit(); return; }
    try {
      await db.saveSong(this.key, this.song, Math.round(songLength(this.song) / BAR));
      this.settings = { ...this.settings, lastSong: this.key };
      db.saveSettings(this.settings);
      this.saveState = 'saved';
      this.saveError = '';
      this.songs = await db.listSongs();
    } catch (e) {
      this.saveState = 'error';
      this.saveError = (e as Error).message || '無法儲存';
    }
    this.emit();
  }

  setSetting(patch: Partial<db.Settings>) {
    this.settings = { ...this.settings, ...patch };
    db.saveSettings(this.settings);
    if (patch.portable !== undefined) { player.portable = patch.portable; if (this.playing) player.refresh(); }
    if (patch.master !== undefined) player.setMaster(patch.master);
    this.emit();
  }

  /** Open another song (the current one is saved first; nothing is overwritten). */
  async openSong(key: string) {
    await this.saveNow();
    const s = await db.loadSong(key);
    if (!s) { this.say('找不到這首作品', 'warn'); return; }
    this.loadSong(key, s);
  }

  loadSong(key: string, s: Song, label?: string) {
    this.stop();
    this.cancelCandidate();
    this.key = key;
    this.song = s;
    this.rev++;
    this.past = []; this.future = [];
    this.sel = { sectionId: s.sections[0]?.id ?? null, clipIds: [] };
    this.cursor = 0;
    this.settings = { ...this.settings, lastSong: key };
    db.saveSettings(this.settings);
    this.scheduleSave();
    if (label) this.say(label);
    this.emit();
  }

  async newSongNow(title = '未命名作品') {
    await this.saveNow();
    this.loadSong(newId('song'), newSong(title, this.song.tempoBpm));
  }

  async saveAsNew(title?: string) {
    await this.saveNow();
    const copy: Song = { ...structuredClone(this.song), id: newId('song'), title: (title ?? `${this.song.title} 另一版`).slice(0, 200), createdAt: Date.now(), updatedAt: Date.now() };
    this.loadSong(newId('song'), copy, '已另存成新作品，原本那首還在');
    await this.saveNow();
  }

  async removeSong(key: string) {
    const rec = this.songs.find((x) => x.key === key);
    const ok = await this.ask('刪除作品', [{ id: 'del', label: '刪除', danger: true }, { id: 'no', label: '取消', primary: true }], `「${rec?.title ?? ''}」會從這台裝置刪除，素材庫裡的素材不受影響。這個動作不能復原。`);
    if (ok !== 'del') return;
    await db.deleteSong(key);
    this.songs = await db.listSongs();
    if (key === this.key) {
      const next = this.songs[0];
      if (next) await this.openSong(next.key);
      else this.loadSong(newId('song'), newSong());
    }
    this.emit();
  }

  rename(title: string) {
    const t = title.trim().slice(0, 200) || '未命名作品';
    if (t !== this.song.title) this.commit({ ...this.song, title: t, updatedAt: Date.now() }, '改名字');
  }

  // versions (另存版本): a frozen copy of the song; opening one makes a NEW song
  async saveVersion(label?: string) {
    await this.saveNow();
    const v: db.VersionRecord = { id: newId('ver'), songKey: this.key, savedAt: Date.now(), label: (label ?? `版本 ${new Date().toLocaleString('zh-TW', { hour12: false })}`).slice(0, 80), song: structuredClone(this.song) };
    await db.saveVersion(v);
    this.say(`已另存版本「${v.label}」`);
  }
  listVersions() { return db.listVersions(this.key); }
  async openVersion(v: db.VersionRecord) {
    await this.saveNow();
    this.loadSong(newId('song'), { ...structuredClone(v.song), id: newId('song'), title: `${v.song.title}（${v.label}）`.slice(0, 200), updatedAt: Date.now() }, '已把這個版本打開成一首新作品');
  }

  // ── library ──
  async addToLibrary(b: Block, quiet = false) {
    if (!this.library.some((x) => x.id === b.id)) {
      try { await db.saveBlock(b); } catch (e) { this.say(`素材沒有存到：${(e as Error).message}`, 'error'); return; }
      this.library = [...this.library, b];
    }
    if (!quiet) this.say(`「${b.name}」放進素材庫了`);
    this.emit();
  }
  async updateBlock(b: Block) {
    // only names, roles, favourites — the music of a block never changes
    await db.saveBlock(b);
    this.library = this.library.map((x) => (x.id === b.id ? b : x));
    if (this.song.blocks.some((x) => x.id === b.id)) this.song = { ...this.song, blocks: this.song.blocks.map((x) => (x.id === b.id ? { ...x, name: b.name, parts: b.parts, fav: b.fav } : x)) };
    this.scheduleSave();
    this.emit();
  }
  async renameBlock(b: Block, name: string) { await this.updateBlock({ ...b, name: name.trim().slice(0, 80) || b.name }); }
  async toggleFav(b: Block) { await this.updateBlock({ ...b, fav: !b.fav }); }
  async setPartRole(b: Block, partId: string, role: Role) { await this.updateBlock({ ...b, parts: b.parts.map((p) => (p.id === partId ? { ...p, role } : p)) }); }
  async removeFromLibrary(b: Block) {
    const used = this.song.blocks.some((x) => x.id === b.id);
    const ok = await this.ask('從素材庫移除', [{ id: 'rm', label: '移除', danger: true }, { id: 'no', label: '取消', primary: true }],
      used ? '這首作品裡用到的地方會保留（作品裡有自己的一份），只是素材庫不再列出它。' : '素材庫不再列出它。已經用到它的作品不受影響。');
    if (ok !== 'rm') return;
    await db.deleteBlock(b.id);
    this.library = this.library.filter((x) => x.id !== b.id);
    this.emit();
  }
  async duplicateBlock(b: Block) {
    const copy: Block = { ...structuredClone(b), id: newId('blk'), parentIds: [b.id], name: `${b.name} 副本`.slice(0, 80), createdAt: Date.now(), fav: false };
    await this.addToLibrary(copy);
  }

  /** The common reference A / A′ / A″ (§17.1) as library blocks (made once). */
  async ensureReference(): Promise<Block[]> {
    const out: Block[] = [];
    for (const w of ['A', 'A1', 'A2'] as const) {
      let b = this.library.find((x) => x.source.tool === 'reference' && x.source.title === REF_NAMES[w]);
      if (!b) {
        b = blockFromProject(referenceProject(w), { tool: 'reference', title: REF_NAMES[w] }, { name: REF_NAMES[w], color: w === 'A' ? 0 : w === 'A1' ? 1 : 2 });
        b = { ...b, familyId: 'reference-A', parentIds: w === 'A' ? [] : out.length ? [out[0].id] : [] };
        await this.addToLibrary(b, true);
      }
      out.push(b);
    }
    this.emit();
    return out;
  }

  async addGroove(presetId: string, bars = 4) {
    const b = blockFromGroove(presetId, bars, this.song.tempoBpm);
    if (!b) return null;
    await this.addToLibrary(b);
    return b;
  }

  async addSibling(w: db.SiblingWork) {
    const b = blockFromProject(w.project, { tool: w.tool, title: w.title, workKey: w.key }, { name: w.title });
    const same = this.library.find((x) => x.source.tool === w.tool && x.source.workKey === w.key && x.snapshot.notes.length === w.project.notes.length && JSON.stringify(x.snapshot.notes) === JSON.stringify(w.project.notes));
    if (same) { this.say(`「${w.title}」已經在素材庫裡了`); return same; }
    await this.addToLibrary(b);
    return b;
  }

  // ── import ──
  async importFile(f: File): Promise<void> {
    if (f.size > 40 * 1024 * 1024) { this.say('檔案超過 40 MB，無法開啟', 'error'); return; }
    let text: string;
    try { text = await f.text(); } catch { this.say('無法讀取這個檔案', 'error'); return; }
    await this.importText(text, f.name);
  }

  async importText(text: string, fileName = '') {
    let head: { format?: unknown } | null = null;
    try { head = JSON.parse(text.slice(0, 200).includes('"format"') ? text : '{}') as { format?: unknown }; } catch { head = null; }
    if (head && head.format === BP_FORMAT) { await this.importBlueprintText(text); return; }
    if (head && typeof head.format === 'string' && head.format.startsWith('claude.wild-composer.collage')) { await this.restoreBackup(text); return; }
    if (head && head.format === 'wild-rhythm') { await this.importRhythm(text, fileName); return; }
    if (text.length > 10 * 1024 * 1024) { this.say('WMF 檔案超過 10 MB，無法匯入（共通格式的上限）', 'error'); return; }
    const r = parseWild(text);
    if (!r.ok || !r.project) { this.say(`不能匯入：${r.errors.slice(0, 2).join('；') || '格式不對'}`, 'error', 7000); return; }
    const p = r.project;
    const ret = returnInfoOf(p);
    if (ret) { await this.receiveReturn(p, ret); return; }
    const tool = harmonyOf(p) ? '02' : 'file';
    const b = blockFromProject(p, { tool, title: p.title, fileName }, { name: p.title });
    await this.addToLibrary(b, true);
    const warn = [...r.warnings];
    if (b.parts.some((x) => x.role === 'unknown')) warn.push('有聲部還不知道是誰（未分類），可以在素材卡上指定');
    this.say(`「${b.name}」放進素材庫了${warn.length ? `。${warn[0]}` : ''}`, warn.length ? 'warn' : 'info', 7000);
  }

  async restoreBackup(text: string) {
    const r = readBackup(text);
    if (!r.ok || !r.song) { this.say(`備份不能還原：${r.errors.slice(0, 2).join('；')}`, 'error', 7000); return; }
    await this.saveNow();
    const key = newId('song');
    const s = { ...r.song, updatedAt: Date.now() };
    for (const b of s.blocks) if (!this.library.some((x) => x.id === b.id)) { try { await db.saveBlock(b); this.library.push(b); } catch { /* the song keeps its copy */ } }
    for (const v of r.versions ?? []) await db.saveVersion({ ...v, id: newId('ver'), songKey: key });
    this.loadSong(key, s, `已從備份還原「${s.title}」（另開一首，原本的作品不受影響）`);
    await this.saveNow();
  }

  /** Opened with #handoff=… (the way back from 01 / 02). */
  async receiveHandoff(): Promise<boolean> {
    const want = handoffFromHash();
    if (!want) return false;
    clearHandoffHash();
    const h = takeHandoff(want.id);
    if (!h) { this.say('沒有收到作品（可能已經打開過了）。也可以用「匯入」打開檔案。', 'warn', 6000); return true; }
    if (h.from === '03' && h.wrf) { await this.receiveRhythm(h); return true; }
    await this.importText(h.wmf, '');
    return true;
  }

  // ── rhythms (WRF, 03 RHYTHM STAMP) ──
  /** A .wild-rhythm.json becomes a drums block in the library (played exactly as written). */
  async importRhythm(text: string, fileName = '') {
    const r = parseWrf(text);
    if (!r.ok) { this.say(`不能匯入節奏：${r.errors.slice(0, 2).join('；')}`, 'error', 7000); return null; }
    const b = blockFromRhythm(r.doc, { tool: 'file', title: r.doc.title, fileName });
    await this.addToLibrary(b, true);
    this.say(`節奏「${b.name}」放進素材庫了${r.warnings.length ? `。${r.warnings[0]}` : ''}`, r.warnings.length ? 'warn' : 'info', 6000);
    return b;
  }

  /**
   * 「在 03 編輯節奏」: the drum clip's rhythm (and, as accompaniment, the other music of its section)
   * open in 03 RHYTHM STAMP. Nothing here changes; the result comes back as a preview.
   */
  async sendDrumsTo03(clipId: string): Promise<{ opened: boolean; files: Array<{ name: string; blob: Blob }> } | null> {
    const c = clipById(this.song, clipId);
    const b = c ? blockOf(this.song, c.blockId) : null;
    if (!c || !b?.groove || c.partId !== GROOVE_PART) { this.say('先選一個鼓的片段', 'warn'); return null; }
    const doc = wrfFromGroove(b.groove, this.song.tempoBpm, `clip-${c.id}`, b.groove.rhythm?.title ?? b.name);
    if (!doc) { this.say('這段鼓沒有可以編輯的節奏', 'warn'); return null; }
    await this.saveNow();
    const sp = spanOf(this.song, c.sectionId);
    const sec = this.song.sections.find((x) => x.id === c.sectionId);
    const lanes = new Set(this.song.clips.filter((x) => x.sectionId === c.sectionId && x.partId !== GROOVE_PART).map((x) => x.laneId));
    let wmf = '';
    if (sp && lanes.size) {
      const part = exportWmf(this.song, { range: { a: sp.start, b: sp.end }, laneIds: lanes }).parts[0];
      if (part?.project.notes.length) wmf = exportWild({ ...part.project, title: `${this.song.title}・${sec?.title ?? ''}`.slice(0, 200) });
    }
    const wrf = serializeWrf(doc);
    const back = { tool: '04' as const, key: this.key, songId: this.song.id, clipId: c.id, sectionId: c.sectionId, title: this.song.title };
    this.stop();
    const url = toolUrl('03');
    if (url && !import.meta.env.DEV) {
      try {
        const h = putHandoff({ from: '04', title: `${this.song.title}・${sec?.title ?? ''}`, wmf, wrf, intent: 'free', back });
        location.assign(`${url}#handoff=${h.id}`);
        return { opened: true, files: [] };
      } catch { /* storage full: files below */ }
    }
    const files = [{ name: safeFileName(b.name, '.wild-rhythm.json'), blob: new Blob([wrf], { type: 'application/json' }) }];
    if (wmf) files.push({ name: safeFileName(`${this.song.title}-${sec?.title ?? ''}-伴奏`, '.wild.json'), blob: new Blob([wmf], { type: 'application/json' }) });
    return { opened: false, files };
  }

  /** A rhythm came back from 03: into the library, then a preview of where it goes (never applied silently). */
  async receiveRhythm(h: Handoff) {
    const r = parseWrf(h.wrf ?? '');
    if (!r.ok) { this.say(`節奏沒有帶回來：${r.errors[0]}`, 'error', 7000); return; }
    const b = blockFromRhythm(r.doc, { tool: '03', title: r.doc.title });
    await this.addToLibrary(b, true);
    const back = h.back;
    if (back?.key && back.key !== this.key) {
      const s = await db.loadSong(back.key).catch(() => null);
      if (s) { await this.saveNow(); this.loadSong(back.key, s); }
    }
    const clip = back?.clipId ? clipById(this.song, back.clipId) : null;
    if (!clip || clip.partId !== GROOVE_PART || this.song.id !== back?.songId) {
      this.say(`節奏「${b.name}」放進素材庫了，可以從那裡放進作品`, 'info', 7000);
      return;
    }
    const base = this.song;
    const sp = spanOf(base, clip.sectionId)!;
    const a = sp.start + clip.at;
    const len = Math.round(clip.length * clip.scale);
    const same = base.clips.filter((x) => x.blockId === clip.blockId && x.partId === GROOVE_PART);
    const notes: string[] = [];
    if (r.doc.tempoBpm !== base.tempoBpm) notes.push(`節奏原本是 ${r.doc.tempoBpm} BPM，照拍點放進 ${base.tempoBpm} BPM 的歌裡`);
    const opts: CandOption[] = [
      { id: 'swap', label: '換掉這一段的鼓', note: '只換這個鼓片段，其他地方不動', song: swapBlock(base, [clip.id], b) },
    ];
    if (same.length > 1) opts.push({ id: 'all', label: `換掉用同一段鼓的 ${same.length} 個地方`, note: '整首裡用到原本那段鼓的片段一起換', song: swapBlock(base, same.map((x) => x.id), b) });
    { const ln = addLane(base, 'drums', '新的鼓'); opts.push({ id: 'layer', label: '和原本的鼓疊在一起', note: '多一位鼓手，原本的鼓也留著', song: placeBlock(ln.song, b, clip.sectionId, clip.at, { length: Math.min(b.lengthTicks, clip.length), laneMap: { [GROOVE_PART]: ln.laneId }, parts: [GROOVE_PART] }).song }); }
    this.sel = { sectionId: clip.sectionId, clipIds: [clip.id] };
    this.setCandidate({
      kind: 'return', title: '從 03 帶回節奏', index: 0, baseRev: this.rev, listen: 'B', seed: 1,
      range: { a: Math.max(0, a - BAR), b: Math.min(songLength(base), a + len + BAR) },
      options: opts.map((o) => ({ ...o, note: [o.note, ...notes].filter(Boolean).join('。') })),
    });
    this.say('節奏帶回來了：先聽聽看要怎麼放，不採用就不會改作品', 'info', 6000);
  }

  // ── placing blocks ──

  /** Tempo check before a block goes into the song (C10): explicit choice, cancel changes nothing. */
  private async tempoOk(b: Block): Promise<'ok' | 'new' | 'stretch' | null> {
    if (!this.song.sections.length) return 'ok';
    if (b.tempoBpm === this.song.tempoBpm) return 'ok';
    const k = this.song.tempoBpm / b.tempoBpm;
    const canStretch = k >= 0.25 && k <= 4;
    const id = await this.ask('速度不一樣', [
      { id: 'keep', label: `跟著這首歌的速度（${this.song.tempoBpm} BPM）`, hint: '拍子數不變，聽起來會比原本快或慢一點', primary: true },
      ...(canStretch ? [{ id: 'stretch', label: '保持原本的秒數（時間縮放）', hint: `音高不變，長度變成 ${Math.round(k * 100) / 100} 倍拍子；拍點不一定對齊這首歌的小節` }] : []),
      { id: 'new', label: `另開一首新作品（${b.tempoBpm} BPM）`, hint: '這首歌不受影響' },
      { id: 'no', label: '取消' },
    ], `「${b.name}」原本是 ${b.tempoBpm} BPM，這首歌是 ${this.song.tempoBpm} BPM。`);
    if (id === 'keep') return 'ok';
    if (id === 'new') return 'new';
    if (id === 'stretch') return 'stretch';
    return null;
  }

  /** Add a block as a new section (after the selected one) or on top of the selected section. */
  async useBlock(b: Block, how: 'section' | 'layer' = 'section', parts?: string[]) {
    const t = await this.tempoOk(b);
    if (!t) return;
    const turns = how === 'section' && !parts && t !== 'stretch' ? turnsOf(b) : null;
    const cut = turns ? await this.ask('照輪流分段嗎？', [
      { id: 'turns', label: `分成 ${turns.length} 段`, hint: turns.map((x) => x.title).join('、').slice(0, 60), primary: true },
      { id: 'whole', label: '放成一整段' },
      { id: 'no', label: '取消' },
    ], `「${b.name}」裡有人輪流當主角。`) : 'whole';
    if (!cut || cut === 'no') return;
    if (t === 'new') { await this.newSongNow(b.name); this.commit(setTempo(this.song, b.tempoBpm), '速度'); }
    let s = this.song;
    if (!s.sections.length) s = setTempo({ ...s, title: s.title === '未命名作品' ? b.name : s.title }, b.tempoBpm);
    let sectionId = this.sel.sectionId;
    let at = 0;
    const scale = t === 'stretch' ? secondsScale(b.tempoBpm, s.tempoBpm) : 1;
    if (how === 'section' || !sectionId) {
      // a stretched block gets a section rounded up to the next whole beat (the rest is silence)
      const r = addSection(s, { lengthTicks: scale === 1 ? b.lengthTicks : Math.ceil((b.lengthTicks * scale) / BEAT) * BEAT, afterId: sectionId });
      s = r.song;
      sectionId = r.sectionId;
    } else {
      const sp = spanOf(s, sectionId);
      if (sp && this.cursor > sp.start && this.cursor < sp.end) at = Math.floor((this.cursor - sp.start) / BAR) * BAR;
    }
    const r = placeBlock(s, b, sectionId, at, { parts, scale });
    if (!s.seedIds.length) r.song.seedIds = [b.id];
    if (turns && cut === 'turns') {
      let id = sectionId;
      turns.forEach((x, i) => {
        r.song = renameSection(r.song, id, x.title);
        const z = i < turns.length - 1 ? splitSection(r.song, id, x.lengthTicks) : null;
        if (z && !('error' in z)) { r.song = z.song; id = z.sectionId; }
      });
    }
    this.commit(r.song, `${how === 'layer' ? `疊上「${b.name}」` : `放入「${b.name}」`}${scale !== 1 ? `（保持原本秒數，×${scale}）` : ''}`);
    this.sel = { sectionId, clipIds: r.clipIds };
    if (!this.library.some((x) => x.id === b.id)) await this.addToLibrary(b, true);
    this.emit();
  }

  /** A silent section (a real rest: never filled by anything automatically). */
  addRest(bars = 1) {
    const r = addSection(this.song, { title: '留白', lengthTicks: bars * BAR, afterId: this.sel.sectionId });
    this.commit(r.song, '加一段留白');
    this.sel = { sectionId: r.sectionId, clipIds: [] };
    this.emit();
  }

  // ── sections ──
  selectSection(id: string | null) { this.sel = { sectionId: id, clipIds: [] }; const sp = id ? spanOf(this.song, id) : null; if (sp && !this.playing) this.cursor = sp.start; this.emit(); }
  selectClips(ids: string[], add = false) {
    const c = ids[0] ? clipById(this.song, ids[0]) : null;
    const clipIds = add ? [...new Set([...this.sel.clipIds, ...ids])] : ids;
    this.sel = { sectionId: c?.sectionId ?? this.sel.sectionId, clipIds };
    this.emit();
  }
  selectGroup(clipId: string) {
    const c = clipById(this.song, clipId);
    if (!c) return;
    this.selectClips(this.song.clips.filter((x) => x.groupId === c.groupId).map((x) => x.id));
  }
  get selClips(): Clip[] { return this.sel.clipIds.map((id) => clipById(this.song, id)).filter(Boolean) as Clip[]; }

  addEmptySection() {
    const r = addSection(this.song, { afterId: this.sel.sectionId });
    this.commit(r.song, '新增段落');
    this.sel = { sectionId: r.sectionId, clipIds: [] };
    this.emit();
  }
  renameSection(id: string, title: string) { this.commit(renameSection(this.song, id, title.trim() || '段落'), '段落改名'); }
  setSectionGain(id: string, g: number) { this.commit(setSectionGain(this.song, id, g), '段落音量'); }
  duplicateSection(id: string) {
    const r = duplicateSection(this.song, id);
    if ('error' in r) { this.say(r.error, 'warn'); return; }
    this.commit(r.song, '複製段落');
    this.sel = { sectionId: r.sectionId, clipIds: [] };
    this.emit();
  }
  async deleteSection(id: string) {
    const sec = this.song.sections.find((x) => x.id === id);
    if (!sec) return;
    const has = this.song.clips.some((c) => c.sectionId === id);
    const last = this.song.sections[this.song.sections.length - 1]?.id === id;
    let mode: 'close' | 'keep' = 'close';
    if (!last) {
      const r = await this.ask(`刪除「${sec.title}」`, [
        { id: 'close', label: '後面的段落往前補上', hint: '歌曲變短，後面的音樂不會改變', primary: true },
        { id: 'keep', label: '留下一段同樣長的空白', hint: '後面的段落位置完全不動' },
        { id: 'no', label: '取消' },
      ], has ? '這段裡的片段會一起刪除（素材庫不受影響，可以復原）。' : undefined);
      if (!r || r === 'no') return;
      mode = r as 'close' | 'keep';
    }
    this.commit(deleteSection(this.song, id, mode), `刪除段落「${sec.title}」`);
  }
  /** The opening comes back as the ending (a copy of the first section, moved last). */
  repriseFirst() {
    const first = this.song.sections[0];
    if (!first) return;
    const r = duplicateSection(this.song, first.id);
    if ('error' in r) return;
    const moved = moveSection(r.song, r.sectionId, r.song.sections.length - 1);
    this.commit(renameSection(moved, r.sectionId, `${first.title}（回來了）`), '讓開頭回來');
    this.sel = { sectionId: r.sectionId, clipIds: [] };
    this.emit();
  }
  moveSection(id: string, dir: -1 | 1) {
    const i = this.song.sections.findIndex((x) => x.id === id);
    if (i < 0) return;
    const had = this.song.transitions.length;
    const next = moveSection(this.song, id, i + dir);
    this.commit(next, '移動段落');
    if (next.transitions.length < had) this.say('段落換位置後，原本那個接縫的轉場拿掉了（復原可以找回）', 'info', 5200);
  }
  moveSectionTo(id: string, to: number) {
    const had = this.song.transitions.length;
    const next = moveSection(this.song, id, to);
    this.commit(next, '移動段落');
    if (next.transitions.length < had) this.say('段落換位置後，原本那個接縫的轉場拿掉了（復原可以找回）', 'info', 5200);
  }
  splitSection(id: string) {
    const sp = spanOf(this.song, id);
    if (!sp) return;
    const len = sp.end - sp.start;
    const at = this.cursor > sp.start && this.cursor < sp.end ? this.cursor - sp.start : Math.round(len / 2 / BAR) * BAR || Math.round(len / 2 / BEAT) * BEAT;
    const r = splitSection(this.song, id, at);
    if ('error' in r) { this.say(r.error, 'warn'); return; }
    this.commit(r.song, '分割段落');
  }
  async resizeSection(id: string, bars: number) {
    const sec = this.song.sections.find((x) => x.id === id);
    if (!sec) return;
    const len = Math.max(1, Math.round(bars * 4)) * BEAT;
    if (len === sec.lengthTicks) return;
    let mode: ExtendMode = 'rest';
    if (len > sec.lengthTicks && this.song.clips.some((c) => c.sectionId === id)) {
      const r = await this.ask(`把「${sec.title}」拉長`, [
        { id: 'rest', label: '後面留白', hint: '原本的音樂不動，後面多出安靜的時間', primary: true },
        { id: 'repeat', label: '把這段再放一次', hint: '多出的時間重複這段的內容' },
        { id: 'stretch', label: '整段放慢拉長', hint: '音高不變，節奏變慢' },
        { id: 'no', label: '取消' },
      ]);
      if (!r || r === 'no') return;
      mode = r as ExtendMode;
    }
    this.commit(resizeSection(this.song, id, len, mode), len > sec.lengthTicks ? '拉長段落' : '縮短段落');
  }

  // ── clips ──
  moveSel(d: number) { if (this.sel.clipIds.length) this.commit(moveClips(this.song, this.sel.clipIds, { dAt: d }), '移動片段'); }
  moveSelTo(sectionId: string, at: number, laneId?: string) {
    if (!this.sel.clipIds.length) return;
    const lead = this.selClips[0];
    const dAt = at - lead.at;
    let s = this.song;
    if (sectionId !== lead.sectionId) s = moveClips(s, this.sel.clipIds, { sectionId });
    s = moveClips(s, this.sel.clipIds, { dAt, laneId: this.sel.clipIds.length === 1 ? laneId : undefined });
    this.commit(s, '移動片段');
  }
  deleteSel() {
    if (!this.sel.clipIds.length) return;
    this.commit(deleteClips(this.song, this.sel.clipIds), '刪除片段');
    this.sel = { ...this.sel, clipIds: [] };
    this.emit();
  }
  repeatSel() {
    const r = repeatClips(this.song, this.sel.clipIds, 1);
    if (!r.clipIds.length) return;
    this.commit(r.song, '重複片段');
    this.sel = { ...this.sel, clipIds: r.clipIds };
    this.emit();
  }
  copySelTo(sectionId: string) {
    const r = copyClipsTo(this.song, this.sel.clipIds, sectionId, 0);
    if (!r.clipIds.length) return;
    this.commit(r.song, '複製片段');
    this.sel = { sectionId, clipIds: r.clipIds };
    this.emit();
  }
  sliceSel() {
    const cs = this.selClips;
    if (!cs.length) return;
    const sp = spanOf(this.song, cs[0].sectionId);
    if (!sp) return;
    let at = this.cursor - sp.start;
    const c = cs[0];
    const dur = Math.round(c.length * c.scale);
    if (!(at > c.at && at < c.at + dur)) at = c.at + Math.max(BEAT, Math.round(dur / 2 / BAR) * BAR || Math.round(dur / 2 / BEAT) * BEAT);
    this.commit(sliceClips(this.song, cs.map((x) => x.id), at), '切開片段');
  }
  trimSel(front: number, back: number) {
    let s: Song = this.song;
    for (const c of this.selClips) {
      const r = trimClip(s, c.id, c.offset + front, c.length - front - back);
      if ('error' in r) { this.say(r.error, 'warn'); return; }
      s = r;
    }
    this.commit(s, '裁切片段');
  }
  /** 時間縮放 of the selected clips. If they would run past their section, ask (never silently). */
  async setSelScale(k: number) {
    const cs = this.selClips;
    if (!cs.length) return;
    let s = setClipScale(this.song, cs.map((c) => c.id), k);
    const over = cs.map((c) => { const sec = s.sections.find((x) => x.id === c.sectionId)!; const n = clipById(s, c.id)!; return { sec, end: n.at + Math.round(n.length * n.scale) }; }).filter((x) => x.end > x.sec.lengthTicks);
    if (over.length) {
      const id = await this.ask('會超出段落', [
        { id: 'grow', label: '段落跟著拉長', hint: '段落尾巴多出留白，其他片段不變', primary: true },
        { id: 'keep', label: '段落不變', hint: '超出段落的部分不會發聲（畫面上看得到）' },
        { id: 'no', label: '取消' },
      ], '片段放慢以後比段落長。');
      if (!id || id === 'no') return;
      if (id === 'grow') for (const o of over) s = resizeSection(s, o.sec.id, Math.max(Math.ceil(o.end / BEAT) * BEAT, s.sections.find((x) => x.id === o.sec.id)!.lengthTicks), 'rest');
    }
    this.commit(s, `時間比例 ×${clampScale(k)}`);
  }
  setSelGain(g: number) { if (this.sel.clipIds.length) this.commit(setClipGain(this.song, this.sel.clipIds, g), '片段音量'); }
  moveSelToLane(laneId: string) { if (this.sel.clipIds.length) this.commit(moveClips(this.song, this.sel.clipIds, { laneId }), '換樂手'); }

  // ── lanes (players) ──
  setLane(id: string, patch: Parameters<typeof setLane>[2], label = '樂手設定') {
    const next = setLane(this.song, id, patch);
    // mute / solo / gain / pan: apply live without rescheduling notes
    if (this.playing && this.playMode === 'song' && !('timbre' in patch)) {
      this.past.push({ s: this.song, label }); this.future = [];
      this.song = next; this.rev++;
      player.updateLanes(this.plan(next));
      this.scheduleSave();
      this.emit();
      return;
    }
    this.commit(next, label);
  }
  addLane(role: Role) { this.commit(addLane(this.song, role).song, '新增樂手'); }
  removeLane(id: string) {
    const r = removeLane(this.song, id);
    if ('error' in r) { this.say(r.error, 'warn'); return; }
    this.commit(r, '移除樂手');
  }

  // ── sculpt ──
  toggleSculptMode() { this.sculptMode = !this.sculptMode; this.emit(); }
  openTree(b: Block) { this.treeFor = b; this.emit(); }
  closeTree() { this.treeFor = null; this.emit(); }

  // ── 構圖觀察簿 / personal layout collection (P2) ──
  openBlueprints(seedIds: string[] = this.bpSeeds) { this.bpSeeds = seedIds; this.bpOpen = true; if (!this.bpDraft) this.bpView = 'list'; this.emit(); }
  closeBlueprints() { this.bpOpen = false; this.emit(); }
  setBpView(v: 'list' | 'observe' | 'edit', draft?: Blueprint | null) {
    if (draft !== undefined) this.bpDraft = draft;
    this.bpView = v;
    this.emit();
  }
  /** Change the card being edited (not saved until 「收藏」). */
  editDraft(fn: (bp: Blueprint) => Blueprint) {
    if (!this.bpDraft) return;
    this.bpDraft = fn(this.bpDraft);
    this.emit();
  }
  /** Start a new observation (taps only; nothing is recorded or fetched). */
  startObservation() { this.setBpView('observe', { ...newBlueprint('觀察到的構圖', 'observed'), sections: [] }); }
  /** Turn the taps into section cards (the taps are kept: the cards can be re-made). */
  marksToCards(marks: BpMark[], seconds: number, bpm: number) {
    const name = this.bpDraft?.name || '觀察到的構圖';
    const bp = fromMarks(marks, seconds, bpm, name);
    this.setBpView('edit', { ...bp, id: this.bpDraft?.id ?? bp.id, note: this.bpDraft?.note ?? '', createdAt: this.bpDraft?.createdAt ?? bp.createdAt });
    if (!bp.sections.length) this.say('沒有段落：至少要有一點長度', 'warn');
  }
  blueprintFromSong() {
    if (!this.song.sections.length) { this.say('這首還沒有段落', 'warn'); return; }
    this.setBpView('edit', fromSong(this.song));
  }
  newBlankBlueprint() { this.setBpView('edit', newBlueprint()); }
  async saveBlueprint(bp: Blueprint = this.bpDraft!) {
    if (!bp || !bp.sections.length) { this.say('構圖裡至少要有一段', 'warn'); return false; }
    if (blueprintBars(bp) > MAX_SONG_BARS) { this.say(`太長了：最多 ${MAX_SONG_BARS} 小節`, 'warn'); return false; }
    const rec = { ...bp, updatedAt: Date.now() };
    try { await db.saveBlueprint(rec); } catch (e) { this.say(`沒存成：${(e as Error).message}`, 'error'); return false; }
    this.blueprints = [rec, ...this.blueprints.filter((x) => x.id !== rec.id)];
    if (this.bpDraft?.id === rec.id) this.bpDraft = rec;
    this.say(`「${rec.name}」收進我的構圖了`);
    this.emit();
    return true;
  }
  async duplicateBlueprint(id: string) {
    const bp = this.blueprints.find((x) => x.id === id);
    if (!bp) return;
    const now = Date.now();
    await this.saveBlueprint({ ...structuredClone(bp), id: newId('bp'), name: `${bp.name} 的副本`.slice(0, 60), createdAt: now, updatedAt: now });
  }
  async deleteBlueprint(id: string) {
    const bp = this.blueprints.find((x) => x.id === id);
    if (!bp) return;
    const ok = await this.ask('刪除構圖', [{ id: 'del', label: '刪除', danger: true }, { id: 'no', label: '取消', primary: true }], `「${bp.name}」會從我的構圖刪除。用它排過的作品不受影響。這個動作不能復原。`);
    if (ok !== 'del') return;
    try { await db.deleteBlueprint(id); } catch (e) { this.say(`沒刪成：${(e as Error).message}`, 'error'); return; }
    this.blueprints = this.blueprints.filter((x) => x.id !== id);
    if (this.bpDraft?.id === id) { this.bpDraft = null; this.bpView = 'list'; }
    this.emit();
  }
  exportBlueprintFile(bp: Blueprint): { name: string; blob: Blob } {
    return { name: safeFileName(bp.name, '.blueprint.json'), blob: new Blob([writeBlueprint(bp)], { type: 'application/json' }) };
  }
  async importBlueprintText(text: string) {
    const r = readBlueprint(text);
    if (!r.bp) { this.say(`不能匯入構圖：${r.errors.slice(0, 2).join('；')}`, 'error', 7000); return; }
    await this.saveBlueprint(r.bp);
  }
  /** A seam on a blueprint card, made the same way the 接縫 tool makes it. */
  private seamFor = (s: Song, afterId: string, kind: TransitionKind, beats: number): Song | null => {
    if (kind === 'bridge') { for (const st of BRIDGE_STYLES) { const r = withBridge(s, afterId, beats, st); if (r) return r.song; } return null; }
    return this.withTransition(s, afterId, kind, beats);
  };
  /** The seeds for 「用它排我的素材」: the ones picked in the 構圖 tool, else this song's own. */
  blueprintSeeds(): Block[] {
    const pool = this.library.filter((b) => b.source.tool !== 'groove');
    const ids = this.bpSeeds.length ? this.bpSeeds : this.song.seedIds;
    return ids.map((id) => pool.find((b) => b.id === id)).filter(Boolean).slice(0, 3) as Block[];
  }
  /** Personal layouts as a candidate (the same listen / accept as the built-in layouts). */
  blueprintCandidate(first?: Blueprint) {
    const seeds = this.blueprintSeeds();
    if (!seeds.length) { this.say('先在「構圖」裡挑一到三段素材', 'warn'); return false; }
    const list = first ? [first, ...this.blueprints.filter((x) => x.id !== first.id)] : this.blueprints;
    if (!list.length) { this.say('我的構圖還是空的', 'warn'); return false; }
    const make = (): Candidate => ({
      kind: 'layout', title: '我的構圖', index: 0, baseRev: this.rev, range: null, listen: 'B', seed: 1,
      options: list.slice(0, 12).map((bp) => {
        const r = applyBlueprint(bp, seeds, { title: this.song.sections.length ? `${this.song.title}・${bp.name}` : (this.song.title === '未命名作品' ? seeds[0].name : this.song.title), tempoBpm: this.song.sections.length ? this.song.tempoBpm : seeds[0].tempoBpm, lanes: this.song.sections.length ? [] : this.song.lanes, master: this.song.master, tail: this.song.tail }, this.seamFor);
        return { id: `bp-${bp.id}`, label: bp.name, note: r.notes.length ? r.notes.join('。') : `${bp.sections.length} 段・${blueprintBars(bp)} 小節`, song: r.song };
      }),
      remake: () => make(),
    });
    this.bpOpen = false;
    this.setCandidate(make());
    return true;
  }
  toggleGrowLock(l: GrowLock) {
    this.growLocks = this.growLocks.includes(l) ? this.growLocks.filter((x) => x !== l) : [...this.growLocks, l];
    this.emit();
  }

  /** Pitched lines that can be the other parent for 育種 (library and this song; not the selected one). */
  breedPartners(): Array<{ block: Block; partId: string; name: string }> {
    const c = this.selClips[0];
    const seen = new Set<string>();
    const out: Array<{ block: Block; partId: string; name: string }> = [];
    for (const b of [...this.song.blocks, ...this.library]) {
      if (seen.has(b.id) || b.source.tool === 'groove' || b.transform?.op === 'bridge') continue;
      seen.add(b.id);
      for (const p of partnerParts(b)) {
        if (c && b.id === c.blockId && p.partId === c.partId) continue;
        out.push({ block: b, partId: p.partId, name: b.parts.length > 1 ? `${b.name}・${p.name}` : b.name });
      }
    }
    // melodies first, then other single lines (a bass line can breed too)
    const rank = (x: { block: Block; partId: string }) => { const r = x.block.parts.find((p) => p.id === x.partId)?.role; return r === 'melody' ? 0 : r === 'response' ? 1 : 2; };
    return out.map((x, i) => ({ x, i })).sort((a, b) => rank(a.x) - rank(b.x) || a.i - b.i).map(({ x }) => x).slice(0, 40);
  }

  /** 回溯: the selected clip plays another revision of its family (only this clip; nothing is deleted). */
  useRevision(target: Block) {
    const c = this.selClips[0];
    const cur = c && blockOf(this.song, c.blockId);
    if (!c || !cur) { this.say('先在時間軸上點一個片段', 'warn'); return; }
    if (cur.familyId !== target.familyId) { this.say('只能換成同一家族的版本', 'warn'); return; }
    if (cur.id === target.id) return;
    if (!target.parts.some((p) => p.id === c.partId)) { this.say('那個版本沒有這個聲部', 'warn'); return; }
    this.commit(swapBlock(this.song, [c.id], target), `換成「${target.name}」`);
    this.emit();
  }

  /** Every revision of a block's family this session knows (library + this song). */
  familyOf(b: Block): Block[] {
    const m = new Map<string, Block>();
    for (const x of [...this.library, ...this.song.blocks]) if (x.familyId === b.familyId && !m.has(x.id)) m.set(x.id, x);
    return [...m.values()].sort((x, y) => x.createdAt - y.createdAt);
  }

  /** Blocks from the same source work (not the same family): a plain fact, not a similarity guess. */
  sameSource(b: Block): Block[] {
    const key = (x: Block) => (x.source.workKey ? `w:${x.source.workKey}` : x.source.tool === 'file' || x.source.tool === '01' || x.source.tool === '02' ? `t:${x.source.tool}:${x.source.title}` : null);
    const k = key(b);
    if (!k) return [];
    return this.library.filter((x) => x.familyId !== b.familyId && key(x) === k);
  }
  eraseCell(laneId: string, a: number, b: number, erase: boolean) {
    const lane = this.song.lanes.find((l) => l.id === laneId);
    if (lane?.locked) { this.say('這位樂手鎖住了，先解鎖再擦', 'warn'); return; }
    this.commit(toggleCell(this.song, laneId, a, b, erase), erase ? '擦掉' : '恢復');
  }
  restoreRange(a: number, b: number) { this.commit(setErased(this.song, this.song.lanes.map((l) => l.id), a, b, false), '恢復全部'); }

  sculptCandidate(sectionIds?: string[]) {
    const ids = sectionIds ?? (this.sel.sectionId ? [this.sel.sectionId] : this.song.sections.map((x) => x.id));
    const range = rangeOf(this.song, ids);
    if (!range) { this.say('先選一個段落', 'warn'); return; }
    const make = (): Candidate => ({
      kind: 'sculpt', title: '減法編曲', index: 0, baseRev: this.rev, range, listen: 'B', seed: 1,
      options: SCULPTS.map((d) => ({ id: d.id, label: d.name, note: d.hint, song: applySculpt(this.song, d.id, ids) })),
      remake: () => make(),
    });
    this.setCandidate(make());
  }

  // ── layouts ──
  layoutCandidate(seeds: Block[], tier: 'p0' | 'all' = 'p0', ids?: string[]) {
    if (!seeds.length) { this.say('先挑一段素材', 'warn'); return; }
    const make = (): Candidate => ({
      kind: 'layout', title: '構圖', index: 0, baseRev: this.rev, range: null, listen: 'B', seed: 1,
      options: LAYOUTS.filter((l) => (ids ? ids.includes(l.id) : tier === 'all' || l.tier === 'p0')).map((l) => {
        const s = buildLayout(l, seeds, { title: this.song.sections.length ? `${this.song.title}・${l.name}` : (this.song.title === '未命名作品' ? seeds[0].name : this.song.title), tempoBpm: this.song.sections.length ? this.song.tempoBpm : seeds[0].tempoBpm, lanes: this.song.sections.length ? [] : this.song.lanes, master: this.song.master, tail: this.song.tail });
        return { id: l.id, label: l.name, note: l.feel, song: s };
      }),
      remake: () => make(),
    });
    this.setCandidate(make());
  }

  // ── grow (variations) ──
  /** `locks` default to the Studio's lock chips; the Wizard passes none (it has no lock UI). */
  growCandidate(op: GrowOp, seed = 1, partner?: Partner, locks: GrowLock[] = this.growLocks) {
    const c = this.selClips[0];
    if (!c) { this.say('先點一個旋律片段', 'warn'); return; }
    const b = blockOf(this.song, c.blockId);
    if (!b) return;
    const why = canGrow(b, c);
    if (why) { this.say(why, 'warn'); return; }
    const clipId = c.id;
    const make = (sd: number): Candidate | null => {
      const cc = clipById(this.song, clipId);
      const bb = cc && blockOf(this.song, cc.blockId);
      if (!cc || !bb) return null;
      const sp = spanOf(this.song, cc.sectionId);
      if (!sp) return null;
      const opts: CandOption[] = [];
      for (const g of growCandidates(bb, cc, op, sd, locks, partner)) {
        let s = this.song;
        if (op === 'again' || !g.block) {
          const r = repeatClips(s, [cc.id], 1);
          s = r.song;
        } else if (g.responsePart) {
          let lane = s.lanes.find((l) => l.role === 'response' && !l.locked && !s.clips.some((x) => x.laneId === l.id && x.sectionId === cc.sectionId));
          if (!lane) { const r = addLane(s, 'response'); s = r.song; lane = s.lanes.find((l) => l.id === r.laneId)!; }
          s = placeBlock(s, g.block, cc.sectionId, cc.at, { parts: [g.responsePart], laneMap: { [g.responsePart]: lane.id }, offset: cc.offset, length: Math.min(cc.length, g.block.lengthTicks - cc.offset) }).song;
        } else {
          s = swapBlock(s, [cc.id], g.block);
          if (op === 'slower') {
            const f = g.block.lengthTicks / bb.lengthTicks;
            s = { ...s, clips: s.clips.map((x) => (x.id === cc.id ? { ...x, offset: Math.round(cc.offset * f), length: Math.min(g.block!.lengthTicks - Math.round(cc.offset * f), Math.round(cc.length * f)), erased: [] } : x)) };
          }
        }
        opts.push({ id: g.id, label: g.label, note: g.note, song: s, block: g.block });
      }
      if (!opts.length) return null;
      const end = Math.max(sp.end, ...opts.map((o) => { const x = o.song.clips.find((k) => k.id === cc.id); const sp2 = spanOf(o.song, cc.sectionId); return x && sp2 ? sp2.start + x.at + Math.round(x.length * x.scale) * (op === 'again' ? 2 : 1) : sp.end; }));
      return {
        kind: 'grow', title: `${op === 'breed' && partner ? `育種：和「${partner.block.name}」` : '讓旋律長大'}${locks.length && op !== 'response' && op !== 'again' ? `（鎖住：${locks.map((l) => GROW_LOCKS.find((x) => x.id === l)!.name).join('、')}）` : ''}`, index: 0, baseRev: this.rev, range: { a: sp.start, b: Math.min(end, songLength(opts[0].song)) }, listen: 'B', seed: sd,
        options: opts, remake: (n) => make(n),
        after: (o) => { if (o.block) void this.addToLibrary(o.block, true); },
      };
    };
    const cand = make(seed);
    if (!cand) { this.say(locks.length && op !== 'response' && op !== 'again' ? '鎖住的部分讓這個變化做不出來：解開一個鎖，或換一種變化' : '這段沒辦法這樣變化', 'warn'); return; }
    this.setCandidate(cand);
  }

  // ── transitions ──
  transitionCandidate(afterSectionId: string, beats = 2) {
    const i = this.song.sections.findIndex((x) => x.id === afterSectionId);
    if (i < 0 || i >= this.song.sections.length - 1) return;
    const make = (): Candidate => {
      const s0 = this.song;
      const opts: CandOption[] = [];
      const kinds: Array<[TransitionKind, string, string]> = [
        ['direct', '直接切換', '不改音樂，直接接下一段'],
        ['breath', '留一口氣', `接縫插入 ${beats} 拍休止，歌曲變長`],
        ['fadein', '漸漸浮現', '下一段從很小聲慢慢變大'],
        ['fadeout', '回聲般退場', '上一段最後慢慢變小'],
        ['hush', '突然安靜', `接縫前 ${beats} 拍所有人停下`],
        ['fill', '鼓手過門', '接縫前鼓手打一段過門（沒有鼓時加一位鼓手）'],
        ['preview', '下一幕預告', '上一段尾巴先放一點下一段的旋律'],
        ['falseend', '假結局', '像要結束了，停一下再繼續'],
        ['reunion', '重逢', '把開頭的主題帶回來，接進下一段'],
      ];
      for (const [kind, label, note] of kinds) {
        const s = this.withTransition(s0, afterSectionId, kind, beats);
        if (s) opts.push({ id: kind, label, note, song: s });
      }
      // 和聲橋梁 (P1): suggestions only, each named by its chord, no "best" mark
      for (const style of BRIDGE_STYLES) {
        const r = withBridge(s0, afterSectionId, beats, style);
        if (r) opts.push({ id: `bridge-${style}`, label: `和聲橋梁 ${r.plan.chord}`.trim(), note: `${BRIDGE_HINTS[style]}；兩段原本的音樂不改`, song: r.song });
      }
      const cur = transitionAfter(s0, afterSectionId);
      const sp = layout(s0)[i];
      const seam = this.settings.seamBars ?? 1;
      return {
        kind: 'transition', title: '接縫', index: Math.max(0, opts.findIndex((o) => o.id === (cur?.kind === 'bridge' ? `bridge-${cur.style}` : cur?.kind ?? 'direct'))), baseRev: this.rev, listen: 'B', seed: 1,
        range: { a: Math.max(0, sp.end - seam * BAR), b: sp.end + (sp.restAfter || 0) + Math.max(beats * BEAT, 0) + seam * BAR },
        options: opts, remake: () => make(),
      };
    };
    this.setCandidate(make());
  }

  /** The song with a seam effect (P1 kinds add real clips / drum events). Null = not possible here. */
  withTransition(s0: Song, afterId: string, kind: TransitionKind, beats: number): Song | null {
    const i = s0.sections.findIndex((x) => x.id === afterId);
    const next = s0.sections[i + 1];
    if (!next) return null;
    const w = Math.round(beats * BEAT);
    if (kind === 'fill') {
      let s = s0;
      let drum = s.lanes.find((l) => l.role === 'drums');
      if (!drum) { const r = addLane(s, 'drums'); s = r.song; drum = s.lanes.find((l) => l.id === r.laneId)!; }
      return setTransition(s, afterId, 'fill', beats, [drum.id]);
    }
    if (kind === 'preview' || kind === 'reunion') {
      const sec = s0.sections[i];
      // the melody to quote: the next section's (預告) or the song's first one (重逢)
      const srcSec = kind === 'preview' ? next : s0.sections[0];
      const src = s0.clips.filter((c) => c.sectionId === srcSec.id && c.partId !== GROOVE_PART).find((c) => ['melody', 'response'].includes(s0.lanes.find((l) => l.id === c.laneId)?.role ?? ''))
        ?? s0.clips.find((c) => c.sectionId === srcSec.id && c.partId !== GROOVE_PART);
      if (!src) return null;
      const b = blockOf(s0, src.blockId)!;
      let s = s0;
      let lane = s.lanes.find((l) => l.role === 'response' && !l.locked);
      if (!lane) { const r = addLane(s, 'response', kind === 'preview' ? '預告' : '重逢'); s = r.song; lane = s.lanes.find((l) => l.id === r.laneId)!; }
      const len = Math.min(src.length, Math.max(BEAT, Math.round(w / src.scale)));
      const at = Math.max(0, sec.lengthTicks - Math.round(len * src.scale));
      const r = placeBlock(s, b, sec.id, at, { parts: [src.partId], laneMap: { [src.partId]: lane.id }, offset: src.offset, length: len, gain: kind === 'preview' ? 0.6 : 0.85 });
      return setTransition(r.song, afterId, kind, beats, [], r.clipIds);
    }
    return setTransition(s0, afterId, kind, beats);
  }

  // ── drums for the whole song (wizard step 4, library) ──
  /** A groove under the chosen sections, repeated to fill each one (cut at the end, never spilling). */
  async layerGroove(presetId: string, sectionIds?: string[]) {
    const b = blockFromGroove(presetId, 1, this.song.tempoBpm);
    if (!b) return;
    let s = withBlock(this.song, b);
    const ids = sectionIds ?? s.sections.map((x) => x.id);
    let drum = s.lanes.find((l) => l.role === 'drums' && !s.clips.some((c) => c.laneId === l.id && ids.includes(c.sectionId)));
    if (!drum) { const r = addLane(s, 'drums'); s = r.song; drum = s.lanes.find((l) => l.id === r.laneId)!; }
    for (const id of ids) {
      const sec = s.sections.find((x) => x.id === id);
      if (!sec) continue;
      for (let at = 0; at < sec.lengthTicks; at += b.lengthTicks) {
        s = placeBlock(s, b, id, at, { laneMap: { [GROOVE_PART]: drum.id }, length: Math.min(b.lengthTicks, sec.lengthTicks - at) }).song;
      }
    }
    this.commit(s, `鼓手加入：${b.name}`);
    await this.addToLibrary(b, true);
  }

  // ── wizard (same song, its place kept with the song) ──
  get wiz(): WizState | null { return wizOf(this.song.extensions); }
  /** Not an edit: no Undo entry, but saved with the song for 續玩. */
  setWiz(w: WizState | null) {
    const ext = { ...(this.song.extensions ?? {}) };
    if (w) ext[WIZ_EXT] = w; else delete ext[WIZ_EXT];
    this.song = { ...this.song, extensions: ext };
    this.scheduleSave();
    this.emit();
  }
  async startWizard(entry: Entry, fresh: boolean) {
    if (fresh && (this.song.sections.length || this.song.clips.length)) await this.newSongNow('我的第一首作品');
    this.setWiz({ step: 0, entry, seeds: [], done: [] });
    this.view = 'wizard';
    this.emit();
  }
  wizGo(step: number) {
    const w = this.wiz;
    if (!w) return;
    this.stop();
    if (this.candidate) this.candidate = null;
    this.setWiz({ ...w, step: Math.max(0, Math.min(7, step)), done: [...new Set([...w.done, w.step])] });
  }
  setView(v: View) { this.view = v; this.emit(); }

  // ── P1: parallel arrangements / emotional map ──
  arrangeCandidate() {
    if (!this.song.sections.length) { this.say('先放一些段落', 'warn'); return; }
    const ids = this.song.sections.map((x) => x.id);
    const n = ids.length;
    const make = (): Candidate => {
      const base = setErased(this.song, this.song.lanes.filter((l) => !l.locked).map((l) => l.id), 0, songLength(this.song), false);
      const per = (fn: (k: number) => string) => ids.reduce((s, id, k) => applySculpt(s, fn(k), [id]), base);
      const opts: CandOption[] = [
        { id: 'room', label: '一個人的房間', note: '大多只剩主旋律和和聲，很安靜', song: ids.reduce((s, id, k) => (k % 2 ? applySculpt(s, 'harmony-only', [id]) : applySculpt(applySculpt(s, 'drums-rest', [id]), 'bass-late', [id])), applySculpt(base, 'drums-rest', ids)) },
        { id: 'awake', label: '逐漸甦醒', note: '一段一段加入更多樂手', song: per((k) => (k === 0 ? 'harmony-only' : k < n / 2 ? 'drums-rest' : k === n - 1 && n > 2 ? 'fade-away' : 'everyone')) },
        { id: 'band', label: '整支樂團', note: '每一段都是所有人', song: per(() => 'everyone') },
        { id: 'space', label: '故意留白', note: '伴奏常常停下來，給旋律空氣', song: per((k) => (k === n - 1 ? 'breath' : 'air')) },
      ];
      return { kind: 'arrange', title: '平行編曲', index: 0, baseRev: this.rev, range: null, listen: 'B', seed: 1, options: opts, remake: () => make() };
    };
    this.setCandidate(make());
  }

  /** Emotional map: levels 0…4 per section ("安靜 ↔ 活躍"); suggestions follow the curve. */
  get mapLevels(): number[] {
    const m = (this.song.extensions?.['claude.wild-composer.collage-map'] as { levels?: Record<string, number> } | undefined)?.levels ?? {};
    return this.song.sections.map((x) => m[x.id] ?? 2);
  }
  setMapLevel(sectionId: string, level: number) {
    const ext = { ...(this.song.extensions ?? {}) };
    const cur = (ext['claude.wild-composer.collage-map'] as { levels?: Record<string, number> } | undefined)?.levels ?? {};
    ext['claude.wild-composer.collage-map'] = { levels: { ...cur, [sectionId]: Math.max(0, Math.min(4, Math.round(level))) } };
    this.commit({ ...this.song, extensions: ext, updatedAt: Date.now() }, '情緒地圖');
  }
  mapCandidate() {
    if (!this.song.sections.length) return;
    const make = (): Candidate => {
      const lv = this.mapLevels;
      const ids = this.song.sections.map((x) => x.id);
      const base = setErased(this.song, this.song.lanes.filter((l) => !l.locked).map((l) => l.id), 0, songLength(this.song), false);
      const build = (strength: number) => ids.reduce((s, id, k) => {
        const L = lv[k];
        const pick = L <= 0 ? 'lead-alone' : L === 1 ? (strength ? 'harmony-only' : 'drums-rest') : L === 2 ? (strength ? 'air' : 'bass-late') : 'everyone';
        let out = applySculpt(s, pick, [id]);
        if (L === 1 && strength) out = applySculpt(out, 'drums-rest', [id]);
        const g = [0.7, 0.82, 0.92, 1, 1.12][L];
        return setSectionGain(out, id, strength ? g : 1 + (g - 1) / 2);
      }, base);
      return {
        kind: 'map', title: '照情緒地圖編曲', index: 0, baseRev: this.rev, range: null, listen: 'B', seed: 1, remake: () => make(),
        options: [
          { id: 'clear', label: '明顯起伏', note: '安靜的段落很少人、活躍的段落全員，音量也跟著走', song: build(1) },
          { id: 'soft', label: '輕輕起伏', note: '只改出場的人，音量變化小', song: build(0) },
        ],
      };
    };
    this.setCandidate(make());
  }

  // ── candidates ──
  setCandidate(c: Candidate | null) {
    const wasAudition = this.playing && this.playMode === 'preview';
    this.candidate = c;
    if (wasAudition) this.stop();
    this.emit();
  }
  get candStale(): boolean { return !!this.candidate && this.candidate.baseRev !== this.rev; }
  pickOption(i: number) {
    const c = this.candidate;
    if (!c) return;
    c.index = Math.max(0, Math.min(c.options.length - 1, i));
    c.listen = 'B';
    if (this.playing && this.auditioning === 'cand') player.refresh();
    this.emit();
  }
  setListen(l: 'A' | 'B') {
    const c = this.candidate;
    if (!c) return;
    c.listen = l;
    if (this.playing && this.auditioning === 'cand') player.refresh();
    this.emit();
  }
  remakeCandidate(newSeed = false) {
    const c = this.candidate;
    if (!c?.remake) return;
    const n = c.remake(newSeed ? c.seed + 1 : c.seed);
    if (n) { if (newSeed) n.index = 0; else n.index = Math.min(c.index, n.options.length - 1); n.listen = c.listen; n.after = n.after ?? c.after; this.setCandidate(n); }
  }
  cancelCandidate() { if (this.candidate) this.setCandidate(null); }

  async acceptCandidate(how?: 'replace' | 'new' | 'append') {
    const c = this.candidate;
    if (!c) return;
    if (this.candStale) { this.say('作品在這之後改過了，先按「重新產生」', 'warn'); return; }
    let opt = c.options[c.index];
    if (!opt) return;
    // a layout is a whole new arrangement: it keeps this song's identity and its own notes (wizard place, map)
    if (c.kind === 'layout') opt = { ...opt, song: { ...opt.song, extensions: { ...(this.song.extensions ?? {}), ...(opt.song.extensions ?? {}) } } };
    if (c.kind === 'layout' && !this.song.sections.length) opt = { ...opt, song: { ...opt.song, id: this.song.id, createdAt: this.song.createdAt } };
    if (c.kind === 'layout' && this.song.sections.length) {
      const id = how ?? (await this.ask('已經有作品了', [
        { id: 'new', label: '另開一首新作品', hint: '目前這首完全不變', primary: true },
        { id: 'append', label: '接在目前作品後面', hint: '前面的段落都保留' },
        { id: 'replace', label: '取代目前的編排', hint: '可以用「復原」找回' },
        { id: 'no', label: '取消' },
      ]));
      if (!id || id === 'no') return;
      this.stop();
      this.candidate = null;
      if (id === 'new') { await this.saveNow(); this.loadSong(newId('song'), { ...opt.song, id: newId('song') }, `已用「${opt.label}」開了一首新作品`); return; }
      if (id === 'append') { this.commit(appendSong(this.song, opt.song), `接上「${opt.label}」`); return; }
      this.commit({ ...opt.song, id: this.song.id, title: this.song.title, createdAt: this.song.createdAt }, `構圖「${opt.label}」`);
      return;
    }
    this.stop();
    this.candidate = null;
    const label = c.kind === 'layout' ? `構圖「${opt.label}」` : c.kind === 'sculpt' ? `減法：${opt.label}` : c.kind === 'grow' ? `變化：${opt.label}` : c.kind === 'transition' ? `轉場：${opt.label}` : c.kind === 'return' ? `帶回：${opt.label}` : opt.label;
    this.commit(opt.song, label);
    c.after?.(opt);
    if (c.kind === 'grow' && opt.block) this.say(`採用了，也存成素材「${opt.block.name}」`);
    this.emit();
  }

  /** Apply a candidate option only to the selected section (局部採用, for parallel arrangements). */
  acceptCandidateSection() {
    const c = this.candidate;
    const id = this.sel.sectionId;
    if (!c || !id || this.candStale) return;
    const opt = c.options[c.index];
    const sp = spanOf(this.song, id);
    if (!sp) return;
    // take the option's erasures inside this section only
    const clips = this.song.clips.map((x) => {
      if (x.sectionId !== id) return x;
      const o = opt.song.clips.find((k) => k.id === x.id);
      return o ? { ...x, erased: o.erased } : x;
    });
    const sec = opt.song.sections.find((x) => x.id === id);
    let s: Song = { ...this.song, clips, updatedAt: Date.now() };
    if (sec) s = setSectionGain(s, id, sec.gain);
    this.stop();
    this.candidate = null;
    this.commit(s, `局部採用：${opt.label}`);
  }

  // ── transport ──
  async ensureAudio(): Promise<boolean> {
    const ok = await player.ensure();
    this.audio = ok ? 'running' : (engine.status === 'off' ? 'off' : engine.status);
    if (typeof this.settings.master === 'number') player.setMaster(this.settings.master);
    this.emit();
    return ok;
  }

  get playRange(): { start: number; end: number } | null {
    const total = songLength(this.song);
    if (this.scope === 'section' && this.sel.sectionId) {
      const sp = spanOf(this.song, this.sel.sectionId);
      if (sp) return { start: sp.start, end: Math.min(total, sp.end + sp.restAfter) };
    }
    if (this.scope === 'selection' && this.selClips.length) {
      const lay = layout(this.song);
      const spans = this.selClips.map((c) => { const sp = lay.find((x) => x.id === c.sectionId)!; return { a: sp.start + c.at, b: sp.start + c.at + Math.round(c.length * c.scale) }; });
      return { start: Math.min(...spans.map((x) => x.a)), end: Math.min(total, Math.max(...spans.map((x) => x.b))) };
    }
    return null;
  }

  async togglePlay() {
    if (this.playing) { this.cursor = player.position(); this.stop(); return; }
    await this.playSong();
  }

  async playSong(from?: number) {
    if (!(await this.ensureAudio())) { this.say('瀏覽器還沒允許發出聲音，再按一次播放', 'warn'); return; }
    const total = songLength(this.song);
    if (total <= 0) { this.say('作品還是空的：先從左邊放一段素材進來', 'warn'); return; }
    const r = this.playRange;
    const loop = this.loopOn ? (r ?? { start: 0, end: total }) : null;
    let start = from ?? this.cursor;
    if (r && (start < r.start || start >= r.end)) start = r.start;
    if (start >= total) start = 0;
    this.auditioning = null;
    const end = r && !this.loopOn ? r.end : null;
    player.play(() => {
      const p = this.plan(this.song);
      return end !== null ? { ...p, lengthTicks: Math.min(p.lengthTicks, end) } : p;
    }, start, loop, 'song');
  }

  stop() {
    if (this.playing) { if (this.playMode === 'song') this.cursor = Math.min(player.position(), songLength(this.song)); player.stop(); }
    this.auditioning = null;
    this.emit();
  }

  seek(tick: number) {
    const t = Math.max(0, Math.min(songLength(this.song), Math.round(tick)));
    this.cursor = t;
    if (this.playing && this.playMode === 'song') player.seek(t);
    this.emit();
  }

  setLoop(on: boolean) {
    this.loopOn = on;
    if (this.playing && this.playMode === 'song') {
      const r = this.playRange ?? { start: 0, end: songLength(this.song) };
      player.setLoop(on ? r : null);
    }
    this.emit();
  }
  setScope(s: PlayScope) {
    this.scope = s;
    if (this.playing && this.playMode === 'song') { const at = player.position(); player.stop(); void this.playSong(at); }
    this.emit();
  }

  /** Listen to one block on its own (the library card's play button). */
  async auditionBlock(b: Block, parts?: string[]) {
    if (this.auditioning === b.id && this.playing) { this.stop(); return; }
    if (!(await this.ensureAudio())) return;
    let s = newSong(b.name, b.tempoBpm);
    const r = addSection(s, { lengthTicks: b.lengthTicks });
    s = placeBlock(r.song, b, r.sectionId, 0, { parts }).song;
    const plan = materialize(s);
    player.play(() => plan, 0, null, 'preview');
    this.auditioning = b.id;
    this.emit();
  }

  /** Listen to the candidate (A = as it is, B = the option), around its range. */
  async auditionCandidate(loop = true) {
    const c = this.candidate;
    if (!c) return;
    if (this.auditioning === 'cand' && this.playing) { this.stop(); return; }
    if (!(await this.ensureAudio())) return;
    const get = () => {
      const cc = this.candidate;
      const song = !cc || cc.listen === 'A' ? this.song : cc.options[cc.index]?.song ?? this.song;
      return this.plan(song);
    };
    const total = Math.max(songLength(this.song), ...c.options.map((o) => songLength(o.song)));
    const r = c.range ? { start: c.range.a, end: Math.min(total, c.range.b) } : { start: 0, end: total };
    player.play(() => { const p = get(); return { ...p, lengthTicks: Math.min(p.lengthTicks, r.end) }; }, r.start, loop && c.kind !== 'layout' && c.kind !== 'arrange' && c.kind !== 'map' ? r : null, 'preview');
    this.auditioning = 'cand';
    this.emit();
  }

  /** Whole song once, no loop, to the natural end (Wizard step 7). */
  async playWhole() {
    this.loopOn = false;
    this.scope = 'song';
    this.cursor = 0;
    await this.playSong(0);
  }

  // ── export ──
  exportRange(scope: PlayScope): { a: number; b: number } | null {
    const prev = this.scope;
    this.scope = scope;
    const r = this.playRange;
    this.scope = prev;
    return r ? { a: r.start, b: r.end } : null;
  }

  async renderWav(scope: PlayScope, tail: 'natural' | 'exact'): Promise<{ name: string; blob: Blob; seconds: number; peak: number } | null> {
    const range = scope === 'song' ? null : this.exportRange(scope);
    let plan = materialize({ ...this.song, tail }, { forExport: true });
    if (range) plan = { ...windowPlan(plan, range.a, range.b), tail };
    if (!plan.notes.length && !plan.drums.length) { this.say('這個範圍沒有聲音，不能輸出', 'warn'); return null; }
    this.busy = 'WAV 輸出中';
    this.emit();
    try {
      const buf = await renderPlan(plan, { portable: !!this.settings.portable, onProgress: (f) => { this.busy = `WAV 輸出中 ${Math.round(f * 100)}%`; this.emit(); } });
      const ch = [buf.getChannelData(0), buf.getChannelData(1)];
      let peak = 0;
      for (const c of ch) for (let i = 0; i < c.length; i++) { const v = Math.abs(c[i]); if (v > peak) peak = v; }
      const bytes = encodeWav(ch, buf.sampleRate);
      const suffix = scope === 'song' ? '' : scope === 'section' ? '-段落' : '-選取';
      return { name: safeFileName(`${this.song.title}${suffix}`, '.wav'), blob: new Blob([bytes as BlobPart], { type: 'audio/wav' }), seconds: buf.length / buf.sampleRate, peak };
    } catch (e) {
      this.say(`輸出失敗：${(e as Error).message}`, 'error', 7000);
      return null;
    } finally {
      this.busy = null;
      this.emit();
    }
  }

  /**
   * WAV stems (P1): every player that sounds in the range, alone, from the same start, with the same
   * length and ending as the full mix. Each stem goes through the same room and master protection, so
   * adding them up comes close to the mix but is not guaranteed to equal it (room and limiter are not linear).
   */
  async renderStems(scope: PlayScope, tail: 'natural' | 'exact'): Promise<Array<{ name: string; blob: Blob; lane: string; peak: number }> | null> {
    const range = scope === 'song' ? null : this.exportRange(scope);
    const planOf = (s: Song) => { let p = materialize({ ...s, tail }, { forExport: true }); if (range) p = { ...windowPlan(p, range.a, range.b), tail }; return p; };
    const full = planOf(this.song);
    if (!full.notes.length && !full.drums.length) { this.say('這個範圍沒有聲音，不能輸出', 'warn'); return null; }
    const seconds = planSeconds(full, !!this.settings.portable);
    const audible = this.song.lanes.filter((l) => full.notes.some((n) => n.laneId === l.id) || full.drums.some((d) => d.laneId === l.id));
    const out: Array<{ name: string; blob: Blob; lane: string; peak: number }> = [];
    try {
      for (let i = 0; i < audible.length; i++) {
        const lane = audible[i];
        this.busy = `分軌輸出中 ${i + 1}/${audible.length}`;
        this.emit();
        const solo = { ...this.song, lanes: this.song.lanes.map((l) => ({ ...l, solo: l.id === lane.id, mute: l.id === lane.id ? false : l.mute })) };
        const buf = await renderPlan(planOf(solo), { portable: !!this.settings.portable, seconds });
        const ch = [buf.getChannelData(0), buf.getChannelData(1)];
        let peak = 0;
        for (const c of ch) for (let k = 0; k < c.length; k++) { const v = Math.abs(c[k]); if (v > peak) peak = v; }
        out.push({ name: safeFileName(`${this.song.title}-${String(i + 1).padStart(2, '0')}-${lane.name}`, '.wav'), blob: new Blob([encodeWav(ch, buf.sampleRate) as BlobPart], { type: 'audio/wav' }), lane: lane.name, peak });
      }
      return out;
    } catch (e) {
      this.say(`分軌輸出失敗：${(e as Error).message}`, 'error', 7000);
      return null;
    } finally {
      this.busy = null;
      this.emit();
    }
  }

  /** The block's source file exactly as it came in (ids, voices, curves and unknown extensions kept). */
  exportBlockFile(b: Block): { name: string; blob: Blob } | null {
    if (b.source.tool === 'groove' || !b.snapshot.notes.length) return null;
    return { name: safeFileName(b.name, '.wild.json'), blob: new Blob([exportWild(b.snapshot)], { type: 'application/json' }) };
  }

  exportWmfFiles(scope: PlayScope): { files: Array<{ name: string; blob: Blob }>; notes: string[] } {
    const range = scope === 'song' ? undefined : this.exportRange(scope) ?? undefined;
    const r = exportWmf(this.song, { range });
    return {
      files: r.parts.map((p, i) => ({ name: safeFileName(r.parts.length > 1 ? `${this.song.title}-${i + 1}` : this.song.title, '.wild.json'), blob: new Blob([exportWild(p.project)], { type: 'application/json' }) })),
      notes: r.notes,
    };
  }

  exportMidiFile(scope: PlayScope, withDrums = true): { name: string; blob: Blob; notes: string[] } {
    const range = scope === 'song' ? undefined : this.exportRange(scope) ?? undefined;
    const r = exportCollageMidi(this.song, { range, withDrums });
    return { name: safeFileName(this.song.title, '.mid'), blob: new Blob([r.bytes as BlobPart], { type: 'audio/midi' }), notes: r.notes };
  }

  async exportBackupFile(): Promise<{ name: string; blob: Blob }> {
    await this.saveNow();
    const versions = (await db.listVersions(this.key)).map((v) => ({ id: v.id, savedAt: v.savedAt, label: v.label, song: v.song }));
    return { name: safeFileName(`${this.song.title}-備份`, '.collage.json'), blob: new Blob([makeBackup(pruneBlocks(this.song), versions)], { type: 'application/json' }) };
  }

  // ── round trip to 01 / 02 ──

  /** What a section would send: lanes by default for the tool (01: the accompaniment; 02: the melody). */
  defaultSendLanes(tool: '01' | '02' | '05', sectionId: string): string[] {
    const used = new Set(this.song.clips.filter((c) => c.sectionId === sectionId && c.partId !== GROOVE_PART).map((c) => c.laneId));
    const lanes = this.song.lanes.filter((l) => used.has(l.id) && l.role !== 'drums');
    const pick = tool === '05' ? lanes : tool === '01' ? lanes.filter((l) => l.role !== 'melody' && l.role !== 'response') : lanes.filter((l) => l.role === 'melody');
    return (pick.length ? pick : lanes).map((l) => l.id);
  }

  /** Send [a, b) of the song (inside one section) to 01 or 02, with a note telling it how to come back. */
  async sendTo(tool: '01' | '02' | '05', sectionId: string, laneIds: string[], range: { a: number; b: number }) {
    const sec = this.song.sections.find((x) => x.id === sectionId);
    if (!sec || !laneIds.length) return;
    if (tool !== '02' && range.b - range.a > MAX_TO_01) { this.say(`${tool} 一次最多 16 小節，請選一段 16 小節以內的範圍`, 'warn'); return; }
    await this.saveNow();
    const r = exportWmf(this.song, { range, laneIds: new Set(laneIds) });
    const part = r.parts[0];
    if (!part || !part.project.notes.length) { this.say('這個範圍裡沒有可以帶過去的音符', 'warn'); return; }
    const info: CollageReturn = {
      v: 1, songKey: this.key, songTitle: this.song.title, sectionId, sectionTitle: sec.title, start: range.a, length: range.b - range.a,
      tempoBpm: this.song.tempoBpm, sentLaneIds: laneIds, target: tool, revision: this.song.updatedAt, sentAt: Date.now(),
    };
    const p = withReturnInfo({ ...part.project, title: `${this.song.title}・${sec.title}`.slice(0, 200) }, info);
    const text = exportWild(p);
    this.stop();
    const url = toolUrl(tool);
    if (url && !import.meta.env.DEV) {
      try {
        const h = putHandoff({ from: '04', title: p.title, wmf: text, intent: 'free' });
        location.assign(`${url}#handoff=${h.id}`);
        return { opened: true, file: null };
      } catch { /* storage full: the file below */ }
    }
    const name = safeFileName(`${p.title}-到${tool}`, '.wild.json');
    return { opened: false, file: { name, blob: new Blob([text], { type: 'application/json' }) } };
  }

  /** A work came back from 01 / 02 (one click or a file): preview where it should go, never applied silently. */
  async receiveReturn(p: Project, info: CollageReturn) {
    // which song: the one it came from, if it is still here
    if (info.songKey !== this.key) {
      const s = await db.loadSong(info.songKey).catch(() => null);
      if (s) { await this.saveNow(); this.loadSong(info.songKey, s); }
      else this.say(`找不到原本的作品「${info.songTitle}」，會放進目前這首`, 'warn', 6000);
    }
    const fromTool: '01' | '02' | '05' = harmonyOf(p) && info.target === '02' ? '02' : info.target;
    // the voices to take back
    const sentLane = (id: string) => { const e = p.tracks.find((t) => t.id === id)?.extensions?.[COLLAGE_EXT] as { lane?: string } | undefined; return !!e?.lane; };
    let keep: string[];
    let roles: Record<string, Role> = {};
    if (fromTool === '02') {
      const h = harmonyOf(p);
      if (!h) { this.say('帶回來的作品裡沒有和聲', 'warn'); return; }
      keep = [h.harmonyTrackId, h.bassTrackId].filter((id) => p.notes.some((n) => n.trackId === id));
      roles = { [h.harmonyTrackId]: 'harmony', [h.bassTrackId]: 'bass' };
    } else {
      const backing = new Set(backingOf(p)?.trackIds ?? []);
      keep = p.tracks.filter((t) => !backing.has(t.id) && !sentLane(t.id) && p.notes.some((n) => n.trackId === t.id)).map((t) => t.id);
      for (const id of keep) roles[id] = 'melody';
    }
    if (!keep.length) { this.say(fromTool !== '02' ? '帶回來的作品裡沒有新畫的旋律' : '帶回來的作品裡沒有和聲音符', 'warn', 6000); return; }
    const sub = onlyTracks(withReturnInfo(p, null), keep);
    const b = blockFromProject(sub, { tool: fromTool, title: p.title }, { name: `${info.sectionTitle}・${fromTool !== '02' ? '新旋律' : '新和聲'}`, roles });
    await this.addToLibrary(b, true);

    // where: the section it came from, or one the user picks
    let sectionId: string | null = this.song.sections.some((x) => x.id === info.sectionId) ? info.sectionId : null;
    if (!sectionId) {
      if (!this.song.sections.length) { this.say('目前的作品沒有段落：素材已經放進素材庫，可以從那裡放進來', 'warn', 7000); return; }
      const pick = await this.ask('要放回哪一段？', this.song.sections.slice(0, 8).map((x, i) => ({ id: x.id, label: `${i + 1}. ${x.title}`, primary: i === 0 })).concat([{ id: 'no', label: '先不放（只收進素材庫）', primary: false }]),
        '找不到原本的段落（可能刪掉或換過了）。素材已經收進素材庫。');
      if (!pick || pick === 'no') return;
      sectionId = pick;
    }
    const sp = spanOf(this.song, sectionId)!;
    const at = Math.max(0, Math.min(sp.end - sp.start - 1, info.start - sp.start));
    const notes: string[] = [];
    if (p.tempoBpm !== this.song.tempoBpm) notes.push(`帶回來的速度是 ${p.tempoBpm} BPM，會照拍點放進 ${this.song.tempoBpm} BPM 的歌裡`);
    const length = Math.min(b.lengthTicks, info.length);
    if (b.lengthTicks !== info.length) notes.push(b.lengthTicks > info.length ? '帶回來的比原本長，多出的部分不會放' : '帶回來的比原本短，後面會空著');
    if (this.song.updatedAt !== info.revision) notes.push('這首歌在你離開後改過，請先聽聽看');
    const a = sp.start + at;
    const opts: CandOption[] = [];
    const base = this.song;
    if (fromTool !== '02') {
      // 新增一位旋律樂手
      { const r = addLane(base, 'melody', '新旋律'); opts.push({ id: 'newlane', label: '新增一位旋律樂手', note: '原本的主旋律不動，多一位樂手', song: placeBlock(r.song, b, sectionId, at, { length, laneMap: { [keep[0]]: r.laneId }, parts: [keep[0]] }).song }); }
      const mel = base.lanes.find((l) => l.role === 'melody' && !l.locked);
      if (mel) {
        const erased = setErased(base, [mel.id], a, a + length, true);
        opts.push({ id: 'replace', label: '取代這一段的主旋律', note: '原本的主旋律在這段擦掉（可以恢復）', song: placeBlock(erased, b, sectionId, at, { length, laneMap: { [keep[0]]: mel.id }, parts: [keep[0]] }).song });
        opts.push({ id: 'layer', label: '和主旋律疊在一起', note: '兩條旋律同時出聲', song: placeBlock(base, b, sectionId, at, { length, laneMap: { [keep[0]]: mel.id }, parts: [keep[0]] }).song });
      }
    } else {
      const lanesOf = (r: Role) => base.lanes.filter((l) => l.role === r && !l.locked).map((l) => l.id);
      const harmLanes = [...lanesOf('harmony'), ...lanesOf('bass')];
      const erased = setErased(base, harmLanes, a, a + length, true);
      const map: Record<string, string> = {};
      const h = harmonyOf(p)!;
      if (lanesOf('harmony')[0]) map[h.harmonyTrackId] = lanesOf('harmony')[0];
      if (lanesOf('bass')[0]) map[h.bassTrackId] = lanesOf('bass')[0];
      opts.push({ id: 'harmony', label: '只換掉這一段的和聲', note: '旋律、其他段落都不動；原本的和聲在這段擦掉（可以恢復）', song: placeBlock(erased, b, sectionId, at, { length, laneMap: map }).song });
      opts.push({ id: 'newlane', label: '加成另一組和聲樂手', note: '原本的和聲也留著', song: (() => { let s = base; const m: Record<string, string> = {}; for (const id of keep) { const r = addLane(s, roles[id], `新${roles[id] === 'bass' ? '低音' : '和聲'}`); s = r.song; m[id] = r.laneId; } return placeBlock(s, b, sectionId!, at, { length, laneMap: m }).song; })() });
    }
    const seam = BAR;
    this.sel = { sectionId, clipIds: [] };
    this.setCandidate({
      kind: 'return', title: fromTool === '05' ? '從 05 帶回旋律' : fromTool === '01' ? '從 01 帶回旋律' : '從 02 帶回和聲', index: 0, baseRev: this.rev, listen: 'B', seed: 1,
      range: { a: Math.max(0, a - seam), b: Math.min(songLength(base), a + length + seam) },
      options: opts.map((o) => ({ ...o, note: [o.note, ...notes].filter(Boolean).join('。') })),
    });
    this.say('帶回來了：先聽聽看要怎麼放，不採用就不會改作品', 'info', 6000);
  }
}

/** Only these tracks of a project (their patches and notes; strokes of other tracks dropped). */
export function onlyTracks(p: Project, ids: string[]): Project {
  const keep = new Set(ids);
  const tracks = p.tracks.filter((t) => keep.has(t.id));
  const pids = new Set(tracks.map((t) => t.patchId));
  const notes = p.notes.filter((n) => keep.has(n.trackId));
  const strokeIds = new Set(notes.map((n) => n.sourceStrokeId).filter(Boolean) as string[]);
  const ext = { ...(p.extensions ?? {}) };
  const own = ext['claude.wild-composer'] as Record<string, unknown> | undefined;
  if (own) { const o = { ...own }; delete o.backing; delete o.harmony; delete o.versions; ext['claude.wild-composer'] = o; }
  return { ...structuredClone(p), tracks, patches: p.patches.filter((x) => pids.has(x.id)), notes, strokes: (p.strokes ?? []).filter((s) => keep.has(s.trackId) && strokeIds.has(s.id)), extensions: ext };
}

/** `b`'s sections, lanes (matched by role) and clips appended after `a`'s. */
export function appendSong(a: Song, b: Song): Song {
  let s = a;
  const laneMap = new Map<string, string>();
  const used = new Set<string>();
  for (const l of b.lanes) {
    const m = s.lanes.find((x) => x.role === l.role && !used.has(x.id));
    if (m) { laneMap.set(l.id, m.id); used.add(m.id); continue; }
    const r = addLane(s, l.role, l.name);
    s = r.song; laneMap.set(l.id, r.laneId); used.add(r.laneId);
  }
  for (const bl of b.blocks) s = withBlock(s, bl);
  const secMap = new Map<string, string>();
  const sections = b.sections.map((x) => { const id = newId('sec'); secMap.set(x.id, id); return { ...x, id }; });
  const clips = b.clips.map((c) => ({ ...c, id: newId('clip'), groupId: `${c.groupId}-${secMap.get(c.sectionId)}`, sectionId: secMap.get(c.sectionId)!, laneId: laneMap.get(c.laneId)!, erased: c.erased.map((r) => [r[0], r[1]] as [number, number]) }));
  const clipMap = new Map(b.clips.map((c, i) => [c.id, clips[i].id]));
  const transitions = b.transitions.map((t) => ({ ...t, id: newId('trn'), afterSectionId: secMap.get(t.afterSectionId)!, laneIds: t.laneIds.map((l) => laneMap.get(l)!).filter(Boolean), addedClipIds: t.addedClipIds?.map((x) => clipMap.get(x)!).filter(Boolean) }));
  return { ...s, sections: [...s.sections, ...sections], clips: [...s.clips, ...clips], transitions: [...s.transitions, ...transitions], updatedAt: Date.now() };
}

export const collage = new Collage();
(window as unknown as { __collage?: Collage }).__collage = collage;

export function useCollage(): Collage {
  const [, setV] = useState(0);
  useEffect(() => collage.subscribe(() => setV((x) => x + 1)), []);
  return collage;
}

export function download(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

