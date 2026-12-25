/** The workshop's one memory: the work and its history, what is being compared, and what is heard. */
import { newId } from '@core/domain/ids';
import { History } from '@kit/history';
import { inKey, spoken } from './names';
import { songGround, SONGS, useSounds } from '@kit/songs';
import type { Instrument } from '@kit/instrument';
import { noteId } from '@kit/ground';
import type { Art, Ground, Note } from '@kit/types';
import { BAR, BEAT } from '@kit/theory';
import { Base, Works, type CommonSettings } from '@kit/ui/base';
import { soundById } from '@sound/library';
import { applyGravity, gravityOf } from '../model/gravity';
import { LEVEL } from '../model/core';
import { togetherness } from '../model/lock';
import { magnetize } from '../model/magnet';
import { inversions, readLine } from '../model/read';
import { branch } from '../model/breed';
import { pathToNext } from '../model/walk';
import type { Gravity, Magnet, Range } from '../model/types';
import { copy as copyNotes, erase, plainSnap, type Snap } from '../ui/loom/gesture';
import type { Show, View } from '../ui/loom/layout';
import type { Tool } from '../ui/Loom';
import { another } from './makers';
import { ask, barsText, BASS, guard, newWork, planOf, projectOf, splice, whole, within, type Hearing, type Idea, type Part, type Scene, type Who, type Work } from './work';

useSounds(soundById);
export type Mode = 'studio' | 'guide' | 'lab';
export type Tab = 'ways' | 'drums' | 'players' | 'cells' | 'feel' | 'change' | 'note';
export type LabId = 'parallel' | 'players' | 'drums' | 'melody' | 'family' | 'play';
/** A handful of ideas for one stretch, waiting to be compared. The work does not know about them. */
export interface Batch { key: string; items: Idea[]; range: Range; by?: string; /** How the choice is written into the family. */ how: string; blind?: boolean; again?: () => void; note?: string; /** How many were found, when that was fewer than three: the screen says why. */ few?: number }
interface Settings extends CommonSettings { mode: Mode; tab: Tab; view: View; show: Show; loop: boolean }
export const LAPTOP = typeof matchMedia === 'function' && matchMedia('(max-width: 760px)').matches ? 2 : 4;

class Store extends Base<Settings> {
  hist: History<Work>; readonly works = new Works<Work>('wild-composer-claude-07');
  batch: Batch | null = null; cur: string | null = null; seed = 1;
  /** The line while a weight is being pulled. */
  draft: { line: Note[]; base: Note[]; gravity: Gravity } | null = null;
  tool: Tool = 'hand'; range: Range | null = null; sel: string[] = []; bars = LAPTOP; before: Tab = 'ways';
  hear: Hearing = { who: 'mine', scene: 'full', mute: [], solo: [], levels: { drums: 1, harmony: 1, melody: 1, bass: 1 } };
  dlg: 'source' | 'works' | 'out' | 'voices' | 'mixer' | 'look' | 'sound' | null = null;
  lab: LabId = 'parallel'; toy = 'gate';
  /** Where the companion is: which journey, and how far. */
  guide: { route: 'song' | 'groove' | 'tune' | 'hero'; at: number } | null = null;
  /** Two places on the loom for a path, and which one the next tap sets. */
  aim: { from: { t: number; p: number } | null; to: { t: number; p: number } | null; next: 'from' | 'to' } | null = null;
  /** What the pull did to the last note, in words. */
  whisper = ''; /** Nothing is written to the device until something was made here. */ private touched = false;
  /** A short song the experiment is about, heard instead of the whole work. */
  stretch: Range | null = null;

  constructor() {
    super('wild-composer-claude-07:settings', { volume: 0.8, muted: false, mode: 'studio', tab: 'ways', view: 'pitch', show: { chords: true, drums: true, melody: true, backing: false }, loop: true });
    if (this.settings.tab === 'note') this.settings.tab = 'ways'; this.hist = new History(fromSong(SONGS[0].id));
  }
  get w() { return this.hist.now; }
  get g(): Ground { return this.idea?.ground ?? this.w.ground; }
  get idea(): Idea | null { return this.batch?.items.find((x) => x.id === this.cur) ?? null; }
  get scope(): Range { return this.range ?? whole(this.w.ground); }
  get playing() { return this.band.playing; }
  /** What sounds as the bass now: an idea, the weights in the hand, or the work. */
  get sounding(): Note[] { return this.idea?.notes ?? this.draft?.line ?? this.w.line; }

