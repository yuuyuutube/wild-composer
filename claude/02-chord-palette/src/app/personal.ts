/**
 * Phase 2.1 P2 controller: mixing parallel worlds (and keeping one's own), the private
 * harmony DNA, and 跳出舒適圈. Same rules as the rest of 02: previews are candidates on the
 * one transport, only 採用 changes the work (one undo step), nothing leaves this device.
 */
import { newId } from '@core/domain/ids';
import { randomSeed } from '@core/domain/rng';
import { engine } from '@core/audio/engine';
import { EXT, type Project } from '@core/domain/types';
import { harmonyOf } from '@core/harmony/model';
import { regionIntervals } from '../blueprint/blueprint';
import { analyze, comfortZone, type Chordish, type DnaEvent, type DnaInput, type DnaReport } from '../blueprint/dna';
import { applyMix, cleanMix, describeMix, KEEP_ALL, mixDrums, partName, uniformWorld, WORLD_PARTS, type Mix, type PersonalWorld, type WorldPart } from '../blueprint/worldmix';
import { drawRandom, recipeAllowed } from '../blueprint/draw';
import * as db from './db';
import type { Palette } from './palette';

/** At most this many saved works are read for the DNA (newest first). */
export const DNA_WORKS_CAP = 200;

export interface ZoneCard { recipeId: string; uses: number; random?: boolean }

const workChords = (p: Project): Chordish[] => (harmonyOf(p)?.regions ?? [])
  .filter((r) => r.upper.length)
  .sort((a, b) => a.start - b.start)
  .map((r) => ({ root: r.root, intervals: regionIntervals(r), bass: r.bass, perf: r.perf }));

export class Personal {
  /** 我的世界 (named mixes). */
  worlds: PersonalWorld[] = [];
  mixerOpen = false;
  mix: Mix = { ...KEEP_ALL };
  /** Apply the mix only to the selected strips. */
  mixLocal = false;
  /** Which part's chooser is open. */
  picking: WorldPart | null = null;
  dnaOpen = false;
  report: DnaReport | null = null;
  busy = false;
  zone: ZoneCard[] = [];
  private input: DnaInput | null = null;
  private loaded: Promise<void> | null = null;

  constructor(private pal: Palette) {}
  reset() { this.mixerOpen = false; this.mix = { ...KEEP_ALL }; this.mixLocal = false; this.picking = null; }

  load() {
    if (!this.loaded) this.loaded = (async () => { try { this.worlds = await db.listPersonalWorlds(); } catch { this.worlds = []; } this.pal.emit(); })();
    return this.loaded;
  }

  // ── accepted-action log (optional, local) ──
  get logging() { return this.pal.settings.dnaLog !== false; }
  log(kind: string, label: string, ref?: string) {
    if (!this.logging) return;
    const e: DnaEvent = { id: newId('dna'), at: Date.now(), kind, label: label.slice(0, 60), ...(ref ? { ref } : {}) };
    void db.addDnaEvent(e).catch(() => { /* the log is a convenience; never block the music */ });
  }
  setLogging(on: boolean) { this.pal.updateSettings({ dnaLog: on }); this.pal.emit(); }
  async clearLog() {
    const ok = await this.pal.confirm({ title: '清除採用紀錄？', body: '只清掉「採用過的操作」這份紀錄；作品和收藏都不會動。清掉後無法復原。', confirm: '清除', danger: true });
    if (!ok) return;
    await db.clearDnaEvents();
    await this.recompute();
    this.pal.say('採用紀錄清掉了', 'info');
  }

