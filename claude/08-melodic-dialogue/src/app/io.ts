/** Bringing music, rhythms, sounds and people in, and taking everything away. A file that cannot be read changes nothing. */
import type { Project } from '@core/domain/types';
import type { Tool } from '@core/storage/handoff';
import { serializeWrf, type WrfDoc } from '@core/storage/wrf';
import { groundFromRhythm, groundOf, groundWrf, suggestVoices } from '@kit/ground';
import { readInstrument, type Instrument } from '@kit/instrument';
import { arrive, download, fileName, read, readFile, saveInstrument, saveMidi, saveWav, saveWork, send } from '@kit/io';
import { PLAYER_FORMAT, readProfile, type Profile } from '@kit/profile';
import { makeVoice, TALK_FORMAT } from '../model/session';
import type { Voice } from '../model/types';
import { songGround } from '@kit/songs';
import type { Ground } from '@kit/types';
import { store } from './store';
import { fromSong, guest, logOf, OWN_EXT, planOf, projectOf, readWork, sound, workOn, type Work } from './work';

export type Part = 'mine' | 'talk' | 'bass' | 'back';
/** Music with several voices: who speaks, and who stays behind? Asked once, before it enters the room. */
export interface Arrived { project: Project; parts: Record<string, Part>; from: string; key?: string; back?: Work['back'] }
export const desk = { arrived: null as Arrived | null };
export const NAMES: Record<string, string> = { '01': '旋律塗鴉', '02': '和弦調色盤', '03': '節奏印章', '04': '音樂拼貼', '05': '旋律花園', '06': '聲音雕塑', '07': '低音編織' };

/** Every track of the music is still there: the ones that speak become voices with the same id, the others stay behind them untouched. */
export function seated(a: Arrived): Work {
  const ids = (x: Part) => Object.keys(a.parts).filter((k) => a.parts[k] === x), g = groundOf(a.project, { melody: ids('mine')[0] ?? null, bass: ids('bass')[0] ?? null, backing: [...ids('back'), ...ids('talk'), ...ids('bass').slice(1), ...ids('mine').slice(1)] }, { kind: a.from ? 'tool' : 'file', ...(a.from ? { tool: a.from } : {}), ...(a.key ? { key: a.key } : {}) }), talk = g.backing.filter((l) => a.parts[l.id] === 'talk'), cast = ['storyteller', 'echo', 'romantic', 'dancer'];
  const w = workOn({ ...g, backing: g.backing.filter((l) => !talk.includes(l)) }, { back: a.back }); return { ...w, voices: [...w.voices, ...talk.map((l, i): Voice => ({ ...l, role: 'answer', player: cast[i % 4], lock: false, held: [], muted: false, solo: false }))] };
}
export function bring(p: Project, o: { from?: string; key?: string; back?: Work['back'] } = {}) {
  const has = p.tracks.filter((t) => p.notes.some((n) => n.trackId === t.id)); if (!has.length) { store.say('這份作品裡沒有音，換一份試試', 'warn'); return; }
  const v = suggestVoices(p), of = (id: string) => p.notes.filter((n) => n.trackId === id), line = (id: string) => { const ns = of(id); return ns.length / Math.max(1, new Set(ns.map((n) => n.startTick)).size) < 1.3; }, lines = has.map((t) => t.id).filter((id) => id !== v.bass && line(id)).sort((a, b) => of(b).length - of(a).length);
  // the longest line leads when the highest one hardly says anything; other single lines are part of the talk
  const main = v.melody && of(v.melody).length * 2 > of(lines[0] ?? v.melody).length ? v.melody : lines[0] ?? v.melody, talk = lines.filter((id) => id !== main && !v.backing.includes(id) || id === v.melody && id !== main).slice(0, 2);
  const parts = Object.fromEntries(has.map((t): [string, Part] => [t.id, t.id === main ? 'mine' : t.id === v.bass ? 'bass' : talk.includes(t.id) ? 'talk' : 'back'])); if (has.length === 1) parts[has[0].id] = 'mine';
  const a: Arrived = { project: p, parts, from: o.from ?? '', ...(o.key ? { key: o.key } : {}), ...(o.back ? { back: o.back } : {}) }; if (has.length > 1) { desk.arrived = a; store.show('arrived'); return; } settle(a);
}
export function settle(a: Arrived) { desk.arrived = null; store.dlg = null; const w = seated(a); store.open(w.voices.length < 2 ? { ...w, voices: [...w.voices, makeVoice(guest('listener'))] } : w, { said: w.voices[0].notes.length ? `「${a.project.title}」進房間了` : `「${a.project.title}」進房間了，說一句主旋律吧` }); if (store.settings.mode === 'lab') store.mode('talk'); }
export function bringRhythm(d: WrfDoc, back?: Work['back']) { store.dlg = null; store.open(workOn(groundFromRhythm(d), { back, more: [guest('dancer')] }), { said: '只有節奏也能開始。先說一句，再請他們回答' }); if (store.settings.mode !== 'guide') store.mode('talk'); }
export function meet(p: Profile) { store.act(`${p.name}來了`, (s) => s.addPlayer(p)); store.dlg = null; store.say(`${p.name}來了`, 'info', { label: '請他們坐下', run: () => { store.addVoice({ id: `v-${p.id}`, name: p.name, role: p.seats[0] === 'bass' ? 'bass' : p.seats[0] === 'melody' ? 'melody' : 'answer', player: p.id, inst: sound(p.sounds[0]), gain: 0.72, pan: 0.22 }); } }); }
export function wear(inst: Instrument, said?: string) { const v = store.voice(); if (!v) return; store.setVoice(v.id, { inst }, `換成${inst.name}`); store.say(said ?? `${v.name}換成「${inst.name}」`); }

