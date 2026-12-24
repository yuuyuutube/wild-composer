/**
 * The garden's state. Wizard, Studio, Laboratory and Herbarium all work on THIS object and
 * the ONE garden in it — there is no second copy, so switching modes or reopening never
 * loses a choice. Every change of the garden is a new immutable Garden through `commit`
 * (Undo / Redo are exact). Candidates live outside the garden until the person keeps one:
 * listening to, rerolling or dismissing them never changes anything (G05-07).
 */
import { useEffect, useState } from 'preact/hooks';
import { engine } from '@core/audio/engine';
import { renderProject, bufferChannels, safetyScale } from '@core/audio/render';
import { encodeWav } from '@core/storage/wav';
import { exportMidi, midiLosses } from '@core/storage/midi';
import { exportWild, parseWild, safeFileName } from '@core/storage/wmf';
import { parseWrf, serializeWrf, type WrfDoc } from '@core/storage/wrf';
import { putHandoff, toolUrl, takeHandoff, handoffFromHash, clearHandoffHash, type Handoff } from '@core/storage/handoff';
import { returnInfoOf, withReturnInfo, RETURN_EXT, type CollageReturn } from '@core/storage/collageReturn';
import { harmonyOf } from '@core/harmony/model';
import { makeRng, randomSeed } from '@core/domain/rng';
import { newId } from '@core/domain/ids';
import { STAMPS, realizeStamp } from '@core/domain/stamps';
import { generatePhrase, DEFAULT_PHRASE_OPTIONS } from '@core/domain/phrase';
import { stampFromSelection, exportLibrary } from '@core/domain/privateStamps';
import { saveStamp as saveStamp01, listStamps } from '@core/storage/db';
import type { Mode, Note, Project } from '@core/domain/types';
import * as db from './db';
import { BAR, LEAD, NO_LOCKS, type Clip, type Environment, type Garden, type LockSpec, type Mel, type Revision, type WizardPath, type WizardStep, type WorkMode } from '../engine/types';
import {
  addEnvironment, addRevision, currentEnv, envById, keepCandidate, leadPatch, makeRevision, newGarden, prefsOf, removeRevision, revById, selected, spaceFor, updateRevision, useEnvironment,
} from '../engine/garden';
import { vary, type Amplitude, type Batch, type Candidate, type Direction, summarize } from '../engine/evolve';
import { extend, type GrowDir } from '../engine/grow';
import { crossbreed, type CountRule, type CrossMethod } from '../engine/cross';
import { compose, keyOf, MELODY_TRACK } from '../engine/compose';
import { addClip, clipOf, draftShape, materialize, moveClip, newJourney, removeClip, restClip, setClip, updateJourney } from '../engine/journey';
import { presetEnv } from '../engine/envs';
import { SEEDS, seedMel, type SeedDef } from '../engine/seeds';
import { envFromWrf, rhythmOfMel, seedFromWrf, type RhythmSeedCfg } from '../engine/rhythmSeed';
import { importFromProject, journeyProject, parseGarden, revisionProject, serializeGarden, guessMelodyTrack, exportErrors, BACKUP_EXT } from '../engine/io';
import { append, breathe, invert, melErrors, mkNote, nid, noteEnd, prune, repeat, retrograde, scaleTime, sequence, setEnding, sorted, transpose, type ToolResult } from '../engine/mel';
import { validateConstraints } from '../engine/locks';
import * as wiz from '../engine/wizard';

export type Tone = 'info' | 'warn' | 'error';
export interface Notice { id: number; text: string; kind: Tone }
export interface AskOption { id: string; label: string; hint?: string; primary?: boolean; danger?: boolean }
export interface AskReq { title: string; body?: string; options: AskOption[]; resolve: (id: string | null) => void }

/** What is sounding. */
export type Target =
  | { kind: 'rev'; id: string }
  | { kind: 'cand'; id: string }
  | { kind: 'journey'; id: string }
  | { kind: 'mel'; key: string; mel: Mel; label: string };

export interface FileOut { name: string; blob: Blob }

