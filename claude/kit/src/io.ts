/** Files and hand-overs. */
import { bufferChannels, safetyScale } from '@core/audio/render';
import { exportMidi } from '@core/storage/midi';
import { clearHandoffHash, handoffFromHash, putHandoff, takeHandoff, toolUrl, type Handoff, type Tool } from '@core/storage/handoff';
import { audioStats, encodeWav } from '@core/storage/wav';
import { exportWild, MAX_BYTES, parseWild, safeFileName } from '@core/storage/wmf';
import { parseWrf, type WrfDoc } from '@core/storage/wrf';
import type { Project } from '@core/domain/types';
import { readInstrument, WIF_EXT, writeInstrument, type Instrument } from './instrument';
import { render, type Plan } from './play';

export function download(name: string, data: BlobPart, type: string) { const a = document.createElement('a'), u = URL.createObjectURL(new Blob([data], { type })); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); }
export const fileName = safeFileName;
export type Incoming = { kind: 'work'; project: Project } | { kind: 'rhythm'; doc: WrfDoc } | { kind: 'instrument'; inst: Instrument; warnings: string[] } | { kind: 'own'; data: Record<string, unknown> } | { kind: 'error'; why: string };
/** Reads any WILD COMPOSER file. `own` = this tool's project format. Nothing is changed when it fails. */
export function read(text: string, own: string): Incoming {
  if (text.length > MAX_BYTES * 2) return { kind: 'error', why: '檔案太大' };
  let d: { format?: string } | null; try { d = JSON.parse(text) as { format?: string }; } catch { return { kind: 'error', why: '檔案讀不出來，可能已經損毀' }; }
  if (d?.format === own) return { kind: 'own', data: d as Record<string, unknown> };
  if (d?.format === 'wild-instrument') { const r = readInstrument(d); return r.ok ? { kind: 'instrument', inst: r.inst, warnings: r.warnings } : { kind: 'error', why: r.error }; }
  if (d?.format === 'wild-rhythm') { const r = parseWrf(text); return r.ok ? { kind: 'rhythm', doc: r.doc } : { kind: 'error', why: r.errors[0] }; }
  if (d?.format === 'wild-music') { const r = parseWild(text); return r.ok && r.project ? { kind: 'work', project: r.project } : { kind: 'error', why: r.errors[0] ?? '格式不對' }; }
  return { kind: 'error', why: '這不是 WILD COMPOSER 的檔案' };
}
export async function readFile(f: File, own: string): Promise<Incoming> { if (/\.(mp3|wav|m4a|ogg|flac|aac|midi?)$/i.test(f.name)) return { kind: 'error', why: '這裡讀 .wild.json、.wild-rhythm.json 和 .wild-instrument.json' }; if (f.size > MAX_BYTES * 2) return { kind: 'error', why: '檔案太大' }; try { return read(await f.text(), own); } catch { return { kind: 'error', why: '這個檔案打不開' }; } }

export interface WavResult { bytes: Uint8Array; peak: number; seconds: number; scaled: number }
export async function wav(p: Plan, o: Parameters<typeof render>[1] = {}): Promise<WavResult> { const b = await render(p, o), ch = bufferChannels(b), scaled = safetyScale(ch, 0.97), s = audioStats(ch, b.sampleRate); return { bytes: encodeWav(ch, b.sampleRate), peak: s.peak, seconds: s.seconds, scaled }; }
export async function saveWav(title: string, p: Plan, o?: Parameters<typeof render>[1]) { const w = await wav(p, o); download(safeFileName(title, '.wav'), w.bytes as BlobPart, 'audio/wav'); return w; }
export const saveWork = (p: Project) => download(safeFileName(p.title, '.wild.json'), exportWild(p), 'application/json');
export const saveMidi = (p: Project) => download(safeFileName(p.title, '.mid'), exportMidi(p, { pitchBend: true }) as BlobPart, 'audio/midi');
export const saveInstrument = (i: Instrument) => download(safeFileName(i.name, WIF_EXT), writeInstrument(i), 'application/json');

/** Opens another tool with this work on the deployed site. False = not reachable (dev server, full storage): save a file instead. */
export function send(to: Tool, h: { from: Tool; title: string; project?: Project; wrf?: string; inst?: Instrument; back?: Handoff['back']; aim?: string }, dev: boolean): boolean {
  const u = dev ? null : toolUrl(to); if (!u) return false;
  try { const x = putHandoff({ from: h.from, title: h.title, wmf: h.project ? exportWild(h.project) : '', intent: 'free', ...(h.wrf ? { wrf: h.wrf } : {}), ...(h.inst ? { wif: writeInstrument(h.inst) } : {}), ...(h.back ? { back: h.back } : {}), ...(h.aim ? { aim: h.aim } : {}) }); location.assign(`${u}#handoff=${x.id}`); return true; } catch { return false; }
}
/** What this page was opened with, once. null = opened normally; 'gone' = already used or expired. */
export function arrive(): Handoff | 'gone' | null { const w = handoffFromHash(); if (!w) return null; clearHandoffHash(); return takeHandoff(w.id) ?? 'gone'; }
