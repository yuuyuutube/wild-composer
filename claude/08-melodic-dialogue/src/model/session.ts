/**
 * The stable front door (§26, §27): a rehearsal without any screen. The studio, a test or a story can all use it the same way.
 * Asking never changes the music; only say / accept / useTurns / restoreRound / rest / removeVoice / setGround do, and each of them leaves the earlier version in memory or in a round.
 * Everything it holds is plain JSON (`project`). Same project + same request = same answers. The clock is only used for "saved at" stamps.
 */
import { allLanes, note as makeNote, sortNotes, toProject } from '@kit/ground';
import { fromTimbre, readInstrument, type Instrument } from '@kit/instrument';
import { readProfile, type Seat } from '@kit/profile';
import { BAR, MAJOR, mod } from '@kit/theory';
import type { Plan } from '@kit/play';
import type { Ground, Hit, Lane, LaneRole, Note } from '@kit/types';
import { soundById } from '@sound/library';
import { proposals } from './band';
import { apart, joinPhrases, likeness, listen, moveCut, motifOf, nameMotif, phrasesOf, splitPhrase } from './listen';
import { obey, perBar, type Proof } from './orders';
import { drawn } from './magnet';
import { quoteOf, recall, remember, type NewMemory, type QuoteHow, type Recalled, type Want } from './memory';
import { clamp, end, hash, isHeld, merge, voiceOf } from './pen';
import { PLAYERS, reactAs } from './players';
import { evolve, type EvolveId, type Evolved } from './evolve';
import { makeRoom, readSpace, type SpaceId, type SpaceReport } from './space';
import { applyTurns, sectionsOf, turnsFor, type Applied, type TurnSection } from './turns';
import type { Ask, Listening, Magnet, Memory, Motif, Offer, OrderId, Phrase, Profile, Range, Relation, Reply, Round, StyleRule, GardenId, TalkProject, Take, Turn, Voice } from './types';

export const TALK_FORMAT = 'claude-melodic-dialogue', TALK_VERSION = '1.0.0';
export type Clock = () => number;
/** What a voice is asked for. Everything is optional: without a player it uses the voice's own, without a range the whole song. */
export interface Request { who?: string; player?: string | Profile; range?: Range; to?: { voice: string; range?: Range }; reply?: Reply; relation?: Relation; garden?: GardenId; rule?: StyleRule; magnet?: Magnet; motif?: Motif; wait?: number; length?: number; seat?: Seat; n?: number; seed?: number }
/** `note` says why there are fewer takes than asked for, or none. `proof` measures what an order changed. */
export interface Answered { ok: boolean; takes: Take[]; note?: string; proof?: Proof[]; quiet?: string[]; turns?: Turn[] }
export interface Done { ok: boolean; note?: string; memory?: string }
export interface VoiceInit { id: string; name?: string; role?: LaneRole; player?: string | null; inst?: Instrument; notes?: Note[]; gain?: number; pan?: number }

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x), num = (x: unknown, d: number) => (typeof x === 'number' && Number.isFinite(x) ? x : d);
export const makeVoice = (x: VoiceInit): Voice => ({ id: x.id, name: (x.name ?? (x.player === null ? '你' : x.id)).slice(0, 40), role: x.role ?? 'answer', inst: x.inst ?? fromTimbre('amber')!, notes: sortNotes(x.notes ?? []), gain: x.gain ?? 0.8, pan: x.pan ?? 0, player: x.player ?? null, lock: false, held: [], muted: false, solo: false });

/** What this project taught a player: kinds of answers that were passed over come less often, the ones that were taken more often. Only from real memories. */
export function taught(p: Profile, memory: Memory[]): Profile {
  const likes = { ...p.reply.likes }; let any = false; for (const m of memory) { if (m.by !== p.id || !m.from) continue; const k = m.from.split('-')[0] as Reply; if (!(k in likes)) continue; const f = m.kind === 'passed' ? 0.65 : m.kind === 'took' || m.kind === 'liked' ? 1.15 : 1; if (f !== 1) { likes[k] = clamp((likes[k] ?? 0) * f, (p.reply.likes[k] ?? 0) * 0.25, Math.min(1.5, (p.reply.likes[k] ?? 0) * 1.6)); any = true; } } return any ? { ...p, reply: { ...p.reply, likes } } : p;
}

export class Session {
  /** The whole rehearsal as plain data. Replaced, never edited in place, so an old reference stays valid (undo, compare). */
  project: TalkProject;
  private readonly clock: Clock;
  constructor(project: TalkProject, clock: Clock = () => Date.now()) { this.project = project; this.clock = clock; }