export async function takeFile(f: File) {
  if (f.size < 400_000) { try { const d = JSON.parse(await f.text()) as { format?: string }; if (d?.format === PLAYER_FORMAT) { const p = readProfile(d); if (!p.ok) store.say(`${p.error}。房間裡的東西沒有變`, 'error'); else meet(p.profile); return; } } catch { /* the reader below explains */ } }
  const x = await readFile(f, TALK_FORMAT); if (x.kind === 'error') { store.say(`${x.why}。房間裡的東西沒有變`, 'error'); return; }
  store.dlg = null; if (x.kind === 'own') { own(x.data); return; } if (x.kind === 'instrument') { wear(x.inst, x.warnings[0] ? `換成「${x.inst.name}」。${x.warnings[0]}` : undefined); return; } if (x.kind === 'rhythm') { bringRhythm(x.doc); return; } bring(x.project);
}
function own(d: unknown) { const r = readWork(d); if (!r.ok) { store.say(`${r.why}。房間裡的東西沒有變`, 'error'); return; } store.open(r.work, { said: r.fixed[0] ?? `打開「${r.work.title}」` }); if (store.settings.mode === 'lab') store.mode('talk'); }
export async function openOwn(key: string) { await store.works.flush(); const p = await store.works.load(key).catch(() => null); if (!p) { store.say('這份作品讀不出來', 'error'); return; } store.dlg = null; own(p); }
export function startSong(id: string) { store.dlg = null; store.open(fromSong(id), { fresh: true }); if (store.settings.mode === 'lab') store.mode('talk'); }

/** Another song under the same talk: what everybody said stays where it is, and the way it was becomes a round of its own. */
export function changeSong(id: string) {
  store.close(false); store.dlg = null; const w = store.w, j = w.jam, has = (...x: string[]) => !!j?.seats.some((q) => x.includes(q.seat)), full = { ...(structuredClone(songGround(id)) as Ground), melody: null }, chords = has('keys', 'guitar'), low = has('bass'), out = [...(chords ? full.backing : []), ...(low && full.bass ? [full.bass] : [])], on = store.playing;
  const s = store.s, r = s.setGround({ ...full, backing: chords ? [] : full.backing, bass: low ? null : full.bass }); if (!r.ok) { store.say(r.note ?? '現在不能換背景', 'warn'); return; }
  if (on) store.stop(); store.commit({ ...(s.project as Work), parked: [...w.parked.filter((l) => l.of !== full.id).map((l) => ({ ...l, of: l.of ?? w.ground.id })), ...out] }, '換背景'); if (on) void store.play(0); store.say(r.note ?? `換到「${full.title}」，大家說的話都還在`, 'info', { label: '復原', run: () => store.undo() });
}

