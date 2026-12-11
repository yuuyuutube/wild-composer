/**
 * The round trip 04 MUSIC COLLAGE → 01 / 02 → 04.
 *
 * 04 sends a stretch of a song as an ordinary WMF; the project carries this namespaced
 * extension so the work can find its way back (which song, which section, which bars,
 * at which revision). 01 and 02 keep unknown extensions as they are, so it survives
 * drawing / re-harmonising. Nothing here is part of the shared WMF contract; another
 * implementation that drops it is fine — 04 then asks where the music should go.
 */
import type { Project } from '../domain/types';
import { putHandoff, toolUrl, type Tool } from './handoff';

export const RETURN_EXT = 'claude.wild-composer.collage-return';

export interface CollageReturn {
  v: 1;
  /** The 04 song's storage key. */
  songKey: string;
  songTitle: string;
  sectionId: string;
  sectionTitle: string;
  /** Song ticks: where the sent stretch starts and how long it is. */
  start: number;
  length: number;
  tempoBpm: number;
  /** 04 players (lanes) that were sent along. */
  sentLaneIds: string[];
  /** What the trip is for: draw a melody (01), redo the harmony (02) or grow the melody (05). */
  target: '01' | '02' | '05';
  /** The song's updatedAt when it was sent (to notice changes made meanwhile). */
  revision: number;
  sentAt: number;
}

export function returnInfoOf(p: Project): CollageReturn | null {
  const r = p.extensions?.[RETURN_EXT] as Partial<CollageReturn> | undefined;
  if (!r || r.v !== 1 || typeof r.songKey !== 'string' || typeof r.start !== 'number' || typeof r.length !== 'number' || r.length <= 0) return null;
  return r as CollageReturn;
}

export function withReturnInfo(p: Project, r: CollageReturn | null): Project {
  const ext = { ...(p.extensions ?? {}) };
  if (r) ext[RETURN_EXT] = r; else delete ext[RETURN_EXT];
  return { ...p, extensions: ext };
}

/**
 * 「帶回 04」: open 04 on the same site with this work, or — where 04 cannot be reached
 * with the same storage (dev servers, a full storage) — return false so the caller
 * downloads the file instead.
 */
export function openIn04(from: Tool, title: string, wmf: string, dev: boolean): boolean {
  const url = dev ? null : toolUrl('04');
  if (!url) return false;
  try {
    const h = putHandoff({ from, title, wmf, intent: 'free' });
    location.assign(`${url}#handoff=${h.id}`);
    return true;
  } catch { return false; }
}
