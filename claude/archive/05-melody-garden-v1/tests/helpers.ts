import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseWild } from '@core/storage/wmf';
import { parseWrf, type WrfDoc } from '@core/storage/wrf';
import type { Project } from '@core/domain/types';
import { LEAD, type Mel } from '../src/engine/types';
import { DEFAULT_SPACE } from '../src/engine/space';
import { NEUTRAL } from '../src/engine/envs';

const dir = resolve(__dirname, '../fixtures');
export const text = (f: string) => readFileSync(resolve(dir, f), 'utf8');

export function wmf(f: string): Project {
  const r = parseWild(text(f));
  if (!r.ok || !r.project) throw new Error(r.errors.join(' '));
  return r.project;
}
export function wrf(f: string): WrfDoc {
  const r = parseWrf(text(f));
  if (!r.ok) throw new Error(r.errors.join(' '));
  return r.doc;
}

/** One track of a WMF as a line (deep copy). */
export function melOf(p: Project, track = 'lead'): Mel {
  return { notes: structuredClone(p.notes.filter((n) => n.trackId === track)).map((n) => ({ ...n, trackId: LEAD })), lengthTicks: p.lengthTicks };
}

export const seedRef = () => melOf(wmf('garden-seed-reference.wild.json'));
export const space = DEFAULT_SPACE;
export const prefs = NEUTRAL;
export const byStart = (m: Mel) => [...m.notes].sort((a, b) => a.startTick - b.startTick || a.pitch - b.pitch);
export const snapshot = (x: unknown) => JSON.stringify(x);
