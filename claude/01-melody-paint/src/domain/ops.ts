/**
 * Non-destructive editing operations. Every function returns a NEW project
 * (structural sharing); the input is never mutated, so history snapshots stay valid.
 */
import { curveAt, noteEnd, notePitchAt, clamp, roundPitch } from './music';
import { newId } from './ids';
import { makeRng } from './rng';
import { snapPitch, stepPitch } from './scales';
import type { Assistance, CurvePoint, Note, Project, Stroke } from './types';

export const MIN_PIECE = 15;

/** Portion of a note inside [a, b) with its pitch curve re-based (boundary values interpolated). */
export function sliceNote(n: Note, a: number, b: number): Note | null {
  const s = Math.max(n.startTick, a);
  const e = Math.min(noteEnd(n), b);
  if (e - s < 1) return null;
  const out: Note = { ...n, startTick: s, durationTicks: e - s };
  if (n.pitchCurve) {
    const off0 = s - n.startTick;
    const off1 = e - n.startTick;
    const c = n.pitchCurve;
    const pts: CurvePoint[] = [{ tickOffset: 0, semitones: roundPitch(curveAt(c, off0)) }];
    for (const p of c) {
      if (p.tickOffset > off0 && p.tickOffset < off1) pts.push({ tickOffset: p.tickOffset - off0, semitones: p.semitones });
    }
    const lastOrig = c[c.length - 1].tickOffset;
    if (lastOrig >= off1 && pts[pts.length - 1].tickOffset < off1 - off0) {
      pts.push({ tickOffset: off1 - off0, semitones: roundPitch(curveAt(c, off1)) });
    }
    out.pitchCurve = pts;
  }
  return out;
}

/** Remove [a, b) from every note of the given tracks; parts outside the range survive. */
export function cutNotes(notes: Note[], trackIds: Set<string>, a: number, b: number, filter?: (n: Note) => boolean): Note[] {
  const out: Note[] = [];
  for (const n of notes) {
    if (!trackIds.has(n.trackId) || noteEnd(n) <= a || n.startTick >= b || (filter && !filter(n))) {
      out.push(n);
      continue;
    }
    const left = sliceNote(n, -Infinity, a);
    const right = sliceNote(n, b, Infinity);
    if (left && left.durationTicks >= MIN_PIECE) out.push(left);
    if (right && right.durationTicks >= MIN_PIECE) out.push({ ...right, id: left ? newId('n') : n.id });
  }
  return out;
}

export function addStroke(
  p: Project,
  stroke: Stroke,
  notes: Note[],
  regions: Array<{ trackId: string; start: number; end: number }>,
  layer: boolean,
): Project {
  let base = p.notes;
  if (!layer) {
    for (const r of regions) base = cutNotes(base, new Set([r.trackId]), r.start, r.end);
  }
  return { ...p, notes: [...base, ...notes], strokes: [...(p.strokes ?? []), stroke] };
}

export function deleteNotes(p: Project, ids: Set<string>): Project {
  return { ...p, notes: p.notes.filter((n) => !ids.has(n.id)) };
}

export function updateNotes(p: Project, fn: (n: Note) => Note | null, ids?: Set<string>): Project {
  const notes: Note[] = [];
  for (const n of p.notes) {
    if (ids && !ids.has(n.id)) { notes.push(n); continue; }
    const r = fn(n);
    if (!r) continue;
    if ('pitchCurve' in r && !r.pitchCurve) {
      const { pitchCurve: _drop, ...rest } = r;
      void _drop;
      notes.push(rest);
    } else notes.push(r);
  }
  return { ...p, notes };
}

const clampTime = (n: Note, len: number): Note | null => {
  const s = clamp(Math.round(n.startTick), 0, len - 1);
  const d = clamp(Math.round(n.durationTicks), 1, len - s);
  return { ...n, startTick: s, durationTicks: d, pitchCurve: n.pitchCurve ? trimCurve(n.pitchCurve, d) : undefined };
};

