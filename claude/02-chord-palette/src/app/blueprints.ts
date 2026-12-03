/**
 * Phase 2.1 controller: the progression library, drawing, alchemy, locks and
 * the private collection. It owns no transport and no history of its own:
 * previews go through the palette's one engine, changes are palette commits
 * (one undo step each), and every suggestion is an ordinary candidate that is
 * only written when accepted.
 */
import { newId } from '@core/domain/ids';
import { randomSeed } from '@core/domain/rng';
import { TICKS_PER_BAR, type Project } from '@core/domain/types';
import { exportWild, parseWild, safeFileName } from '@core/storage/wmf';
import { harmonyOf, putRegion } from '@core/harmony/model';
import type { PerfId } from '@core/harmony/performance';
import { RECIPES, recipeById, type Mood, type Recipe, type Style } from '../blueprint/recipes';
import { applyBlueprint, blueprintWork, captureBlueprint, realize, type Blueprint, type BpHarmonyRegion } from '../blueprint/blueprint';
import { draw, type DrawCard, type DrawMode } from '../blueprint/draw';
import { alchemy, takeCell, TOOLS, type Span, type ToolId, type Variant } from '../blueprint/alchemy';
import { addVersion, harmonyOnly, melodyNotes, regionsOf, versionsOf } from './ops';
import * as db from './db';
import type { Palette } from './palette';

/** For the 和聲基因 log: which library recipe a blueprint came from. */
const bpRef = (bp: Blueprint) => (bp.source.kind === 'recipe' && bp.source.id ? `recipe:${bp.source.id}` : undefined);

export interface LibFilter { style: Style | null; mood: Mood | null; length: 'short' | 'long' | null; tension: 1 | 2 | 3 | null; fav: boolean; q: string }
export const EMPTY_FILTER: LibFilter = { style: null, mood: null, length: null, tension: null, fav: false, q: '' };

export interface DrawState { mode: DrawMode; moods: Mood[]; seed: number; cards: DrawCard[]; kept: string[]; rounds: DrawCard[][]; note?: string }

export interface AlchemyState {
  tool: ToolId;
  scope: 'cell' | 'all';
  span: Span;
  seed: number;
  level: number;
  strength: 1 | 2 | 3;
  variants: Variant[];
  note?: string;
  /** -1 = the original. */
  picked: number;
  base: Project;
}

/** How a blueprint goes into a work that already has music. */
export type ApplyHow = 'version' | 'replace' | 'append' | 'selection' | 'new';
export interface ApplyAsk { bp: Blueprint; label: string; exact: boolean }

export class Blueprints {
  filter: LibFilter = { ...EMPTY_FILTER };
  draw: DrawState | null = null;
  alchemy: AlchemyState | null = null;
  saved: db.SavedProgression[] = [];
  ask: ApplyAsk | null = null;
  /** Which library item is looping on its own. */
  playingKey: string | null = null;
  /** Range the next alchemy tool works on. */
  scopePref: 'cell' | 'all' = 'cell';
  private cache = new Map<string, Blueprint>();
  private loaded = false;

  constructor(private pal: Palette) {}

  reset() { this.draw = null; this.alchemy = null; this.ask = null; this.playingKey = null; }

  async load() {
    if (this.loaded) return;
    this.loaded = true;
    try { this.saved = await db.listProgressions(); } catch { this.saved = []; }
    this.pal.emit();
  }

  // ── settings ──
  get fixedCompare(): boolean { return !!this.pal.settings.fixedCompare; }
  setFixedCompare(v: boolean) { this.pal.updateSettings({ fixedCompare: v }); this.cache.clear(); this.pal.emit(); }
  get libTab() { return this.pal.settings.libTab ?? 'chips'; }
  setLibTab(t: 'chips' | 'recipes' | 'mine') { this.pal.updateSettings({ libTab: t }); if (t === 'mine') void this.load(); this.pal.emit(); }
  setFilter(patch: Partial<LibFilter>) { this.filter = { ...this.filter, ...patch }; this.pal.emit(); }

