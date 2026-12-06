/**
 * Studio: the single UI controller. Holds the current project (an immutable
 * WMF asset), history, selection, tools and view; persists to IndexedDB;
 * drives the audio engine. Components subscribe and re-render on change.
 */
import { useEffect, useState } from 'preact/hooks';
import { engine, type EngineStatus, type ListenMode } from '../audio/engine';
import { DEFAULT_GROOVE, grooveById, isCustomRhythm, type CustomRhythm, type GrooveSettings, type MetronomeSound } from '../domain/grooves';
import { grooveWrfText, readRhythmText } from '../storage/rhythmLink';
import { bufferChannels, renderProject, safetyScale } from '../audio/render';
import { patchFromTimbre, recipeOf, timbreById, timbreIdOf } from '../audio/patches';
import { defaultParams, isAdvanced, type BrushId, ALL_BRUSHES } from '../domain/brushes';
import { History } from '../domain/history';
import { newId } from '../domain/ids';
import { noteEnd } from '../domain/music';
import * as ops from '../domain/ops';
import { addTrack, duplicateProject, ensureTimbrePatch, newProject, prunePatches, removeTrack, setTrackExt, trackExt, updateTrack } from '../domain/project';
import { MODE_DEFAULTS } from '../domain/scales';
import { EXT, TICKS_PER_BAR, type Mode, type Note, type Patch, type Project, type ToneTweak } from '../domain/types';
import { partnerOf, withPartner, PARTNER_TRACK, type PartnerCfg } from '../domain/partner';
import * as db from '../storage/db';
import { exportMidi } from '../storage/midi';
import { encodeWav, audioStats } from '../storage/wav';
import { exportWild, parseWild, safeFileName, type ImportResult } from '../storage/wmf';
import { applyCandidate, buildCandidate, envKey, type Built, type CandidateSpec, type Overlap } from '../domain/inspire';
import { DEFAULT_MAGNET, type MagnetSettings } from '../domain/magnet';
import { DEFAULT_PHRASE_OPTIONS, type DiceUse, type PhraseOptions } from '../domain/phrase';
import type { StampDef, StampRole } from '../domain/stamps';
import { sectionTicks, sketchById } from '../domain/sketch';
import { exportLibrary, importLibrary, privateToDef, stampFromSelection, stampToProject } from '../domain/privateStamps';
import { applyBacking, BACKINGS, backingById, backingOf, backingTrackIds, cardLength, isLockedTrack, removeBacking, withBacking, type BackingCard, type BackingInfo } from '../harmony/backings';
import { buildGuide, guideCfg, makePicker, withGuideCfg, type GuideCfg, type GuideProvider, type GuideStrength } from '../harmony/guide';
import { asNewWork, mergeIntoWork, type Fit, type ImportRoles } from '../harmony/importBacking';
import { harmonyOf, putRegion } from '../harmony/model';
import type { PerfId } from '../harmony/performance';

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

/** Groove reference saved with a work (namespaced extension; not WMF music data). */
export interface GrooveCfg extends GrooveSettings {
  on: boolean;
  volume: number;
  version: 1;
}
export const DEFAULT_GROOVE_CFG: GrooveCfg = { ...DEFAULT_GROOVE, on: false, volume: 0.55, version: 1 };

const partnerPatches = new Map<string, Patch>();
/** One stable patch object per companion timbre. */
function partnerPatch(timbre: string, id: string): Patch {
  const k = `${timbre}:${id}`;
  let x = partnerPatches.get(k);
  if (!x) { x = patchFromTimbre(timbreById(timbre)!, id); partnerPatches.set(k, x); }
  return x;
}

/** Set (or remove, with null) a voice's tone tweak without leaving an empty key behind. */
function withTone(p: Project, trackId: string, tone: ToneTweak | null): Project {
  if (tone) return setTrackExt(p, trackId, { tone });
  return {
    ...p,
    tracks: p.tracks.map((t) => {
      if (t.id !== trackId) return t;
      const { tone: _drop, ...rest } = trackExt(t);
      void _drop;
      return { ...t, extensions: { ...(t.extensions ?? {}), [EXT]: rest } };
    }),
  };
}

export function projectExt(p: Project): Record<string, unknown> {
  return (p.extensions?.[EXT] as Record<string, unknown> | undefined) ?? {};
}
export function withProjectExt(p: Project, patch: Record<string, unknown>): Project {
  return { ...p, extensions: { ...(p.extensions ?? {}), [EXT]: { ...projectExt(p), ...patch } } };
}

export interface Candidate {
  spec: CandidateSpec;
  built: Built;
  key: string;
  stale: boolean;
  /** Candidates the user kept to compare (P1), newest last. */
  cards: Array<{ spec: CandidateSpec; built: Built }>;
}

export interface WizardState {
  step: number;
  /** Which batch of options ("換一批"). */
  page: number;
  /** Seed for this step's generated options (stable while the step is shown). */
  seed: number;
  /** Option the user has listened to / picked on this step. */
  picked: string | null;
  /** Project at the start of each step, for "上一步". */
  snapshots: Project[];
  /** Phase 1.2 wizard: where it started and the steps it walks (ids from the step library). */
  entry?: string;
  route?: string[];
  /** Showing the 「從哪裡開始？」 page. */
  choosing?: boolean;
}

export interface View {
  pitchLow: number;
  pitchHigh: number;
  zoom: number;
}

type Listener = () => void;

const CLIP_BAR_OPTIONS = [1, 2, 4, 8, 16];

