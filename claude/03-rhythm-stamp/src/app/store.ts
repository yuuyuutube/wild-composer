/**
 * The rhythm studio's state: ONE work (pads, a family of patterns, the accompaniment), Undo/Redo,
 * the selection, candidates (things to hear before they change anything), recording, the
 * transport and persistence. The studio and the Wizard both work on this object.
 *
 * Every change is a new immutable Work pushed through `commit`, so Undo is exact (a recorded pass
 * is one step). A candidate keeps the pattern it was made from (`base`): sliders recompute from
 * that same source, never from a previous result, and A/B always compares against it.
 */
import { useEffect, useState } from 'preact/hooks';
import { engine } from '@core/audio/engine';
import { newId } from '@core/domain/ids';
import { newProject } from '@core/domain/project';
import { EXT as CORE_EXT, type Project } from '@core/domain/types';
import { parseWild, exportWild, safeFileName } from '@core/storage/wmf';
import { clearHandoffHash, handoffFromHash, putHandoff, takeHandoff, toolUrl, type Handoff } from '@core/storage/handoff';
import { rhythmFromWrf } from '@core/storage/wrfBridge';
import { parseWrf, serializeWrf } from '../contracts/wrf';
import { player, type Listen } from '../audio/player';
import { drumSource, makePlan, type DrumSource } from '../audio/plan';
import { bufferToWav, renderRhythm, renderStems, type WavOpts } from '../audio/render';
import { applyKit, kitById, kitVoices, keyName, PAD_CODES } from '../model/kits';
import {
  addHit, copyHits, fromWrf, moveHits, newPattern, newWork, pasteHits, patternOf, removeHits, repeatBar, replacePattern, resizePattern, restoreRaw,
  rowOrder, setVelocity, snapTick, toggleMute, toWrf, workFromWrf, type Clipboard,
} from '../model/pattern';
import { Recorder, commitPass, dropTake, type Pass } from '../model/record';
import { grooveToPattern, workFromGroove } from '../model/library';
import { FAMILY_MAKERS } from '../model/family';
import { writeDrumMidi, midiLosses } from '../model/midi';
import { accompanimentFrom, makeBackup, readBackup } from '../model/io';
import { stampInto, type Stamp, type StampMode } from '../model/stamps';
import { Lookback } from '../model/lookback';
import { analyzeTaps, msToTicks, type Calibration } from '../model/latency';
import { readMyStamps, stampFromHits, MY_STAMP_LIMIT } from '../model/mystamps';
import { chainPattern, boundary, slice } from '../model/chain';
import { DEFAULT_RF, melodyProject, onsetsFromMusic, rhythmToMelody, type NoteEdit, type RfConfig } from '../model/melody';
import { zipFiles } from '../model/zip';
import { HardwareInput } from '../input/hardware';
import { playClick } from '@core/audio/drums';
import { grooveById } from '@core/domain/grooves';
import * as db from './db';
import {
  BAR, DEFAULT_SETTINGS, FAMILY_NAMES, GRID_TICKS, VELOCITY_OF, WIZARD_STEPS,
  type FamilyRole, type PadVoice, type Pattern, type Work, type WorkSettings, type WizardStep,
} from '../model/types';

export type Tone = 'info' | 'warn' | 'error';
export interface Notice { id: number; text: string; kind: Tone }
export interface AskOption { id: string; label: string; hint?: string; primary?: boolean; danger?: boolean }
export interface AskReq { title: string; body?: string; options: AskOption[]; resolve: (id: string | null) => void }

export interface CandOption { id: string; label: string; note?: string; pattern: Pattern; voices?: PadVoice[] }
export type CandKind = 'sculpt' | 'stamp' | 'wizard' | 'return';
export interface Candidate {
  kind: CandKind;
  title: string;
  /** The pattern the options were made from (A). */
  base: Pattern;
  baseRev: number;
  options: CandOption[];
  index: number;
  listen: 'A' | 'B';
  /** Re-make the options from `base` with new parameters (live sliders). */
  params?: Record<string, number | string>;
  remake?: (base: Pattern, params: Record<string, number | string>) => CandOption[];
  /** Ghost (stamp preview) hit ids to draw lightly. */
  ghost?: Set<string>;
  /** Label of the undo step when accepted. */
  label: string;
}

export type View = 'start' | 'studio';
export type ToolTab = 'stamps' | 'sculpt' | 'family' | 'melody' | 'mix' | 'music';
export type EditTool = 'draw' | 'select';
/** What the transport plays as drums: the active pattern, the accompaniment's own drums, or another family member. */
export type DrumPick = { kind: 'mine' } | { kind: 'orig' } | { kind: 'pattern'; id: string } | { kind: 'chain'; p: Pattern; label: string };
export interface CalibState { clicks: number[]; taps: number[]; running: boolean; result: Calibration | null; beatSec: number }