  // ── library ──
  list(): Recipe[] {
    const f = this.filter;
    const favIds = new Set(this.saved.map((s) => s.source.recipeId).filter(Boolean));
    const q = f.q.trim();
    return RECIPES.filter((r) =>
      (!f.style || r.style === f.style) && (!f.mood || r.moods.includes(f.mood)) && (!f.tension || r.tension === f.tension) &&
      (!f.length || (f.length === 'short' ? r.lengthTicks <= 4 * TICKS_PER_BAR : r.lengthTicks > 4 * TICKS_PER_BAR)) &&
      (!f.fav || favIds.has(r.id)) && (!q || r.name.includes(q) || r.id.toLowerCase() === q.toLowerCase()));
  }

  /** The concrete chords for a recipe as previewed now (cached per mode). */
  blueprint(id: string, transpose = 0): Blueprint {
    const fixed = this.fixedCompare;
    const k = `${id}@${transpose}@${fixed ? `f${this.pal.project.tempoBpm}` : 'own'}`;
    const hit = this.cache.get(k);
    if (hit) return hit;
    const r = recipeById(id)!;
    const bp = fixed
      ? realize(r, { transpose, tempo: this.pal.project.tempoBpm, perf: 'held' })
      : realize(r, { transpose });
    const out = fixed ? { ...bp, timbres: { harmony: this.pal.voiceTimbre('harmony'), bass: this.pal.voiceTimbre('bass') } } : bp;
    this.cache.set(k, out);
    return out;
  }

  /** Tap ▶ on a card: loop the recipe on its own (tap again to stop). The work is not touched. */
  async play(id: string, transpose = 0) {
    const key = `${id}@${transpose}`;
    if (this.playingKey === key && this.pal.previewing) { this.pal.stopPreview(); this.playingKey = null; this.pal.emit(); return; }
    this.pal.cancelCandidate(false);
    const bp = this.blueprint(id, transpose);
    this.playingKey = key;
    await this.pal.previewWork(`recipe:${key}`, blueprintWork(bp));
  }
  isPlaying(id: string, transpose = 0) { return this.playingKey === `${id}@${transpose}` && this.pal.previewing; }

  /** Hear one chord of a recipe. */
  async playChord(id: string, transpose: number, i: number) {
    const r = this.blueprint(id, transpose).regions[i];
    if (r) await this.pal.listenChord(r.upper, r.bass, `rc:${id}:${i}`);
  }

  /** The recipe under the current melody, as a candidate (looping); accepting it writes it. */
  async withMelody(id: string, transpose = 0) {
    this.playingKey = null;
    const bp = this.blueprint(id, transpose);
    await this.proposeUnder(bp, bp.name);
  }

  private async proposeUnder(bp: Blueprint, label: string, exact = false) {
    const p = this.pal.project;
    const res = applyBlueprint(p, exact ? bp : { ...bp }, { at: 0, fill: p.lengthTicks, timbres: !this.fixedCompare });
    if (res.error) { this.pal.say(res.error, 'warn'); return; }
    const bars = p.lengthTicks / TICKS_PER_BAR;
    const reason = res.repeats > 1 ? `重複 ${res.repeats} 次填滿 ${bars} 小節${res.cut ? '（最後一次只放一部分）' : ''}` : res.cut ? `只放前 ${bars} 小節` : '旋律不變';
    this.pal.propose({ kind: 'recipe', ref: bpRef(bp), label, reason: res.skipped ? `${reason}；鎖住的 ${res.skipped} 格不動` : reason, project: res.project, focus: { start: 0, end: p.lengthTicks }, regionIds: res.regionIds });
    await this.pal.loopAll();
  }

