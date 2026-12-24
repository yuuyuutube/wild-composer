/** One place for everything on screen. The garden itself is an immutable object; undo = the object before. */
import { useEffect, useState } from 'preact/hooks';
import { engine } from '@core/audio/engine';
import { timbreById } from '@core/audio/patches';
import { DEFAULT_GROOVE } from '@core/domain/grooves';
import { randomSeed } from '@core/domain/rng';
import type { Note, Project } from '@core/domain/types';
import { countPlay, itemKey } from '@core/library/prefs';
import { BAR, BEAT, ENGINE, end, withFreshIds, type Leaf, type Phrase } from '../music/model';
import * as G from '../music/garden';
import type { Garden, Lead, NewRev, Rev } from '../music/garden';
import { evolve, SIZES, WAYS, type Shoot, type Size, type Way } from '../music/evolve';
import { grow, DIRS, journeyParts, shifted, type Dir, type FormId } from '../music/grow';
import { cross, MIXES, type Mix } from '../music/cross';
import { backingFor, bpmOf, grooveOf, groundOf, leanOf, loopFor, worldById, type World } from '../music/worlds';
import { SEEDS, seedPhrase, type Seed } from '../music/seeds';
import { toNotes } from '../music/exchange';
import type { Ground } from '../music/harmony';
import type { Locks } from '../music/locks';
import { join, slice } from '../music/transform';
import { toolShoots, type ToolId, TOOLS } from '../music/tools';
import * as Gym from '../music/gym';
import * as db from './db';

export type Listen = 'all' | 'melody' | 'world';
export type Bed = 'vary' | 'grow' | 'cross' | 'strip' | 'tool';
export interface Batch { kind: 'vary' | 'grow' | 'cross' | 'tool'; from: string; with?: string; shoots: Shoot[]; note?: string; pick: string | null; /** A/B: listening to the parent. */ parent: boolean; taken: Record<string, string>; title: string }
/** What the stage shows and the speakers play. */
export interface View {
  phrase: Phrase; lead: Lead; bpm: number; world: World;
  /** The melody it is compared with (drawn as a pale outline). */
  base?: Phrase;
  /** Where the pen may work; null = look only. */
  edit: { a: number; b: number } | null;
  hide?: { a: number; b: number } | null;
  only?: number[];
  /** 旋律接龍: stretches the other side said. */
  theirs?: Array<{ a: number; b: number }>;
  /** Start listening here (new bars of a growing melody). */
  cue?: number;
  key: string;
}
export interface Toast { text: string; kind: 'info' | 'warn' | 'error'; id: number; act?: { label: string; run: () => void } }
interface Settings { magnet: boolean; grid: number; look: 'plant' | 'notes' | 'blind'; volume: number; muted: boolean; last?: string; loop: boolean; listen: Listen; same: boolean }
const SKEY = 'wild-composer-claude-05-vine:settings';
const DEF: Settings = { magnet: true, grid: 480, look: 'plant', volume: 0.7, muted: false, loop: true, listen: 'all', same: false };

const silentLead = G.leadOf('amber');
class Store {
  g: Garden = G.newGarden();
  past: Garden[] = [];
  future: Garden[] = [];
  home = true;
  bed: Bed = 'vary';
  batch: Batch | null = null;
  /** Something being tried out in the nursery or the herbarium, not planted. */
  tryout: { phrase: Phrase; lead: Lead; bpm: number; world: World; key: string } | null = null;
  playStrip = false;
  live: Phrase | null = null;
  zone: { rev: string; a: number; b: number } | null = null;
  note: string | null = null;
  locks: Locks = {};
  way: Way | null = null;
  size: Size = 2;
  dir: Dir | null = null;
  bars = 2;
  mate: string | null = null;
  mix: Mix = 'rhythm';
  form: FormId | null = null;
  settings: Settings = DEF;
  toast: Toast | null = null;
  saved: 'saved' | 'saving' | 'error' = 'saved';
  playing = false;
  audio: 'off' | 'suspended' | 'running' | 'error' = 'off';
  cursor = 0;
  compare: string | null = null;
  /** Answers offered inside a game (drafts). */
  cands: Shoot[] | null = null;
  private subs = new Set<() => void>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private tt: ReturnType<typeof setTimeout> | null = null;

