/**
 * Melody engine (pure). A strategy is a DESIGN — a 4-bar rhythm, a short motif (scale steps)
 * and a plan of what each bar does with it — realised against the actual chords:
 *
 *  · the line walks the chord-scale (key scale with the chord's own altered tones);
 *  · strong beats (1, 3) and long notes sit on chord tones; avoid notes are never held;
 *  · after a leap of a fourth or more the next note turns back by step;
 *  · the last note of the phrase lands where the strategy says (home / fifth / third),
 *    on a strong beat, held;
 *  · nothing rings across a chord change into a clash: such a note is cut at the change, or
 *    (when the held part is long) split, and the new half sits on the new chord.
 *
 * Research behind it (docs/RESEARCH.md): Berklee — build around a short motif repeated within
 * a section, vary rhythm as much as pitch, repeat more and embellish less; Evan Call — save a
 * big leap for the climax.
 */
import { makeRng, type Rng } from '@core/domain/rng';
import { BAR, BEAT, QUALITIES, avoidPcs, chordAt, chordPcs, chordScale, m12, tensionPcs, type Chord } from './theory';
import { parseRhythm } from './comp';
import type { GNote } from './types';

export interface MelodyCtx {
  chords: Chord[];
  key: number;
  /** Comfortable register of the lead. */
  lo: number;
  hi: number;
  /** Home tone of the progression (semitones over the key): 0 major-centred, 9 minor-centred. */
  home: number;
}

export type Cadence = 'full' | 'half' | 'open';

export type BarOp =
  | 'm' // the motif from the anchor
  | 's1' | 's2' | 's-1' | 's-2' // the motif moved by scale steps (sequence)
  | 'inv' // the motif upside down
  | 'rep' // the previous bar again (re-fitted to its chord)
  | 'up' | 'down' | 'arc' // a scalar line in that direction
  | 'peak' // climb to the highest note of the phrase (the one big leap)
  | 'cad'; // walk to the landing

export interface MelodyDesign {
  /** 4 bars × 16 sixteenths: '1'..'9' onset (velocity), '-' hold, '.' rest. Alternatives are picked by seed. */
  rhythm: string[];
  /** Scale steps of the motif notes, relative to the first. */
  motif: number[];
  plan: [BarOp, BarOp, BarOp, BarOp];
  cadence: Cadence;
  /** Where the line starts: chord tone of the first chord (0 root, 1 third, 2 fifth) or 'top' / 'low'. */
  start?: 'root' | 'third' | 'fifth' | 'top' | 'low';
  /** Shift of the register centre in semitones. */
  lift?: number;
}

const strongAt = (t: number, d: number) => { const m = t % BAR; return m === 0 || m === 1920 || d >= 1440 || (m % BEAT === 0 && d >= 720); };

export function ladderAt(ctx: MelodyCtx, t: number): number[] {
  const c = chordAt(ctx.chords, t);
  const pcs = chordScale(c, ctx.key);
  const out: number[] = [];
  for (let p = ctx.lo - 7; p <= ctx.hi + 7; p++) if (pcs.includes(m12(p))) out.push(p);
  return out;
}

const nearestIdx = (lad: number[], p: number) => { let b = 0; for (let i = 1; i < lad.length; i++) if (Math.abs(lad[i] - p) < Math.abs(lad[b] - p)) b = i; return b; };
export const stepFrom = (ctx: MelodyCtx, p: number, k: number, t: number): number => { const lad = ladderAt(ctx, t); const i = nearestIdx(lad, p); return lad[Math.max(0, Math.min(lad.length - 1, i + k))]; };

/** Nearest chord tone to p (prefer the direction `dir` on ties), within a third; else p snapped to the scale. */
export function fitStrong(ctx: MelodyCtx, p: number, t: number, dir = 0): number {
  const c = chordAt(ctx.chords, t);
  const tones = chordPcs(c, ctx.key);
  let best: number | null = null;
  for (let q = Math.round(p) - 4; q <= Math.round(p) + 4; q++) {
    if (!tones.includes(m12(q))) continue;
    const dq = Math.abs(q - p), db = best === null ? 99 : Math.abs(best - p);
    if (dq < db || (dq === db && dir !== 0 && Math.sign(q - p) === dir)) best = q;
  }
  return best ?? snapScale(ctx, p, t);
}

