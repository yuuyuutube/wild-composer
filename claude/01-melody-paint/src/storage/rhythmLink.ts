/**
 * The groove companion ⇄ 03 RHYTHM STAMP link, shared by 01 and 02.
 *
 *   「匯入自己的節奏」   a .wild-rhythm.json becomes the work's groove (exactly as written)
 *   「在 03 編輯」       the work (WMF, unchanged) + what the groove plays now (WRF) open in 03
 *   「匯出為 WRF」       what the groove plays now, as a .wild-rhythm.json
 *   from 03             the WRF that comes back replaces only the groove (one Undo step)
 *
 * The rhythm is stored in the work's own namespaced extension (groove.rhythm), so the WMF v0.1
 * music data and schema are untouched. Nothing leaves the browser.
 */
import type { CustomRhythm, GrooveSettings } from '../domain/grooves';
import { putHandoff, toolUrl, type Handoff } from './handoff';
import { parseWrf, serializeWrf, type WrfDoc } from './wrf';
import { rhythmFromWrf, wrfFromGroove } from './wrfBridge';

export type RhythmRead = { ok: true; rhythm: CustomRhythm; doc: WrfDoc; notes: string[] } | { ok: false; errors: string[] };

export function readRhythmText(text: string, fileName = '', workTempo?: number): RhythmRead {
  const r = parseWrf(text);
  if (!r.ok) return { ok: false, errors: r.errors };
  const notes = [...r.warnings];
  if (workTempo && Math.abs(r.doc.tempoBpm - workTempo) >= 1) notes.push(`這個節奏原本是 ${Math.round(r.doc.tempoBpm)} BPM，會跟著這首的 ${Math.round(workTempo)} BPM 播放（拍子位置不變）。`);
  return { ok: true, rhythm: rhythmFromWrf(r.doc, fileName || r.doc.title), doc: r.doc, notes };
}

export const rhythmFileName = (title: string) => `${(title || '我的節奏').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_').trim().slice(0, 80) || '我的節奏'}.wild-rhythm.json`;

/** The groove as a WRF file (null when nothing plays). */
export function grooveWrfText(s: GrooveSettings, tempoBpm: number, workTitle: string): { name: string; text: string } | null {
  const doc = wrfFromGroove(s, tempoBpm, `groove-${Date.now().toString(36)}`, s.rhythm?.title ?? undefined);
  if (!doc) return null;
  return { name: rhythmFileName(s.rhythm?.title ?? `${workTitle} 鼓點`), text: serializeWrf(doc) };
}

/**
 * Open the work + its groove in 03. Returns false when 03 cannot be reached with the same storage
 * (dev servers): the caller then downloads the files instead.
 */
export function openIn03(h: Omit<Handoff, 'id' | 'at'>, dev = false): boolean {
  const url = dev ? null : toolUrl('03');
  if (!url) return false;
  try {
    const put = putHandoff(h);
    location.assign(`${url}#handoff=${put.id}`);
    return true;
  } catch { return false; }
}

/** What 03 sent back for the groove (null if the hand-over carries no valid rhythm). */
export function rhythmFromHandoff(h: Handoff, workTempo?: number): RhythmRead | null {
  if (h.from !== '03' || !h.wrf) return null;
  return readRhythmText(h.wrf, '03 RHYTHM STAMP', workTempo);
}
