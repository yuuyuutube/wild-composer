/**
 * The 02 controller. Holds the current work (an ordinary WMF melody project with
 * harmony regions in its namespaced extension), history, selection, the one
 * pending candidate and transport; saves to its own IndexedDB; drives the shared
 * audio engine. UI components subscribe and re-render.
 *
 * It never imports 01's studio (which owns engine callbacks for 01).
 */
import { useEffect, useState } from 'preact/hooks';
import { engine, type EngineStatus } from '@core/audio/engine';
import { bufferChannels, renderProject, safetyScale } from '@core/audio/render';
import { recipeOf, timbreById, timbreIdOf } from '@core/audio/patches';
import { DEFAULT_GROOVE, grooveById, isCustomRhythm, type CustomRhythm, type GrooveSettings, type MetronomeSound } from '@core/domain/grooves';
import { grooveWrfText, readRhythmText } from '@core/storage/rhythmLink';
import { History } from '@core/domain/history';
import { newId } from '@core/domain/ids';
import { randomSeed } from '@core/domain/rng';
import { newProject, setTrackExt, trackExt, updateTrack } from '@core/domain/project';
import { EXT, TICKS_PER_BAR, type Mode, type Project } from '@core/domain/types';
import { MODE_DEFAULTS } from '@core/domain/scales';
import { exportMidi, midiLosses } from '@core/storage/midi';
import { audioStats, encodeWav } from '@core/storage/wav';
import { exportWild, parseWild, safeFileName, type ImportResult } from '@core/storage/wmf';
import { SWATCHES, swatchById, type SwatchDef } from '@core/harmony/swatches';
import { voice } from '@core/harmony/voicing';
import { signature, type HarmonyCandidate } from '@core/harmony/context';
import {
  duplicateRegion, ensureHarmony, harmonyOf, moveRegion, putRegion, reconcile, refTrackIds, removeRegion, resizeRegion, splitRegion,
  snapOf, makeRegion, type HarmonyRegion, type Overlap, type RegionVoicing,
} from '@core/harmony/model';
import { mixOptions, type Chord, type MixOption } from '@core/harmony/mixer';
import { buildSketch, sketchById, type SketchChord } from '@core/harmony/sketches';
import type { PerfId } from '@core/harmony/performance';
import * as db from './db';
import { Blueprints } from './blueprints';
import { Explore } from './explore';
import { Personal } from './personal';
import * as wiz from '../wizard/session';
import type { WizOption } from '../wizard/flow';
import {
  applySketch, contextFor, drawFor, editRegion, harmonyOnly, melodyNotes, nextSlot, paletteCfg, place, privateToDef, regionCount,
  addVersion, switchVersion, removeVersion, takeFromVersion, recolour, versionsOf, VERSION_NAMES, type VersionsCfg,
  regionForSwatch, regionFromCandidate, regionsOf, setVoiceTimbre, slotAt, suggestFor, swatchOrPrivate, withPaletteCfg,
  type PaletteCfg, type Span,
} from './ops';

export type SaveState = 'saved' | 'saving' | 'error' | 'idle';
/** What to hear: the melody you brought, the harmony, or both. */
export type Hear = 'mix' | 'melody' | 'harmony';
export type Audition = 'solo' | 'span' | 'around';

export interface GrooveCfg extends GrooveSettings { on: boolean; volume: number; version: 1 }
export const DEFAULT_GROOVE_CFG: GrooveCfg = { ...DEFAULT_GROOVE, on: false, volume: 0.5, version: 1 };

/** The one pending change. Never part of the work until accepted. */
export interface Candidate {
  kind: 'context' | 'draw' | 'chip' | 'sketch' | 'mix' | 'private' | 'recolour' | 'wizard' | 'recipe' | 'alchemy' | 'surprise' | 'world' | 'breed' | 'journey';
  label: string;
  reason: string;
  /** The work as it would be after accepting. */
  project: Project;
  /** The work it was computed from: if the work changes, the candidate is stale. */
  base: Project;
  focus: Span;
  regionIds: string[];
  /** For "place onto an occupied span": the user can switch between replace and insert. */
  overlap?: { mode: Overlap; region: HarmonyRegion; insertOk: boolean };
  /** What it came from, for the optional 和聲基因 log (`recipe:<id>`, `world:<id>`, `card:<id>`, `mix`). */
  ref?: string;
}

export interface Suggestions {
  span: Span;
  regionId: string | null;
  seed: number;
  items: HarmonyCandidate[];
  picked: number | null;
}

export interface SketchPreview {
  id: string;
  seed: number;
  chords: SketchChord[];
}

export interface MixState {
  /** region being mixed (A) */
  regionId: string;
  bId: string;
  b: Chord;
  options: MixOption[];
  note?: string;
  picked: number | null;
}

export interface ConfirmRequest { title: string; body: string; confirm: string; danger?: boolean; resolve: (ok: boolean) => void }

type Listener = () => void;
const projectExt = (p: Project) => (p.extensions?.[EXT] as Record<string, unknown> | undefined) ?? {};
const withExt = (p: Project, patch: Record<string, unknown>): Project => ({ ...p, extensions: { ...(p.extensions ?? {}), [EXT]: { ...projectExt(p), ...patch } } });

export const BAR_CHOICES = [2, 4, 8, 16];

function blankWork(): Project {
  const p = newProject('未命名和聲');
  // a blank work keeps its (empty) lead voice so a melody can be drawn later in 01
  return { ...p, tempoBpm: 84 };
}

class Palette {
  project: Project = blankWork();
  localKey = newId('local');
  history = new History(300);
  sel: string | null = null;
  slot: Span | null = null;
  chip: string | null = null;
  hear: Hear = 'mix';
  candidate: Candidate | null = null;
  suggestions: Suggestions | null = null;
  sketch: SketchPreview | null = null;
  mix: MixState | null = null;
  privates: db.PrivateSwatch[] = [];
  playing = false;
  cursorTick = 0;
  loopSel = false;
  audio: EngineStatus = 'off';
  saveState: SaveState = 'idle';
  saveError = '';
  settings: db.Settings = db.loadSettings();
  confirmReq: ConfirmRequest | null = null;
  notice: { text: string; kind: 'info' | 'warn' | 'error'; id: number } | null = null;
  ready = false;
  /** what is sounding right now as a one-off audition (for the UI) */
  auditioning: string | null = null;
  private auditionTimer: ReturnType<typeof setTimeout> | null = null;
  private auditionView: { project: Project; keep: Set<string> | null } | null = null;
  private listeners = new Set<Listener>();
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private shownCache: { key: unknown[]; out: Project } | null = null;
  private initP: Promise<void> | null = null;

  constructor() {
    engine.onStatus = (s) => { this.audio = s; this.emit(); };
    engine.onTransport = ({ playing }) => {
      if (playing !== this.playing) {
        this.playing = playing;
        if (!playing) { this.auditioning = null; this.auditionView = null; }
        this.emit();
      }
    };
    engine.setMaster(this.settings.master ?? 0.7);
    engine.setMetronome(!!this.settings.metronome, this.settings.metronomeVolume ?? 0.5, (this.settings.metronomeSound as MetronomeSound) ?? 'wood');
  }

  subscribe(fn: Listener) { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; }
  emit() { this.shownCache = null; for (const l of this.listeners) l(); }

  init(): Promise<void> {
    if (this.initP) return this.initP;
    this.initP = (async () => {
      try {
        this.privates = await db.listSwatches();
        const key = this.settings.lastWorkKey;
        const p = key ? await db.loadWork(key) : null;
        if (p && key) { this.setProject(reconcile(p), key); this.saveState = 'saved'; }
      } catch (e) {
        this.saveState = 'error';
        this.saveError = String((e as Error).message ?? e);
      }
      this.ready = true;
      this.emit();
    })();
    return this.initP;
  }

  // ── derived ──
  get regions(): HarmonyRegion[] { return regionsOf(this.project); }
  get cfg(): PaletteCfg { return paletteCfg(this.project); }
  get selected(): HarmonyRegion | null { return this.sel ? this.regions.find((r) => r.id === this.sel) ?? null : null; }
  get target(): Span | null {
    const r = this.selected;
    if (r) return { start: r.start, end: r.start + r.dur };
    return this.slot;
  }
  /** A one-off 「聽」 of a span is playing (it owns the transport until it ends). */
  get spanAudition(): boolean { return !!this.auditionTimer; }
  get stale(): boolean { return !!this.candidate && this.candidate.base !== this.project; }
  get privateDefs(): SwatchDef[] { return this.privates.filter((s) => s.mode === 'template').map(privateToDef); }
  get bars(): number { return this.project.lengthTicks / TICKS_PER_BAR; }
  get hasMelody(): boolean { return melodyNotes(this.project).length > 0; }