  /** 「用這組」: blank → straight in; melody only → a preview under it; harmony already → ask how. */
  async use(bp: Blueprint, label: string, exact = false) {
    this.playingKey = null;
    this.pal.stopPreview();
    const p = this.pal.project;
    const hasHarm = regionsOf(p).some((r) => r.upper.length || r.noteIds.length);
    const hasMel = melodyNotes(p).length > 0;
    if (!hasHarm && !hasMel) {
      const fixed = this.fixedCompare && !exact;
      const base: Project = { ...p, lengthTicks: bp.lengthTicks };
      const res = applyBlueprint(base, bp, { at: 0, tempo: !fixed, timbres: !fixed, grow: true });
      const named = p.title.startsWith('未命名') ? { ...res.project, title: label } : res.project;
      this.pal.cancelCandidate(false);
      this.pal.commit(named, `套用「${label}」`);
      this.pal.me.log('recipe', label, bpRef(bp));
      this.pal.say(`「${label}」放好了：${bp.lengthTicks / TICKS_PER_BAR} 小節，每一格都可以改`, 'info');
      await this.pal.loopAll();
      return;
    }
    if (!hasHarm) { await this.proposeUnder(bp, label, exact); return; }
    this.ask = { bp, label, exact };
    this.pal.emit();
  }
  async useRecipe(id: string, transpose = 0) { const bp = this.blueprint(id, transpose); await this.use(bp, bp.name); }

  /** Answer to the 「怎麼放進來？」 question. */
  async applyAs(how: ApplyHow) {
    const a = this.ask;
    this.ask = null;
    if (!a) { this.pal.emit(); return; }
    const p = this.pal.project;
    const timbres = !this.fixedCompare || a.exact;
    if (how === 'new') {
      const work = blueprintWork(a.bp, { title: a.label });
      await this.pal.openImported(work);
      this.pal.say(`「${a.label}」開成新作品，原本的作品留在「作品」裡`, 'info');
      return;
    }
    let res;
    if (how === 'version') {
      // the current harmony becomes a version of its own; the new one goes into a new version
      const withV = addVersion(p);
      if (withV === p) { this.pal.say('已經有三個版本了：可以先刪一個，或選「換掉整段和聲」', 'info'); return; }
      res = applyBlueprint(withV, a.bp, { at: 0, fill: p.lengthTicks, timbres });
      if (!res.error) {
        const v = versionsOf(res.project)!;
        this.pal.propose({ kind: 'recipe', ref: bpRef(a.bp), label: a.label, reason: `新的版本 ${v.list[v.active].name}；原本的和聲留在版本 ${v.list[0].name}，旋律不變`, project: res.project, focus: { start: 0, end: p.lengthTicks }, regionIds: res.regionIds });
        await this.pal.loopAll();
        return;
      }
    } else if (how === 'replace') res = applyBlueprint(p, a.bp, { at: 0, fill: p.lengthTicks, timbres });
    else if (how === 'append') {
      const end = Math.max(0, ...regionsOf(p).map((r) => r.start + r.dur));
      const at = Math.ceil(end / TICKS_PER_BAR) * TICKS_PER_BAR;
      res = applyBlueprint(p, a.bp, { at, grow: true, timbres: false });
      if (!res.error && res.project.lengthTicks > p.lengthTicks) res = { ...res, note: `作品會變成 ${res.project.lengthTicks / TICKS_PER_BAR} 小節（旋律不動）` };
    } else {
      const t = this.pal.target;
      if (!t) { this.pal.say('先在色帶上選一格或一段', 'info'); return; }
      res = applyBlueprint(p, a.bp, { at: t.start, fill: t.end - t.start, timbres: false });
    }
    if (res.error) { this.pal.say(res.error, 'warn'); return; }
    const why = how === 'replace' ? (res.repeats > 1 ? `整段換掉，重複 ${res.repeats} 次` : '整段換掉，旋律不變') : how === 'append' ? ((res as { note?: string }).note ?? '接在最後一格後面') : '只放進選取的範圍';
    this.pal.propose({ kind: 'recipe', ref: bpRef(a.bp), label: a.label, reason: res.skipped ? `${why}；鎖住的 ${res.skipped} 格不動` : why, project: res.project, focus: { start: 0, end: res.project.lengthTicks }, regionIds: res.regionIds });
    await this.pal.loopAll();
  }
  cancelAsk() { this.ask = null; this.pal.emit(); }