  static create(o: { ground: Ground; voices?: VoiceInit[]; players?: Profile[]; title?: string; id?: string; clock?: Clock }): Session {
    const clock = o.clock ?? (() => Date.now()), g: Ground = { ...o.ground, drums: [...o.ground.drums] }, vs = (o.voices ?? [{ id: 'you', role: 'melody' as const, player: null }]).map(makeVoice);
    const s = new Session({ format: TALK_FORMAT, version: TALK_VERSION, id: o.id ?? `talk-${hash(g.id, clock())}`, title: o.title ?? g.title, updatedAt: clock(), ground: g, voices: vs, turns: [], memory: [], rounds: [], round: null, heard: { phrases: {}, motifs: [] }, players: Object.fromEntries((o.players ?? []).map((p) => [p.id, p])), offers: [] }, clock);
    for (const v of vs) if (v.notes.length) s.keep({ kind: v.player === null ? 'yours' : 'took', by: v.player, name: v.player === null ? '一開始的旋律' : `${v.name}的開頭`, notes: v.notes, range: { a: 0, b: g.len }, voice: v.id }); return s;
  }
  /** Opens a saved project (text or object). `fixed` lists what had to be repaired; nothing is dropped silently. */
  static open(input: unknown, clock?: Clock): { ok: true; session: Session; fixed: string[] } | { ok: false; error: string } { const r = readTalk(input); return r.ok ? { ok: true, session: new Session(r.project, clock), fixed: r.fixed } : r; }

  // ── reading ──
  voice(id: string): Voice | undefined { return this.project.voices.find((v) => v.id === id); }
  player(id: string): Profile | undefined { return this.project.players[id] ?? PLAYERS.find((p) => p.id === id); }
  /** The person's own voice, else the first melody. */
  get yours(): Voice | undefined { return this.project.voices.find((v) => v.player === null) ?? this.project.voices.find((v) => v.role === 'melody'); }
  analyse(): Listening { const p = this.project; return listen(p.ground, p.voices, p.heard); }
  space(range?: Range): SpaceReport { return readSpace(this.project.ground, this.project.voices, range); }
  recall(w: Want = {}): Recalled { return recall(this.project.memory, { ground: this.project.ground, ...w }); }
  offer(id: string): Offer | undefined { return this.project.offers?.find((o) => o.take.id === id); }
  /** How two takes (or a take and a voice's notes) differ, in numbers. */
  compare(a: Take, b: Take): { different: number; alike: number; perBar: [number, number]; mean: [number, number] } { const g = this.project.ground, all = [...a.notes, ...b.notes], r = all.length ? { a: Math.min(...all.map((n) => n.t)), b: Math.max(...all.map(end)) } : { a: 0, b: BAR }, avg = (ns: Note[]) => (ns.length ? Math.round((ns.reduce((x, n) => x + n.p, 0) / ns.length) * 10) / 10 : 0); return { different: a.notes.length && b.notes.length ? Math.round(apart(a.notes, b.notes, g) * 100) / 100 : a.notes.length === b.notes.length ? 0 : 1, alike: a.notes.length && b.notes.length ? Math.round(likeness(a.notes, b.notes, g) * 100) / 100 : 0, perBar: [Math.round(perBar(a.notes, r) * 10) / 10, Math.round(perBar(b.notes, r) * 10) / 10], mean: [avg(a.notes), avg(b.notes)] }; }