/** Hand-overs: read once when the page opens. True = something arrived. */
export function receive(): boolean {
  const h = arrive(); if (!h) return false; if (h === 'gone') { store.say('這次帶過來的東西已經用過或過期了，回去再送一次', 'warn'); return false; }
  const inst = h.wif ? readInstrument(h.wif) : null, back = h.back ?? (h.from !== '03' && h.from !== '06' ? { tool: h.from as Exclude<Tool, '03'>, title: h.title } : undefined);
  if (h.wmf) { const x = read(h.wmf, TALK_FORMAT); if (x.kind !== 'work') { store.say(x.kind === 'error' ? x.why : '帶過來的作品讀不出來', 'error'); return false; } bring(x.project, { from: h.from, key: h.back?.key, back }); if (inst?.ok) wear(inst.inst); return true; }
  if (h.wrf) { const x = read(h.wrf, TALK_FORMAT); if (x.kind === 'rhythm') { bringRhythm(x.doc, h.back); return true; } }
  if (inst?.ok) { wear(inst.inst, `「${inst.inst.name}」交給你了`); return true; } store.say('帶過來的東西讀不出來，回去再送一次', 'error'); return false;
}

// ── away ──
/** What a file will sound like: the whole room, one voice, or the talk without the song. */
export const cutPlan = (w: Work, cut: string) => planOf(w, cut === 'all' ? {} : cut === 'talk' ? { dry: 'voices' } : { only: [cut] });
export async function takeWav(cut: string) { const w = store.w, r = await saveWav(`${w.title}${cut === 'all' ? '' : cut === 'talk' ? ' 只有對話' : ` ${w.voices.find((v) => v.id === cut)?.name ?? ''}`}`, cutPlan(w, cut)); if (r.peak === 0) throw new Error('這一段沒有聲音'); return r; }
export const takeWork = () => saveWork(projectOf(store.w).project);
export const takeMidi = () => saveMidi(projectOf(store.w).project);
export const takeOwn = () => { download(fileName(store.w.title, OWN_EXT), `${JSON.stringify(store.w)}\n`, 'application/json'); };
export const takeLog = () => download(fileName(`${store.w.title} 排練紀錄`, '.txt'), logOf(store.w, (id) => store.person(id)), 'text/plain;charset=utf-8');
export const takePlayer = (p: Profile) => download(fileName(p.name, '.wild-player.json'), `${JSON.stringify(p, null, 1)}\n`, 'application/json');
export const takeRhythm = () => { const d = groundWrf(store.g); if (!d) throw new Error('這裡沒有鼓'); download(fileName(d.title, '.wild-rhythm.json'), serializeWrf(d), 'application/json'); };

const back = () => ({ tool: '08' as const, key: store.w.id, title: store.w.title });
/** Goes on in another tool with the live work. Where that is impossible the same thing becomes a file, and the reason is said. */
export async function goOn(to: Exclude<Tool, '08'>) {
  const w = store.w, dev = import.meta.env.DEV; await store.works.flush(); const p = projectOf(w).project, v = store.voice() ?? w.voices[0], d = to === '03' ? groundWrf(w.ground) : null, bk = w.back?.tool === to ? w.back : back();
  const ok = to === '03' ? !!d && send('03', { from: '08', title: d.title, wrf: serializeWrf(d) }, dev) : to === '06' ? send('06', { from: '08', title: v.inst.name, inst: v.inst, back: back() }, dev) : send(to, { from: '08', title: w.title, project: p, back: bk }, dev);
  if (ok) return; if (to === '03') takeRhythm(); else if (to === '06') saveInstrument(v.inst); else saveWork(p); store.say(`現在沒辦法直接打開${NAMES[to]}，檔案存下來了，到那邊匯入就好`);
}
