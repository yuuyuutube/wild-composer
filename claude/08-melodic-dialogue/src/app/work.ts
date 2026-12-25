/** What the site keeps on top of a rehearsal, and what can be done to it as plain data. No screen, no sound. */
import { newId } from '@core/domain/ids';
import type { Handoff } from '@core/storage/handoff';
import { fromTimbre, type Instrument } from '@kit/instrument';
import { sliceGround, sliceNotes, toProject } from '@kit/ground';
import { plan, type Plan } from '@kit/play';
import { songGround, SONGS } from '@kit/songs';
import type { Seat } from '@kit/profile';
import { BAR } from '@kit/theory';
import type { Ground, Hit, Lane, LaneRole, Note } from '@kit/types';
import { soundById } from '@sound/library';
import { FOUR_NOTES, voicesOf, type Piece } from '../library';
import { merge } from '../model/pen';
import { PLAYERS } from '../model/players';
import { makeVoice, readTalk, Session, type VoiceInit } from '../model/session';
import type { Offer, Profile, Range, Round, TalkProject, Turn, Voice } from '../model/types';
import type { Link } from '../ui/room/layout';

export const OWN_EXT = '.talk.json', TURN_EXT = 'claude.wild-composer.turns';
/** A quotation that really happened: these notes were made from those. */
export interface Tie { from: { voice: string; notes: string[] }; to: { voice: string; notes: string[] }; how: string }
export interface JamSeat { seat: Seat; player: string; /** Their voice in the room; the drummer has none, the drums belong to the song. */ voice: string | null }
export interface Jam { seats: JamSeat[]; n: number; rounds: string[] }
/** `of`: the background it belongs to, when that is not the one playing now. */
export type Parked = Lane & { of?: string };
export const parkedHere = (w: Work) => w.parked.filter((l) => !l.of || l.of === w.ground.id);
export interface Work extends TalkProject {
  ties: Tie[]; /** Parts of the song that step out of the room for now. Nothing is thrown away. */ parked: Parked[];
  jam?: Jam; back?: Handoff['back'];
}
export const sound = (id: string | undefined): Instrument => structuredClone(soundById(id ?? '') ?? fromTimbre('amber')!) as Instrument;
export const whole = (g: Ground): Range => ({ a: 0, b: g.len });
export const inside = (n: Pick<Note, 't'>, r: Range) => n.t >= r.a && n.t < r.b;
export const barsText = (r: Range) => { const a = Math.floor(r.a / BAR) + 1, b = Math.ceil(r.b / BAR); return a >= b ? `第 ${a} 小節` : `第 ${a}–${b} 小節`; };
const ROLE: Record<Seat, LaneRole> = { melody: 'melody', answer: 'answer', keys: 'harmony', guitar: 'harmony', bass: 'bass', drums: 'rhythm', extra: 'answer' };
export const roleOf = (s: Seat): LaneRole => ROLE[s];

