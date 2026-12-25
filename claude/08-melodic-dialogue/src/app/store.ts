/** The room's one memory: the work and its history, the ideas being compared, and what is heard. Every musical act goes through `Session`, the same door a story would use. */
import { newId } from '@core/domain/ids';
import { History } from '@kit/history';
import { note, sortNotes } from '@kit/ground';
import { useSounds } from '@kit/songs';
import type { Instrument } from '@kit/instrument';
import type { Reply } from '@kit/profile';
import { BAR, BEAT, chordAt, nearestOf, scaleOver, swing } from '@kit/theory';
import type { Note } from '@kit/types';
import { Base, Works, type CommonSettings } from '@kit/ui/base';
import { soundById } from '@sound/library';
import { MAGNET, suggest } from '../model/magnet';
import { remember } from '../model/memory';
import type { Proof } from '../model/orders';
import { merge } from '../model/pen';
import { Session, type Answered, type VoiceInit } from '../model/session';
import type { Magnet, Offer, Phrase, Profile, Range, StyleRule, Take, Turn, Voice } from '../model/types';
import type { Mode as Layout, Snap } from '../ui/room/layout';
import { barsText, inside, longer, opening, planOf, projectOf, sound, trial, whole, type Work, type World, parkedHere } from './work';

useSounds(soundById);
export type Mode = 'talk' | 'jam' | 'guide' | 'lab';
export type Tab = 'reply' | 'relate' | 'garden' | 'order' | 'turns' | 'hear';
export type Tool = 'write' | 'select' | 'phrase' | 'erase';
export type Dlg = 'source' | 'works' | 'out' | 'voice' | 'add' | 'arrived' | 'lines' | null;
/** One thing to compare: a take for one voice, or a whole room that would be different. The work does not know about it yet. */
export interface Idea { id: string; name: string; why: string; who: string; range: Range; take?: Take; quiet?: string[]; world?: World; inst?: Instrument; proof?: Proof; /** Players who come along. */ players?: Profile[]; /** Somebody else sits down on this chair. */ as?: string }
export interface Batch { key: string; items: Idea[]; range: Range; blind?: boolean; shown?: boolean; again?: () => void; note?: string; took?: (i: Idea) => void }
export interface ShowMe { chords: boolean; ground: boolean; phrases: boolean; links: boolean; names: boolean }
interface Settings extends CommonSettings { mode: Mode; tab: Tab; loop: boolean; layout: Layout; show: ShowMe; rule: StyleRule; pull: boolean; /** Where the guided way was left. */ trip: { route: 'a' | 'b' | 'c' | 'd'; step: number } | null }
export const TABS: Array<{ id: Tab; name: string; icon: string }> = [{ id: 'reply', name: '回答', icon: 'reply' }, { id: 'relate', name: '關係', icon: 'magnet' }, { id: 'garden', name: '對位', icon: 'layers' }, { id: 'order', name: '指揮', icon: 'sliders' }, { id: 'turns', name: '輪流', icon: 'loop' }, { id: 'hear', name: '聽見', icon: 'ear' }];

class Store extends Base<Settings> {
  main: History<Work>; /** A room beside the work, for demonstrations and experiments. */ sand: { h: History<Work>; key: string } | null = null;
  readonly works = new Works<Work>('wild-composer-claude-08');
  batch: Batch | null = null; cur: string | null = null; seed = 1;
  focus = ''; tool: Tool = 'write'; range: Range | null = null; sel: string[] = []; dlg: Dlg = null; dlgVoice = '';
  /** What the next question will be. null = they decide. */
  how: Reply | null = null; wait: number | null = null; length: number | null = null; line: string | null = null; first = false;
  magnet: Magnet = { ...MAGNET }; whisper = ''; saying = false; rec: { notes: Note[]; held: Map<number, { t: number; v: number; at: number }>; range: Range | null } | null = null; keysFrom = 60;
  /** Only these voices, for listening apart. Not part of the work. */ only: string[] | null = null; /** The talk alone, without the song around it. */ bare = false;
  private mate = ''; private touched = false; private loopAt: [number, number] | null = null;

