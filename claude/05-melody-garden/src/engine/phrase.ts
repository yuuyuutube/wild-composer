/**
 * PHRASE CRAFT — the small amount of songwriting knowledge every generator shares.
 *
 * A melody that sounds "written" rather than "random" mostly follows a handful of habits:
 *  · it walks the scale between chord tones, and its strong beats / long notes sit ON the chord;
 *  · after a leap it turns back by step (leap recovery);
 *  · a phrase has one shape (an arc toward a high point, or a descent) instead of a zig-zag;
 *  · an answer starts like the question and ends somewhere else — at home (full cadence),
 *    on the fifth / second (half cadence, "to be continued") or in the air (open);
 *  · the landing note arrives on a strong beat and is held, with a breath after it;
 *  · a motif repeated one step higher or lower (a sequence) is heard as development.
 *
 * These are soft habits, applied only to notes the engine is generating. Locked, protected
 * and original notes are never touched here; the person can always undo the habit by hand.
 */
import type { PitchSpace } from './space';
import { mkNote } from './mel';
import type { Note } from './types';

export interface Slot { t: number; d: number; v: number }

const BAR = 3840;
const BEAT = 960;

/** Metric weight of an onset in 4/4 (1 = downbeat). */
export const strength = (t: number) => { const m = ((t % BAR) + BAR) % BAR; return m === 0 ? 1 : m === 1920 ? 0.8 : m % BEAT === 0 ? 0.6 : m % 480 === 0 ? 0.4 : 0.2; };
/** A note the ear hears as structural: downbeat / beat 3, or a beat that is held. */
export const isStrong = (t: number, d: number) => strength(t) >= 0.8 || (strength(t) >= 0.6 && d >= 720) || d >= 1440;

export type Cadence = 'full' | 'half' | 'open';

/**
 * The landing pitch of a phrase, near `near`. full → home; half → the fifth, else the second;
 * open → the third, else the sixth. When the harmony at `tick` is known, a degree that is a
 * chord tone there wins (a C over an F chord is fine; over G it would clash as a 4th).
 */
export function cadencePitch(kind: Cadence, near: number, sp: PitchSpace, tick: number): number {
  if (sp.freedom === 'zero-gravity' && sp.world === 'free') return Math.round(near);
  const order = kind === 'full' ? [0, 2, 4] : kind === 'half' ? [4, 1, 6] : [2, 5, 1];
  const core = sp.coreAt(tick);
  const pcOf = (p: number) => ((Math.round(p) % 12) + 12) % 12;
  const cands = order.map((d) => sp.degree(d, near));
  const fits = core?.length ? cands.filter((p) => core.includes(pcOf(p))) : cands;
  // the home of a full cadence beats a closer chord tone; otherwise prefer the first degree that fits
  const pick = kind === 'full' && (!core?.length || core.includes(pcOf(cands[0]))) ? cands[0] : (fits[0] ?? cands[0]);
  return pick;
}

/**
 * Shape a rhythm so that it LANDS: the notes after the landing point are dropped and one
 * held note is placed on the downbeat of the last bar (or on its beat 3 when `mid`), with a
 * breath before the phrase ends. Returns the new slots; the last one is the landing.
 */
export function landingRhythm(slots: Slot[], at: number, len: number, mid: boolean): Slot[] {
  const end = at + len;
  const lastBar = at + Math.max(0, Math.floor((len - 1) / BAR)) * BAR;
  let land = mid || len <= BAR ? lastBar + 1920 : lastBar;
  if (land >= end - 240) land = Math.max(at, end - BAR / 2);
  const before = slots.filter((s) => s.t < land).map((s) => ({ ...s, d: Math.min(s.d, land - s.t - (s.t + s.d > land - 60 ? 30 : 0)) })).filter((s) => s.d >= 60);
  const hold = Math.max(480, Math.min(end - land - 240, 2880));
  const v = before.length ? Math.max(0.45, Math.min(0.8, before[before.length - 1].v)) : 0.65;
  return [...before, { t: land, d: hold, v }];
}

/**
 * A line through `slots` from `from` to `to` with an arc (+ up, − down, in semitones at the
 * middle), placed on the space: chord tones on strong beats, scale tones between, leaps
 * recovered by step, kept inside [low, high]. The first and last pitches are exact.
 */
