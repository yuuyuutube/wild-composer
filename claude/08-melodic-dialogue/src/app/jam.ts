/** A rehearsal in rounds (§11): who sits where, what each of them would like to play, and what is kept. The band never decides for you. */
import type { Seat } from '@kit/profile';
import { SEATS } from '../model/band';
import { PLAYERS } from '../model/players';
import type { Session, VoiceInit } from '../model/session';
import { store, type Idea } from './store';
import { chain, roleOf, sound, type Jam, type JamSeat, type Work } from './work';

export { SEATS };
const KEYS = new Set(['snd-felt-piano', 'snd-bright-piano', 'snd-tine-ep', 'snd-fm-ep', 'snd-drawbar', 'snd-pipe', 'snd-vibes', 'snd-marimba', 'snd-ensemble', 'snd-kalimba']), GTR: Record<string, string> = { dancer: 'snd-clean-gtr', trickster: 'snd-muted-gtr', minimalist: 'snd-muted-gtr' }, LOW: Record<string, string> = { guardian: 'snd-fretless', dancer: 'snd-slap-bass', minimalist: 'snd-muted-bass', romantic: 'snd-upright', listener: 'snd-upright', architect: 'snd-synth-bass', explorer: 'snd-fretless' };
/** An instrument this person would bring to this chair. */
export const bring = (seat: Seat, player: string) => { const p = store.s.player(player) ?? PLAYERS[0]; return sound(seat === 'keys' ? p.sounds.find((s) => KEYS.has(s)) ?? 'snd-tine-ep' : seat === 'guitar' ? GTR[player] ?? 'snd-nylon' : seat === 'bass' ? LOW[player] ?? 'snd-finger-bass' : seat === 'extra' ? p.sounds[2] ?? p.sounds[0] : p.sounds[0]); };
export const seatName = (s: Seat) => SEATS.find((x) => x.id === s)?.name ?? s;
/** Before the first round. Four chairs are enough to start; every one can change. */
export const draft: { seats: Array<{ seat: Seat; player: string }>; pick: Seat | null } = { seats: [{ seat: 'answer', player: 'storyteller' }, { seat: 'keys', player: 'listener' }, { seat: 'bass', player: 'guardian' }, { seat: 'drums', player: 'dancer' }], pick: null };
export function toggleSeat(seat: Seat) { const i = draft.seats.findIndex((x) => x.seat === seat); if (i >= 0) { if (draft.pick === seat) { draft.seats.splice(i, 1); draft.pick = null; } else draft.pick = seat; } else { const used = new Set(draft.seats.map((x) => x.player)); draft.seats.push({ seat, player: PLAYERS.find((p) => p.seats.includes(seat) && !used.has(p.id))?.id ?? PLAYERS.find((p) => !used.has(p.id))!.id }); draft.pick = seat; } store.emit(); }
export function dropSeat(seat: Seat) { draft.seats = draft.seats.filter((x) => x.seat !== seat); draft.pick = null; store.emit(); }
export function seatPlayer(seat: Seat, player: string) { const x = draft.seats.find((s) => s.seat === seat); if (x) x.player = player; store.emit(); }
export const deskJam: { told: Set<Seat>; end: string[] | null } = { told: new Set(), end: null };