class Studio {
  project: Project = newProject();
  localKey = newId('local');
  history = new History(300);
  sel = new Set<string>();
  tool: Tool = 'draw';
  brush: BrushId = 'pencil';
  brushParams: Record<string, Record<string, number>> = Object.fromEntries(ALL_BRUSHES.map((b) => [b.id, defaultParams(b.id)]));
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
  candidate: Candidate | null = null;
  /** Guided mode (wizard). Null when not active. The work itself is an ordinary project. */
  wizard: WizardState | null = null;
  candidateError = '';
  diceOptions: PhraseOptions = { ...DEFAULT_PHRASE_OPTIONS };
  diceUse: DiceUse = 'inspire';
  private shownCache: { p: Project; b: Built; o: Overlap; out: Project } | null = null;
  ready = false;
  private listeners = new Set<Listener>();
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private version = 0;
  /** Called after the transport really stopped (end of clip, pause, stop). */
  onStopped = new Set<() => void>();
  /** Counts transport starts, so a timer can tell whether the playback it belongs to is still the current one. */
  private playRun = 0;

  constructor() {
    engine.onStatus = (s) => { this.audio = s; this.emit(); };
    // follow the engine both ways: a restart (seek, loop change) reports stop→play
    engine.onTransport = ({ playing }) => {
      if (playing) this.playRun++;
      if (playing !== this.playing) { this.playing = playing; this.emit(); }
      // a restart reports stop→play at once; only a stop that lasts is a stop
      if (!playing) setTimeout(() => { if (!engine.playing) for (const f of this.onStopped) f(); }, 0);
    };
    const s = this.settings;
    if (s.brush && ALL_BRUSHES.some((b) => b.id === s.brush)) this.brush = s.brush as BrushId;
    if (isAdvanced(this.brush)) this.advBrush = this.brush;
    if (s.brushParams) for (const k of Object.keys(s.brushParams)) this.brushParams[k] = { ...this.brushParams[k], ...s.brushParams[k] };
    this.layer = !!s.layer;
    engine.portable = !!s.portable;
    engine.setMaster(s.master ?? 0.7);
    engine.setMetronome(!!s.metronome, s.metronomeVolume ?? 0.5, (s.metronomeSound as MetronomeSound | undefined) ?? 'click');
  }

  // ── subscription ──
  subscribe(fn: Listener) { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; }
  emit() { this.version++; for (const l of this.listeners) l(); }
  get v() { return this.version; }

  /** What is heard and drawn: a pending preview if any, else the project. */
  get shown(): Project {
    const c = this.candidate;
    if (c) {
      const sc = this.shownCache;
      if (sc && sc.p === this.project && sc.b === c.built && sc.o === c.spec.overlap) return sc.out;
      const out = applyCandidate(this.project, c.built, c.spec.overlap);
      this.shownCache = { p: this.project, b: c.built, o: c.spec.overlap, out };
      return out;
    }
    if (this.pending && this.pendingView === 'before') return this.project;
    return this.pending?.project ?? this.project;
  }

  // ── P2: 伴奏夥伴 (derived for listening; never written into the work) ──
  private heardMemo: { p: Project; key: string; out: Project } | null = null;
  /** What playback hears: what is shown, plus the companion when it is on. */
  get heard(): Project {
    const p = this.shown;
    const cfg = partnerOf(this.project);
    if (!cfg.on) return p;
    const key = JSON.stringify(cfg);
    const m = this.heardMemo;
    if (m && m.p === p && m.key === key) return m.out;
    const out = withPartner(p, partnerPatch, cfg);
    this.heardMemo = { p, key, out };
    return out;
  }
  get partnerCfg(): PartnerCfg { return partnerOf(this.project); }
  setPartner(patch: Partial<PartnerCfg>) {
    const next = { ...partnerOf(this.project), ...patch };
    this.amend(withProjectExt(this.project, { partner: next }));
  }

