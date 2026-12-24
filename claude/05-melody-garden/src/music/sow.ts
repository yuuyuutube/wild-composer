/** Two more ways to sow, both reusing 01's own material: its stamps and its dice. Nothing is copied into this garden's seed list. */
import { buildGuide } from '@core/harmony/guide';
import { withBacking } from '@core/harmony/backings';
import { realizeStamp, STAMPS, type StampDef } from '@core/domain/stamps';
import { generateStrategy, STRATEGIES } from '@core/domain/strategies';
import { makeRng } from '@core/domain/rng';
import type { PhraseEvent } from '@core/domain/phrase';
import type { PrivateStamp } from '@core/storage/db';
import { BAR, barsIn, leafId, phrase, problems, type Phrase } from './model';
import { backingFor, bpmOf, type World } from './worlds';
import { assistanceOf } from './exchange';

const from = (ev: PhraseEvent[], len: number): Phrase => phrase(len, ev.filter((e) => e.tick < len && e.dur > 0).map((e) => ({ id: leafId(), s: Math.round(e.tick), d: Math.max(30, Math.min(Math.round(e.dur), len - Math.round(e.tick))), p: e.pitch, v: Math.max(0.05, Math.min(1, e.vel)), ...(e.curve?.length ? { c: e.curve.filter((c) => c.tickOffset <= Math.min(Math.round(e.dur), len - Math.round(e.tick))) } : {}) })));

export const SOW_STAMPS = STAMPS.filter((s) => (s.role === 'lead' || s.role === 'form') && !s.relative);
export function stampPhrase(st: StampDef, w: World): Phrase {
  const len = barsIn(st.lengthTicks) * BAR, a = assistanceOf(w);
  return from(realizeStamp(st, { anchorTick: 0, anchorPitch: 60 + a.rootPitchClass + (st.register === 'low' ? -12 : st.register === 'high' ? 12 : a.rootPitchClass > 7 ? -12 : 0), stretch: 1, steps: 0, variant: 0, assistance: a, lengthTicks: len }), len);
}
export const privatePhrase = (st: PrivateStamp): Phrase => { const len = barsIn(st.lengthTicks) * BAR; return from(st.events.map((e) => ({ tick: e.t, dur: e.d, pitch: e.p, vel: e.v, curve: e.curve })), len); };

export interface Roll { id: string; name: string; hint: string; phrase: Phrase; seed: number }
/** Six different dice at once, written over the chords of this world. Nothing is chosen for you. */
export function roll(w: World, seed: number, bars = 2, count = 6): Roll[] {
  const rng = makeRng(seed), pool = STRATEGIES.filter((s) => !s.needsRef && s.register !== 'low'), out: Roll[] = [], back = backingFor(w, bars * BAR, bpmOf(w));
  const guide = back.tracks.length ? buildGuide(withBacking(back, { version: 1, trackIds: back.tracks.map((t) => t.id), source: 'import', title: '' })) : null;
  const bag = [...pool]; while (bag.length && out.length < count) {
    const st = bag.splice(rng.int(0, bag.length - 1), 1)[0], sd = (seed + out.length * 7919) >>> 0;
    const p = from(generateStrategy(st.id, { start: 0, bars, low: 57, high: 79, assistance: assistanceOf(w), density: 0.45, surprise: 0.3, guide }, sd).events, bars * BAR);
    if (p.notes.length > 2 && !problems(p).length) out.push({ id: `${st.id}-${sd}`, name: st.name, hint: st.hint, phrase: p, seed: sd });
  }
  return out;
}