const wrap = (p: TalkProject, x: Partial<Work> = {}): Work => ({ ...p, ties: [], parked: [], ...x });
/** The tune of the music becomes the first voice, with its own id, so it goes back out as the same track. */
export function workOn(ground: Ground, o: { title?: string; id?: string; back?: Handoff['back']; players?: Profile[]; more?: VoiceInit[]; mine?: string } = {}): Work {
  const m = ground.melody, first: VoiceInit = m ? { id: m.id, name: o.mine ?? (m.name || '主旋律'), role: 'melody', player: null, inst: structuredClone(m.inst) as Instrument, notes: structuredClone(m.notes) as Note[], gain: m.gain, pan: m.pan } : { id: 'you', name: '你', role: 'melody', player: null, inst: sound('snd-felt-piano') };
  const s = Session.create({ ground: { ...ground, melody: null }, voices: [first, ...(o.more ?? [])], title: o.title ?? (ground.title || '對話'), id: o.id ?? newId('talk'), players: o.players }); return wrap(s.project, o.back ? { back: o.back } : {});
}
const seatFor = (id: string, extra: Partial<VoiceInit> = {}): VoiceInit => { const p = PLAYERS.find((x) => x.id === id)!; return { id: `v-${id}`, name: p.name, role: 'answer', player: id, inst: sound(p.sounds[0]), gain: 0.72, pan: 0.22, ...extra }; };
export const guest = seatFor;
/** What a first visit finds: two bars somebody said, two bars of silence, and a musician who would like to answer. */
export function opening(): Work {
  const g0 = songGround('song-one-lamp'), g = sliceGround(g0, 0, 4 * BAR), mel = g.melody!, w = workOn({ ...g, melody: { ...mel, name: '你', notes: sliceNotes(mel.notes, 0, 2 * BAR) } }, { title: '第一句話', more: [seatFor('storyteller')] }); return w;
}
export function fromSong(id: string): Work { const g = structuredClone(songGround(id)) as Ground; return workOn(g, { more: [seatFor('listener')] }); }
export const songList = () => SONGS.map((s) => ({ id: s.id, title: s.title, about: `${s.style}，${s.bpm}` }));
/** A quiet place to begin in: the chords and the drums of a song, without its tune. */
export function roomOf(id: string, bars = 8): Work { const g0 = songGround(id), g = sliceGround(g0, 0, Math.min(g0.len, bars * BAR)); return workOn({ ...g, title: '從一句話開始', melody: null }); }
/** The same music once more after itself, so somebody has room to answer. The voices stay where they are; nothing that was there moves. */
export function longer(w: Work): Work { const g = w.ground, L = g.len, more = (l: Lane): Lane => ({ ...l, notes: [...l.notes, ...l.notes.map((n) => ({ ...n, id: `${n.id}-2`, t: n.t + L }))] }); return { ...w, ground: { ...g, len: L * 2, chords: [...g.chords, ...g.chords.map((c) => ({ ...c, start: c.start + L }))], drums: [...g.drums, ...g.drums.map((h) => ({ ...h, t: h.t + L }))], backing: g.backing.map(more), bass: g.bass ? more(g.bass) : null }, parked: w.parked.map(more), voices: w.voices.map((v) => (v.role === 'bass' || v.role === 'harmony' || v.role === 'pad' ? more(v) as Voice : v)) }; }
/** The four notes as a room, as far as the lesson has come. */
export const fourWork = (stage: number): Work => ({ ...fromPiece(FOUR_NOTES.piece, FOUR_NOTES.stages[Math.min(Math.max(0, stage), FOUR_NOTES.stages.length - 1)].voices), title: '四個音' });
/** A piece of the library as a room of its own: every voice can be heard alone, changed and answered. */
export function fromPiece(x: Piece, only?: string[]): Work {
  const z = voicesOf(x, only ? { only } : {}), s = Session.create({ ground: z.ground, title: x.name, id: newId('talk'), voices: z.voices.map((v, i): VoiceInit => ({ ...v, inst: structuredClone(v.inst) as Instrument, player: i === 0 ? null : x.voices.find((q) => q.id === v.id)?.player ?? castFor(v.role, i) })) });
  return wrap(s.project, { ties: x.links.flatMap((l): Tie[] => { const take = (e: { voice: string; at: number; len: number }) => ({ voice: e.voice, notes: (z.voices.find((v) => v.id === e.voice)?.notes ?? []).filter((n) => inside(n, { a: e.at * 960 - 20, b: (e.at + e.len) * 960 - 20 })).map((n) => n.id) }), f = take(l.from), t = take(l.to); return f.notes.length && t.notes.length ? [{ from: f, to: t, how: l.how }] : []; }) });
}
const castFor = (r: LaneRole, i: number) => (r === 'bass' ? 'guardian' : r === 'harmony' ? 'romantic' : ['storyteller', 'echo', 'dancer', 'minimalist'][i % 4]);

