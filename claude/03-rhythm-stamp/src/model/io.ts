/**
 * Files in and out of 03 (pure): accompaniment from a WMF work, the native backup.
 * WRF lives in contracts/ + pattern.ts; MIDI in midi.ts; WAV in audio/render.ts.
 */
import { EXT as CORE_EXT, type Project } from '@core/domain/types';
import { isCustomRhythm, type GrooveSettings } from '@core/domain/grooves';
import { validateWrf } from '../contracts/wrf';
import { patternOf, toWrf } from './pattern';
import { DEFAULT_SETTINGS, WORK_FORMAT, WORK_SCHEMA, type Accompaniment, type Work } from './types';

export const BACKUP_FORMAT = 'claude.wild-composer.rhythm-backup';

/** A WMF work as the music to play along with: notes exactly as received; its own drums kept for comparison. */
export function accompanimentFrom(p: Project, source: Accompaniment['source']): Accompaniment {
  const g = (p.extensions?.[CORE_EXT] as { groove?: Partial<GrooveSettings & { on: boolean; volume: number }> } | undefined)?.groove;
  const groove = g && g.on && (typeof g.preset === 'string' || isCustomRhythm(g.rhythm))
    ? {
      preset: typeof g.preset === 'string' ? g.preset : 'velvet',
      variant: typeof g.variant === 'number' ? g.variant : 0,
      swing: typeof g.swing === 'number' ? g.swing : null,
      density: typeof g.density === 'number' ? g.density : 1,
      dynamics: typeof g.dynamics === 'number' ? g.dynamics : 0.5,
      volume: typeof g.volume === 'number' ? g.volume : 0.55,
      rhythm: isCustomRhythm(g.rhythm) ? g.rhythm : null,
    }
    : null;
  const notes: string[] = [];
  if (!p.notes.length) notes.push('這個作品沒有音符，只有它自己的鼓。');
  return { title: p.title || '我的音樂', source, wmf: p, gain: 0.8, groove, notes };
}

export function makeBackup(w: Work): string {
  return JSON.stringify({ format: BACKUP_FORMAT, version: 1, savedAt: Date.now(), work: w }, null, 1);
}

export function readBackup(text: string): { ok: true; work: Work } | { ok: false; errors: string[] } {
  if (text.length > 40 * 1024 * 1024) return { ok: false, errors: ['備份檔太大（上限 40 MB）。'] };
  let x: { format?: unknown; version?: unknown; work?: Work };
  try { x = JSON.parse(text); } catch { return { ok: false, errors: ['備份檔損毀：不是有效的 JSON。'] }; }
  if (x?.format !== BACKUP_FORMAT || x.version !== 1) return { ok: false, errors: ['這不是 03 節奏印章工作室的備份檔。'] };
  const w = x.work;
  if (!w || w.format !== WORK_FORMAT || w.schema !== WORK_SCHEMA || !Array.isArray(w.patterns) || !w.patterns.length || !Array.isArray(w.voices)) return { ok: false, errors: ['備份裡的作品不完整。'] };
  for (const p of w.patterns) {
    const v = validateWrf(toWrf(w, p));
    if (!v.ok) return { ok: false, errors: [`「${p.name}」有問題：${v.errors[0]}`] };
  }
  if (!w.patterns.some((p) => p.id === w.activeId)) w.activeId = w.patterns[0].id;
  return { ok: true, work: { ...w, settings: { ...DEFAULT_SETTINGS, ...(w.settings ?? {}) }, wizard: w.wizard ?? null } };
}

/** Bars of the active pattern (display). */
export const barsOf = (w: Work) => patternOf(w).lengthTicks / 3840;