  show(dlg: Store['dlg']) { this.dlg = dlg; this.emit(); }

  // ── changing the work ──
  commit(x: Partial<Work>, label: string) {
    const was = this.w, next = { ...was, ...x, updatedAt: Date.now() }; if (x.line && !('lean' in x)) { next.lean = null; next.gravity = LEVEL; }
    this.hist.set(next, label); this.touched = true; this.sel = this.sel.filter((id) => next.line.some((n) => n.id === id)); this.keep(); this.refresh(); this.emit();
  }
  private keep() { this.works.later(() => ({ p: this.w, wmf: wmf(this.w) }), (s, e) => { this.saved = s; if (s === 'error') this.say(/quota|空間/i.test(String(e?.message)) ? '這台裝置的空間不夠，沒有存成功。先帶走一份檔案比較安全' : '沒有存成功，先帶走一份檔案比較安全', 'error', { label: '帶走', run: () => this.show('out') }); this.emit(); }); this.setting({ last: this.w.id }); }
  undo() { this.time(this.hist.undo(), '復原'); } redo() { this.time(this.hist.redo(), '重做'); }
  private time(l: string | null, what: string) { if (l === null) return; this.close(false); this.draft = null; const len = this.w.ground.len; if (this.range && this.range.b > len) this.range = null; this.sel = this.sel.filter((id) => this.w.line.some((n) => n.id === id)); this.keep(); this.refresh(); this.say(`${what}：${l}`); }
  /** Another piece of music on the loom. Undo brings the former one back only when nothing was replaced on the device. */
  open(w: Work, o: { fresh?: boolean; said?: string } = {}) {
    const on = this.playing; this.band.stop(); void this.works.flush(); this.hist.reset(w); this.touched = !o.fresh; this.batch = null; this.cur = null; this.draft = null; this.range = null; this.stretch = null; this.sel = []; this.aim = null; this.whisper = ''; this.bars = LAPTOP; this.hear = { ...this.hear, who: 'mine', solo: [], mute: [], scene: 'full' }; this.saved = 'none';
    if (!o.fresh) this.keep(); else this.setting({ last: undefined }); if (o.said) this.say(o.said); this.emit(); if (on) void this.play();
  }
  title(t: string) { if (t !== this.w.title) this.commit({ title: t }, '改名'); }

  /** What a hand did on the loom. */
  edit(next: Note[], phase: 'live' | 'done' | 'cancel', label: string) {
    if (phase !== 'done' || next === this.w.line) return; const line = this.w.line, keep = this.w.regions;
    // a kept stretch also keeps its silences
    if (keep.length && next.some((n) => keep.some((r) => within(n.t, r)) && !line.some((o) => o.id === n.id))) { this.say('這段鎖住了，不能放新的音', 'info', { label: '解開', run: () => this.freeStretch() }); this.emit(); return; }
    this.cur = null; this.commit({ line: next }, label); this.log('edited', label);
  }
  private log(what: 'took' | 'passed' | 'edited', name: string, by?: string) { const l = this.w.log, last = l.at(-1); if (what === 'edited' && last?.what === 'edited' && last.name === name && Date.now() - last.at < 8000) return; this.hist.now = { ...this.w, log: [...l, { at: Date.now(), what, name, ...(by ? { by } : {}), range: this.scope }].slice(-400) }; }
  pick(ids: string[]) { this.sel = ids; const t = this.settings.tab; if (this.settings.mode === 'studio' && !this.batch) { if (ids.length && t !== 'note') { this.before = t; this.setting({ tab: 'note' }); } else if (!ids.length && t === 'note') this.setting({ tab: this.before }); } this.emit(); }
  tab(t: Tab) { if (t !== 'note') { this.before = t; if (t !== 'ways') this.aim = null; } this.close(false); if (t !== 'note') this.sel = []; this.setting({ tab: t }); }
  mode(m: Mode) { this.close(false); this.sel = []; this.stretch = null; this.aim = null; this.hear = { ...this.hear, who: 'mine', scene: 'full' }; if (m !== 'guide') this.guide = null; if (this.settings.tab === 'note') this.settings.tab = this.before; this.setting({ mode: m }); this.refresh(); }

