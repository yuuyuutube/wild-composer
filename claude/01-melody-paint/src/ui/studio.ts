/**
 * Studio: the single UI controller. Holds the current project (an immutable
 * WMF asset), history, selection, tools and view; persists to IndexedDB;
 * drives the audio engine. Components subscribe and re-render on change.
 */
import { useEffect, useState } from 'preact/hooks';
import { engine, type EngineStatus } from '../audio/engine';
import { bufferChannels, renderProject, safetyScale } from '../audio/render';
import { recipeOf, timbreById, timbreIdOf } from '../audio/patches';
import { defaultParams, type BrushId, BRUSHES } from '../domain/brushes';
import { History } from '../domain/history';
import { newId } from '../domain/ids';
import { noteEnd } from '../domain/music';
import * as ops from '../domain/ops';
import { addTrack, duplicateProject, ensureTimbrePatch, newProject, prunePatches, removeTrack, setTrackExt, trackExt, updateTrack } from '../domain/project';
import { MODE_DEFAULTS } from '../domain/scales';
import { TICKS_PER_BAR, type Mode, type Note, type Project } from '../domain/types';
import * as db from '../storage/db';
import { exportMidi } from '../storage/midi';
import { encodeWav, audioStats } from '../storage/wav';
import { exportWild, parseWild, safeFileName, type ImportResult } from '../storage/wmf';

export type Tool = 'draw' | 'select' | 'erase';
export type SaveState = 'saved' | 'saving' | 'error' | 'idle';

export interface Pending {
  project: Project;
  label: string;
  kind: string;
  reroll?: () => Project;
}

export interface ConfirmRequest {
  title: string;
  body: string;
  confirm: string;
  danger?: boolean;
  resolve: (ok: boolean) => void;
}

export interface View {
  pitchLow: number;
  pitchHigh: number;
  zoom: number;
}

type Listener = () => void;

const CLIP_BAR_OPTIONS = [1, 2, 4, 8];

class Studio {
  project: Project = newProject();
  localKey = newId('local');
  history = new History(300);
  sel = new Set<string>();
  tool: Tool = 'draw';
  brush: BrushId = 'pencil';
  brushParams: Record<string, Record<string, number>> = Object.fromEntries(BRUSHES.map((b) => [b.id, defaultParams(b.id)]));
  activeTrackId = 'lead';
  layer = false;
  pending: Pending | null = null;
  view: View = { pitchLow: 48, pitchHigh: 76, zoom: 1 };
  loopOn = true;
  loopRegion: { start: number; end: number } | null = null;
  cursorTick = 0; // transport position when stopped
  playing = false;
  saveState: SaveState = 'idle';
  saveError = '';
  audio: EngineStatus = 'off';
  settings: db.Settings = db.loadSettings();
  confirmReq: ConfirmRequest | null = null;
  notice: { text: string; kind: 'info' | 'warn' | 'error'; id: number } | null = null;
  clipboard: Note[] = [];
  ready = false;
  private listeners = new Set<Listener>();
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private version = 0;

  constructor() {
    engine.onStatus = (s) => { this.audio = s; this.emit(); };
    engine.onTransport = ({ playing }) => {
      if (!playing && this.playing) { this.playing = false; this.emit(); }
    };
    const s = this.settings;
    if (s.brush && BRUSHES.some((b) => b.id === s.brush)) this.brush = s.brush as BrushId;
    if (s.brushParams) for (const k of Object.keys(s.brushParams)) this.brushParams[k] = { ...this.brushParams[k], ...s.brushParams[k] };
    this.layer = !!s.layer;
    engine.portable = !!s.portable;
    engine.setMaster(s.master ?? 0.7);
    engine.setMetronome(!!s.metronome, s.metronomeVolume ?? 0.5);
  }

  // ── subscription ──
  subscribe(fn: Listener) { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; }
  emit() { this.version++; for (const l of this.listeners) l(); }
  get v() { return this.version; }

  /** What is heard and drawn: a pending preview if any, else the project. */
  get shown(): Project { return this.pending?.project ?? this.project; }

