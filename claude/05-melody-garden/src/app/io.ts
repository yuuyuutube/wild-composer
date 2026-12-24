/** Everything that enters or leaves. Import never touches what is open until you say so; exports say what they lose first. */
import { bufferChannels, EXPORT_SAMPLE_RATE, renderProject, safetyScale } from '@core/audio/render';
import { stampFromSelection } from '@core/domain/privateStamps';
import { openIn04, returnInfoOf } from '@core/storage/collageReturn';
import { saveStamp } from '@core/storage/db';
import { clearHandoffHash, handoffFromHash, putHandoff, takeHandoff, toolUrl, type Tool } from '@core/storage/handoff';
import { exportMidi, midiLosses } from '@core/storage/midi';
import { audioStats, encodeWav } from '@core/storage/wav';
import { exportWild, MAX_BYTES, parseWild, safeFileName } from '@core/storage/wmf';
import { parseWrf, serializeWrf, WRF_EXT, type WrfDoc } from '@core/storage/wrf';
import { newId } from '@core/domain/ids';
import type { Project } from '@core/domain/types';
import * as G from '../music/garden';
import type { Rev } from '../music/garden';
import { leadFromTrack, leadProject, lookAt, melodyFrom, returnOf, revToWmf, rhythmWorld, seedFromRhythm, withWorld, worldFrom, worldToWrf, toNotes } from '../music/exchange';
import { BAR, barsIn } from '../music/model';
import { grooveOf } from '../music/worlds';
import { store } from './store';
import { shelve } from './db';
import { ui, type Ask } from '../ui/ui';