  // ── ideas: hear, compare, take ──
  offer(b: Batch, o: { play?: boolean; first?: boolean } = {}) {
    b = { ...b, items: spoken(b.items, this.w.ground.key) };
    if (!b.items.length) { this.batch = null; this.cur = null; const r = b.range; if (this.w.regions.some((k) => k.a <= r.a && k.b >= r.b)) { this.say('這一段鎖住了，換不了', 'info', { label: '解開', run: () => this.freeStretch(r) }); return; } this.say(b.note ?? '這一段做不出不一樣的版本，換個地方或換個方法試試', 'warn'); return; }
    this.batch = b.items.length < 3 && b.again ? { ...b, few: b.items.length } : b; this.aim = this.aim && b.key.startsWith('path') ? this.aim : null; this.hear = { ...this.hear, who: 'mine' }; if (o.first === false) { this.cur = null; this.refresh(); this.emit(); } else this.listen(b.items[0].id, o.play !== false);
  }
  listen(id: string | null, play = true) { this.cur = id; this.hear = { ...this.hear, who: 'mine' }; if (this.playing) this.refresh(); else if (play) void this.play(); this.emit(); }
  /** Forget the ideas. The work was never touched. */
  close(tell = true) { if (!this.batch && !this.cur) return; this.batch = null; this.cur = null; if (tell) { this.refresh(); this.emit(); } else this.refresh(); }
  /** The scope drawn after the ideas were made: take only those bars. */
  get part(): Range | null { const b = this.batch; return b && this.range && (this.range.a !== b.range.a || this.range.b !== b.range.b) && this.range.a < b.range.b && this.range.b > b.range.a ? this.range : null; }
  take(x: Idea, only: Range | null = this.part) {
    const b = this.batch, w0 = this.w; if (!b) return; const line = only ? splice(w0, x.notes, only) : x.notes, grown = this.grown(), by = b.by ?? (x.id.startsWith('p-') || x.id.startsWith('x-bass') ? x.id.slice(2) : undefined);
    const kid = branch({ name: x.name, notes: line }, x.inst ?? w0.inst, { id: newId('br'), at: Date.now(), parents: grown.head ? [grown.head] : [], how: `${b.how}${only ? `，只用${barsText(only)}` : ''}` });
    this.batch = null; this.cur = null; this.commit({ line, branches: [...grown.branches, kid], head: kid.id, ...(x.ground ? { ground: x.ground } : {}), ...(x.inst ? { inst: x.inst } : {}), ...(by ? { player: by } : {}) }, x.name); this.log('took', x.name, by);
    const s = x.sound && x.sound !== w0.inst.id && !x.inst ? soundById(x.sound) : null;
    // a player's favourite sound is an offer, never a surprise
    this.say(only ? `${barsText(only)}換上了` : '換上了', 'info', s ? { label: `配「${s.name}」`, run: () => this.inst(s) } : { label: '復原', run: () => this.undo() });
  }
  pass(x: Idea) { const b = this.batch; if (!b) return; this.log('passed', x.name, b.by); const i = b.items.indexOf(x), items = b.items.filter((y) => y !== x); if (!items.length) { this.close(); return; } this.batch = { ...b, items }; this.listen(items[Math.min(i, items.length - 1)].id); }
  /** Keep an idea for later without using it. */
  store(x: Idea) { const g = this.grown(), k = branch({ name: x.name, notes: x.notes }, x.inst ?? this.w.inst, { id: newId('br'), at: Date.now(), parents: g.head ? [g.head] : [], how: this.batch?.how ?? '' }); this.commit({ branches: [...g.branches, { ...k, fav: true }], head: g.head, lean: this.w.lean }, '收著'); this.say('收進家族樹了，現在的低音沒有變'); }
  /** The family remembers hand work too: before something new grows, the line as it is now becomes a member. */
  grown(): Pick<Work, 'branches' | 'head'> { const { branches, head, line, inst } = this.w, h = branches.find((b) => b.id === head); if (!line.length || (h && same(h.notes, line))) return { branches, head }; const k = branch({ name: '親手改的', notes: line }, inst, { id: newId('br'), at: Date.now(), parents: h ? [h.id] : [], how: '親手改' }); return { branches: [...branches, k], head: k.id }; }
  /** Back to any member of the family. */
  back(id: string) { const g = this.grown(), b = g.branches.find((x) => x.id === id); if (!b) return; this.batch = null; this.cur = null; this.commit({ line: b.notes, inst: b.inst, branches: g.branches, head: id }, `回到${b.name}`); this.say(`回到「${b.name}」，後來的都還在`); }
  favour(id: string) { this.commit({ branches: this.w.branches.map((b) => (b.id === id ? { ...b, fav: !b.fav } : b)), lean: this.w.lean, gravity: this.w.gravity }, '記住'); }
  fresh() { const again = () => { this.seed++; this.offer({ key: 'another', items: another(this.w, this.scope, this.seed), range: this.scope, how: '換一種低音', again }); }; again(); }