  // ── Phase 1.2: harmony backing & guide ──
  private guideMemo: { p: Project; g: GuideProvider | null } | null = null;
  private recentBackings: string[] = [];
  /** The guide for what is shown (a previewed backing shows its own band). */
  get guide(): GuideProvider | null {
    const p = this.shown;
    if (this.guideMemo?.p === p) return this.guideMemo.g;
    const g = buildGuide(p);
    this.guideMemo = { p, g };
    return g;
  }
  get guideCfg(): GuideCfg { return guideCfg(this.project); }
  get backing(): BackingInfo | null { return backingOf(this.shown); }
  get lockedTracks(): Set<string> {
    const b = backingOf(this.project);
    return b && !b.unlocked ? new Set(b.trackIds) : new Set<string>();
  }
  setGuide(patch: Partial<GuideCfg>) { this.amend(withGuideCfg(this.project, patch)); this.emit(); }
  setGuideStrength(strength: GuideStrength) { this.setGuide({ strength, explicit: true }); }
  /** Pitch picker for new strokes; undefined when there's nothing to follow (1.1 behaviour). */
  guidePicker(): ((raw: number, tick: number, dur: number) => number | null) | undefined {
    const g = this.guide;
    const st = this.guideCfg.strength;
    if (!g || st === 'free' || this.pending?.kind === 'backing') return undefined;
    return makePicker(g, st);
  }
  /** For candidates (dice / stamps). */
  guideForCandidates(): { provider: GuideProvider; strength: GuideStrength } | null {
    const g = buildGuide(this.project);
    const st = this.guideCfg.strength;
    return g && st !== 'free' ? { provider: g, strength: st } : null;
  }
  get backingCards(): BackingCard[] { return BACKINGS; }
  /** A blank canvas takes the card's length; a work with a melody keeps its own length (the card repeats or is cut). */
  private backingFor(card: BackingCard, base = this.project, lengthTicks?: number): Project {
    const hasMelody = base.notes.some((n) => !backingTrackIds(base).has(n.trackId));
    const len = lengthTicks ?? (hasMelody ? base.lengthTicks : cardLength(card));
    const perf = harmonyOf(base)?.regions[0]?.perf ?? 'held';
    return applyBacking(base, card, { lengthTicks: len, perf });
  }
  /** Plain words about how a card fits this work. */
  backingFit(card: BackingCard): string {
    const p = this.project;
    const hasMelody = p.notes.some((n) => !backingTrackIds(p).has(n.trackId));
    const cb = cardLength(card) / TICKS_PER_BAR;
    const wb = p.lengthTicks / TICKS_PER_BAR;
    if (!hasMelody || cb === wb) return `${cb} 小節`;
    if (cb < wb) return `${cb} 小節，重複 ${Math.ceil(wb / cb)} 次填滿 ${wb} 小節`;
    return `${cb} 小節，作品只有 ${wb} 小節：只用前 ${wb} 格`;
  }
  /** Tap a card: hear it under the work (looping); nothing changes until 套用. */
  async previewBacking(id: string, lengthTicks?: number) {
    const card = backingById(id);
    if (!card) return;
    this.cancelCandidate();
    this.preview('backing', `伴奏：${card.name}`, () => this.backingFor(card, this.project, lengthTicks));
    this.recentBackings = [id, ...this.recentBackings.filter((x) => x !== id)].slice(0, 3);
    await this.playFromTop();
  }
  /** 「給我一組和聲」: a card not heard recently. */
  async randomBacking() {
    const cur = backingOf(this.project)?.card;
    const pool = BACKINGS.filter((b) => b.id !== cur && !this.recentBackings.includes(b.id));
    const pick = (pool.length ? pool : BACKINGS)[Math.floor(Math.random() * (pool.length || BACKINGS.length))];
    await this.previewBacking(pick.id);
  }
  applyBackingNow(id: string, lengthTicks?: number) {
    const card = backingById(id);
    if (!card) return;
    this.pending = null;
    this.commit(this.backingFor(card, this.project, lengthTicks), `伴奏：${card.name}`);
    if (isLockedTrack(this.project, this.activeTrackId)) this.activeTrackId = (this.project.tracks.find((t) => !isLockedTrack(this.project, t.id)) ?? this.project.tracks[0]).id;
    this.emit();
  }
  removeBackingNow() {
    if (!backingOf(this.project)) return;
    this.cancelPending();
    this.commit(removeBacking(this.project), '移除伴奏');
  }
  setBackingLocked(locked: boolean) {
    const b = backingOf(this.project);
    if (!b) return;
    this.amend(withBacking(this.project, { ...b, unlocked: !locked || undefined }));
    if (locked && isLockedTrack(this.project, this.activeTrackId)) this.activeTrackId = (this.project.tracks.find((t) => !isLockedTrack(this.project, t.id)) ?? this.project.tracks[0]).id;
    this.pruneSel();
    this.emit();
  }
  /** How the backing chords are played (02's patterns); only the backing changes. */
  setBackingPerf(perf: PerfId) {
    const h = harmonyOf(this.project);
    if (!h || !backingOf(this.project)) return;
    let p = this.project;
    for (const r of h.regions) if (r.upper.length) p = putRegion(p, harmonyOf(p)!, { ...r, perf });
    this.commit(p, '伴奏演奏方式');
  }
  get backingPerf(): PerfId | null { return harmonyOf(this.project)?.regions.find((r) => r.upper.length)?.perf ?? null; }
  backingMuted(): boolean {
    const ids = backingOf(this.project)?.trackIds ?? [];
    return ids.length > 0 && ids.every((id) => { const t = this.project.tracks.find((x) => x.id === id); return !!t && !!trackExt(t).mute; });
  }
  toggleBackingMute() {
    const ids = backingOf(this.project)?.trackIds ?? [];
    const m = !this.backingMuted();
    let p = this.project;
    for (const id of ids) p = setTrackExt(p, id, { mute: m });
    this.amend(p);
  }
  get backingGain(): number {
    const ids = backingOf(this.project)?.trackIds ?? [];
    const t = this.project.tracks.find((x) => ids.includes(x.id));
    return t?.gain ?? 0.5;
  }
  setBackingGain(g: number, commit: boolean) {
    const ids = backingOf(this.project)?.trackIds ?? [];
    const base = this.backingGain || 1;
    let p = this.project;
    for (const id of ids) { const t = p.tracks.find((x) => x.id === id); if (t) p = updateTrack(p, id, { gain: Math.max(0, Math.min(1, Math.round(t.gain * (g / base) * 1000) / 1000)) }); }
    if (commit) this.commit(p, '伴奏音量'); else this.amend(p);
  }
  /** Bring a file in as a backing: as a new work (its own tempo/length) or into this work (explicit fit). */
  async importBacking(src: Project, roles: ImportRoles, target: 'new' | 'current', fit: Fit = 'asis'): Promise<boolean> {
    if (target === 'new') {
      await this.loadAsNew(asNewWork(src, roles), '已開啟：伴奏鎖住了，直接在上面畫旋律');
      return true;
    }
    const r = mergeIntoWork(this.project, src, roles, fit);
    if ('error' in r) { this.say(r.error, 'warn'); return false; }
    this.cancelPending();
    this.commit(r.project, `伴奏：${src.title}`);
    if (isLockedTrack(this.project, this.activeTrackId)) this.activeTrackId = (this.project.tracks.find((t) => !isLockedTrack(this.project, t.id)) ?? this.project.tracks[0]).id;
    this.say(r.note || '伴奏已放進來', 'info', 5200);
    this.emit();
    return true;
  }
  /** Loop the whole piece from the top on the shared transport. */
  async playFromTop() {
    this.setLoopRegion(null);
    if (!this.loopOn) this.setLoopOn(true);
    if (!this.playing) { this.cursorTick = 0; await this.togglePlay(); }
  }