  // ── persistence ──
  async init() {
    try {
      const key = this.settings.lastProjectKey;
      const loaded = key ? await db.loadProject(key) : null;
      if (loaded && key) {
        this.setLoaded(key, loaded);
      } else {
        const list = await db.listProjects();
        if (list.length) {
          const p = await db.loadProject(list[0].key);
          if (p) this.setLoaded(list[0].key, p);
        }
      }
      this.saveState = 'saved';
    } catch (e) {
      this.saveState = 'error';
      this.saveError = (e as Error).message || '無法使用本機儲存';
    }
    this.ready = true;
    this.emit();
  }

  private setLoaded(key: string, p: Project) {
    this.localKey = key;
    this.project = p;
    this.history.clear();
    this.sel.clear();
    this.pending = null;
    this.activeTrackId = p.tracks[0].id;
    this.cursorTick = 0;
    this.loopRegion = null;
    this.fitView(p);
    this.updateSettings({ lastProjectKey: key });
  }

  /** Fit visible register around existing notes (keeps default if empty). */
  fitView(p: Project) {
    if (!p.notes.length) { this.view = { pitchLow: 48, pitchHigh: 76, zoom: 1 }; return; }
    let lo = 127;
    let hi = 0;
    for (const n of p.notes) {
      lo = Math.min(lo, n.pitch, ...(n.pitchCurve ?? []).map((c) => n.pitch + c.semitones));
      hi = Math.max(hi, n.pitch, ...(n.pitchCurve ?? []).map((c) => n.pitch + c.semitones));
    }
    const span = Math.max(28, Math.ceil(hi - lo) + 8);
    const mid = Math.round((lo + hi) / 2);
    let low = Math.max(0, mid - Math.floor(span / 2));
    let high = low + span;
    if (high > 127) { high = 127; low = 127 - span; }
    this.view = { pitchLow: low, pitchHigh: high, zoom: p.lengthTicks > 4 * TICKS_PER_BAR ? 2 : 1 };
  }

  private scheduleSave() {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveState = 'saving';
    this.saveTimer = setTimeout(() => this.saveNow(), 500);
  }

  async saveNow() {
    if (this.saveTimer) { clearTimeout(this.saveTimer); this.saveTimer = null; }
    const key = this.localKey;
    const p = this.project;
    try {
      await db.saveProject(key, p);
      if (this.project === p) this.saveState = 'saved';
      this.saveError = '';
      this.updateSettings({ lastProjectKey: key });
    } catch (e) {
      this.saveState = 'error';
      this.saveError = (e as Error)?.message || '儲存失敗';
    }
    this.emit();
  }

  updateSettings(patch: Partial<db.Settings>) {
    this.settings = { ...this.settings, ...patch };
    db.saveSettings(this.settings);
  }

  // ── editing ──
  commit(next: Project, label: string) {
    if (next === this.project) return;
    this.history.push(this.project, label);
    this.project = next;
    this.pending = null;
    // drop selection of notes that no longer exist
    const ids = new Set(next.notes.map((n) => n.id));
    for (const id of [...this.sel]) if (!ids.has(id)) this.sel.delete(id);
    this.scheduleSave();
    this.emit();
  }

  /** Change project data that is a preference, not music (assistance, title): saved, not in undo. */
  amend(next: Project) {
    this.project = next;
    this.scheduleSave();
    this.emit();
  }

  undo() {
    if (this.pending) { this.cancelPending(); return; }
    const p = this.history.undo(this.project);
    if (p) { this.project = p; this.pruneSel(); this.ensureActiveTrack(); this.scheduleSave(); this.emit(); }
  }

  redo() {
    const p = this.history.redo(this.project);
    if (p) { this.project = p; this.pruneSel(); this.ensureActiveTrack(); this.scheduleSave(); this.emit(); }
  }

  private pruneSel() {
    const ids = new Set(this.project.notes.map((n) => n.id));
    for (const id of [...this.sel]) if (!ids.has(id)) this.sel.delete(id);
  }