  // ── weights ──
  get leaning(): { base: Note[]; gravity: Gravity } { const l = this.w.lean, r = this.scope; return l && l.range.a === r.a && l.range.b === r.b ? { base: l.base, gravity: this.w.gravity } : { base: this.w.line, gravity: LEVEL }; }
  private pullAt = 0;
  pull(g: Gravity, done: boolean) {
    const { base } = this.leaning, w = this.w, level = Object.values(g).every((v) => v === 0.5), line = level ? base : guard(base, applyGravity({ ...ask(w, this.scope, 1, base), gravity: g }, ask(w, this.scope, 1, base).line), w.regions); this.cur = null; this.batch = null;
    if (done) { this.draft = null; if (!same(line, w.line) || JSON.stringify(g) !== JSON.stringify(this.leaning.gravity)) this.commit({ line, gravity: g, lean: level ? null : { base, range: this.scope } }, '重量'); else { this.refresh(); this.emit(); } return; }
    this.draft = { line, base, gravity: g }; if (performance.now() - this.pullAt > 90) { this.pullAt = performance.now(); this.refresh(); } this.emit();
  }
  measured(): Gravity { return gravityOf(this.sounding, this.w.ground, this.scope); }

  // ── sound, magnets, kept stretches ──
  inst(i: Instrument) { if (i.id === this.w.inst.id) return; this.commit({ inst: structuredClone(i) as Instrument, line: this.w.line, lean: this.w.lean, gravity: this.w.gravity }, `換成${i.name}`); }
  magnet(x: Partial<Magnet>) { this.commit({ magnet: { ...this.w.magnet, ...x }, lean: this.w.lean }, '磁力'); }
  keepStretch(r: Range) { this.commit({ regions: merge([...this.w.regions, r]), lean: this.w.lean }, '鎖住一段'); this.say(`${barsText(r)}鎖住了，連空白都不會變`); }
  freeStretch(r: Range = this.scope) { this.commit({ regions: this.w.regions.flatMap((k) => (k.b <= r.a || k.a >= r.b ? [k] : [{ a: k.a, b: r.a }, { a: r.b, b: k.b }].filter((x) => x.b - x.a >= BEAT))), lean: this.w.lean }, '解開一段'); }
  /** Where a note in the hand settles, and why. */
  snap: Snap = (n, c) => {
    const m = this.w.magnet, g = this.w.ground, plain = plainSnap(g.feel)(n, c); if (c.how === 'length') return m.rhythm === 'free' ? n : plain; if (c.how === 'slide') return { ...n, p: Math.round(n.p) };
    if (c.how === 'key') return { ...magnetize(n, { ground: g, line: c.line, magnet: { ...m, rhythm: 'free' } }).note, t: n.t };
    const free = m.rhythm === 'free', from = c.from, step = plainSnap(g.feel), t = m.rhythm !== 'keep' || !from ? (free ? n.t : m.rhythm === 'keep' ? plain.t : n.t) : from.t + (step({ ...n, t: n.t }, c).t - step(from, c).t);
    const r = magnetize({ ...n, t, p: m.harmony === 'free' ? n.p : n.p }, { ground: g, line: c.line, magnet: m }); const p = m.harmony === 'free' && m.line === 'free' ? Math.round(n.p * 2) / 2 : r.note.p; this.whisper = r.why.join('，'); return { ...n, t: r.note.t, p };
  };

