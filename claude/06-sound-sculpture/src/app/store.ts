/** The workshop's one memory: the sound on the wheel and its history, what is being compared, and what is heard. */
import { GENES } from '../model/genes';
import { levelGuess } from '../model/acoustics';
import { headroom, levelOf, match, matched, measured, safe, sameAs } from './level';
import { newId } from '@core/domain/ids';
import type { Project } from '@core/domain/types';
import { groundOf, suggestVoices, toProject, wrfHits } from '@kit/ground';
import { History } from '@kit/history';
import { child, db, type Instrument } from '@kit/instrument';
import type { Plan } from '@kit/play';
import { SONGS, useSounds } from '@kit/songs';
import type { Ground, Hit } from '@kit/types';
import { Base, Works, type CommonSettings } from '@kit/ui/base';
import { parseWild } from '@core/storage/wmf';
import type { WrfDoc } from '@core/storage/wrf';
import { skinOf, soundById, specimenById, SPECIMENS, withSkin } from '../library';
import { morph } from '../model/breed';
import { fresh, toLevel } from '../model/macros';
import { FORMAT, readProject, saveAs, updateCard, VERSION, writeProject } from '../model/project';
import type { Candidate, GeneId, SoundCard, SoundProject, Version } from '../model/types';
import { groundOfSong, homeId, homeOf, ME, phraseGround, placeIn, planFor, seatLane, type Ear, type Length, type One, type Placed, type Seat, type Touch } from './listen';

useSounds(soundById);
export type Mode = 'studio' | 'guide' | 'lab';
export type Tab = 'feel' | 'life' | 'harm' | 'filter' | 'alive' | 'fx' | 'layers';
/** Phone only: which sheet is under the wheel. Desktop shows shelf, panel and changes side by side. */
export type Sheet = 'shelf' | 'panel' | 'change';
export type Verb = 'evolve' | 'dice' | 'cross' | 'genes' | 'family';
export type Dlg = null | 'works' | 'out' | 'source' | 'save' | 'note' | 'band' | 'arrived' | 'pick';

export interface Idea extends Candidate { id: string; name: string }
/** A few sounds waiting to be compared. The sound on the wheel does not know about them. */
export interface Batch { how: string; items: Idea[]; again?: () => void; blind?: boolean; take?: (x: Idea) => void; /** Made from nothing: brought to the library's level by measuring. */ match?: boolean; /** Why there are fewer than usual. */ few?: string }
/** What undo walks through. */
export interface Doc { now: Instrument; other: Instrument | null; /** The sealed sound `now` was started from: what 原本 means. */ origin: Instrument; locks: GeneId[]; cast: Record<string, Instrument> }
/** A tune and the sound that suited it, kept together. */
export interface Pair { id: string; at: number; song: string; seat: Seat; inst: Instrument; cast: Record<string, Instrument>; work?: string }
interface Context { song: string | null; work?: string; seat: SoundProject['context']['seat']; place: Seat; gain: number; drums: number; rhythm?: { title: string; doc: WrfDoc } }
export interface Work extends SoundProject { origin?: Instrument; cast?: Record<string, Instrument>; pairs?: Pair[] }
interface Settings extends CommonSettings { mode: Mode; tab: Tab; ear: Ear; loop: boolean; match: boolean; favs: string[]; keys: boolean; one: { len: Length; touch: Touch }; verb: Verb | null; recent: string[]; lab: string; route: 'tune' | 'invent' | 'lost' | null; step: number }

export const FIRST = 'snd-ensemble';
const PREVIEW = 700;

export class Store extends Base<Settings> {
  readonly works = new Works<Work>('wild-composer-claude-06', ['instruments']);
  id = newId('snd'); hist: History<Doc>; versions: Version[] = []; pairs: Pair[] = []; cards: SoundCard[] = [];
  ctx: Context = { song: null, seat: 'melody', place: 'melody', gain: 1, drums: 1 };
  /** Listening: only my part, and players that are switched off. */ solo = false; mute: string[] = [];
  batch: Batch | null = null; cur: string | null = null; /** Holding 原本. */ was = false;
  /** Listening without one part of the sound: its effects, its filter, or all layers but one. The sound itself does not change. */ peek: 'fx' | 'filter' | { layer: string } | null = null;
  /** Two parents on the wheel at once, `x` of the way from one to the other. null = not morphing. */ cross: { b: Instrument; x: number | null } | null = null;
  /** A sound heard for a moment without touching the wheel (blind tests, experiments). */ guest: Instrument | null = null;
  layer: string | null = null; from = 48; sheet: Sheet = 'panel'; dlg: Dlg = null; picking: { title: string; take: (i: Instrument) => void; back?: Dlg } | null = null;
 /** Blind listening: nothing on screen may give the name away. */ secret = false;
  /** The card whose note is open. */ noting: string | null = null;
  arrived: { title: string; tool: string; project?: Project; back?: Record<string, unknown> } | null = null; /** Where the tune came from, so the result can go back. */ home: Store['arrived'] = null;
  /** A plan that replaces the usual listening (a parallel world, a pair of rounds…). */ special: (() => Plan) | null = null;
  seed = 1; ready = false; touched = false;