  constructor() {
    super('wild-composer-claude-08:settings', { volume: 0.8, muted: false, mode: 'talk', tab: 'reply', loop: true, layout: 'stacked', show: { chords: true, ground: true, phrases: false, links: true, names: false }, rule: 'open', pull: false, trip: null });
    this.main = new History(opening()); this.focus = this.w.voices[0].id;
  }
  get hist() { return this.sand?.h ?? this.main; }
  get w(): Work { return this.hist.now; }
  get g() { return this.w.ground; }
  get s(): Session { return new Session(this.w); }
  get idea(): Idea | null { return this.batch?.items.find((x) => x.id === this.cur) ?? null; }
  get playing() { return this.band.playing; }
  get scope(): Range { return this.range ?? whole(this.g); }
  get made() { return this.touched; }
  voice(id = this.focus): Voice | undefined { return this.w.voices.find((v) => v.id === id); }
  person(id: string | null): string { return id === null ? '你' : this.s.player(id)?.name ?? id; }
  /** Who is asked: the musician in front, or the last one who was. */
  get who(): Voice | undefined { const v = this.voice(); if (v?.player) return v; const on = this.w.voices.filter((x) => x.player !== null && !x.lock); return on.find((x) => x.id === this.mate) ?? on.find((x) => x.role === 'answer') ?? on[0]; }
  /** Who is listened to. */
  get heard(): Voice | undefined { const w = this.who?.id, f = this.voice(); if (f && f.id !== w && f.notes.length) return f; const vs = this.w.voices.filter((v) => v.id !== w && v.notes.length); return vs.find((v) => v.player === null) ?? vs.find((v) => v.role === 'melody') ?? vs[0]; }
  world(): World { const x = this.idea, w = this.w; if (!x) return w; return x.world ?? trial(w, x.take ? { take: x.take, who: x.who, range: x.range, quiet: x.quiet } : null); }

  // ── the work ──
  commit(next: Work, label: string) { if (next === this.w) return; this.hist.set({ ...next, updatedAt: Date.now() }, label); this.after(); }
  /** Something that is not a step in the music: mute, an offer, a memory. Undo does not stop here. */
  quietly(next: Work) { this.hist.now = next; this.after(); }
  private after() { if (!this.voice()) this.focus = this.w.voices[0]?.id ?? ''; if (!this.sand) { this.touched = true; this.keep(); } this.refresh(); this.emit(); }
  act<T>(label: string, f: (s: Session) => T): T { const s = this.s, r = f(s); if (s.project !== this.w) this.commit(s.project as Work, label); return r; }
  private keep() { this.works.later(() => ({ p: this.main.now, wmf: wmf(this.main.now) }), (s, e) => { this.saved = s; if (s === 'error') this.say(/quota|空間/i.test(String(e?.message)) ? '這台裝置的空間不夠，沒有存成功。先帶走一份檔案比較安全' : '沒有存成功，先帶走一份檔案比較安全', 'error', { label: '帶走', run: () => this.show('out') }); this.emit(); }); if (this.settings.last !== this.main.now.id) this.setting({ last: this.main.now.id }); }
  show(dlg: Dlg, voice = '') { this.dlg = dlg; this.dlgVoice = voice || this.dlgVoice; this.emit(); }
  undo() { this.time(this.hist.undo(), '復原'); } redo() { this.time(this.hist.redo(), '重做'); }
  private time(l: string | null, what: string) { if (l === null) return; this.batch = null; this.cur = null; if (this.range && this.range.b > this.g.len) this.range = null; const ids = new Set(this.w.voices.flatMap((v) => v.notes.map((n) => n.id))); this.sel = this.sel.filter((id) => ids.has(id)); this.after(); this.say(`${what}：${l}`); }
  /** Another piece of music. The former one stays where it was saved. */
  open(w: Work, o: { fresh?: boolean; said?: string } = {}) {
    const on = this.playing; this.band.stop(); void this.works.flush(); this.sand = null; this.main.reset(w); this.reset(); this.touched = !o.fresh; this.saved = 'none';
    if (!o.fresh) this.keep(); else this.setting({ last: undefined }); if (o.said) this.say(o.said); this.emit(); if (on) void this.play();
  }
  private reset() { this.batch = null; this.cur = null; this.range = null; this.sel = []; this.only = null; this.bare = false; this.line = null; this.how = null; this.wait = null; this.length = null; this.first = false; this.saying = false; this.rec = null; this.tool = 'write'; this.focus = (this.w.voices.find((v) => v.player === null) ?? this.w.voices[0])?.id ?? ''; }
  /** A demonstration beside the work; leaving it brings the work back untouched. */
  beside(key: string, w: Work | null) { const on = this.playing, had = this.sand; if (!w && !had) return; this.band.stop(true); this.sand = w ? { h: new History(w), key } : null; this.reset(); this.emit(); if (on && w) void this.play(); }
  /** The demonstration becomes a work of its own. */
  adopt(title?: string) { const s = this.sand; if (!s) return; const w = { ...s.h.now, id: newId('talk'), ...(title ? { title } : {}), offers: [] }; this.sand = null; this.open(w, { said: '搬進對話裡了，可以接著改。原本的作品在「我的作品」' }); this.mode('talk'); }
  mode(m: Mode) { if (m !== 'lab') this.beside('', null); this.close(false); this.stopSaying(); this.sel = []; this.only = null; this.bare = false; this.setting({ mode: m }); this.refresh(); }
  tab(t: Tab) { this.close(false); this.stopSaying(); this.setting({ tab: t }); }
  title(t: string) { const s = this.s, r = s.setTitle(t); if (!r.ok) this.say(r.note!, 'warn'); else if (s.project.title !== this.w.title) this.commit(s.project as Work, '改名'); }