export function snapScale(ctx: MelodyCtx, p: number, t: number): number { const lad = ladderAt(ctx, t); return lad[nearestIdx(lad, p)]; }

/** A weak note that is long enough to be heard must not be an avoid note. */
function fixWeak(ctx: MelodyCtx, p: number, t: number, d: number, dir: number): number {
  const c = chordAt(ctx.chords, t);
  if (d >= 360 && avoidPcs(c, ctx.key).includes(m12(p))) return stepFrom(ctx, p, dir >= 0 ? 1 : -1, t);
  return p;
}

/** The landing pitch near `near`: full → home tone, half → the fifth of the key (or 2nd), open → 3rd (or 6th); always a chord tone at t. */
export function landing(ctx: MelodyCtx, kind: Cadence, near: number, t: number): number {
  const c = chordAt(ctx.chords, t);
  const tones = chordPcs(c, ctx.key);
  const h = ctx.home;
  const order = kind === 'full' ? [h, h + (h === 9 ? 3 : 4), h + 7] : kind === 'half' ? [h + 7, h + 2, h + 11] : [h + (h === 9 ? 3 : 4), h + 9, h + 2];
  for (const deg of order) {
    const pc = m12(ctx.key + deg);
    if (!tones.includes(pc)) continue;
    let best = -1;
    for (let q = ctx.lo - 2; q <= ctx.hi; q++) if (m12(q) === pc && (best < 0 || Math.abs(q - near) < Math.abs(best - near))) best = q;
    if (best >= 0) return best;
  }
  // the chord here has no home tone (a half cadence on V): the nearest chord tone inside the range
  let best = -1;
  for (let q = ctx.lo - 2; q <= ctx.hi; q++) if (tones.includes(m12(q)) && (best < 0 || Math.abs(q - near) < Math.abs(best - near))) best = q;
  return best >= 0 ? best : fitStrong(ctx, near, t);
}

interface Slot { t: number; d: number; v: number }

export function slotsFrom(rhythm: string[]): Slot[] {
  const out: Slot[] = [];
  rhythm.forEach((bar, bi) => {
    // a bar that starts with '-' ties the previous bar's last note over the bar line
    let lead = 0;
    while (lead < bar.length && bar[lead] === '-') lead++;
    const prev = out[out.length - 1];
    if (lead && prev && prev.t + prev.d === bi * BAR) prev.d += lead * 240;
    for (const h of parseRhythm(bar)) out.push({ t: bi * BAR + h.s * 240, d: h.len * 240, v: 0.55 + h.v * 0.4 });
  });
  return out;
}