  // ── magnetism ──
  get magnet(): MagnetSettings {
    return { ...DEFAULT_MAGNET, ...((projectExt(this.project).magnet as Partial<MagnetSettings> | undefined) ?? {}) };
  }
  setMagnet(patch: Partial<MagnetSettings>) {
    this.amend(withProjectExt(this.project, { magnet: { ...this.magnet, ...patch } }));
    this.checkStale();
  }

  // ── candidate controller: idle → draft → audition → accept / reroll / cancel ──
  private buildCtx(previous?: string) {
    return { view: { low: this.view.pitchLow, high: this.view.pitchHigh }, magnet: this.magnet, activeTrackId: this.activeTrackId, cursorTick: this.playing ? Math.round(this.playheadTick() / 960) * 960 : this.cursorTick, previousSignature: previous, guide: this.guideForCandidates() };
  }

  private setCandidate(spec: CandidateSpec, keepCards = true, previous?: string): boolean {
    const r = buildCandidate(this.project, spec, this.buildCtx(previous));
    if ('error' in r) { this.candidateError = r.error; this.say(r.error, 'warn', 4200); this.emit(); return false; }
    this.candidateError = '';
    const cards = keepCards && this.candidate ? this.candidate.cards : [];
    this.pending = null;
    this.candidate = { spec, built: r, key: envKey(this.project, this.magnet), stale: false, cards };
    this.revealPitches(r.notes.map((n) => n.pitch));
    this.emit();
    return true;
  }

  /** Build context for candidates made outside the dice/stamp panels (wizard). */
  candidateContext() { return this.buildCtx(); }

  /** Show an already built candidate (wizard previews use several stamps at once). */
  showBuilt(spec: CandidateSpec, built: Built) {
    engine.stopPreviews();
    this.pending = null;
    this.candidate = { spec, built, key: envKey(this.project, this.magnet), stale: false, cards: [] };
    this.revealPitches(built.notes.map((n) => n.pitch));
    this.emit();
  }

  /** Mark the candidate stale when its environment changed; never alter it silently. */
  checkStale() {
    const c = this.candidate;
    if (!c) return;
    const stale = envKey(this.project, this.magnet) !== c.key || !this.project.tracks.some((t) => t.id === c.built.targetTrackId || c.built.newTracks.some((n) => n.id === t.id) || c.built.newTracks.some((n) => n.id === c.built.targetTrackId));
    if (stale !== c.stale) { this.candidate = { ...c, stale }; this.emit(); }
  }

  get selectionRef(): string[] {
    return this.selNotes.map((n) => n.id);
  }

  /** Library Expansion Vol. 01: the chosen generation strategy (null = the personality dice). */
  diceStrategy: string | null = null;
  async rollDice(use: DiceUse = this.diceUse, strategy: string | null = use === 'inspire' ? this.diceStrategy : null) {
    this.diceUse = use;
    const prev = this.candidate?.spec.kind === 'dice' ? this.candidate.built.signature : undefined;
    const spec: CandidateSpec = {
      kind: 'dice', group: newId('g'), use, options: { ...this.diceOptions }, seed: Math.floor(Math.random() * 4294967295),
      refIds: this.selectionRef, steps: 0, overlap: this.layer ? 'layer' : 'layer', ...(strategy ? { strategy } : {}),
    };
    if (this.setCandidate(spec, true, prev)) await this.auditionCandidate('solo');
  }

  async startStamp(stamp: StampDef, extra: Partial<Extract<CandidateSpec, { kind: 'stamp' }>> = {}) {
    const spec: CandidateSpec = {
      kind: 'stamp', group: newId('g'), stamp, adapt: 'context', explicitHeight: false, stretch: 1, steps: 0,
      mirrorTime: false, mirrorPitch: false, variant: 0, refIds: this.selectionRef, overlap: 'layer', ...extra,
    };
    if (this.setCandidate(spec, false)) await this.auditionCandidate('solo');
  }

  /** Reroll: dice → new seed, stamp → new variant. Only the candidate changes. */
  async reroll() {
    const c = this.candidate;
    if (!c) return;
    engine.stopPreviews();
    if (c.spec.kind === 'dice') {
      const spec = { ...c.spec, group: newId('g'), seed: Math.floor(Math.random() * 4294967295), options: { ...this.diceOptions }, start: undefined, steps: 0 };
      if (this.setCandidate(spec, true, c.built.signature)) await this.auditionCandidate('solo');
    } else {
      const spec = { ...c.spec, group: newId('g'), variant: c.spec.variant + 1 + Math.floor(Math.random() * 1000) };
      if (this.setCandidate(spec, true)) await this.auditionCandidate('solo');
    }
  }

  /** Change position / height / stretch etc.; rebuilt deterministically from the same seed. */
  adjustCandidate(patch: Record<string, unknown>) {
    const c = this.candidate;
    if (!c) return;
    engine.stopPreviews();
    this.setCandidate({ ...c.spec, ...patch } as CandidateSpec, true);
  }

  moveCandidateTo(tick: number, pitch?: number) {
    const c = this.candidate;
    if (!c) return;
    if (c.spec.kind === 'dice') {
      const m = this.magnet;
      const unit = m.on && m.rhythm ? 960 : this.project.assistance.timeSnapTicks || 60;
      this.adjustCandidate({ start: Math.max(0, Math.round(tick / unit) * unit) });
    } else {
      this.adjustCandidate({ anchorTick: tick, ...(pitch !== undefined ? { anchorPitch: pitch, explicitHeight: true } : {}) });
    }
  }

