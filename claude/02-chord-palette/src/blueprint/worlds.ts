/**
 * Parallel worlds lite (P1, pure): the SAME chord skeleton played in another
 * world — timbre, playing pattern, bass strategy and drums change; the chords'
 * upper pitches and every strip boundary stay exactly as they are, and so does
 * the melody (pitch, time, timbre, velocity). Locked strips are not touched; a
 * locked bass keeps its pitch. Tempo is kept (a fixed comparison variable).
 *
 * (2.0's 平行和聲 is different: same melody, other chords.)
 */
import type { Project } from '@core/domain/types';
import { EXT } from '@core/domain/types';
import { ensureHarmony, harmonyOf, putRegion, type RegionSource } from '@core/harmony/model';
import type { PerfId } from '@core/harmony/performance';
import { setVoiceTimbre } from '../app/ops';
import { facts, m12 } from './chords';
import { regionIntervals, type BpHarmonyRegion } from './blueprint';
import { LIB01_WORLDS } from './worlds-lib01';

export type BassStyle = 'keep' | 'fifth' | 'low' | 'none';

export interface World {
  id: string;
  name: string;
  hint: string;
  harmony: string;
  bass: string;
  perf: PerfId;
  density?: number;
  velocity: number;
  bassStyle: BassStyle;
  groove: { on: boolean; preset?: string };
}

const BASE_WORLDS: World[] = [
  { id: 'bar', name: '深夜酒吧', hint: '電鋼琴、搖擺的和聲、刷子鼓', harmony: 'amber', bass: 'roundbass', perf: 'swing', velocity: 0.8, bassStyle: 'keep', groove: { on: true, preset: 'jazz' } },
  { id: 'velvet', name: '絲絨律動', hint: '溫暖的電鋼琴，鬆鬆的切分，鼓和低音互相呼應', harmony: 'amber', bass: 'deep', perf: 'cut', density: 0.4, velocity: 0.78, bassStyle: 'keep', groove: { on: true, preset: 'velvet' } },
  { id: 'dream', name: '夢境深處', hint: '慢慢浮現的長音，很多留白，沒有鼓', harmony: 'mist', bass: 'deep', perf: 'breath', velocity: 0.75, bassStyle: 'low', groove: { on: false } },
  { id: 'odd', name: '奇怪的舞會', hint: '玻璃般的顆粒、跳開的低音、不規則的鼓', harmony: 'glass', bass: 'roundbass', perf: 'cut', density: 0.9, velocity: 0.82, bassStyle: 'fifth', groove: { on: true, preset: 'broken' } },
  { id: 'room', name: '一個人的房間', hint: '沒有鼓，少少的鋼琴音，輕輕的', harmony: 'felt', bass: 'roundbass', perf: 'sparse', velocity: 0.62, bassStyle: 'keep', groove: { on: false } },
  { id: 'road', name: '陽光公路', hint: '清脆的撥奏、規律的低音、流行鼓點', harmony: 'wood', bass: 'roundbass', perf: 'ripple', density: 0.8, velocity: 0.82, bassStyle: 'keep', groove: { on: true, preset: 'funk' } },
  { id: 'film', name: '青春電影', hint: '鋼琴一個一個落下，鼓很輕，層次清楚', harmony: 'felt', bass: 'deep', perf: 'rain', velocity: 0.86, bassStyle: 'keep', groove: { on: true, preset: 'dream' } },
  { id: 'retro', name: '復古電子', hint: '彈跳的電子音、短短的聲音、電玩鼓', harmony: 'gummy', bass: 'deep', perf: 'cut', density: 0.7, velocity: 0.8, bassStyle: 'keep', groove: { on: true, preset: 'arcade' } },
];

/** Base worlds (unchanged) + Library Expansion Vol. 01 (see worlds-lib01.ts). */
export const WORLDS: World[] = [...BASE_WORLDS, ...LIB01_WORLDS];
export { BASE_WORLDS };

export const worldById = (id: string) => WORLDS.find((w) => w.id === id);

const extOf = (p: Project) => (p.extensions?.[EXT] as Record<string, unknown> | undefined) ?? {};

/** The work in another world. The chord skeleton and the melody are kept exactly. */
export function enterWorld(p: Project, w: World): { project: Project; changed: string[] } {
  if (!harmonyOf(p)) return { project: p, changed: [] };
  let q = setVoiceTimbre(p, 'harmony', w.harmony);
  q = setVoiceTimbre(q, 'bass', w.bass);
  q = ensureHarmony(q).project;
  const changed: string[] = [];
  for (const r0 of [...harmonyOf(q)!.regions]) {
    const r = r0 as BpHarmonyRegion;
    if (r.locked || !r.upper.length) continue;
    let bass = r.bass;
    if (!r.bassLock && bass !== null) {
      if (w.bassStyle === 'fifth') {
        const f = facts(regionIntervals(r)).fifth;
        if (f !== null) { const pc = m12(r.root + f); let b = bass - 12; while (m12(b) !== pc) b++; bass = b < 33 ? b + 12 : b; }
      } else if (w.bassStyle === 'low' && bass - 12 >= 31) bass -= 12;
    }
    q = putRegion(q, harmonyOf(q)!, { ...r, perf: w.perf, density: w.density, velocity: w.velocity, bass, source: { ...(r.source ?? { kind: 'swatch' }), kind: (r.source?.kind ?? 'swatch') as RegionSource['kind'] } });
    changed.push(r.id);
  }
  const g = (extOf(q).groove as Record<string, unknown> | undefined) ?? {};
  const groove = { version: 1, volume: 0.5, preset: 'velvet', variant: 0, swing: null, density: 1, dynamics: 0.5, ...g, on: w.groove.on, ...(w.groove.preset ? { preset: w.groove.preset } : {}) };
  q = { ...q, extensions: { ...(q.extensions ?? {}), [EXT]: { ...extOf(q), groove, world: { id: w.id, version: 1 } } } };
  return { project: q, changed };
}
