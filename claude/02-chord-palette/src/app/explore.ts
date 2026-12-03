/**
 * Phase 2.1 P1 controller: surprise cards, parallel worlds, breeding and the
 * harmonic journey. Same rules as the rest of 02: one transport (previews are
 * candidates or looping views), music changes are palette commits (one undo
 * step), and nothing is written until it is accepted.
 */
import { randomSeed } from '@core/domain/rng';
import { engine } from '@core/audio/engine';
import { TICKS_PER_BAR } from '@core/domain/types';
import { harmonyOf } from '@core/harmony/model';
import { recipeById } from '../blueprint/recipes';
import { applyBlueprint, blueprintWork, captureBlueprint, realize, type Blueprint } from '../blueprint/blueprint';
import { takeCell, type Span } from '../blueprint/alchemy';
import { CARDS, drawCard, playCard, type CardId, type SurpriseResult } from '../blueprint/surprise';
import { enterWorld, worldById } from '../blueprint/worlds';
import { breed, fuse, lineage, prune, removeNode, startNode, treeOf, withTree, NO_LOCKS, NODE_WARN, type BreedLocks, type BreedNode, type BreedTree } from '../blueprint/breed';
import { copySection, DRAFTS, journeyOf, materialize, newSection, offsets, sectionLength, withJourney, type Ending, type Journey, type Junction, type Section } from '../blueprint/journey';
import { drawRandom } from '../blueprint/draw';
import { regionsOf } from './ops';
import type { Palette } from './palette';

export interface SurpriseState { result: SurpriseResult; seed: number; lockCard: boolean; tried: CardId[] }

export class Explore {
  surprise: SurpriseState | null = null;
  world: string | null = null;
  /** Center panel shown instead of the mixer. */
  panel: 'breed' | 'journey' | null = null;
  breedKids: string[] = [];
  breedLocks: BreedLocks = { ...NO_LOCKS };
  breedStrength: 1 | 2 | 3 = 2;
  breedNote: string | undefined;

  constructor(private pal: Palette) {}
  reset() { this.surprise = null; this.world = null; this.panel = null; this.breedKids = []; this.breedNote = undefined; }

  private get home() { return this.pal.project.assistance.rootPitchClass; }

  // ── surprise cards ──
  async drawSurprise() {
    const seed = randomSeed() % 1_000_000;
    const s = this.surprise;
    let result: SurpriseResult;
    if (s?.lockCard) result = playCard(this.pal.project, s.result.card.id, seed, this.home);
    else result = drawCard(this.pal.project, seed, this.home, s ? [s.result.card.id] : []);
    this.surprise = { result, seed, lockCard: !!s?.lockCard, tried: [...(s?.tried ?? []), result.card.id].slice(-CARDS.length) };
    await this.previewSurprise();
  }
  async tryCard(id: CardId) {
    const seed = randomSeed() % 1_000_000;
    this.surprise = { result: playCard(this.pal.project, id, seed, this.home), seed, lockCard: true, tried: [id] };
    await this.previewSurprise();
  }
  private async previewSurprise() {
    const r = this.surprise?.result;
    if (r?.project) {
      this.pal.propose({ kind: 'surprise', ref: `card:${r.card.id}`, label: r.card.name, reason: r.card.hint, project: r.project, focus: { start: 0, end: r.project.lengthTicks }, regionIds: r.changed });
      if (!this.pal.playing || this.pal.previewing) await this.pal.loopAll();
    } else this.pal.cancelCandidate(false);
    this.pal.emit();
  }
  toggleCardLock() { if (this.surprise) { this.surprise = { ...this.surprise, lockCard: !this.surprise.lockCard }; this.pal.emit(); } }
  acceptSurpriseCell(span: Span) {
    const r = this.surprise?.result;
    if (!r?.project) return;
    this.pal.cancelCandidate(false);
    this.pal.commit(takeCell(this.pal.project, r.project, span), `驚喜：${r.card.name}（一格）`);
    this.pal.me.log('surprise', `${r.card.name}（一格）`, `card:${r.card.id}`);
    this.surprise = null;
  }
  closeSurprise() { if (this.pal.candidate?.kind === 'surprise') this.pal.cancelCandidate(false); this.surprise = null; this.pal.emit(); }