  nudgeCandidate(beats: number, steps: number) {
    const c = this.candidate;
    if (!c) return;
    if (beats) {
      if (c.spec.kind === 'dice') this.adjustCandidate({ start: Math.max(0, c.built.start + beats * 960) });
      else this.adjustCandidate({ anchorTick: Math.max(0, (c.spec.anchorTick ?? c.built.start) + beats * 960) });
    }
    if (steps && this.candidate) this.adjustCandidate({ steps: this.candidate.spec.steps + steps });
  }

  setCandidateOverlap(o: Overlap) {
    const c = this.candidate;
    if (!c) return;
    this.candidate = { ...c, spec: { ...c.spec, overlap: o } };
    this.emit();
  }

  keepCard() {
    const c = this.candidate;
    if (!c) return;
    const cards = [...c.cards.filter((x) => x.built !== c.built), { spec: c.spec, built: c.built }].slice(-5);
    this.candidate = { ...c, cards };
    this.say('留住了這一筆，可以繼續抽，之後點卡片換回來。');
  }

  restoreCard(i: number) {
    const c = this.candidate;
    const card = c?.cards[i];
    if (!c || !card) return;
    engine.stopPreviews();
    this.candidate = { ...c, spec: card.spec, built: card.built, key: envKey(this.project, this.magnet), stale: false };
    this.emit();
    this.auditionCandidate('solo');
  }

  regenerateStale() {
    const c = this.candidate;
    if (!c) return;
    this.setCandidate({ ...c.spec }, true);
  }

  /** 'solo' = only the candidate; 'context' = loop its bars with the whole work (and groove) on the shared transport. */
  async auditionCandidate(mode: 'solo' | 'context') {
    const c = this.candidate;
    if (!c) return;
    if (!(await this.ensureAudio())) return;
    if (mode === 'context') {
      const a = Math.floor(c.built.start / 3840) * 3840;
      const b = Math.min(this.project.lengthTicks, Math.ceil(c.built.end / 3840) * 3840);
      this.setLoopRegion({ start: a, end: Math.max(a + 960, b) });
      if (!this.playing) { engine.play(a, () => this.heard, this.loop); this.playing = true; }
      this.emit();
      return;
    }
    if (this.playing) return; // already heard in context on the running transport
    engine.stopPreviews();
    const shown = this.shown;
    const t0 = c.built.start;
    for (const n of c.built.notes) {
      const tr = shown.tracks.find((t) => t.id === n.trackId);
      const patch = tr && shown.patches.find((x) => x.id === tr.patchId);
      if (!tr || !patch) continue;
      engine.playNote(patch, n, tr.gain, shown.tempoBpm, ((n.startTick - t0) / 960) * (60 / shown.tempoBpm), trackExt(tr).tone);
    }
  }

  acceptCandidate() {
    const c = this.candidate;
    if (!c) return;
    engine.stopPreviews();
    const next = applyCandidate(this.project, c.built, c.spec.overlap);
    const what = c.spec.kind === 'dice' ? '靈感' : `印章「${c.built.label}」`;
    this.candidate = null;
    this.shownCache = null;
    this.commit(next, what);
    this.select(c.built.notes.map((n) => n.id));
    if (c.built.newTracks.length) this.activeTrackId = c.built.targetTrackId === this.activeTrackId ? this.activeTrackId : this.activeTrackId;
  }

  cancelCandidate() {
    if (!this.candidate) return;
    engine.stopPreviews();
    this.candidate = null;
    this.shownCache = null;
    this.candidateError = '';
    this.emit();
  }

  // ── music sketch (P1): guide only, never sound or notes by itself ──
  get sketchId(): string | null { return (projectExt(this.project).sketch as string | null | undefined) ?? null; }
  setSketch(id: string | null) { this.amend(withProjectExt(this.project, { sketch: id })); }
  async sketchDemo(sectionIndex: number) {
    const sk = sketchById(this.sketchId);
    const sec = sk?.sections[sectionIndex];
    if (!sk || !sec?.demo) return;
    const [a, b] = sectionTicks(sec, this.project.lengthTicks);
    const spec: CandidateSpec = {
      kind: 'dice', group: newId('g'), use: 'inspire', seed: Math.floor(Math.random() * 4294967295), refIds: [], steps: 0, overlap: 'layer',
      options: { ...this.diceOptions, personality: sec.demo.personality, density: sec.demo.density, bars: Math.max(0.5, Math.floor(((b - a) / 3840) * 2) / 2) },
      start: a, region: [a, b], sketch: `${sk.id}:${sectionIndex}`, voice: sec.demo.role,
    };
    if (this.setCandidate(spec, false)) await this.auditionCandidate('solo');
  }