  // ── draw (抽卡) ──
  async drawCards(mode: DrawMode, moods: Mood[] = this.draw?.moods ?? []) {
    const seed = randomSeed() % 1_000_000;
    const r = draw(this.pal.project, { mode, seed, moods });
    const prev = this.draw?.cards.length ? [...(this.draw?.rounds ?? []), this.draw!.cards].slice(-8) : this.draw?.rounds ?? [];
    this.draw = { mode, moods, seed, cards: r.cards, kept: [], rounds: prev, note: r.note };
    this.pal.emit();
  }
  toggleKeep(key: string) {
    const d = this.draw;
    if (!d) return;
    this.draw = { ...d, kept: d.kept.includes(key) ? d.kept.filter((k) => k !== key) : [...d.kept, key] };
    this.pal.emit();
  }
  /** 「保留這一張，重抽其餘」 */
  reroll() {
    const d = this.draw;
    if (!d) return;
    const seed = randomSeed() % 1_000_000;
    const keep = d.cards.filter((c) => d.kept.includes(c.key));
    const r = draw(this.pal.project, { mode: d.mode, seed, moods: d.moods, exclude: d.cards.map((c) => c.recipeId), count: 3 - keep.length });
    const cards = [...keep, ...r.cards.filter((c) => !keep.some((k) => k.recipeId === c.recipeId))].slice(0, 3);
    this.draw = { ...d, seed, cards, rounds: [...d.rounds, d.cards].slice(-8), note: r.note };
    this.pal.emit();
  }
  previousRound() {
    const d = this.draw;
    if (!d?.rounds.length) return;
    const rounds = [...d.rounds];
    const cards = rounds.pop()!;
    this.draw = { ...d, cards, rounds, kept: [] };
    this.pal.emit();
  }
  closeDraw() { this.draw = null; this.pal.emit(); }

  // ── alchemy ──
  private scopeSpan(scope: 'cell' | 'all'): Span | null {
    if (scope === 'all') return { start: 0, end: this.pal.project.lengthTicks };
    const r = this.pal.selected;
    if (r) return { start: r.start, end: r.start + r.dur };
    return this.pal.target;
  }
  openTool(tool: ToolId, scope: 'cell' | 'all' = this.alchemy?.scope ?? (this.pal.selected && this.scopePref === 'cell' ? 'cell' : 'all')) {
    const span = this.scopeSpan(scope) ?? this.scopeSpan('all')!;
    const real = this.scopeSpan(scope) ? scope : 'all';
    const prev = this.alchemy;
    const st: AlchemyState = { tool, scope: real, span, seed: randomSeed() % 1_000_000, level: prev?.tool === tool ? prev.level : 1, strength: prev?.strength ?? 2, variants: [], picked: -1, base: this.pal.project };
    this.alchemy = this.compute(st);
    this.pal.cancelCandidate(false);
    this.pal.emit();
  }
  private compute(st: AlchemyState): AlchemyState {
    const p = this.pal.project;
    const a = p.assistance;
    const r = alchemy(p, st.span, st.tool, { seed: st.seed, home: a.rootPitchClass, minor: a.scaleIntervals.includes(3) && !a.scaleIntervals.includes(4), strength: st.strength });
    return { ...st, variants: r.variants, note: r.note, picked: -1, base: p };
  }
  setScope(scope: 'cell' | 'all') { this.scopePref = scope; if (this.alchemy) this.openTool(this.alchemy.tool, scope); else this.pal.emit(); }
  rerollTool() { const a = this.alchemy; if (!a) return; this.alchemy = this.compute({ ...a, seed: randomSeed() % 1_000_000 }); this.pal.cancelCandidate(false); this.pal.emit(); }
  setStrength(n: 1 | 2 | 3) { const a = this.alchemy; if (!a) return; this.alchemy = this.compute({ ...a, strength: n, seed: randomSeed() % 1_000_000 }); this.pal.cancelCandidate(false); this.pal.emit(); }
  get alchemyStale(): boolean { return !!this.alchemy && this.alchemy.base !== this.pal.project; }
  refreshTool() { const a = this.alchemy; if (a) { this.alchemy = this.compute({ ...a, span: this.scopeSpan(a.scope) ?? a.span }); this.pal.emit(); } }