export function realize(design: MelodyDesign, ctx: MelodyCtx, seed: number): GNote[] {
  const rng = makeRng(seed ^ 0x3e1);
  const rhythm = design.rhythm.length > 4 ? pickRhythm(design.rhythm, rng) : design.rhythm;
  const slots = slotsFrom(rhythm);
  if (!slots.length) return [];
  const center = Math.round((ctx.lo + ctx.hi) / 2) + (design.lift ?? 0);
  // the motif: maybe one note nudged by the seed (same shape, a different word)
  const motif = [...design.motif];
  if (motif.length > 2 && rng.next() < 0.5) { const i = 1 + Math.floor(rng.next() * (motif.length - 1)); motif[i] += rng.next() < 0.5 ? 1 : -1; }
  const c0 = chordAt(ctx.chords, slots[0].t);
  const tones0 = chordPcs(c0, ctx.key);
  const startKind = design.start ?? (['root', 'third', 'fifth'] as const)[Math.floor(rng.next() * 3)];
  const pickPc = startKind === 'root' ? tones0[0] : startKind === 'third' ? tones0[1] : tones0[2] ?? tones0[0];
  let anchor = nearestTo(pickPc, startKind === 'top' ? center + 3 : startKind === 'low' ? center - 4 : center);
  if (startKind === 'top' || startKind === 'low') anchor = fitStrong(ctx, anchor, slots[0].t);
  const out: number[] = [];
  const bars = [0, 1, 2, 3].map((b) => slots.filter((s) => Math.floor(s.t / BAR) === b));
  let peakUsed = false;
  bars.forEach((bs, bi) => {
    const op = design.plan[bi];
    const prev = out.length ? out[out.length - 1] : anchor;
    const startIdx = out.length;
    bs.forEach((s, j) => {
      const strong = strongAt(s.t, s.d);
      let p: number;
      switch (op) {
        case 'm': case 's1': case 's2': case 's-1': case 's-2': case 'inv': {
          const shift = op === 's1' ? 1 : op === 's2' ? 2 : op === 's-1' ? -1 : op === 's-2' ? -2 : 0;
          const m = motif[j % motif.length] * (op === 'inv' ? -1 : 1);
          const base = bi === 0 || op === 'inv' ? anchor : stepFrom(ctx, anchor, shift, s.t);
          p = stepFrom(ctx, base, m, s.t);
          break;
        }
        case 'rep': {
          const src = bars[bi - 1] ?? [];
          const k = startIdx - src.length + j;
          p = k >= 0 && k < out.length ? out[k] : prev;
          break;
        }
        case 'up': case 'down': {
          p = stepFrom(ctx, j === 0 ? prev : out[out.length - 1], op === 'up' ? 1 : -1, s.t);
          break;
        }
        case 'arc': {
          const half = bs.length / 2;
          p = stepFrom(ctx, j === 0 ? prev : out[out.length - 1], j < half ? 1 : -1, s.t);
          break;
        }
        case 'peak': {
          if (!peakUsed && j === 0) { p = stepFrom(ctx, prev, 4, s.t); peakUsed = true; }
          else p = stepFrom(ctx, out[out.length - 1], -1, s.t);
          break;
        }
        case 'cad':
        default: {
          const lastSlot = j === bs.length - 1;
          const target = landing(ctx, design.cadence, prev, bs[bs.length - 1].t);
          if (lastSlot) p = target;
          else {
            const remain = bs.length - 1 - j;
            const cur = j === 0 ? prev : out[out.length - 1];
            const dir = Math.sign(target - cur);
            p = remain <= Math.abs(target - cur) / 2 && dir !== 0 ? stepFrom(ctx, cur, dir, s.t) : stepFrom(ctx, cur, j % 2 === 0 ? 1 : -1, s.t);
          }
          break;
        }
      }
      // register: fold back into range
      while (p > ctx.hi) p -= 12;
      while (p < ctx.lo) p += 12;
      const last = out.length ? out[out.length - 1] : null;
      if (strong && !(op === 'cad' && j === bs.length - 1)) p = fitStrong(ctx, p, s.t, last === null ? 0 : Math.sign(p - last));
      else if (!strong) p = fixWeak(ctx, p, s.t, s.d, last === null ? 0 : Math.sign(p - last));
      // leap recovery
      if (out.length >= 2 && op !== 'peak') {
        const leap = out[out.length - 1] - out[out.length - 2];
        if (Math.abs(leap) >= 5 && Math.sign(p - out[out.length - 1]) === Math.sign(leap)) {
          const q = stepFrom(ctx, out[out.length - 1], -Math.sign(leap), s.t);
          p = strong ? fitStrong(ctx, q, s.t, -Math.sign(leap)) : q;
        }
      }
      // no jumps wider than a sixth outside the peak
      while (p > ctx.hi + 2) p -= 12;
      while (p < ctx.lo - 2) p += 12;
      if (last !== null && Math.abs(p - last) > (op === 'peak' ? 12 : 8)) p = tameLeap(ctx, p, last, op === 'peak' ? 12 : 8, s.t, strong);
      out.push(p);
    });
  });
  const notes = polish(slots.map((s, i) => ({ t: s.t, d: s.d, p: out[i], v: s.v })), ctx, design.plan[3] === 'cad' ? 1 : 0);
  // the landing is held: it is the last note, make it reach a breath before the bar ends
  const lastN = notes[notes.length - 1];
  if (lastN) lastN.d = Math.max(lastN.d, Math.min(4 * BAR - lastN.t - 240, 1920));
  return fixCrossings(notes, ctx);

  function nearestTo(pc: number, near: number): number {
    let best = -1;
    for (let q = ctx.lo; q <= ctx.hi; q++) if (m12(q) === pc && (best < 0 || Math.abs(q - near) < Math.abs(best - near))) best = q;
    return best < 0 ? near : best;
  }
}