  /** What the engine hears: the work (or the candidate), filtered by 原旋律／和聲／合奏. Note objects are never copied. */
  get shown(): Project {
    if (this.auditionView) return this.auditionView.project;
    const base = this.candidate && !this.stale ? this.candidate.project : this.project;
    const key = [base, this.hear];
    if (this.shownCache && this.shownCache.key.every((k, i) => k === key[i])) return this.shownCache.out;
    let out = base;
    const h = harmonyOf(base);
    if (this.hear !== 'mix') {
      const harm = h ? new Set([h.harmonyTrackId, h.bassTrackId]) : new Set<string>();
      out = { ...base, notes: base.notes.filter((n) => (this.hear === 'harmony' ? harm.has(n.trackId) : !harm.has(n.trackId))) };
    }
    this.shownCache = { key, out };
    return out;
  }

  // ── history ──
  commit(next: Project, label: string) {
    if (next === this.project) return;
    this.history.push(this.project, label);
    this.project = next;
    this.afterChange();
  }
  /** Change without a history step (settings that are not music). */
  amend(next: Project) { this.project = next; this.afterChange(); }
  private afterChange() {
    if (this.sel && !this.regions.some((r) => r.id === this.sel)) this.sel = null;
    this.scheduleSave();
    this.emit();
  }
  undo() { const p = this.history.undo(this.project); if (p) { this.project = p; this.cancelCandidate(false); this.applyGrooveIfChanged(); this.afterChange(); } }
  redo() { const p = this.history.redo(this.project); if (p) { this.project = p; this.cancelCandidate(false); this.applyGrooveIfChanged(); this.afterChange(); } }

  // ── saving ──
  private scheduleSave() {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveState = 'saving';
    this.saveTimer = setTimeout(() => void this.saveNow(), 500);
  }
  async saveNow() {
    if (this.saveTimer) { clearTimeout(this.saveTimer); this.saveTimer = null; }
    try {
      await db.saveWork(this.localKey, this.project, regionCount(this.project));
      this.saveState = 'saved';
      this.saveError = '';
      if (this.settings.lastWorkKey !== this.localKey) this.updateSettings({ lastWorkKey: this.localKey });
    } catch (e) {
      this.saveState = 'error';
      this.saveError = String((e as Error).message ?? e);
    }
    this.emit();
  }
  updateSettings(patch: Partial<db.Settings>) { this.settings = { ...this.settings, ...patch }; db.saveSettings(this.settings); }

  private setProject(p: Project, key: string) {
    this.stopAll();
    this.project = p;
    this.localKey = key;
    this.history.clear();
    this.sel = null; this.slot = null; this.candidate = null; this.suggestions = null; this.sketch = null; this.mix = null; this.wizard = null;
    this.bp?.reset();
    this.ex?.reset();
    this.me?.reset();
    this.cursorTick = 0;
    this.applyGroove();
    this.updateSettings({ lastWorkKey: key });
  }

  async newWork() {
    await this.init();
    this.setProject(blankWork(), newId('local'));
    await this.saveNow();
  }
  async openWork(key: string) {
    const p = await db.loadWork(key);
    if (!p) { this.say('找不到這個作品', 'error'); return; }
    this.setProject(reconcile(p), key);
    this.saveState = 'saved';
    this.emit();
  }
  async duplicateWork(title?: string) {
    const p = { ...structuredClone(this.project), id: newId('melody'), title: title ?? `${this.project.title} 另一個版本` };
    this.setProject(p, newId('local'));
    await this.saveNow();
    this.say('已複製成新版本，旋律完全相同，可以放心改和聲', 'info');
  }
  async deleteWork(key: string) {
    await db.deleteWork(key);
    if (key === this.localKey) await this.newWork();
    this.emit();
  }
  rename(title: string) { if (title !== this.project.title) this.commit({ ...this.project, title }, '改名'); }

  // ── notices / confirm ──
  say(text: string, kind: 'info' | 'warn' | 'error' = 'info') { this.notice = { text, kind, id: Date.now() }; this.emit(); }
  confirm(req: Omit<ConfirmRequest, 'resolve'>): Promise<boolean> {
    return new Promise((resolve) => { this.confirmReq = { ...req, resolve: (ok) => { this.confirmReq = null; this.emit(); resolve(ok); } }; this.emit(); });
  }

  // ── audio ──
  async ensureAudio(): Promise<boolean> {
    const ok = await engine.ensure();
    this.audio = engine.status;
    if (!ok) this.say('瀏覽器還沒有允許發出聲音，請再按一次', 'warn');
    this.emit();
    return ok;
  }

  get loop(): Span | null {
    const t = this.loopSel ? this.target : null;
    // a preview may be longer than the work (e.g. a recipe appended after it): loop what is heard
    const len = (this.candidate && !this.stale ? this.candidate.project : this.project).lengthTicks;
    return t ? { start: t.start, end: Math.min(t.end, len) } : { start: 0, end: len };
  }

  async togglePlay() {
    if (this.playing && !this.auditionTimer) { this.pause(); return; }
    this.endAudition();
    if (!(await this.ensureAudio())) return;
    engine.play(this.cursorTick, () => this.shown, this.loop);
    this.playing = true;
    this.emit();
  }
  pause() { if (!this.playing) return; this.cursorTick = Math.min(this.project.lengthTicks - 1, Math.round(engine.pause())); this.playing = false; this.auditionView = null; this.auditioning = null; this.emit(); }
  stop() { this.stopAll(); this.cursorTick = this.loopSel && this.target ? this.target.start : 0; this.emit(); }
  private stopAll() {
    if (this.auditionTimer) { clearTimeout(this.auditionTimer); this.auditionTimer = null; }
    this.auditionView = null;
    this.auditioning = null;
    engine.stop();
    engine.stopPreviews();
    this.playing = false;
  }
  seek(tick: number) {
    const t = Math.max(0, Math.min(this.project.lengthTicks - 1, Math.round(tick)));
    this.cursorTick = t;
    if (this.playing && !this.auditionTimer) engine.play(t, () => this.shown, this.loop);
    this.emit();
  }
  setLoopSel(v: boolean) { this.loopSel = v; if (this.playing && !this.auditionTimer) engine.setLoop(this.loop); this.emit(); }
  position(): number { return this.playing ? engine.position() : this.cursorTick; }
  setHear(h: Hear) { this.hear = h; this.emit(); }

  /** Play one span once (not looping), then stop. Used by every 「聽」 button. */
  private async playOnce(label: string, span: Span, view: Project | null) {
    if (!(await this.ensureAudio())) return;
    if (this.auditionTimer) clearTimeout(this.auditionTimer);
    engine.stopPreviews();
    // stop first: restarting a running session reports 'stopped', which would clear the view set below
    if (engine.playing) engine.stop();
    this.auditionView = view ? { project: view, keep: null } : null;
    this.auditioning = label;
    const end = Math.min(span.end, this.project.lengthTicks);
    engine.play(span.start, () => this.shown, { start: span.start, end });
    this.playing = true;
    const ms = ((end - span.start) / 960) * (60 / this.project.tempoBpm) * 1000;
    this.auditionTimer = setTimeout(() => { if (this.auditioning === label) { engine.stop(); this.playing = false; this.auditioning = null; this.auditionView = null; this.emit(); } }, ms + 60);
    this.emit();
  }
  /**
   * Loop a project that is not the work (a recipe on its own, a saved progression):
   * the one transport plays it until stopped or until anything else is played.
   */
  async previewWork(label: string, view: Project) {
    if (!(await this.ensureAudio())) return;
    if (this.auditionTimer) { clearTimeout(this.auditionTimer); this.auditionTimer = null; }
    engine.stopPreviews();
    if (engine.playing) engine.stop();
    this.auditionView = { project: view, keep: null };
    this.auditioning = label;
    engine.play(0, () => this.shown, { start: 0, end: view.lengthTicks });
    this.playing = true;
    this.emit();
  }
  /** Stop a looping preview of another project (the work's own playback is not affected). */
  stopPreview() {
    if (!this.auditionView || this.auditionTimer) return;
    engine.stop();
    this.playing = false;
    this.auditionView = null;
    this.auditioning = null;
    this.emit();
  }
  get previewing(): boolean { return !!this.auditionView && !this.auditionTimer; }
  /** End a one-off span audition (it owns the transport). A chip preview does not, so main playback is never stopped by it. */
  private endAudition() {
    if (!this.auditioning) return;
    const ownsTransport = !!this.auditionTimer || !!this.auditionView;
    if (this.auditionTimer) clearTimeout(this.auditionTimer);
    this.auditionTimer = null;
    this.auditioning = null;
    this.auditionView = null;
    if (ownsTransport) { engine.stop(); this.playing = false; }
  }