/** The links that still stand: both ends must still have notes in the room. */
export function linksIn(ties: Tie[], voices: Voice[]): Link[] {
  const span = (e: Tie['from']) => { const ns = voices.find((v) => v.id === e.voice)?.notes.filter((n) => e.notes.includes(n.id)) ?? []; return ns.length ? { voice: e.voice, a: Math.min(...ns.map((n) => n.t)), b: Math.max(...ns.map((n) => n.t + n.d)) } : null; };
  return ties.flatMap((t): Link[] => { const from = span(t.from), to = span(t.to); return from && to ? [{ from, to, how: t.how }] : []; });
}

// ── trying something without changing anything ──
export interface World { ground: Ground; voices: Voice[]; turns?: Turn[] }
/** The room as it would be with this offer taken. */
export function trial(w: World, o: Offer | null): World {
  if (!o) return w; const hush = (v: Voice): Voice => (o.quiet?.includes(v.id) && v.id !== o.who ? merge(v, { notes: [] }, o.range) : v);
  if (o.take.hits) return { ...w, ground: { ...w.ground, drums: [...w.ground.drums.filter((h) => h.t < o.range.a || h.t >= o.range.b), ...o.take.hits].sort((a, b) => a.t - b.t) }, voices: w.voices.map(hush) };
  return { ...w, voices: w.voices.map((v) => (v.id === o.who ? merge(v, o.take, o.range) : hush(v))) };
}
/** Everything that sounds: the voices, and the parts of the song nobody took over. */
export function planOf(w: World, o: { only?: string[] | null; inst?: Record<string, Instrument>; dry?: 'voices' } = {}): Plan {
  const g = w.ground, vs = w.voices.map((v): Lane => ({ ...v, inst: o.inst?.[v.id] ?? v.inst })), back = o.dry ? [] : [...(g.melody ? [g.melody] : []), ...g.backing, ...(g.bass ? [g.bass] : [])];
  return plan({ bpm: g.bpm, len: g.len, lanes: [...vs, ...back], drums: o.dry ? [] : g.drums, mute: w.voices.filter((v) => v.muted).map((v) => v.id), solo: o.only ?? w.voices.filter((v) => v.solo).map((v) => v.id) });
}

