/** Bringing music in and taking it away. A file that cannot be read changes nothing. */
import type { Project } from '@core/domain/types';
import type { Tool } from '@core/storage/handoff';
import { serializeWrf, type WrfDoc } from '@core/storage/wrf';
import { groundFromRhythm, groundOf, suggestVoices, type Voices } from '@kit/ground';
import { readInstrument } from '@kit/instrument';
import { arrive, download, fileName, read, readFile, saveInstrument, saveMidi, saveWav, saveWork, send } from '@kit/io';
import { readPlayer } from '../model/project';
import { fromSong, store } from './store';
import { bassRhythm, newWork, OWN_EXT, planOf, projectOf, readWork, FORMAT, writeWork, type Cut, type Work } from './work';

/** Music that arrived with several voices: which one is the tune, which the bass? Asked once, before it lands on the loom. */
export interface Arrived { project: Project; voices: Voices; from: string; key?: string; back?: Work['back'] }
export const desk = { arrived: null as Arrived | null };
export const NAMES: Record<string, string> = { '01': '旋律塗鴉', '02': '和弦調色盤', '03': '節奏印章', '04': '音樂拼貼', '05': '旋律花園', '06': '聲音雕塑', '08': '旋律對話' };

export const seated = (a: Arrived): Work => newWork(groundOf(a.project, a.voices, { kind: a.from ? 'tool' : 'file', ...(a.from ? { tool: a.from } : {}), ...(a.key ? { key: a.key } : {}) }), { back: a.back });
/** One or two voices need no question. */
export function bring(p: Project, o: { from?: string; key?: string; back?: Work['back'] } = {}) {
  const has = p.tracks.filter((t) => p.notes.some((n) => n.trackId === t.id)), a: Arrived = { project: p, voices: suggestVoices(p), from: o.from ?? '', ...(o.key ? { key: o.key } : {}), ...(o.back ? { back: o.back } : {}) };
  if (!has.length) { store.say('這份作品裡沒有音，換一份試試', 'warn'); return; }
  if (has.length > 1) { desk.arrived = a; store.set({ dlg: 'voices' }); return; } settle(a);
}
export function settle(a: Arrived) { desk.arrived = null; store.set({ dlg: null }); const w = seated(a); store.open(w, { said: w.ground.bass ? '原本的低音已經在織布台上，隨時可以切回來比較' : `「${a.project.title}」放上來了，先給你一條最基本的低音` }); if (store.settings.mode === 'lab') store.mode('studio'); }
export function bringRhythm(d: WrfDoc, back?: Work['back']) { const w = newWork(groundFromRhythm(d), { back }); store.open(w, { said: '只有節奏也能開始。先從一句低音來' }); store.setting({ mode: 'studio', tab: 'drums' }); }

export async function takeFile(f: File) {
  // a player file is not music: it becomes someone who can play here
  if (f.size < 400_000) { try { const t = await f.text(), d = JSON.parse(t) as { format?: string }; if (d?.format === 'wild-player') { const p = readPlayer(d); if (!p) { store.say('這位樂手的檔案讀不出來', 'error'); return; } if (!p.seats.includes('bass')) { store.say(`${p.name}不是低音手，請到 08 旋律對話找他`, 'warn'); return; } store.commit({ guests: [...store.w.guests.filter((x) => x.id !== p.id), p] }, `${p.name}來了`); store.setting({ mode: 'studio', tab: 'players' }); store.say(`${p.name}來了，在「樂手」裡`); return; } } catch { /* the reader below explains */ } }
  const x = await readFile(f, FORMAT);
  if (x.kind === 'error') { store.say(`${x.why}。織布台上的東西沒有變`, 'error'); return; }
  store.dlg = null; if (x.kind === 'own') { own(x.data); return; }
  if (x.kind === 'instrument') { store.inst(x.inst); store.say(x.warnings[0] ? `換成「${x.inst.name}」。${x.warnings[0]}` : `低音換成「${x.inst.name}」`); store.emit(); return; }
  if (x.kind === 'rhythm') { bringRhythm(x.doc); return; } bring(x.project);
}
function own(d: unknown, id = true) { const r = readWork(d); if (!r.ok) { store.say(`${r.why}織布台上的東西沒有變`, 'error'); return; } store.open(id ? r.work : { ...r.work, id: `${r.work.id}-c` }, { said: r.warnings[0] ?? `打開「${r.work.title}」` }); }
export async function openOwn(key: string) { await store.works.flush(); const p = await store.works.load(key).catch(() => null); if (!p) { store.say('這份作品讀不出來', 'error'); return; } store.dlg = null; own(p); }
export function startSong(id: string) { store.dlg = null; store.open(fromSong(id), { fresh: true }); }