  private ensureActiveTrack() {
    if (!this.project.tracks.some((t) => t.id === this.activeTrackId)) this.activeTrackId = this.project.tracks[0].id;
  }

  setTool(t: Tool) { this.tool = t; if (t !== 'select') { /* keep selection visible */ } this.emit(); }
  setBrush(b: BrushId) { this.brush = b; this.tool = 'draw'; this.updateSettings({ brush: b }); this.emit(); }
  setBrushParam(key: string, v: number) {
    this.brushParams[this.brush] = { ...this.brushParams[this.brush], [key]: v };
    this.updateSettings({ brushParams: this.brushParams });
    this.emit();
  }
  setLayer(v: boolean) { this.layer = v; this.updateSettings({ layer: v }); this.emit(); }

  setMode(mode: Mode) {
    const d = MODE_DEFAULTS[mode];
    this.amend({ ...this.project, assistance: { ...this.project.assistance, mode, pitchSnap: d.pitchSnap, timeSnapTicks: d.timeSnapTicks } });
  }
  setAssist(patch: Partial<Project['assistance']>) {
    this.amend({ ...this.project, assistance: { ...this.project.assistance, ...patch } });
  }
  rename(title: string) { this.amend({ ...this.project, title }); }

  setTempo(bpm: number, commit: boolean) {
    const next = { ...this.project, tempoBpm: Math.round(bpm) };
    if (commit) this.commit(next, '速度');
    else { this.project = next; this.emit(); }
  }

  /** Commit a tempo drag as one undo step (base = value before the drag). */
  commitTempoFrom(base: Project) {
    if (base.tempoBpm === this.project.tempoBpm) return;
    this.history.push(base, '速度');
    this.scheduleSave();
    this.emit();
  }

  async setClipBars(bars: number) {
    const len = bars * TICKS_PER_BAR;
    if (len === this.project.lengthTicks) return;
    if (len < this.project.lengthTicks) {
      const beyond = ops.notesBeyond(this.project, len);
      if (beyond > 0) {
        const ok = await this.confirm({ title: '縮短片段', body: `有 ${beyond} 個音符或筆觸會被截斷或移除。可以用復原找回。`, confirm: '縮短', danger: true });
        if (!ok) return;
      }
    }
    this.commit(ops.setLength(this.project, len), '片段長度');
    if (this.loopRegion && this.loopRegion.end > len) this.loopRegion = null;
    this.view = { ...this.view, zoom: bars >= 8 ? Math.max(this.view.zoom, 2) : this.view.zoom };
    this.emit();
  }
  get clipBarOptions() { return CLIP_BAR_OPTIONS; }

  shiftRegister(semis: number) {
    const span = this.view.pitchHigh - this.view.pitchLow;
    let low = Math.max(0, Math.min(127 - span, this.view.pitchLow + semis));
    low = Math.round(low);
    this.view = { ...this.view, pitchLow: low, pitchHigh: low + span };
    this.emit();
  }
  setRange(span: number) {
    const mid = (this.view.pitchLow + this.view.pitchHigh) / 2;
    let low = Math.round(mid - span / 2);
    low = Math.max(0, Math.min(127 - span, low));
    this.view = { ...this.view, pitchLow: low, pitchHigh: low + span };
    this.emit();
  }
  setZoom(z: number) { this.view = { ...this.view, zoom: Math.max(1, Math.min(8, z)) }; this.emit(); }

  // ── tracks / timbre ──
  get activeTrack() { return this.project.tracks.find((t) => t.id === this.activeTrackId) ?? this.project.tracks[0]; }
  setActiveTrack(id: string) { this.activeTrackId = id; this.sel.clear(); this.emit(); }

  setTimbre(timbreId: string, trackId = this.activeTrackId) {
    const { project, patchId } = ensureTimbrePatch(this.project, timbreId);
    this.commit(prunePatches(updateTrack(project, trackId, { patchId })), '換音色');
  }

  addVoice(timbreId = 'glass'): string {
    const { project, trackId } = addTrack(this.project, timbreId);
    this.commit(project, '新增聲部');
    this.activeTrackId = trackId;
    this.emit();
    return trackId;
  }