const HISTORY_LIMIT = 150;
const SAVE_DELAY = 600;
const DEV = (import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV ?? false;

const r4 = (v: number) => Math.round(v * 10000) / 10000;

export class GardenStore {
  garden: Garden = newGarden();
  key = newId('garden');
  ready = false;
  saveState: 'idle' | 'saving' | 'saved' | 'error' = 'idle';
  saveError = '';
  gardens: Array<Omit<db.GardenRecord, 'garden'>> = [];
  siblings: db.SiblingWork[] = [];
  settings: db.Settings = db.loadSettings();
  notice: Notice | null = null;
  askReq: AskReq | null = null;
  rev = 0;

  // candidates (never in the garden until kept)
  batch: Batch | null = null;
  focus: string | null = null;
  /** The person's gene locks for evolving (Studio and Wizard step 4). */
  locks: LockSpec = { ...NO_LOCKS };
  amp: Amplitude = 'cousin';
  dirs: Direction[] = [];
  scope: { a: number; b: number } | null = null;
  maxChanges: number | null = null;

  // editing
  noteSel: string | null = null;
  growPicked: string | null = null;

  // transport
  playing = false;
  target: Target | null = null;
  audio: 'off' | 'running' | 'suspended' | 'error' = 'off';
  cursor = 0;
  /** Compare a world without switching the garden's world (A/B of backgrounds). */
  auditionEnvId: string | null = null;

  private past: Array<{ g: Garden; label: string }> = [];
  private future: Array<{ g: Garden; label: string }> = [];
  private subs = new Set<() => void>();
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private noticeTimer: ReturnType<typeof setTimeout> | null = null;
  private memo = new WeakMap<Mel, Map<string, Project>>();

  constructor() {
    engine.portable = !!this.settings.portable;
    if (this.settings.master !== undefined) engine.setMaster(this.settings.master);
    engine.onTransport = (t) => { this.playing = t.playing; if (!t.playing) this.cursor = 0; this.emit(); };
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
  setSetting(patch: Partial<db.Settings>) {
    this.settings = { ...this.settings, ...patch };
    db.saveSettings(this.settings);
    if (patch.portable !== undefined) engine.portable = patch.portable;
    if (patch.master !== undefined) engine.setMaster(patch.master);
    if (patch.withWorld !== undefined && this.playing) this.applyGroove();
    this.emit();
  }

  // ── history ──
  get canUndo() { return this.past.length > 0; }
  get canRedo() { return this.future.length > 0; }
  get undoLabel() { return this.past[this.past.length - 1]?.label; }
  get redoLabel() { return this.future[this.future.length - 1]?.label; }

  commit(next: Garden, label: string) {
    if (next === this.garden) return;
    this.past.push({ g: this.garden, label });
    if (this.past.length > HISTORY_LIMIT) this.past.shift();
    this.future = [];
    this.setGarden(next);
  }
  /** Changes that are not musical decisions (mode, which one is selected): saved, not in Undo. */
  quiet(next: Garden) { this.setGarden(next); }
  private setGarden(next: Garden) {
    this.garden = { ...next, updatedAt: Date.now() };
    this.rev++;
    if (this.noteSel && !this.current?.mel.notes.some((n) => n.id === this.noteSel)) this.noteSel = null;
    this.scheduleSave();
    this.emit();
  }
  undo() {
    const e = this.past.pop();
    if (!e) return;
    this.future.push({ g: this.garden, label: e.label });
    this.setGarden(e.g);
    this.say(`已復原：${e.label}`);
  }
  redo() {
    const e = this.future.pop();
    if (!e) return;
    this.past.push({ g: this.garden, label: e.label });
    this.setGarden(e.g);
    this.say(`已重做：${e.label}`);
  }

  // ── persistence ──
  async init() {
    try {
      this.gardens = await db.listGardens();
      const last = this.settings.lastGarden && this.gardens.find((x) => x.key === this.settings.lastGarden) ? this.settings.lastGarden : this.gardens[0]?.key;
      if (last) {
        const g = await db.loadGarden(last);
        if (g) { this.key = last; this.garden = g; }
      }
    } catch (e) {
      this.saveState = 'error';
      this.saveError = String((e as Error).message ?? e);
    }
    this.ready = true;
    this.emit();
    void db.siblingWorks().then((w) => { this.siblings = w; this.emit(); }).catch(() => undefined);
  }
  scheduleSave() {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => { void this.saveNow(); }, SAVE_DELAY);
  }
  async saveNow() {
    if (this.saveTimer) { clearTimeout(this.saveTimer); this.saveTimer = null; }
    if (!this.garden.revisions.length && !this.garden.environments.length) return;
    this.saveState = 'saving';
    this.emit();
    try {
      await db.saveGarden(this.key, this.garden);
      await db.syncProjects(this.key, this.publishedRecords());
      if (this.settings.lastGarden !== this.key) this.setSetting({ lastGarden: this.key });
      this.saveState = 'saved';
      this.saveError = '';
      this.gardens = await db.listGardens();
    } catch (e) {
      this.saveState = 'error';
      this.saveError = String((e as Error).message ?? e);
    }
    this.emit();
  }
  /** Collected specimens and journeys as WMF (what 04 reads from this database). */
  publishedRecords(): db.ProjectRecord[] {
    const g = this.garden;
    const out: db.ProjectRecord[] = [];
    for (const r of g.revisions) {
      if (!r.collected || !r.mel.notes.length) continue;
      const p = revisionProject(g, r, { withWorld: !!envById(g, r.envId ?? null)?.backing, env: envById(g, r.envId ?? null) });
      if (exportErrors(p).length) continue;
      out.push({ key: `${this.key}:${r.id}`, title: `${g.title}・${r.name}`.slice(0, 80), updatedAt: r.createdAt, project: p, gardenKey: this.key });
    }
    for (const j of g.journeys) {
      if (!j.clips.length) continue;
      const { project } = journeyProject(g, j, { env: currentEnv(g), withWorld: !!currentEnv(g)?.backing });
      if (exportErrors(project).length || !project.notes.length) continue;
      out.push({ key: `${this.key}:${j.id}`, title: `${g.title}・${j.title}`.slice(0, 80), updatedAt: g.updatedAt, project, gardenKey: this.key });
    }
    return out;
  }
  async openGarden(key: string) {
    await this.saveNow();
    const g = await db.loadGarden(key);
    if (!g) { this.say('找不到這座花園', 'warn'); return; }
    this.stop();
    this.key = key; this.garden = g; this.past = []; this.future = []; this.batch = null; this.focus = null; this.noteSel = null;
    this.setSetting({ lastGarden: key });
    this.rev++;
    this.emit();
  }
  async newGardenAction(title = '新的花園') {
    await this.saveNow();
    this.stop();
    this.key = newId('garden');
    this.garden = newGarden(title, { timbre: this.garden.timbre });
    this.past = []; this.future = []; this.batch = null; this.focus = null; this.noteSel = null;
    this.rev++;
    this.emit();
  }
  async deleteGardenAction(key: string) {
    const ok = await this.ask('刪除這座花園？', [{ id: 'del', label: '刪除', danger: true }, { id: 'no', label: '取消', primary: true }], '花園裡的所有版本、世界與旅程都會從這台裝置移除，無法復原（可以先下載備份）。');
    if (ok !== 'del') return;
    await db.deleteGarden(key);
    if (key === this.key) await this.newGardenAction();
    this.gardens = await db.listGardens();
    this.emit();
  }
  rename(title: string) { if (title.trim() && title !== this.garden.title) this.commit({ ...this.garden, title: title.trim().slice(0, 80) }, '改名'); }
  setMode(mode: WorkMode) { if (mode !== this.garden.mode) { this.quiet({ ...this.garden, mode }); } }
  setFreedom(freedom: Mode) { this.commit({ ...this.garden, freedom }, `自由度：${freedom === 'greenhouse' ? '溫室' : freedom === 'wild' ? '野生' : '無重力'}`); }
  setTempo(bpm: number) { const t = Math.max(40, Math.min(220, Math.round(bpm))); if (t !== this.garden.tempoBpm) this.commit({ ...this.garden, tempoBpm: t }, `速度 ${t}`); }
  setTimbre(id: string) { this.commit({ ...this.garden, timbre: id }, '新種子的音色'); }

  // ── selection ──
  get current(): Revision | null { return selected(this.garden); }
  select(id: string) {
    if (id === this.garden.selectedId) return;
    this.quiet({ ...this.garden, selectedId: id });
    this.noteSel = null;
    if (this.batch && !this.batch.parentIds.includes(id)) { this.batch = null; this.focus = null; }
  }
  get env(): Environment | null { return currentEnv(this.garden); }

  // ── seeds ──
  /** Plant a curated seed as a new root (its own family). */
  plantSeed(def: SeedDef) {
    const g = this.garden;
    const rev = makeRevision(g, { mel: seedMel(def), op: { kind: 'seed', label: '種下' }, origin: 'seed', name: def.name, category: def.category, patch: leadPatch(def.timbre ?? g.timbre), source: { kind: 'curated', id: def.id, title: def.name }, envId: g.envId });
    const r = addRevision(g, rev);
    if (r.error) { this.say(r.error, 'error'); return null; }
    this.commit(r.garden, `種下「${def.name}」`);
    return rev;
  }
  /** An empty pot of `bars` bars to draw in by hand. */
  plantBlank(bars = 2, name = '空白的盆') {
    const g = this.garden;
    const rev = makeRevision(g, { mel: { notes: [], lengthTicks: bars * BAR }, op: { kind: 'blank', label: '空白' }, origin: 'human', name, source: { kind: 'blank' } });
    const r = addRevision(g, rev);
    this.commit(r.garden, '新的空白盆');
    return rev;
  }
  /** A line from anywhere (stamp, dice, rhythm, game result) as a new root. */
  plantMel(mel: Mel, name: string, origin: Revision['origin'], source: Revision['source'], parentIds: string[] = [], op = { kind: 'plant', label: '種下' }) {
    const e = melErrors(mel);
    if (e.length) { this.say(e[0], 'error'); return null; }
    const g = this.garden;
    const rev = makeRevision(g, { mel, op, origin, name, source, parentIds: parentIds.filter((p) => g.revisions.some((r) => r.id === p)) });
    const r = addRevision(g, rev);
    if (r.error) { this.say(r.error, 'error'); return null; }
    this.commit(r.garden, `種下「${name}」`);
    return rev;
  }
  /** 01's stamps (curated library), realized in the world's key. */
  plantStamp(stampId: string) {
    const st = STAMPS.find((s) => s.id === stampId);
    if (!st) return null;
    const k = keyOf(this.env);
    const bars = Math.max(1, Math.ceil(st.lengthTicks / BAR));
    const evs = realizeStamp(st, { anchorTick: 0, anchorPitch: st.register === 'low' ? 52 : st.register === 'high' ? 76 : 67, stretch: 1, steps: 0, variant: 0, assistance: { pitchSnap: this.garden.freedom === 'zero-gravity' ? 'off' : 'scale', timeSnapTicks: 240, rootPitchClass: k.rootPitchClass, scaleIntervals: k.scaleIntervals }, lengthTicks: bars * BAR });
    const mel: Mel = { lengthTicks: bars * BAR, notes: evs.filter((e) => e.tick < bars * BAR).map((e) => mkNote(e.tick, Math.max(1, Math.min(e.dur, bars * BAR - e.tick)), e.pitch, e.vel, nid(), e.curve)) };
    return this.plantMel(mel, st.name, 'seed', { kind: 'stamp', id: st.id, title: st.name, tool: '01' });
  }
  /** 01's phrase dice: one roll as a seed. */
  plantDice(seed = randomSeed()) {
    const k = keyOf(this.env);
    const ph = generatePhrase({ ...DEFAULT_PHRASE_OPTIONS, bars: 2 }, { assistance: { pitchSnap: 'scale', timeSnapTicks: 240, rootPitchClass: k.rootPitchClass, scaleIntervals: k.scaleIntervals }, start: 0, anchorPitch: 67, low: 57, high: 81 }, seed);
    const mel: Mel = { lengthTicks: ph.lengthTicks, notes: ph.events.map((e) => mkNote(e.tick, Math.max(1, Math.min(e.dur, ph.lengthTicks - e.tick)), e.pitch, e.vel, nid(), e.curve)) };
    return this.plantMel(mel, `骰子・${ph.personality}`, 'seed', { kind: 'dice', id: String(seed), title: ph.personality, tool: '01' });
  }
  /** A rhythm voice → a seed (03 RHYTHM FIRST rules). */
  plantFromRhythm(doc: WrfDoc, cfg: RhythmSeedCfg, fileName?: string) {
    const k = keyOf(this.env);
    const r = seedFromWrf(doc, { ...cfg, key: cfg.key ?? { root: k.rootPitchClass, intervals: k.scaleIntervals } });
    if (!r.mel.notes.length) { this.say('這個聲部沒有可以用的起音', 'warn'); return null; }
    const rev = this.plantMel(r.mel, `節奏種子・${doc.title || '我的節奏'}`, 'import', { kind: 'rhythm-first', title: doc.title, fileName, tool: '03' });
    if (rev) this.say(`從 ${r.onsets} 個起音長出一顆種子${r.notes.length ? `。${r.notes[0]}` : ''}；音高可以接著自己改`, 'info', 6000);
    return rev;
  }

  // ── worlds ──
  /** Use a preset world (added to the garden the first time). */
  useWorld(presetId: string | null) {
    let g = this.garden;
    if (presetId === null) { this.commit(useEnvironment(g, null, false), '不用伴奏'); return; }
    let env = g.environments.find((e) => e.presetId === presetId && e.source?.kind === 'preset');
    if (!env) {
      const e = presetEnv(presetId, newId('env'));
      if (!e) return;
      env = e;
      g = addEnvironment(g, e, false);
    }
    const before = g.tempoBpm;
    g = useEnvironment(g, env.id);
    this.commit(g, `世界：${env.name}`);
    if (before !== g.tempoBpm) this.say(`換到「${env.name}」：速度 ${before} → ${g.tempoBpm}（音符的拍點不變，可以復原）`, 'info', 5500);
    if (this.playing) this.applyGroove();
  }
  useEnv(id: string | null) {
    const env = envById(this.garden, id);
    this.commit(useEnvironment(this.garden, id), env ? `世界：${env.name}` : '不用伴奏');
    if (this.playing) this.applyGroove();
  }
  /** «我的世界» from a WMF: every track except the chosen melody track (or all, when nothing is the melody). */
  addWorldFromProject(p: Project, o: { title?: string; fileName?: string; kind?: 'wmf' | 'sibling' | 'handoff'; tool?: string; melodyTrack?: string | null } = {}) {
    const ids = p.tracks.filter((t) => t.id !== o.melodyTrack && p.notes.some((n) => n.trackId === t.id)).map((t) => t.id);
    if (!ids.length) { this.say('這份作品沒有可以當伴奏的聲部', 'warn'); return null; }
    const host = { ...p, tracks: [...p.tracks, { id: '__none', name: '', patchId: p.patches[0]?.id ?? 'x', gain: 0 }] };
    const im = importFromProject(host, { melodyTrack: '__none', backingTracks: ids, title: o.title ?? p.title, fileName: o.fileName, kind: o.kind, tool: o.tool });
    if ('error' in im || !im.env) { this.say('不能當成伴奏', 'error'); return null; }
    let env = im.env;
    if (p.extensions?.[RETURN_EXT]) env = { ...env, source: { ...env.source!, title: env.source!.title } };
    const g = useEnvironment(addEnvironment(this.garden, env, false), env.id);
    this.commit(g, `世界：${env.name}`);
    return env;
  }
  addWorldFromWrf(doc: WrfDoc, fileName?: string, opts: { onlyDrums?: boolean } = {}) {
    const base = this.env;
    let env = envFromWrf(doc, { fileName });
    // keep the current harmony when adding drums to it (one world = harmony + drums)
    if (base?.backing && !opts.onlyDrums) env = { ...base, id: newId('env'), name: `${base.name}＋${doc.title || '我的節奏'}`, groove: env.groove, wrf: doc, conditions: [...base.conditions.filter((c) => !c.startsWith('鼓')), ...env.conditions.slice(0, 1)], presetId: 'mine', source: { kind: 'wrf', title: doc.title, fileName } };
    const g = useEnvironment(addEnvironment(this.garden, env, false), env.id, !base?.backing);
    this.commit(g, `世界：${env.name}`);
    if (this.playing) this.applyGroove();
    return env;
  }
  /** Listen to the current line in another world without switching (A/B of backgrounds). */
  auditionWorld(presetOrEnvId: string | null) {
    let env = envById(this.garden, presetOrEnvId);
    if (!env && presetOrEnvId) {
      env = this.garden.environments.find((e) => e.presetId === presetOrEnvId && e.source?.kind === 'preset') ?? null;
      if (!env) { const e = presetEnv(presetOrEnvId, newId('env')); if (e) { this.quiet(addEnvironment(this.garden, e, false)); env = e; } }
    }
    this.auditionEnvId = env?.id ?? 'none';
    if (this.playing) this.applyGroove();
    this.emit();
  }
  endAudition() { this.auditionEnvId = null; if (this.playing) this.applyGroove(); this.emit(); }
  get playEnv(): Environment | null { return this.auditionEnvId ? (this.auditionEnvId === 'none' ? null : envById(this.garden, this.auditionEnvId)) : this.env; }

  // ── candidates ──
  space(mel: Mel | null, len?: number) { return spaceFor(this.garden, mel, len ?? mel?.lengthTicks); }
  get candidates(): Candidate[] { return this.batch?.candidates ?? []; }
  candById(id: string | null) { return this.batch?.candidates.find((c) => c.id === id) ?? null; }

  setLocks(patch: Partial<LockSpec>) { this.locks = { ...this.locks, ...patch }; this.emit(); }
  toggleProtect(noteId: string) {
    const has = this.locks.protectIds.includes(noteId);
    this.locks = { ...this.locks, protectIds: has ? this.locks.protectIds.filter((x) => x !== noteId) : [...this.locks.protectIds, noteId] };
    this.emit();
  }
  clearLocks() { this.locks = { ...NO_LOCKS }; this.emit(); }

  evolve(seed = randomSeed(), parent: Revision | null = this.current) {
    if (!parent) { this.say('先選一顆種子', 'warn'); return null; }
    const b = vary({ parent: parent.mel, parentId: parent.id, directions: this.dirs, amp: this.amp, locks: this.locks, space: this.space(parent.mel), prefs: prefsOf(this.garden), seed, scope: this.scope, maxChanges: this.maxChanges });
    return this.showBatch(b);
  }
  grow(dir: GrowDir, addTicks: number, o: { startOffset?: number; coreIds?: string[]; ancestorId?: string | null; seed?: number; parent?: Revision | null } = {}) {
    const parent = o.parent ?? this.current;
    if (!parent) { this.say('先選一顆種子', 'warn'); return null; }
    const anc = o.ancestorId ? revById(this.garden, o.ancestorId) : dir === 'recall' ? this.oldestAncestor(parent) : null;
    const b = extend({ parent: parent.mel, parentId: parent.id, dir, addTicks, startOffset: o.startOffset, coreIds: o.coreIds, ancestor: anc ? { id: anc.id, mel: anc.mel, name: anc.name } : null, space: this.space(parent.mel, parent.mel.lengthTicks + addTicks), prefs: prefsOf(this.garden), seed: o.seed ?? randomSeed() });
    return this.showBatch(b);
  }
  private oldestAncestor(r: Revision): Revision | null {
    let cur: Revision | null = r;
    let last: Revision | null = null;
    for (let k = 0; k < 200 && cur && cur.parentIds.length; k++) { last = revById(this.garden, cur.parentIds[0]); cur = last; }
    return last && last.id !== r.id ? last : null;
  }
  cross(bId: string, method: CrossMethod, o: { countRule?: CountRule; cutA?: number; entryB?: number; crossing?: 'cut' | 'whole'; alignOctave?: boolean } = {}) {
    const a = this.current, b = revById(this.garden, bId);
    if (!a || !b) { this.say('選兩顆種子：目前的這顆是 A，再挑一顆 B', 'warn'); return null; }
    if (a.id === b.id) { this.say('A 和 B 要是不同的兩顆', 'warn'); return null; }
    const res = crossbreed({ a: { id: a.id, mel: a.mel, name: a.name }, b: { id: b.id, mel: b.mel, name: b.name }, method, ...o, locks: this.locks, space: this.space(a.mel), seed: randomSeed() });
    return this.showBatch(res);
  }
  /** A toolbox technique (§6) as ONE candidate to hear before keeping it. */
  tool(kind: 'up' | 'down' | 'octUp' | 'octDown' | 'aug' | 'dim' | 'invert' | 'retro' | 'repeat' | 'seqUp' | 'seqDown' | 'breathe' | 'pruneWeak' | 'endHome' | 'endOpen' | 'sel-up' | 'sel-down', sel?: string[]) {
    const r = this.current;
    if (!r) return null;
    const m = r.mel;
    const ids = sel?.length ? new Set(sel) : null;
    const sp = this.space(m);
    const ladder = (p: number, k: number) => sp.step(p, k, 0);
    let res: ToolResult, label: string;
    const s = sorted(m);
    switch (kind) {
      case 'up': res = transpose(m, 2, ids); label = '移高一個全音'; break;
      case 'down': res = transpose(m, -2, ids); label = '移低一個全音'; break;
      case 'sel-up': res = transpose(m, 1, ids); label = '選的音高半音'; break;
      case 'sel-down': res = transpose(m, -1, ids); label = '選的音低半音'; break;
      case 'octUp': res = transpose(m, 12, ids); label = '高八度'; break;
      case 'octDown': res = transpose(m, -12, ids); label = '低八度'; break;
      case 'aug': res = scaleTime(m, 2); label = '慢慢說（時值加倍）'; break;
      case 'dim': res = scaleTime(m, 0.5); label = '快一點說（時值減半）'; break;
      case 'invert': { const pivot = s.length ? s[0].pitch : 64; res = invert(m, pivot, ids); label = `上下顛倒（以第一個音 ${Math.round(pivot)} 為中心）`; break; }
      case 'retro': res = retrograde(m); label = '倒著說'; break;
      case 'repeat': res = repeat(m, 1); label = '原樣再說一次'; break;
      case 'seqUp': res = sequence(m, 1, 1, 'diatonic', ladder); label = '模進（往上一級再說一次）'; break;
      case 'seqDown': res = sequence(m, -1, 1, 'diatonic', ladder); label = '模進（往下一級再說一次）'; break;
      case 'breathe': res = breathe(m, 240, ids); label = '增加留白'; break;
      case 'pruneWeak': { const weak = s.filter((n, i) => i > 0 && i < s.length - 1 && n.startTick % 960 !== 0 && n.durationTicks <= 480).map((n) => n.id); res = weak.length ? prune(m, new Set(weak)) : { ok: false, reason: '沒有可以修剪的弱拍短音' }; label = '修剪弱拍上的短音'; break; }
      case 'endHome': { const last = s[s.length - 1]; res = last ? setEnding(m, { pitch: sp.home(last.pitch) }) : { ok: false, reason: '沒有音' }; label = '結尾回到主音'; break; }
      case 'endOpen': { const last = s[s.length - 1]; res = last ? setEnding(m, { pitch: sp.step(sp.home(last.pitch), 4, last.startTick) }) : { ok: false, reason: '沒有音' }; label = '結尾停在第五級（還沒說完）'; break; }
    }
    if (!res.ok) { this.say(res.reason, 'warn'); return null; }
    if (melErrors(res.mel).length) { this.say(melErrors(res.mel)[0], 'warn'); return null; }
    const sm = summarize(m, res.mel);
    const c: Candidate = { id: nid(), mel: res.mel, op: { kind: 'tool', label, params: { tool: kind, selection: sel ?? null } }, seed: 0, algorithmVersion: 'garden-engine/1', lockSpec: NO_LOCKS, summary: { changed: [label, ...sm.changed, ...res.notes], kept: sm.kept }, span: sm.span, changedIds: sm.changedIds, parentIds: [r.id] };
    return this.showBatch({ id: nid(), parentIds: [r.id], kind: 'tool', candidates: [c], skipped: [], locks: [], seed: 0, createdAt: Date.now() });
  }
  private showBatch(b: Batch) {
    this.batch = b;
    this.focus = b.candidates[0]?.id ?? null;
    if (!b.candidates.length) this.say(b.skipped[0]?.reason ?? '沒有可用的候選', 'warn', 6000);
    if (this.playing && this.target?.kind === 'cand') this.listen(this.focus ? { kind: 'cand', id: this.focus } : null);
    this.emit();
    return b;
  }
  dismissBatch() { if (this.target?.kind === 'cand') this.stop(); this.batch = null; this.focus = null; this.emit(); }
  focusCand(id: string) { this.focus = id; if (this.playing && this.target?.kind === 'cand') this.listen({ kind: 'cand', id }); this.emit(); }
  /** Keep a candidate as a new revision (its parents stay). Returns the revision. */
  keep(id: string, name?: string, collect = false): Revision | null {
    const c = this.candById(id);
    if (!c) return null;
    const origin = this.batch?.kind === 'cross' ? 'cross' : this.batch?.kind === 'grow' ? 'grow' : this.batch?.kind === 'tool' ? 'rule' : 'rule';
    const k = keepCandidate(this.garden, c, origin, name);
    if (k.error) { this.say(k.error, 'error'); return null; }
    let g = k.garden;
    if (collect) g = updateRevision(g, k.rev.id, { collected: true });
    // keep the parent selected while auditioning the rest of the batch
    const parent = this.batch?.parentIds[0];
    if (parent && this.batch && this.batch.candidates.length > 1) g = { ...g, selectedId: parent };
    this.commit(g, `保留「${k.rev.name}」`);
    if (this.batch) { this.batch = { ...this.batch, candidates: this.batch.candidates.filter((x) => x.id !== id) }; this.focus = this.batch.candidates[0]?.id ?? null; if (!this.batch.candidates.length) this.batch = null; }
    this.say(`保留了「${k.rev.name}」：它在家族樹裡，親代沒有變`, 'info');
    return k.rev;
  }

  // ── hand editing (§5.2) ──
  /**
   * Hand edits go to a working copy: the first edit of a revision someone else depends on (or
   * made by the garden) branches a new 「親手」 revision; later edits refine that branch in place
   * (each one is an Undo step).
   */
  edit(fn: (m: Mel) => Mel | string, label: string): boolean {
    const r = this.current;
    if (!r) { this.say('先選一顆種子', 'warn'); return false; }
    const out = fn(r.mel);
    if (typeof out === 'string') { this.say(out, 'warn'); return false; }
    const e = melErrors(out);
    if (e.length) { this.say(e[0], 'warn'); return false; }
    const g = this.garden;
    const inPlace = r.origin === 'human' && !g.revisions.some((x) => x.parentIds.includes(r.id)) && !r.collected && !g.journeys.some((j) => j.clips.some((c) => c.revId === r.id));
    if (inPlace) {
      const changed = summarize(r.mel, out);
      this.commit({ ...g, revisions: g.revisions.map((x) => (x.id === r.id ? { ...x, mel: out, summary: { changed: [label, ...changed.changed], kept: [] } } : x)) }, label);
    } else {
      const rev = makeRevision(g, { mel: out, parentIds: [r.id], op: { kind: 'edit', label }, origin: 'human', name: `${r.name}・親手`, summary: summarize(r.mel, out) });
      const a = addRevision(g, rev);
      if (a.error) { this.say(a.error, 'error'); return false; }
      this.commit(a.garden, label);
      this.say('分出新的一枝', 'info', 3500);
    }
    return true;
  }
  private noteOp(id: string | null, fn: (n: Note, m: Mel) => Note | null | string, label: string) {
    const nidSel = id ?? this.noteSel;
    if (!nidSel) { this.say('先點一個音', 'warn'); return false; }
    return this.edit((m) => {
      const n = m.notes.find((x) => x.id === nidSel);
      if (!n) return '找不到這個音';
      const x = fn(n, m);
      if (typeof x === 'string') return x;
      return { ...m, notes: x ? m.notes.map((y) => (y.id === nidSel ? x : y)) : m.notes.filter((y) => y.id !== nidSel) };
    }, label);
  }
  higher(id?: string) { const sp = this.space(this.current?.mel ?? null); return this.noteOp(id ?? null, (n) => ({ ...n, pitch: r4(sp.step(n.pitch, 1, n.startTick)) }), '高一點'); }
  lower(id?: string) { const sp = this.space(this.current?.mel ?? null); return this.noteOp(id ?? null, (n) => ({ ...n, pitch: r4(sp.step(n.pitch, -1, n.startTick)) }), '低一點'); }
  nudgePitch(semis: number, id?: string) { return this.noteOp(id ?? null, (n) => { const p = r4(n.pitch + semis); return p < 0 || p > 127 ? '超出音域' : { ...n, pitch: p }; }, semis > 0 ? '升高半音' : '降低半音'); }
  sameAsPrev(id?: string) {
    return this.noteOp(id ?? null, (n, m) => { const prev = sorted(m).filter((x) => x.startTick < n.startTick).pop(); return prev ? { ...n, pitch: prev.pitch, pitchCurve: undefined } : '前面沒有音'; }, '和前一個音同音');
  }
  longer(id?: string) {
    return this.noteOp(id ?? null, (n, m) => { const d = n.durationTicks + 240; return n.startTick + d > m.lengthTicks ? '已經到片段的結尾了' : { ...n, durationTicks: d }; }, '拉長');
  }
  shorter(id?: string) {
    return this.noteOp(id ?? null, (n) => { const d = Math.max(60, n.durationTicks - 240); if (d === n.durationTicks) return '已經很短了'; const x: Note = { ...n, durationTicks: d }; if (x.pitchCurve) { x.pitchCurve = x.pitchCurve.filter((c) => c.tickOffset <= d); if (!x.pitchCurve.length) delete x.pitchCurve; } return x; }, '縮短');
  }
  softer(id?: string) { return this.noteOp(id ?? null, (n) => ({ ...n, velocity: Math.max(0.1, r4(n.velocity - 0.15)) }), '安靜一點'); }
  louder(id?: string) { return this.noteOp(id ?? null, (n) => ({ ...n, velocity: Math.min(1, r4(n.velocity + 0.15)) }), '大聲一點'); }
  earlier(id?: string) { return this.noteOp(id ?? null, (n) => (n.startTick >= 120 ? { ...n, startTick: n.startTick - 120 } : '已經在最前面'), '提早一點'); }
  later(id?: string) { return this.noteOp(id ?? null, (n, m) => (noteEnd(n) + 120 <= m.lengthTicks ? { ...n, startTick: n.startTick + 120 } : '後面沒有空間'), '延後一點'); }
  restNote(id?: string) { const ok = this.noteOp(id ?? null, () => null, '變成休止'); if (ok) this.noteSel = null; return ok; }
  addNoteAt(tick: number, pitch: number, dur = 480) {
    const t = Math.max(0, Math.round(tick / 60) * 60);
    let id = '';
    const ok = this.edit((m) => {
      if (t >= m.lengthTicks) return '超出片段長度';
      const d = Math.max(60, Math.min(dur, m.lengthTicks - t));
      const n = mkNote(t, d, Math.max(0, Math.min(127, pitch)), 0.72);
      id = n.id;
      return { ...m, notes: [...m.notes, n] };
    }, '加一個音');
    if (ok) { this.noteSel = id; const n = this.current?.mel.notes.find((x) => x.id === id); if (n) void this.tapNote(n); }
    return ok;
  }
  /** A finished drag in the note view: move / stretch one note (one undo step). */
  moveNote(id: string, patch: { startTick: number; pitch: number; durationTicks: number }) {
    const was = this.current?.mel.notes.find((n) => n.id === id);
    const label = was && was.durationTicks !== patch.durationTicks ? '拉長／縮短' : '移動';
    return this.noteOp(id, (n, m) => {
      if (patch.startTick < 0 || patch.startTick + patch.durationTicks > m.lengthTicks) return '超出片段';
      if (patch.pitch < 0 || patch.pitch > 127) return '超出音域';
      const x: Note = { ...n, startTick: patch.startTick, pitch: r4(patch.pitch), durationTicks: patch.durationTicks };
      if (x.pitchCurve) { x.pitchCurve = x.pitchCurve.filter((c) => c.tickOffset <= x.durationTicks); if (!x.pitchCurve.length) delete x.pitchCurve; }
      return x;
    }, label);
  }
  /** Change the clip length (add or remove bars at the end; notes past the end are not deleted silently). */
  setLength(bars: number) {
    return this.edit((m) => {
      const L = Math.max(1, Math.min(32, Math.round(bars))) * BAR;
      if (m.notes.some((n) => noteEnd(n) > L)) return '縮短會切掉後面的音：先刪掉或移動那些音';
      return { ...m, lengthTicks: L };
    }, `長度 ${bars} 小節`);
  }
  selectNote(id: string | null) { this.noteSel = id; this.emit(); }
  /** Hear one note on its own (tap). */
  async tapNote(n: Pick<Note, 'pitch' | 'durationTicks' | 'velocity' | 'pitchCurve'>) {
    if (!(await engine.ensure())) return;
    const r = this.current;
    engine.playNote(r?.patch ?? leadPatch(this.garden.timbre), { ...n, durationTicks: Math.min(n.durationTicks, 960) }, 0.8, this.garden.tempoBpm);
  }

  // ── herbarium ──
  collect(id: string, on = true) { const r = revById(this.garden, id); if (r) this.commit(updateRevision(this.garden, id, { collected: on }), on ? `收藏「${r.name}」` : `取消收藏「${r.name}」`); }
  renameRev(id: string, name: string) { const r = revById(this.garden, id); if (r && name.trim() && name !== r.name) this.commit(updateRevision(this.garden, id, { name: name.trim().slice(0, 60) }), '改名'); }
  setNotes(id: string, userNotes: string) { this.commit(updateRevision(this.garden, id, { userNotes: userNotes.slice(0, 2000) }), '寫筆記'); }
  setTags(id: string, tags: string[]) { this.commit(updateRevision(this.garden, id, { tags: [...new Set(tags.map((t) => t.trim()).filter(Boolean))].slice(0, 12) }), '標籤'); }
  archive(id: string, on = true) { this.commit(updateRevision(this.garden, id, { archived: on }), on ? '收起來' : '拿出來'); }
  async remove(id: string) {
    const r = removeRevision(this.garden, id);
    if (r.error) { this.say(r.error, 'warn', 6000); return; }
    this.commit(r.garden, '刪除一個版本');
  }
  journal(text: string, revId?: string) { if (text.trim()) this.commit({ ...this.garden, journal: [...this.garden.journal, { at: Date.now(), text: text.trim().slice(0, 1000), revId }] }, '寫下一句筆記'); }
  /** P1 偶遇舊種子: a collected seed not opened for the longest time. */
  serendipity(): Revision | null {
    const pool = this.garden.revisions.filter((r) => r.collected && !r.archived && r.id !== this.garden.selectedId);
    if (!pool.length) return null;
    const rng = makeRng(randomSeed());
    const old = [...pool].sort((a, b) => a.createdAt - b.createdAt).slice(0, Math.max(1, Math.ceil(pool.length / 3)));
    return old[Math.floor(rng.next() * old.length)];
  }
  /** Save a revision (or its selected notes) as a private stamp in 01's library (same site), or as a file. */
  async saveAsStamp(id: string, noteIds?: string[]): Promise<FileOut | null> {
    const r = revById(this.garden, id);
    if (!r || !r.mel.notes.length) { this.say('沒有音可以存成印章', 'warn'); return null; }
    const notes = noteIds?.length ? r.mel.notes.filter((n) => noteIds.includes(n.id)) : r.mel.notes;
    const p = revisionProject(this.garden, r, { env: this.env });
    const st = stampFromSelection(p, notes.map((n) => ({ ...n, trackId: LEAD })), r.name, 'lead');
    const lost: string[] = [];
    if (notes.some((n) => noteEnd(n) - sorted({ notes, lengthTicks: 1 })[0].startTick > st.lengthTicks)) lost.push('長度依拍子取整');
    try {
      await saveStamp01(st);
      const all = await listStamps();
      this.say(`存成私人印章「${st.name}」了（在 01 的印章庫裡，共 ${all.length} 個）${lost.length ? '：' + lost.join('、') : ''}`, 'info', 6000);
      return null;
    } catch {
      this.say('這裡打不開 01 的印章庫：改成下載印章檔，在 01 的印章庫匯入', 'warn', 6000);
      return { name: safeFileName(`${st.name}-印章`, '.json'), blob: new Blob([exportLibrary([st])], { type: 'application/json' }) };
    }
  }

  // ── phrase journey ──
  get journey() { return this.garden.journeys.find((j) => j.id === this.garden.journeyId) ?? null; }
  ensureJourney() {
    if (this.journey) return this.journey;
    const j = newJourney(`${this.garden.title}的旅程`);
    this.commit(updateJourney(this.garden, j), '新的樂句旅程');
    return j;
  }
  addToJourney(revId: string, label?: string) {
    const j = this.ensureJourney();
    const c = clipOf(this.garden, revId, label);
    if (!c) return;
    this.commit(updateJourney(this.garden, addClip(j, c)), '放進樂句旅程');
  }
  addRestToJourney(ticks = BAR / 2) { const j = this.ensureJourney(); this.commit(updateJourney(this.garden, addClip(j, restClip(ticks))), '加一段留白'); }
  moveClip(id: string, d: number) { const j = this.journey; if (j) this.commit(updateJourney(this.garden, moveClip(j, id, d)), '調整順序'); }
  removeClip(id: string) { const j = this.journey; if (j) this.commit(updateJourney(this.garden, removeClip(j, id)), '拿掉一段'); }
  setClip(id: string, patch: Partial<Pick<Clip, 'a' | 'b' | 'gapAfter' | 'label'>>) { const j = this.journey; if (j) this.commit(updateJourney(this.garden, setClip(this.garden, j, id, patch)), '調整片段'); }
  draft(bars: 8 | 16, ids: { statement: string; answer?: string | null; contrast?: string | null; close?: string | null }) {
    const j = { ...draftShape(this.garden, ids, bars), title: `${bars} 小節草稿` };
    this.commit(updateJourney(this.garden, j), `${bars} 小節草稿`);
    return j;
  }
  newJourneyAction() { const j = newJourney(`旅程 ${this.garden.journeys.length + 1}`); this.commit(updateJourney(this.garden, j), '新的樂句旅程'); }
  selectJourney(id: string) { this.quiet({ ...this.garden, journeyId: id }); }
  /** The whole strip as a new revision (so it can be bred, edited and sent like any line). */
  journeyToRevision(): Revision | null {
    const j = this.journey;
    if (!j || !j.clips.length) return null;
    const m = materialize(this.garden, j);
    const parents = [...new Set(j.clips.map((c) => c.revId).filter(Boolean) as string[])];
    return this.plantMel({ ...m.mel, notes: m.mel.notes.map((n) => ({ ...n, id: nid() })) }, j.title, 'human', { kind: 'blank', title: j.title }, parents, { kind: 'journey', label: '樂句旅程' });
  }

  // ── wizard ──
  startWizard(path: WizardPath, game?: 'three' | 'forbidden' | 'unfinished') {
    this.batch = null; this.focus = null; this.locks = { ...NO_LOCKS };
    this.quiet({ ...this.garden, mode: 'wizard', wizard: wiz.startWizard(path, { game }) });
  }
  wizSet(patch: Parameters<typeof wiz.decide>[1], clearLater = false) {
    const w = this.garden.wizard;
    if (!w) return;
    this.quiet({ ...this.garden, wizard: wiz.decide(w, patch, clearLater) });
  }
  wizNext() { const w = this.garden.wizard; if (w) { this.batch = null; this.quiet({ ...this.garden, wizard: wiz.goNext(w) }); } }
  wizBack() { const w = this.garden.wizard; if (w) { this.batch = null; this.quiet({ ...this.garden, wizard: wiz.goBack(w) }); } }
  wizSkip() { const w = this.garden.wizard; if (w) { this.batch = null; this.quiet({ ...this.garden, wizard: wiz.skip(w) }); } }
  wizGo(step: WizardStep) { const w = this.garden.wizard; if (w) { this.batch = null; this.quiet({ ...this.garden, wizard: wiz.goTo(w, step) }); } }
  wizExit(to: WorkMode = 'studio') { this.quiet({ ...this.garden, mode: to }); }
  wizClear() { this.quiet({ ...this.garden, wizard: null, mode: 'studio' }); }

  // ── transport ──
  /** The project for a target, memoized per line + world so the engine keeps sounding notes. */
  projectFor(t: Target | null, withWorld = this.settings.withWorld !== false, env: Environment | null = this.playEnv): Project | null {
    if (!t) return null;
    let mel: Mel | null = null;
    let patch = this.current?.patch ?? leadPatch(this.garden.timbre);
    let title = '';
    if (t.kind === 'rev') { const r = revById(this.garden, t.id); if (!r) return null; mel = r.mel; patch = r.patch; title = r.name; }
    else if (t.kind === 'cand') { const c = this.candById(t.id); if (!c) return null; mel = c.mel; const par = revById(this.garden, c.parentIds[0]); if (par) patch = par.patch; title = c.op.label; }
    else if (t.kind === 'journey') { const j = this.garden.journeys.find((x) => x.id === t.id); if (!j) return null; mel = this.journeyMel(j.id); const first = j.clips.map((c) => revById(this.garden, c.revId)).find(Boolean); if (first) patch = first.patch; title = j.title; }
    else { mel = t.mel; title = t.label; }
    if (!mel) return null;
    const key = `${withWorld ? env?.id ?? '-' : '-'}|${this.garden.tempoBpm}|${patch.id}|${mel.lengthTicks}`;
    let m = this.memo.get(mel);
    if (!m) { m = new Map(); this.memo.set(mel, m); }
    let p = m.get(key);
    if (!p) {
      p = compose({ title, tempoBpm: this.garden.tempoBpm, layers: [{ mel: { ...mel, lengthTicks: Math.max(1, mel.lengthTicks) }, patch, trackId: MELODY_TRACK }], env, withBacking: withWorld && !!env });
      if (!p.notes.length) p = { ...p, notes: [] };
      m.set(key, p);
    }
    return p;
  }
  private journeyMemo = new Map<string, { rev: number; mel: Mel }>();
  journeyMel(id: string): Mel | null {
    const j = this.garden.journeys.find((x) => x.id === id);
    if (!j) return null;
    const hit = this.journeyMemo.get(id);
    if (hit && hit.rev === this.rev) return hit.mel;
    const m = materialize(this.garden, j).mel;
    // keep the same object when nothing changed (playback continuity)
    if (hit && JSON.stringify(hit.mel) === JSON.stringify(m)) { this.journeyMemo.set(id, { rev: this.rev, mel: hit.mel }); return hit.mel; }
    this.journeyMemo.set(id, { rev: this.rev, mel: m });
    return m;
  }
  private applyGroove() {
    const env = this.playEnv;
    const on = this.settings.withWorld !== false && !!env?.groove?.on;
    if (on && env?.groove) { engine.setGroove(true, env.groove.settings); engine.setGrooveVolume(env.groove.volume); }
    else engine.setGroove(false);
  }
  async play(t: Target, from = 0) {
    if (!(await engine.ensure())) { this.say('瀏覽器還沒有允許播放聲音：再按一次播放', 'warn'); return; }
    this.target = t;
    const p = this.projectFor(t);
    if (!p) return;
    this.applyGroove();
    const loop = this.settings.loop !== false ? { start: 0, end: p.lengthTicks } : null;
    engine.play(from, () => this.projectFor(this.target) ?? p, loop);
    this.emit();
  }
  /** Switch what sounds without restarting (A/B in one transport). */
  listen(t: Target | null) {
    if (!t) { this.stop(); return; }
    this.target = t;
    if (!this.playing) { void this.play(t); return; }
    const p = this.projectFor(t);
    if (p) engine.setLoop(this.settings.loop !== false ? { start: 0, end: p.lengthTicks } : null);
    this.emit();
  }
  toggle(t: Target) {
    if (this.playing && this.target && sameTarget(this.target, t)) { this.stop(); return; }
    if (this.playing) this.listen(t); else void this.play(t);
  }
  stop() { engine.stop(); engine.stopPreviews(); this.playing = false; this.emit(); }
  isPlaying(t: Target) { return this.playing && !!this.target && sameTarget(this.target, t); }
  position() { return engine.position(); }

  // ── files ──
  exportRevisionWmf(id: string, withWorld: boolean): FileOut | null {
    const r = revById(this.garden, id);
    if (!r) return null;
    let p = revisionProject(this.garden, r, { withWorld, env: this.env });
    const back = this.backInfo(r);
    if (back) p = withReturnInfo(p, { ...back, target: '05' });
    const e = exportErrors(p);
    if (e.length) { this.say(`不能匯出：${e[0]}`, 'error'); return null; }
    return { name: safeFileName(`${r.name}${withWorld ? '-含伴奏' : ''}`, '.wild.json'), blob: new Blob([exportWild(p)], { type: 'application/json' }) };
  }
  exportJourneyWmf(withWorld: boolean): FileOut | null {
    const j = this.journey;
    if (!j) return null;
    const { project, notes } = journeyProject(this.garden, j, { withWorld, env: this.env });
    if (notes.length) this.say(notes.join('；'), 'warn', 6000);
    return { name: safeFileName(j.title, '.wild.json'), blob: new Blob([exportWild(project)], { type: 'application/json' }) };
  }
  async exportWav(t: Target, withWorld: boolean): Promise<FileOut | null> {
    const p = this.projectFor(t, withWorld, this.env);
    if (!p || !p.notes.length) { this.say('沒有音可以匯出', 'warn'); return null; }
    const env = this.env;
    const groove = withWorld && env?.groove?.on ? { settings: env.groove.settings, volume: env.groove.volume } : null;
    const buf = await renderProject(p, { portable: !!this.settings.portable, groove });
    const ch = bufferChannels(buf);
    safetyScale(ch);
    const bytes = encodeWav(ch, buf.sampleRate);
    return { name: safeFileName(`${p.title || '旋律'}${withWorld ? '-含伴奏' : ''}`, '.wav'), blob: new Blob([bytes as BlobPart], { type: 'audio/wav' }) };
  }
  exportMid(t: Target, withWorld: boolean): { file: FileOut; losses: string[] } | null {
    const p = this.projectFor(t, withWorld, this.env);
    if (!p) return null;
    const bytes = exportMidi(p, { pitchBend: true });
    return { file: { name: safeFileName(p.title || '旋律', '.mid'), blob: new Blob([bytes as BlobPart], { type: 'audio/midi' }) }, losses: midiLosses(p, undefined, { pitchBend: true }) };
  }
  exportRhythm(id: string): FileOut | null {
    const r = revById(this.garden, id);
    if (!r || !r.mel.notes.length) return null;
    const out = rhythmOfMel(r.mel, `${r.name}的節奏`, this.garden.tempoBpm);
    if (out.note) this.say(out.note, 'info', 5000);
    return { name: safeFileName(out.doc.title, '.wild-rhythm.json'), blob: new Blob([serializeWrf(out.doc)], { type: 'application/json' }) };
  }
  exportWorldRhythm(): FileOut | null {
    const w = this.env?.wrf as WrfDoc | undefined;
    if (!w) return null;
    return { name: safeFileName(w.title || '我的節奏', '.wild-rhythm.json'), blob: new Blob([serializeWrf(w)], { type: 'application/json' }) };
  }
  backup(): FileOut {
    return { name: safeFileName(this.garden.title, BACKUP_EXT), blob: new Blob([serializeGarden(this.garden)], { type: 'application/json' }) };
  }

  /** Any file: a garden backup, a WMF, or a WRF. Nothing already here is changed by a failed import. */
  async importFile(f: File) {
    if (f.size > 20 * 1024 * 1024) { this.say('檔案太大', 'error'); return; }
    const text = await f.text();
    await this.importText(text, f.name);
  }
  async importText(text: string, fileName = '') {
    let kind = '';
    try { const j = JSON.parse(text) as { format?: string }; kind = j.format ?? ''; } catch { this.say('這不是有效的 JSON 檔案', 'error'); return; }
    if (kind === 'claude.wild-composer.garden') {
      const r = parseGarden(text);
      if (!r.ok) { this.say(`不能開啟備份：${r.errors.slice(0, 2).join('；')}`, 'error', 7000); return; }
      await this.saveNow();
      this.stop();
      this.key = newId('garden');
      this.garden = { ...r.garden, title: r.garden.title };
      this.past = []; this.future = []; this.batch = null;
      this.rev++;
      await this.saveNow();
      this.say(`開啟了備份「${r.garden.title}」（存成一座新的花園，原本的花園沒有變）`, 'info', 6000);
      return;
    }
    if (kind === 'wild-rhythm') {
      const r = parseWrf(text);
      if (!r.ok) { this.say(`不能匯入節奏：${r.errors.slice(0, 2).join('；')}`, 'error', 7000); return; }
      this.pendingRhythm = { doc: r.doc, fileName };
      this.emit();
      return;
    }
    const r = parseWild(text);
    if (!r.ok || !r.project) { this.say(`不能匯入：${r.errors.slice(0, 2).join('；')}`, 'error', 7000); return; }
    this.pendingImport = { project: r.project, fileName, kind: 'wmf' };
    this.emit();
  }
  /** A WMF waiting for the person to say which voice is the melody (or that it is all backing). */
  pendingImport: { project: Project; fileName?: string; kind: 'wmf' | 'sibling' | 'handoff'; tool?: string } | null = null;
  pendingRhythm: { doc: WrfDoc; fileName?: string } | null = null;
  cancelImport() { this.pendingImport = null; this.pendingRhythm = null; this.emit(); }
  /** Import as: melody (one track, optional range) + world (the rest), or world only. */
  confirmImport(o: { melodyTrack: string | null; range?: { a: number; b: number } | null; useWorld: boolean }) {
    const pi = this.pendingImport;
    if (!pi) return;
    const p = pi.project;
    this.pendingImport = null;
    if (!o.melodyTrack) { this.addWorldFromProject(p, { title: p.title, fileName: pi.fileName, kind: pi.kind, tool: pi.tool }); this.say(`「${p.title}」成為你的世界：現在可以種一顆種子在上面`, 'info', 6000); return; }
    const im = importFromProject(p, { melodyTrack: o.melodyTrack, range: o.range ?? null, title: p.title, fileName: pi.fileName, kind: pi.kind, tool: pi.tool });
    if ('error' in im) { this.say(im.error, 'error'); return; }
    let g = this.garden;
    if (o.useWorld && im.env) g = useEnvironment(addEnvironment(g, im.env, false), im.env.id);
    const ret = returnInfoOf(p);
    const rev = makeRevision(g, { mel: im.mel, patch: im.patch, op: { kind: 'import', label: '匯入' }, origin: 'import', name: p.title || '匯入的旋律', source: { kind: pi.kind, title: p.title, fileName: pi.fileName, tool: pi.tool, trackId: o.melodyTrack, range: o.range ?? undefined, extensions: ret ? { [RETURN_EXT]: ret } : undefined } });
    const r = addRevision(g, rev);
    if (r.error) { this.say(r.error, 'error'); return; }
    this.commit(useEnvironment(r.garden, r.garden.envId, true), `匯入「${rev.name}」`);
    this.say([`匯入了「${rev.name}」（${im.mel.notes.length} 個音）`, ...im.notes].join('。'), im.notes.length ? 'warn' : 'info', 6500);
  }

  // ── hand-over between tools ──
  async receiveHandoff(): Promise<boolean> {
    const want = handoffFromHash();
    if (!want) return false;
    clearHandoffHash();
    const h = takeHandoff(want.id);
    if (!h) { this.say('沒有收到作品（可能已經打開過了）。也可以用「匯入」打開檔案。', 'warn', 6000); return true; }
    await this.receive(h);
    return true;
  }
  async receive(h: Handoff) {
    if (h.wrf) {
      const r = parseWrf(h.wrf);
      if (r.ok) this.pendingRhythm = { doc: r.doc, fileName: `${h.title}.wild-rhythm.json` };
    }
    if (h.wmf) {
      const r = parseWild(h.wmf);
      if (!r.ok || !r.project) { this.say('作品沒有帶過來（檔案有問題）', 'error'); return; }
      const p = r.project;
      // only harmony / backing (02, 03's accompaniment, 04 without melody): it is a world, never a «melody»
      const mel = h.from === '02' && harmonyOf(p) && p.tracks.every((t) => t.id === harmonyOf(p)!.harmonyTrackId || t.id === harmonyOf(p)!.bassTrackId || !p.notes.some((n) => n.trackId === t.id)) ? null : guessMelodyTrack(p);
      this.pendingImport = { project: p, kind: 'handoff', tool: h.from, fileName: undefined };
      if (h.from === '03' && !mel) { this.confirmImport({ melodyTrack: null, useWorld: true }); return; }
      this.say(`從 ${h.from} 帶來了「${p.title}」：選哪一個聲部是旋律，或全部當成伴奏`, 'info', 6000);
    }
    this.emit();
  }
  /** 04's way back, when this line came from a 04 section. */
  backInfo(r: Revision): CollageReturn | null {
    let cur: Revision | null = r;
    for (let k = 0; k < 200 && cur; k++) {
      const ext = cur.source?.extensions?.[RETURN_EXT] as CollageReturn | undefined;
      if (ext) return ext;
      cur = cur.parentIds.length ? revById(this.garden, cur.parentIds[0]) : null;
    }
    return null;
  }
  /** Open another tool with this line (and the world). Returns a file to download where the tool cannot be opened. */
  async sendTo(tool: '01' | '02' | '03' | '04', revId: string | null = this.garden.selectedId, o: { journey?: boolean } = {}): Promise<FileOut | null> {
    await this.saveNow();
    this.stop();
    const r = revById(this.garden, revId);
    let p: Project | null = null;
    let title = '';
    if (o.journey && this.journey) { const j = journeyProject(this.garden, this.journey, { withWorld: tool !== '02', env: this.env }); p = j.project; title = this.journey.title; }
    else if (r) { p = revisionProject(this.garden, r, { withWorld: tool !== '02' || !!harmonyOf(this.env?.backing ?? { extensions: {} } as Project), env: this.env }); title = r.name; }
    if (!p) { this.say('先選一顆種子', 'warn'); return null; }
    const back = r ? this.backInfo(r) : null;
    if (tool === '04' && back) p = withReturnInfo(p, { ...back, target: '05' });
    else p = withReturnInfo(p, null);
    let wrf: string | undefined;
    if (tool === '03') {
      const doc = r ? rhythmOfMel(r.mel, `${title}的節奏`, this.garden.tempoBpm).doc : null;
      wrf = doc ? serializeWrf(doc) : undefined;
    }
    const text = exportWild(p);
    const url = DEV ? null : toolUrl(tool);
    if (url) {
      try {
        const h = putHandoff({ from: '05', title, wmf: text, intent: 'free', wrf, back: { tool: '05', key: this.key, title } });
        location.assign(`${url}#handoff=${h.id}`);
        return null;
      } catch { /* storage full: the file below */ }
    }
    this.say(`這裡不能直接打開 ${tool}：已存成檔案，在 ${tool} 按「匯入」打開它`, 'info', 6500);
    if (tool === '03' && wrf) return { name: safeFileName(`${title}-到03`, '.wild-rhythm.json'), blob: new Blob([wrf], { type: 'application/json' }) };
    return { name: safeFileName(`${title}-到${tool}`, '.wild.json'), blob: new Blob([text], { type: 'application/json' }) };
  }
  async refreshSiblings() { this.siblings = await db.siblingWorks().catch(() => []); this.emit(); }
  importSibling(w: db.SiblingWork) { this.pendingImport = { project: w.project, kind: 'sibling', tool: w.tool }; this.emit(); }

  // ── lab results become garden material (§10.8) ──
  keepGameResult(mel: Mel, name: string, game: string, parentIds: string[] = []) {
    const rev = this.plantMel(mel, name, 'gym', { kind: 'blank', title: game }, parentIds, { kind: 'gym', label: game });
    if (rev) this.say(`「${name}」種進花園了，可以繼續育種、生長或帶去其他工具`, 'info', 5000);
    return rev;
  }

  /** Validate a candidate against the locks it was made under (for the UI's «符合鎖定» line). */
  candValid(c: Candidate): boolean {
    const p = revById(this.garden, c.parentIds[0]);
    return !p || validateConstraints(p.mel, c.mel, c.lockSpec, { allowLength: this.batch?.kind !== 'evolve' }).ok;
  }
  seeds() { return SEEDS; }
  async join(a: string, b: string) {
    const ra = revById(this.garden, a), rb = revById(this.garden, b);
    if (!ra || !rb) return;
    const r = append(ra.mel, rb.mel, 0);
    if (!r.ok) { this.say(r.reason, 'warn'); return; }
    this.plantMel(r.mel, `${ra.name}＋${rb.name}`, 'human', { kind: 'blank' }, [ra.id, rb.id], { kind: 'join', label: '接起來' });
  }
}

export const sameTarget = (a: Target, b: Target) => a.kind === b.kind && (a.kind === 'mel' ? a.key === (b as { key: string }).key : (a as { id: string }).id === (b as { id: string }).id);

export const garden = new GardenStore();

export function useGarden(): GardenStore {
  const [, set] = useState(0);
  useEffect(() => garden.subscribe(() => set((x) => x + 1)), []);
  return garden;
}

/** Download helper. */
export function download(f: FileOut) {
  const url = URL.createObjectURL(f.blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = f.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export { SEEDS };