function pickRhythm(alts: string[], rng: Rng): string[] {
  // alternatives come in groups of 4 bars
  const n = Math.floor(alts.length / 4);
  const k = Math.floor(rng.next() * n);
  return alts.slice(k * 4, k * 4 + 4);
}

/**
 * A leap wider than allowed: try the same note an octave nearer (only if it stays in range),
 * otherwise go a third in the intended direction (a chord tone on strong beats).
 */
export function tameLeap(ctx: MelodyCtx, p: number, last: number, maxLeap: number, t: number, strong: boolean): number {
  const opts = [p - 12, p + 12].filter((q) => q >= ctx.lo - 2 && q <= ctx.hi + 2 && Math.abs(q - last) <= maxLeap);
  if (opts.length) return opts.sort((a, b) => Math.abs(a - last) - Math.abs(b - last))[0];
  const q = stepFrom(ctx, last, Math.sign(p - last) * 2, t);
  return strong ? fitStrong(ctx, q, t, Math.sign(p - last)) : q;
}

/**
 * Last pass over a line: every strong note on a chord tone, no heard avoid note on weak
 * beats (moved a scale step toward the smoother neighbour). `keepLast` notes at the end are
 * left as placed (the landing).
 */
export function polish(notes: GNote[], ctx: MelodyCtx, keepLast = 0): GNote[] {
  const out = notes.map((n) => ({ ...n }));
  out.forEach((n, i) => {
    if (i >= out.length - keepLast) return;
    const c = chordAt(ctx.chords, n.t);
    const prev = out[i - 1]?.p ?? n.p;
    const next = out[i + 1]?.p ?? n.p;
    const strong = strongAt(n.t, n.d);
    // stay inside the lead's range (a lower octave would be another instrument)
    if (n.p > ctx.hi + 2 || n.p < ctx.lo - 3) {
      const [a, b] = n.p > ctx.hi + 2 ? [ctx.hi - 7, ctx.hi + 2] : [ctx.lo - 3, ctx.lo + 6];
      let best = n.p, bd = 99;
      for (let q = a; q <= b; q++) {
        const ok = strong ? chordPcs(c, ctx.key).includes(m12(q)) : ladderAt(ctx, n.t).includes(q) && !avoidPcs(c, ctx.key).includes(m12(q));
        if (ok && Math.abs(q - prev) < bd) { bd = Math.abs(q - prev); best = q; }
      }
      n.p = best;
    }
    if (strong) {
      if (!fitsChord(n.p, c, ctx.key)) n.p = fitStrong(ctx, n.p, n.t, Math.sign(next - n.p));
    } else if (n.d >= 360 && avoidPcs(c, ctx.key).includes(m12(n.p))) {
      const up = stepFrom(ctx, n.p, 1, n.t), dn = stepFrom(ctx, n.p, -1, n.t);
      const cost = (q: number) => Math.abs(q - prev) + Math.abs(q - next) + (avoidPcs(c, ctx.key).includes(m12(q)) ? 20 : 0);
      n.p = cost(up) <= cost(dn) ? up : dn;
    }
  });
  return out;
}

/**
 * Octave moves only (pitch classes, so the harmony fit, stay the same): a leap wider than
 * `limit` is closed by moving the later note an octave, if that stays inside the range.
 */