  async removeVoice(trackId: string) {
    const t = this.project.tracks.find((x) => x.id === trackId);
    if (!t || this.project.tracks.length <= 1) return;
    const count = this.project.notes.filter((n) => n.trackId === trackId).length;
    const ok = await this.confirm({ title: `移除「${t.name}」`, body: count ? `這個聲部的 ${count} 個音符也會移除，可以用復原找回。` : '這個聲部是空的。', confirm: '移除', danger: true });
    if (!ok) return;
    this.commit(removeTrack(this.project, trackId), '移除聲部');
    this.ensureActiveTrack();
    this.emit();
  }

  setTrackGain(trackId: string, gain: number, commit: boolean) {
    const next = updateTrack(this.project, trackId, { gain });
    if (commit) this.commit(next, '聲部音量'); else { this.project = next; this.emit(); }
  }
  toggleMute(trackId: string) {
    const t = this.project.tracks.find((x) => x.id === trackId)!;
    this.amend(setTrackExt(this.project, trackId, { mute: !trackExt(t).mute }));
  }
  toggleSolo(trackId: string) {
    const t = this.project.tracks.find((x) => x.id === trackId)!;
    this.amend(setTrackExt(this.project, trackId, { solo: !trackExt(t).solo }));
  }
  renameTrack(trackId: string, name: string) { this.amend(updateTrack(this.project, trackId, { name })); }

  /** Does this implementation play the patch with its own rich voice? */
  isRich(patchId: string): boolean {
    const p = this.project.patches.find((x) => x.id === patchId);
    return !!p && !!recipeOf(p);
  }
  timbreName(patchId: string): string {
    const p = this.shown.patches.find((x) => x.id === patchId);
    if (!p) return '';
    const t = timbreIdOf(p);
    return (t && timbreById(t)?.name) || p.name;
  }

  // ── selection & transforms ──
  select(ids: Iterable<string>, add = false) {
    if (!add) this.sel.clear();
    for (const id of ids) this.sel.add(id);
    this.emit();
  }
  toggleSel(id: string) { if (this.sel.has(id)) this.sel.delete(id); else this.sel.add(id); this.emit(); }
  clearSel() { if (this.sel.size) { this.sel.clear(); this.emit(); } }
  selectAll() { this.select(this.project.notes.filter((n) => n.trackId === this.activeTrackId).map((n) => n.id)); }
  get selNotes() { return this.project.notes.filter((n) => this.sel.has(n.id)); }

  deleteSel() {
    if (!this.sel.size) return;
    const ids = new Set(this.sel);
    this.sel.clear();
    this.commit(ops.deleteNotes(this.project, ids), '刪除音符');
  }

  copySel() { this.clipboard = this.selNotes.map((n) => ({ ...n })); this.say(`已複製 ${this.clipboard.length} 個音符`); }
  paste(atTick?: number) {
    if (!this.clipboard.length) return;
    const at = atTick ?? (this.sel.size ? Math.max(...this.selNotes.map(noteEnd)) : this.cursorTick);
    const { project, ids } = ops.duplicateNotes(this.project, this.clipboard, at, this.activeTrackId);
    this.commit(project, '貼上');
    this.select(ids);
  }
  duplicateSel() {
    if (!this.sel.size) return;
    const src = this.selNotes;
    const at = Math.max(...src.map(noteEnd));
    const { project, ids } = ops.duplicateNotes(this.project, src, at);
    this.commit(project, '複製一段');
    this.select(ids);
  }