  // ── the hand in the room ──
  private orig: Note[] | null = null;
  edit(voice: string, next: Note[], phase: 'start' | 'move' | 'end' | 'cancel', label: string) {
    const v = this.voice(voice); if (!v) return;
    // the room shows an idea in place of these notes: decide about it first, so nothing is lost by touching it
    if (this.idea) { if (phase === 'start') this.say('先決定要不要用這個想法，再動手改', 'info', { label: '收起', run: () => this.close() }); return; } if (phase === 'start') { this.orig = v.notes; this.hist.hold(label); }
    this.hist.set({ ...this.w, voices: this.w.voices.map((x) => (x.id === voice ? { ...x, notes: phase === 'cancel' && this.orig ? this.orig : next } : x)) }, label);
    if (phase === 'end' || phase === 'cancel') { this.hist.drop(); this.orig = null; if (phase === 'end') this.commitStamp(); this.refresh(); } this.emit();
  }
  private commitStamp() { this.hist.now = { ...this.w, updatedAt: Date.now() }; if (!this.sand) { this.touched = true; this.keep(); } }
  focusOn(id: string) { if (id === this.focus) return; this.focus = id; this.line = null; if (this.voice(id)?.player) this.mate = id; if (this.saying && this.voice(id)?.player !== null) this.stopSaying(); this.sel = this.sel.filter((x) => this.voice(id)?.notes.some((n) => n.id === x)); this.emit(); }
  pick(ids: string[]) { this.sel = ids; this.emit(); }
  change(f: (n: Note) => Note | null, label: string) { const v = this.voice(); if (!v || v.lock) return; const s = new Set(this.sel); this.commit({ ...this.w, voices: this.w.voices.map((x) => (x.id === v.id ? { ...x, notes: sortNotes(x.notes.flatMap((n) => { if (!s.has(n.id) || (n.lock && label !== '解開')) return [n]; const y = f(n); return y ? [y] : []; })) } : x)) }, label); }
  /** Where a note in the hand settles: the clock and the key, or every magnet when the magnets are on. */
  snap: Snap = (x) => {
    const g = this.g, plain = swing(Math.round((g.feel === 'swing' ? x.t : x.t) / 240) * 240, g.feel), t = Math.max(0, Math.min(g.len - 60, plain)); if (x.what === 'end') return { t: plain, p: x.p };
    if (this.settings.pull) { const r = suggest({ ground: g, voices: this.w.voices, who: x.voice, ...(this.pairOf(x.voice) ? { to: { voice: this.pairOf(x.voice)!, range: whole(g) } } : {}) }, { t, p: x.p }, this.magnet); this.whisper = r.why.join('，'); return { t: r.t, p: r.p }; }
    const c = g.chords.length ? chordAt(g.chords, t) : null, p = nearestOf(x.p, c ? scaleOver(g.key, c) : g.key.scale.map((i) => (g.key.root + i) % 12)); return { t, p: Math.abs(p - x.p) <= 1.2 ? p : Math.round(x.p) };
  };
  private pairOf(id: string) { return this.w.voices.find((v) => v.id !== id && v.notes.length)?.id; }