  /** Listen to a project (normally the candidate or the work) in one of three ways. */
  async audition(mode: Audition, source: 'candidate' | 'work' = this.candidate ? 'candidate' : 'work') {
    const p = source === 'candidate' && this.candidate ? this.candidate.project : this.project;
    const focus = source === 'candidate' && this.candidate ? this.candidate.focus : this.target;
    if (!focus) return;
    const h = harmonyOf(p);
    if (mode === 'solo') {
      // only the chord(s) of the focus span
      const ids = new Set((h?.regions ?? []).filter((r) => r.start < focus.end && r.start + r.dur > focus.start).flatMap((r) => r.noteIds));
      await this.playOnce('solo', focus, { ...p, notes: p.notes.filter((n) => ids.has(n.id)) });
    } else if (mode === 'span') {
      await this.playOnce('span', focus, this.hear === 'mix' ? p : null);
    } else {
      const rs = h?.regions ?? [];
      const prev = rs.filter((r) => r.start + r.dur <= focus.start).sort((a, b) => b.start - a.start)[0];
      const next = rs.filter((r) => r.start >= focus.end).sort((a, b) => a.start - b.start)[0];
      const span = { start: prev ? prev.start : Math.max(0, focus.start - TICKS_PER_BAR), end: next ? next.start + next.dur : Math.min(p.lengthTicks, focus.end + TICKS_PER_BAR) };
      await this.playOnce('around', span, p);
    }
  }

  /** Tap a chip: hear the chord now, in the reference voice, without touching the work. */
  async listenChord(upper: number[], bass: number | null, key = 'chip') {
    if (!(await this.ensureAudio())) return;
    this.endAudition();
    engine.stopPreviews();
    const p = this.project;
    const h = harmonyOf(p);
    const hp = h ? p.patches.find((x) => x.id === p.tracks.find((t) => t.id === h.harmonyTrackId)?.patchId) : null;
    const bp = h ? p.patches.find((x) => x.id === p.tracks.find((t) => t.id === h.bassTrackId)?.patchId) : null;
    const hPatch = hp ?? ensureHarmony(p).project.patches.find((x) => timbreIdOf(x) === 'felt')!;
    const bPatch = bp ?? ensureHarmony(p).project.patches.find((x) => timbreIdOf(x) === 'roundbass')!;
    const bpm = Math.min(96, p.tempoBpm);
    const dur = 1920;
    const vs = Math.sqrt(3 / Math.max(3, upper.length));
    for (const q of upper) engine.playNote(hPatch, { pitch: q, durationTicks: dur, velocity: 0.62 * vs }, 0.62, bpm);
    if (bass !== null) engine.playNote(bPatch, { pitch: bass, durationTicks: dur, velocity: 0.7 }, 0.6, bpm);
    this.auditioning = key;
    this.emit();
    setTimeout(() => { if (this.auditioning === key) { this.auditioning = null; this.emit(); } }, 1400);
  }

  private chipCache: { project: Project; sel: string | null; slot: Span | null; privates: unknown; map: Map<string, Chord | null> } | null = null;
  /** The pitches a chip would have at the current spot (palette root when nothing is selected). Cached per state. */
  chipChord(id: string): Chord | null {
    const c = this.chipCache;
    if (!c || c.project !== this.project || c.sel !== this.sel || c.slot !== this.slot || c.privates !== this.privates) {
      this.chipCache = { project: this.project, sel: this.sel, slot: this.slot, privates: this.privates, map: new Map() };
    }
    const map = this.chipCache!.map;
    if (!map.has(id)) map.set(id, this.computeChipChord(id));
    return map.get(id)!;
  }
  private computeChipChord(id: string): Chord | null {
    const sp = swatchOrPrivate(id, this.privates);
    if (!sp) return null;
    if (sp.fixed && sp.fixed.mode === 'fixed') return { upper: sp.fixed.upper, bass: sp.fixed.bass };
    if (!sp.def.intervals.length) return { upper: [], bass: null };
    const span = this.target ?? { start: 0, end: TICKS_PER_BAR };
    const r = regionForSwatch(this.project, sp.def, span, { exceptId: this.sel ?? undefined });
    return { upper: r.upper, bass: r.bass };
  }

  async listenChip(id: string) {
    this.chip = id;
    const c = this.chipChord(id);
    if (!c) return;
    if (!c.upper.length && c.bass === null) { engine.stopPreviews(); this.auditioning = null; this.emit(); return; }
    await this.listenChord(c.upper, c.bass, `chip:${id}`);
  }

  // ── selection ──
  selectRegion(id: string | null) { this.sel = id; if (id) this.slot = null; this.closeTools(); this.emit(); }
  selectSlotAt(tick: number) {
    const s = slotAt(this.project, tick);
    this.sel = null;
    this.slot = s;
    this.closeTools();
    this.emit();
  }
  selectSpan(span: Span | null) { this.sel = null; this.slot = span; this.closeTools(); this.emit(); }
  private closeTools() { this.mix = null; if (this.suggestions && !this.sameSpan(this.suggestions.span, this.target)) this.suggestions = null; }
  private sameSpan(a: Span | null, b: Span | null) { return !!a && !!b && a.start === b.start && a.end === b.end; }

  // ── placing a chip ──
  /** Put the chosen chip into the selected spot. An empty spot is filled at once (one undo step); an occupied one becomes a preview. */
  async placeChip(id: string, span: Span | null = this.target) {
    if (!span) { this.say('先在色帶上點一格', 'info'); return; }
    const sp = swatchOrPrivate(id, this.privates);
    if (!sp) return;
    const occupied = this.regions.filter((r) => r.start < span.end && r.start + r.dur > span.start);
    const r = regionForSwatch(this.project, sp.def, span, { fixed: sp.fixed, exceptId: occupied.length === 1 && occupied[0].start === span.start ? occupied[0].id : undefined, seed: randomSeed() % 100000 });
    if (!occupied.length) {
      const res = place(this.project, r);
      if (res.error || !res.project) { this.say(res.error ?? '放不下', 'warn'); return; }
      this.commit(res.project, `放上${sp.def.name}`);
      this.sel = r.id; this.slot = null;
      this.emit();
      await this.audition('span', 'work');
      return;
    }
    this.proposeOverlap(r, sp.def.name, sp.fixed ? 'private' : 'chip');
    await this.audition('span');
  }

  private proposeOverlap(r: HarmonyRegion, name: string, kind: Candidate['kind']) {
    const rep = place(this.project, r, 'replace');
    const ins = place(this.project, r, 'insert');
    if (!rep.project) { this.say(rep.error ?? '放不下', 'warn'); return; }
    this.candidate = {
      kind, label: name, reason: '換掉這一格', project: rep.project, base: this.project,
      focus: { start: r.start, end: r.start + r.dur }, regionIds: [r.id],
      overlap: { mode: 'replace', region: r, insertOk: !!ins.project },
    };
    this.emit();
  }
  setOverlap(mode: Overlap) {
    const c = this.candidate;
    if (!c?.overlap) return;
    const res = place(this.project, c.overlap.region, mode);
    if (!res.project) { this.say(res.error ?? '放不下', 'warn'); return; }
    this.candidate = { ...c, project: res.project, overlap: { ...c.overlap, mode }, reason: mode === 'insert' ? '插進來，後面的往後移' : '換掉這一格' };
    this.emit();
  }