  /** Start a previewed transform; nothing changes until apply(). */
  preview(kind: string, label: string, make: (base: Project, seed: number) => Project, rerollable = false) {
    const base = this.project;
    const ids = new Set(this.sel);
    let seed = Math.floor(Math.random() * 4294967295);
    const p = make(base, seed);
    this.pending = {
      project: p, label, kind,
      reroll: rerollable ? () => { seed = Math.floor(Math.random() * 4294967295); return make(base, seed); } : undefined,
    };
    // variation may add notes; keep them selected
    const newIds = p.notes.filter((n) => !base.notes.some((b) => b.id === n.id)).map((n) => n.id);
    for (const id of newIds) this.sel.add(id);
    void ids;
    this.emit();
  }
  reroll() {
    if (!this.pending?.reroll) return;
    const p = this.pending.reroll();
    this.pending = { ...this.pending, project: p };
    this.emit();
  }
  applyPending() {
    if (!this.pending) return;
    const { project, label } = this.pending;
    this.pending = null;
    this.commit(project, label);
  }
  cancelPending() {
    if (!this.pending) return;
    this.pending = null;
    this.pruneSel();
    this.emit();
  }

  // ── transport ──
  get loop(): { start: number; end: number } | null {
    if (!this.loopOn) return null;
    return this.loopRegion ?? { start: 0, end: this.shown.lengthTicks };
  }

  async ensureAudio(): Promise<boolean> {
    const ok = await engine.ensure();
    this.audio = engine.status;
    if (!ok) this.say('瀏覽器還沒有允許發出聲音，請按「啟用聲音」。', 'warn');
    this.emit();
    return ok;
  }

  async togglePlay() {
    if (this.playing) { this.pause(); return; }
    if (!(await this.ensureAudio())) return;
    let from = this.cursorTick;
    if (!this.loopOn && from >= this.shown.lengthTicks - 1) from = 0;
    engine.play(from, () => this.shown, this.loop);
    this.playing = true;
    this.emit();
  }

  /** Play just a span once (stroke audition). */
  async playSpan(start: number, end: number) {
    if (this.playing) return;
    if (!engine.running) return;
    engine.play(start, () => this.shown, { start, end: Math.min(this.shown.lengthTicks, end) });
    this.playing = true;
    const ms = ((end - start) / 960) * (60 / this.shown.tempoBpm) * 1000;
    const myGen = this.version;
    setTimeout(() => { if (this.playing && engine.playing) { engine.stop(); this.playing = false; this.emit(); } void myGen; }, ms + 30);
    this.emit();
  }

  pause() {
    if (!this.playing) return;
    this.cursorTick = Math.round(engine.pause());
    this.playing = false;
    this.emit();
  }

  stop() {
    engine.stop();
    engine.stopPreviews();
    this.playing = false;
    this.cursorTick = this.loopRegion?.start ?? 0;
    this.emit();
  }

  seek(tick: number) {
    const t = Math.max(0, Math.min(this.shown.lengthTicks - 1, Math.round(tick)));
    this.cursorTick = t;
    if (this.playing) engine.play(t, () => this.shown, this.loop);
    this.emit();
  }

  setLoopOn(v: boolean) {
    this.loopOn = v;
    if (this.playing) engine.setLoop(this.loop);
    this.emit();
  }
  setLoopRegion(r: { start: number; end: number } | null) {
    this.loopRegion = r && r.end - r.start >= 120 ? r : null;
    if (this.loopRegion) this.loopOn = true;
    if (this.playing) engine.setLoop(this.loop);
    this.emit();
  }

  playheadTick(): number { return this.playing ? engine.position() : this.cursorTick; }

  // ── dialogs / notices ──
  confirm(req: Omit<ConfirmRequest, 'resolve'>): Promise<boolean> {
    return new Promise((resolve) => {
      this.confirmReq = { ...req, resolve: (ok) => { this.confirmReq = null; this.emit(); resolve(ok); } };
      this.emit();
    });
  }
  private noticeTimer: ReturnType<typeof setTimeout> | null = null;
  say(text: string, kind: 'info' | 'warn' | 'error' = 'info', ms = 3200) {
    this.notice = { text, kind, id: Date.now() };
    if (this.noticeTimer) clearTimeout(this.noticeTimer);
    this.noticeTimer = setTimeout(() => { this.notice = null; this.emit(); }, ms);
    this.emit();
  }

  // ── projects ──
  async newWork() {
    await this.saveNow();
    this.stop();
    const p = newProject();
    this.setLoaded(newId('local'), p);
    await this.saveNow();
    this.emit();
  }