  // ── asking: nothing changes until an idea is taken ──
  /** Asks once, shows what came, and remembers how to ask again. */
  pose(key: string, who: string, range: Range, f: (s: Session, seed: number) => Answered, o: { fit?: boolean; blind?: boolean; keepSeed?: boolean; took?: (i: Idea) => void } = {}) {
    const go = () => {
      this.said(); const s = this.s, r = f(s, this.seed * 7919 + this.w.memory.length), own = s.voice(who); let p = s.project as Work;
      const items = r.takes.map((take, i): Idea => ({ id: take.id, name: take.name, why: take.why, who, take, range: o.fit ? this.fit(take, own, range) : range, ...(r.quiet?.length ? { quiet: r.quiet } : {}), ...(r.proof?.[i] ? { proof: r.proof[i] } : {}) }));
      if (o.fit) p = { ...p, offers: p.offers?.map((x): Offer => { const it = items.find((q) => q.id === x.take.id); return it ? { ...x, range: it.range } : x; }) };
      if (!items.length && r.turns?.length) { const z = s.tryTurns(r.turns); items.push({ id: `turns-${this.seed}`, name: '輪流說', why: z.changes[0]?.why ?? '一人說一段', who, range: whole(this.g), world: { ground: this.g, voices: z.voices, turns: r.turns } }); }
      this.hist.now = p; this.offer({ key, items, range, note: r.note, blind: o.blind, took: o.took, again: () => { this.seed++; go(); } });
    }; go();
  }
  /** An answer only replaces what it stands on, plus the rest of an older sentence it cuts into. */
  private fit(t: Take, v: Voice | undefined, r: Range): Range { if (t.silent || !t.notes.length) return r; const a = Math.floor(Math.min(...t.notes.map((n) => n.t)) / BEAT) * BEAT; let b = Math.ceil((Math.max(...t.notes.map((n) => n.t + n.d)) - 20) / BEAT) * BEAT; for (const n of v?.notes ?? []) if (n.t >= a && n.t < b + BEAT) b = Math.max(b, Math.ceil((n.t + n.d) / BEAT) * BEAT); return { a: Math.max(0, a), b: Math.min(this.g.len, b) }; }
  /** What was said by hand becomes a memory the moment somebody is asked to listen to it. */
  private said() {
    let w = this.w; for (const v of w.voices) { if (v.player !== null || !v.notes.length) continue; for (const p of this.s.phrases(v.id)) { const ns = v.notes.filter((n) => p.notes.includes(n.id)), sig = same(ns); if (!ns.length || w.memory.some((m) => m.voice === v.id && (same(m.notes) === sig || same(m.notes.filter((n) => inside(n, { a: p.a - 20, b: p.b + 20 }))) === sig))) continue; w = { ...w, memory: remember(w.memory, { kind: 'yours', by: null, name: `你說的第 ${w.memory.filter((m) => m.kind === 'yours').length + 1} 句`, notes: ns, range: { a: p.a, b: p.b }, voice: v.id }).memory }; } } if (w !== this.w) this.hist.now = w;
  }
  offer(b: Batch, play = true) {
    if (!b.items.length) { this.batch = null; this.cur = null; this.refresh(); this.say(b.note ?? '這一段做不出不一樣的版本，換個地方或換個方法試試', 'warn', b.key === 'reply' && this.g.len <= 16 * BAR ? { label: '把音樂接長', run: () => { this.longer(); this.respond(); } } : undefined); return; }
    this.batch = b; this.stopSaying(false); if (!b.blind && this.w.voices.some((v) => v.id === b.items[0].who) && this.voice()?.player !== null) this.focus = b.items[0].who; this.listen(b.items[0].id, play);
  }
  listen(id: string | null, play = true) {
    this.cur = id; const x = this.idea; if (this.playing) this.refresh(); else if (play) { const r = x && !x.world ? x.range : null, at = this.range ? this.range.a : r ? Math.max(0, Math.floor((r.a - BAR * (typeof innerWidth === 'number' && innerWidth <= 760 ? 1 : 2)) / BAR) * BAR) : 0; void this.play(at); } this.emit();
  }
  close(tell = true) { if (!this.batch) return; this.batch = null; this.cur = null; this.refresh(); if (tell) this.emit(); }
  take(x: Idea) {
    const b = this.batch; if (!b) return; const from = x.take?.from, was = this.w;
    if (x.world) { const { ground, voices, turns } = x.world, s = this.s; if (!s.saved() && voices.some((v) => { const o = s.voice(v.id); return o && o.notes !== v.notes && o.notes.length; })) s.saveRound(`${x.name}之前`); let w = s.project as Work; for (const p of x.players ?? []) w = { ...w, players: { ...w.players, [p.id]: p } }; for (const v of voices) { const o = was.voices.find((q) => q.id === v.id); if (v.notes.length && same(o?.notes ?? []) !== same(v.notes)) w = { ...w, memory: remember(w.memory, { kind: 'took', by: v.player, name: x.name, notes: v.notes.filter((n) => inside(n, x.range)), range: x.range, voice: v.id }).memory }; } this.done(b); this.commit({ ...w, ground, voices, ...(turns ? { turns } : {}) }, x.name); }
    else if (x.inst && !x.take) { this.done(b); this.act(`換成${x.inst.name}`, (s) => s.setVoice(x.who, { inst: x.inst })); }
    else { const s = this.s, r = s.accept(x.id, { quiet: true }); if (!r.ok) { this.say(r.note ?? '沒有放進去', 'warn'); return; } let w = s.project as Work; if (x.inst || x.as) w = { ...w, voices: w.voices.map((v) => (v.id === x.who ? { ...v, ...(x.inst ? { inst: x.inst } : {}), ...(x.as ? { player: x.as, name: v.name === this.person(v.player) ? this.person(x.as) : v.name } : {}) } : v)) };
      if (from && from.voice !== x.who) { const v = w.voices.find((q) => q.id === x.who), to = v?.notes.filter((n) => x.take!.notes.some((m) => m.t === n.t && m.p === n.p)).map((n) => n.id) ?? []; if (to.length) w = { ...w, ties: [...w.ties.filter((t) => !t.to.notes.some((n) => to.includes(n))), { from: { voice: from.voice, notes: from.notes }, to: { voice: x.who, notes: to }, how: from.how }].slice(-60) }; }
      this.done(b); this.commit(w, x.name); }
    const v = this.voice(x.who), sd = x.take?.sound && v && v.inst.id !== x.take.sound ? soundById(x.take.sound) : null; if (b.blind) this.say(`你選的是「${x.name}」`, 'info', { label: '復原', run: () => this.undo() }); else this.say('放進房間了', 'info', sd ? { label: `配「${sd.name}」`, run: () => this.act(`換成${sd.name}`, (s) => s.setVoice(x.who, { inst: structuredClone(sd) as Instrument })) } : { label: '復原', run: () => this.undo() }); b.took?.(x);
  }
  private done(b: Batch) { void b; this.batch = null; this.cur = null; }
  /** Not this one. It is remembered as passed over, so it can still be found and quoted. */
  pass(x: Idea) { const b = this.batch; if (!b) return; if (x.take) { const s = this.s; s.reject(x.id); this.hist.now = s.project as Work; if (!this.sand) this.keep(); } const i = b.items.indexOf(x), items = b.items.filter((y) => y !== x); if (!items.length) { this.close(); return; } this.batch = { ...b, items }; this.listen(items[Math.min(i, items.length - 1)].id); }
  like(x: Idea) { if (!x.take) return; const s = this.s; s.collect(x.id, 'liked'); this.quietly(s.project as Work); this.say('記住了，在「聽見」裡找得到'); }