  // ── candidates ──
  acceptCandidate(asIs = false) {
    const c = this.candidate;
    if (!c) return;
    if (this.stale && !asIs) { this.say('作品已經變了，請重新產生或取消', 'warn'); return; }
    let next = c.project;
    if (this.stale && asIs) {
      // re-apply onto the current work: only the candidate's regions
      const h = harmonyOf(c.project)!;
      let q = this.project;
      for (const id of c.regionIds) {
        const r = h.regions.find((x) => x.id === id);
        if (!r) continue;
        const res = place(q, { ...r, noteIds: [] }, 'replace');
        if (res.project) q = res.project;
      }
      next = q;
    }
    this.stopAll();
    this.candidate = null;
    this.commit(next, c.kind === 'sketch' ? `採用底稿` : `採用${c.label}`);
    this.me.log(c.kind, c.label, c.ref);
    if (c.kind === 'world') { this.applyGroove(); this.ex.world = null; }
    if (c.kind === 'surprise') this.ex.surprise = null;
    if (c.regionIds.length === 1) { this.sel = c.regionIds[0]; this.slot = null; }
    if (this.suggestions) this.suggestions = { ...this.suggestions, picked: null, regionId: this.sel };
    this.emit();
  }
  cancelCandidate(emit = true) {
    if (!this.candidate) return;
    const world = this.candidate.kind === 'world';
    this.candidate = null;
    if (world) { this.applyGroove(); this.ex.world = null; }
    if (this.auditioning) this.endAudition();
    if (this.suggestions) this.suggestions = { ...this.suggestions, picked: null };
    if (emit) this.emit();
  }

  /** 「替這一格找搭配」: three different suggestions for the selected spot. */
  findMatches(reroll = false) {
    const span = this.target;
    if (!span) { this.say('先在色帶上點一格', 'info'); return; }
    const seed = reroll || !this.suggestions ? randomSeed() % 1_000_000 : this.suggestions.seed;
    const items = suggestFor(this.project, span, seed, { exceptId: this.sel ?? undefined, privateDefs: this.privateDefs });
    this.cancelCandidate(false);
    this.suggestions = { span, regionId: this.sel, seed, items, picked: null };
    this.emit();
  }

  /** Preview one suggestion in place (the work is not changed). */
  async pickSuggestion(i: number, how: Audition = 'span') {
    const s = this.suggestions;
    if (!s || !s.items[i]) return;
    const c = s.items[i];
    const r = regionFromCandidate(this.project, c, s.span, this.selected?.perf);
    const res = place(this.project, r, 'replace');
    if (!res.project) { this.say(res.error ?? '放不下', 'warn'); return; }
    this.candidate = { kind: 'context', label: c.swatch.name, reason: c.reason, project: res.project, base: this.project, focus: s.span, regionIds: [r.id] };
    this.suggestions = { ...s, picked: i };
    this.emit();
    await this.audition(how);
  }

  /** 「下一個顏色」: suggestions for the first free spot after the selection (or after the last region). */
  nextColour() {
    const after = this.target ? this.target.end : Math.max(0, ...this.regions.map((r) => r.start + r.dur));
    const s = nextSlot(this.project, after) ?? nextSlot(this.project, 0);
    if (!s) { this.say('色帶已經滿了。可以點一格，替它找搭配', 'info'); return; }
    this.selectSpan(s);
    this.findMatches(true);
  }

  /** 「抽一張色票」 */
  async drawCard() {
    const span = this.target ?? nextSlot(this.project, 0);
    if (!span) { this.say('色帶已經滿了。可以點一格，替它抽一張', 'info'); return; }
    if (!this.target) this.selectSpan(span);
    const c = drawFor(this.project, span, randomSeed() % 1_000_000, this.sel ?? undefined);
    if (!c) return;
    const r = regionFromCandidate(this.project, c, span, this.selected?.perf);
    const res = place(this.project, r, 'replace');
    if (!res.project) return;
    this.candidate = { kind: 'draw', label: c.swatch.name, reason: c.reason, project: res.project, base: this.project, focus: span, regionIds: [r.id] };
    this.emit();
    await this.audition('span');
  }

  regenerate() {
    const c = this.candidate;
    if (!c) return;
    this.candidate = null;
    if (c.kind === 'context' && this.suggestions) { this.findMatches(true); return; }
    if (c.kind === 'draw') { void this.drawCard(); return; }
    if (c.kind === 'sketch' && this.sketch) { void this.previewSketch(this.sketch.id, true); return; }
    if (c.kind === 'recolour') { void this.recolourAll(); return; }
    this.emit();
  }

  // ── sketches ──
  async previewSketch(id: string, reroll = false) {
    const def = sketchById(id);
    if (!def) return;
    const seed = reroll || !this.sketch || this.sketch.id !== id ? randomSeed() % 1_000_000 : this.sketch.seed;
    const p = this.project;
    const chords = buildSketch(def, { lengthTicks: p.lengthTicks, melody: melodyNotes(p), root: p.assistance.rootPitchClass, scale: p.assistance.scaleIntervals, mode: p.assistance.mode, voicing: this.cfg.voicing, seed, perf: this.cfg.perf, privateSwatches: this.privateDefs });
    this.sketch = { id, seed, chords };
    const next = applySketch(p, chords, id);
    const h = harmonyOf(next)!;
    this.candidate = { kind: 'sketch', label: def.name, reason: def.hint, project: next, base: p, focus: { start: 0, end: p.lengthTicks }, regionIds: h.regions.filter((r) => r.source?.kind === 'sketch' && !regionsOf(p).some((x) => x.id === r.id)).map((r) => r.id) };
    this.emit();
    if (!this.playing) await this.togglePlay();
  }
  /** Take only one bar of the sketch. */
  acceptSketchPart(span: Span) {
    const sk = this.sketch;
    if (!sk) return;
    const next = applySketch(this.project, sk.chords, sk.id, span);
    this.candidate = null;
    this.commit(next, '採用一格底稿');
  }

  // ── region editing (each is one undo step; the result is heard at once) ──
  private h() { return harmonyOf(this.project); }
  private async heard(label: string) { if (!this.playing || this.auditionTimer) await this.audition('solo', 'work'); void label; }

  async editSel(patch: Parameters<typeof editRegion>[2], label: string, listen = true) {
    const r = this.selected;
    if (!r) return;
    this.commit(editRegion(this.project, r.id, patch), label);
    if (listen) await this.heard(label);
  }
  setDefaults(patch: Partial<PaletteCfg>) { this.amend(withPaletteCfg(this.project, patch)); }

  resizeSel(delta: number) {
    const r = this.selected; const h = this.h();
    if (!r || !h) return;
    const res = resizeRegion(this.project, h, r.id, r.dur + delta);
    if (res.error || !res.project) { this.say(res.error ?? '不能再調了', 'warn'); return; }
    if (res.project === this.project) { this.say(delta > 0 ? '後面沒有空間了' : '已經最短了', 'info'); return; }
    this.commit(res.project, delta > 0 ? '拉長' : '縮短');
  }
  moveSel(delta: number) {
    const r = this.selected; const h = this.h();
    if (!r || !h) return;
    const res = moveRegion(this.project, h, r.id, r.start + delta);
    if (res.error || !res.project) { this.say(res.error ?? '不能移', 'warn'); return; }
    if (res.project !== this.project) this.commit(res.project, '移動');
  }
  moveSelTo(start: number) {
    const r = this.selected; const h = this.h();
    if (!r || !h) return false;
    const res = moveRegion(this.project, h, r.id, start);
    if (res.project && res.project !== this.project) { this.commit(res.project, '移動'); return true; }
    return false;
  }
  duplicateSel() {
    const r = this.selected; const h = this.h();
    if (!r || !h) return;
    const res = duplicateRegion(this.project, h, r.id);
    if (res.error || !res.project) { this.say(res.error ?? '不能複製', 'warn'); return; }
    this.commit(res.project, '重複');
    const copy = regionsOf(res.project).find((x) => x.start === r.start + r.dur);
    if (copy) this.sel = copy.id;
    this.emit();
  }
  splitSel() {
    const r = this.selected; const h = this.h();
    if (!r || !h) return;
    const mid = r.start + Math.round(r.dur / 2 / 960) * 960;
    const res = splitRegion(this.project, h, r.id, mid);
    if (res.error || !res.project) { this.say(res.error ?? '不能分', 'warn'); return; }
    this.commit(res.project, '分成兩格');
  }
  deleteSel() {
    const r = this.selected; const h = this.h();
    if (!r || !h) return;
    const span = { start: r.start, end: r.start + r.dur };
    this.commit(removeRegion(this.project, h, r.id), '刪除');
    this.sel = null; this.slot = span;
    this.emit();
  }
  /** Make the selected spot a real silence (呼吸). */
  restSel() {
    const span = this.target;
    if (!span) return;
    const def = swatchById('breath')!;
    const r = makeRegion({ start: span.start, dur: span.end - span.start, swatch: snapOf(def), root: 0, source: { kind: 'swatch' } });
    const res = place(this.project, r, 'replace');
    if (res.project) { this.commit(res.project, '留白'); this.sel = r.id; this.slot = null; this.emit(); }
  }