export function contourLine(slots: Slot[], from: number, to: number, arc: number, sp: PitchSpace, low = 48, high = 88): number[] {
  const n = slots.length;
  if (!n) return [];
  if (n === 1) return [to];
  const out: number[] = [];
  /** One move from `from` in direction `dir`: on a strong slot the next chord tone that way (within a fourth), else a scale step. */
  const moveFrom = (from: number, dir: number, i: number): number => {
    const s0 = slots[i];
    if (isStrong(s0.t, s0.d)) {
      const core = sp.coreAt(s0.t);
      if (core?.length) for (let k = 1; k <= 5; k++) { const q = Math.round(from) + dir * k; if (core.includes(((q % 12) + 12) % 12)) return q; }
    }
    return sp.step(from, dir, s0.t);
  };
  for (let i = 0; i < n; i++) {
    const f = i / (n - 1);
    let want = from + (to - from) * f + arc * Math.sin(Math.PI * f);
    want = Math.max(low, Math.min(high, want));
    let p = i === 0 ? from : i === n - 1 ? to : sp.fit(want, slots[i].t, isStrong(slots[i].t, slots[i].d), want >= out[i - 1] ? 1 : -1);
    if (i >= 2 && i < n - 1) {
      const leap = out[i - 1] - out[i - 2];
      if (Math.abs(leap) >= 5 && Math.sign(p - out[i - 1]) === Math.sign(leap)) p = moveFrom(out[i - 1], -Math.sign(leap), i);
    }
    // no wobble: when the ideal line moves one way, the placed note does not step back the other way
    if (i >= 1 && i < n - 1) {
      const prevWant = from + (to - from) * ((i - 1) / (n - 1)) + arc * Math.sin(Math.PI * ((i - 1) / (n - 1)));
      const trend = Math.sign(want - prevWant);
      if (trend && Math.sign(p - out[i - 1]) === -trend && Math.abs(want - prevWant) < 1.5) p = out[i - 1];
    }
    // a line that is meant to move keeps moving: if the chord pulled it back onto the same
    // note while the contour wanted to go on, take the step (one repeat is fine, three is a drone)
    if (i >= 1 && i < n - 1 && p === out[i - 1] && Math.abs(want - out[i - 1]) >= 0.75) p = moveFrom(out[i - 1], want > out[i - 1] ? 1 : -1, i);
    if (i >= 2 && i < n - 1 && p === out[i - 1] && p === out[i - 2]) p = moveFrom(p, to >= p ? 1 : -1, i);
    out.push(p);
  }
  // approach the landing by step when the line arrives with a jump
  if (n >= 3 && Math.abs(out[n - 2] - out[n - 1]) > 4 && !isStrong(slots[n - 2].t, slots[n - 2].d)) out[n - 2] = sp.step(out[n - 1], out[n - 2] > out[n - 1] ? 1 : -1, slots[n - 2].t);
  return out;
}

/**
 * Move each slot's pitch by `k` scale steps from the source pitches (a diatonic sequence or a
 * transposed restatement), then sit strong beats on the chord.
 */
export function shiftLine(src: number[], slots: Slot[], k: number, sp: PitchSpace): number[] {
  return slots.map((s, i) => {
    const p = sp.step(src[i % src.length], k, s.t);
    return sp.fit(p, s.t, isStrong(s.t, s.d), k >= 0 ? 1 : -1);
  });
}

/** Strong-beat notes onto chord tones (generated notes only — the caller decides which). */
export function settle(notes: Note[], sp: PitchSpace, which: (n: Note) => boolean): Note[] {
  return notes.map((n) => {
    if (!which(n) || !isStrong(n.startTick, n.durationTicks)) return n;
    const p = sp.fit(n.pitch, n.startTick, true);
    return p === n.pitch ? n : { ...n, pitch: p };
  });
}

/** Notes from slots + pitches. */
export function toNotes(slots: Slot[], ps: number[]): Note[] {
  return slots.map((s, i) => mkNote(s.t, Math.max(30, s.d), Math.max(0, Math.min(127, ps[i])), Math.max(0.05, Math.min(1, s.v))));
}

/** Rhythm cells (in ticks) for a contrasting phrase: long & spacious, or running & syncopated. */
export const CELLS = {
  long: [[1920, 960, 960], [1440, 480, 1920], [960, 960, 1920], [2880, 960]],
  run: [[480, 480, 240, 240, 480, 480, 480, 960], [240, 240, 480, 240, 240, 480, 960, 960], [720, 240, 480, 480, 720, 240, 960], [480, 240, 240, 480, 480, 240, 240, 480, 960]],
};

/** Tile a cell (ticks per note, the last value is the note's slot) over [at, at+len). */
export function tileCell(cell: number[], at: number, len: number, v = 0.66): Slot[] {
  const out: Slot[] = [];
  let t = at, i = 0;
  while (t < at + len - 120 && out.length < 64) {
    const step = cell[i % cell.length];
    out.push({ t, d: Math.max(60, Math.min(step - 40, at + len - t)), v: strength(t) >= 0.8 ? v + 0.06 : v - (strength(t) < 0.4 ? 0.06 : 0) });
    t += step; i++;
  }
  return out;
}