  // ── the three questions of the studio ──
  /** The sentence to answer: the one that was picked, else the one with the most room after it. */
  target(): Phrase | null {
    const h = this.heard, w = this.who; if (!h) return null; const ps = this.s.phrases(h.id); if (!ps.length) return null; const p = this.line ? ps.find((x) => x.id === this.line) : null; if (p) return p;
    const room = (x: Phrase, i: number) => { const b = ps[i + 1]?.a ?? this.g.len, own = w?.notes.filter((n) => n.t >= x.b - BEAT && n.t < b).reduce((s, n) => s + n.d, 0) ?? 0; return b - x.b - own * 2; }; const r = this.range, all = ps.map((x, i) => ({ x, i })).filter(({ x }) => !r || (x.a < r.b && x.b > r.a)); return (all.length ? all : ps.map((x, i) => ({ x, i }))).reduce((m, q) => (room(q.x, q.i) > room(m.x, m.i) + BEAT ? q : m)).x;
  }
  respond() {
    const w = this.who; if (!w) { this.show('add'); return; } this.mate = w.id; if (this.first) { this.theyStart(); return; } const h = this.heard, p = this.target(); if (!h || !p) { this.say('先說一句，他們才有東西可以回答', 'info', { label: '換你說', run: () => this.speak() }); return; }
    const ps = this.s.phrases(h.id), next = ps[ps.findIndex((x) => x.id === p.id) + 1]?.a ?? this.g.len, range = this.how === 'rest' ? { a: Math.floor(p.b / BEAT) * BEAT, b: Math.max(next, Math.min(this.g.len, p.b + BAR)) } : { a: p.a, b: this.g.len };
    this.pose('reply', w.id, range, (s, seed) => s.ask({ who: w.id, to: { voice: h.id, range: { a: p.a, b: p.b } }, range, seed, n: 4, ...(this.how ? { reply: this.how } : {}), ...(this.wait !== null ? { wait: this.wait } : {}), ...(this.length !== null ? { length: this.length } : {}) }), { fit: true });
  }
  /** The other way round: they bring a sentence and you answer it. */
  theyStart() {
    const w = this.who; if (!w) return; const h = this.w.voices.find((v) => v.player === null), L = 2 * BAR, len = this.g.len, free = (a: number) => !h?.notes.some((n) => n.t < a + L && n.t + n.d > a), spots = Array.from({ length: Math.max(1, Math.floor(len / BAR) - 1) }, (_, i) => i * BAR), a = this.range?.a ?? spots.find((x) => x % L === 0 && free(x)) ?? spots.find(free) ?? 0, range = this.range ?? { a, b: Math.min(len, a + L) };
    this.pose('first', w.id, range, (s, seed) => s.ask({ who: w.id, seat: 'melody', range, seed, n: 3 }), { took: () => { const me = this.w.voices.find((v) => v.player === null); if (!me) return; this.focus = me.id; const b = Math.min(this.g.len, range.b + L); this.say('他們說完了，換你', 'info', { label: '彈一句', run: () => { if (range.b < b) this.range = { a: range.b, b }; this.speak(); } }); } });
  }
  private along(key: string, x: Parameters<Session['ask']>[0]) { const w = this.who, h = this.heard; if (!w) { this.show('add'); return; } if (!h) { this.say('要先有另一個聲部，才談得上關係', 'warn'); return; } this.mate = w.id; const range = this.scope; this.pose(key, w.id, range, (s, seed) => s.ask({ who: w.id, to: { voice: h.id }, range, seed, n: 4, ...x })); }
  relate(relation: Parameters<Session['ask']>[0] extends infer R ? (R extends { relation?: infer Q } ? Q : never) : never) { this.along(`rel-${relation}`, { relation }); }
  grow(garden: Parameters<Session['ask']>[0] extends infer R ? (R extends { garden?: infer Q } ? Q : never) : never) { this.along(`gar-${garden}`, { garden, rule: this.settings.rule }); }
  attract() { this.along('magnet', { magnet: this.magnet }); }
  order(id: Parameters<Session['order']>[0]) {
    const x = this.idea?.take ? this.idea : null, f = this.voice(), w = x ? this.voice(x.who) : f?.player !== null ? f : this.who; if (!w) { this.show('add'); return; } const range = x ? x.range : this.scope; this.mate = w.id;
    this.pose(`ord-${id}`, w.id, range, (s, seed) => s.order(id, { who: w.id, range, seed, ...(this.heardBy(w.id) ? { to: { voice: this.heardBy(w.id)! } } : {}), ...(x ? { take: x.id } : {}) }));
  }
  heardBy(id: string) { const vs = this.w.voices.filter((v) => v.id !== id && v.notes.length); return (vs.find((v) => v.player === null) ?? vs.find((v) => v.role === 'melody') ?? vs[0])?.id; }
  makeRoom(way: Parameters<Session['makeRoom']>[0]) { const w = this.voice(); if (!w) return; const range = this.scope, h = this.heardBy(w.id); this.pose(`room-${way}`, w.id, range, (s, seed) => s.makeRoom(way, { who: w.id, range, seed, ...(h ? { to: { voice: h } } : {}) })); }
  quote(memory: string, how: Parameters<Session['quote']>[1]) { const w = this.who ?? this.voice(); if (!w) return; const m = this.w.memory.find((x) => x.id === memory), L = m ? Math.max(BAR, Math.ceil((m.range.b - m.range.a) / BAR) * BAR) : BAR, free = (a: number) => !w.notes.some((n) => n.t < a + L && n.t + n.d > a), at = this.range?.a ?? Array.from({ length: Math.floor(this.g.len / BAR) }, (_, i) => i * BAR).find((a) => a + L <= this.g.len && free(a)) ?? Math.max(0, this.g.len - L), range = this.range ?? { a: at, b: Math.min(this.g.len, at + (how === 'grow' || how === 'extend' ? L * 2 : L)) }; this.pose(`quo-${memory}`, w.id, range, (s, seed) => s.quote(memory, how, { who: w.id, range, seed })); }
  tryTurns(turns: Turn[], name: string, why: string) { const z = this.s.tryTurns(turns); this.offer({ key: 'turns', range: whole(this.g), items: [{ id: 'turns', name, why: z.notes[0] ?? why, who: this.focus, range: whole(this.g), world: { ground: this.g, voices: z.voices, turns } }] }); }

