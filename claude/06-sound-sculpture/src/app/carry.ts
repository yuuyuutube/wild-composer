/** Bringing sounds and music in, and taking them away. Whatever cannot be read changes nothing. */
import type { Project } from '@core/domain/types';
import type { Tool } from '@core/storage/handoff';
import { exportWild } from '@core/storage/wmf';
import { serializeWrf } from '@core/storage/wrf';
import { fromPatch, readInstrument, type Instrument } from '@kit/instrument';
import { arrive, download, fileName, read, readFile, saveInstrument, saveMidi, saveWav, saveWork, send } from '@kit/io';
import { TOOL_NAMES } from '@kit/ui/parts';
import { withSkin } from '../library';
import { FORMAT, listOfLosses, PROJECT_EXT, readProject } from '../model/project';
import type { SoundCard } from '../model/types';
import { seatLane, type Ear } from './listen';
import { store, type Work } from './store';

/** Sounds inside a work, one per voice that plays something. */
export const soundsIn = (p: Project): Array<{ id: string; name: string; inst: Instrument }> => p.tracks.flatMap((t) => { const q = p.patches.find((x) => x.id === t.patchId); return q && p.notes.some((n) => n.trackId === t.id) ? [{ id: t.id, name: t.name, inst: dressed({ ...fromPatch(q), name: q.name || t.name }) }] : []; });
/** Sounds from outside have no picture of their own yet. */
const dressed = (i: Instrument) => (i.extensions ? i : withSkin(i, 'ceramic'));

/** A work can lend its tune or its sounds: asked once. */
export function bring(p: Project, from = '', back?: Record<string, unknown>) { if (!p.notes.length) { store.say('這份作品裡沒有音符，換一份試試', 'warn'); return; } store.arrived = { title: p.title, tool: from, project: p, ...(back ? { back } : {}) }; store.show('arrived'); }
export function playIt() { const a = store.arrived; if (!a?.project) return; store.arrived = null; store.home = a.tool ? a : null; store.dlg = null; store.setting({ mode: store.settings.mode === 'lab' ? 'studio' : store.settings.mode }); store.music(a.project, exportWild(a.project)); store.say(`「${a.title}」放上來了，現在由${store.now.name}演奏`); }
export function shapeIt(i: Instrument) { const a = store.arrived; store.arrived = null; store.home = a?.tool ? a : null; store.dlg = null; if (a?.project) { store.ctx = { ...store.ctx, song: null, work: exportWild(a.project) }; const g = store.ground; if (g && !seatLane(g, store.ctx.place)) store.ctx.place = seatLane(g, 'melody') ? 'melody' : 'harmony'; } store.setting({ mode: 'studio' }); store.put(i); }

export async function takeFile(f: File) {
  const x = await readFile(f, FORMAT); if (x.kind === 'error') { store.say(`${x.why}。你手上的聲音沒有變`, 'error'); return; }
  store.dlg = null; if (x.kind === 'own') { await own(x.data); return; }
  if (x.kind === 'instrument') { store.put(dressed(x.inst), `打開${x.inst.name}`); store.say(x.warnings[0] ? `「${x.inst.name}」放上來了。${x.warnings[0]}` : `「${x.inst.name}」放上來了`); return; }
  if (x.kind === 'rhythm') { if (!store.ground) store.ctx.song = 'song-second-cup'; store.context({ rhythm: { title: x.doc.title, doc: x.doc } }); store.setting({ mode: 'studio', ear: 'song' }); store.again(); store.say(`鼓換成「${x.doc.title || '你的節奏'}」`); return; }
  bring(x.project);
}
async function own(d: unknown) {
  const r = readProject(d); if (!r.ok) { store.say(`${r.error}。你手上的聲音沒有變`, 'error'); return; } await store.works.flush(); store.load(r.project as Work);
  // kept sounds that came with the file join the shelf; nothing on the shelf is replaced
  const news = r.project.cards.filter((c: SoundCard) => !store.cards.some((y) => y.key === c.key)); for (const c of news) await store.works.shelf.put('instruments', c).catch(() => undefined); store.cards = [...news, ...store.cards]; store.saveSoon(); store.say(r.warnings[0] ?? `打開「${r.project.now.name}」${news.length ? `，架子上多了 ${news.length} 件` : ''}`, r.warnings.length ? 'warn' : 'info');
}
export async function openOwn(key: string) { await store.works.flush(); const w = await store.works.load(key).catch(() => null), r = w && readProject(w); if (!r || !r.ok) { store.say('這份作品讀不出來', 'error'); return; } store.dlg = null; store.load(r.project as Work); store.setting({ last: key }); store.sing(); }