function trimCurve(c: CurvePoint[], dur: number): CurvePoint[] {
  const pts = c.filter((p) => p.tickOffset <= dur);
  const last = c[c.length - 1];
  if (last.tickOffset > dur && pts[pts.length - 1].tickOffset < dur) pts.push({ tickOffset: dur, semitones: roundPitch(curveAt(c, dur)) });
  return pts;
}

const clampPitchNote = (n: Note): Note => {
  // keep the whole curve inside 0..127 by shifting the base
  let lo = n.pitch;
  let hi = n.pitch;
  for (const c of n.pitchCurve ?? []) { lo = Math.min(lo, n.pitch + c.semitones); hi = Math.max(hi, n.pitch + c.semitones); }
  let shift = 0;
  if (lo < 0) shift = -lo;
  if (hi > 127) shift = 127 - hi;
  return shift ? { ...n, pitch: roundPitch(n.pitch + shift) } : n;
};

export function moveNotes(p: Project, ids: Set<string>, dTick: number, dPitch: number): Project {
  return updateNotes(p, (n) => clampTime(clampPitchNote({ ...n, startTick: n.startTick + dTick, pitch: roundPitch(n.pitch + dPitch) }), p.lengthTicks), ids);
}

export function setNoteBounds(p: Project, id: string, start: number, dur: number): Project {
  return updateNotes(p, (n) => clampTime({ ...n, startTick: start, durationTicks: dur }, p.lengthTicks), new Set([id]));
}

/**
 * Eraser: cut the parts of notes (on `trackIds`) that the eraser path passes over.
 * The eraser is an ellipse: `radius` semitones tall, `radiusTicks` wide. The path is
 * sampled along BOTH axes, so a fast vertical swipe erases as well as a slow one.
 */
export function eraseAlong(
  p: Project,
  trackIds: Set<string>,
  path: Array<{ tick: number; pitch: number }>,
  radius: number,
  radiusTicks = 10,
): Project {
  const samples: Array<{ tick: number; pitch: number }> = [];
  if (path.length === 1) samples.push(path[0]);
  for (let i = 0; i + 1 < path.length; i++) {
    const a = path[i];
    const b = path[i + 1];
    const n = Math.max(1, Math.ceil(Math.abs(b.tick - a.tick) / Math.max(5, radiusTicks / 2)), Math.ceil(Math.abs(b.pitch - a.pitch) / Math.max(0.1, radius / 2)));
    for (let k = 0; k <= n; k++) samples.push({ tick: a.tick + ((b.tick - a.tick) * k) / n, pitch: a.pitch + ((b.pitch - a.pitch) * k) / n });
  }
  const out: Note[] = [];
  let changed = false;
  for (const n of p.notes) {
    if (!trackIds.has(n.trackId)) { out.push(n); continue; }
    const hits: Array<[number, number]> = [];
    for (const sp of samples) {
      const lo = Math.max(n.startTick, sp.tick - radiusTicks);
      const hi = Math.min(noteEnd(n), sp.tick + radiusTicks);
      if (hi < lo) continue;
      // test the note's sounding pitch across the eraser's width
      for (let t = lo; t <= hi; t += Math.max(5, (hi - lo) / 4)) {
        const dx = (t - sp.tick) / Math.max(1, radiusTicks);
        const dy = (notePitchAt(n, Math.min(t, noteEnd(n) - 1)) - sp.pitch) / radius;
        if (dx * dx + dy * dy <= 1) { hits.push([Math.floor(sp.tick - radiusTicks), Math.ceil(sp.tick + radiusTicks)]); break; }
      }
    }
    if (!hits.length) { out.push(n); continue; }
    changed = true;
    hits.sort((x, y) => x[0] - y[0]);
    const merged: Array<[number, number]> = [];
    for (const h of hits) {
      const last = merged[merged.length - 1];
      if (last && h[0] <= last[1]) last[1] = Math.max(last[1], h[1]);
      else merged.push([h[0], h[1]]);
    }
    let pieces: Note[] = [n];
    for (const [a, b] of merged) pieces = cutNotes(pieces, new Set([n.trackId]), a, b);
    out.push(...pieces);
  }
  return changed ? { ...p, notes: out } : p;
}