  longer() { this.line = null; this.commit(longer(this.w), '接長'); }

  // ── who is in the room ──
  addVoice(x: VoiceInit, label = '加入一位') { const talk = this.w.voices.filter((v) => v.role !== 'bass' && v.role !== 'harmony' && v.role !== 'pad'); if (talk.length >= 4 && x.role !== 'bass' && x.role !== 'harmony') { this.say('房間裡最多四個旋律聲部，再多就聽不清楚誰在說話了', 'warn'); return null; } const v = this.act(label, (s) => s.addVoice(x)); this.focusOn(v.id); return v; }
  leave(id: string) { const v = this.voice(id); if (!v) return; if (v.lock) { this.say(`「${v.name}」鎖住了，先解鎖才能請他們離開`, 'warn'); return; } if (this.w.voices.length < 2) { this.say('房間裡至少要有一個人', 'warn'); return; } this.close(false); const s = this.s, r = s.removeVoice(id); if (!r.ok) { this.say(r.note ?? '現在不能離開', 'warn'); return; } this.dlg = null; const j = this.w.jam; this.commit({ ...(s.project as Work), ...(j ? { jam: { ...j, seats: j.seats.filter((x) => x.voice !== id) } } : {}) }, `${v.name}離開`); this.say(`${v.name}離開了`, 'info', { label: '復原', run: () => this.undo() }); }
  setVoice(id: string, x: Parameters<Session['setVoice']>[1], label: string) { this.act(label, (s) => s.setVoice(id, x)); }
  flip(id: string, k: 'muted' | 'solo') { this.quietly({ ...this.w, voices: this.w.voices.map((v) => (v.id === id ? { ...v, [k]: !v[k] } : v)) }); }
  /** Parts of the song step out and come back, untouched. */
  park(id: string) { const w = this.w, g = w.ground, p = parkedHere(w).find((l) => l.id === id); if (p) { this.commit({ ...w, parked: w.parked.filter((l) => l !== p), ground: p.role === 'bass' && !g.bass ? { ...g, bass: p } : { ...g, backing: [...g.backing, p] } }, `${p.name}回來`); return; } const l = g.bass?.id === id ? g.bass : g.backing.find((x) => x.id === id); if (l) this.commit({ ...w, parked: [...w.parked, l], ground: { ...g, bass: g.bass?.id === id ? null : g.bass, backing: g.backing.filter((x) => x.id !== id) } }, `${l.name}先退場`); }
  /** The song's own bass (or another part) takes a seat and can be talked to. */
  invite(id: string) { const w = this.w, g = w.ground, l = g.bass?.id === id ? g.bass : g.backing.find((x) => x.id === id); if (!l) return; const v = { ...l, player: l.role === 'bass' ? 'guardian' : 'romantic', lock: false, held: [], muted: false, solo: false } as Voice; this.commit({ ...w, voices: [...w.voices, v], ground: { ...g, bass: g.bass?.id === id ? null : g.bass, backing: g.backing.filter((x) => x.id !== id) } }, `${l.name}加入對話`); this.focusOn(id); }