  // ── Phase 2.1: recipes, draw, alchemy, collection (see blueprints.ts) ──
  bp: Blueprints = new Blueprints(this);
  ex: Explore = new Explore(this);
  me: Personal = new Personal(this);
  /** Make a candidate from outside (blueprint tools); the work is not changed. */
  propose(c: Omit<Candidate, 'base'>) { this.candidate = { ...c, base: this.project }; this.emit(); }
  get previewSource(): Project { return this.candidate && !this.stale ? this.candidate.project : this.project; }
  /** Loop the whole of what is heard (the candidate if there is one). */
  async loopAll() {
    this.endAudition();
    this.loopSel = false;
    if (!(await this.ensureAudio())) return;
    engine.play(this.playing ? Math.min(this.position(), this.loop!.end - 1) : 0, () => this.shown, this.loop);
    this.playing = true;
    this.emit();
  }

  // ── guided mode (精靈) ──
  wizard: wiz.WizardState | null = null;
  /** The user chose 「從我的旋律開始」 without a melody: start as soon as one is imported. */
  pendingWizard = false;
  /** Which melody journey to start once a melody is imported. */
  pendingEntry: wiz.WizardEntry = 'melody';

  async startWizard(entry: wiz.WizardEntry): Promise<boolean> {
    const w = await wiz.start(this, entry);
    if (!w) { this.pendingWizard = true; this.emit(); return false; }
    this.pendingWizard = false;
    this.wizard = wiz.refresh(this, w);
    this.sel = null; this.slot = null; this.mix = null; this.suggestions = null;
    this.selectWizardSpan();
    this.emit();
    return true;
  }
  /** Remember where the guided session is, per work, so it can be resumed later. */
  private keepWizard() {
    const w = this.wizard;
    const all = { ...(this.settings.wizardSessions ?? {}) };
    if (w && wiz.current(w).kind !== 'done') all[this.localKey] = { entry: w.entry, index: w.index, page: w.page, seed: w.seed, at: Date.now() };
    else delete all[this.localKey];
    // keep the newest twenty
    const keys = Object.keys(all).sort((a, b) => all[b].at - all[a].at).slice(20);
    for (const k of keys) delete all[k];
    this.updateSettings({ wizardSessions: all });
  }
  get savedWizard() { return this.settings.wizardSessions?.[this.localKey] ?? null; }
  resumeWizard() {
    const sv = this.savedWizard;
    if (!sv) return;
    this.wizard = wiz.refresh(this, wiz.resume(this, sv));
    this.selectWizardSpan();
    this.emit();
  }
  /** Options for the current step (recomputed if the work changed under it). */
  get wizardOptions(): WizOption[] {
    if (!this.wizard) return [];
    const w = wiz.refresh(this, this.wizard);
    if (w !== this.wizard) this.wizard = w;
    return w.options;
  }
  get wizardShortcuts(): WizOption[] { this.wizardOptions; return this.wizard?.shortcuts ?? []; }
  private selectWizardSpan() {
    const st = this.wizard ? wiz.current(this.wizard) : null;
    if (st?.span) { this.sel = null; this.slot = st.span; }
    if (this.wizard) this.keepWizard();
  }
  /** Tap an option: hear it in place. The work is not changed. */
  async wizardPick(id: string) {
    const w = this.wizard;
    if (!w) return;
    this.wizardOptions;
    const o = wiz.optionById(this.wizard!, id);
    if (!o) return;
    this.wizard = { ...this.wizard!, picked: id };
    if (o.result) {
      const focus = o.listen.kind === 'span' ? o.listen.span : { start: 0, end: o.result.lengthTicks };
      this.candidate = { kind: 'wizard', label: o.name || this.timbreName(o.id.slice(2)), reason: o.hint ?? '', project: o.result, base: this.project, focus, regionIds: [] };
    }
    if (o.groove) engine.setGroove(o.groove.on, o.groove.preset ? { preset: o.groove.preset } : undefined);
    this.emit();
    if (o.listen.kind === 'span') await this.audition('span');
    else { this.endAudition(); this.loopSel = false; if (!this.playing) { this.cursorTick = 0; await this.togglePlay(); } else engine.setLoop(this.loop); }
  }
  /** 「下一步」: keep the picked option (one undo step) and move on. */
  wizardNext() {
    // if the work changed since the options were made (hand edits), rebuild them so nothing is overwritten
    this.wizardOptions;
    const w = this.wizard;
    if (!w || !wiz.canNext(this, w)) return;
    const o = wiz.optionById(w, w.picked);
    const st = wiz.current(w);
    if (o?.result) {
      this.candidate = null;
      this.commit(o.result, `精靈：${st.name}`);
    } else this.cancelCandidate(false);
    if (o?.action === 'collect') void this.bp.collectWork('all', 'skeleton', this.project.title);
    if (o?.reveal) this.say(o.reveal, 'info');
    this.applyGroove();
    let next = o?.jumpTo ? wiz.indexOf(w, o.jumpTo) : w.index + 1;
    if (next <= w.index) next = w.index + 1;
    next = Math.min(w.steps.length - 1, next);
    const snapshots = [...w.snapshots.slice(0, w.index + 1)];
    for (let k = w.index + 1; k <= next; k++) snapshots[k] = this.project;
    this.wizard = { ...w, index: next, page: 0, picked: null, seed: randomSeed() % 1_000_000, snapshots, options: [], shortcuts: [], base: null };
    this.selectWizardSpan();
    if (wiz.current(this.wizard).kind === 'done') { this.sel = null; this.slot = null; if (!this.playing) { this.cursorTick = 0; void this.togglePlay(); } }
    this.keepWizard();
    this.emit();
  }
  wizardSkip() {
    const w = this.wizard;
    if (!w) return;
    this.cancelCandidate(false);
    this.applyGroove();
    this.wizard = { ...w, picked: null };
    // skipping commits nothing
    const next = Math.min(w.steps.length - 1, w.index + 1);
    const snapshots = [...w.snapshots.slice(0, w.index + 1)];
    snapshots[next] = this.project;
    this.wizard = { ...w, index: next, page: 0, picked: null, seed: randomSeed() % 1_000_000, snapshots, options: [], shortcuts: [], base: null };
    this.selectWizardSpan();
    this.emit();
  }
  /** 「上一步」: the work goes back to exactly what it was when that step began. */
  wizardBack() {
    const w = this.wizard;
    if (!w || w.index === 0) return;
    // after 「調整目前這首」 the earlier steps were never visited: go back as far as the first real snapshot
    const prev = w.index - 1;
    this.cancelCandidate(false);
    const snap = w.snapshots[prev] ?? w.snapshots[0];
    if (snap && snap !== this.project) this.commit(snap, '精靈：上一步');
    this.applyGroove();
    this.wizard = { ...w, index: prev, page: 0, picked: null, options: [], shortcuts: [], base: null };
    this.selectWizardSpan();
    this.emit();
  }
  /** 「換一批」 */
  wizardMore() {
    const w = this.wizard;
    if (!w) return;
    this.cancelCandidate(false);
    this.applyGroove();
    this.wizard = { ...w, page: (w.page + 1) % Math.max(1, wiz.current(w).pages), seed: w.page + 1 >= wiz.current(w).pages ? randomSeed() % 1_000_000 : w.seed, picked: null, options: [], shortcuts: [], base: null };
    this.emit();
  }
  /** Leave the guided mode: the work and everything chosen stay (and the session can be resumed). */
  wizardExit() {
    this.cancelCandidate(false);
    this.applyGroove();
    this.keepWizard();
    this.wizard = null;
    this.pendingWizard = false;
    this.emit();
  }
  /** At the end: the same melody once more, as a new version (the finished one stays). */
  async wizardAnotherVersion() {
    const w = this.wizard;
    if (!w) return;
    if ((this.versions?.list.length ?? 1) >= 3) { this.say('已經有三個版本了', 'info'); return; }
    await this.startWizard(this.hasMelody ? 'melody' : 'sketch');
    const nw = this.wizard as wiz.WizardState | null;
    if (nw) {
      const k = nw.steps.findIndex((x) => x.kind === 'colour');
      this.wizard = { ...nw, index: Math.max(0, k), snapshots: Array(Math.max(1, k + 1)).fill(this.project), options: [], base: null };
      this.selectWizardSpan();
      this.emit();
    }
  }