// ── leaving ──
/** An ordinary WMF work: the voices, and every other track of the music exactly as it came in. */
export function projectOf(w: Work) {
  const g = w.ground, rest = [...(g.melody ? [g.melody] : []), ...g.backing, ...(g.bass ? [g.bass] : [])], vs = w.voices.filter((v) => v.notes.length), z = toProject({ ...g, title: w.title }, [...vs, ...rest], { title: w.title, id: `wild-${w.id}`.slice(0, 80) }), secs = new Session(w).sections(), lost = [...z.lost];
  if (parkedHere(w).length) lost.push(`先退場的${parkedHere(w).map((l) => l.name).join('、')}（留在對話專案裡）`); lost.push('樂手的個性、記憶與排練紀錄（留在對話專案裡）');
  if (w.turns.length) { z.project.extensions = { ...z.project.extensions, [TURN_EXT]: { v: 1, sections: secs, turns: w.turns } }; }
  return { project: z.project, lost };
}
/** Rounds one after another, as one longer piece. The song under them starts again each time; rounds played over another background cannot join. */
export function chain(w: Work, ids: string[]): Work {
  const rs = ids.map((id) => w.rounds.find((r) => r.id === id)).filter((r): r is Round => !!r && !r.ground), g = w.ground, L = g.len, at = (l: Lane): Lane => ({ ...l, notes: rs.flatMap((_, k) => l.notes.filter((n) => n.t < L).map((n) => ({ ...n, id: k ? `${n.id}.${k}` : n.id, t: n.t + k * L }))) }), names = new Map<string, Voice>(); for (const r of rs) for (const v of r.voices) if (!names.has(v.id)) names.set(v.id, v);
  const voices = [...names.values()].map((v): Voice => ({ ...v, held: [], solo: false, notes: rs.flatMap((r, k) => (r.voices.find((x) => x.id === v.id)?.notes ?? []).map((n) => ({ ...n, id: k ? `${n.id}.${k}` : n.id, t: n.t + k * L }))) })), drums: Hit[] = rs.flatMap((r, k) => (r.drums ?? g.drums).map((h) => ({ ...h, t: h.t + k * L })));
  const turns = rs.flatMap((r, k) => r.turns.map((t) => ({ ...t, a: t.a + k * L, b: t.b + k * L }))), { src: _src, ...from } = g.from; const ground: Ground = { ...g, id: `${g.id}x${rs.length}`, len: L * rs.length, chords: rs.flatMap((_, k) => g.chords.map((c) => ({ ...c, start: c.start + k * L }))), drums, backing: g.backing.map(at), bass: g.bass ? at(g.bass) : null, melody: null, from };
  const { jam: _j, ...rest } = w; return { ...rest, id: newId('talk'), title: `${w.title} 整場`.slice(0, 60), updatedAt: Date.now(), ground, voices, turns, offers: [], rounds: [], grounds: {}, round: null, heard: { phrases: {}, motifs: w.heard.motifs }, ties: rs.flatMap((_, k) => w.ties.map((t) => { const s = (e: Tie['from']) => ({ ...e, notes: e.notes.map((n) => (k ? `${n}.${k}` : n)) }); return { ...t, from: s(t.from), to: s(t.to) }; })), parked: parkedHere(w).map(({ of: _of, ...l }) => at(l)) };
}
/** What happened in the rehearsal, for reading. Only real events. */
export function logOf(w: Work, name: (id: string | null) => string): string {
  const day = (t: number) => (t > 1e11 ? new Date(t).toLocaleString('zh-TW') : ''), K: Record<string, string> = { yours: '提出', reply: '回答', took: '採用', passed: '沒有採用', liked: '喜歡', kept: '收藏' };
  return [`${w.title}`, `${w.ground.title}，${w.ground.bpm} BPM，${w.ground.len / BAR} 小節`, '', '聲部', ...w.voices.map((v) => `・${v.name}：${name(v.player)}，${v.inst.name}，${v.notes.length} 個音`), '', '保存過的版本', ...(w.rounds.length ? w.rounds.map((r) => `・${r.name}  ${day(r.at)}${r.note ? `  ${r.note}` : ''}`) : ['・還沒有']), '', '發生過的事', ...w.memory.map((m, i) => `${i + 1}. ${name(m.by)}${K[m.kind]}「${m.name}」，${barsText(m.range)}，${m.hits ? `${m.hits.length} 下鼓` : `${m.notes.length} 個音`}`)].join('\n') + '\n';
}

// ── reading a project file ──
/** The engine checks and repairs the music; here only what the site adds is read. */
export function readWork(d: unknown): { ok: true; work: Work; fixed: string[] } | { ok: false; why: string } {
  const r = readTalk(d); if (!r.ok) return { ok: false, why: r.error }; if (!r.project.voices.length) return { ok: false, why: '檔案裡沒有聲部' }; const x = r.project as Partial<Work> & TalkProject, end = (e: unknown): e is Tie['from'] => { const q = e as Tie['from'] | null; return !!q && typeof q.voice === 'string' && Array.isArray(q.notes); };
  const ties = (Array.isArray(x.ties) ? x.ties : []).filter((t) => end(t?.from) && end(t?.to)).map((t) => ({ from: t.from, to: t.to, how: String(t.how ?? '') })), parked = (Array.isArray(x.parked) ? x.parked : []).filter((l) => l && typeof l.id === 'string' && Array.isArray(l.notes) && !!l.inst?.layers), j = x.jam;
  const jam = j && Array.isArray(j.seats) ? { seats: j.seats.filter((s) => s && typeof s.seat === 'string' && typeof s.player === 'string'), n: Math.max(1, Number(j.n) || 1), rounds: (Array.isArray(j.rounds) ? j.rounds : []).filter((id) => r.project.rounds.some((q) => q.id === id)) } : undefined; const { jam: _drop, ...rest } = x; return { ok: true, fixed: r.fixed, work: { ...rest, ties, parked, ...(jam?.seats.length ? { jam } : {}) } as Work };
}
export { makeVoice };