  // ── the notes in the hand ──
  private own(f: (n: Note) => Note, label: string) { const ids = new Set(this.sel); if (![...ids].some((id) => this.w.line.some((n) => n.id === id && !n.lock))) { this.say('這個音鎖住了', 'info', { label: '解開', run: () => this.lock(false) }); return; } this.edit(this.w.line.map((n) => (ids.has(n.id) && !n.lock ? f(n) : n)), 'done', label); }
  art(a: Art | undefined) { this.own((n) => { const { art: _, ...r } = n; return a ? { ...r, art: a } : r; }, '演奏法'); const n = this.w.line.find((x) => x.id === this.sel[0]); if (n) this.tap(n); }
  lock(on: boolean) { const ids = new Set(this.sel); this.commit({ line: this.w.line.map((n) => { if (!ids.has(n.id)) return n; const { lock: _, ...r } = n; return on ? { ...r, lock: true } : r; }), lean: this.w.lean, gravity: this.w.gravity }, on ? '鎖住' : '解開'); }
  copy() { const r = copyNotes(this.w.line, new Set(this.sel), this.w.ground.len, () => noteId()); if (!r) { this.say('後面放不下了', 'warn'); return; } this.edit(r.line, 'done', '複製'); this.pick(r.ids); }
  del() { const next = erase(this.w.line, new Set(this.sel)); if (next.length === this.w.line.length) { this.say('這個音鎖住了', 'info', { label: '解開', run: () => this.lock(false) }); return; } this.edit(next, 'done', '刪掉'); this.pick([]); }
  touch(v: number, done: boolean) { const n0 = this.w.line.find((n) => n.id === this.sel[0]); if (!n0) return; const by = v - n0.v; if (done) this.own((n) => ({ ...n, v: Math.min(1, Math.max(0.05, n.v + by)) }), '力度'); }
  /** The two ends of a path, one press after the other; a third press starts over. */
  aimAt(q: { t: number; p: number }) { const a = this.aim; if (!a) return; if (a.next === 'from' || (a.from && Math.abs(a.from.t - q.t) < BEAT)) { this.batch = null; this.cur = null; this.aim = { from: q, to: null, next: 'to' }; } else this.aim = { ...a, to: q, next: 'from' }; this.tap({ id: 'aim', d: BEAT, v: 0.7, ...q }); this.emit(); }
  /** From where the music is (or the start of the stretch) to the next chord. */
  aimNext() { const at = this.playing ? this.band.position() : this.scope.a, q = pathToNext(ask(this.w, this.scope, this.seed), at); if (!q) { this.say('後面沒有別的和弦可以走過去', 'warn'); return; } this.aim = { from: q.from, to: q.to, next: 'from' }; this.emit(); }

  // ── hearing ──
  plan = () => { const x = this.idea; return planOf(x?.ground ?? this.w.ground, this.sounding, x?.inst ?? this.w.inst, this.w.gain, this.hear); };
  refresh() { if (this.playing) this.band.refresh(); }
  get loopRange(): [number, number] | null { const r = this.stretch ?? this.range; return r ? [r.a, r.b] : this.settings.loop ? [0, this.g.len] : null; }
  async play(at?: number) { const l = this.loopRange; if (!(await this.band.play(this.plan, at ?? l?.[0] ?? 0, l))) this.say('瀏覽器沒有讓聲音開始，再按一次播放', 'warn'); this.emit(); }
  stop() { this.band.stop(); this.emit(); }
  toggle() { if (this.playing) this.stop(); else void this.play(); }
  loop() { this.setting({ loop: !this.settings.loop }); if (this.playing) this.band.setLoop(this.loopRange); }
  private rt: ReturnType<typeof setTimeout> | undefined;
  stretchTo(r: Range | null) { this.range = r; clearTimeout(this.rt); this.rt = setTimeout(() => { if (this.playing) this.band.setLoop(this.loopRange); }, 220); this.emit(); }
  /** The part an experiment is about: it loops, and new ideas go there. */
  focus(r: Range | null) { this.stretch = r; if (this.playing) this.band.setLoop(this.loopRange); this.emit(); }
  who(who: Who) { this.hear = { ...this.hear, who }; if (who !== 'mine') this.cur = null; if (this.playing) this.refresh(); else void this.play(); this.emit(); }
  scene(scene: Scene) { this.hear = { ...this.hear, scene }; if (this.playing) this.refresh(); else void this.play(); this.emit(); }
  flip(kind: 'mute' | 'solo', p: Part) { const l = this.hear[kind]; this.hear = { ...this.hear, [kind]: l.includes(p) ? l.filter((x) => x !== p) : [...l, p] }; this.refresh(); this.emit(); }
  level(p: Part, v: number) { this.hear = { ...this.hear, levels: { ...this.hear.levels, [p]: v } }; this.refresh(); this.emit(); }
  tap(n: Note, i: Instrument = this.w.inst) { if (!this.playing) void this.band.tap(i, n.p, Math.min(0.7, (n.d / BEAT) * (60 / this.w.ground.bpm)), n.v, this.w.ground.bpm); }