  /** A/B: -1 plays the work as it is; any other index previews that variant. Playback keeps going. */
  async pickVariant(i: number) {
    const a = this.alchemy;
    if (!a) return;
    if (this.alchemyStale) this.refreshTool();
    const v = this.alchemy!.variants[i];
    this.alchemy = { ...this.alchemy!, picked: v ? i : -1 };
    if (v) this.pal.propose({ kind: 'alchemy', label: `${TOOLS.find((t) => t.id === a.tool)!.name}：${v.name}`, reason: v.hint, project: v.project, focus: a.span, regionIds: v.changed });
    else this.pal.cancelCandidate(false);
    this.pal.emit();
    if (!this.pal.playing || this.pal.previewing) await this.pal.loopAll();
  }

  /** 濃淡 slider: one live preview, no history while dragging; 採用 is one step. */
  async setLevel(level: number) {
    const a = this.alchemy;
    if (!a || a.tool !== 'density') return;
    const p = this.pal.project;
    const asst = p.assistance;
    const r = alchemy(p, a.span, 'density', { seed: a.seed, home: asst.rootPitchClass, minor: asst.scaleIntervals.includes(3) && !asst.scaleIntervals.includes(4), level });
    const v = r.variants[0];
    this.alchemy = { ...a, level, variants: v ? [v] : [], note: v ? undefined : level === 0 ? '原樣' : r.note, picked: v ? 0 : -1, base: p };
    if (v) this.pal.propose({ kind: 'alchemy', label: `濃淡 ${level > 0 ? '+' : ''}${level}`, reason: v.hint, project: v.project, focus: a.span, regionIds: v.changed });
    else this.pal.cancelCandidate(false);
    this.pal.emit();
    if (!this.pal.playing) await this.pal.loopAll();
  }

  acceptVariant() {
    const a = this.alchemy;
    const v = a && a.picked >= 0 ? a.variants[a.picked] : null;
    if (!a || !v) return;
    if (this.alchemyStale) { this.pal.say('作品已經變了：請重新產生', 'warn'); return; }
    this.pal.cancelCandidate(false);
    this.pal.commit(v.project, `煉金：${v.name}`);
    this.alchemy = this.compute({ ...a, span: this.scopeSpan(a.scope) ?? a.span });
    this.pal.emit();
  }
  /** Only one strip of the picked variant (the rest of the work stays). */
  acceptCell(span: Span) {
    const a = this.alchemy;
    const v = a && a.picked >= 0 ? a.variants[a.picked] : null;
    if (!a || !v) return;
    const next = takeCell(this.pal.project, v.project, span);
    this.pal.cancelCandidate(false);
    this.pal.commit(next, `煉金：${v.name}（一格）`);
    this.alchemy = this.compute({ ...a, span: this.scopeSpan(a.scope) ?? a.span });
    this.pal.emit();
  }
  closeTool() { this.alchemy = null; if (this.pal.candidate?.kind === 'alchemy') this.pal.cancelCandidate(false); this.pal.emit(); }

  // ── locks ──
  toggleBassLock() {
    const r = this.pal.selected as BpHarmonyRegion | null;
    const h = harmonyOf(this.pal.project);
    if (!r || !h) return;
    this.pal.commit(putRegion(this.pal.project, h, { ...r, bassLock: !r.bassLock || undefined } as BpHarmonyRegion, false), r.bassLock ? '解開低音' : '鎖住低音');
  }