  // ── your own sentence, from the keys ──
  speak() { const me = this.voice()?.player === null ? this.voice() : this.w.voices.find((v) => v.player === null); if (!me) { const v = this.act('你加入', (s) => s.addVoice({ id: 'you', name: '你', role: 'melody', player: null, inst: sound('snd-felt-piano') })); this.focus = v.id; } else this.focus = me.id; if (me?.lock) { this.say(`「${me.name}」鎖住了，先解鎖才能改`, 'warn'); return; } this.close(false); this.saying = true; const mid = me?.notes.length ? me.notes.reduce((s, n) => s + n.p, 0) / me.notes.length : 67; this.keysFrom = Math.max(24, Math.min(84, Math.floor((mid - 7) / 12) * 12)); this.emit(); }
  stopSaying(save = true) { if (this.rec) this.recEnd(save); this.saying = false; }
  press(p: number, v: number) { const me = this.voice(); if (!me) return; this.band.press(me.inst, p, v, this.g.bpm); if (this.rec && this.playing) this.rec.held.set(p, { t: this.band.position(), v, at: this.band.now }); }
  release(p: number) { this.band.release(p); const r = this.rec, h = r?.held.get(p); if (!r || !h) return; r.held.delete(p); const d = ((this.band.now - h.at) * this.g.bpm * BEAT) / 60, on = this.recSnap(h.t); if (r.range && (on < r.range.a - 60 || on >= r.range.b)) return; const n = note(on, Math.max(200, Math.round(d / 240) * 240 - 20), p, h.v); r.notes = sortNotes([...r.notes.filter((x) => Math.abs(x.t - on) > 60), n]).map((x, i, a) => (a[i + 1] && x.t + x.d > a[i + 1].t ? { ...x, d: a[i + 1].t - x.t } : x)); this.emit(); }
  private recSnap(t: number) { const q = Math.round(t / 240) * 240; return swing(q >= this.g.len ? 0 : q, this.g.feel); }
  async recStart() { if (!this.voice()) return; const r = this.range; this.rec = { notes: [], held: new Map(), range: r }; this.loopAt = r ? [Math.max(0, r.a - BAR), r.b] : [0, this.g.len]; await this.play(this.loopAt[0]); if (!this.playing) this.rec = null; this.emit(); }
  recEnd(save = true) { const r = this.rec, me = this.voice(); this.rec = null; this.loopAt = null; if (!r || !me) return; for (const p of [...r.held.keys()]) this.band.release(p); if (save && r.notes.length) { const a = Math.floor(r.notes[0].t / BAR) * BAR, b = Math.min(this.g.len, Math.ceil(Math.max(...r.notes.map((n) => n.t + n.d)) / BAR) * BAR), x = this.act('你說了一句', (s) => s.say(r.notes, { voice: me.id, name: `你說的第 ${this.w.memory.filter((m) => m.kind === 'yours').length + 1} 句`, range: r.range ?? { a, b } })); this.say(x.note ?? `記下 ${r.notes.length} 個音`, x.ok ? 'info' : 'warn', { label: '請他們回答', run: () => { this.line = null; this.saying = false; this.respond(); } }); } this.loop_(); this.refresh(); this.emit(); }