  private litKey = ''; private lit: ReadonlySet<string> = new Set();
  /** The same Set while nothing changed, so the loom can stay still. */
  getLit = (): ReadonlySet<string> => { const ids = this.playing ? this.band.sounding().filter((x) => x.lane === BASS && (x.off ?? Infinity) > this.band.now).map((x) => x.id) : [], k = ids.join('|'); if (k !== this.litKey) { this.litKey = k; this.lit = new Set(ids); } return this.lit; };
  getPos = (): number | null => (this.playing ? this.band.position() : null);
  getSec = () => ((this.playing ? this.band.position() : 0) / BEAT) * (60 / this.g.bpm);

  /** One sentence about what is under the hand, or about what the bass does to the chords. A relation, never a mistake. */
  relation(): string { return inKey(this.words(), this.g.key); }
  private words(): string {
    const g = this.g, L = this.sounding; if (this.sel.length === 1) { const r = readLine(L, g).find((x) => x.id === this.sel[0]); if (r) return `${r.text}${this.whisper ? `（${this.whisper}）` : ''}`; }
    if (this.settings.mode === 'studio' && this.settings.tab === 'drums' && g.drums.length && L.length) { const q = this.scope, p = togetherness(L.filter((n) => within(n.t, q)), g.drums).notes, k = (x: string) => p.filter((m) => m.kind === x).length; if (p.length) return `${p.length} 個音，${k('together')} 個跟鼓同時，${k('fill')} 個在鼓的空隙。`; }
    const few = this.batch?.few ? `這裡只找到 ${this.batch.few} 種不一樣的，太像的先拿掉了。` : '';
    if (this.hear.who !== 'mine') return few; const r = this.range, t = inversions(L, g).filter((x) => !r || (x.t < r.b && x.t + x.d > r.a)); return t.length ? `第 ${Math.floor(t[0].t / BAR) + 1} 小節：${t[0].text}${few}` : few;
  }
  async start() {
    const last = this.settings.last; if (!last) return; const p = await this.works.load(last).catch(() => null); if (!p) return; const { readWork } = await import('./work'), r = readWork(p); if (r.ok) { this.hist.reset(r.work); this.touched = true; this.saved = 'saved'; this.emit(); }
  }
  get made() { return this.touched; }
}
const wmf = (w: Work) => { try { return projectOf(w).project; } catch { return null; } };
export const same = (a: Note[], b: Note[]) => a === b || (a.length === b.length && a.every((n, i) => { const m = b[i]; return n.t === m.t && n.d === m.d && n.p === m.p && n.v === m.v && n.art === m.art && !!n.lock === !!m.lock && JSON.stringify(n.c) === JSON.stringify(m.c); }));
const merge = (rs: Range[]): Range[] => { const out: Range[] = []; for (const r of [...rs].sort((a, b) => a.a - b.a)) { const l = out.at(-1); if (l && r.a <= l.b) l.b = Math.max(l.b, r.b); else out.push({ ...r }); } return out; };
/** A shared song with the plainest bass under it, so the first change is audible. The song's own bass stays one tap away. */
export function fromSong(id: string): Work { const g = songGround(id), w = newWork(g, { plain: true }); return { ...w, branches: g.bass ? [...w.branches, { id: newId('br'), name: '原本的低音', notes: g.bass.notes, inst: g.bass.inst, parents: [], how: '跟著這首歌來的', at: w.updatedAt + 1, fav: false }] : w.branches }; }
export const store = new Store();