  // ── private stamps (P1) ──
  privateStamps: db.PrivateStamp[] = [];
  async refreshStamps() {
    try { this.privateStamps = await db.listStamps(); } catch (e) { this.say(`印章庫無法讀取：${(e as Error).message}`, 'error'); }
    this.emit();
  }
  async saveSelectionAsStamp(name: string, role: StampRole) {
    const notes = this.selNotes;
    if (!notes.length) { this.say('先選取想收藏的音。', 'warn'); return; }
    try {
      await db.saveStamp(stampFromSelection(this.project, notes, name, role));
      await this.refreshStamps();
      this.say(`已收藏「${name}」，在印章的「我的」裡。`);
    } catch (e) { this.say(`收藏失敗：${(e as Error).message}`, 'error'); }
  }
  async placePrivate(st: db.PrivateStamp, adapt: 'exact' | 'context') {
    await this.startStamp(privateToDef(st), { adapt, exact: st.events, sourceId: st.id });
  }
  async renameStamp(st: db.PrivateStamp, name: string) { await db.saveStamp({ ...st, name: name.slice(0, 40) }); await this.refreshStamps(); }
  async duplicateStamp(st: db.PrivateStamp) { await db.saveStamp({ ...structuredClone(st), id: newId('stamp'), name: `${st.name} 副本`, createdAt: Date.now() }); await this.refreshStamps(); }
  async removeStamp(st: db.PrivateStamp) {
    const ok = await this.confirm({ title: '刪除印章', body: `「${st.name}」會從印章庫刪除，已經蓋在作品裡的音符不受影響。`, confirm: '刪除', danger: true });
    if (!ok) return;
    await db.deleteStamp(st.id);
    await this.refreshStamps();
  }
  exportStampLibrary(): { name: string; blob: Blob } {
    return { name: 'melody-paint-stamps.json', blob: new Blob([exportLibrary(this.privateStamps)], { type: 'application/json' }) };
  }
  async importStampLibrary(text: string) {
    const r = importLibrary(text);
    if (!r.ok) { this.say(r.error, 'error'); return; }
    for (const st of r.stamps) await db.saveStamp(st);
    await this.refreshStamps();
    this.say(`匯入了 ${r.stamps.length} 個印章。`);
  }
  shareStamp(st: db.PrivateStamp): { name: string; blob: Blob } {
    return { name: safeFileName(st.name, '.wild.json'), blob: new Blob([exportWild(stampToProject(st))], { type: 'application/json' }) };
  }

  extendClipForCandidate() {
    const bars = this.project.lengthTicks / TICKS_PER_BAR;
    const next = CLIP_BAR_OPTIONS.find((b) => b > bars);
    if (!next) { this.say('片段已經是最長的 16 小節。', 'warn'); return; }
    this.commit(ops.setLength(this.project, next * TICKS_PER_BAR), '延長片段');
    if (this.candidate) this.setCandidate({ ...this.candidate.spec }, true);
  }

  // ── persistence ──
  private initPromise: Promise<void> | null = null;
  /** Load the last work once; every project action awaits this so startup can't overwrite it. */
  init(): Promise<void> {
    if (!this.initPromise) this.initPromise = this.doInit();
    return this.initPromise;
  }
  private async doInit() {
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
    this.candidate = null;
    this.shownCache = null;
    // another work is open: the guided mode belonged to the previous one (a route sets it again after this)
    this.wizard = null;
    this.activeTrackId = (p.tracks.find((t) => !isLockedTrack(p, t.id)) ?? p.tracks[0]).id;
    this.cursorTick = 0;
    this.loopRegion = null;
    this.fitView(p);
    this.applyGrooveFromProject();
    this.updateSettings({ lastProjectKey: key });
  }

  // ── groove companion ──
  get grooveCfg(): GrooveCfg {
    const g = projectExt(this.project).groove as Partial<GrooveCfg> | undefined;
    const cfg = { ...DEFAULT_GROOVE_CFG, ...(g ?? {}) };
    if (!grooveById(cfg.preset)) cfg.preset = DEFAULT_GROOVE_CFG.preset;
    return cfg;
  }

  private applyGrooveFromProject() {
    const c = this.grooveCfg;
    // never starts sound by itself: only sets what the next Play will use
    engine.setGroove(c.on, { preset: c.preset, variant: c.variant, swing: c.swing, density: c.density, dynamics: c.dynamics, adaptive: c.adaptive, rhythm: isCustomRhythm(c.rhythm) ? c.rhythm : null });
    engine.setGrooveVolume(c.volume);
  }

  /** Put the work's own drums back on the engine (after a Curator preview). */
  restoreGroove() { this.applyGrooveFromProject(); }

  /** Undo / Redo can bring back another rhythm of your own: the engine follows (only when it changed). */
  private lastRhythm: unknown = undefined;
  private applyGrooveIfChanged() {
    const r = this.grooveCfg.rhythm ?? null;
    if (r !== this.lastRhythm) { this.lastRhythm = r; this.applyGrooveFromProject(); }
  }

  // ── 我的節奏 (WRF, edited in 03) ──
  /** Use a rhythm of your own as the groove (null = back to the preset). One Undo step. */
  setRhythm(r: CustomRhythm | null, label: string) {
    const next = { ...this.grooveCfg, rhythm: r, on: r ? true : this.grooveCfg.on };
    this.commit(withProjectExt(this.project, { groove: next }), label);
    this.lastRhythm = r;
    this.applyGrooveFromProject();
  }

  importRhythmText(text: string, fileName: string): boolean {
    const r = readRhythmText(text, fileName, this.project.tempoBpm);
    if (!r.ok) { this.say(`不能使用這個節奏：${r.errors.slice(0, 2).join('；')}`, 'error', 6000); return false; }
    this.setRhythm(r.rhythm, '換上我的節奏');
    this.say(['已換上「' + r.rhythm.title + '」（可復原）', ...r.notes].join(' '), 'info', 6000);
    return true;
  }

  exportRhythmFile(): { name: string; blob: Blob } | null {
    const f = grooveWrfText(this.grooveCfg, this.project.tempoBpm, this.project.title);
    return f ? { name: f.name, blob: new Blob([f.text], { type: 'application/json' }) } : null;
  }