const DEV = import.meta.env.DEV;
export function download(name: string, blob: Blob) {
  const a = document.createElement('a'), url = URL.createObjectURL(blob);
  a.href = url; a.download = name; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
const save = (name: string, data: BlobPart, type: string) => download(name, new Blob([data], { type }));

// ── in ──
export async function importFile(f: File) {
  if (/\.(mp3|wav|m4a|ogg|flac|aac|mid|midi)$/i.test(f.name)) { store.say(/\.midi?$/i.test(f.name) ? '這裡不讀 MIDI 檔，可以用 .wild.json 帶旋律進來' : '這裡不讀錄音檔，可以用 .wild.json 帶旋律進來', 'warn', 5200); return; }
  if (f.size > 24 * 1024 * 1024) { store.say('檔案太大了，備份檔上限 24 MB，其他上限 10 MB', 'error', 5200); return; }
  let text = '';
  try { text = await f.text(); } catch { store.say('這個檔案打不開', 'error'); return; }
  await importText(text, f.name);
}
export async function importText(text: string, name: string): Promise<boolean> {
  let head: { format?: unknown } | null = null;
  try { head = JSON.parse(text) as { format?: unknown }; } catch { store.say(`「${name || '檔案'}」讀不出來，可能已經損毀。花園沒有改變`, 'error', 6000); return false; }
  if (head?.format === G.GARDEN_FORMAT) return restore(text);
  if (text.length > MAX_BYTES) { store.say('檔案超過 10 MB，沒有匯入', 'error', 6000); return false; }
  if (head?.format === 'wild-rhythm') {
    const r = parseWrf(text);
    if (!r.ok) { store.say(`節奏檔不能匯入：${r.errors[0]}。花園沒有改變`, 'error', 6000); return false; }
    ask({ kind: 'rhythm', doc: r.doc, name: r.doc.title ?? name.replace(/\.wild-rhythm\.json$/i, '') });
    return true;
  }
  const r = parseWild(text);
  if (!r.ok || !r.project) { store.say(`不能匯入：${r.errors[0] ?? '格式不對'}。花園沒有改變`, 'error', 6000); return false; }
  return offer(r.project, 'file');
}
function ask(a: Ask) { store.stop(); ui.sheet = null; ui.ask = a; store.emit(); }
/** A work came in: one voice is the melody, the rest can become its world. You decide which is which. */
export function offer(p: Project, from: string, back?: Record<string, unknown>): boolean {
  if (!p.notes.length) { store.say('這份作品裡還沒有音', 'warn'); return false; }
  ask({ kind: 'melody', look: lookAt(p), from, back });
  return true;
}
async function restore(text: string) {
  const r = G.readBackup(text);
  if (!r.ok) { store.say(`${r.why}目前的花園沒有改變`, 'error', 6000); return false; }
  await store.saveNow();
  store.open({ ...r.garden, id: newId('garden'), updated: Date.now() });
  store.save();
  store.say(`已還原「${r.garden.title}」。原本的花園也還在`, 'info', 5000);
  return true;
}
export const TOOL_NAMES: Record<string, string> = { file: '檔案', '01': '01 畫旋律', '02': '02 調和聲', '03': '03 節奏印章', '04': '04 音樂拼貼' };
/** Accept the dialog: plant the melody and / or open the rest as 我的世界. */
export function takeIn(p: Project, melody: string | null, backing: string[], from: string, at: { a: number; b: number }, back?: Record<string, unknown>) {
  const whole = at.a === 0 && at.b === p.lengthTicks;
  const world = backing.length ? worldFrom(p, backing, p.title, at) : null;
  if (!melody) { if (!world) return; useWorld(world); if (!store.g.order.length) store.commit({ ...store.g, title: p.title || store.g.title }); if (store.g.mode === 'garden' && !store.g.order.length) store.set({ home: true }); return; }
  store.plantPhrase(melodyFrom(p, melody, at), {
    name: (p.title || '匯入的旋律').slice(0, 60), op: { kind: 'import', name: TOOL_NAMES[from] ?? '檔案', engine: 'import', params: { from, ...(whole ? {} : { bars: [at.a / BAR + 1, at.b / BAR] }) } },
    lead: leadFromTrack(p, melody), bpm: p.tempoBpm, world: world ?? undefined,
    ...(whole ? { src: p } : {}),
    origin: { tool: from, title: p.title, ...(back ? { back } : {}), ...(returnInfoOf(p) ? { back: { ...(back ?? {}), collage: returnInfoOf(p) as unknown as Record<string, unknown> } } : {}) },
  });
}
function useWorld(w: ReturnType<typeof worldFrom>) { const empty = !store.g.order.length; store.setWorld(w); if (empty) store.home = true; }
export function takeRhythm(doc: WrfDoc, how: 'drums' | 'seed', voice: string | null, path: 'three' | 'same' | 'chord' | 'contour' = 'three') {
  if (how === 'drums') { store.setWorld(rhythmWorld(store.world, doc)); store.say(store.rev && Math.abs(store.rev.bpm - doc.tempoBpm) > 0.5 ? `鼓換成「${doc.title ?? '匯入的節奏'}」。它原本是 ${Math.round(doc.tempoBpm)} BPM，現在照旋律的 ${Math.round(store.rev.bpm)}` : '鼓換好了', 'info', 5200); return; }
  const r = seedFromRhythm(doc, voice, store.world, { path } as never);
  store.plantPhrase(r.phrase, { name: `${doc.title ?? '節奏'}的旋律`, op: { kind: 'import', name: '從節奏長出來', engine: '03-rhythm-to-melody', params: { voice, onsets: r.onsets } }, bpm: doc.tempoBpm, origin: { tool: '03', title: doc.title ?? '' } });
}
/** Opened from another tool on the same site. */
export async function receive(): Promise<boolean> {
  const want = handoffFromHash();
  if (!want) return false;
  clearHandoffHash();
  const h = takeHandoff(want.id);
  if (!h) { store.say('沒有收到作品，可能已經打開過了。也可以按「匯入」', 'warn', 6000); return true; }
  if (h.wrf && !h.wmf) { const r = parseWrf(h.wrf); if (r.ok) ask({ kind: 'rhythm', doc: r.doc, name: h.title }); else store.say(`節奏沒有帶過來：${r.errors[0]}`, 'error', 6000); return true; }
  const r = parseWild(h.wmf);
  if (!r.ok || !r.project) { store.say(`沒有帶過來：${r.errors[0] ?? '格式不對'}`, 'error', 6000); return true; }
  await store.saveNow();
  store.fresh();
  offer(r.project, h.from, h.back as Record<string, unknown> | undefined);
  return true;
}

// ── out ──
export type Hear = 'solo' | 'all';
export function wavProject(r: { phrase: Rev['phrase']; lead: Rev['lead']; bpm: number }, how: Hear): Project {
  const w = store.world, p = leadProject(r.phrase, r.lead, r.bpm, w, store.g.title, 'wav');
  return how === 'all' ? withWorld(p, w) : p;
}
export async function wavOf(p: Project, how: Hear) {
  const gr = how === 'all' ? grooveOf(store.world) : null;
  const buf = await renderProject(p, { groove: gr }), chs = bufferChannels(buf);
  safetyScale(chs, 0.97);
  return { bytes: encodeWav(chs, EXPORT_SAMPLE_RATE), stats: audioStats(chs, EXPORT_SAMPLE_RATE) };
}
export const seconds = (len: number, bpm: number) => (len / 960) * (60 / bpm);
export async function exportWav(r: { name: string; phrase: Rev['phrase']; lead: Rev['lead']; bpm: number }, how: Hear) { const x = await wavOf(wavProject(r, how), how); save(safeFileName(r.name, how === 'solo' ? '-旋律.wav' : '.wav'), x.bytes as BlobPart, 'audio/wav'); return x.stats; }
export function wmfText(r: Rev, world: boolean) { const p = revToWmf(store.g, r, { world }); return exportWild(p); }
export function exportWmf(r: Rev, world: boolean) { save(safeFileName(r.name, '.wild.json'), wmfText(r, world), 'application/json'); }
export function midiInfo(r: Rev, world: boolean) { return midiLosses(revToWmf(store.g, r, { world }), undefined, { pitchBend: true }); }
export function exportMid(r: Rev, world: boolean) { save(safeFileName(r.name, '.mid'), exportMidi(revToWmf(store.g, r, { world }), { pitchBend: true }) as BlobPart, 'audio/midi'); }
export function exportWrf() { const d = worldToWrf(store.world, store.rev?.bpm ?? 96); if (d) save(safeFileName(d.title ?? store.g.title, WRF_EXT), serializeWrf(d), 'application/json'); }
export function exportBackup() { save(safeFileName(store.g.title, '.vine-garden.json'), G.writeBackup(store.g), 'application/json'); }
/** A rev-shaped thing for the whole band of phrases (not planted). */
export function stripAsRev(): Rev | null { const s = store.g.strip, r = store.rev ?? store.g.revs[store.g.order[0]]; if (!r || !s.clips.length) return null; return { ...r, id: `strip-${s.id}`, name: `${store.g.title}・整段`, phrase: G.stripPhrase(s), src: undefined, parents: [] }; }

export async function sendTo(tool: Tool, r: Rev, world: boolean) {
  await store.saveNow();
  store.stop();
  const back = returnOf(store.g, store.g.revs[r.id] ? r.id : store.g.sel ?? '');
  if (tool === '04') {
    // 04 takes the melody; the players it sent along are still in the song
    const base = revToWmf(store.g, { ...r, src: undefined }, { world: false }), p = back ? { ...base, extensions: { ...(base.extensions ?? {}), 'claude.wild-composer.collage-return': back } } : base;
    await shelve(store.g.id, store.g.title, p);
    if (openIn04('05', r.name, exportWild(p), DEV)) return;
    save(safeFileName(r.name, '.wild.json'), exportWild(p), 'application/json');
    store.say('已存成檔案。在 04 按「匯入」打開它', 'info', 6000);
    return;
  }
  const wmf = wmfText(r, world), url = DEV ? null : toolUrl(tool), wrf = tool === '03' || !world ? undefined : (() => { const d = worldToWrf(store.world, r.bpm); return d ? serializeWrf(d) : undefined; })();
  if (url) try { const h = putHandoff({ from: '05', title: r.name, wmf, intent: 'free', ...(wrf ? { wrf } : {}), back: { tool: '05', key: store.g.id, title: store.g.title } }); location.assign(`${url}#handoff=${h.id}`); return; } catch { /* storage full: the file instead */ }
  save(safeFileName(r.name, '.wild.json'), wmf, 'application/json');
  store.say(`已存成檔案。在 ${tool} 按「匯入」打開它`, 'info', 6000);
}
export async function toStamp(r: Rev) {
  const p = leadProject(r.phrase, r.lead, r.bpm, store.world, r.name, 'stamp');
  try { await saveStamp(stampFromSelection(p, toNotes(r.phrase, 'lead'), r.name, 'lead')); store.say('存成旋律印章了，01 和育苗室都看得到'); } catch { store.say('印章沒有存成功，瀏覽器可能不允許儲存', 'error', 5000); }
}
export const lengthText = (len: number, bpm: number) => `${barsIn(len) === len / BAR ? len / BAR : (len / BAR).toFixed(2)} 小節，${seconds(len, bpm).toFixed(1)} 秒`;