  // ── collection (私人收藏) ──
  private async put(x: db.SavedProgression) {
    try {
      await db.saveProgression(x);
      this.saved = [x, ...this.saved.filter((s) => s.id !== x.id)];
    } catch (e) { this.pal.say(`收藏失敗：${(e as Error).message}`, 'error'); return false; }
    this.pal.emit();
    return true;
  }
  isSaved(recipeId: string, transpose = 0) { return this.saved.some((s) => s.source.recipeId === recipeId && (s.blueprint.source.transpose ?? 0) === transpose); }

  /** Save a library recipe (its concrete chords as previewed now). */
  async collectRecipe(id: string, transpose = 0) {
    await this.load();
    const bp = this.blueprint(id, transpose);
    const work = blueprintWork(bp);
    const exact = captureBlueprint(work, { start: 0, end: work.lengthTicks }, bp.name, bp.source)!;
    const fam = this.saved.find((s) => s.source.recipeId === id)?.family;
    const rev = fam ? Math.max(...this.saved.filter((s) => s.family === fam).map((s) => s.rev)) + 1 : 1;
    const ok = await this.put({
      id: newId('prog'), name: rev > 1 ? `${bp.name} v${rev}` : bp.name, color: bp.regions[0]?.swatch.color ?? '#D9A9A0', tags: [...(recipeById(id)?.moods ?? [])],
      createdAt: Date.now(), updatedAt: Date.now(), version: 1, family: fam ?? newId('fam'), rev, scope: 'skeleton', blueprint: exact,
      source: { kind: 'recipe', recipeId: id, title: bp.name, at: Date.now() },
    });
    if (ok) this.pal.say(`已收藏「${bp.name}」${rev > 1 ? `（第 ${rev} 版）` : ''}`, 'info');
  }

  /** Save the work's harmony (all of it, or the selected strip/span). `full` keeps tempo, timbres and drums too. */
  async collectWork(range: 'all' | 'sel', scope: 'skeleton' | 'full', name?: string) {
    await this.load();
    const p = this.pal.project;
    const span = range === 'sel' && this.pal.target ? this.pal.target : { start: 0, end: p.lengthTicks };
    const bp = captureBlueprint(p, span, name ?? p.title, { kind: 'work', title: p.title });
    if (!bp) { this.pal.say('這個範圍還沒有和聲可以收藏', 'info'); return null; }
    const x: db.SavedProgression = {
      id: newId('prog'), name: (name ?? p.title).slice(0, 40), color: bp.regions.find((r) => r.upper.length)?.swatch.color ?? '#D9A9A0', tags: [],
      createdAt: Date.now(), updatedAt: Date.now(), version: 1, family: newId('fam'), rev: 1, scope, blueprint: bp,
      world: scope === 'full' ? { tempoBpm: p.tempoBpm, groove: { ...this.pal.grooveCfg } as unknown as Record<string, unknown> } : undefined,
      source: { kind: 'work', title: p.title, at: Date.now() },
    };
    if (await this.put(x)) { this.pal.say(`已收藏「${x.name}」`, 'info'); return x; }
    return null;
  }

  /** Save any blueprint (bred node, journey…) as a new collection item. */
  async saveBlueprint(bp: Blueprint, name: string, kind: db.SavedProgression['source']['kind'], parents?: string[]) {
    await this.load();
    const x: db.SavedProgression = {
      id: newId('prog'), name: name.slice(0, 40), color: bp.regions.find((r) => r.upper.length)?.swatch.color ?? '#D9A9A0', tags: [],
      createdAt: Date.now(), updatedAt: Date.now(), version: 1, family: newId('fam'), rev: 1, scope: 'skeleton', blueprint: bp,
      source: { kind, title: name, at: Date.now() }, parents,
    };
    if (await this.put(x)) this.pal.say(`已收藏「${x.name}」`, 'info');
  }