  // ── 和聲基因 ──
  async openDna() { this.dnaOpen = true; this.pal.emit(); await this.recompute(); if (!this.zone.length) this.drawZone(); }
  closeDna() { this.dnaOpen = false; this.pal.emit(); }
  async gather(): Promise<DnaInput> {
    await this.pal.bp.load();
    const saved = this.pal.bp.saved.map((s) => ({
      name: s.name, tags: s.tags, createdAt: s.createdAt, source: { kind: s.source.kind, recipeId: s.source.recipeId },
      chords: s.blueprint.regions.filter((r) => r.upper.length).map((r) => ({ root: r.root, intervals: r.intervals, bass: r.bass, perf: r.perf })),
    }));
    const works: DnaInput['works'] = [];
    try {
      for (const w of (await db.listWorks()).slice(0, DNA_WORKS_CAP)) {
        const p = w.key === this.pal.localKey ? this.pal.project : await db.loadWork(w.key);
        if (!p) continue;
        const chords = workChords(p);
        if (!chords.length) continue;
        const world = ((p.extensions?.[EXT] as Record<string, unknown> | undefined)?.world as { id: string; mix?: unknown } | undefined) ?? null;
        works.push({ title: p.title, updatedAt: w.updatedAt, chords, world });
      }
    } catch { /* storage unavailable: count what we have */ }
    let events: DnaEvent[] = [];
    try { events = await db.listDnaEvents(); } catch { /* idem */ }
    return { saved, works, events };
  }
  async recompute() {
    this.busy = true; this.pal.emit();
    this.input = await this.gather();
    this.report = analyze(this.input);
    this.busy = false; this.pal.emit();
  }
  exportDna(): { name: string; blob: Blob } | null {
    if (!this.report || !this.input) return null;
    const data = { format: 'claude.wild-composer.harmony-dna', version: 1, savedAt: new Date().toISOString(), report: this.report, events: this.input.events };
    return { name: 'harmony-dna.json', blob: new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }) };
  }

  // ── 跳出舒適圈 ──
  drawZone() {
    const input = this.input ?? { saved: [], works: [], events: [] };
    this.zone = comfortZone(input, randomSeed() % 1_000_000, recipeAllowed).map((z) => ({ recipeId: z.recipeId, uses: z.uses }));
    this.pal.emit();
  }
  randomZone() {
    this.zone = drawRandom({ mode: 'random', seed: randomSeed() % 1_000_000 }).map((c) => ({ recipeId: c.recipeId, uses: -1, random: true }));
    this.pal.emit();
  }

  // ── 世界混合 ──
  async openMixer(from?: Mix) {
    this.mixerOpen = true;
    this.mix = from ? { ...from } : { ...KEEP_ALL };
    this.mixLocal = false;
    this.picking = null;
    void this.load();
    if (from) await this.previewMix();
    else this.pal.emit();
  }
  closeMixer() {
    if (this.mixPreviewing) this.pal.cancelCandidate(false);
    this.mixerOpen = false; this.picking = null; this.pal.emit();
  }
  get mixPreviewing() { return this.pal.candidate?.kind === 'world' && this.pal.candidate.ref === 'mix'; }
  pick(part: WorldPart | null) { this.picking = this.picking === part ? null : part; this.pal.emit(); }
  async setPart(part: WorldPart, worldId: string | null) {
    this.mix = { ...this.mix, [part]: worldId };
    this.picking = null;
    await this.previewMix();
  }
  async setLocal(on: boolean) { this.mixLocal = on && !!this.pal.target; await this.previewMix(); }
  /** What a local apply cannot do (the parts that belong to the whole work). */
  get localSkips(): WorldPart[] { return this.mixLocal ? WORLD_PARTS.filter((p) => p.whole && this.mix[p.id]).map((p) => p.id) : []; }

  async previewMix() {
    const p = this.pal.project;
    const empty = WORLD_PARTS.every((x) => !this.mix[x.id]);
    if (empty || !harmonyOf(p)) { if (this.mixPreviewing) this.pal.cancelCandidate(false); this.pal.emit(); return; }
    const span = this.mixLocal ? this.pal.target : null;
    const res = applyMix(p, this.mix, span);
    const label = describeMix(this.mix);
    const skip = res.skipped.length ? `；${res.skipped.map(partName).join('、')}是整首共用的，只套在選取的格子時不會換` : '';
    const where = span ? `只換選取範圍裡的 ${res.changed.length} 格` : '和弦和旋律都不變';
    this.pal.propose({ kind: 'world', ref: 'mix', label: span ? `${label}（選取的格子）` : label, reason: `${where}${skip}`, project: res.project, focus: span ?? { start: 0, end: p.lengthTicks }, regionIds: res.changed });
    this.pal.ex.world = null;
    const d = span ? null : mixDrums(this.mix);
    if (d) engine.setGroove(d.on, d.preset ? { preset: d.preset } : undefined);
    else this.pal.restoreGroove();
    if (!this.pal.playing || this.pal.previewing) await this.pal.loopAll();
    this.pal.emit();
  }

  // ── 我的世界 ──
  async saveWorld(name: string) {
    const n = name.trim().slice(0, 30);
    if (!n) return false;
    const mix = cleanMix(this.mix);
    if (WORLD_PARTS.every((x) => !mix[x.id])) { this.pal.say('先至少選一個部分', 'info'); return false; }
    const w: PersonalWorld = { id: newId('world'), name: n, mix, createdAt: Date.now(), updatedAt: Date.now(), version: 1 };
    try { await db.savePersonalWorld(w); } catch (e) { this.pal.say(`存不起來：${(e as Error).message}`, 'error'); return false; }
    await this.load();
    this.worlds = [w, ...this.worlds.filter((x) => x.id !== w.id)];
    this.pal.say(`「${n}」存進我的世界`, 'info');
    this.pal.emit();
    return true;
  }
  async renameWorld(id: string, name: string) {
    const w = this.worlds.find((x) => x.id === id);
    const n = name.trim().slice(0, 30);
    if (!w || !n) return;
    const next = { ...w, name: n, updatedAt: Date.now() };
    await db.savePersonalWorld(next);
    this.worlds = this.worlds.map((x) => (x.id === id ? next : x));
    this.pal.emit();
  }
  async deleteWorld(id: string) {
    const w = this.worlds.find((x) => x.id === id);
    if (!w) return;
    const ok = await this.pal.confirm({ title: `刪除「${w.name}」？`, body: '只刪這個自己配的世界；已經住進去的作品聲音不會變。', confirm: '刪除', danger: true });
    if (!ok) return;
    await db.deletePersonalWorld(id);
    this.worlds = this.worlds.filter((x) => x.id !== id);
    this.pal.emit();
  }
  /** Load a personal world into the mixer and preview it. */
  async tryWorld(id: string) {
    const w = this.worlds.find((x) => x.id === id);
    if (!w) return;
    this.mixerOpen = true;
    this.mix = cleanMix(w.mix);
    this.picking = null;
    await this.previewMix();
  }
  uniform() { return uniformWorld(this.mix); }
}