  constructor() {
    super('wild-composer-claude-06:settings', { volume: 0.8, muted: false, mode: 'studio', tab: 'feel', ear: 'phrase', loop: true, match: true, favs: [], keys: true, one: { len: 'mid', touch: 'mid' }, verb: null, recent: [], lab: 'worlds', route: null, step: 0 });
    const i = soundById(FIRST) ?? SPECIMENS[0].inst; this.hist = new History<Doc>({ now: i, other: null, origin: i, locks: [], cast: {} }); this.aimKeys();
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.letGo(); void this.works.flush(); } }); addEventListener('blur', () => this.letGo()); addEventListener('pagehide', () => void this.works.flush());
  }
  get doc() { return this.hist.now; } get now() { return this.doc.now; }
  get idea(): Idea | null { return this.batch?.items.find((x) => x.id === this.cur) ?? null; }
  /** The sound that keys, phrases and songs use at this moment. */
  get heard(): Instrument { const i = this.guest ?? this.idea?.inst ?? (this.was ? this.doc.origin : this.now); return this.peek ? this.without(i) : i; }
  private less: { i: Instrument; k: unknown; out: Instrument } | null = null;
  private without(i: Instrument): Instrument { const k = this.peek; if (!k) return i; if (this.less?.i === i && this.less.k === k) return this.less.out; const id = this.layerId0(i), out: Instrument = k === 'fx' ? { ...i, fx: i.fx.map((f) => ({ ...f, on: false })) } : { ...i, layers: i.layers.map((l) => (k === 'filter' ? (l.id === id && l.recipe.filter ? { ...l, recipe: (({ filter: _f, filterLfo: _l, ...r }) => r)(l.recipe) } : l) : { ...l, on: l.id === k.layer })) }; this.less = { i, k, out }; return out; }
  setPeek(k: Store['peek']) { this.peek = k; this.follow(); this.emit(); }
  get playing() { return this.band.playing; }
  get edited() { return this.now !== this.doc.origin && this.now.id !== this.doc.origin.id; }
  private layerId0(i: Instrument) { const ls = i.layers; return (ls.find((l) => l.id === this.layer) ?? ls.find((l) => l.on) ?? ls[0]).id; }
  get layerId(): string { return this.layerId0(this.guest ?? this.idea?.inst ?? (this.was ? this.doc.origin : this.now)); }
  show(dlg: Dlg) { this.dlg = dlg; this.emit(); }

  // ── changing the sound ──
  /** Library sounds, kept versions and cards never change: the first touch makes a new sound that remembers them. */
  sealed(i: Instrument) { return !!specimenById(i.id) || this.doc.other?.id === i.id || this.versions.some((v) => v.inst.id === i.id) || this.cards.some((c) => c.inst.id === i.id || c.versions.some((v) => v.inst.id === i.id)); }
  private open(i: Instrument, how: string): Instrument { const x = withSkin(child(i, how, { name: /改$/.test(i.name) ? i.name : `${i.name} 改`.slice(0, 60) }), skinOf(i)); return x; }
  /** One change by hand. `drag` may come many times; `done` (or a single `once`) closes the undo step. */
  edit(label: string, make: (i: Instrument) => Instrument, phase: 'once' | 'drag' | 'done' = 'once') {
    this.batch = null; this.cur = null; this.guest = null; this.was = false; this.cross = null; if (this.peek === 'fx' || this.peek === 'filter') this.peek = null;
    if (phase === 'drag') this.hist.hold(label); const d = this.doc, seal = this.sealed(d.now), base = seal ? this.open(d.now, '手塑') : d.now, next = this.guard(d.origin, make(base));
    if (seal) this.remember(d.now); this.hist.set({ ...d, now: next, origin: seal ? d.now : d.origin }, label); if (phase !== 'drag') this.hist.drop(); this.saveSoon(); this.follow(); this.emit();
  }
  /** Safety: a change by hand may make a sound louder, but not suddenly much louder. */
  private guard(of: Instrument, x: Instrument): Instrument { if (x === of) return x; const over = levelGuess(x) - levelGuess(of) - 4; return over > 0.2 ? { ...x, trim: Math.round((x.trim - over) * 10) / 10 } : x; }
  /** Put a sound on the wheel. What was there stays in the family. */
  put(i: Instrument, label = `換成${i.name}`, o: { origin?: Instrument; sing?: boolean } = {}) {
    this.batch = null; this.cur = null; this.guest = null; this.was = false; this.peek = null; this.cross = null; this.layer = null; if (i === this.now) { if (o.sing !== false) this.sing(); return; }
    this.remember(this.now); this.hist.set({ ...this.doc, now: i, origin: o.origin ?? i }, label); this.aimKeys(); this.setting({ recent: [i.id, ...this.settings.recent.filter((x) => x !== i.id)].slice(0, 12) }); this.saveSoon(); this.follow(true); if (o.sing !== false && !this.playing) this.sing(); this.emit();
  }
  /** Both hands: what is on the wheel and what waits beside it change places. */
  swap() { const d = this.doc; if (!d.other) return; this.batch = null; this.cur = null; this.remember(d.now); const o = this.versions.find((v) => v.inst.id === d.other!.id && v.inst.lineage) ? this.parentOf(d.other) ?? d.other : d.other; this.hist.set({ ...d, now: d.other, other: d.now, origin: o }, '左右手對調'); this.layer = null; this.saveSoon(); this.follow(true); if (!this.playing) this.sing(); this.emit(); }
  hold(i: Instrument | null) { this.remember(this.now); this.hist.set({ ...this.doc, other: i }, i ? `另一手拿${i.name}` : '另一手放下'); this.saveSoon(); this.emit(); }
  /** Any sound this workshop knows, by id. */
  find(id: string): Instrument | null { return this.now.id === id ? this.now : this.doc.other?.id === id ? this.doc.other : soundById(id) ?? [...this.versions].reverse().find((v) => v.inst.id === id)?.inst ?? this.cards.find((c) => c.inst.id === id)?.inst ?? null; }
  /** What is said about a sound is only said while it is true: the words of the library do not follow it into its children. */
  get about(): string { if (this.secret) return ''; if (this.idea) return ''; const i = this.heard, p = this.parentOf(i); return p && p.feel === i.feel ? '' : i.feel; }
  /** The first ancestor we still know. */
  rootOf(i: Instrument): Instrument { let r = i; for (let k = 0; k < 400; k++) { const p = this.parentOf(r); if (!p || p.id === r.id) break; r = p; } return r; }
  private led: Instrument | null = null;
  /** Whose notes are played. While something plays it stays: any other sound picked up meanwhile plays the very same notes. */
  get lead(): Instrument { return (this.playing ? this.led : null) ?? this.rootOf(this.doc.now); }
  get basePitch() { return homeOf(this.lead); }
  private start0() { this.led = this.rootOf(this.doc.now); }
  parentOf(i: Instrument): Instrument | null { const p = i.lineage?.parents[0]; return p ? this.find(p.id) : null; }
  /** Keep a sound in the family, once per state. Library sounds are always there anyway. */
  remember(i: Instrument, name = i.name) { if (specimenById(i.id)) return; const k = this.versions.findIndex((v) => v.inst.id === i.id); if (k >= 0) { if (this.versions[k].inst !== i) this.versions = this.versions.map((v, n) => (n === k ? { ...v, name, inst: i } : v)); return; } this.versions = [...this.versions, { id: newId('v'), name, at: Date.now(), inst: i }].slice(-240); }
  /** Keep this very state under a name; work goes on in a new copy. */
  mark(name: string) { const i = { ...this.now, name }; this.remember(i, name); this.hist.set({ ...this.doc, now: i }, '另存版本'); this.saveSoon(); this.say('留住這個版本了，接著改不會動到它'); }
  rename(name: string) { if (name === this.now.name) return; if (this.sealed(this.now) && !this.cards.some((c) => c.inst.id === this.now.id)) this.edit('改名', (i) => ({ ...i, name })); else { this.hist.set({ ...this.doc, now: { ...this.now, name } }, '改名'); this.saveSoon(); this.emit(); } }
  lock(g: GeneId) { this.none = null; const l = this.doc.locks; this.hist.set({ ...this.doc, locks: l.includes(g) ? l.filter((x) => x !== g) : [...l, g] }, l.includes(g) ? '解開' : '鎖住'); this.saveSoon(); this.emit(); }
  undo() { this.time(this.hist.undo(), '復原'); } redo() { this.time(this.hist.redo(), '重做'); }
  private time(l: string | null, what: string) { if (l === null) return; this.batch = null; this.cur = null; this.guest = null; this.was = false; this.saveSoon(); this.follow(true); this.say(`${what}：${l}`); }

  // ── candidates ──
  offer(how: string, make: () => Array<Candidate & { name?: string }>, o: { blind?: boolean; none?: string; take?: Batch['take']; match?: boolean; /** How many there usually are. */ want?: number } = {}) {
    const go = () => { const cs = make(), l = this.doc.locks, held = l.length ? `鎖住了${l.map((g) => GENES.find((x) => x.id === g)!.name).join('、')}，` : ''; this.none = null; this.seed = (this.seed * 48271 + 11) % 2147483647; if (!cs.length) { this.batch = null; this.cur = null; this.none = o.none ?? (held ? `${held}這個方向沒有別的可以改了。解開一個再試試` : '這個聲音往這個方向已經沒有東西可以改了，換一個方向試試'); if (this.settings.mode !== 'studio') this.say(this.none, 'warn'); else this.emit(); this.follow(true); return; } this.batch = { how, blind: o.blind, take: o.take, match: o.match, few: o.want && cs.length < o.want ? `${held}這個方向只長得出 ${cs.length} 個不一樣的。` : undefined, again: go, items: cs.map((c, k) => ({ ...c, id: `${this.seed}-${k}`, name: c.name ?? short(c.why) })) }; this.hear(this.batch.items[0].id); const ids = this.batch.items.map((x) => x.id); void this.tune(ids).then(() => (o.match ? this.tune(ids, true) : undefined)); }; this.guest = null; this.was = false; go();
  }
  /** Why the last wish brought nothing. */ none: string | null = null;
  /** Measures wishes one after another, lowers the ones that would be too loud, and puts them back in place. `full`: also their loudness, for sounds made from nothing. */
  private async tune(ids: string[], full = false) { for (const id of ids) { const x = this.batch?.items.find((y) => y.id === id); if (!x || (full ? matched(x.inst) : measured(x.inst))) continue; const inst = await (full ? match(x.inst) : safe(x.inst)); this.even.delete(x.inst); if (inst !== x.inst && this.batch?.items.some((y) => y.id === id)) { this.batch = { ...this.batch, items: this.batch.items.map((y) => (y.id === id ? { ...y, inst } : y)) }; this.emit(); } } }
  /** A sound that was taken before it was measured is brought to its level afterwards; what has been changed on it meanwhile stays. */
  private async level1(i: Instrument, full: boolean) { if (full ? matched(i) : measured(i)) return; const z = await (full ? match(i) : safe(i)), d = z.trim - i.trim, n = this.doc.now; if (!d || n.id !== i.id) return; const k = n === i ? z : { ...n, trim: Math.round((n.trim + d) * 10) / 10 }; this.hist.now = { ...this.doc, now: k }; this.remember(k); this.saveSoon(); this.follow(); this.emit(); }
  hear(id: string | null) {
    this.cur = id; this.guest = null; this.was = false; this.layer = null; const go = () => { this.follow(true); if (!this.playing) this.sing(); this.emit(); }, x = this.idea;
    if (!x || measured(x.inst)) go(); else { this.emit(); void this.tune([x.id]).then(() => { if (this.cur === id) go(); }); }
  }
  /** The wish becomes the sound on the wheel, as a new child. Its parent stays in the family. */
  take(y: Idea) {
    const b = this.batch, x = b?.items.find((z) => z.id === y.id) ?? y; if (b) void Promise.resolve().then(() => this.level1(this.doc.now, !!b.match));
    if (b?.take) { b.take(x); return; } const p = this.now; this.batch = null; this.cur = null; this.remember(p); const i = specimenById(x.inst.id) || x.inst.name !== p.name ? x.inst : sameAs(x.inst, { ...x.inst, name: nextName(p.name) }); this.remember(i); this.hist.set({ ...this.doc, now: i, origin: p }, b?.how ?? '採用'); this.saveSoon(); this.follow(true); this.say(`換成新的了，${p.name}還在家譜裡`, 'info', { label: '復原', run: () => this.undo() }); }
  pass(x: Idea) { const b = this.batch; if (!b) return; const items = b.items.filter((y) => y.id !== x.id); if (!items.length) { this.close(); return; } this.batch = { ...b, items }; this.hear(items[0].id); }
  close() { this.none = null; this.batch = null; this.cur = null; this.follow(true); this.emit(); }

  /** Walk between two sounds. x null: only choosing. */
  morphTo(b: Instrument | null, x: number | null = null) { this.batch = null; this.cur = null; this.was = false; this.peek = null; if (!b) { this.cross = null; this.guest = null; this.follow(true); this.emit(); return; } this.cross = { b, x }; this.guest = x === null ? null : morph(this.now, b, x).inst; this.follow(x === null); this.emit(); }
  takeMorph() { const c = this.cross; if (!c || c.x === null) return; const m = morph(this.now, c.b, c.x); this.cross = null; this.guest = null; const p = this.now; this.remember(p); this.remember(m.inst); this.hist.set({ ...this.doc, now: m.inst, origin: p }, '變形'); this.saveSoon(); this.follow(true); this.say(`${p.name}和${c.b.name}之間，${Math.round(c.x * 100)}% 的地方`, 'info', { label: '復原', run: () => this.undo() }); void this.level1(m.inst, false); }

  // ── listening ──
  private get level() { return levelOf(this.now); }
  private even = new WeakMap<Instrument, { at: number; i: Instrument }>();
  /** For fair comparison: other sounds are brought to the level of the one on the wheel. Only for listening; nothing is written. */
  fair(i: Instrument): Instrument { if (!this.settings.match || i === this.now) return i; const at = this.level, had = this.even.get(i); if (had && Math.abs(had.at - at) < 0.05) return had.i; const off = at - levelOf(i), x = Math.abs(off) < 0.3 ? i : measured(i) ? { ...i, trim: i.trim + Math.min(off, headroom(i)) } : toLevel(i, at); this.even.set(i, { at, i: x }); return x; }
  get voice() { return this.fair(this.heard); }
  /** The piece of music for 在歌裡, and the tune for 樂句. */
  get ground(): Ground | null {
    const c = this.ctx, k = `${c.song ?? ''}|${c.work?.length ?? 0}|${c.rhythm?.doc.id ?? ''}`; if (this.memo.k === k) return this.memo.g;
    let g: Ground | null = null; if (c.work) { const r = parseWild(c.work); if (r.ok && r.project) g = groundOf(r.project, suggestVoices(r.project), { kind: 'file', src: c.work }); } else if (c.song) g = groundOfSong(c.song); if (g && c.rhythm) g = { ...g, drums: wrfHits(c.rhythm.doc, g.len) as Hit[] }; this.memo = { k, g }; return g;
  }
  private memo: { k: string; g: Ground | null } = { k: '-', g: null };
  placed(i = this.voice, seat = this.ctx.place, g = this.ground): Placed | null { return g ? placeIn(g, seat, i, this.doc.cast, this.ctx.gain) : null; }
  get one(): One { return { pitch: null, ...this.settings.one }; }
  plan(): Plan { return this.special?.() ?? planFor(this.voice, this.settings.ear, this.one, this.ctx.work ? this.ground : this.ctx.song && this.settings.ear === 'phrase' ? this.ground : null, this.placed(), { solo: this.solo, mute: this.mute, drums: this.ctx.drums }, this.lead); }
  /** What would be heard with another way of listening: the files taken away hold exactly these notes. */
  planAs(ear: Ear, one = this.one, i = this.now): Plan { return planFor(i, ear, one, this.ctx.work ? this.ground : this.ctx.song && ear === 'phrase' ? this.ground : null, this.placed(i), { solo: false, mute: this.mute, drums: this.ctx.drums }, this.lead); }
  /** A song's opening, played by the sound on the wheel in the tune's seat. */
  plan0(g: Ground): Plan { return planFor(this.voice, 'song', this.one, null, placeIn(g, 'melody', this.voice), { solo: false, mute: [], drums: 1 }); }
  /** Play once from the start. */
  sing() { this.start0(); void this.band.play(() => this.plan(), 0, null); }
  toggle() { if (this.playing) { this.quiet(); this.band.stop(); return; } this.start0(); const p = this.plan(); void this.band.play(() => this.plan(), 0, this.settings.loop ? [0, p.len] : null); }
  loop() { this.setting({ loop: !this.settings.loop }); if (this.playing) this.band.setLoop(this.settings.loop ? [0, this.plan().len] : null); }
  ear(e: Ear) { this.special = null; if (e === 'song' && !this.ground) this.ctx = { ...this.ctx, song: SONGS[2].id }; this.setting({ ear: e }); this.again(); }
  /** Change the way of listening without starting anything that was not already sounding. */
  earTo(e: Ear) { if (this.settings.ear === e) return; this.setting({ ear: e }); if (this.playing) this.again(); }
  /** Another passage, same transport: start it if something should be heard. */
  again() { const on = this.playing; if (on) this.start0(); if (on) void this.band.play(() => this.plan(), 0, this.settings.loop ? [0, this.plan().len] : null); else this.sing(); this.emit(); }
  mix(x: { solo?: boolean; mute?: string[] }) { Object.assign(this, x); this.band.refresh(); this.emit(); }
  context(x: Partial<Context>) { const was = this.ground; this.ctx = { ...this.ctx, ...x }; if (['melody', 'harmony', 'bass', 'answer'].includes(this.ctx.place)) this.ctx.seat = this.ctx.place as Context['seat']; const g = this.ground; if (g && !seatLane(g, this.ctx.place)) this.ctx = { ...this.ctx, place: 'melody' }; if (g !== was) { this.mute = []; this.hist.now = { ...this.doc, cast: {} }; } this.saveSoon(); if (this.playing) (g === was ? this.band.refresh() : this.again()); this.emit(); }
  cast(lane: string, i: Instrument | null) { const c = { ...this.doc.cast }; if (i) c[lane] = i; else delete c[lane]; this.hist.set({ ...this.doc, cast: c }, i ? `換上${i.name}` : '換回來'); this.saveSoon(); this.band.refresh(); this.emit(); }
  panic() { this.quiet(); this.held.clear(); this.band.panic(); this.say('全部停了'); }

  // the hand: keys stay down while the sound changes under them
  private held = new Set<number>(); private last = 0; private wait: ReturnType<typeof setTimeout> | undefined; private tail: ReturnType<typeof setTimeout> | undefined; private ghost: number | null = null;
  press = (p: number, v: number) => { this.dropGhost(); this.held.add(p); this.band.press(this.voice, p, v); this.emit(); };
  release = (p: number) => { this.held.delete(p); this.band.release(p); this.emit(); };
  letGo() { this.dropGhost(); this.held.clear(); this.band.handOff(); this.emit(); }
  get down() { return this.held; }
  /** Forget a preview that has not sounded yet: after a stop nothing may start by itself. */
  private quiet() { clearTimeout(this.wait); this.wait = undefined; this.dropGhost(); }
  private dropGhost() { clearTimeout(this.tail); if (this.ghost !== null) { this.band.release(this.ghost); this.ghost = null; } }
  /** The sound changed. Whatever is sounding becomes the new sound; if nothing is, one note shows what changed. */
  follow(quiet = false) {
    const go = () => {
      this.wait = undefined; this.last = performance.now(); const i = this.voice; if (this.playing) this.band.refresh();
      if (this.held.size) { this.band.reshape(i); return; } if (quiet) { this.dropGhost(); return; } if (this.playing || !this.band.awake) return;
      const p = this.basePitch, lasts = i.layers.some((l) => l.on && l.recipe.env.s > 0.05); clearTimeout(this.tail);
      if (!lasts) { void this.band.tap(i, p, 0.5); this.last += 230; return; }
      if (this.ghost === null) { this.ghost = p; this.band.press(i, p, 0.7); } else this.band.reshape(i); this.tail = setTimeout(() => this.dropGhost(), PREVIEW + Math.min(1500, 1000 * Math.max(...i.layers.map((l) => (l.on ? l.recipe.env.a : 0)))));
    };
    const due = this.last + 95 - performance.now(); if (due <= 0) { clearTimeout(this.wait); go(); } else this.wait ??= setTimeout(go, due);
  }
  aimKeys() { const c = homeOf(this.rootOf(this.now)); this.from = Math.max(12, Math.min(84, Math.floor((c - 5) / 12) * 12)); }
  /** Notes for the wheel, on the audio clock. */
  notes = () => { const t = this.band.now, g = this.ground, id = g ? seatLane(g, this.ctx.place)?.id : null; return this.band.sounding().filter((x) => x.lane === 'hand' || x.lane.split('~')[0] === ME || x.lane === id).map((x) => { const off = x.off !== null && x.off <= t; return { age: t - x.on, held: !off, released: off ? t - x.off! : 0 }; }); };
  meter = () => Math.max(this.band.meter(ME), this.band.meter('hand'));
  /** Hear a sound without putting it on the wheel. null = back to the one that is there. */
  listen(i: Instrument | null, sing = true) { this.batch = null; this.cur = null; this.cross = null; this.peek = null; this.was = false; this.guest = i; this.layer = null; this.follow(true); if (sing && !this.playing) this.sing(); this.emit(); }
  /** One tune, several sounds, one after another: not a note of it changes. */
  relay(is: Instrument[]) { const g = this.ctx.work ? this.ground?.melody?.notes ?? null : null, base = planFor(is[0], 'phrase', this.one, null, null, { solo: false, mute: [], drums: 1 }), ns = g ?? base.lanes[0].notes, len = g ? this.ground!.len : base.len; this.batch = null; this.special = () => ({ ...base, len: len * is.length, lanes: is.map((i, k) => ({ ...base.lanes[0], id: k ? `${ME}~${k}` : ME, inst: this.fair(i), notes: ns.map((n) => ({ ...n, id: `${n.id}~${k}`, t: n.t + k * len })) })) }); this.guest = is[0]; void this.band.play(() => this.plan(), 0, null); const id = setInterval(() => { if (!this.playing || !this.special) { clearInterval(id); this.special = null; this.guest = null; this.emit(); return; } const k = Math.min(is.length - 1, Math.floor(this.band.position() / len)); if (this.guest !== is[k]) { this.guest = is[k]; this.emit(); } }, 60); this.emit(); }
  endRelay() { if (!this.special) return; this.special = null; this.guest = null; this.band.stop(); this.emit(); }

  // ── keeping ──
  /** The music here played by this sound, as an ordinary work: the piece when there is one, otherwise the short phrase. */
  wmf(title = this.now.name) { const pl = this.ctx.work || this.settings.ear === 'song' ? this.placed(this.now) : null; if (pl) { const at = homeId(pl.ground, pl.seat); return toProject(pl.ground, pl.lanes.map((l) => (l.id === ME && !pl.made ? { ...l, id: at } : l)), { title: `${pl.ground.title}・${title}`.slice(0, 80), id: this.id }); } const g = phraseGround(this.now, title, this.lead); return toProject(g, [g.melody!], { title, id: this.id }); }
  snapshot(cards = false): Work { const d = this.doc, c = this.ctx; return { format: FORMAT, version: VERSION, id: this.id, title: d.now.name, updatedAt: Date.now(), now: d.now, other: d.other, origin: d.origin, locks: d.locks, cast: d.cast, versions: this.versions, pairs: this.pairs, cards: cards ? this.cards : [], context: c as SoundProject['context'] }; }
  saveSoon() { this.touched = true; this.works.later(() => ({ p: this.snapshot(), wmf: this.wmf().project }), (s, e) => { this.saved = s; if (s === 'error') this.say(why(e), 'error', { label: '帶走', run: () => this.show('out') }); this.emit(); }); if (this.settings.last !== this.id) this.setting({ last: this.id }); }
  /** Opens a project. The shelf of kept instruments belongs to this device and is not replaced. */
  load(w: Work) {
    this.band.stop(); const g = w.context as Partial<Context>; this.id = w.id; this.hist.reset({ now: w.now, other: w.other, origin: w.origin ?? w.now, locks: w.locks, cast: w.cast ?? {} }); this.versions = w.versions; this.pairs = w.pairs ?? [];
    this.ctx = { song: g.song ?? null, ...(g.work ? { work: g.work } : {}), ...(g.rhythm ? { rhythm: g.rhythm } : {}), seat: g.seat ?? 'melody', place: g.place ?? g.seat ?? 'melody', gain: g.gain ?? 1, drums: g.drums ?? 1 };
    this.batch = null; this.cur = null; this.guest = null; this.peek = null; this.cross = null; this.layer = null; this.solo = false; this.mute = []; this.special = null; this.home = null; this.aimKeys(); this.saved = 'none'; this.emit();
  }
  async start() {
    try { this.cards = (await this.works.shelf.all<SoundCard>('instruments')).sort((a, b) => b.updatedAt - a.updatedAt); } catch { this.say('這個瀏覽器不能存檔，做好的聲音請用「帶走」留下', 'warn'); }
    if (this.settings.last) try { const w = await this.works.load(this.settings.last); if (w) { const r = readProject(w); if (r.ok) { this.load(r.project); this.touched = true; } } } catch { /* a fresh wheel is fine */ } this.ready = true; this.emit();
  }
  /** A new project on an empty bench; the old one is already on the device. */
  async fresh(i: Instrument = soundById(FIRST)!) { await this.works.flush(); this.load({ ...this.snapshot(), id: newId('snd'), now: i, other: null, origin: i, locks: [], cast: {}, versions: [], pairs: [], context: { song: null, seat: 'melody' } }); this.setting({ last: undefined }); }

  /** The kept instrument this sound came from by hand, if any. */
  get source(): SoundCard | null { const p = this.doc.origin.id; return this.cards.find((c) => c.inst.id === this.now.id) ?? this.cards.find((c) => c.inst.id === p && this.now.lineage?.how === '手塑') ?? null; }
  private async writeCard(c: SoundCard) { try { await this.works.shelf.put('instruments', c); } catch (e) { this.say(why(e as Error), 'error', { label: '帶走', run: () => this.show('out') }); throw e; } }
  /** Keep on the private shelf: as its own instrument, or as the next state of one that is already there. */
  async keep(o: { name: string; folder?: string; note?: string; key?: string }): Promise<SoundCard | null> {
    const p = { ...this.snapshot(true), now: { ...this.now, name: o.name, ...(o.note !== undefined ? { note: o.note } : {}) } }, q = o.key ? updateCard(p, o.key, p.now) : saveAs(p, o.name, { folder: o.folder, note: o.note }), c = q.cards.find((x) => (o.key ? x.key === o.key : !this.cards.some((y) => y.key === x.key)))!, card: SoundCard = { ...c, folder: o.folder ?? c.folder, note: o.note ?? c.note };
    try { await this.writeCard(card); } catch { return null; } this.cards = [card, ...this.cards.filter((x) => x.key !== card.key)]; this.remember(this.now); this.hist.set({ ...this.doc, now: card.inst, origin: card.inst }, '收藏'); this.saveSoon(); this.say(`「${card.inst.name}」放上你的架子了`); return card;
  }
  async card(key: string, x: Partial<Pick<SoundCard, 'fav' | 'folder' | 'note'>> & { name?: string }) { const c = this.cards.find((y) => y.key === key); if (!c) return; const { name, ...r } = x, n = { ...c, ...r, inst: { ...c.inst, ...(name ? { name } : {}), ...(x.note !== undefined ? { note: x.note } : {}) } }; this.cards = this.cards.map((y) => (y === c ? n : y)); this.emit(); try { await this.writeCard(n); } catch { /* said */ } }
  async drop(key: string) { const c = this.cards.find((y) => y.key === key); if (!c) return; try { await this.works.shelf.del('instruments', key); } catch (e) { this.say(why(e as Error), 'error'); return; } this.remember(c.inst); this.cards = this.cards.filter((y) => y !== c); this.saveSoon(); this.say(`拿下「${c.inst.name}」了`, 'info', { label: '放回去', run: () => { this.cards = [c, ...this.cards]; void this.writeCard(c).catch(() => undefined); this.emit(); } }); }
  fav(id: string) { const f = this.settings.favs; this.setting({ favs: f.includes(id) ? f.filter((x) => x !== id) : [id, ...f] }); }
  pair() { const g = this.ground; if (!g) return; this.pairs = [{ id: newId('pair'), at: Date.now(), song: g.title, seat: this.ctx.place, inst: this.heard, cast: this.doc.cast, work: this.ctx.work ?? this.ctx.song ?? undefined }, ...this.pairs].slice(0, 60); this.remember(this.heard); this.saveSoon(); this.say(`記住了：${g.title}配${this.heard.name}`); }
  openPair(p: Pair) { const own = p.work?.startsWith('{'); this.ctx = { ...this.ctx, song: own ? null : p.work ?? null, work: own ? p.work : undefined, place: p.seat }; this.put(p.inst, `換成${p.inst.name}`, { sing: false }); this.hist.now = { ...this.doc, cast: p.cast }; this.setting({ ear: 'song' }); this.again(); }

  /** A work from another tool as the music here. Its notes are never changed. */
  music(p: Project, text: string, o: { place?: Seat } = {}) { const g = groundOf(p); this.ctx = { ...this.ctx, song: null, work: text, place: 'melody' }; this.memo.k = '-'; const place = [o.place, 'melody', 'harmony', 'bass'].find((s) => s && seatLane(g, s as Seat)) as Seat | undefined; if (!place) { this.ctx = { ...this.ctx, work: undefined }; this.say('這份作品裡沒有音符', 'warn'); return; } this.ctx.place = place; this.mute = []; this.setting({ ear: g.backing.length || g.bass || g.drums.length ? 'song' : 'phrase' }); this.saveSoon(); this.again(); }
  projectText() { return writeProject(this.snapshot(true)); }
}
const why = (e?: Error) => (/quota|空間|space/i.test(String(e?.message)) ? '這台裝置的空間不夠，沒有存成功。先帶走一份檔案比較安全' : '沒有存成功，先帶走一份檔案比較安全');
/** First clause of a sentence, for a label. */
export const short = (s: string) => { const x = s.replace(/^從「[^」]*」出發：/, '').split(/[，：。；]/)[0]; return x.length > 12 ? `${x.slice(0, 11)}…` : x; };
const nextName = (n: string) => { const m = /^(.*?) (\d+)$/.exec(n); return m ? `${m[1]} ${Number(m[2]) + 1}` : `${n} 2`; };
export { db, fresh };
export const store = new Store();