  async renameSaved(id: string, patch: Partial<Pick<db.SavedProgression, 'name' | 'color' | 'tags' | 'starred'>>) {
    const s = this.saved.find((x) => x.id === id);
    if (s) await this.put({ ...s, ...patch, updatedAt: Date.now() });
  }
  async duplicateSaved(id: string) {
    const s = this.saved.find((x) => x.id === id);
    if (!s) return;
    const rev = Math.max(...this.saved.filter((x) => x.family === s.family).map((x) => x.rev)) + 1;
    await this.put({ ...structuredClone(s), id: newId('prog'), name: `${s.name.replace(/ v\d+$/, '')} v${rev}`, rev, createdAt: Date.now(), updatedAt: Date.now() });
  }
  async deleteSaved(id: string) {
    const s = this.saved.find((x) => x.id === id);
    if (!s) return;
    const ok = await this.pal.confirm({ title: `刪除收藏「${s.name}」？`, body: '只刪收藏；已經放進作品裡的和聲不會改變。', confirm: '刪除', danger: true });
    if (!ok) return;
    await db.deleteProgression(id);
    this.saved = this.saved.filter((x) => x.id !== id);
    this.pal.emit();
  }
  async playSaved(id: string) {
    const s = this.saved.find((x) => x.id === id);
    if (!s) return;
    const key = `saved:${id}`;
    if (this.playingKey === key && this.pal.previewing) { this.pal.stopPreview(); this.playingKey = null; this.pal.emit(); return; }
    this.pal.cancelCandidate(false);
    this.playingKey = key;
    await this.pal.previewWork(key, this.savedWork(s));
  }
  private savedWork(s: db.SavedProgression): Project {
    return blueprintWork(s.blueprint, { tempo: s.world?.tempoBpm ?? s.blueprint.tempoBpm, title: s.name });
  }
  async useSaved(id: string) {
    const s = this.saved.find((x) => x.id === id);
    if (!s) return;
    const bp = { ...s.blueprint, tempoBpm: s.world?.tempoBpm ?? s.blueprint.tempoBpm, source: { kind: 'collection' as const, id: s.id, title: s.name } };
    if (s.scope === 'full' && s.world?.groove && !regionsOf(this.pal.project).length && !melodyNotes(this.pal.project).length) this.pal.setGroove(s.world.groove as never);
    await this.use(bp, s.name, true);
  }
  /** A saved progression as an ordinary harmony-only WMF file (02 harmony data inside, notes are the truth). */
  exportSaved(id: string): { name: string; blob: Blob } | null {
    const s = this.saved.find((x) => x.id === id);
    if (!s) return null;
    const p = harmonyOnly(this.savedWork(s));
    if (!p) return null;
    return { name: safeFileName(`${s.name}-和聲`, '.wild.json'), blob: new Blob([exportWild({ ...p, title: s.name })], { type: 'application/json' }) };
  }
  /** Backup of the whole collection (this track's own format; restores only here). */
  exportCollection(): { name: string; blob: Blob } {
    const data = { format: 'claude.wild-composer/progression-collection', version: 1, savedAt: new Date().toISOString(), progressions: this.saved };
    return { name: 'chord-palette-progressions.json', blob: new Blob([JSON.stringify(data)], { type: 'application/json' }) };
  }
  async importCollection(text: string): Promise<number> {
    const data = JSON.parse(text) as { format?: string; version?: number; progressions?: db.SavedProgression[] };
    if (data.format !== 'claude.wild-composer/progression-collection' || data.version !== 1 || !Array.isArray(data.progressions)) throw new Error('不是和聲收藏的備份檔');
    let n = 0;
    for (const x of data.progressions) {
      if (!x || typeof x.id !== 'string' || !x.blueprint || !Array.isArray(x.blueprint.regions)) continue;
      // check by playing it through the shared importer: a broken snapshot is skipped, never stored
      const work = blueprintWork(x.blueprint);
      if (!parseWild(exportWild(work)).ok) continue;
      const id = this.saved.some((s) => s.id === x.id) ? newId('prog') : x.id;
      await db.saveProgression({ ...x, id, version: 1 });
      n++;
    }
    this.saved = await db.listProgressions();
    this.pal.emit();
    return n;
  }
  /** Perf of a saved item, for its glyph. */
  perfOf(s: db.SavedProgression): PerfId { return s.blueprint.regions[0]?.perf ?? 'held'; }
}