export function setLength(p: Project, lengthTicks: number): Project {
  const notes: Note[] = [];
  for (const n of p.notes) {
    if (n.startTick >= lengthTicks) continue;
    if (noteEnd(n) > lengthTicks) {
      const s = sliceNote(n, n.startTick, lengthTicks);
      if (s) notes.push(s);
    } else notes.push(n);
  }
  const strokes = (p.strokes ?? []).filter((s) => s.startTick <= lengthTicks && s.endTick <= lengthTicks);
  return { ...p, lengthTicks, notes, strokes: p.strokes ? strokes : undefined };
}

export function notesBeyond(p: Project, lengthTicks: number): number {
  return p.notes.filter((n) => noteEnd(n) > lengthTicks).length + (p.strokes ?? []).filter((s) => s.endTick > lengthTicks).length;
}

// ── Selection transforms (preview → apply) ───────────────────────────────

type A = Pick<Assistance, 'pitchSnap' | 'rootPitchClass' | 'scaleIntervals'>;

function selectionBounds(notes: Note[]) {
  let s = Infinity;
  let e = -Infinity;
  let lo = Infinity;
  let hi = -Infinity;
  for (const n of notes) {
    s = Math.min(s, n.startTick); e = Math.max(e, noteEnd(n));
    lo = Math.min(lo, n.pitch); hi = Math.max(hi, n.pitch);
  }
  return { s, e, lo, hi };
}

export function transposeSel(p: Project, ids: Set<string>, dir: 1 | -1, a: A): Project {
  return updateNotes(p, (n) => clampPitchNote({ ...n, pitch: roundPitch(Number.isInteger(n.pitch) || a.pitchSnap === 'off' ? stepPitch(n.pitch, dir, a) : n.pitch + dir) }), ids);
}

export function stretchSel(p: Project, ids: Set<string>, factor: number): Project {
  const sel = p.notes.filter((n) => ids.has(n.id));
  if (!sel.length) return p;
  const { s } = selectionBounds(sel);
  return updateNotes(p, (n) => {
    const start = s + (n.startTick - s) * factor;
    const dur = Math.max(1, n.durationTicks * factor);
    const curve = n.pitchCurve?.map((c) => ({ ...c, tickOffset: Math.round(c.tickOffset * factor) }));
    const fixed = curve ? curve.filter((c, i) => i === 0 || c.tickOffset > curve[i - 1].tickOffset) : undefined;
    return clampTime({ ...n, startTick: start, durationTicks: dur, pitchCurve: fixed }, p.lengthTicks);
  }, ids);
}

/** Pitch mirror around the selection's middle. */
export function mirrorPitchSel(p: Project, ids: Set<string>, a: A): Project {
  const sel = p.notes.filter((n) => ids.has(n.id));
  if (!sel.length) return p;
  const { lo, hi } = selectionBounds(sel);
  const axis = (lo + hi) / 2;
  return updateNotes(p, (n) => {
    const raw = 2 * axis - n.pitch;
    const pitch = Number.isInteger(n.pitch) && a.pitchSnap !== 'off' ? snapPitch(raw, a) : roundPitch(raw);
    return clampPitchNote({ ...n, pitch, pitchCurve: n.pitchCurve?.map((c) => ({ ...c, semitones: -c.semitones })) });
  }, ids);
}

/** Time mirror (retrograde) inside the selection span. */
export function mirrorTimeSel(p: Project, ids: Set<string>): Project {
  const sel = p.notes.filter((n) => ids.has(n.id));
  if (!sel.length) return p;
  const { s, e } = selectionBounds(sel);
  return updateNotes(p, (n) => {
    const start = s + (e - noteEnd(n));
    let curve = n.pitchCurve;
    if (curve) {
      const d = n.durationTicks;
      const pts = curve.map((c) => ({ tickOffset: d - c.tickOffset, semitones: c.semitones })).reverse();
      if (pts[0].tickOffset !== 0) pts.unshift({ tickOffset: 0, semitones: roundPitch(curveAt(curve, d)) });
      curve = pts;
    }
    return { ...n, startTick: start, pitchCurve: curve };
  }, ids);
}

export function velocitySel(p: Project, ids: Set<string>, factor: number): Project {
  return updateNotes(p, (n) => ({ ...n, velocity: clamp(Math.round(n.velocity * factor * 1000) / 1000, 0.02, 1) }), ids);
}

