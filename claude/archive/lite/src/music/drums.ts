/**
 * Drum patterns on the grid (pure). Pattern strings use the core groove notation: one
 * character per sixteenth, '.' rest, '1'..'9' velocity. 16 chars = 1 bar (repeated), 32 = 2 bars.
 * All patterns in this app are original.
 *
 * Intensity levels are derived, not hand-copied, so a section can be lighter or bigger than
 * the chosen groove while staying the same groove:
 *   1 light  kick on downbeats only, backbeat → cross-stick / softer, cymbal pattern kept softer
 *   2 main   as written
 *   3 big    crash on the first downbeat, louder backbeat, hats open on the last eighth of bar 2
 */
import type { DrumVoice } from '@core/domain/grooves';
import { BAR } from './theory';
import type { GHit } from './types';

export type Steps = Partial<Record<DrumVoice, string>>;

export function parseSteps(steps: Steps, bars = 2): GHit[] {
  const out: GHit[] = [];
  for (const [voice, str] of Object.entries(steps) as Array<[DrumVoice, string]>) {
    const full = str.length === 16 && bars === 2 ? str + str : str;
    for (let i = 0; i < full.length; i++) {
      const ch = full[i];
      if (ch >= '1' && ch <= '9') out.push({ t: i * 240, voice, v: Number(ch) / 9 });
    }
  }
  return out.sort((a, b) => a.t - b.t || a.voice.localeCompare(b.voice));
}

const KICKS: DrumVoice[] = ['kick', 'kickSoft'];
const BACKBEAT: DrumVoice[] = ['snare', 'snareSoft', 'clap', 'brush'];
const CYMBAL: DrumVoice[] = ['hatC', 'hatO', 'ride', 'hatSoft', 'shaker', 'tambourine'];

export function level(main: GHit[], lv: 0 | 1 | 2 | 3, half = false): GHit[] {
  if (lv === 0) return [];
  if (lv === 2) return main.map((h) => ({ ...h }));
  if (lv === 1) {
    const out: GHit[] = [];
    for (const h of main) {
      if (KICKS.includes(h.voice)) { if (h.t % BAR === 0 || (half ? false : h.t % BAR === 1920)) out.push({ ...h, v: h.v * 0.8 }); continue; }
      if (BACKBEAT.includes(h.voice)) {
        if (h.v < 0.5) continue; // ghost notes out
        out.push({ ...h, voice: h.voice === 'brush' ? 'brush' : 'rim', v: Math.min(0.75, h.v * 0.8) });
        continue;
      }
      if (h.voice === 'crash' || h.voice === 'hatO') { out.push({ ...h, voice: 'hatC', v: h.v * 0.6 }); continue; }
      if (CYMBAL.includes(h.voice)) { out.push({ ...h, v: h.v * 0.72 }); continue; }
      if (h.v >= 0.5) out.push({ ...h, v: h.v * 0.7 });
    }
    return out;
  }
  // big
  const out = main.map((h) => ({ ...h, v: BACKBEAT.includes(h.voice) ? Math.min(1, h.v * 1.1) : h.v }));
  if (!out.some((h) => h.t === 0 && h.voice === 'crash')) out.push({ t: 0, voice: 'crash', v: 0.82 });
  return out.sort((a, b) => a.t - b.t);
}

/** Replace the last `beats` of a 2-bar cycle with a fill (fill hits are relative to the bar start). */
export function withFill(cycle: GHit[], fill: GHit[], beats = 4): GHit[] {
  const cut = 2 * BAR - beats * 960;
  const kept = cycle.filter((h) => h.t < cut || CYMBAL.includes(h.voice) && h.voice === 'ride' && false);
  const fillPart = fill.filter((h) => h.t >= BAR - beats * 960).map((h) => ({ ...h, t: h.t + BAR }));
  return [...kept, ...fillPart].sort((a, b) => a.t - b.t);
}