  // ── parallel worlds ──
  async previewWorld(id: string | null) {
    this.world = id;
    const w = id ? worldById(id) : null;
    if (!w || !harmonyOf(this.pal.project)) { this.pal.cancelCandidate(false); this.pal.emit(); return; }
    const { project, changed } = enterWorld(this.pal.project, w);
    this.pal.propose({ kind: 'world', ref: `world:${w.id}`, label: w.name, reason: `${w.hint}；和弦和旋律都不變`, project, focus: { start: 0, end: project.lengthTicks }, regionIds: changed });
    engine.setGroove(w.groove.on, w.groove.preset ? { preset: w.groove.preset } : undefined);
    if (!this.pal.playing || this.pal.previewing) await this.pal.loopAll();
  }

  // ── breeding ──
  get tree(): BreedTree { return treeOf(this.pal.project); }
  get current(): BreedNode | null { const t = this.tree; return t.nodes.find((n) => n.id === t.current) ?? null; }
  private setTree(t: BreedTree) { this.pal.amend(withTree(this.pal.project, t)); }
  openBreed() {
    this.panel = 'breed';
    if (!this.tree.nodes.length) this.breedFromWork();
    this.pal.emit();
  }
  breedFromWork() {
    const p = this.pal.project;
    const bp = captureBlueprint(p, { start: 0, end: p.lengthTicks }, p.title, { kind: 'work', title: p.title });
    if (!bp || !bp.regions.some((r) => r.upper.length)) { this.pal.say('先放一組和聲，再從它開始育種', 'info'); return; }
    const n = startNode(bp, p.title.slice(0, 20));
    const t = this.tree;
    this.setTree({ ...t, nodes: [...t.nodes, n], current: n.id });
    this.breedKids = [];
  }
  breedFromSaved(id: string) {
    const s = this.pal.bp.saved.find((x) => x.id === id);
    if (!s) return;
    const n = startNode(s.blueprint, s.name);
    const t = this.tree;
    this.setTree({ ...t, nodes: [...t.nodes, n], current: n.id });
    this.breedKids = [];
  }
  setBreedLocks(patch: Partial<BreedLocks>) { this.breedLocks = { ...this.breedLocks, ...patch }; this.pal.emit(); }
  setBreedStrength(n: 1 | 2 | 3) { this.breedStrength = n; this.pal.emit(); }
  makeChildren() {
    const cur = this.current;
    if (!cur) return;
    const { children, note } = breed(cur, this.breedStrength, randomSeed() % 1_000_000, this.breedLocks, this.home);
    const t = this.tree;
    this.setTree({ ...t, nodes: [...t.nodes, ...children] });
    this.breedKids = children.map((c) => c.id);
    this.breedNote = t.nodes.length + children.length >= NODE_WARN ? `已經有 ${t.nodes.length + children.length} 個節點：可以按「清理」只留現在這一支` : note;
    this.pal.emit();
  }
  fuseWith(otherId: string, saved = false) {
    const cur = this.current;
    if (!cur) return;
    let other = this.tree.nodes.find((n) => n.id === otherId) ?? null;
    let t = this.tree;
    if (saved) {
      const s = this.pal.bp.saved.find((x) => x.id === otherId);
      if (!s) return;
      other = startNode(s.blueprint, s.name);
      t = { ...t, nodes: [...t.nodes, other] };
    }
    if (!other) return;
    const { children, note } = fuse(cur, other, randomSeed() % 1_000_000);
    this.setTree({ ...t, nodes: [...t.nodes, ...children] });
    this.breedKids = children.map((c) => c.id);
    this.breedNote = note;
    this.pal.emit();
  }
  /** Hear a node with the work's melody (a candidate; the tree and the work are unchanged). */
  async hearNode(id: string) {
    const n = this.tree.nodes.find((x) => x.id === id);
    if (!n) return;
    const p = this.pal.project;
    const melody = regionsOf(p).length === 0 && !p.notes.length;
    const res = melody ? null : applyBlueprint(p, n.blueprint, { at: 0, fill: p.lengthTicks });
    if (res && !res.error) {
      this.pal.propose({ kind: 'breed', label: n.name, reason: n.hint ?? (n.op === 'start' ? '原本的' : ''), project: res.project, focus: { start: 0, end: p.lengthTicks }, regionIds: res.regionIds });
      if (!this.pal.playing || this.pal.previewing) await this.pal.loopAll();
    } else await this.pal.previewWork(`node:${id}`, blueprintWork(n.blueprint));
  }
  /** Continue from this node (the tree remembers; the work is not changed). */
  chooseNode(id: string) {
    const t = this.tree;
    if (!t.nodes.some((n) => n.id === id)) return;
    this.setTree({ ...t, current: id });
    this.breedKids = t.nodes.filter((n) => n.parents.includes(id)).map((n) => n.id);
    this.breedNote = undefined;
  }
  starNode(id: string) { const t = this.tree; this.setTree({ ...t, nodes: t.nodes.map((n) => (n.id === id ? { ...n, starred: !n.starred || undefined } : n)) }); }
  deleteNode(id: string) { this.setTree(removeNode(this.tree, id)); this.breedKids = this.breedKids.filter((k) => k !== id); }
  pruneTree() { this.setTree(prune(this.tree)); this.breedNote = undefined; }
  get lineage(): BreedNode[] { return lineage(this.tree, this.tree.current); }
  async useNode(id: string) {
    const n = this.tree.nodes.find((x) => x.id === id);
    if (!n) return;
    await this.pal.bp.use({ ...n.blueprint, source: { kind: 'breed', id: n.id, title: n.name } }, n.name, true);
  }
  async saveNode(id: string) {
    const n = this.tree.nodes.find((x) => x.id === id);
    if (!n) return;
    const work = blueprintWork(n.blueprint, { title: n.name });
    const bp = captureBlueprint(work, { start: 0, end: work.lengthTicks }, n.name, { kind: 'breed', id: n.id })!;
    await this.pal.bp.saveBlueprint(bp, n.name, 'breed', n.parents);
  }