/** Handed over from another tool, once, when the page opens. */
export function receive(): boolean {
  const h = arrive(); if (!h) return false; if (h === 'gone') { store.say('這次帶過來的東西已經用過或過期了，回去再送一次', 'warn'); return false; }
  const inst = h.wif ? readInstrument(h.wif) : null, back = (h.back ?? (h.from !== '03' && h.from !== '06' ? { tool: h.from, title: h.title } : undefined)) as Record<string, unknown> | undefined;
  if (h.wmf) { const x = read(h.wmf, FORMAT); if (x.kind === 'work') { if (inst?.ok) store.put(dressed(inst.inst), `打開${inst.inst.name}`, { sing: false }); bring(x.project, h.from, back); return true; } store.say(x.kind === 'error' ? x.why : '帶過來的作品讀不出來', 'error'); return false; }
  if (inst?.ok) { store.home = { title: h.title, tool: h.from, ...(back ? { back } : {}) }; store.put(dressed(inst.inst), `打開${inst.inst.name}`, { sing: false }); store.setting({ mode: 'studio' }); store.say(`「${inst.inst.name}」在陶輪上了`); return true; }
  if (h.wrf) { const x = read(h.wrf, FORMAT); if (x.kind === 'rhythm') { store.ctx.song ??= 'song-second-cup'; store.context({ rhythm: { title: x.doc.title, doc: x.doc } }); store.setting({ mode: 'studio', ear: 'song' }); store.say(`鼓換成「${x.doc.title || '你的節奏'}」`); return true; } }
  store.say('帶過來的東西讀不出來，回去再送一次', 'error'); return false;
}

// ── away ──
export const WAVS: Array<{ id: string; ear: Ear; name: string; what: string }> = [{ id: 'one', ear: 'one', name: '一個音', what: 'WAV，已經錄成聲音' }, { id: 'phrase', ear: 'phrase', name: '樂句', what: 'WAV，一小段旋律' }, { id: 'chords', ear: 'chords', name: '和弦', what: 'WAV，幾個和弦' }, { id: 'song', ear: 'song', name: '在歌裡', what: 'WAV，和其他樂器一起' }];
export async function takeWav(ear: Ear) { const i = store.now, w = await saveWav(`${i.name} ${WAVS.find((x) => x.ear === ear)?.name ?? ''}`.trim(), store.planAs(ear, { ...store.one, len: 'mid' })); if (w.peak === 0) throw new Error('這一段沒有聲音'); return w; }
export const takeInst = (i = store.now) => saveInstrument(i);
export const takeWork = () => saveWork(store.wmf().project);
export const takeMidi = () => saveMidi(store.wmf().project);
export const takeAll = () => download(fileName(store.now.name, PROJECT_EXT), store.projectText(), 'application/json');
export const losses = () => listOfLosses(store.now);
const back = () => ({ tool: '06' as const, key: store.id, title: store.now.name });
/** Goes on in another tool. Where that is impossible the same thing becomes a file, and the reason is said. */
export async function goOn(to: Tool) {
  await store.works.flush(); const i = store.now, h = store.home, dev = import.meta.env.DEV, inst = to === '06' || to === '07' || to === '08', p = inst ? null : store.wmf().project, own = h?.back && h.back.tool === to ? h.back : back();
  const ok = send(to, { from: '06', title: i.name, inst: i, ...(p ? { project: p } : {}), back: own as ReturnType<typeof back> }, dev); if (ok) return;
  if (p) saveWork(p); else takeInst(); store.say(`現在沒辦法直接打開${TOOL_NAMES[to]}，檔案存下來了，到那邊匯入就好`);
}
export { serializeWrf };