  // ── asking: nothing here changes the music ──
  private askOf(w: Request): { ask: Ask } | { note: string } {
    const p = this.project, vs = p.voices, who = w.who ?? vs.find((v) => v.player !== null && v.role === 'answer')?.id ?? vs.find((v) => v.player !== null)?.id; const v = who ? voiceOf({ voices: vs }, who) : undefined; if (!v) return { note: '還沒有人可以回答，先請一位樂手進來' };
    const prof = typeof w.player === 'object' ? w.player : this.player(w.player ?? v.player ?? 'listener'); if (!prof) return { note: `找不到樂手「${String(w.player ?? v.player)}」` };
    const range = w.range ? { a: clamp(Math.round(w.range.a), 0, p.ground.len), b: clamp(Math.round(w.range.b), 0, p.ground.len) } : { a: 0, b: p.ground.len }, src = w.to?.voice ?? vs.find((x) => x.id !== v.id && x.player === null && x.notes.length)?.id, heard = src ? this.voice(src) : undefined;
    let to: Ask['to']; if (heard) { if (w.to?.range) to = { voice: heard.id, range: w.to.range }; else if (!w.relation && !w.garden && !w.magnet && !w.seat) { // the last thing they said before the range has room to answer
        const ps = this.phrases(heard.id).filter((x) => x.a < range.b - BAR / 4), q = ps.filter((x) => x.b <= range.a + BAR / 4).at(-1) ?? ps.filter((x) => x.b < range.b - BAR / 2).at(-1) ?? ps[0]; if (q) to = { voice: heard.id, range: { a: q.a, b: q.b } }; } else to = { voice: heard.id, range }; }
    const { reply, relation, garden, rule, magnet, motif, wait, length } = w; return { ask: { ground: p.ground, voices: vs, who: v.id, range, player: taught(prof, p.memory), ...(to ? { to } : {}), ...(reply ? { reply } : {}), ...(relation ? { relation } : {}), ...(garden ? { garden } : {}), ...(rule ? { rule } : {}), ...(magnet ? { magnet } : {}), ...(motif ? { motif } : {}), ...(wait !== undefined ? { wait } : {}), ...(length !== undefined ? { length } : {}), seed: w.seed ?? (Number.parseInt(hash(p.id, p.memory.length), 36) % 1000003) } };
  }
  private show(z: { takes: Take[]; note?: string; proof?: Proof[]; quiet?: string[]; turns?: Turn[] }, who: string, range: Range): Answered { const was = (this.project.offers ?? []).filter((o) => !z.takes.some((t) => t.id === o.take.id)); if (z.takes.length) this.set({ offers: [...was, ...z.takes.map((take): Offer => ({ take, who, range, ...(z.quiet?.length ? { quiet: z.quiet } : {}) }))].slice(-24) }, false); return { ok: z.takes.length > 0 || !!z.turns?.length, ...z }; }
  /** Takes from one player: an answer by default, or a relation, a garden rule, a seat of the band, or whatever the magnets ask for. */
  ask(w: Request = {}): Answered {
    const q = this.askOf(w); if ('note' in q) return { ok: false, takes: [], note: q.note }; const a = q.ask, n = w.n ?? 3;
    if (w.seat) return this.show(proposals(w.seat, a.player, { ground: a.ground, voices: a.voices, range: a.range, seed: a.seed, who: a.who, magnet: a.magnet, lead: a.to?.voice }, { n }), a.who, a.range);
    if (w.relation || w.garden || (w.magnet && !w.reply)) { const z = drawn(a); return this.show({ ...z, takes: z.takes.slice(0, n) }, a.who, a.range); } return this.show(reactAs(a.player, a, { n }), a.who, a.range);
  }
  /** A sentence from the band leader, about a take (by id) or about what a voice plays now. */
  order(id: OrderId, w: Request & { take?: string } = {}): Answered { const o = w.take ? this.offer(w.take) : undefined; if (w.take && !o) return { ok: false, takes: [], note: '找不到這個候選，可能已經決定過了' }; const q = this.askOf({ ...w, who: w.who ?? o?.who, range: w.range ?? o?.range }); if ('note' in q) return { ok: false, takes: [], note: q.note }; return this.show(obey(q.ask, o?.take ?? voiceOf(q.ask, q.ask.who)!, id, this.project.memory), q.ask.who, q.ask.range); }
  makeRoom(way: SpaceId, w: Request = {}): Answered { const q = this.askOf(w); if ('note' in q) return { ok: false, takes: [], note: q.note }; return this.show(makeRoom(q.ask, way), q.ask.who, q.ask.range); }
  /** Brings back something that really happened here. */
  quote(memoryId: string, how: QuoteHow = 'same', w: Request = {}): Answered { const q = this.askOf(w); if ('note' in q) return { ok: false, takes: [], note: q.note }; const z = quoteOf(q.ask, this.project.memory.find((m) => m.id === memoryId), how); return this.show({ takes: z.take ? [z.take] : [], ...(z.note ? { note: z.note } : {}) }, q.ask.who, q.ask.range); }
  evolve(way: EvolveId, pair: [string, string], range?: Range): Evolved { const p = this.project, pr = pair.map((id) => { const v = this.voice(id); return this.player(v?.player ?? 'listener') ?? PLAYERS[0]; }) as [Profile, Profile]; return evolve({ ground: p.ground, voices: p.voices, pair, range: range ?? { a: 0, b: p.ground.len }, players: pr, seed: Number.parseInt(hash(p.id, p.memory.length), 36) % 1000003, parent: p.round }, way); }

  // ── deciding ──
  /** Puts a take into the music. Locked and held notes stay; the version before is remembered first, so「回到前一個版本」always has something real. */
  accept(takeId: string, o: { quiet?: boolean; /** Also take the suggested sound (`true`), or this one. Only when asked: a take never changes a sound by itself. */ sound?: boolean | Instrument } = {}): Done {
    const x = this.offer(takeId); if (!x) return { ok: false, note: '找不到這個候選，可能已經決定過了' }; const v = this.voice(x.who), t = x.take, by = t.by || null;
    if (t.hits) { const g = this.project.ground, was = g.drums.filter((h) => h.t >= x.range.a && h.t < x.range.b); if (was.length) this.keep({ kind: 'took', by: null, name: '前一個版本的鼓', notes: [], hits: was, range: x.range, voice: x.who }); this.set({ ground: { ...g, drums: [...g.drums.filter((h) => h.t < x.range.a || h.t >= x.range.b), ...t.hits].sort((p, q) => p.t - q.t) } }); const m = this.keep({ kind: 'took', by, name: t.name, notes: [], hits: t.hits, range: x.range, voice: x.who, from: t.id }); this.drop(takeId); return { ok: true, memory: m.id }; }
    if (!v) return { ok: false, note: '這個聲部已經不在了' }; if (v.lock) return { ok: false, note: `「${v.name}」鎖住了，先解鎖才能改` }; const inside = (ns: Note[]) => ns.filter((n) => n.t >= x.range.a && n.t < x.range.b), was = inside(v.notes); if (was.length) this.keep({ kind: v.player === null ? 'yours' : 'took', by: v.player, name: '前一個版本', notes: was, range: x.range, voice: v.id });
    const inst = typeof o.sound === 'object' ? o.sound : o.sound && t.sound ? soundById(t.sound) : null, lost = o.sound === true && !inst ? (t.sound ? `找不到聲音「${t.sound}」，沿用原本的` : '這個候選沒有建議聲音，沿用原本的') : undefined;
    const w = { ...merge(v, t, x.range), ...(inst ? { inst: structuredClone(inst) as Instrument } : {}) }; this.set({ voices: this.project.voices.map((y) => (y.id === v.id ? w : y)) }); const m = this.keep({ kind: 'took', by, name: t.name, notes: inside(w.notes), range: x.range, voice: v.id, from: t.id }); if (o.quiet && x.quiet?.length) this.rest(x.quiet.filter((id) => id !== v.id), x.range); this.drop(takeId); return { ok: true, memory: m.id, ...(lost ? { note: lost } : {}) };
  }
  /** Not this time. The take is remembered as passed over, so it can still be quoted, and this kind comes a little less often. */
  reject(takeId: string): Done { const x = this.offer(takeId); if (!x) return { ok: false, note: '找不到這個候選，可能已經決定過了' }; const m = this.keep({ kind: 'passed', by: x.take.by, name: x.take.name, notes: x.take.notes, ...(x.take.hits ? { hits: x.take.hits } : {}), range: x.range, voice: x.who, from: x.take.id }); this.drop(takeId); return { ok: true, memory: m.id }; }
  /** Keeps a take or a remembered thing for later without using it. */
  collect(id: string, kind: 'liked' | 'kept' = 'kept'): Done { const x = this.offer(id), old = this.project.memory.find((m) => m.id === id); if (!x && !old) return { ok: false, note: '找不到要收藏的東西' }; const m = this.keep(x ? { kind, by: x.take.by, name: x.take.name, notes: x.take.notes, ...(x.take.hits ? { hits: x.take.hits } : {}), range: x.range, voice: x.who, from: x.take.id } : { ...old!, kind, at: undefined, from: old!.id }); return { ok: true, memory: m.id }; }