  setGroove(patch: Partial<GrooveCfg>): number | null {
    const next = { ...this.grooveCfg, ...patch };
    this.amend(withProjectExt(this.project, { groove: next }));
    const at = engine.setGroove(next.on, { preset: next.preset, variant: next.variant, swing: next.swing, density: next.density, dynamics: next.dynamics, adaptive: next.adaptive, rhythm: isCustomRhythm(next.rhythm) ? next.rhythm : null });
    engine.setGrooveVolume(next.volume);
    this.emit();
    return at;
  }

  /** Card tap: choose a style and hear it right away (starts the shared transport if stopped). */
  async auditionGroove(preset: string) {
    // picking a style card means hearing that style: your own rhythm steps aside (one Undo brings it back)
    if (this.grooveCfg.rhythm) this.setRhythm(null, '改用風格鼓點');
    this.setGroove({ preset, on: true });
    if (!this.playing) await this.togglePlay();
  }

  get listen(): ListenMode { return engine.listen; }
  setListen(m: ListenMode) { engine.setListen(m); this.emit(); }

  setMetronome(patch: { on?: boolean; volume?: number; sound?: MetronomeSound }) {
    const on = patch.on ?? !!this.settings.metronome;
    const volume = patch.volume ?? this.settings.metronomeVolume ?? 0.5;
    const sound = patch.sound ?? (this.settings.metronomeSound as MetronomeSound | undefined) ?? 'click';
    engine.setMetronome(on, volume, sound);
    this.updateSettings({ metronome: on, metronomeVolume: volume, metronomeSound: sound });
    this.emit();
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
    this.checkStale();
    this.emit();
  }

  /** Change project data that is a preference, not music (assistance, title): saved, not in undo. */
  amend(next: Project) {
    this.project = next;
    this.scheduleSave();
    this.checkStale();
    this.emit();
  }

  undo() {
    if (this.candidate) { this.cancelCandidate(); return; }
    if (this.pending) { this.cancelPending(); return; }
    const p = this.history.undo(this.project);
    if (p) { this.project = p; this.pruneSel(); this.ensureActiveTrack(); this.applyGrooveIfChanged(); this.scheduleSave(); this.emit(); }
  }

  redo() {
    const p = this.history.redo(this.project);
    if (p) { this.project = p; this.pruneSel(); this.ensureActiveTrack(); this.applyGrooveIfChanged(); this.scheduleSave(); this.emit(); }
  }

  private pruneSel() { this.pruneSelIn(this.project); }
  private pruneSelIn(p: Project) {
    const ids = new Set(p.notes.map((n) => n.id));
    for (const id of [...this.sel]) if (!ids.has(id)) this.sel.delete(id);
  }

  private ensureActiveTrack() {
    if (!this.project.tracks.some((t) => t.id === this.activeTrackId)) this.activeTrackId = this.project.tracks[0].id;
  }

  setTool(t: Tool) { this.tool = t; if (t !== 'select') { /* keep selection visible */ } this.emit(); }
  /** The advanced brush the rail's 進階筆 button stands for (last one used). */
  advBrush: BrushId = 'kaleido';
  setBrush(b: BrushId) {
    this.brush = b;
    this.tool = 'draw';
    if (isAdvanced(b)) this.advBrush = b;
    this.updateSettings({ brush: b });
    this.emit();
  }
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