  // ── journey ──
  get journey(): Journey | null { return journeyOf(this.pal.project); }
  openJourney() { this.panel = 'journey'; this.pal.emit(); }
  closePanel() { this.panel = null; if (this.pal.candidate && ['breed'].includes(this.pal.candidate.kind)) this.pal.cancelCandidate(false); this.pal.emit(); }

  /** Every journey edit rebuilds the harmony on one timeline: one undo step. */
  private commitJourney(j: Journey, label: string) {
    this.pal.cancelCandidate(false);
    this.pal.commit(materialize(this.pal.project, j), label);
  }
  startJourney(draftId: string | null) {
    const p = this.pal.project;
    const sections: Section[] = [];
    const cur = captureBlueprint(p, { start: 0, end: p.lengthTicks }, p.title, { kind: 'work', title: p.title });
    if (draftId) {
      const d = DRAFTS.find((x) => x.id === draftId)!;
      d.sections.forEach((name, i) => sections.push(newSection(name, i === 0 && cur ? cur : null, 4)));
    } else if (cur) sections.push(newSection('開場', cur));
    else sections.push(newSection('開場', null, 4));
    this.commitJourney({ version: 1, sections, ending: 'keep' }, '排成旅程');
  }
  private edit(fn: (j: Journey) => Journey, label: string) {
    const j = this.journey;
    if (!j) return;
    this.commitJourney(fn(structuredClone(j)), label);
  }
  addSection(kind: 'work' | 'empty' | 'recipe' | 'saved', ref?: string) {
    const p = this.pal.project;
    let bp: Blueprint | null = null;
    let name = '新的一段';
    if (kind === 'recipe' && ref) { bp = realize(recipeById(ref)!, { tempo: p.tempoBpm }); name = bp.name; }
    if (kind === 'saved' && ref) { const s = this.pal.bp.saved.find((x) => x.id === ref); if (s) { bp = s.blueprint; name = s.name; } }
    if (kind === 'work') { const j = this.journey; const off = j ? offsets(j).at(-1)! + sectionLength(j.sections.at(-1)!) : 0; bp = captureBlueprint(p, { start: 0, end: off || p.lengthTicks }, p.title, { kind: 'work' }); }
    this.edit((j) => ({ ...j, sections: [...j.sections, newSection(name, bp, 4)] }), '加一段');
  }
  /** Fill a section (e.g. an empty draft section) with a recipe or a saved progression. */
  fillSection(i: number, kind: 'recipe' | 'saved', ref: string) {
    const p = this.pal.project;
    let bp: Blueprint | null = null;
    if (kind === 'recipe') bp = realize(recipeById(ref)!, { tempo: p.tempoBpm });
    else bp = this.pal.bp.saved.find((x) => x.id === ref)?.blueprint ?? null;
    if (!bp) return;
    this.edit((j) => ({ ...j, sections: j.sections.map((s, k) => (k === i ? { ...s, bp, bars: undefined } : s)) }), '換這一段');
  }
  /** Three recipe ideas for one section (never the ones already in the journey). */
  ideasFor(seed: number): string[] {
    const used = (this.journey?.sections ?? []).map((s) => s.bp?.source.id).filter(Boolean) as string[];
    return drawRandom({ mode: 'random', seed, exclude: used }).map((c) => c.recipeId);
  }
  move(i: number, d: -1 | 1) { this.edit((j) => { const a = [...j.sections]; const k = i + d; if (k < 0 || k >= a.length) return j; [a[i], a[k]] = [a[k], a[i]]; return { ...j, sections: a }; }, '換順序'); }
  copy(i: number) { this.edit((j) => { const a = [...j.sections]; a.splice(i + 1, 0, copySection(a[i])); return { ...j, sections: a }; }, '複製一段'); }
  remove(i: number) { this.edit((j) => ({ ...j, sections: j.sections.filter((_, k) => k !== i) }), '刪除一段'); }
  setRepeats(i: number, n: number) { this.edit((j) => ({ ...j, sections: j.sections.map((s, k) => (k === i ? { ...s, repeats: Math.max(1, Math.min(8, n)) } : s)) }), '重複次數'); }
  toggleMute(i: number) { this.edit((j) => ({ ...j, sections: j.sections.map((s, k) => (k === i ? { ...s, mute: !s.mute } : s)) }), '靜音一段'); }
  rename(i: number, name: string) { this.edit((j) => ({ ...j, sections: j.sections.map((s, k) => (k === i ? { ...s, name: name.slice(0, 16) } : s)) }), '改段落名'); }
  setJunction(i: number, junction: Junction) { this.edit((j) => ({ ...j, sections: j.sections.map((s, k) => (k === i ? { ...s, junction } : s)) }), '交界'); }
  setEnding(ending: Ending) { this.edit((j) => ({ ...j, ending }), '結尾'); }
  /** Listen: whole journey, one section, or one junction (looping). */
  async listen(what: 'all' | { section: number } | { junction: number }) {
    const j = this.journey;
    if (!j) return;
    const offs = offsets(j);
    let span: Span = { start: 0, end: this.pal.project.lengthTicks };
    if (what !== 'all' && 'section' in what) span = { start: offs[what.section], end: offs[what.section] + sectionLength(j.sections[what.section]) };
    if (what !== 'all' && 'junction' in what) { const t = offs[what.junction + 1]; span = { start: Math.max(0, t - TICKS_PER_BAR * 2), end: Math.min(this.pal.project.lengthTicks, t + TICKS_PER_BAR * 2) }; }
    this.pal.cancelCandidate(false);
    this.pal.selectSpan(span);
    this.pal.setLoopSel(what !== 'all');
    if (!(await this.pal.ensureAudio())) return;
    this.pal.seek(span.start);
    if (!this.pal.playing) await this.pal.togglePlay();
  }
  endJourney() { const j = this.journey; if (j) this.pal.commit(withJourney(this.pal.project, null), '結束旅程（和聲留著）'); }
}