/** Thin out: drop the quietest/shortest notes until about `keep` of them remain. */
export function simplifySel(p: Project, ids: Set<string>, keep = 0.6): Project {
  const sel = p.notes.filter((n) => ids.has(n.id));
  if (sel.length < 3) return p;
  const ranked = [...sel].sort((x, y) => x.velocity * Math.sqrt(x.durationTicks) - y.velocity * Math.sqrt(y.durationTicks));
  const drop = new Set(ranked.slice(0, Math.floor(sel.length * (1 - keep))).map((n) => n.id));
  return deleteNotes(p, drop);
}

/** Small seeded timing/velocity variation, like a human hand. */
export function humanizeSel(p: Project, ids: Set<string>, seed: number, amount = 0.5): Project {
  const rng = makeRng(seed);
  return updateNotes(p, (n) => clampTime({
    ...n,
    startTick: n.startTick + Math.round(rng.gauss() * 18 * amount),
    velocity: clamp(Math.round((n.velocity + rng.gauss() * 0.08 * amount) * 1000) / 1000, 0.05, 1),
  }, p.lengthTicks), ids);
}

/** Variation candidate: keeps rhythm, nudges some pitches by scale steps, occasionally splits or merges. */
export function variationSel(p: Project, ids: Set<string>, seed: number, a: A): Project {
  const rng = makeRng(seed);
  const extra: Note[] = [];
  const next = updateNotes(p, (n) => {
    const r = rng.next();
    if (r < 0.38) {
      const dir = rng.next() < 0.5 ? 1 : -1;
      let pitch = n.pitch;
      const steps = rng.next() < 0.7 ? 1 : 2;
      for (let i = 0; i < steps; i++) pitch = stepPitch(pitch, dir, a);
      return clampPitchNote({ ...n, pitch: roundPitch(pitch) });
    }
    if (r < 0.5 && n.durationTicks >= 480) {
      const half = Math.round(n.durationTicks / 2);
      const second = sliceNote(n, n.startTick + half, Infinity);
      if (second) extra.push({ ...second, id: newId('n'), pitch: roundPitch(stepPitch(n.pitch, rng.next() < 0.5 ? 1 : -1, a)) });
      return sliceNote(n, -Infinity, n.startTick + half);
    }
    if (r < 0.58) return { ...n, velocity: clamp(n.velocity * rng.range(0.7, 1.25), 0.05, 1) };
    return n;
  }, ids);
  if (extra.length) {
    for (const e of extra) ids.add(e.id);
    return { ...next, notes: [...next.notes, ...extra] };
  }
  return next;
}

export function duplicateNotes(p: Project, src: Note[], atTick: number, trackId?: string): { project: Project; ids: Set<string> } {
  if (!src.length) return { project: p, ids: new Set() };
  const s0 = Math.min(...src.map((n) => n.startTick));
  const ids = new Set<string>();
  const added: Note[] = [];
  for (const n of src) {
    const c = clampTime({ ...n, id: newId('n'), trackId: trackId ?? n.trackId, startTick: atTick + (n.startTick - s0) }, p.lengthTicks);
    if (c && c.startTick < p.lengthTicks) { added.push(c); ids.add(c.id); }
  }
  return { project: { ...p, notes: [...p.notes, ...added] }, ids };
}

/** Re-snap selected notes to the current assistance (explicit, previewed action). */
export function snapSel(p: Project, ids: Set<string>, a: Assistance): Project {
  return updateNotes(p, (n) => {
    const pitch = a.pitchSnap === 'off' ? n.pitch : snapPitch(n.pitch, a);
    const T = a.timeSnapTicks;
    const start = T > 0 ? Math.round(n.startTick / T) * T : n.startTick;
    const dur = T > 0 ? Math.max(T, Math.round(n.durationTicks / T) * T) : n.durationTicks;
    return clampTime({ ...n, pitch, startTick: start, durationTicks: dur, pitchCurve: a.pitchSnap === 'off' ? n.pitchCurve : undefined }, p.lengthTicks);
  }, ids);
}