  // ── playing ──
  /** The person plays something: it replaces their own notes in this range and is remembered as theirs. */
  say(notes: Array<Pick<Note, 't' | 'd' | 'p'> & Partial<Note>>, o: { voice?: string; name?: string; range?: Range } = {}): Done {
    const v = o.voice ? this.voice(o.voice) : this.yours; if (!v) return { ok: false, note: '找不到這個聲部' }; if (v.lock) return { ok: false, note: `「${v.name}」鎖住了，先解鎖才能改` }; const g = this.project.ground, ns = notes.filter((n) => Number.isFinite(n.t) && Number.isFinite(n.p) && n.d > 0 && n.t >= 0 && n.t < g.len); if (!ns.length) return { ok: false, note: '沒有收到音' };
    const k = this.project.memory.length + 1, made = sortNotes(ns.map((n, i) => ({ ...makeNote(n.t, Math.min(n.d, g.len - n.t), clamp(n.p, 0, 127), clamp(n.v ?? 0.75, 0.01, 1)), ...(n.c ? { c: n.c } : {}), ...(n.art ? { art: n.art } : {}), id: n.id ?? `say-${k}.${i + 1}` }))), r = o.range ?? { a: Math.floor(made[0].t / BAR) * BAR, b: Math.min(g.len, Math.ceil(Math.max(...made.map(end)) / BAR) * BAR) };
    const was = v.notes.filter((n) => n.t >= r.a && n.t < r.b); if (was.length) this.keep({ kind: 'yours', by: v.player, name: '前一個版本', notes: was, range: r, voice: v.id }); const w = merge(v, { notes: made }, r); this.set({ voices: this.project.voices.map((x) => (x.id === v.id ? w : x)) }); const m = this.keep({ kind: 'yours', by: null, name: o.name ?? '你說的話', notes: w.notes.filter((n) => n.t >= r.a && n.t < r.b), range: r, voice: v.id }); return { ok: true, memory: m.id, ...(made.length > w.notes.filter((n) => made.some((y) => y.id === n.id)).length ? { note: '有些音碰到鎖住的地方，沒有放進去' } : {}) };
  }
  addVoice(x: VoiceInit): Voice { let id = x.id, k = 2; while (this.voice(id)) id = `${x.id}-${k++}`; const v = makeVoice({ ...x, id, name: x.name ?? (x.player ? this.player(x.player)?.name : undefined) }); this.set({ voices: [...this.project.voices, v] }); return v; }
  addPlayer(p: unknown): Done { const r = readProfile(p); if (!r.ok) return { ok: false, note: r.error }; this.set({ players: { ...this.project.players, [r.profile.id]: r.profile } }); return { ok: true }; }
  setVoice(id: string, x: Partial<Pick<Voice, 'name' | 'lock' | 'muted' | 'solo' | 'gain' | 'pan' | 'inst' | 'player' | 'held' | 'role'>>): void { this.set({ voices: this.project.voices.map((v) => (v.id === id ? { ...v, ...x } : v)) }); }
  /** Someone leaves. What they played stays in memory; turns, corrections and open takes of theirs go. */
  removeVoice(id: string): Done {
    const p = this.project, v = this.voice(id); if (!v) return { ok: false, note: '找不到這個聲部' }; if (v.lock || v.notes.some((n) => isHeld(v, n))) return { ok: false, note: `「${v.name}」有鎖住的音，先解鎖才能移除` };
    const m = v.notes.length ? this.keep({ kind: v.player === null ? 'yours' : 'took', by: v.player, name: `${v.name}離開之前`.slice(0, 60), notes: v.notes, range: { a: 0, b: p.ground.len }, voice: id }) : undefined, { [id]: _gone, ...phrases } = p.heard.phrases; void _gone;
    this.set({ voices: p.voices.filter((x) => x.id !== id), turns: p.turns.filter((t) => t.lead !== id).map((t) => (t.quiet.includes(id) ? { ...t, quiet: t.quiet.filter((q) => q !== id) } : t)), heard: { ...p.heard, phrases }, offers: (p.offers ?? []).filter((o) => o.who !== id) }); return { ok: true, ...(m ? { memory: m.id } : {}) };
  }
  setTitle(title: string): Done { const t = title.trim().slice(0, 80); if (!t) return { ok: false, note: '標題不能是空的' }; if (t !== this.project.title) this.set({ title: t }); return { ok: true }; }
  /**
   * Another background (song, chords, tempo, drums) under the same voices. Notes do not move and are not transposed; notes past a shorter end are cut.
   * The version before is saved as a round together with its own background, so `restoreRound` brings both back.
   */
  setGround(next: Ground): Done {
    const p = this.project, g = p.ground; if (!(next.len > 0)) return { ok: false, note: '這個背景沒有長度，換不過去' }; if (JSON.stringify(next) === JSON.stringify(g)) return { ok: true };
    const over = (v: Voice) => v.notes.filter((n) => end(n) > next.len), stuck = p.voices.find((v) => over(v).some((n) => isHeld(v, n))); if (stuck) return { ok: false, note: `新的背景比較短，會切到「${stuck.name}」鎖住的音，先解鎖或選長一點的` };
    if (!this.saved()) this.saveRound('換背景之前'); let cut = 0; const voices = this.project.voices.map((v) => { const n = over(v).length; if (!n) return v; cut += n; return { ...v, notes: v.notes.flatMap((x) => (x.t >= next.len - 60 ? [] : [end(x) > next.len ? { ...x, d: next.len - x.t } : x])), held: v.held.filter((h) => h.a < next.len) }; });
    this.shift(next); const phrases = Object.fromEntries(Object.entries(p.heard.phrases).filter(([id]) => voices.find((v) => v.id === id) === p.voices.find((v) => v.id === id)));
    this.set({ voices, turns: p.turns.filter((t) => t.a < next.len).map((t) => (t.b > next.len ? { ...t, b: next.len } : t)), heard: { ...p.heard, phrases }, offers: [], round: null }); const say = [cut ? `新的背景比較短，${cut} 個音被切掉或縮短` : '', next.key.root !== g.key.root || next.key.scale.join() !== g.key.scale.join() ? '調性不同，音高沒有移動' : '', next.feel !== g.feel ? '律動不同，音的位置沒有移動' : ''].filter(Boolean); return { ok: true, ...(say.length ? { note: say.join('；') } : {}) };
  }
  /** Changes the background and keeps every saved round tied to the one it was played over. */
  private shift(next: Ground, from?: string): void {
    const p = this.project, key = `ground-${hash(p.ground)}`, { [from ?? '']: _back, ...rest } = p.grounds ?? {}; void _back;
    const rounds = p.rounds.map((r): Round => { if (from && r.ground === from) { const { ground: _g, ...x } = r; void _g; return x; } return r.ground ? r : { ...r, ground: key }; }), used = new Set(rounds.map((r) => r.ground)); this.set({ ground: next, rounds, grounds: Object.fromEntries(Object.entries({ ...rest, [key]: p.ground }).filter(([k]) => used.has(k))) });
  }
  /** Voices rest here; what they played is remembered. Locked and held notes keep sounding. */
  rest(ids: string[], range: Range): void { for (const id of ids) { const v = this.voice(id); if (!v || v.lock) continue; const off = v.notes.filter((n) => n.t >= range.a && n.t < range.b); if (!off.length) continue; this.keep({ kind: v.player === null ? 'yours' : 'took', by: v.player, name: '休息之前', notes: off, range, voice: id }); const w = { ...v, notes: v.notes.filter((n) => !off.includes(n) || isHeld(v, n)) }; this.set({ voices: this.project.voices.map((x) => (x.id === id ? w : x)) }); } }