const HISTORY_LIMIT = 150;
const SAVE_DELAY = 600;
const DEV = (import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV ?? false;

export class Rhythm {
  work: Work = newWork();
  key = newId('work');
  ready = false;
  saveState: 'idle' | 'saving' | 'saved' | 'error' = 'idle';
  saveError = '';
  works: db.WorkInfo[] = [];
  settings: db.Settings = db.loadSettings();
  view: View = 'start';
  tab: ToolTab = 'stamps';
  tool: EditTool = 'draw';
  sel = new Set<string>();
  clip: Clipboard | null = null;
  /** Bar the next stamp / paste lands in. */
  cursorBar = 0;
  candidate: Candidate | null = null;
  notice: Notice | null = null;
  askReq: AskReq | null = null;
  rev = 0;
  playing = false;
  recording = false;
  /** 「重錄這個聲部」: the voice whose earlier hits the first pass replaces. */
  recReplace: string | null = null;
  audio: 'off' | 'running' | 'suspended' | 'error' = 'off';
  listen: Listen = 'both';
  drums: DrumPick = { kind: 'mine' };
  /** Pads lit by playing / pressing (voice id → until, ms). */
  lit = new Map<string, number>();
  busy: string | null = null;
  zoom = 1;
  /** A 01 / 02 / 04 hand-over this work came from (where 「帶回」 goes). */
  private past: Array<{ w: Work; label: string }> = [];
  private future: Array<{ w: Work; label: string }> = [];
  private subs = new Set<() => void>();
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private noticeTimer: ReturnType<typeof setTimeout> | null = null;
  private rec: Recorder | null = null;
  private recReplaced = false;
  private pressed = new Set<string>();
  // ── P1 ──
  /** 即興模式: while playing (not recording) the last bars of pad presses are kept for 「剛剛那段我要」. */
  jam = false;
  readonly lookback = new Lookback();
  private lastLin = 0;
  calib: CalibState | null = null;
  /** RHYTHM FIRST settings (per session) and whether its melody is being heard. */
  rf: RfConfig = { ...DEFAULT_RF, edits: {} };
  rfHearing = false;
  /** Music the transport plays instead of the accompaniment (RHYTHM FIRST preview). */
  private musicOverride: import('../model/types').Accompaniment | null = null;
  /** Pattern chain being listened to (pattern ids, in order). */
  chain: string[] = [];
  readonly hw = new HardwareInput(
    (pad, vel) => this.pad(pad, vel),
    () => { const out = Array(16).fill('fx'); for (const v of this.work.voices) if (v.pad >= 0 && v.pad < 16) out[v.pad] = v.role; return out; },
    () => this.settings.midiMap ?? {},
    (note, pad) => { this.setPref({ midiMap: { ...(this.settings.midiMap ?? {}), [String(note)]: pad } }); this.say(`MIDI 音符 ${note} → 第 ${pad + 1} 個鼓墊`, 'info', 2500); },
    () => this.emit(),
  );

  constructor() {
    player.onTransport = (on) => {
      this.playing = on;
      if (!on && this.recording) this.finishRecording(false);
      this.emit();
    };
    player.onTick = () => this.onTick();
    player.onHit = (h, when) => {
      const ctx = engine.ctx;
      if (!ctx) return;
      const at = performance.now() + Math.max(0, (when - ctx.currentTime) * 1000);
      setTimeout(() => { this.lit.set(h.voiceId, performance.now() + 110); this.emitLight(); }, Math.max(0, at - performance.now()));
    };
    engine.onStatus = (st) => { this.audio = st === 'off' ? 'off' : st; this.emit(); };
  }

  // ── subscription ──
  subscribe(fn: () => void) { this.subs.add(fn); return () => { this.subs.delete(fn); }; }
  emit() { for (const f of this.subs) f(); }
  private lightSubs = new Set<() => void>();
  subscribeLight(fn: () => void) { this.lightSubs.add(fn); return () => { this.lightSubs.delete(fn); }; }
  private emitLight() { for (const f of this.lightSubs) f(); }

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

  // ── derived ──
  get pattern(): Pattern { return patternOf(this.work); }
  get voices(): PadVoice[] { return this.work.voices; }
  get rows(): PadVoice[] {
    const used = new Set(this.pattern.hits.map((h) => h.voiceId));
    const all = rowOrder(this.work);
    if (this.settings.showAllRows !== false) return all.filter((v) => v.pad >= 0 || used.has(v.id));
    return all.filter((v) => used.has(v.id) || (this.work.wizard?.chosen ?? []).includes(v.id));
  }
  get gridTicks(): number { return GRID_TICKS[this.work.settings.grid]; }
  get canUndo() { return this.past.length > 0; }
  get canRedo() { return this.future.length > 0; }
  get undoLabel() { return this.past[this.past.length - 1]?.label; }
  get redoLabel() { return this.future[this.future.length - 1]?.label; }
  get candStale() { return !!this.candidate && this.candidate.base.id !== this.pattern.id; }
  get favStamps(): string[] { return this.settings.favStamps ?? []; }
  /** The keys that play pads 1–16 on this device (your own layout, or 1234 / QWER / ASDF / ZXCV). */
  get keyCodes(): string[] { const m = this.settings.keyMap; return m && m.length === 16 && new Set(m).size === 16 ? m : PAD_CODES; }
  keyLabel(pad: number): string { return keyName(this.keyCodes[pad] ?? ''); }
  /** Key layout editing: the pad waiting for its key (null = not editing). */
  remapAt: number | null = null;
  startRemap() { this.remapAt = 0; this.sayRemap(); this.emit(); }
  endRemap() { if (this.remapAt !== null) { this.remapAt = null; this.say('鍵位存好了（只在這台裝置）', 'info', 2500); this.emit(); } }
  private sayRemap() { const v = this.work.voices.find((x) => x.pad === this.remapAt); this.say(`按一個鍵給第 ${(this.remapAt ?? 0) + 1} 個鼓墊「${v?.name ?? ''}」（Esc 結束）`, 'info', 60000); }
  /** A key pressed while editing the layout: it goes to the waiting pad (a key already used swaps places). */
  remapKey(code: string) {
    if (this.remapAt === null) return;
    if (code === 'Escape') { this.endRemap(); return; }
    if (!/^(Key[A-Z]|Digit\d|Numpad\d|Semicolon|Comma|Period|Slash|Quote|BracketLeft|BracketRight|Minus|Equal|Backquote|Backslash)$/.test(code)) return;
    const map = [...this.keyCodes];
    const j = map.indexOf(code);
    if (j >= 0) map[j] = map[this.remapAt];
    map[this.remapAt] = code;
    this.setPref({ keyMap: map });
    this.remapAt += 1;
    if (this.remapAt >= 16) this.endRemap(); else { this.sayRemap(); this.emit(); }
  }
  resetKeys() { this.remapAt = null; this.setPref({ keyMap: undefined }); this.say('鍵位回到 1234 / QWER / ASDF / ZXCV', 'info', 2500); this.emit(); }

  // ── history ──
  commit(next: Work, label: string) {
    if (next === this.work) return;
    this.past.push({ w: this.work, label });
    if (this.past.length > HISTORY_LIMIT) this.past.shift();
    this.future = [];
    this.setWork(next);
  }
  /** Settings that are not the music (tool state): saved, not in Undo. */
  amend(next: Work) { this.setWork(next, false); }

  private setWork(next: Work, bump = true) {
    this.work = { ...next, updatedAt: Date.now() };
    if (bump) this.rev++;
    const ids = new Set(this.pattern.hits.map((h) => h.id));
    for (const id of [...this.sel]) if (!ids.has(id)) this.sel.delete(id);
    this.cursorBar = Math.min(this.cursorBar, this.pattern.lengthTicks / BAR - 1);
    player.setVoices(this.work.voices);
    if (this.playing) player.refresh(this.currentDrums());
    this.scheduleSave();
    this.emit();
  }

  undo() {
    if (this.candidate) { this.cancelCandidate(); return; }
    const e = this.past.pop();
    if (!e) return;
    this.future.push({ w: this.work, label: e.label });
    this.setWork(e.w);
    this.say(`復原：${e.label}`);
  }
  redo() {
    const e = this.future.pop();
    if (!e) return;
    this.past.push({ w: this.work, label: e.label });
    this.setWork(e.w);
    this.say(`重做：${e.label}`);
  }

  setPattern(p: Pattern, label: string) { this.commit(replacePattern(this.work, p), label); }
  setSettings(patch: Partial<WorkSettings>) { this.amend({ ...this.work, settings: { ...this.work.settings, ...patch } }); if (patch.metronome !== undefined) player.metronome = patch.metronome; }

  // ── persistence ──
  private initP: Promise<void> | null = null;
  init(): Promise<void> { if (!this.initP) this.initP = this.doInit(); return this.initP; }
  private async doInit() {
    try {
      this.works = await db.listWorks();
      const key = this.settings.lastKey;
      const w = key ? await db.loadWork(key) : null;
      if (w && key) { this.key = key; this.work = this.normalize(w); this.view = 'studio'; }
      this.saveState = 'saved';
    } catch (e) {
      this.saveState = 'error';
      this.saveError = (e as Error).message;
    }
    if (typeof this.settings.master === 'number') player.setMaster(this.settings.master);
    player.metronome = this.work.settings.metronome;
    player.setVoices(this.work.voices);
    this.ready = true;
    this.emit();
  }
  private normalize(w: Work): Work { return { ...w, settings: { ...DEFAULT_SETTINGS, ...(w.settings ?? {}) }, wizard: w.wizard ?? null }; }

  private scheduleSave() {
    if (this.view === 'start') return;
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveState = 'saving';
    this.saveTimer = setTimeout(() => void this.saveNow(), SAVE_DELAY);
  }
  async saveNow() {
    if (this.saveTimer) { clearTimeout(this.saveTimer); this.saveTimer = null; }
    if (this.view === 'start') return;
    try {
      await db.saveWork(this.key, this.work);
      if (this.settings.lastKey !== this.key) this.setPref({ lastKey: this.key });
      this.saveState = 'saved';
      this.saveError = '';
      this.works = await db.listWorks();
    } catch (e) {
      this.saveState = 'error';
      this.saveError = (e as Error).message || '無法儲存';
    }
    this.emit();
  }
  setPref(patch: Partial<db.Settings>) {
    this.settings = { ...this.settings, ...patch };
    db.saveSettings(this.settings);
    if (patch.master !== undefined) player.setMaster(patch.master);
    this.emit();
  }

  /** Open a work (new key unless `key` is given). Undo starts fresh; nothing earlier is overwritten. */
  async open(w: Work, label?: string, key = newId('work')) {
    await this.saveNow();
    this.stop();
    this.candidate = null;
    this.key = key;
    this.work = this.normalize(w);
    this.rev++;
    this.past = []; this.future = [];
    this.sel.clear();
    this.cursorBar = 0;
    this.drums = { kind: 'mine' };
    this.view = 'studio';
    player.setVoices(this.work.voices);
    player.metronome = this.work.settings.metronome;
    this.setPref({ lastKey: key });
    await this.saveNow();
    if (label) this.say(label, 'info', 6000);
    this.emit();
  }
  async openKey(key: string) {
    const w = await db.loadWork(key);
    if (!w) { this.say('找不到這個作品', 'warn'); return; }
    await this.open(w, undefined, key);
  }
  async removeWork(key: string) {
    const rec = this.works.find((x) => x.key === key);
    const ok = await this.ask('刪除作品', [{ id: 'del', label: '刪除', danger: true }, { id: 'no', label: '取消', primary: true }], `「${rec?.title ?? ''}」會從這台裝置刪除。這個動作不能復原。`);
    if (ok !== 'del') return;
    await db.deleteWork(key);
    this.works = await db.listWorks();
    if (key === this.key) { this.view = 'start'; this.setPref({ lastKey: undefined }); }
    this.emit();
  }
  async saveAsNew() {
    await this.saveNow();
    const copy: Work = { ...structuredClone(this.work), id: newId('rw'), title: `${this.work.title} 另一版`.slice(0, 120), createdAt: Date.now() };
    await this.open(copy, '已另存成新作品，原本那個還在');
  }
  rename(title: string) { const t = title.trim().slice(0, 120); if (t && t !== this.work.title) this.commit({ ...this.work, title: t }, '改名'); }
  goStart() { this.stop(); void this.saveNow(); this.view = 'start'; this.emit(); }

  // ── starting points ──
  async startBlank(bars = 2) { await this.open(newWork('我的節奏', 'paper', bars, 96), '空白的兩小節：按鍵盤 1234 / QWER / ASDF / ZXCV 或點鼓墊敲敲看'); }
  async startGroove(id: string, variant = 0) {
    const { work, notes } = workFromGroove(id, variant);
    await this.open({ ...work, title: `${grooveById(id)?.name ?? '鼓點'} 改編` }, [`從「${grooveById(id)?.name}」開始：這就是 01／02 會播的那段，現在每一下都能改`, ...notes].join(' '));
  }
  async startWizard(fromMusic = false) {
    if (!fromMusic || !this.work.accompaniment) await this.open(newWork('精靈做的節奏', 'paper', 2, 96));
    this.amend({ ...this.work, wizard: { step: 'listen', chosen: [], start: null } });
  }

  // ── import ──
  async importFile(f: File) {
    if (f.size > 40 * 1024 * 1024) { this.say('檔案超過 40 MB，無法開啟', 'error'); return; }
    let text: string;
    try { text = await f.text(); } catch { this.say('無法讀取這個檔案', 'error'); return; }
    await this.importText(text, f.name);
  }
  async importText(text: string, fileName = '') {
    let head: { format?: unknown } = {};
    try { head = JSON.parse(text) as { format?: unknown }; } catch { this.say('檔案損毀：不是有效的 JSON', 'error'); return; }
    if (head.format === 'wild-rhythm') { await this.importRhythmText(text, fileName); return; }
    if (head.format === 'wild-music') { await this.importMusicText(text, fileName); return; }
    if (typeof head.format === 'string' && head.format.startsWith('claude.wild-composer.rhythm')) {
      const r = readBackup(text);
      if (!r.ok) { this.say(`備份不能還原：${r.errors[0]}`, 'error', 7000); return; }
      await this.open({ ...r.work, id: newId('rw') }, `已從備份還原「${r.work.title}」（另開一個作品）`);
      return;
    }
    this.say('看不懂這個檔案：可以匯入 .wild-rhythm.json（節奏）、.wild.json（音樂）或 03 的備份', 'warn', 7000);
  }

  /** A WRF: into this work as a new pattern (or as a new work from the start page). */
  async importRhythmText(text: string, fileName = '') {
    const r = parseWrf(text);
    if (!r.ok) { this.say(`不能匯入節奏：${r.errors.slice(0, 2).join('；')}`, 'error', 7000); return; }
    let asNew = this.view === 'start';
    if (!asNew && r.doc.tempoBpm !== this.work.tempoBpm) {
      // never change a tempo silently: a new work keeps the file's tempo; this work keeps its own
      const id = await this.ask('速度不一樣', [
        { id: 'new', label: `另開成新作品（${r.doc.tempoBpm} BPM）`, hint: '節奏檔的一切原樣保留', primary: true },
        { id: 'here', label: `放進這個作品（${this.work.tempoBpm} BPM）`, hint: '拍點不變，聽起來會快一點或慢一點；之後匯出的速度是這個作品的速度' },
        { id: 'no', label: '取消' },
      ], `「${r.doc.title || '這個節奏'}」是 ${r.doc.tempoBpm} BPM，這個作品是 ${this.work.tempoBpm} BPM。`);
      if (!id || id === 'no') return;
      asNew = id === 'new';
    }
    if (asNew) {
      const { work, notes } = workFromWrf(r.doc, fileName);
      await this.open(work, [`已開啟「${r.doc.title || '節奏'}」`, ...notes, ...r.warnings].join(' '));
      return;
    }
    const exists = this.work.patterns.some((p) => p.id === r.doc.id);
    const doc = exists ? { ...r.doc, id: newId('pat') } : r.doc;
    const { voices, pattern, notes } = fromWrf(doc, this.work.voices, { fileName });
    this.commit({ ...this.work, voices, patterns: [...this.work.patterns, pattern], activeId: pattern.id }, `匯入節奏「${pattern.name}」`);
    this.say([`「${pattern.name}」加進來了（原本的節奏都還在）`, ...notes, ...r.warnings].join(' '), notes.length ? 'warn' : 'info', 7000);
  }

  /** A WMF: the music to play along with (notes kept exactly; its own drums kept for comparison). */
  async importMusicText(text: string, fileName = '', source: 'file' | '01' | '02' | '04' = 'file') {
    const r = parseWild(text);
    if (!r.ok || !r.project) { this.say(`不能匯入音樂：${r.errors.slice(0, 2).join('；')}`, 'error', 7000); return; }
    await this.setAccompaniment(r.project, source, fileName);
  }
  async setAccompaniment(p: Project, tool: 'file' | '01' | '02' | '04' | 'demo', fileName = '') {
    const acc = accompanimentFrom(p, { tool, fileName });
    if (this.view === 'start') {
      const w = newWork(p.title || '跟著音樂', 'paper', 2, p.tempoBpm);
      await this.open({ ...w, accompaniment: acc }, `「${acc.title}」當伴奏了：按播放，跟著敲`);
      return;
    }
    const tempo = p.tempoBpm !== this.work.tempoBpm ? await this.ask('速度不一樣', [
      { id: 'music', label: `用音樂的 ${p.tempoBpm} BPM`, primary: true },
      { id: 'keep', label: `維持節奏的 ${this.work.tempoBpm} BPM`, hint: '音樂會跟著變快或變慢' },
    ]) : 'music';
    if (!tempo) return;
    this.commit({ ...this.work, accompaniment: acc, tempoBpm: tempo === 'music' ? p.tempoBpm : this.work.tempoBpm }, `伴奏：${acc.title}`);
    this.say(`「${acc.title}」當伴奏了${acc.groove ? '：它原本的鼓也留著，可以在比較區切換聽' : ''}`, 'info', 6000);
  }
  removeAccompaniment() { if (this.work.accompaniment) { this.drums = { kind: 'mine' }; this.commit({ ...this.work, accompaniment: null }, '拿掉伴奏'); } }
  setMusicGain(v: number) { if (this.work.accompaniment) { this.amend({ ...this.work, accompaniment: { ...this.work.accompaniment, gain: v } }); player.setMusicGain(v); } }

  // ── hand-overs (01 / 02 / 04 ⇄ 03) ──
  async receiveHandoff(): Promise<boolean> {
    const want = handoffFromHash();
    if (!want) return false;
    clearHandoffHash();
    const h = takeHandoff(want.id);
    if (!h) { this.say('沒有收到作品（可能已經打開過了）。也可以用「匯入」打開檔案。', 'warn', 6000); return true; }
    await this.receive(h);
    return true;
  }
  /** Music and/or a rhythm from another tool: a NEW work here (the other tool's work is never changed). */
  async receive(h: Handoff) {
    const notes: string[] = [];
    let w = newWork(h.title || '帶來的節奏', 'paper', 2, 96);
    if (h.wmf) {
      const r = parseWild(h.wmf);
      if (r.ok && r.project) {
        const tool = h.from === '03' || h.from === '06' || h.from === '07' || h.from === '08' ? 'file' : h.from;
        w = { ...newWork(r.project.title || h.title, 'paper', 2, r.project.tempoBpm), accompaniment: accompanimentFrom(r.project, { tool }) };
      } else notes.push('音樂沒有帶過來（檔案有問題）');
    }
    if (h.wrf) {
      const r = parseWrf(h.wrf);
      if (r.ok) {
        const imp = fromWrf(r.doc, w.voices, { replacePads: true });
        const pattern = { ...imp.pattern, name: '原版' };
        w = { ...w, voices: imp.voices, patterns: [pattern], activeId: pattern.id, tempoBpm: w.accompaniment ? w.tempoBpm : r.doc.tempoBpm };
        notes.push(...imp.notes);
      } else notes.push(`節奏沒有帶過來：${r.errors[0]}`);
    }
    if (h.back) {
      if (h.back.tool === '04') w = { ...w, return04: { songId: h.back.songId ?? '', clipId: h.back.clipId ?? null, sectionId: h.back.sectionId ?? null, title: h.back.title ?? h.title }, extensions: { ...(w.extensions ?? {}), back: h.back } };
      else if (h.back.tool === '01' || h.back.tool === '02') w = { ...w, returnTo: { tool: h.back.tool, title: h.back.title ?? h.title, workKey: h.back.key }, extensions: { ...(w.extensions ?? {}), back: h.back } };
    }
    const from = h.from === '04' ? '04 的鼓片段' : h.from === '01' ? '01 的作品' : h.from === '02' ? '02 的作品' : h.from === '05' ? '05 旋律花園的旋律' : '帶來的節奏';
    await this.open(w, [`從${from}開始：${w.accompaniment ? '音樂當伴奏，' : ''}改好後按上方「帶回 ${h.back?.tool ?? h.from}」`, ...notes].join(' '));
  }

  get backTool(): '01' | '02' | '04' | null { return this.work.return04 ? '04' : this.work.returnTo?.tool ?? null; }

  /** 「帶回」: the active pattern goes back to where it came from (01 / 02 replace only their groove; 04 previews). */
  async sendBack(tool: '01' | '02' | '04' = this.backTool ?? '01'): Promise<{ opened: boolean; files: Array<{ name: string; blob: Blob }> }> {
    this.stop();
    await this.saveNow();
    const back = (this.work.extensions?.back as Handoff['back']) ?? undefined;
    const sameTool = back?.tool === tool;
    const wrf = serializeWrf(toWrf(this.work, this.pattern));
    // the music travels back unchanged (01 / 02 open it as a new work only if the original is gone)
    let wmf = '';
    if (tool !== '04') {
      const p: Project = this.work.accompaniment ? this.work.accompaniment.wmf : { ...newProject(this.work.title), tempoBpm: this.work.tempoBpm };
      wmf = exportWild(this.groovedProject(p));
    }
    const url = DEV ? null : toolUrl(tool);
    if (url) {
      try {
        const h = putHandoff({ from: '03', title: this.work.title, wmf, wrf, intent: 'free', back: sameTool ? back : undefined });
        location.assign(`${url}#handoff=${h.id}`);
        return { opened: true, files: [] };
      } catch { /* storage full: files */ }
    }
    const files = [{ name: safeFileName(this.pattern.name === '原版' ? this.work.title : `${this.work.title}-${this.pattern.name}`, '.wild-rhythm.json'), blob: new Blob([wrf], { type: 'application/json' }) }];
    if (wmf) files.push({ name: safeFileName(this.work.title, '.wild.json'), blob: new Blob([wmf], { type: 'application/json' }) });
    return { opened: false, files };
  }
  /** A WMF whose groove companion plays this rhythm (the notes are not touched). */
  groovedProject(p: Project): Project {
    const own = (p.extensions?.[CORE_EXT] as Record<string, unknown> | undefined) ?? {};
    const prev = (own.groove as Record<string, unknown> | undefined) ?? {};
    const rhythm = rhythmFromWrf(toWrf(this.work, this.pattern), '03 RHYTHM STAMP');
    return { ...p, extensions: { ...(p.extensions ?? {}), [CORE_EXT]: { ...own, groove: { preset: 'velvet', variant: 0, swing: null, density: 1, dynamics: 0.5, volume: 0.6, ...prev, on: true, version: 1, rhythm } } } };
  }

  // ── audio / transport ──
  async ensureAudio(): Promise<boolean> {
    const ok = await player.ensure();
    if (!ok) this.say('瀏覽器還沒允許播放聲音：再按一次播放', 'warn');
    player.setVoices(this.work.voices);
    player.setListen(this.listen);
    player.setMusicGain(this.work.accompaniment?.gain ?? 0.8);
    return ok;
  }
  /** The drum source the transport plays right now. */
  currentDrums(): DrumSource | null {
    const c = this.candidate;
    if (c && c.listen === 'B' && c.options[c.index]) return drumSource(c.options[c.index].pattern, c.options[c.index].voices ?? this.work.voices);
    if (c && c.listen === 'A') return drumSource(c.base, this.work.voices);
    if (this.drums.kind === 'orig') return null;
    if (this.drums.kind === 'pattern') { const id = this.drums.id; const p = this.work.patterns.find((x) => x.id === id); if (p) return drumSource(p, this.work.voices); }
    if (this.drums.kind === 'chain') return drumSource(this.drums.p, this.work.voices);
    return drumSource(this.pattern, this.work.voices);
  }
  private plan = () => {
    const d = this.currentDrums();
    // the cycle covers the active pattern even while another source is heard, so switching never jumps
    const len = Math.max(d?.length ?? 0, this.pattern.lengthTicks);
    return makePlan(this.work.tempoBpm, d ?? { hits: [], length: len }, this.musicOverride ?? this.work.accompaniment, true);
  };
  async togglePlay() { if (this.playing) this.stop(); else await this.play(); }
  /** Pick the bar stamps / paste land on; while playing, the transport jumps there (from its downbeat). */
  seekBar(bar: number) {
    this.cursorBar = Math.max(0, Math.min(this.pattern.lengthTicks / BAR - 1, bar));
    if (this.playing && !this.recording) {
      const orig = this.drums.kind === 'orig' && !this.candidate;
      player.play(this.plan, this.cursorBar * BAR, false, this.currentDrums(), orig);
    }
    this.emit();
  }
  async play(from = this.cursorBar * BAR) {
    if (!(await this.ensureAudio())) return;
    this.lookback.clear();
    const orig = this.drums.kind === 'orig' && !this.candidate;
    player.play(this.plan, from, false, this.currentDrums(), orig);
  }
  stop() {
    const pos = player.now();
    if (pos && !pos.inCountIn) this.lastLin = pos.cycleIdx * player.cycle + pos.cycle;
    if (this.recording) this.finishRecording(true);
    player.stop();
    this.playing = false;
    this.emit();
  }
  panic() { this.stop(); player.panic(); this.pressed.clear(); }
  setListen(l: Listen) { this.listen = l; player.setListen(l); this.emit(); }
  /** Hear another drum source: lands at the next bar line while playing. */
  pickDrums(d: DrumPick) {
    this.drums = d;
    if (this.playing && !this.candidate) {
      const at = player.switchTo(this.currentDrums(), d.kind === 'orig');
      if (at !== null) this.say(`下一小節換成${d.kind === 'orig' ? '原本的鼓' : d.kind === 'mine' ? '我的節奏' : `「${this.work.patterns.find((p) => p.id === (d as { id: string }).id)?.name ?? ''}」`}`, 'info', 1800);
    }
    this.emit();
  }
  setTempo(bpm: number) { const b = Math.max(40, Math.min(240, Math.round(bpm))); if (b !== this.work.tempoBpm) this.commit({ ...this.work, tempoBpm: b }, `速度 ${b}`); }

  // ── pads (live) ──
  /** A pad press (pointer or key). `vel` overrides the velocity mode (pressure, position). */
  pad(index: number, vel?: number, voiceId?: string) {
    const v = voiceId ? this.work.voices.find((x) => x.id === voiceId) : this.work.voices.find((x) => x.pad === index);
    if (!v) return;
    const velocity = vel ?? VELOCITY_OF[this.work.settings.velocity];
    if (!engine.running) void this.ensureAudio().then((ok) => { if (ok) player.hitPad(v, velocity); });
    else player.hitPad(v, velocity);
    this.lit.set(v.id, performance.now() + 120);
    this.emitLight();
    if (this.calib?.running && engine.ctx) { this.calib.taps.push(engine.ctx.currentTime); return; }
    if (this.recording && this.rec) {
      const pos = player.now();
      if (pos) { const done = this.rec.press(v.id, pos, velocity); if (done) this.commitTake(done); }
    } else if (this.jam && this.playing) {
      const pos = player.now();
      if (pos && !pos.inCountIn) {
        const lin = pos.cycleIdx * player.cycle + pos.cycle;
        this.lookback.push({ voiceId: v.id, lin, velocity, tick: pos.cycle % this.pattern.lengthTicks });
        this.lastLin = lin;
        this.emit();
      }
    }
  }
  padDown(key: string): boolean { if (this.pressed.has(key)) return false; this.pressed.add(key); return true; }
  padUp(key: string) { this.pressed.delete(key); }
  releaseAll() { this.pressed.clear(); }

  // ── recording ──
  async toggleRecord() { if (this.recording) this.finishRecording(true); else await this.startRecording(); }
  async startRecording(replaceVoice: string | null = this.recReplace) {
    if (!(await this.ensureAudio())) return;
    this.cancelCandidate();
    this.drums = { kind: 'mine' };
    const st = this.work.settings;
    const latency = this.latencyTicks();
    this.rec = new Recorder(this.pattern.lengthTicks, latency);
    this.recReplace = replaceVoice;
    this.recReplaced = false;
    this.recording = true;
    player.recCueEvery = this.pattern.lengthTicks;
    player.play(this.plan, 0, st.countIn, this.currentDrums(), false);
    this.say(st.countIn ? '先數一小節，然後開始錄。每繞一圈會存成一次（可以復原）' : '開始錄了：每繞一圈會存成一次（可以復原）', 'info', 3500);
    this.emit();
  }
  private onTick() {
    if (!this.recording || !this.rec) return;
    const pos = player.now();
    if (!pos) return;
    const done = this.rec.advance(pos);
    if (done) this.commitTake(done);
    if (!this.work.settings.loopRecord && this.rec && this.rec.passes >= 1 && !pos.inCountIn) this.finishRecording(true);
  }
  private commitTake(pass: Pass) {
    const replace = this.recReplace && !this.recReplaced ? new Set([this.recReplace]) : null;
    if (replace) this.recReplaced = true;
    const n = this.pattern.takes.length + 1;
    const latency = this.rec?.latencyTicks ?? 0;
    const { p } = commitPass(this.pattern, pass, `第 ${n} 次錄音`, replace, latency);
    this.commit(replacePattern(this.work, p), `錄音：第 ${n} 次（${pass.hits.length} 下）`);
  }
  finishRecording(stopTransport: boolean) {
    const rec = this.rec;
    this.rec = null;
    this.recording = false;
    player.recCueEvery = 0;
    if (rec) { const last = rec.finish(); if (last) this.commitTake(last); }
    if (stopTransport && player.playing) player.stop();
    this.emit();
  }
  setRecReplace(id: string | null) { this.recReplace = id; this.emit(); }
  /** Take one recording pass away (its hits only; every other take and edit stays). */
  removeTake(id: string) {
    const t = this.pattern.takes.find((x) => x.id === id);
    if (!t) return;
    this.setPattern(dropTake(this.pattern, id), `拿掉「${t.label}」`);
  }

  // ── canvas editing ──
  select(ids: string[], add = false) {
    if (!add) this.sel.clear();
    for (const id of ids) { if (add && this.sel.has(id)) this.sel.delete(id); else this.sel.add(id); }
    this.emit();
  }
  clearSel() { if (this.sel.size) { this.sel.clear(); this.emit(); } }
  addHitAt(voiceId: string, tick: number, vel?: number) {
    const t = snapTick(tick, this.work.settings.grid);
    if (t < 0 || t >= this.pattern.lengthTicks) return;
    const r = addHit(this.pattern, voiceId, t, vel ?? VELOCITY_OF[this.work.settings.velocity]);
    this.setPattern(r.p, '加一下');
    const v = this.work.voices.find((x) => x.id === voiceId);
    if (v && engine.running && !this.playing) player.hitPad(v, r.hit.velocity);
  }
  removeHitIds(ids: string[], label = '刪掉') { if (ids.length) this.setPattern(removeHits(this.pattern, new Set(ids)), label); }
  deleteSel() { this.removeHitIds([...this.sel], `刪掉 ${this.sel.size} 下`); }
  moveSel(dt: number, rowDelta: number, ids = [...this.sel]) {
    if (!ids.length || (!dt && !rowDelta)) return;
    this.setPattern(moveHits(this.pattern, new Set(ids), dt, rowDelta, this.rows.map((v) => v.id), 0), rowDelta ? '換到別的聲音' : '移動');
  }
  nudgeSel(dir: -1 | 1) { const g = this.gridTicks || 30; this.moveSel(dir * g, 0); }
  setSelVelocity(v: number) { if (this.sel.size) this.setPattern(setVelocity(this.pattern, this.sel, () => v), '力度'); }
  accentSel() {
    if (!this.sel.size) return;
    const hs = this.pattern.hits.filter((h) => this.sel.has(h.id));
    const strong = hs.every((h) => h.velocity >= 0.9);
    this.setPattern(setVelocity(this.pattern, this.sel, () => (strong ? 0.62 : 0.97)), strong ? '取消重音' : '重音');
  }
  muteSel() { if (this.sel.size) this.setPattern(toggleMute(this.pattern, this.sel), '靜音／取消靜音'); }
  lockSel() {
    if (!this.sel.size) return;
    const all = this.pattern.hits.filter((h) => this.sel.has(h.id)).every((h) => h.locked);
    this.setPattern({ ...this.pattern, hits: this.pattern.hits.map((h) => (this.sel.has(h.id) ? { ...h, locked: !all || undefined } : h)) }, all ? '解除鎖定' : '鎖定');
  }
  restoreSel() {
    const ids = this.sel.size ? this.sel : new Set(this.pattern.hits.filter((h) => h.raw !== undefined).map((h) => h.id));
    if (!ids.size) { this.say('沒有錄音的原始時間可以回去', 'warn'); return; }
    this.setPattern(restoreRaw(this.pattern, ids), '回到原本敲的時間');
  }
  copySel() { const c = copyHits(this.pattern, this.sel); if (c) { this.clip = c; this.say(`複製了 ${this.sel.size} 下`); } }
  paste(at = this.cursorBar * BAR) {
    if (!this.clip) return;
    const r = pasteHits(this.pattern, this.clip, at);
    this.setPattern(r.p, '貼上');
    this.sel = new Set(r.ids);
    if (r.dropped) this.say(`有 ${r.dropped} 下超過結尾，沒有貼上`, 'warn');
    this.emit();
  }
  repeatBar(from = this.cursorBar) { if (this.pattern.lengthTicks > BAR) this.setPattern(repeatBar(this.pattern, from), `第 ${from + 1} 小節複製到其他小節`); }
  setBars(bars: number) {
    if (bars * BAR === this.pattern.lengthTicks) return;
    this.setPattern(resizePattern(this.pattern, bars, 'loop'), `長度 ${bars} 小節`);
  }
  clearPattern() { if (this.pattern.hits.length) this.setPattern({ ...this.pattern, hits: [] }, '清空'); }

  // ── voices / kit ──
  setVoice(id: string, patch: Partial<PadVoice>, label?: string) {
    const next = { ...this.work, voices: this.work.voices.map((v) => (v.id === id ? { ...v, ...patch } : v)) };
    if (label) this.commit(next, label); else this.amend(next);
  }
  setKit(kitId: string) {
    if (kitId === this.work.kitId) return;
    this.commit({ ...this.work, kitId, voices: applyKit(this.work.voices, this.work.kitId, kitId) }, `鼓組：${kitById(kitId).name}`);
  }
  resetPads() { this.commit({ ...this.work, voices: [...kitVoices(this.work.kitId), ...this.work.voices.filter((v) => v.pad < 0)] }, '鼓墊回到鼓組原本的聲音'); }

  // ── patterns / family ──
  setActive(id: string) {
    if (id === this.work.activeId) return;
    this.cancelCandidate();
    this.amend({ ...this.work, activeId: id });
    this.drums = { kind: 'mine' };
    if (this.playing) player.switchTo(this.currentDrums(), false);
    this.sel.clear();
    this.emit();
  }
  makeVersion(role: Exclude<FamilyRole, 'original' | 'variant'>) {
    const root = this.familyRoot(this.pattern);
    const p = FAMILY_MAKERS[role](root, this.work.voices);
    this.commit({ ...this.work, patterns: [...this.work.patterns, p], activeId: p.id }, `長出${FAMILY_NAMES[role]}`);
    this.say(`「${p.name}」從「${root.name}」長出來了；原版沒有改變`);
  }
  familyRoot(p: Pattern): Pattern {
    let cur = p;
    for (let i = 0; i < 20 && cur.parentId; i++) { const up = this.work.patterns.find((x) => x.id === cur.parentId); if (!up) break; cur = up; }
    return cur;
  }
  duplicatePattern() {
    const p = this.pattern;
    const copy: Pattern = { ...structuredClone(p), id: newId('pat'), name: `${p.name} 變體`, parentId: p.id, familyRole: 'variant', lineage: { op: 'copy', label: '複製', from: p.id }, takes: [], createdAt: Date.now() };
    this.commit({ ...this.work, patterns: [...this.work.patterns, copy], activeId: copy.id }, '複製成變體');
  }
  renamePattern(id: string, name: string) { const n = name.trim().slice(0, 60); if (n) this.commit({ ...this.work, patterns: this.work.patterns.map((p) => (p.id === id ? { ...p, name: n } : p)) }, '改名'); }
  async deletePattern(id: string) {
    if (this.work.patterns.length <= 1) { this.say('至少要留一段節奏', 'warn'); return; }
    const p = this.work.patterns.find((x) => x.id === id);
    const ok = await this.ask('刪掉這段節奏？', [{ id: 'del', label: '刪掉', danger: true }, { id: 'no', label: '取消', primary: true }], `「${p?.name ?? ''}」會從這個作品拿掉（可以復原）。從它長出來的版本會保留。`);
    if (ok !== 'del') return;
    const rest = this.work.patterns.filter((x) => x.id !== id).map((x) => (x.parentId === id ? { ...x, parentId: p?.parentId ?? null } : x));
    this.commit({ ...this.work, patterns: rest, activeId: this.work.activeId === id ? rest[0].id : this.work.activeId }, `刪掉「${p?.name}」`);
  }
  newPatternFromGroove(id: string) {
    const g = grooveById(id);
    if (!g) return;
    const r = grooveToPattern(g, 0, this.work.voices, false);
    this.commit({ ...this.work, voices: r.voices, patterns: [...this.work.patterns, r.pattern], activeId: r.pattern.id }, `加入鼓點「${g.name}」`);
    if (r.notes.length) this.say(r.notes.join(' '), 'info', 6000);
  }
  addEmptyPattern() {
    const p = newPattern('新的節奏', this.pattern.lengthTicks / BAR);
    this.commit({ ...this.work, patterns: [...this.work.patterns, p], activeId: p.id }, '新的空白節奏');
  }

  // ── candidates ──
  setCandidate(c: Candidate | null, autoplay = true) {
    this.candidate = c;
    if (c && this.playing) player.switchTo(this.currentDrums(), false, false);
    else if (c && autoplay && !this.recording) void this.play();
    if (!c && this.playing) player.switchTo(this.currentDrums(), this.drums.kind === 'orig', false);
    this.emit();
  }
  pickOption(i: number) {
    const c = this.candidate;
    if (!c || !c.options[i]) return;
    this.candidate = { ...c, index: i, listen: 'B' };
    if (this.playing) player.switchTo(this.currentDrums(), false);
    this.emit();
  }
  setCandListen(l: 'A' | 'B') {
    const c = this.candidate;
    if (!c) return;
    this.candidate = { ...c, listen: l };
    if (this.playing) player.switchTo(this.currentDrums(), false);
    this.emit();
  }
  /** Live slider: re-make from the SAME source (never from a previous result). */
  setCandParam(k: string, v: number | string) {
    const c = this.candidate;
    if (!c?.remake) return;
    const params = { ...(c.params ?? {}), [k]: v };
    const options = c.remake(c.base, params);
    this.candidate = { ...c, params, options, index: Math.min(c.index, options.length - 1), listen: 'B' };
    if (this.playing) player.switchTo(this.currentDrums(), false, true);
    this.emit();
  }
  cancelCandidate() { if (this.candidate) this.setCandidate(null); }
  acceptCandidate() {
    const c = this.candidate;
    if (!c) return;
    if (this.candStale) { this.say('作品在這之後換了一段節奏，這個候選已經不適用', 'warn'); this.setCandidate(null); return; }
    const o = c.options[c.index];
    this.candidate = null;
    const p = { ...o.pattern, id: c.base.id };
    this.commit({ ...replacePattern(this.work, p), voices: o.voices ?? this.work.voices }, `${c.label}：${o.label}`);
    if (this.playing) player.switchTo(this.currentDrums(), false);
    this.emit();
  }

  /** Ghost-preview a stamp at a position; the candidate offers 疊上去 / 取代. */
  previewStamp(s: Stamp, at = this.stampAt(s)) {
    const base = this.pattern;
    const make = (mode: StampMode) => stampInto(base, this.work.voices, s, at, mode);
    const ov = make('overlay'), rp = make('replace');
    const note = (r: ReturnType<typeof make>) => [r.missing.length ? `這裡沒有 ${r.missing.join('、')} 的聲音` : '', r.cut ? `${r.cut} 下超過結尾沒有蓋上` : '', r.merged ? `${r.merged} 下和原本的重疊，合成一下` : ''].filter(Boolean).join('，');
    const options: CandOption[] = s.rest
      ? [{ id: 'rest', label: '留白', note: `${rp.replaced} 下變安靜（還在，可以再打開）`, pattern: rp.p }]
      : [
        { id: 'overlay', label: '疊上去', note: note(ov) || '原本的都留著', pattern: ov.p },
        { id: 'replace', label: '取代這段', note: note(rp) || `這段裡同樣的聲音換成印章（${rp.replaced} 下被換掉）`, pattern: rp.p },
      ];
    const ghost = new Set<string>([...ov.added]);
    this.setCandidate({ kind: 'stamp', title: `印章「${s.name}」 · 第 ${Math.floor(at / BAR) + 1} 小節`, base, baseRev: this.rev, options, index: 0, listen: 'B', ghost, label: `蓋印章「${s.name}」` });
  }
  /** Where a stamp lands: the cursor bar; stamps shorter than a bar land at its end (fills, stops). */
  stampAt(s: Stamp): number {
    const bar = this.cursorBar * BAR;
    if (s.lengthTicks >= BAR || s.rest) return bar;
    return s.family === 'fill' || s.family === 'stop' ? bar + BAR - s.lengthTicks : bar;
  }
  toggleFav(id: string) {
    const f = new Set(this.favStamps);
    if (f.has(id)) f.delete(id); else f.add(id);
    this.setPref({ favStamps: [...f] });
  }

  // ── wizard ──
  wizGo(step: WizardStep) { if (this.work.wizard) { this.cancelCandidate(); this.amend({ ...this.work, wizard: { ...this.work.wizard, step } }); } }
  wizNext() { const w = this.work.wizard; if (!w) return; const i = WIZARD_STEPS.indexOf(w.step); if (i < WIZARD_STEPS.length - 1) this.wizGo(WIZARD_STEPS[i + 1]); else this.wizClose(); }
  wizBack() { const w = this.work.wizard; if (!w) return; const i = WIZARD_STEPS.indexOf(w.step); if (i > 0) this.wizGo(WIZARD_STEPS[i - 1]); }
  wizClose() { this.cancelCandidate(); this.amend({ ...this.work, wizard: null }); this.say('精靈關起來了：作品都在，工作室裡可以繼續做'); }
  wizChoose(ids: string[]) { if (this.work.wizard) this.amend({ ...this.work, wizard: { ...this.work.wizard, chosen: ids } }); }

  // ── P1: 剛剛那段我要 ─────────────────────────────
  setJam(on: boolean) { this.jam = on; if (!on) this.lookback.clear(); this.say(on ? `即興模式：播放時會暫存最近 ${this.work.settings.lookback} 小節你敲的鼓墊（只在這個頁面裡，不會錄麥克風）` : '即興模式關了，暫存清掉了', 'info', 3500); this.emit(); }
  get lookbackNow(): number { const pos = this.playing ? player.now() : null; return pos && !pos.inCountIn ? pos.cycleIdx * player.cycle + pos.cycle : this.lastLin; }
  /** How many presses the window holds now (the panel shows it). */
  lookbackCount(bars = this.work.settings.lookback): number { return this.lookback.inWindow(this.lookbackNow, bars).length; }
  keepLookback(bars = this.work.settings.lookback) {
    const lat = this.latencyTicks();
    const raw = this.lookback.capture(this.lookbackNow, bars, this.pattern.lengthTicks, lat);
    if (!raw.length) { this.say(`最近 ${bars} 小節沒有敲到鼓墊`, 'warn'); return; }
    const n = this.pattern.takes.length + 1;
    const { p } = commitPass(this.pattern, { key: 'lookback', index: n, voiceIds: [...new Set(raw.map((h) => h.voiceId))], hits: raw }, `剛剛那段（最近 ${bars} 小節）`, null, lat);
    this.commit(replacePattern(this.work, p), `剛剛那段我要：${raw.length} 下`);
    this.say(`存下來了：最近 ${bars} 小節的 ${raw.length} 下，成為一次錄音（可以復原、可以單獨拿掉）`, 'info', 4000);
  }

  // ── P1: 延遲校正 ─────────────────────────────
  /** Latency belongs to this device (output + your reaction), not to a work: every work records with it. */
  latencyTicks(): number { const d = this.settings; return d.latencyOn && d.latencyMs ? msToTicks(d.latencyMs, this.work.tempoBpm) : 0; }
  async startCalibration() {
    if (!(await this.ensureAudio())) return;
    this.stop();
    const ctx = engine.ctx, g = engine.graph;
    if (!ctx || !g) return;
    const beatSec = 0.6; // 100 BPM
    const t0 = ctx.currentTime + 0.4;
    const clicks = Array.from({ length: 12 }, (_, i) => t0 + i * beatSec);
    for (const [i, t] of clicks.entries()) playClick(g, 'wood', t, i % 4 === 0, g.input);
    this.calib = { clicks, taps: [], running: true, result: null, beatSec };
    this.emit();
    const end = clicks[clicks.length - 1] + 0.5;
    const finish = () => {
      if (!this.calib || this.calib.clicks !== clicks) return;
      if ((engine.ctx?.currentTime ?? end) < end) { setTimeout(finish, 100); return; }
      this.calib = { ...this.calib, running: false, result: analyzeTaps(clicks, this.calib.taps, beatSec) };
      this.emit();
    };
    setTimeout(finish, (end - ctx.currentTime) * 1000);
  }
  /** A tap during calibration (any key / Space / pad). */
  calibTap() { if (this.calib?.running && engine.ctx) { this.calib.taps.push(engine.ctx.currentTime); this.emit(); } }
  closeCalibration(use: boolean) {
    const r = this.calib?.result;
    if (use && r?.ok) { this.setPref({ latencyMs: r.offsetMs, latencyOn: true }); this.say(`之後的錄音會提早 ${r.offsetMs} ms（每次錄音也留著沒校正的時間）`, 'info', 4000); }
    this.calib = null;
    this.emit();
  }
  /** A compensated take: back to the time as played, or compensated again (only hits still where the take put them). */
  setTakeCompensation(takeId: string, on: boolean) {
    const p = this.pattern;
    const t = p.takes.find((x) => x.id === takeId);
    if (!t?.latencyTicks) return;
    const L = p.lengthTicks;
    const played = new Map(t.raw.map((r) => [r.id, r.tick]));
    const hits = p.hits.map((h) => {
      if (h.takeId !== takeId || h.raw === undefined || h.tick !== h.raw || !played.has(h.id)) return h;
      const pt = played.get(h.id)!;
      const tick = on ? (((pt - t.latencyTicks!) % L) + L) % L : pt;
      return { ...h, tick, raw: tick };
    });
    this.setPattern({ ...p, hits, takes: p.takes.map((x) => (x.id === takeId ? { ...x, compensated: on } : x)) }, on ? `「${t.label}」用校正後的時間` : `「${t.label}」用原本敲的時間`);
  }

  // ── P1: 我的印章 ─────────────────────────────
  get myStamps(): Stamp[] { return readMyStamps(this.settings.myStamps); }
  private keepStamp(st: Stamp | null) {
    if (!st) { this.say('這裡沒有可以收的聲音', 'warn'); return; }
    const list = [st, ...this.myStamps].slice(0, MY_STAMP_LIMIT);
    this.setPref({ myStamps: list });
    this.say(`收進「我的印章」：${st.name}（${st.hits.length} 下）`, 'info', 3000);
  }
  stampFromSelection(name = '我選的那幾下') {
    const p = this.pattern;
    this.keepStamp(stampFromHits(p.hits.filter((h) => this.sel.has(h.id)), this.work.voices, name, { kind: 'mine', from: 'selection', work: this.work.title, pattern: p.name, at: Date.now() }));
  }
  stampFromBar(bar = this.cursorBar) {
    const p = this.pattern;
    this.keepStamp(stampFromHits(p.hits.filter((h) => h.tick >= bar * BAR && h.tick < (bar + 1) * BAR), this.work.voices, `${p.name} 第 ${bar + 1} 小節`, { kind: 'mine', from: 'bar', work: this.work.title, pattern: p.name, at: Date.now() }, bar * BAR, BAR));
  }
  stampFromTake(takeId: string) {
    const p = this.pattern;
    const t = p.takes.find((x) => x.id === takeId);
    if (!t) return;
    const hits = t.raw.map((r) => ({ ...r }));
    this.keepStamp(stampFromHits(hits, this.work.voices, `${t.label}（${this.work.title}）`, { kind: 'mine', from: 'take', work: this.work.title, pattern: p.name, take: t.label, at: Date.now() }, 0, Math.min(p.lengthTicks, 2 * BAR)));
  }
  removeMyStamp(id: string) { this.setPref({ myStamps: this.myStamps.filter((x) => x.id !== id) }); }
  renameMyStamp(id: string, name: string) { const n = name.trim().slice(0, 40); if (n) this.setPref({ myStamps: this.myStamps.map((x) => (x.id === id ? { ...x, name: n } : x)) }); }

  // ── P1: 連起來聽 ─────────────────────────────
  get chainPatterns(): Pattern[] { return this.chain.map((id) => this.work.patterns.find((p) => p.id === id)).filter((p): p is Pattern => !!p); }
  chainAdd(id: string) { if (this.chain.length < 12) { this.chain = [...this.chain, id]; this.emit(); } }
  chainRemove(i: number) { this.chain = this.chain.filter((_, j) => j !== i); this.emit(); }
  chainClear() { this.chain = []; if (this.drums.kind === 'chain') this.pickDrums({ kind: 'mine' }); this.emit(); }
  async playChain(boundaryAt: number | null = null) {
    const ps = this.chainPatterns;
    if (!ps.length) return;
    const full = chainPattern(ps);
    let p = full, label = ps.map((x) => x.name).join(' → ');
    if (boundaryAt !== null) {
      const w = boundary(ps, boundaryAt);
      if (!w) return;
      p = slice(full, w[0], w[1]);
      label = `${ps[boundaryAt].name} → ${ps[boundaryAt + 1].name}（交界）`;
    }
    this.cancelCandidate();
    this.stop();
    this.drums = { kind: 'chain', p, label };
    await this.play(0);
    this.emit();
  }
  async exportChainWav(o: Omit<WavOpts, 'master'>) {
    const ps = this.chainPatterns;
    if (!ps.length) return null;
    return this.exportWav(o, { ...chainPattern(ps), name: ps.map((x) => x.name).join('-') });
  }

  // ── P1: RHYTHM FIRST ─────────────────────────
  rfSet(patch: Partial<RfConfig>) {
    const keepEdits = !('voiceIds' in patch) && !('hitIds' in patch) && !('path' in patch);
    this.rf = { ...this.rf, ...patch, edits: patch.edits ?? (keepEdits ? this.rf.edits : {}) };
    this.refreshRf();
  }
  rfEdit(onsetId: string, e: NoteEdit | null) {
    const edits = { ...this.rf.edits };
    if (!e) delete edits[onsetId]; else edits[onsetId] = { ...(edits[onsetId] ?? {}), ...e };
    this.rf = { ...this.rf, edits };
    this.refreshRf();
  }
  get rfResult() { return rhythmToMelody(this.pattern, this.work.accompaniment, this.rf); }
  rfProject(): Project {
    const r = this.rfResult;
    return melodyProject(r.notes, this.pattern, this.work.accompaniment, `${this.work.title}・節奏長出的旋律`, this.work.tempoBpm, r.key);
  }
  private refreshRf() {
    if (this.rfHearing) {
      const wmf = this.rfProject();
      this.musicOverride = { title: wmf.title, source: { tool: 'file' }, wmf, gain: this.work.accompaniment?.gain ?? 0.8, groove: null };
      if (this.playing) player.refresh(this.currentDrums());
    }
    this.emit();
  }
  async rfListen(on: boolean) {
    this.rfHearing = on;
    if (!on) { this.musicOverride = null; if (this.playing) player.refresh(this.currentDrums()); this.emit(); return; }
    this.refreshRf();
    if (!this.playing) await this.play(0);
  }
  /** The melody as a new 01 work (the music kept, the rhythm as its groove). Nothing here changes. */
  async rfSendTo01(): Promise<{ opened: boolean; files: Array<{ name: string; blob: Blob }> }> {
    this.stop();
    await this.saveNow();
    const wmf = exportWild(this.groovedProject(this.rfProject()));
    const url = DEV ? null : toolUrl('01');
    if (url) {
      try {
        const h = putHandoff({ from: '03', title: `${this.work.title}・節奏長出的旋律`, wmf, intent: 'free' });
        location.assign(`${url}#handoff=${h.id}`);
        return { opened: true, files: [] };
      } catch { /* storage full: a file */ }
    }
    return { opened: false, files: [{ name: safeFileName(`${this.work.title}-節奏長出的旋律`, '.wild.json'), blob: new Blob([wmf], { type: 'application/json' }) }] };
  }
  async rfExportWav(): Promise<{ name: string; blob: Blob; seconds: number }> {
    const wmf = this.rfProject();
    const acc = { title: wmf.title, source: { tool: 'file' as const }, wmf, gain: this.work.accompaniment?.gain ?? 0.8, groove: null };
    const buf = await renderRhythm(this.work.tempoBpm, this.pattern, this.work.voices, acc, { withMusic: true, repeats: 1, tail: 'natural', master: this.settings.master ?? 0.7 });
    return { name: safeFileName(`${this.work.title}-節奏長出的旋律`, '.wav'), blob: new Blob([bufferToWav(buf).slice().buffer as ArrayBuffer], { type: 'audio/wav' }), seconds: buf.duration };
  }
  /** The other way: the onsets of the music's melody as a rhythm candidate on one voice. */
  rhythmFromMusic(role: import('../contracts/wrf').WrfRole = 'woodblock') {
    const acc = this.work.accompaniment;
    const v = this.work.voices.find((x) => x.role === role && x.pad >= 0) ?? this.work.voices.find((x) => x.role === role);
    if (!acc || !v) { this.say(acc ? '這個鼓組沒有這個聲音' : '先放進一段音樂', 'warn'); return; }
    const base = this.pattern;
    const on = onsetsFromMusic(acc, v.id, base.lengthTicks);
    if (!on.length) { this.say('音樂裡找不到旋律的音', 'warn'); return; }
    const added = on.map((o, i) => ({ id: newId('h'), voiceId: v.id, tick: o.tick, velocity: Math.round(o.velocity * 0.85 * 1000) / 1000, _i: i })).map(({ _i, ...h }) => h);
    const overlay = { ...base, hits: [...base.hits.filter((h) => h.voiceId !== v.id), ...added].sort((a, b) => a.tick - b.tick) };
    const only = { ...base, hits: added };
    this.setCandidate({ kind: 'sculpt', title: `旋律的節奏 → ${v.name}`, base, baseRev: this.rev, index: 0, listen: 'B', label: `旋律的節奏（${v.name}）`, options: [
      { id: 'layer', label: `加上${v.name}`, note: `${on.length} 下，時間照音樂裡旋律的起音（原本的${v.name}換掉，其他聲音留著）`, pattern: overlay },
      { id: 'only', label: '只留這個節奏', note: '只剩旋律的起音（其他聲音拿掉；不喜歡就按不要）', pattern: only },
    ] });
  }

  // ── P1: 分軌 ─────────────────────────────────
  async exportStems(o: Omit<WavOpts, 'master'>, p = this.pattern): Promise<{ name: string; blob: Blob; files: string[] }> {
    this.busy = 'wav';
    this.emit();
    try {
      const stems = await renderStems(this.work.tempoBpm, p, this.work.voices, this.work.accompaniment, { ...o, master: this.settings.master ?? 0.7 });
      const files = stems.map((x, i) => ({ name: safeFileName(`${String(i + 1).padStart(2, '0')}-${x.voice ? x.voice.name : '音樂'}`, '.wav'), data: bufferToWav(x.buf) }));
      const zip = zipFiles(files);
      return { name: safeFileName(`${this.work.title}-${p.name}-分軌`, '.zip'), blob: new Blob([zip.slice().buffer as ArrayBuffer], { type: 'application/zip' }), files: files.map((f) => f.name) };
    } finally { this.busy = null; this.emit(); }
  }

  // ── export ──
  exportWrf(p = this.pattern): { name: string; blob: Blob } {
    const text = serializeWrf(toWrf(this.work, p));
    const name = safeFileName(p.name === '原版' ? this.work.title : `${this.work.title}-${p.name}`, '.wild-rhythm.json');
    return { name, blob: new Blob([text], { type: 'application/json' }) };
  }
  exportMidi(p = this.pattern): { name: string; blob: Blob; notes: string[] } {
    const bytes = writeDrumMidi(p, this.work.voices, this.work.tempoBpm, `${this.work.title} ${p.name}`);
    return { name: safeFileName(`${this.work.title}-${p.name}`, '.mid'), blob: new Blob([bytes.slice().buffer as ArrayBuffer], { type: 'audio/midi' }), notes: midiLosses(p, this.work.voices) };
  }
  exportBackup(): { name: string; blob: Blob } {
    return { name: safeFileName(`${this.work.title}-03備份`, '.json'), blob: new Blob([makeBackup(this.work)], { type: 'application/json' }) };
  }
  async exportWav(o: Omit<WavOpts, 'master'>, p = this.pattern): Promise<{ name: string; blob: Blob; seconds: number }> {
    this.busy = 'wav';
    this.emit();
    try {
      const buf = await renderRhythm(this.work.tempoBpm, p, this.work.voices, this.work.accompaniment, { ...o, master: this.settings.master ?? 0.7 });
      const bytes = bufferToWav(buf);
      const name = safeFileName(`${this.work.title}-${p.name}${o.withMusic && this.work.accompaniment ? '-含音樂' : '-只有鼓'}`, '.wav');
      return { name, blob: new Blob([bytes.slice().buffer as ArrayBuffer], { type: 'audio/wav' }), seconds: buf.duration };
    } finally { this.busy = null; this.emit(); }
  }
}

export const rhythm = new Rhythm();
if (typeof window !== 'undefined') (window as unknown as { __rstore: Rhythm }).__rstore = rhythm;

export function useRhythm(): Rhythm {
  const [, set] = useState(0);
  useEffect(() => rhythm.subscribe(() => set((n) => n + 1)), []);
  return rhythm;
}
export function useLight(): Map<string, number> {
  const [, set] = useState(0);
  useEffect(() => rhythm.subscribeLight(() => set((n) => n + 1)), []);
  return rhythm.lit;
}

export function download(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