  // ── versions (same melody, up to three harmonies) ──
  get versions(): VersionsCfg | null { return versionsOf(this.project); }
  versionName(i: number) { return this.versions?.list[i]?.name ?? VERSION_NAMES[i]; }
  addVersion() {
    const next = addVersion(this.project);
    if (next === this.project) { this.say('最多三個版本', 'info'); return; }
    this.cancelCandidate(false);
    this.commit(next, '新版本');
    this.say(`版本 ${this.versionName(this.versions!.active)}：旋律一樣，和聲可以放心改`, 'info');
  }
  /** Switch harmony versions; playback continues on the same timeline (the old chords stop, the new ones start). */
  switchVersion(i: number) {
    if (!this.versions || i === this.versions.active) return;
    this.cancelCandidate(false);
    this.commit(switchVersion(this.project, i), `換到版本 ${this.versionName(i)}`);
  }
  async removeVersion(i: number) {
    const ok = await this.confirm({ title: `刪除版本 ${this.versionName(i)}？`, body: '旋律不受影響。可以復原。', confirm: '刪除', danger: true });
    if (ok) this.commit(removeVersion(this.project, i), '刪除版本');
  }
  takeFromVersion(i: number) {
    const t = this.target;
    if (!t) return;
    this.commit(takeFromVersion(this.project, i, t), `從版本 ${this.versionName(i)} 拿這一格`);
    void this.heardIfStopped();
  }

  /** 「整段重新配色」: a preview where every unlocked strip gets a new colour. */
  async recolourAll() {
    if (!this.regions.some((r) => !r.locked && r.upper.length)) { this.say('先放幾格顏色，或解開鎖定', 'info'); return; }
    const p = this.project;
    const next = recolour(p, randomSeed() % 1_000_000, this.privateDefs);
    const changed = regionsOf(next).filter((r) => !regionsOf(p).some((x) => x.id === r.id)).map((r) => r.id);
    this.candidate = { kind: 'recolour', label: '整段重新配色', reason: regionsOf(p).some((r) => r.locked) ? '鎖住的格子不會變' : '旋律不變，每一格換一個顏色', project: next, base: p, focus: { start: 0, end: p.lengthTicks }, regionIds: changed };
    this.emit();
    if (!this.playing) await this.togglePlay();
  }
  toggleLock() {
    const r = this.selected; const h = this.h();
    if (!r || !h) return;
    this.commit(putRegion(this.project, h, { ...r, locked: !r.locked || undefined }, false), r.locked ? '解開鎖定' : '鎖住這一格');
  }

  // ── mixing table ──
  openMix(bId: string) {
    const r = this.selected;
    if (!r || !r.upper.length) { this.say('先選一格有聲音的顏色當 A', 'info'); return; }
    const sp = swatchOrPrivate(bId, this.privates);
    if (!sp || !sp.def.intervals.length) return;
    let b: Chord;
    if (sp.fixed?.mode === 'fixed') b = { upper: sp.fixed.upper, bass: sp.fixed.bass };
    else {
      const intervals = sp.def.kind === 'home' ? regionForSwatch(this.project, sp.def, { start: r.start, end: r.start + r.dur }, { exceptId: r.id }).swatch.intervals : sp.def.intervals;
      const v = voice(intervals, r.root, { ...r.voicing, bassCenter: 43, prev: r.upper, pedalPc: this.project.assistance.rootPitchClass });
      b = { upper: v.upper, bass: v.bass };
    }
    const { options, note } = mixOptions({ upper: r.upper, bass: r.bass }, b);
    this.mix = { regionId: r.id, bId, b, options, note, picked: null };
    this.emit();
  }
  closeMix() { this.mix = null; this.emit(); }
  async listenMix(i: number | 'A' | 'B') {
    const m = this.mix;
    const r = this.selected;
    if (!m || !r) return;
    if (i === 'A') return this.listenChord(r.upper, r.bass, 'mixA');
    if (i === 'B') return this.listenChord(m.b.upper, m.b.bass, 'mixB');
    const o = m.options[i];
    if (!o) return;
    this.mix = { ...m, picked: i };
    await this.listenChord(o.chord.upper, o.chord.bass, `mix:${i}`);
  }
  async useMix(i: number) {
    const m = this.mix;
    const r = this.selected;
    const o = m?.options[i];
    if (!m || !r || !o) return;
    const h = this.h()!;
    const next = putRegion(this.project, h, { ...r, upper: o.chord.upper, bass: o.chord.bass, custom: true, source: { kind: 'mix', reason: o.name } });
    this.commit(next, `混色：${o.name}`);
    this.mix = null;
    this.emit();
    await this.heard('mix');
  }