  // ── correcting what was heard ──
  phrases(voiceId: string): Phrase[] { const v = this.voice(voiceId); if (!v) return []; return listen(this.project.ground, [v], this.project.heard).voices[0]?.phrases ?? phrasesOf(v, this.project.ground); }
  private fix(voiceId: string, f: (v: Voice, ps: Phrase[]) => Phrase[]): void { const v = this.voice(voiceId); if (v) this.set({ heard: { ...this.project.heard, phrases: { ...this.project.heard.phrases, [voiceId]: f(v, this.phrases(voiceId)) } } }); }
  splitPhrase(voiceId: string, noteId: string): void { this.fix(voiceId, (v, ps) => splitPhrase(v, this.project.ground, ps, noteId)); }
  joinPhrases(voiceId: string, phraseId: string): void { this.fix(voiceId, (v, ps) => joinPhrases(v, this.project.ground, ps, phraseId)); }
  moveCut(voiceId: string, phraseId: string, noteId: string): void { this.fix(voiceId, (v, ps) => moveCut(v, this.project.ground, ps, phraseId, noteId)); }
  nameMotif(m: Motif, name: string): void { this.set({ heard: { ...this.project.heard, motifs: nameMotif(this.project.heard.motifs, m, name) } }); }
  /** A motif from the notes someone picked. */
  motif(voiceId: string, noteIds: string[], name?: string): Motif | null { const v = this.voice(voiceId); return v ? motifOf(v, this.project.ground, noteIds, name) : null; }