  subscribe(f: () => void) { this.subs.add(f); return () => { this.subs.delete(f); }; }
  emit() { for (const f of [...this.subs]) f(); }

  // ── garden & history ──
  commit(next: Garden, opts: { history?: boolean } = {}) {
    if (next === this.g) return;
    if (opts.history !== false) { this.past = [...this.past.slice(-199), this.g]; this.future = []; }
    this.g = next;
    this.live = null;
    this.save();
    this.emit();
  }
  private restore(g: Garden) { this.g = g; this.live = null; this.cands = null; this.note = null; this.save(); if (this.batch && !g.revs[this.batch.from]) this.batch = null; if (this.zone && this.zone.rev !== g.sel) this.zone = null; if (!g.order.length && g.mode === 'garden') this.home = true; this.emit(); }
  undo() { const p = this.past.pop(); if (!p) return; this.future.push(this.g); this.past = [...this.past]; this.restore(p); }
  redo() { const p = this.future.pop(); if (!p) return; this.past.push(this.g); this.restore(p); }
  /**
   * The walk-around needs a real plant to point at. An empty garden borrows a small one for as long as the walk lasts:
   * it is never saved, and your own garden comes back exactly as it was.
   */
  private lent: { g: Garden; past: Garden[]; future: Garden[]; home: boolean } | null = null;
  borrow() {
    if (this.g.order.length || this.lent) return;
    this.lent = { g: this.g, past: this.past, future: this.future, home: this.home };
    const seed = SEEDS[0];
    let g = G.plantSeed(G.newGarden(seed.name), seed).g;
    const root = g.order[0], r = g.revs[root], ground = groundOf(G.worldOf(g)), lean = leanOf(G.worldOf(g));
    const first = evolve(r.phrase, ground, lean, { way: null, size: SIZES[1].id, locks: {}, seed: 11, count: 6 });
    first.shoots.slice(0, 3).forEach((x, i) => { g = G.plant(g, { name: `${seed.name}・${WAYS.find((w) => w.id === x.way)?.name ?? '新枝'}`, parents: [i === 2 ? g.order[1] : root], op: { kind: 'evolve', name: '示範', engine: ENGINE }, phrase: x.phrase, bpm: r.bpm, world: g.world, lead: r.lead }).g; });
    this.stop(); this.tryout = null; this.past = []; this.future = []; this.g = G.select(g, root); this.home = false;
    this.batch = { kind: 'vary', from: root, ...evolve(r.phrase, ground, lean, { way: null, size: SIZES[1].id, locks: {}, seed: 29, count: 6 }), title: '六個方向', pick: null, parent: true, taken: {} };
    this.emit();
  }
  giveBack() { const l = this.lent; if (!l) return; this.lent = null; this.stop(); this.g = l.g; this.past = l.past; this.future = l.future; this.batch = null; this.home = l.home; this.save(); this.emit(); }
  save() {
    if (this.lent) return;
    if (!this.g.order.length && !this.g.guide && !this.g.gym) return;
    this.saved = 'saving';
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => { void this.saveNow(); }, 400);
  }
  async saveNow() {
    if (this.lent) return;
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    if (!this.g.order.length && !this.g.guide && !this.g.gym) return;
    const g = this.g;
    try { await db.saveGarden(g); this.saved = 'saved'; this.setting({ last: g.id }); } catch { this.saved = 'error'; }
    this.emit();
  }
  open(g: Garden, home = false) { void this.saveNow(); this.stop(); this.g = g; this.past = []; this.future = []; this.batch = null; this.tryout = null; this.zone = null; this.note = null; this.live = null; this.locks = {}; this.playStrip = false; this.cursor = 0; this.home = home || (!g.order.length && g.mode === 'garden'); this.setting({ last: g.id }); this.emit(); }
  fresh() { this.open(G.newGarden(), true); }

  setting(p: Partial<Settings>) { this.settings = { ...this.settings, ...p }; try { localStorage.setItem(SKEY, JSON.stringify(this.settings)); } catch { /* convenience only */ } }
  set(p: Partial<Store>) { Object.assign(this, p); this.emit(); }
  say(text: string, kind: Toast['kind'] = 'info', ms = 3600, act?: Toast['act']) { this.toast = { text, kind, id: Date.now(), act }; if (this.tt) clearTimeout(this.tt); this.tt = setTimeout(() => { this.toast = null; this.emit(); }, ms); this.emit(); }

  get rev(): Rev | null { return G.selOf(this.g); }
  get world(): World { return G.worldOf(this.g); }
  get ground(): Ground { return groundOf(this.world); }
  get gym(): Gym.GymState | null { return (this.g.gym as unknown as Gym.GymState | null) ?? null; }

  // ── what is on the stage ──
  view(): View | null {
    if (this.tryout) return { ...this.tryout, edit: null };
    const w = this.world;
    if (this.g.mode === 'gym') {
      const y = this.gym;
      if (!y) return null;
      const v = Gym.viewOf(y);
      return { phrase: this.live ?? v.phrase, base: v.base, edit: v.edit, hide: v.hide, only: v.only, theirs: v.theirs, cue: v.cue, lead: y.lead, bpm: y.bpm, world: w, key: `gym:${y.game}` };
    }
    if (this.playStrip) { const s = this.g.strip; return { phrase: s.clips.length ? G.stripPhrase(s) : { len: BAR, notes: [] }, lead: this.rev?.lead ?? silentLead, bpm: this.rev?.bpm ?? bpmOf(w), world: w, edit: null, key: 'strip' }; }
    const r = this.rev;
    if (!r) return null;
    const b = this.batch, s = b && b.from === r.id ? b.shoots.find((x) => x.id === b.pick) : null;
    if (b && s) return { phrase: b.parent ? r.phrase : s.phrase, base: b.parent ? undefined : r.phrase, lead: r.lead, bpm: r.bpm, world: w, edit: null, key: `shoot:${s.id}`, cue: b.kind === 'grow' && !b.parent ? Math.max(0, r.phrase.len - BAR) : undefined };
    if (this.compare && this.g.revs[this.compare]) { const c = this.g.revs[this.compare]; return { phrase: c.phrase, base: r.phrase, lead: c.lead, bpm: c.bpm, world: w, edit: null, key: `cmp:${c.id}` }; }
    const z = this.zone?.rev === r.id ? this.zone : null;
    return { phrase: this.live ?? r.phrase, lead: r.lead, bpm: r.bpm, world: w, edit: z ? { a: z.a, b: z.b } : { a: 0, b: r.phrase.len }, key: `rev:${r.id}`, cue: z ? Math.max(0, z.a - BAR) : undefined };
  }

  // ── sound ──
  private melCache: { p: Phrase; bpm: number; lead: Lead; notes: Note[] } | null = null;
  private backCache: { w: World; len: number; bpm: number; p: Project } | null = null;
  private outCache: { k: unknown[]; p: Project } | null = null;
  /** The engine asks for this every 25 ms; unchanged parts keep their identity, so switching a melody never restarts the band. */
  compose = (): Project => {
    const v = this.view();
    if (!v) return { ...backingFor({ id: 'open', turn: 0 }, BAR, 96) };
    const len = loopFor(v.phrase.len), li = this.settings.listen;
    if (!this.backCache || this.backCache.w !== v.world || this.backCache.len !== len || this.backCache.bpm !== v.bpm) this.backCache = { w: v.world, len, bpm: v.bpm, p: backingFor(v.world, len, v.bpm) };
    if (!this.melCache || this.melCache.p !== v.phrase || this.melCache.lead !== v.lead) this.melCache = { p: v.phrase, bpm: v.bpm, lead: v.lead, notes: toNotes(v.phrase, 'lead').map((n) => ({ ...n, id: `m-${n.id}` })) };
    const b = this.backCache.p, m = this.melCache, k = [b, m, li, v.hide?.a, v.hide?.b];
    if (this.outCache && this.outCache.k.every((x, i) => x === k[i])) return this.outCache.p;
    const hid = v.hide, mel = li === 'world' ? [] : hid ? m.notes.filter((n) => n.startTick < hid.a || n.startTick >= hid.b) : m.notes;
    const p: Project = { ...b, id: 'stage', lengthTicks: len, tempoBpm: v.bpm, tracks: [...b.tracks.map((t) => (t.id === 'lead' ? { ...t, id: 'w-lead' } : t)), { id: 'lead', name: 'lead', patchId: 'm-lead', gain: v.lead.gain }], patches: [...b.patches, { ...v.lead.patch, id: 'm-lead' }], notes: [...(li === 'melody' ? [] : b.notes.map((n) => (n.trackId === 'lead' ? { ...n, trackId: 'w-lead' } : n))), ...mel] };
    this.outCache = { k, p };
    return p;
  };
  private grooveKey = '';
  private syncGroove(v: View) {
    const gr = this.settings.listen === 'melody' ? null : grooveOf(v.world);
    const key = JSON.stringify([gr?.settings.preset, gr?.settings.variant, gr?.volume, !!gr?.settings.rhythm, v.world.rhythm?.title, v.world.rhythm?.hits.length]);
    if (key === this.grooveKey && engine.grooveOn === !!gr) return;
    this.grooveKey = key;
    engine.setGroove(!!gr, gr ? { ...DEFAULT_GROOVE, ...gr.settings, rhythm: gr.settings.rhythm ?? undefined } : undefined);
    if (gr) engine.setGrooveVolume(gr.volume);
  }
  async ensure(): Promise<boolean> {
    engine.setMaster(this.settings.volume); engine.setMuted(this.settings.muted);
    const ok = await engine.ensure();
    if (!ok) this.say('瀏覽器還沒讓聲音出來，再按一次播放', 'warn');
    return ok;
  }
  private token = 0;
  async play(from?: number) {
    const t = ++this.token, v0 = this.view();
    if (!v0) return;
    if (!(await this.ensure()) || t !== this.token) return;
    const v = this.view();
    if (!v) return;
    this.syncGroove(v);
    const len = loopFor(v.phrase.len);
    engine.play(Math.min(from ?? v.cue ?? 0, len - 1), this.compose, this.settings.loop ? { start: 0, end: len } : null);
  }
  /** Something else is on the stage now: keep the beat going, or start when nothing plays. */
  async audition(from?: number) {
    const v = this.view();
    if (!v) return;
    if (!engine.playing || from !== undefined) { await this.play(from); return; }
    this.syncGroove(v);
    const len = loopFor(v.phrase.len);
    if (this.settings.loop) engine.setLoop({ start: 0, end: len });
    if (v.cue !== undefined) await this.play(v.cue);
  }
  pause() { this.token++; this.cursor = engine.pause(); this.emit(); }
  stop() { this.token++; this.cursor = 0; if (engine.playing) engine.stop(); engine.stopPreviews(); this.emit(); }
  toggle() { if (engine.playing) this.pause(); else void this.play(this.cursor || undefined); }
  /** A single note, for the hand. */
  async ping(p: number, lead = this.view()?.lead, d = 420, v = 0.75) { if (!lead || !(await this.ensure())) return; engine.stopPreviews(); engine.playNote({ ...lead.patch, id: 'ping' }, { pitch: p, durationTicks: d, velocity: v }, lead.gain, 100); }
  setLoopOn(on: boolean) { this.setting({ loop: on }); const v = this.view(); if (engine.playing && v) engine.setLoop(on ? { start: 0, end: loopFor(v.phrase.len) } : null); this.emit(); }
  setListen(l: Listen) { this.setting({ listen: l }); const v = this.view(); if (v && engine.playing) this.syncGroove(v); this.emit(); }
  /** After any change of view while playing. */
  resync() { const v = this.view(); if (v && engine.playing) { this.syncGroove(v); if (this.settings.loop) engine.setLoop({ start: 0, end: loopFor(v.phrase.len) }); } }

  // ── planting ──
  tryPhrase(key: string, phrase: Phrase, lead: Lead, bpm: number, world: World) { this.tryout = { key, phrase, lead, bpm, world }; this.emit(); void this.play(0); }
  trySeed(s: Seed) { const d = worldById(s.world), kept = G.worldKept(this.g), same = kept || (this.settings.same && !!this.g.order.length); countPlay(itemKey('garden-seed', s.id)); this.tryPhrase(`seed:${s.id}`, seedPhrase(s), G.leadOf(d.timbre.lead), same ? this.rev?.bpm ?? (kept ? bpmOf(this.world) : d.bpm) : d.bpm, same ? this.world : { id: s.world, turn: s.turn ?? 0 }); }
  endTry(stop = true) { if (!this.tryout) return; this.tryout = null; if (stop) this.stop(); this.emit(); }
  plantSeed(s: Seed) { const { g } = G.plantSeed(this.g, s); this.enter(g); }
  plantPhrase(phrase: Phrase, r: { name: string; op: Partial<Rev['op']> & { kind: Rev['op']['kind'] }; lead?: Lead; bpm?: number; world?: World; src?: Project; origin?: Rev['origin'] }) {
    let g = r.world ? G.setWorld(this.g, r.world) : this.g;
    if (!g.order.length && g.title === '新的花園') g = { ...g, title: r.name };
    const w = G.worldOf(g);
    this.enter(G.plant(g, { name: r.name, parents: [], op: { name: r.name, engine: ENGINE, ...r.op }, phrase, bpm: r.bpm ?? this.rev?.bpm ?? bpmOf(w), world: g.world, lead: r.lead ?? this.rev?.lead ?? G.leadOf(worldById(w.id).timbre.lead), src: r.src, origin: r.origin }).g);
  }
  enter(g: Garden) { this.tryout = null; this.batch = null; this.zone = null; this.note = null; this.compare = null; this.playStrip = false; this.cursor = 0; if (engine.playing) this.stop(); this.home = false; this.commit(g); }
  child(r: Omit<NewRev, 'world' | 'lead' | 'bpm'> & Partial<NewRev>): string { const cur = this.g.revs[r.parents[0]]; const x = G.plant(this.g, { bpm: cur.bpm, lead: cur.lead, origin: cur.origin, world: this.g.world, ...r }); this.commit(x.g); return x.id; }

  choose(id: string) { this.batch = this.batch?.from === id ? this.batch : null; this.note = null; this.zone = null; this.compare = null; this.playStrip = false; this.tryout = null; this.cursor = 0; const g = G.select(this.g, id); if (g !== this.g) { this.g = g; this.live = null; this.save(); } this.resync(); this.emit(); }

  // ── growing ──
  private asks = 0;
  private nextSeed() { return (randomSeed() + ++this.asks) >>> 0; }
  private lay(b: Omit<Batch, 'pick' | 'parent' | 'taken'>) { this.batch = { ...b, pick: b.shoots[0]?.id ?? null, parent: false, taken: {} }; this.note = null; this.compare = null; this.emit(); if (b.shoots.length) { this.resync(); void this.audition(b.kind === 'grow' ? Math.max(0, (this.rev?.phrase.len ?? 0) - BAR) : undefined); } }
  vary(way = this.way, size = this.size) { const r = this.rev; if (!r) return; this.way = way; this.size = size; const b = evolve(r.phrase, this.ground, leanOf(this.world), { way, size, locks: this.locks, seed: this.nextSeed(), count: 6 }); this.lay({ kind: 'vary', from: r.id, ...b, title: way ? WAYS.find((x) => x.id === way)!.name : '六個方向' }); }
  tool(id: ToolId) { const r = this.rev; if (!r) return; const b = toolShoots(id, r.phrase, this.ground, this.locks); this.lay({ kind: 'tool', from: r.id, ...b, title: TOOLS.find((x) => x.id === id)!.name }); }
  growOn(dir = this.dir, bars = this.bars, wait = 0) { const r = this.rev; if (!r) return; this.dir = dir; this.bars = bars; const root = this.g.revs[G.rootOf(this.g, r.id)]; const b = grow(r.phrase, this.ground, leanOf(this.world), { dir, bars, wait, seed: this.nextSeed(), count: 6, past: root.id === r.id ? null : root.phrase }); this.lay({ kind: 'grow', from: r.id, ...b, title: dir ? DIRS.find((x) => x.id === dir)!.name : '幾種下一句' }); }
  crossWith(mate: string, mix = this.mix, cut?: { a: number; b: number }) { const r = this.rev, m = this.g.revs[mate]; if (!r || !m) return; this.mate = mate; this.mix = mix; const b = cross(r.phrase, m.phrase, mix, this.ground, leanOf(this.world), { seed: this.nextSeed(), bpmA: r.bpm, bpmB: m.bpm, cutA: cut?.a, cutB: cut?.b }); this.lay({ kind: 'cross', from: r.id, with: mate, ...b, title: MIXES.find((x) => x.id === mix)!.name }); }
  hear(id: string | null, parent = false) { if (!this.batch) return; this.batch = { ...this.batch, pick: id ?? this.batch.pick, parent }; this.emit(); void this.audition(); }
  dropBatch() { this.batch = null; this.resync(); this.emit(); }
  /** Accepting is what makes a shoot part of the garden. The parent and the other shoots stay as they are. */
  adopt(go = true): string | null {
    const b = this.batch, s = b?.shoots.find((x) => x.id === b.pick);
    if (!b || !s) return null;
    if (b.taken[s.id]) { if (go) this.choose(b.taken[s.id]); return b.taken[s.id]; }
    const from = this.g.revs[b.from], kind = b.kind === 'vary' ? 'evolve' : b.kind;
    const label = b.kind === 'vary' ? WAYS.find((w) => w.id === s.way)!.name : b.title;
    const x = G.plant(this.g, { name: `${G.baseName(from.name)}・${b.kind === 'grow' ? DIRS.find((d) => d.id === s.way)?.name ?? label : label}`, parents: b.with && b.with !== b.from ? [b.from, b.with] : [b.from], op: { kind, name: label, engine: ENGINE, seed: s.seed, aim: s.aim, said: s.said, params: { way: s.way, idea: s.idea, ...(b.kind === 'vary' ? { size: SIZES.find((z) => z.id === this.size)!.name } : {}), ...(b.kind === 'grow' ? { bars: this.bars } : {}) } }, phrase: s.phrase, bpm: from.bpm, world: this.g.world, lead: from.lead, locks: Object.keys(this.locks).length ? this.locks : undefined, origin: from.origin }, go);
    this.commit(x.g);
    if (go) { this.batch = null; this.resync(); } else this.batch = { ...b, taken: { ...b.taken, [s.id]: x.id } };
    this.emit();
    return x.id;
  }

  // ── the hand ──
  /** While dragging: heard at once, not yet written. */
  feel(p: Phrase) { this.live = p; this.emit(); }
  hand(p: Phrase, what: string) {
    if (this.g.mode === 'gym' && this.gym) { const n = Gym.edited(this.gym, p, what); if (typeof n === 'string') { this.live = null; this.say(n, 'warn'); return; } this.commit({ ...this.g, gym: n as unknown as Record<string, unknown>, updated: Date.now() }); this.resync(); return; }
    const r = this.rev;
    if (!r) return;
    const z = this.zone?.rev === r.id ? this.zone : null;
    const g = G.editByHand(this.g, p, what);
    if (z && g.sel) this.zone = { ...z, rev: g.sel };
    this.commit(g);
    this.resync();
  }
  setGym(y: Gym.GymState | null, history = true) { if (!y) this.cands = null; this.commit({ ...this.g, gym: y as unknown as Record<string, unknown> | null, updated: Date.now() }, { history }); this.resync(); }
  /** What was made in a game becomes a real plant; the game stays open. */
  gymPlant(p: Phrase, y: Gym.GymState, name: string, stay: boolean) {
    const par = y.from && this.g.revs[y.from] ? [y.from] : [], w = G.worldOf(this.g);
    const g0 = !this.g.order.length && this.g.title === '新的花園' ? { ...this.g, title: name } : this.g;
    const x = G.plant(g0, { name: `${par.length ? G.baseName(this.g.revs[y.from!].name) : y.game === 'three' ? '三個音' : y.title}・${name}`, parents: par, op: { kind: 'gym', name, engine: ENGINE, params: { game: y.game, ...(y.dare ? { dare: y.dare } : {}) } }, phrase: { len: p.len, notes: withFreshIds(p.notes) }, bpm: y.bpm, world: g0.world, lead: y.lead, origin: par.length ? this.g.revs[y.from!].origin : undefined });
    this.stop(); this.cands = null; void w;
    this.commit(stay ? { ...x.g } : { ...x.g, mode: 'garden' });
    this.home = false; this.bed = 'vary'; this.emit();
    if (!stay) this.say('種好了，和它的來源連在一起');
  }
  /** 我自己接：empty bars after the phrase, the pen only works there. */
  extend(bars: number) {
    const r = this.rev; if (!r) return;
    const a = r.phrase.len, len = a + Math.round(bars * BAR);
    const id = this.child({ name: `${G.baseName(r.name)}・自己接`, parents: [r.id], op: { kind: 'hand', name: '自己接下一句', engine: 'hand', params: { bars } }, phrase: { len, notes: r.phrase.notes } });
    this.batch = null; this.zone = { rev: id, a, b: len }; this.note = null; this.resync(); this.emit();
  }
  tie(id: string) { const k = new Set(this.locks.keep ?? []); if (k.has(id)) k.delete(id); else k.add(id); this.locks = { ...this.locks, keep: k.size ? [...k] : undefined }; if (!k.size) delete this.locks.keep; this.emit(); }
  setLocks(l: Locks) { const o = Object.fromEntries(Object.entries(l).filter(([, v]) => v !== undefined && v !== false && v !== null)) as Locks; this.locks = o; this.emit(); }

  // ── world, tempo, voice ──
  setWorld(w: World) { this.commit(G.setWorld(this.g, w)); if (this.batch) this.batch = { ...this.batch }; this.resync(); this.emit(); }
  private tempoFrom: Garden | null = null;
  tempo(bpm: number, done = false) {
    const y = this.g.mode === 'gym' ? this.gym : null, r = this.rev;
    this.tempoFrom ??= this.g;
    if (y) this.g = { ...this.g, gym: { ...y, bpm } as unknown as Record<string, unknown> };
    else if (r) this.g = G.patchRev(this.g, r.id, { bpm });
    if (done) { this.past = [...this.past.slice(-199), this.tempoFrom]; this.future = []; this.tempoFrom = null; this.save(); }
    this.emit();
  }
  voice(timbre: string) { const y = this.g.mode === 'gym' ? this.gym : null, r = this.rev, l = G.leadOf(timbre, y?.lead.gain ?? r?.lead.gain ?? 0.8); if (!timbreById(timbre)) return; if (y) this.setGym({ ...y, lead: l }); else if (r) this.commit(G.patchRev(this.g, r.id, { lead: { ...l, name: r.lead.name } })); }

  // ── the band of phrases ──
  strip(clips: G.Clip[]) { this.commit({ ...this.g, strip: { ...this.g.strip, clips }, updated: Date.now() }); this.resync(); }
  addToStrip(r = this.rev) { if (!r) return; this.strip([...this.g.strip.clips, G.clipOf(r)]); }
  /** `bars`: how long the whole should be; a short phrase is first grown to a pair (its own first two parts), a long one keeps fewer parts. */
  layForm(form: FormId, bars?: number) {
    const r = this.rev; if (!r?.phrase.notes.length) return;
    this.form = form;
    let g = this.g;
    const lean = leanOf(this.world), n = bars ? (bars * BAR) / r.phrase.len : 4;
    const lay = (ph: Phrase, k: number): ReturnType<typeof journeyParts> => {
      const ps = journeyParts(ph, this.ground, lean, form, this.nextSeed());
      if (k === 4) return ps;
      if (k < 4) return k <= 1 ? ps.slice(0, 1) : [ps[0], { ...ps[3], phrase: grow(ph, this.ground, lean, { dir: 'done', bars: ph.len / BAR, seed: this.nextSeed(), count: 1 }).shoots.map((x) => slice(x.phrase, ph.len, x.phrase.len))[0] ?? ps[3].phrase }];
      const pair = join(ps[0].phrase, ps[1].phrase);
      return [ps[0], ps[1], ...lay({ len: pair.len, notes: withFreshIds(pair.notes) }, k / 2).slice(1)];
    };
    const clips = lay(r.phrase, n).map((p, i) => {
      if (i === 0 || p.phrase === r.phrase) return G.clipOf(r, p.name);
      const x = G.plant(g, { name: `${G.baseName(r.name)}・${p.name}`, parents: [r.id], op: { kind: 'grow', name: p.how, engine: ENGINE, params: { form, part: p.name } }, phrase: { len: p.phrase.len, notes: withFreshIds(p.phrase.notes) }, bpm: r.bpm, world: g.world, lead: r.lead, origin: r.origin }, false);
      g = x.g;
      return G.clipOf(g.revs[x.id], p.name);
    });
    this.playStrip = true;
    this.commit({ ...g, strip: { ...g.strip, clips }, updated: Date.now() });
    this.resync(); void this.play(0);
  }
  /** Freeze the band into one melody that can be edited, grown and sent on. */
  stripToRev(): string | null {
    const s = this.g.strip; if (!s.clips.some((c) => c.phrase.notes.length)) return null;
    const p = G.stripPhrase(s), par = [...new Set(s.clips.map((c) => c.rev).filter((x): x is string => !!x && !!this.g.revs[x]))], r = this.rev ?? this.g.revs[par[0]];
    const x = G.plant({ ...this.g, strips: [...this.g.strips, { ...s, at: Date.now() }] }, { name: `${G.baseName(r.name)}・${Math.round((p.len / BAR) * 100) / 100} 小節`, parents: par, op: { kind: 'strip', name: '排成一段', engine: ENGINE, params: { parts: s.clips.map((c) => c.name) } }, phrase: { len: p.len, notes: withFreshIds(p.notes) }, bpm: r.bpm, world: this.g.world, lead: r.lead, origin: r.origin });
    this.playStrip = false; this.batch = null;
    this.commit(x.g); this.resync();
    return x.id;
  }
  favour(id = this.g.sel) { if (!id) return; const r = this.g.revs[id]; this.commit(G.patchRev(this.g, id, { fav: r.fav ? null : Date.now() })); }
}
export const store = new Store();
if (typeof localStorage !== 'undefined') try { store.settings = { ...DEF, ...(JSON.parse(localStorage.getItem(SKEY) ?? '{}') as Partial<Settings>) }; } catch { /* defaults */ }
engine.onTransport = (s) => { store.playing = s.playing; store.emit(); };
engine.onStatus = (s) => { store.audio = s; store.emit(); };

export function useStore(): Store { const [, set] = useState(0); useEffect(() => store.subscribe(() => set((x) => x + 1)), []); return store; }
/** Where the music is now, in ticks (engine clock). */
export const now = () => (engine.playing ? engine.position() : store.cursor);
export const lastEnd = (ns: Leaf[]) => Math.max(0, ...ns.map(end));
export { BEAT, shifted };