  // ── private swatches ──
  async saveSwatch(name: string, color: string, mode: 'template' | 'fixed') {
    const r = this.selected;
    if (!r || !r.upper.length) return;
    const root = mode === 'template' ? r.root : r.upper[0];
    const intervals = r.upper.map((p) => Math.round((p - r.root) * 10000) / 10000).map((i) => (i < 0 ? i + 12 : i));
    const sw: db.PrivateSwatch = {
      id: newId('sw'), name: name.slice(0, 24) || r.swatch.name, color, tags: [], mode,
      intervals: [...new Set(intervals)].sort((a, b) => a - b), root, upper: [...r.upper], bass: r.bass,
      createdAt: Date.now(), source: { title: this.project.title, swatch: r.swatch.name, at: Date.now() }, version: 1,
    };
    try {
      await db.saveSwatch(sw);
      this.privates = [sw, ...this.privates];
      this.say(`已收藏「${sw.name}」`, 'info');
    } catch (e) { this.say(`收藏失敗：${(e as Error).message}`, 'error'); }
    this.emit();
  }
  async deleteSwatch(id: string) {
    await db.deleteSwatch(id);
    this.privates = this.privates.filter((s) => s.id !== id);
    if (this.chip === `mine:${id}`) this.chip = null;
    this.emit();
  }
  async renameSwatch(id: string, patch: Partial<Pick<db.PrivateSwatch, 'name' | 'color'>>) {
    const s = this.privates.find((x) => x.id === id);
    if (!s) return;
    const next = { ...s, ...patch };
    await db.saveSwatch(next);
    this.privates = this.privates.map((x) => (x.id === id ? next : x));
    this.emit();
  }
  /** Library backup (this track's own format; not a shared contract). */
  exportSwatchLibrary(): { name: string; blob: Blob } {
    const data = { format: 'claude.wild-composer/swatch-library', version: 1, swatches: this.privates };
    return { name: 'chord-palette-swatches.json', blob: new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }) };
  }
  async importSwatchLibrary(text: string): Promise<number> {
    const data = JSON.parse(text) as { format?: string; version?: number; swatches?: db.PrivateSwatch[] };
    if (data.format !== 'claude.wild-composer/swatch-library' || data.version !== 1 || !Array.isArray(data.swatches)) throw new Error('不是色票庫備份檔');
    let n = 0;
    for (const s of data.swatches) {
      if (typeof s.id !== 'string' || !Array.isArray(s.upper) || !s.upper.every((x) => typeof x === 'number' && isFinite(x) && x >= 0 && x <= 127)) continue;
      const sw = { ...s, id: this.privates.some((x) => x.id === s.id) ? newId('sw') : s.id, version: 1 as const };
      await db.saveSwatch(sw); n++;
    }
    this.privates = await db.listSwatches();
    this.emit();
    return n;
  }

  // ── work settings ──
  setMagnet(on: boolean) { this.setDefaults({ magnet: on }); }
  setMode(mode: Mode) {
    // only how *new* suggestions are made; nothing already in the work changes
    const d = MODE_DEFAULTS[mode];
    this.commit({ ...this.project, assistance: { ...this.project.assistance, mode, pitchSnap: d.pitchSnap, timeSnapTicks: d.timeSnapTicks } }, '換模式');
  }
  setPaletteRoot(root: number, scale?: number[]) {
    this.commit({ ...this.project, assistance: { ...this.project.assistance, rootPitchClass: root, scaleIntervals: scale ?? this.project.assistance.scaleIntervals } }, '換聲音環境');
  }
  setTempo(bpm: number, commit: boolean) {
    const p = { ...this.project, tempoBpm: Math.max(40, Math.min(200, Math.round(bpm))) };
    if (commit) this.commit(p, '速度'); else this.amend(p);
  }
  async setBars(bars: number) {
    const len = bars * TICKS_PER_BAR;
    const p = this.project;
    if (len === p.lengthTicks) return;
    if (len < p.lengthTicks) {
      const cutNotes = p.notes.filter((n) => n.startTick + n.durationTicks > len);
      const cutRegions = this.regions.filter((r) => r.start + r.dur > len);
      if (cutNotes.length || cutRegions.length) {
        const ok = await this.confirm({ title: `縮短成 ${bars} 小節？`, body: `會裁掉後面的 ${cutRegions.length} 格顏色和 ${cutNotes.length} 個音（包含原旋律）。可以復原。`, confirm: '裁掉', danger: true });
        if (!ok) return;
      }
      const h = this.h();
      let q: Project = { ...p, lengthTicks: len };
      if (h) {
        const keep = h.regions.filter((r) => r.start < len).map((r) => (r.start + r.dur > len ? { ...r, dur: len - r.start } : r));
        const dropIds = new Set(h.regions.filter((r) => r.start >= len).flatMap((r) => r.noteIds));
        q = { ...q, notes: q.notes.filter((n) => !dropIds.has(n.id)) };
        q = { ...q, extensions: { ...(q.extensions ?? {}), [EXT]: { ...projectExt(q), harmony: { ...h, regions: keep } } } };
        for (const r of keep.filter((r) => r.start + r.dur === len)) q = putRegion(q, harmonyOf(q)!, r);
      }
      q = { ...q, notes: q.notes.filter((n) => n.startTick < len).map((n) => (n.startTick + n.durationTicks > len ? { ...n, durationTicks: len - n.startTick } : n)) };
      this.commit(q, `改成 ${bars} 小節`);
    } else {
      this.commit({ ...p, lengthTicks: len }, `改成 ${bars} 小節`);
    }
    if (this.playing) engine.setLoop(this.loop);
  }

  setVoice(which: 'harmony' | 'bass', timbreId: string) { this.commit(setVoiceTimbre(this.project, which, timbreId), '換音色'); void this.heardIfStopped(); }
  private async heardIfStopped() { if (!this.playing && this.selected) await this.audition('solo', 'work'); }
  voiceTimbre(which: 'harmony' | 'bass'): string {
    const h = this.h();
    const tid = h ? (which === 'harmony' ? h.harmonyTrackId : h.bassTrackId) : null;
    const t = tid ? this.project.tracks.find((x) => x.id === tid) : null;
    const patch = t ? this.project.patches.find((x) => x.id === t.patchId) : null;
    return (patch && timbreIdOf(patch)) ?? (which === 'harmony' ? 'felt' : 'roundbass');
  }
  /** Layer volumes are the tracks' gains (saved with the work, exported). */
  layerGain(layer: 'melody' | 'harmony' | 'bass'): number {
    const h = this.h();
    const ids = layer === 'melody' ? refTrackIds(this.project) : h ? [layer === 'harmony' ? h.harmonyTrackId : h.bassTrackId] : [];
    const t = this.project.tracks.find((x) => ids.includes(x.id));
    return t?.gain ?? (layer === 'melody' ? 0.8 : 0.6);
  }
  setLayerGain(layer: 'melody' | 'harmony' | 'bass', g: number, commit: boolean) {
    let { project: p, h } = layer === 'melody' ? { project: this.project, h: this.h() } : ensureHarmony(this.project);
    const ids = layer === 'melody' ? refTrackIds(p) : h ? [layer === 'harmony' ? h.harmonyTrackId : h.bassTrackId] : [];
    // melody voices keep their relative balance
    const base = this.layerGain(layer) || 1;
    for (const id of ids) {
      const t = p.tracks.find((x) => x.id === id)!;
      p = updateTrack(p, id, { gain: Math.max(0, Math.min(1, Math.round((layer === 'melody' ? t.gain * (g / base) : g) * 1000) / 1000)) });
    }
    if (commit) this.commit(p, '音量'); else this.amend(p);
  }
  layerMuted(layer: 'melody' | 'harmony' | 'bass'): boolean {
    const h = this.h();
    const ids = layer === 'melody' ? refTrackIds(this.project) : h ? [layer === 'harmony' ? h.harmonyTrackId : h.bassTrackId] : [];
    return ids.length > 0 && ids.every((id) => trackExt(this.project.tracks.find((t) => t.id === id)!).mute);
  }
  toggleLayerMute(layer: 'melody' | 'harmony' | 'bass') {
    const h = this.h();
    const ids = layer === 'melody' ? refTrackIds(this.project) : h ? [layer === 'harmony' ? h.harmonyTrackId : h.bassTrackId] : [];
    const m = !this.layerMuted(layer);
    let p = this.project;
    for (const id of ids) p = setTrackExt(p, id, { mute: m });
    this.amend(p);
  }

  // ── groove & metronome ──
  get grooveCfg(): GrooveCfg {
    const g = projectExt(this.project).groove as Partial<GrooveCfg> | undefined;
    const cfg = { ...DEFAULT_GROOVE_CFG, ...(g ?? {}) };
    if (!grooveById(cfg.preset)) cfg.preset = DEFAULT_GROOVE_CFG.preset;
    return cfg;
  }
  /** Put the work's own drums back on the engine (after a Curator preview). */
  restoreGroove() { this.applyGroove(); }

  /** Undo / Redo can bring back another rhythm of your own: the engine follows (only when it changed). */
  private lastRhythm: unknown = undefined;
  private applyGrooveIfChanged() {
    const r = this.grooveCfg.rhythm ?? null;
    if (r !== this.lastRhythm) { this.lastRhythm = r; this.applyGroove(); }
  }
  /** 我的節奏 (WRF, edited in 03): use it as the groove (null = back to the style). One Undo step. */
  setRhythm(r: CustomRhythm | null, label: string) {
    const next = { ...this.grooveCfg, rhythm: r, on: r ? true : this.grooveCfg.on };
    this.commit(withExt(this.project, { groove: next }), label);
    this.lastRhythm = r;
    this.applyGroove();
  }
  importRhythmText(text: string, fileName: string): boolean {
    const r = readRhythmText(text, fileName, this.project.tempoBpm);
    if (!r.ok) { this.say(`不能使用這個節奏：${r.errors.slice(0, 2).join('；')}`, 'error'); return false; }
    this.setRhythm(r.rhythm, '換上我的節奏');
    this.say(['已換上「' + r.rhythm.title + '」（可復原）', ...r.notes].join(' '), 'info');
    return true;
  }
  exportRhythmFile(): { name: string; blob: Blob } | null {
    const f = grooveWrfText(this.grooveCfg, this.project.tempoBpm, this.project.title);
    return f ? { name: f.name, blob: new Blob([f.text], { type: 'application/json' }) } : null;
  }
  private applyGroove() {
    const c = this.grooveCfg;
    engine.setGroove(c.on, { preset: c.preset, variant: c.variant, swing: c.swing, density: c.density, dynamics: c.dynamics, rhythm: isCustomRhythm(c.rhythm) ? c.rhythm : null });
    engine.setGrooveVolume(c.volume);
  }
  setGroove(patch: Partial<GrooveCfg>) {
    const next = { ...this.grooveCfg, ...patch };
    this.amend(withExt(this.project, { groove: next }));
    engine.setGroove(next.on, { preset: next.preset, variant: next.variant, swing: next.swing, density: next.density, dynamics: next.dynamics, rhythm: isCustomRhythm(next.rhythm) ? next.rhythm : null });
    engine.setGrooveVolume(next.volume);
    this.emit();
  }
  async auditionGroove(preset: string) {
    // a style card means hearing that style: your own rhythm steps aside (one Undo brings it back)
    if (this.grooveCfg.rhythm) this.setRhythm(null, '改用風格鼓點');
    this.setGroove({ preset, on: true });
    if (!this.playing) await this.togglePlay();
  }
  setMetronome(patch: { on?: boolean; volume?: number; sound?: MetronomeSound }) {
    const on = patch.on ?? !!this.settings.metronome;
    const volume = patch.volume ?? this.settings.metronomeVolume ?? 0.5;
    const sound = patch.sound ?? (this.settings.metronomeSound as MetronomeSound | undefined) ?? 'wood';
    engine.setMetronome(on, volume, sound);
    this.updateSettings({ metronome: on, metronomeVolume: volume, metronomeSound: sound });
    this.emit();
  }
  setMaster(v: number) { engine.setMaster(v); this.updateSettings({ master: v }); this.emit(); }

  // ── import ──
  inspectImport(text: string | ArrayBuffer): ImportResult & { kind?: 'harmony' | 'melody' } {
    const r = parseWild(text) as ImportResult & { kind?: 'harmony' | 'melody' };
    if (r.ok && r.project) {
      r.kind = harmonyOf(r.project) ? 'harmony' : 'melody';
      const ext = r.project.extensions ?? {};
      const foreign = Object.keys(ext).filter((k) => k !== EXT);
      if (foreign.length) r.warnings.push(`這個檔案帶有其他工具的資料（${foreign.join('、')}），會原封不動保留。`);
      const unknownPatch = r.project.patches.filter((x) => !recipeOf(x));
      if (unknownPatch.length) r.warnings.push(`有 ${unknownPatch.length} 個音色是別的實作做的，會用檔案裡的可攜版本播放，聲音可能不同。`);
    }
    return r;
  }
  /** Open an imported file as a new work. The file's notes, voices, timbres and settings are kept exactly. */
  async openImported(p: Project) {
    await this.init();
    const wantWizard = this.pendingWizard;
    this.setProject(reconcile(p), newId('local'));
    await this.saveNow();
    if (wantWizard && melodyNotes(this.project).length) { this.pendingWizard = true; await this.startWizard(this.pendingEntry); return; }
    this.say(harmonyOf(p) ? '已開啟，可以繼續調和聲' : '旋律已載入。先聽一次，再點一格「找搭配」', 'info');
  }
  /** Bring a harmony-only file in under the current melody (its notes get fresh ids if they collide). */
  async mergeHarmonyFrom(src: Project): Promise<boolean> {
    const h2 = harmonyOf(src);
    if (!h2) { this.say('這個檔案沒有可辨識的和聲格，只能當成新作品開啟', 'warn'); return false; }
    if (src.lengthTicks !== this.project.lengthTicks || src.tempoBpm !== this.project.tempoBpm) {
      const ok = await this.confirm({ title: '長度或速度不同', body: `檔案是 ${src.tempoBpm} BPM、${src.lengthTicks / TICKS_PER_BAR} 小節；目前作品是 ${this.project.tempoBpm} BPM、${this.bars} 小節。和聲會照原本的拍點放進來，超出的部分不會放。`, confirm: '照拍點放進來' });
      if (!ok) return false;
    }
    let q = this.project;
    for (const r of h2.regions) {
      if (r.start >= q.lengthTicks) continue;
      const nr = { ...structuredClone(r), id: newId('hr'), noteIds: [], dur: Math.min(r.dur, q.lengthTicks - r.start), edited: undefined };
      const res = place(q, nr, 'replace');
      if (res.project) q = res.project;
    }
    this.commit(q, '放進檔案的和聲');
    return true;
  }

  // ── export ──
  exportMerged(): { name: string; blob: Blob } {
    return { name: safeFileName(this.project.title, '.wild.json'), blob: new Blob([exportWild(this.project)], { type: 'application/json' }) };
  }
  exportHarmonyOnly(): { name: string; blob: Blob } | null {
    const p = harmonyOnly(this.project);
    if (!p) return null;
    return { name: safeFileName(`${this.project.title}-和聲`, '.wild.json'), blob: new Blob([exportWild(p)], { type: 'application/json' }) };
  }
  exportBackup(): { name: string; blob: Blob } {
    // the whole private library travels with the work, so a restore on another machine is complete
    const data = { format: 'claude.wild-composer/chord-palette-backup', version: 1, savedAt: new Date().toISOString(), project: this.project, swatches: this.privates };
    return { name: safeFileName(`${this.project.title}-備份`, '.json'), blob: new Blob([JSON.stringify(data)], { type: 'application/json' }) };
  }
  async restoreBackup(text: string) {
    const data = JSON.parse(text) as { format?: string; version?: number; project?: unknown; swatches?: db.PrivateSwatch[] };
    if (data.format !== 'claude.wild-composer/chord-palette-backup' || data.version !== 1) throw new Error('不是本工具的備份檔');
    const r = parseWild(JSON.stringify(data.project));
    if (!r.ok || !r.project) throw new Error(r.errors.join('；'));
    for (const s of data.swatches ?? []) if (!this.privates.some((x) => x.id === s.id)) await db.saveSwatch(s);
    this.privates = await db.listSwatches();
    await this.openImported(r.project);
  }
  layerTracks(what: 'mix' | 'harmony' | 'melody'): string[] {
    const h = this.h();
    const harm = h ? [h.harmonyTrackId, h.bassTrackId] : [];
    if (what === 'harmony') return harm;
    if (what === 'melody') return refTrackIds(this.project);
    return this.project.tracks.map((t) => t.id);
  }
  midiWarnings(what: 'mix' | 'harmony' | 'melody'): string[] { return midiLosses(this.project, this.layerTracks(what)); }
  exportMidiFile(what: 'mix' | 'harmony' | 'melody'): { name: string; blob: Blob } {
    const bytes = exportMidi(this.project, {
      trackIds: this.layerTracks(what),
      programOf: (pid) => { const x = this.project.patches.find((q) => q.id === pid); return x ? recipeOf(x)?.gm : undefined; },
    });
    return { name: safeFileName(this.project.title, '.mid'), blob: new Blob([bytes.slice().buffer as ArrayBuffer], { type: 'audio/midi' }) };
  }
  async exportWavFile(what: 'mix' | 'harmony' | 'melody', withGroove: boolean, onProgress: (f: number) => void) {
    const g = this.grooveCfg;
    const groove = withGroove ? { settings: { preset: g.preset, variant: g.variant, swing: g.swing, density: g.density, dynamics: g.dynamics, rhythm: isCustomRhythm(g.rhythm) ? g.rhythm : null }, volume: g.volume } : null;
    const ids = new Set(this.layerTracks(what).filter((id) => !trackExt(this.project.tracks.find((t) => t.id === id)!).mute));
    const buf = await renderProject(this.project, { trackIds: ids, onProgress, groove });
    const chs = bufferChannels(buf);
    const scaled = safetyScale(chs);
    const st = audioStats(chs, buf.sampleRate);
    const bytes = encodeWav(chs, buf.sampleRate);
    const suffix = what === 'harmony' ? '-和聲' : what === 'melody' ? '-旋律' : '';
    return { name: safeFileName(`${this.project.title}${suffix}`, '.wav'), blob: new Blob([bytes.buffer as ArrayBuffer], { type: 'audio/wav' }), peak: st.peak, seconds: st.seconds, scaled };
  }

  async listWorks() { return db.listWorks(); }

  // ── helpers for the UI ──
  swatchDefs(): SwatchDef[] { return SWATCHES; }
  timbreName(id: string) { return timbreById(id)?.name ?? id; }
  contextPreview(span: Span) { return contextFor(this.project, span, 1); }
  sig(r: HarmonyRegion) { return signature(r.upper, r.bass); }
  setVoicingDefault(v: Partial<RegionVoicing>) { this.setDefaults({ voicing: { ...this.cfg.voicing, ...v } }); }
  setPerfDefault(perf: PerfId) { this.setDefaults({ perf }); }
}

export const palette = new Palette();
if (typeof window !== 'undefined') Object.assign(window as unknown as Record<string, unknown>, { __palette: palette, __engine: engine });

export function usePalette(): Palette {
  const [, setV] = useState(0);
  useEffect(() => palette.subscribe(() => setV((x) => x + 1)), []);
  return palette;
}

export function download(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export type { Palette };