  async openWork(key: string) {
    if (key === this.localKey) return;
    await this.saveNow();
    this.stop();
    try {
      const p = await db.loadProject(key);
      if (!p) { this.say('找不到這份作品。', 'error'); return; }
      this.setLoaded(key, p);
      this.saveState = 'saved';
    } catch (e) {
      this.say(`無法開啟：${(e as Error).message}`, 'error');
    }
    this.emit();
  }

  async duplicateWork() {
    await this.saveNow();
    const p = duplicateProject(this.project);
    const key = newId('local');
    this.setLoaded(key, p);
    await this.saveNow();
    this.say('已建立副本，現在編輯的是副本。');
  }

  async deleteWork(key: string, title: string): Promise<boolean> {
    const ok = await this.confirm({ title: '刪除作品', body: `「${title}」會從這台裝置上刪除，無法復原。建議先匯出 .wild.json 備份。`, confirm: '刪除', danger: true });
    if (!ok) return false;
    try {
      await db.deleteProject(key);
      if (key === this.localKey) {
        const list = await db.listProjects();
        if (list.length) await this.openWork(list[0].key);
        else { const p = newProject(); this.setLoaded(newId('local'), p); await this.saveNow(); }
      }
      this.emit();
      return true;
    } catch (e) {
      this.say(`刪除失敗：${(e as Error).message}`, 'error');
      return false;
    }
  }

  async loadAsNew(p: Project, label?: string) {
    await this.saveNow();
    this.stop();
    this.setLoaded(newId('local'), structuredClone(p));
    await this.saveNow();
    if (label) this.say(label);
    this.emit();
  }

  replaceCurrent(p: Project) {
    this.stop();
    const next = structuredClone(p);
    this.commit(next, '匯入取代');
    this.sel.clear();
    this.activeTrackId = next.tracks[0].id;
    this.fitView(next);
    this.emit();
  }

  // ── import / export ──
  readImport(text: string | ArrayBuffer): ImportResult {
    const r = parseWild(text);
    if (r.ok && r.project) {
      const foreign = r.project.patches.filter((x) => !recipeOf(x)).map((x) => x.name);
      if (foreign.length) r.warnings.push(`這些音色會用可攜近似版本播放，聽起來可能和原作不同：${foreign.join('、')}`);
    }
    return r;
  }

  exportWildFile(): { name: string; blob: Blob } {
    return { name: safeFileName(this.project.title, '.wild.json'), blob: new Blob([exportWild(this.project)], { type: 'application/json' }) };
  }

  exportMidiFile(trackIds?: string[]): { name: string; blob: Blob } {
    const bytes = exportMidi(this.project, {
      trackIds,
      programOf: (pid) => {
        const p = this.project.patches.find((x) => x.id === pid);
        return p ? recipeOf(p)?.gm : undefined;
      },
    });
    return { name: safeFileName(this.project.title, '.mid'), blob: new Blob([bytes.slice().buffer as ArrayBuffer], { type: 'audio/midi' }) };
  }

  async exportWavFile(trackIds: Set<string> | undefined, onProgress: (f: number) => void): Promise<{ name: string; blob: Blob; peak: number; seconds: number; scaled: number }> {
    const buf = await renderProject(this.project, { portable: engine.portable, trackIds, onProgress });
    const chs = bufferChannels(buf);
    const scaled = safetyScale(chs);
    const st = audioStats(chs, buf.sampleRate);
    const bytes = encodeWav(chs, buf.sampleRate);
    return { name: safeFileName(this.project.title, '.wav'), blob: new Blob([bytes.buffer as ArrayBuffer], { type: 'audio/wav' }), peak: st.peak, seconds: st.seconds, scaled };
  }
}

export const studio = new Studio();
if (typeof window !== 'undefined') (window as unknown as { __studio: Studio }).__studio = studio;

export function useStudio(): Studio {
  const [, setV] = useState(0);
  useEffect(() => studio.subscribe(() => setV((x) => x + 1)), []);
  return studio;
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

export type { Studio };