export function octaveSmooth(notes: GNote[], ctx: MelodyCtx, limit = 9): GNote[] {
  const out = notes.map((n) => ({ ...n }));
  const inRange = (q: number) => q >= ctx.lo - 3 && q <= ctx.hi + 2;
  for (let i = 1; i < out.length; i++) {
    const prev = out[i - 1].p;
    if (Math.abs(out[i].p - prev) <= limit) continue;
    const opts = [out[i].p - 12, out[i].p + 12].filter((q) => inRange(q) && Math.abs(q - prev) < Math.abs(out[i].p - prev));
    if (opts.length) out[i].p = opts[0];
  }
  for (let i = out.length - 2; i >= 0; i--) {
    const next = out[i + 1].p;
    if (Math.abs(out[i].p - next) <= limit) continue;
    const opts = [out[i].p - 12, out[i].p + 12].filter((q) => inRange(q) && Math.abs(q - next) < Math.abs(out[i].p - next) && (i === 0 || Math.abs(q - out[i - 1].p) <= limit));
    if (opts.length) out[i].p = opts[0];
  }
  return out;
}

/** Is pitch p comfortable over chord c (chord tone or listed tension)? */
export const fitsChord = (p: number, c: Chord, key: number): boolean => chordPcs(c, key).includes(m12(p)) || tensionPcs(c, key).includes(m12(p));

/**
 * A held note that crosses a chord change: if it does not belong to the new chord, cut it at the
 * change (short remainder) or split it — the second half re-attacks softly on a chord tone of the
 * new chord. Notes that still fit are left alone (a common tone held over is lovely).
 */
export function fixCrossings(notes: GNote[], ctx: MelodyCtx, loopLen = 4 * BAR): GNote[] {
  const out: GNote[] = [];
  for (const n of notes) {
    let cur = { ...n };
    for (let guard = 0; guard < 4; guard++) {
      const c = chordAt(ctx.chords, cur.t);
      const cEnd = Math.floor(cur.t / loopLen) * loopLen + c.at + c.dur;
      if (cur.t + cur.d <= cEnd + 60) break;
      const next = chordAt(ctx.chords, cEnd);
      if (fitsChord(cur.p, next, ctx.key)) break;
      const remain = cur.t + cur.d - cEnd;
      const head = { ...cur, d: Math.max(60, cEnd - cur.t - 20) };
      if (remain < 720) { cur = head; break; }
      out.push(head);
      let np = fitStrong(ctx, cur.p, cEnd);
      if (np > ctx.hi + 2) np -= 12;
      if (np < ctx.lo - 3) np += 12;
      cur = { t: cEnd, d: remain, p: np, v: Math.max(0.3, cur.v * 0.78) };
    }
    out.push(cur);
  }
  return out;
}

/** Quality report used by tests and the material manifest. */
export function melodyReport(notes: GNote[], ctx: MelodyCtx) {
  let strong = 0, strongOk = 0, avoidHeld = 0, maxLeap = 0, crossClash = 0;
  notes.forEach((n, i) => {
    const c = chordAt(ctx.chords, n.t);
    if (strongAt(n.t, n.d)) { strong++; if (fitsChord(n.p, c, ctx.key)) strongOk++; }
    if (n.d >= 360 && avoidPcs(c, ctx.key).includes(m12(n.p))) avoidHeld++;
    if (i > 0) maxLeap = Math.max(maxLeap, Math.abs(n.p - notes[i - 1].p));
    const cEnd = Math.floor(n.t / (4 * BAR)) * 4 * BAR + c.at + c.dur;
    if (n.t + n.d > cEnd + 240) { const nx = chordAt(ctx.chords, cEnd); if (!fitsChord(n.p, nx, ctx.key)) crossClash++; }
  });
  const pcsUsed = new Set(notes.map((n) => m12(n.p))).size;
  return { notes: notes.length, strong, strongOk, avoidHeld, maxLeap, crossClash, pcsUsed, lo: Math.min(...notes.map((n) => n.p)), hi: Math.max(...notes.map((n) => n.p)) };
}

export const qualityTones = (c: Chord) => QUALITIES[c.q].tones;