/** Everybody sits down. The parts of the song they take over step out for now and can come back. */
export function begin() {
  const w = store.w, has = (s: Seat) => draft.seats.some((x) => x.seat === s), g = w.ground, chords = has('keys') || has('guitar'), out = [...(chords ? g.backing : []), ...(has('bass') && g.bass ? [g.bass] : [])], s = store.s, seats: JamSeat[] = []; s.project = { ...s.project, ground: { ...g, backing: chords ? [] : g.backing, bass: has('bass') ? null : g.bass }, voices: s.project.voices.filter((v) => v.player === null || v.notes.length || v.lock) };
  for (const x of draft.seats) { if (x.seat === 'drums') { seats.push({ ...x, voice: null }); continue; } const here = s.project.voices.find((v) => v.player === x.player && v.role === roleOf(x.seat) && !seats.some((q) => q.voice === v.id)); if (here) { seats.push({ ...x, voice: here.id }); continue; } const p = s.player(x.player)!, at = draft.seats.indexOf(x), init: VoiceInit = { id: `jam-${x.seat}`, name: p.name, role: roleOf(x.seat), player: x.player, inst: bring(x.seat, x.player), gain: { melody: 0.8, answer: 0.72, keys: 0.5, guitar: 0.5, bass: 0.72, drums: 1, extra: 0.6 }[x.seat], pan: x.seat === 'bass' ? 0 : (at % 2 ? 0.25 : -0.25) }; seats.push({ ...x, voice: s.addVoice(init).id }); }
  const jam: Jam = { seats, n: 1, rounds: [] }; deskJam.told = new Set(); deskJam.end = null; store.commit({ ...(s.project as Work), parked: [...w.parked, ...out], jam }, '樂團就座'); if (!store.playing) void store.play(0);
}
const lead = (w: Work, not: string | null) => (w.voices.find((v) => v.player === null && v.notes.length) ?? w.voices.find((v) => v.id !== not && v.role === 'melody' && v.notes.length))?.id;
/** What this person would like to play now, having heard everything that is in the room. */
export function hearSeat(x: JamSeat) {
  const w = store.w, who = x.voice ?? w.voices[0].id, l = lead(w, x.voice), range = store.scope, f = (s: Session, seed: number) => s.ask({ who, seat: x.seat, player: x.player, range, seed, n: 3, ...(l && l !== who ? { to: { voice: l } } : {}) });
  store.pose(`jam-${x.seat}`, who, range, f, { took: () => { deskJam.told.add(x.seat); store.emit(); } });
}
export const wants = (x: JamSeat) => !deskJam.told.has(x.seat);
/** Not now: this chair stays as it is in this round. */
export function skip(x: JamSeat) { deskJam.told.add(x.seat); store.close(); store.emit(); }
export function keepRound(name?: string) { const w = store.w, j = w.jam; if (!j) return; store.close(false); const s = store.s, r = s.saveRound(name ?? `第 ${j.n} 輪`); deskJam.told = new Set(); store.commit({ ...(s.project as Work), jam: { ...j, n: j.n + 1, rounds: [...j.rounds, r.id] } }, `留下第 ${j.n} 輪`); store.say(`第 ${j.n} 輪留下來了，他們又有新的想法`); }
export function backTo(id: string) { store.close(false); const x = store.act('回到先前的一輪', (s) => s.restoreRound(id)); store.say(x.note ?? `回到「${store.w.rounds.find((r) => r.id === id)?.name}」`, x.ok ? 'info' : 'warn', { label: '復原', run: () => store.undo() }); }
export function finish(ids: string[]) { const w = store.w; if (!ids.length) return; const all = chain(w, ids); deskJam.end = null; store.open(all, { said: `${ids.length} 輪串成一首了，原本的排練在「我的作品」` }); if (store.settings.mode === 'jam') store.mode('talk'); }
/** Another person on the same chair. What they played before stays until you take something new. */
export function recast(x: JamSeat, player: string) { const w = store.w, j = w.jam; if (!j) return; const p = store.s.player(player); if (!p) return; store.close(false); deskJam.told.delete(x.seat); store.commit({ ...w, voices: w.voices.map((v) => (v.id === x.voice ? { ...v, player, name: p.name, inst: v.notes.length ? v.inst : bring(x.seat, player) } : v)), jam: { ...j, seats: j.seats.map((s) => (s.seat === x.seat ? { ...s, player } : s)) } }, `${p.name}坐下`); }
export function leaveJam() { const { jam: _j, ...rest } = store.w; store.close(false); store.commit(rest as Work, '散會'); }
export type { Idea };