  // ── P2: reversible tone tweak per voice ──
  toneOf(trackId: string): ToneTweak {
    const t = this.project.tracks.find((x) => x.id === trackId);
    return { bright: 0, attack: 0, release: 0, ...((t && trackExt(t).tone) ?? {}) };
  }
  /** Live while dragging (no undo step); `commitToneFrom(base)` makes the drag one step. */
  setTone(trackId: string, patch: Partial<ToneTweak>) {
    const tone = { ...this.toneOf(trackId), ...patch };
    const flat = Math.abs(tone.bright) < 1e-3 && Math.abs(tone.attack) < 1e-3 && Math.abs(tone.release) < 1e-3;
    this.project = withTone(this.project, trackId, flat ? null : tone);
    this.emit();
  }
  commitToneFrom(base: Project) {
    if (base === this.project) return;
    this.history.push(base, '音色微調');
    this.scheduleSave();
    this.emit();
  }
  resetTone(trackId: string) {
    this.commit(withTone(this.project, trackId, null), '音色回到原本');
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
  /** Shift (and if needed widen) the visible register so these pitches are on screen. */
  revealPitches(ps: number[]) {
    if (!ps.length) return;
    const lo = Math.floor(Math.min(...ps)) - 2;
    const hi = Math.ceil(Math.max(...ps)) + 2;
    const { pitchLow, pitchHigh } = this.view;
    if (lo >= pitchLow && hi <= pitchHigh) return;
    // widen to the union so nothing already visible leaves the screen
    this.view = { ...this.view, pitchLow: Math.max(0, Math.min(lo, pitchLow)), pitchHigh: Math.min(127, Math.max(hi, pitchHigh)) };
  }
  setZoom(z: number) { this.view = { ...this.view, zoom: Math.max(1, Math.min(8, z)) }; this.emit(); }

  // ── tracks / timbre ──
  get activeTrack() { return this.project.tracks.find((t) => t.id === this.activeTrackId) ?? this.project.tracks[0]; }
  setActiveTrack(id: string) {
    if (isLockedTrack(this.project, id)) { this.say('伴奏是鎖住的，不會被畫到；要改它請先在「和聲底色」解鎖', 'info'); return; }
    this.activeTrackId = id; this.sel.clear(); this.emit();
  }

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
    const locked = this.lockedTracks;
    const byId = locked.size ? new Map(this.project.notes.map((n) => [n.id, n])) : null;
    for (const id of ids) if (!byId || !locked.has(byId.get(id)?.trackId ?? '')) this.sel.add(id);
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
  /** While a preview is pending: hear / see the work as it was ('before') or with the preview ('after'). */
  pendingView: 'after' | 'before' = 'after';
  comparePending(view?: 'after' | 'before') {
    if (!this.pending) return;
    this.pendingView = view ?? (this.pendingView === 'after' ? 'before' : 'after');
    this.emit();
  }

  preview(kind: string, label: string, make: (base: Project, seed: number) => Project, rerollable = false, seed0?: number) {
    const base = this.project;
    const ids = new Set(this.sel);
    this.pendingView = 'after';
    let seed = seed0 ?? Math.floor(Math.random() * 4294967295);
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
  rerollPending() {
    if (!this.pending?.reroll) return;
    const p = this.pending.reroll();
    this.pending = { ...this.pending, project: p };
    this.pendingView = 'after';
    for (const n of p.notes) if (!this.project.notes.some((b) => b.id === n.id)) this.sel.add(n.id);
    this.pruneSelIn(p);
    this.emit();
  }
  applyPending() {
    if (!this.pending) return;
    const { project, label } = this.pending;
    this.pending = null;
    this.pendingView = 'after';
    this.commit(project, label);
  }
  cancelPending() {
    if (!this.pending) return;
    this.pending = null;
    this.pendingView = 'after';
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
    engine.play(from, () => this.heard, this.loop);
    this.playing = true;
    this.emit();
  }

  /** Play just a span once (stroke audition). */
  async playSpan(start: number, end: number) {
    if (this.playing) return;
    if (!engine.running) return;
    engine.play(start, () => this.heard, { start, end: Math.min(this.shown.lengthTicks, end) });
    this.playing = true;
    const ms = ((end - start) / 960) * (60 / this.shown.tempoBpm) * 1000;
    // stop only this audition: any later start (play, seek, record) makes the timer stale
    const run = this.playRun;
    setTimeout(() => { if (this.playRun === run && this.playing && engine.playing) { engine.stop(); this.playing = false; this.emit(); } }, ms + 30);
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
    if (this.playing) engine.play(t, () => this.heard, this.loop);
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
    await this.init();
    await this.saveNow();
    this.stop();
    const p = newProject();
    this.setLoaded(newId('local'), p);
    await this.saveNow();
    this.emit();
  }

  async openWork(key: string) {
    await this.init();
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
    await this.init();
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
    await this.init();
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
      // drum settings from other implementations are kept verbatim but can't be played here
      const ext = r.project.extensions ?? {};
      const drumLike = Object.entries(ext).filter(([k, v]) => k !== EXT && /groove|drum|rhythm|beat|percussion|鼓/i.test(k + JSON.stringify(v).slice(0, 4000)));
      if (drumLike.length) r.warnings.push('此檔有額外的鼓點設定，目前無法還原；旋律可以正常播放，設定會原封不動保留。');
      if ((ext[EXT] as { groove?: { on?: boolean } } | undefined)?.groove) r.warnings.push('此檔帶有本工具的律動設定，開啟後不會自動播放。');
    }
    return r;
  }

  /** `melody`: without the backing voices (their patches, harmony strips and backing record go too); `all`: everything. */
  exportWildFile(scope: 'all' | 'melody' = 'all'): { name: string; blob: Blob } {
    let p = this.project;
    const b = backingOf(p);
    if (scope === 'melody' && b) {
      const drop = new Set(b.trackIds);
      const tracks = p.tracks.filter((t) => !drop.has(t.id));
      const used = new Set(tracks.map((t) => t.patchId));
      const ext = { ...projectExt(p) };
      delete ext.backing; delete ext.harmony; delete ext.versions;
      p = { ...p, tracks, patches: p.patches.filter((x) => used.has(x.id) || !p.tracks.some((t) => t.patchId === x.id)), notes: p.notes.filter((n) => !drop.has(n.trackId)), extensions: { ...(p.extensions ?? {}), [EXT]: ext } };
    }
    return { name: safeFileName(scope === 'melody' && b ? `${this.project.title}-旋律` : this.project.title, '.wild.json'), blob: new Blob([exportWild(p)], { type: 'application/json' }) };
  }

  exportMidiFile(trackIds?: string[], pitchBend = false): { name: string; blob: Blob } {
    const bytes = exportMidi(this.project, {
      trackIds,
      pitchBend,
      programOf: (pid) => {
        const p = this.project.patches.find((x) => x.id === pid);
        return p ? recipeOf(p)?.gm : undefined;
      },
    });
    return { name: safeFileName(this.project.title, '.mid'), blob: new Blob([bytes.slice().buffer as ArrayBuffer], { type: 'audio/midi' }) };
  }

  async exportWavFile(trackIds: Set<string> | undefined, onProgress: (f: number) => void, withGroove = false, withCompanion = false): Promise<{ name: string; blob: Blob; peak: number; seconds: number; scaled: number }> {
    const g = this.grooveCfg;
    const groove = withGroove ? { settings: { preset: g.preset, variant: g.variant, swing: g.swing, density: g.density, dynamics: g.dynamics, adaptive: g.adaptive, rhythm: isCustomRhythm(g.rhythm) ? g.rhythm : null }, volume: g.volume } : null;
    const src = withCompanion ? withPartner(this.project, partnerPatch, { ...partnerOf(this.project), on: true }) : this.project;
    const ids = trackIds && withCompanion ? new Set([...trackIds, PARTNER_TRACK]) : trackIds;
    const buf = await renderProject(src, { portable: engine.portable, trackIds: ids, onProgress, groove });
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