  // ── turns and rounds ──
  planTurns(preset: string, who: [string, string]): Turn[] { return turnsFor(preset, this.project.ground.len, who); }
  /** What the turn line would do. Only a suggestion until `useTurns`. */
  tryTurns(turns: Turn[]): Applied { const p = this.project; return applyTurns({ ground: p.ground, voices: p.voices, players: { ...Object.fromEntries(PLAYERS.map((x) => [x.id, x])), ...p.players }, seed: Number.parseInt(hash(p.id, turns), 36) % 1000003 }, turns); }
  useTurns(turns: Turn[], x: Applied = this.tryTurns(turns)): Done { if (!this.saved()) this.saveRound('換人說話之前'); this.set({ voices: x.voices, turns }); return { ok: true, ...(x.notes.length ? { note: x.notes.join('；') } : {}) }; }
  sections(): TurnSection[] { return sectionsOf(this.project.turns, this.project.voices, this.project.ground.len); }
  /** Is the music right now already kept in a round? */
  saved(): boolean { const p = this.project, now = JSON.stringify([p.voices, p.ground.drums, p.turns]); return p.rounds.some((r) => !r.ground && JSON.stringify([r.voices, r.drums ?? [], r.turns]) === now); }
  saveRound(name?: string, note = ''): Round { const p = this.project; let k = p.rounds.length + 1; while (p.rounds.some((r) => r.id === `round-${k}`)) k++; const r: Round = { id: `round-${k}`, at: this.clock(), name: (name ?? `第 ${k} 次排練`).slice(0, 60), voices: p.voices, drums: p.ground.drums, turns: p.turns, note, parent: p.round }; this.set({ rounds: [...p.rounds, r], round: r.id }); return r; }
  /** Goes back to a round, note for note. What was playing and not saved yet is saved first. */
  restoreRound(id: string): Done { const r = this.project.rounds.find((x) => x.id === id); if (!r) return { ok: false, note: '找不到這次排練的紀錄' }; const keep = !this.saved(); if (keep) this.saveRound('還原之前的版本'); const own = r.ground ? this.project.grounds?.[r.ground] : undefined; if (own) { this.shift(own, r.ground); this.set({ offers: [] }); } this.set({ voices: r.voices, turns: r.turns, round: r.id, ...(r.drums ? { ground: { ...this.project.ground, drums: r.drums } } : {}) }); return { ok: true, ...(keep || (r.ground && !own) ? { note: [keep ? '還沒保存的版本先幫你留成一份紀錄' : '', r.ground && !own ? '當時的背景已經不在了，沿用現在的' : ''].filter(Boolean).join('；') } : {}) }; }
  /** Adds a finished branch (from `evolve`) as a round of its own; the current music stays. */
  addRound(r: Round): void { this.set({ rounds: [...this.project.rounds.filter((x) => x.id !== r.id), { ...r, at: this.clock() }] }); }

  // ── leaving ──
  /** The background's own instruments, without the ones that already became a voice here. */
  private around(): Lane[] { const p = this.project, same = (l: Lane) => p.voices.some((v) => v.id === l.id || (v.notes.length > 0 && v.notes.length === l.notes.length && v.notes.every((n, i) => n.t === l.notes[i].t && n.p === l.notes[i].p))); return allLanes(p.ground).filter((l) => l.notes.length && !same(l)); }
  /** For kit's Band / render. `ground: true` also plays the background's melody, chords and bass. */
  plan(o: { ground?: boolean } = {}): Plan { const p = this.project; return { bpm: p.ground.bpm, len: p.ground.len, lanes: o.ground ? [...p.voices, ...this.around()] : p.voices, drums: p.ground.drums, drumGain: 0.55, mute: p.voices.filter((v) => v.muted).map((v) => v.id), solo: p.voices.filter((v) => v.solo).map((v) => v.id) }; }
  /** The music as a WMF project for the other tools. Players, memory and rounds do not fit in there: `lost` says so. */
  work(o: { ground?: boolean } = {}): ReturnType<typeof toProject> { const p = this.project, z = toProject(p.ground, [...p.voices.filter((v) => v.notes.length), ...(o.ground ? this.around() : [])], { title: p.title, id: p.id.slice(0, 80) }); return { ...z, lost: [...z.lost, '樂手的個性、記憶與排練紀錄（請存成對話專案）'] }; }
  save(): string { return `${JSON.stringify(this.project)}\n`; }
  private keep(x: NewMemory): Memory { const r = remember(this.project.memory, x); this.set({ memory: r.memory }); return r.item; }
  private drop(id: string): void { this.set({ offers: (this.project.offers ?? []).filter((o) => o.take.id !== id) }, false); }
  private set(x: Partial<TalkProject>, stamp = true): void { this.project = { ...this.project, ...x, ...(stamp ? { updatedAt: this.clock() } : {}) }; }
}