  // ── hearing ──
  plan = () => { const x = this.idea, w = this.world(), r = this.rec, vs = r ? w.voices.map((v) => (v.id === this.focus ? merge(v, { notes: [] }, r.range ?? whole(w.ground)) : v)) : w.voices; return planOf({ ...w, voices: vs }, { only: this.only, ...(this.bare ? { dry: 'voices' as const } : {}), ...(x?.inst ? { inst: { [x.who]: x.inst } } : {}) }); };
  refresh() { if (this.playing) this.band.refresh(); }
  get loopRange(): [number, number] | null { if (this.loopAt) return this.loopAt; const r = this.range; return r ? [r.a, r.b] : this.settings.loop ? [0, this.world().ground.len] : null; }
  async play(at?: number) { const l = this.loopRange; if (!(await this.band.play(this.plan, at ?? l?.[0] ?? 0, l))) this.say('瀏覽器沒有讓聲音開始，再按一次播放', 'warn'); this.emit(); }
  stop() { if (this.rec) this.recEnd(); this.band.stop(); this.emit(); }
  toggle() { if (this.playing) this.stop(); else void this.play(); }
  loop() { this.setting({ loop: !this.settings.loop }); this.loop_(); }
  private loop_() { if (this.playing) this.band.setLoop(this.loopRange); }
  private rt: ReturnType<typeof setTimeout> | undefined;
  stretch(r: Range | null) { this.range = r; clearTimeout(this.rt); this.rt = setTimeout(() => this.loop_(), 220); this.emit(); }
  hearOnly(ids: string[] | null) { this.only = ids; if (this.playing) this.refresh(); else void this.play(this.range?.a ?? 0); this.emit(); }
  tap(voice: string, p: number, v: number) { const x = this.voice(voice); if (x && !this.playing) void this.band.tap(x.inst, p, 0.35, v, this.g.bpm); }
  private litKey = ''; private lit = new Set<string>();
  getLit = (): Set<string> => { const ids = this.playing ? this.band.sounding().filter((x) => (x.off ?? Infinity) > this.band.now).map((x) => x.id) : [], k = ids.join('|'); if (k !== this.litKey) { this.litKey = k; this.lit = new Set(ids); } return this.lit; };
  getPos = (): number | null => (this.playing ? this.band.position() : null);
  getSec = () => ((this.playing ? this.band.position() : 0) / BEAT) * (60 / this.g.bpm);
  async start() { const last = this.settings.last; if (!last) return; const p = await this.works.load(last).catch(() => null); if (!p) return; const { readWork } = await import('./work'), r = readWork(p); if (r.ok) { this.main.reset(r.work); this.reset(); this.touched = true; this.saved = 'saved'; this.emit(); } }
}
const wmf = (w: Work) => { try { return projectOf(w).project; } catch { return null; } };
export const same = (ns: Note[]) => ns.map((n) => `${n.t},${n.d},${n.p}`).join(';');
export { barsText };
export const store = new Store();