/** Hand-overs: read once when the page opens. True = something arrived. */
export function receive(): boolean {
  const h = arrive(); if (!h) return false; if (h === 'gone') { store.say('這次帶過來的東西已經用過或過期了，回去再送一次', 'warn'); return false; }
  const inst = h.wif ? readInstrument(h.wif) : null, back = h.back ?? (h.from !== '03' && h.from !== '06' ? { tool: h.from as Exclude<Tool, '03'>, title: h.title } : undefined);
  if (h.wmf) { const x = read(h.wmf, FORMAT); if (x.kind !== 'work') { store.say(x.kind === 'error' ? x.why : '帶過來的作品讀不出來', 'error'); return false; } bring(x.project, { from: h.from, key: h.back?.key, back }); if (inst?.ok) store.commit({ inst: inst.inst }, `換成${inst.inst.name}`); return true; }
  if (h.wrf) { const x = read(h.wrf, FORMAT); if (x.kind === 'rhythm') { bringRhythm(x.doc, h.back); return true; } }
  if (inst?.ok) { store.open(store.w, {}); store.commit({ inst: inst.inst }, `換成${inst.inst.name}`); store.say(`「${inst.inst.name}」上線了，按播放聽它當低音`); return true; }
  store.say('帶過來的東西讀不出來，回去再送一次', 'error'); return false;
}

// ── away ──
const flat = { who: 'mine' as const, scene: 'full' as const, mute: [], solo: [], levels: { drums: 1, harmony: 1, melody: 1, bass: 1 } };
/** What the file will sound like: the whole band, the bass alone, or everyone but the bass. */
export const cutPlan = (w: Work, cut: Cut) => planOf(w.ground, w.line, w.inst, w.gain, { ...flat, levels: store.hear.levels, who: cut === 'rest' ? 'none' : 'mine', solo: cut === 'bass' ? ['bass'] : [] });
export async function takeWav(cut: Cut) { const w = store.w, r = await saveWav(`${w.title}${{ all: '', bass: ' 只有低音', rest: ' 沒有低音' }[cut]}`, cutPlan(w, cut)); if (r.peak === 0) throw new Error('這一段沒有聲音'); return r; }
export const takeWork = () => saveWork(projectOf(store.w).project);
export const takeMidi = () => saveMidi(projectOf(store.w).project);
export const takeOwn = () => { download(fileName(store.w.title, OWN_EXT), writeWork(store.w), 'application/json'); };
export const takeRhythm = () => { const d = bassRhythm(store.w); if (!d) throw new Error('還沒有低音可以拿節奏'); download(fileName(d.title, '.wild-rhythm.json'), serializeWrf(d), 'application/json'); };
export const takeSound = () => saveInstrument(store.w.inst);
export const takePlayer = (p: unknown, name: string) => download(fileName(name, '.wild-player.json'), JSON.stringify(p, null, 1), 'application/json');

const back = () => ({ tool: '07' as const, key: store.w.id, title: store.w.title });
/** Goes on in another tool with the live work. Where that is impossible the same thing becomes a file, and the reason is said. */
export async function goOn(to: Exclude<Tool, '07'>) {
  const w = store.w, dev = import.meta.env.DEV; await store.works.flush();
  const p = to === '05' ? projectOf(w, 'all', 'melody').project : projectOf(w).project, ok = to === '03' ? (() => { const d = bassRhythm(w); return !!d && send('03', { from: '07', title: d.title, wrf: serializeWrf(d) }, dev); })() : to === '06' ? send('06', { from: '07', title: w.inst.name, inst: w.inst, back: back() }, dev) : to === '08' ? send('08', { from: '07', title: w.title, project: p, back: back(), aim: 'bass' }, dev) : send(to, { from: '07', title: w.title, project: p, back: w.back?.tool === to ? w.back : back() }, dev);
  if (ok) return; if (to === '03') takeRhythm(); else if (to === '06') takeSound(); else saveWork(p); store.say(`現在沒辦法直接打開${NAMES[to]}，檔案存下來了，到那邊匯入就好`);
}