// ── reading files ──
export type TalkResult = { ok: true; project: TalkProject; fixed: string[] } | { ok: false; error: string };
/** Reads a saved project: older or damaged files are repaired where the meaning is clear, unknown keys are kept, and every repair is told. */
export function readTalk(input: unknown): TalkResult {
  let x = input; if (typeof x === 'string') { if (x.length > 60_000_000) return { ok: false, error: '檔案太大' }; try { x = JSON.parse(x); } catch { return { ok: false, error: '檔案讀不出來，可能已經損毀' }; } }
  if (!isObj(x) || x.format !== TALK_FORMAT) return { ok: false, error: '這不是旋律對話的專案檔' }; const major = Number(/^(\d+)\./.exec(String(x.version))?.[1] ?? 1); if (major > 1) return { ok: false, error: `這個檔案是 ${String(x.version)} 版，這裡只讀得懂 1.x，請更新後再開` };
  const g0 = x.ground; if (!isObj(g0) || !(num(g0.len, 0) > 0)) return { ok: false, error: '檔案裡沒有歌曲背景，沒辦法修復' }; const fixed = new Set<string>(); if (String(x.version) !== TALK_VERSION) fixed.add(`檔案版本 ${String(x.version ?? '沒有寫')}，用 ${TALK_VERSION} 的方式讀`);
  const hits = (v: unknown): Hit[] => (Array.isArray(v) ? v.filter((h): h is Hit => isObj(h) && Number.isFinite(h.t) && typeof h.s === 'string').map((h) => ({ ...h, v: clamp(num(h.v, 0.6), 0, 1) })) : []);
  const seen = (ids: Set<string>, id: unknown, base: string) => { let s = typeof id === 'string' && id ? id : base, k = 2; const w = s; while (ids.has(s)) s = `${w}~${k++}`; ids.add(s); return s; };
  const notesOf = (v: unknown, where: string): Note[] => { if (!Array.isArray(v)) { if (v !== undefined) fixed.add(`${where}的音讀不出來`); return []; } const ids = new Set<string>(); let bad = 0; const out = v.flatMap((n: unknown, i): Note[] => { if (!isObj(n) || !Number.isFinite(n.t) || !Number.isFinite(n.p) || !(num(n.d, 0) > 0) || num(n.t, -1) < 0) { bad++; return []; } const id = seen(ids, n.id, `n${i + 1}`); if (id !== n.id) fixed.add(`${where}有重複或缺少的音符編號，已重新編`); return [{ ...(n as unknown as Note), id, t: n.t as number, d: n.d as number, p: clamp(n.p as number, 0, 127), v: clamp(num(n.v, 0.75), 0, 1) }]; }); if (bad) fixed.add(`${where}有 ${bad} 個音的資料不完整，沒有讀進來`); return sortNotes(out); };
  const range = (v: unknown): Range | null => (isObj(v) && Number.isFinite(v.a) && Number.isFinite(v.b) && (v.b as number) > (v.a as number) ? { a: v.a as number, b: v.b as number } : null), sound = (v: unknown, where: string): Instrument => { const r = readInstrument(v); if (r.ok) return r.inst; fixed.add(`${where}的聲音讀不出來（${r.error}），先換成預設的聲音`); return fromTimbre('amber')!; };
  const voicesOf = (v: unknown, where = ''): Voice[] => { const ids = new Set<string>(); return (Array.isArray(v) ? v : []).filter(isObj).map((q, i): Voice => { const name = String(q.name ?? `聲部 ${i + 1}`).slice(0, 40), w = `${where}「${name}」`, roles: LaneRole[] = ['melody', 'answer', 'harmony', 'bass', 'pad', 'rhythm', 'fx']; return { ...(q as unknown as Voice), id: seen(ids, q.id, `voice-${i + 1}`), name, role: roles.includes(q.role as LaneRole) ? (q.role as LaneRole) : 'answer', inst: sound(q.inst, w), notes: notesOf(q.notes, w), gain: clamp(num(q.gain, 0.8), 0, 4), pan: clamp(num(q.pan, 0), -1, 1), player: typeof q.player === 'string' ? q.player : null, lock: q.lock === true, held: (Array.isArray(q.held) ? q.held : []).flatMap((h) => { const r = range(h); return r ? [r] : []; }), muted: q.muted === true, solo: q.solo === true }; }); };
  const voices = voicesOf(x.voices); if (!voices.length) fixed.add('檔案裡沒有聲部'); const names = new Set(voices.map((v) => v.id)), turnsOf = (v: unknown): Turn[] => (Array.isArray(v) ? v : []).filter(isObj).flatMap((t): Turn[] => { const r = range(t); if (!r || typeof t.lead !== 'string') return []; if (t.lead !== 'both' && t.lead !== 'all' && !names.has(t.lead)) { fixed.add('有一段輪流的主角已經不在了，先拿掉那一段'); return []; } return [{ ...r, lead: t.lead, quiet: (Array.isArray(t.quiet) ? t.quiet : []).filter((q): q is string => typeof q === 'string' && names.has(q)) }]; });
  const kinds: Memory['kind'][] = ['yours', 'reply', 'took', 'passed', 'liked', 'kept'], mids = new Set<string>(), memory = (Array.isArray(x.memory) ? x.memory : []).filter(isObj).flatMap((m, i): Memory[] => { const r = range(m.range); if (!r || !kinds.includes(m.kind as Memory['kind'])) { fixed.add('有一筆記憶讀不出來，沒有留下'); return []; } return [{ ...(m as unknown as Memory), id: seen(mids, m.id, `mem-${i + 1}`), at: num(m.at, i + 1), by: typeof m.by === 'string' ? m.by : null, name: String(m.name ?? '沒有名字'), notes: notesOf(m.notes, '記憶'), range: r, voice: String(m.voice ?? ''), ...(m.hits ? { hits: hits(m.hits) } : {}) }]; });
  const rids = new Set<string>(), rounds = (Array.isArray(x.rounds) ? x.rounds : []).filter(isObj).map((r, i): Round => ({ ...(r as unknown as Round), id: seen(rids, r.id, `round-${i + 1}`), at: num(r.at, 0), name: String(r.name ?? `第 ${i + 1} 次排練`), voices: voicesOf(r.voices, '排練紀錄的'), ...(r.drums ? { drums: hits(r.drums) } : {}), turns: turnsOf(r.turns), note: String(r.note ?? ''), parent: typeof r.parent === 'string' ? r.parent : null })).map((r) => (r.parent && !rids.has(r.parent) ? (fixed.add('有一次排練的上一版已經不在了'), { ...r, parent: null }) : r));
  const players: Record<string, Profile> = {}; for (const p of isObj(x.players) ? Object.values(x.players) : []) { const r = readProfile(p); if (r.ok) players[r.profile.id] = r.profile; else fixed.add('有一位樂手的資料讀不出來'); }
  const known = (id: string) => !!players[id] || PLAYERS.some((p) => p.id === id); for (const v of voices) if (v.player && !known(v.player)) fixed.add(`「${v.name}」的樂手「${v.player}」不在這個檔案裡，音都還在，要新的回答請換一位樂手`);
  const h = isObj(x.heard) ? x.heard : {}, phrases: Record<string, Phrase[]> = {}; if (isObj(h.phrases)) for (const [k, v] of Object.entries(h.phrases)) if (names.has(k) && Array.isArray(v)) phrases[k] = v.filter((p): p is Phrase => isObj(p) && Array.isArray(p.notes)); const offers = (Array.isArray(x.offers) ? x.offers : []).filter((o): o is Offer => isObj(o) && isObj(o.take) && Array.isArray((o.take as unknown as Take).notes) && !!range(o.range) && typeof o.who === 'string');
  const lane = (v: unknown): Ground['melody'] => (isObj(v) ? { ...(v as unknown as NonNullable<Ground['melody']>), inst: sound(v.inst, '歌曲背景'), notes: notesOf(v.notes, '歌曲背景') } : null);
  const groundFrom = (g0: Record<string, unknown>): Ground => {
    const len = Math.round(num(g0.len, BAR)), key = isObj(g0.key) && Array.isArray(g0.key.scale) && g0.key.scale.length ? { root: mod(Math.round(num(g0.key.root, 0))), scale: (g0.key.scale as unknown[]).map((v) => num(v, 0)) } : (fixed.add('調性讀不出來，先當作 C 大調'), { root: 0, scale: MAJOR });
    const chords = (Array.isArray(g0.chords) ? g0.chords : []).filter((c) => isObj(c) && Number.isFinite(c.root) && Array.isArray(c.ints) && Number.isFinite(c.start) && num(c.dur, 0) > 0) as unknown as Ground['chords']; if (Array.isArray(g0.chords) && chords.length < g0.chords.length) fixed.add('有些和弦讀不出來');
    return { ...(g0 as unknown as Ground), id: String(g0.id ?? 'ground'), title: String(g0.title ?? ''), bpm: clamp(num(g0.bpm, 92), 20, 300), len, feel: g0.feel === 'swing' ? 'swing' : 'straight', key, chords, chordsFrom: (['written', 'work', 'guess', 'none'] as const).find((c) => c === g0.chordsFrom) ?? (chords.length ? 'guess' : 'none'), drums: hits(g0.drums), melody: lane(g0.melody), backing: (Array.isArray(g0.backing) ? g0.backing : []).flatMap((b) => { const l = lane(b); return l ? [l] : []; }), bass: lane(g0.bass), from: isObj(g0.from) ? (g0.from as unknown as Ground['from']) : { kind: 'none' } };
  };
  const ground = groundFrom(g0), grounds = Object.fromEntries(Object.entries(isObj(x.grounds) ? x.grounds : {}).flatMap(([k, v]) => (isObj(v) && num(v.len, 0) > 0 ? [[k, groundFrom(v)]] : [])));
  const turns = turnsOf(x.turns); // before `fixed` is copied: reading them can add repairs
  return { ok: true, fixed: [...fixed], project: { ...(x as unknown as TalkProject), format: TALK_FORMAT, version: TALK_VERSION, id: String(x.id ?? `talk-${hash(ground.id, voices.length)}`), title: String(x.title ?? ground.title), updatedAt: num(x.updatedAt, 0), ground, voices, turns, memory, rounds, round: typeof x.round === 'string' && rids.has(x.round) ? x.round : null, ...(Object.keys(grounds).length ? { grounds } : {}), heard: { phrases, motifs: (Array.isArray(h.motifs) ? h.motifs : []).filter((m): m is Motif => isObj(m) && Array.isArray(m.steps) && Array.isArray(m.beats)) }, players, offers } };
}
