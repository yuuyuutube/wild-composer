/**
 * Melody compiler: a gesture (Stroke) → concrete note events.
 * Pure: no DOM, no audio. Same stroke + same settings → identical notes.
 *
 * The stroke is rasterised onto a fixed TICK grid (not pixels, not pointer
 * samples), so drawing slowly or quickly along the same path gives the same
 * music, and device pixel ratio / canvas size never enter the result.
 */
import { brushById, ECHO_DELAYS, KALEIDO_RANGES, TWIN_INTERVALS, type BrushId } from './brushes';
import { clamp, roundPitch, simplifyCurve } from './music';
import { makeRng } from './rng';
import { snapPitch, stepPitch } from './scales';
import { EXT, type Assistance, type CurvePoint, type Note, type Stroke } from './types';

export const RES = 10; // ticks per raster sample
export const MAX_NOTES_PER_STROKE = 512;
export const TAP_TICKS = 240;

export interface CompileSettings {
  assistance: Pick<Assistance, 'pitchSnap' | 'timeSnapTicks' | 'rootPitchClass' | 'scaleIntervals'>;
  lengthTicks: number;
  params: Record<string, number>;
  seed: number;
  /** Track for twin-brush second line. */
  secondTrackId?: string;
  idPrefix?: string;
  /**
   * Phase 1.2 harmony guide: (raw pitch, tick where the note lands, length) → pitch,
   * or null where there is no harmony (then the normal snapping applies). Ignored
   * when pitch snapping is off (zero gravity keeps continuous pitch).
   */
  guide?: (raw: number, tick: number, dur: number) => number | null;
  /**
   * P2 vine brush: the main line it grows from (notes of the stroke's own track).
   * The UI stores the anchors it used in the stroke extension, so the result can be rebuilt.
   */
  context?: Array<Pick<Note, 'trackId' | 'startTick' | 'durationTicks' | 'pitch' | 'velocity'>>;
}

export interface CompileResult {
  notes: Note[];
  /** Time ranges per track that this stroke replaces (local overwrite). */
  regions: Array<{ trackId: string; start: number; end: number }>;
  /** Vine brush: the main-line notes it grew from (stored with the stroke so it can be rebuilt). */
  anchors?: Array<{ start: number; dur: number; pitch: number }>;
}

interface Raster {
  minTick: number;
  maxTick: number;
  start: number; // first sample index
  pitch: Float64Array; // per sample from `start`
  pressure: Float64Array;
  isTap: boolean;
  tapTick: number;
  tapPitch: number;
  tapPressure: number;
}

/** Denormalise stroke points into (tick, pitch, pressure), preserving input order. */
export function strokeToAbsolute(s: Stroke): Array<{ tick: number; pitch: number; pressure: number }> {
  const span = s.endTick - s.startTick;
  const pr = s.pitchHigh - s.pitchLow;
  return s.points.map((p) => ({
    tick: s.startTick + p.x * span,
    pitch: s.pitchHigh - p.y * pr,
    pressure: p.pressure ?? 0.5,
  }));
}

/**
 * Last pass wins: segments are written in input order, so when the pen moves
 * back over a time it has already covered, the newer height replaces the older.
 */
export function rasterize(s: Stroke): Raster {
  const pts = strokeToAbsolute(s);
  const last = pts[pts.length - 1];
  let minT = Infinity;
  let maxT = -Infinity;
  let minP = Infinity;
  let maxP = -Infinity;
  for (const p of pts) {
    minT = Math.min(minT, p.tick); maxT = Math.max(maxT, p.tick);
    minP = Math.min(minP, p.pitch); maxP = Math.max(maxP, p.pitch);
  }
  const tap = { isTap: true, tapTick: pts[0].tick, tapPitch: last.pitch, tapPressure: last.pressure };
  if (pts.length === 1 || maxT - minT < 3 * RES) {
    return { minTick: minT, maxTick: maxT, start: 0, pitch: new Float64Array(0), pressure: new Float64Array(0), ...tap, tapTick: minT };
  }
  const i0 = Math.ceil(minT / RES);
  const i1 = Math.floor(maxT / RES);
  const n = Math.max(1, i1 - i0 + 1);
  const pitch = new Float64Array(n).fill(NaN);
  const pressure = new Float64Array(n).fill(0.5);
  const write = (k: number, v: number, pr: number) => {
    const j = k - i0;
    if (j >= 0 && j < n) { pitch[j] = v; pressure[j] = pr; }
  };
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = i + 1 < pts.length ? pts[i + 1] : a;
    const ka = a.tick / RES;
    const kb = b.tick / RES;
    const lo = Math.ceil(Math.min(ka, kb));
    const hi = Math.floor(Math.max(ka, kb));
    if (hi < lo) {
      write(Math.round(ka), a.pitch, a.pressure);
      continue;
    }
    // iterate in the direction of travel so the later point wins inside a segment
    const forward = kb >= ka;
    for (let c = 0; c <= hi - lo; c++) {
      const k = forward ? lo + c : hi - c;
      const t = kb === ka ? 1 : (k - ka) / (kb - ka);
      write(k, a.pitch + (b.pitch - a.pitch) * t, a.pressure + (b.pressure - a.pressure) * t);
    }
  }
  // fill any hole left by rounding (a connected path projects onto a connected interval)
  for (let j = 1; j < n; j++) if (Number.isNaN(pitch[j])) { pitch[j] = pitch[j - 1]; pressure[j] = pressure[j - 1]; }
  for (let j = n - 2; j >= 0; j--) if (Number.isNaN(pitch[j])) { pitch[j] = pitch[j + 1]; pressure[j] = pressure[j + 1]; }
  void minP; void maxP;
  return { minTick: minT, maxTick: maxT, start: i0, pitch, pressure, isTap: false, tapTick: minT, tapPitch: last.pitch, tapPressure: last.pressure };
}

/** Median of 3 (removes single-sample jitter but keeps deliberate corners), then optional box blur. */
export function smooth(src: Float64Array, radius: number): Float64Array {
  const n = src.length;
  const med = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = src[Math.max(0, i - 1)];
    const b = src[i];
    const c = src[Math.min(n - 1, i + 1)];
    med[i] = Math.max(Math.min(a, b), Math.min(Math.max(a, b), c));
  }
  const r = Math.round(radius);
  if (r <= 0) return med;
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    let c = 0;
    for (let k = -r; k <= r; k++) {
      const j = i + k;
      if (j < 0 || j >= n) continue;
      s += med[j];
      c++;
    }
    out[i] = s / c;
  }
  return out;
}

/** Mouse/touch report pressure 0.5 → velocity = 力道; a pen adds ±38 % around it. */
const velocityFrom = (force: number, pressure: number) => clamp(force * (1 + 0.76 * (pressure - 0.5)), 0.06, 1);

/** Snap with hysteresis: only leave `prev` once the raw pitch is clearly past the midpoint. */
function makeSnapper(a: CompileSettings['assistance'], guide?: CompileSettings['guide']) {
  let prev: number | null = null;
  return (raw: number, tick = 0, dur = 240): number => {
    if (guide && a.pitchSnap !== 'off') {
      const g = guide(raw, tick, dur);
      if (g !== null) {
        // a held height stays held — across a chord change it becomes a common tone or a suspension
        if (prev !== null && Math.abs(raw - prev) < 0.6) return prev;
        prev = g;
        return g;
      }
    }
    const cand = snapPitch(raw, a);
    if (a.pitchSnap === 'off') return cand;
    if (prev !== null && cand !== prev) {
      const half = Math.abs(cand - prev) / 2;
      if (Math.abs(raw - prev) < half + 0.22) return prev;
    }
    prev = cand;
    return cand;
  };
}

const clampPitch = (p: number) => clamp(p, 0, 127);

interface Seg { start: number; end: number; pitch: number; pressure: number }

/** Discrete segmentation shared by pencil-like brushes. Ticks are absolute integers. */
function segmentDiscrete(r: Raster, s: CompileSettings, smoothR: number): Seg[] {
  const a = s.assistance;
  const vals = smooth(r.pitch, smoothR);
  const T = a.timeSnapTicks;
  const out: Seg[] = [];
  const snap = makeSnapper(a, s.guide);
  if (T > 0) {
    const t0 = r.minTick;
    const t1 = r.maxTick;
    const c0 = Math.floor(t0 / T);
    const c1 = Math.floor((t1 - 1) / T);
    for (let c = c0; c <= c1; c++) {
      const cs = c * T;
      const ce = cs + T;
      let sum = 0;
      let pr = 0;
      let cnt = 0;
      for (let k = Math.ceil(cs / RES); k < ce / RES; k++) {
        const j = k - r.start;
        if (j < 0 || j >= vals.length) continue;
        sum += vals[j]; pr += r.pressure[j]; cnt++;
      }
      const coverage = (cnt * RES) / T;
      const only = c0 === c1;
      if (cnt === 0 || (coverage < 0.34 && !only)) continue;
      const pitch = snap(sum / cnt, cs, T);
      const prevSeg = out[out.length - 1];
      if (prevSeg && prevSeg.end === cs && Math.abs(prevSeg.pitch - pitch) < 1e-9 && a.pitchSnap !== 'off') {
        prevSeg.end = ce;
        prevSeg.pressure = (prevSeg.pressure + pr / cnt) / 2;
      } else if (prevSeg && prevSeg.end === cs && a.pitchSnap === 'off' && Math.abs(prevSeg.pitch - sum / cnt) < 0.35) {
        prevSeg.end = ce;
      } else {
        out.push({ start: cs, end: ce, pitch: a.pitchSnap === 'off' ? roundPitch(sum / cnt) : pitch, pressure: pr / cnt });
      }
    }
    return out;
  }
  // No time grid: split where the (snapped) pitch changes; keep the real start tick.
  const MIN = 60;
  let cur: { start: number; sum: number; cnt: number; pr: number; pitch: number } | null = null;
  const flush = (endTick: number) => {
    if (!cur) return;
    const pitch = a.pitchSnap === 'off' ? roundPitch(cur.sum / cur.cnt) : cur.pitch;
    out.push({ start: cur.start, end: endTick, pitch, pressure: cur.pr / cur.cnt });
  };
  for (let j = 0; j < vals.length; j++) {
    const tick = (r.start + j) * RES;
    const raw = vals[j];
    const p = snap(raw, tick, cur ? tick - cur.start + RES : RES);
    if (!cur) { cur = { start: tick, sum: raw, cnt: 1, pr: r.pressure[j], pitch: p }; continue; }
    const changed = a.pitchSnap === 'off' ? Math.abs(raw - cur.sum / cur.cnt) > 0.6 : p !== cur.pitch;
    if (changed && tick - cur.start >= MIN) {
      flush(tick);
      cur = { start: tick, sum: raw, cnt: 1, pr: r.pressure[j], pitch: p };
    } else {
      cur.sum += raw; cur.cnt++; cur.pr += r.pressure[j];
    }
  }
  flush(Math.round(r.maxTick));
  return out;
}

function tapNotes(r: Raster, s: CompileSettings, trackId: string, len: number): Seg[] {
  const T = s.assistance.timeSnapTicks;
  const start = T > 0 ? Math.floor(r.tapTick / T) * T : Math.round(r.tapTick);
  const pitch = s.assistance.pitchSnap === 'off' ? roundPitch(r.tapPitch) : (s.guide?.(r.tapPitch, start, len) ?? snapPitch(r.tapPitch, s.assistance));
  void trackId;
  return [{ start, end: start + len, pitch, pressure: r.tapPressure }];
}

function finalize(notes: Note[], lengthTicks: number): Note[] {
  const out: Note[] = [];
  for (const n of notes) {
    const start = Math.max(0, Math.round(n.startTick));
    const end = Math.min(lengthTicks, Math.round(n.startTick + n.durationTicks));
    if (start >= lengthTicks) continue;
    if (end - start < 1) continue;
    const note: Note = { ...n, startTick: start, durationTicks: end - start, pitch: roundPitch(clampPitch(n.pitch)), velocity: clamp(Math.round(n.velocity * 1000) / 1000, 0, 1) };
    if (note.pitchCurve) {
      const dur = note.durationTicks;
      let c = note.pitchCurve
        .filter((p) => p.tickOffset >= 0 && p.tickOffset <= dur)
        .map((p) => ({ tickOffset: Math.round(p.tickOffset), semitones: roundPitch(clamp(note.pitch + p.semitones, 0, 127) - note.pitch) }));
      // strictly increasing offsets, first at 0
      const dedup: CurvePoint[] = [];
      for (const p of c) {
        if (dedup.length && p.tickOffset <= dedup[dedup.length - 1].tickOffset) dedup[dedup.length - 1] = { ...dedup[dedup.length - 1], semitones: p.semitones };
        else dedup.push(p);
      }
      c = dedup;
      if (!c.length || c[0].tickOffset !== 0) c.unshift({ tickOffset: 0, semitones: c[0]?.semitones ?? 0 });
      if (c.length > 4096) c = c.slice(0, 4096);
      const flat = c.every((p) => Math.abs(p.semitones) < 1e-6);
      if (flat) delete note.pitchCurve; else note.pitchCurve = c;
    }
    out.push(note);

  }
  return out.slice(0, MAX_NOTES_PER_STROKE);
}

function makeNote(id: string, trackId: string, strokeId: string, start: number, end: number, pitch: number, velocity: number, extra?: Partial<Note>): Note {
  return { id, trackId, startTick: start, durationTicks: end - start, pitch, velocity, sourceStrokeId: strokeId, ...extra };
}

export function compileStroke(stroke: Stroke, s: CompileSettings): CompileResult {
  const brush = brushById(stroke.brushId).id as BrushId;
  const P = s.params;
  const force = P.force ?? 0.72;
  const r = rasterize(stroke);
  const rng = makeRng(s.seed);
  const pre = s.idPrefix ?? stroke.id;
  let idc = 0;
  const nid = () => `${pre}.${(idc++).toString(36)}`;
  const tid = stroke.trackId;
  const notes: Note[] = [];
  const span = r.isTap ? null : { start: Math.round(r.minTick), end: Math.round(r.maxTick) };
  const T = s.assistance.timeSnapTicks;

  const pitchAtTick = (tick: number): number => {
    if (!span) return r.tapPitch;
    const j = clamp(Math.round(tick / RES) - r.start, 0, r.pitch.length - 1);
    return r.pitch[j];
  };

  const discrete = (smoothR: number): Seg[] => (r.isTap ? tapNotes(r, s, tid, TAP_TICKS) : segmentDiscrete(r, s, smoothR));
  const A = s.assistance;
  /** Land a computed pitch: harmony guide first, then the work's own snapping. */
  const fit = (p: number, tick: number, dur: number): number => (A.pitchSnap === 'off' ? roundPitch(p) : (s.guide?.(p, Math.round(tick), dur) ?? snapPitch(p, A)));
  /** k steps of the colour (scale) — whole tones when there is no scale snapping. */
  const stepBy = (p: number, k: number): number => {
    if (!k) return p;
    if (A.pitchSnap !== 'scale') return p + k * 2;
    let q = p;
    for (let i = 0; i < Math.abs(k); i++) q = stepPitch(q, k > 0 ? 1 : -1, A);
    return q;
  };
  /** Mark the overwrite region as everything this stroke wrote (kaleido / wild grow past the drawn span). */
  let coverOutput = false;
  let usedAnchors: CompileResult['anchors'];

  switch (brush) {
    case 'pencil': {
      const artic = P.artic ?? 0.94;
      for (const g of discrete(Math.round((P.smooth ?? 0.15) * 4))) {
        const len = g.end - g.start;
        const dur = Math.max(30, Math.round(len * artic));
        notes.push(makeNote(nid(), tid, stroke.id, g.start, g.start + dur, g.pitch, velocityFrom(force, g.pressure)));
      }
      break;
    }
    case 'ink': {
      if (r.isTap) {
        const g = tapNotes(r, s, tid, TAP_TICKS * 2)[0];
        notes.push(makeNote(nid(), tid, stroke.id, g.start, g.end, g.pitch, velocityFrom(force, g.pressure)));
        break;
      }
      const glide = P.glide ?? 0.45;
      const vals = smooth(r.pitch, Math.round(glide * 3));
      let start = span!.start;
      let end = span!.end;
      if (T > 0) {
        start = Math.round(start / T) * T;
        end = Math.max(start + T, Math.round(end / T) * T);
      }
      const dur = end - start;
      let pr = 0;
      for (let j = 0; j < r.pressure.length; j++) pr += r.pressure[j];
      pr /= r.pressure.length;
      const toOffset = (j: number) => ((r.start + j) * RES - span!.start) * (dur / (span!.end - span!.start));
      let base: number;
      let curve: CurvePoint[];
      if (s.assistance.pitchSnap === 'off') {
        base = roundPitch(vals[0]);
        const raw = Array.from(vals, (v, j) => ({ tickOffset: toOffset(j), semitones: v - base }));
        curve = simplifyCurve(raw, 0.035);
      } else {
        // Stepped glide: hold each allowed pitch, slide between them.
        const snap = makeSnapper(s.assistance, s.guide);
        const steps = Array.from(vals, (v, j) => snap(v, (r.start + j) * RES, 480));
        base = steps[0];
        const g = 20 + glide * 140;
        curve = [{ tickOffset: 0, semitones: 0 }];
        for (let j = 1; j < steps.length; j++) {
          if (steps[j] === steps[j - 1]) continue;
          const t = toOffset(j);
          const a = Math.max(curve[curve.length - 1].tickOffset + 1, t - g / 2);
          const b = Math.max(a + 1, t + g / 2);
          curve.push({ tickOffset: a, semitones: steps[j - 1] - base });
          curve.push({ tickOffset: b, semitones: steps[j] - base });
        }
      }
      curve = curve.map((p) => ({ tickOffset: clamp(p.tickOffset, 0, dur), semitones: p.semitones }));
      notes.push(makeNote(nid(), tid, stroke.id, start, end, base, velocityFrom(force, pr), { pitchCurve: curve }));
      break;
    }
    case 'spray': {
      const density = 2 + (P.density ?? 0.4) * 14; // grains per beat
      const scatter = (P.scatter ?? 0.3) * 8; // semitones
      const grain = 40 + (P.grain ?? 0.25) * 320;
      const s0 = span ? span.start : Math.round(r.tapTick);
      const s1 = span ? span.end : s0 + 480;
      const count = Math.min(256, Math.max(1, Math.round(((s1 - s0) / 960) * density)));
      const q = T > 0 ? Math.max(60, T / 2) : 0;
      const seen = new Set<string>();
      for (let i = 0; i < count; i++) {
        let t = s0 + ((i + rng.next()) / count) * (s1 - s0);
        const raw = pitchAtTick(t) + rng.gauss() * scatter * 0.5;
        const d = grain * rng.range(0.6, 1.4);
        const v = force * rng.range(0.45, 0.92);
        if (q) t = Math.round(t / q) * q;
        const pitch = s.assistance.pitchSnap === 'off' ? roundPitch(raw) : (s.guide?.(raw, Math.round(t), d) ?? snapPitch(raw, s.assistance));
        const key = `${Math.round(t)}:${pitch}`;
        if (seen.has(key)) continue;
        seen.add(key);
        notes.push(makeNote(nid(), tid, stroke.id, t, t + d, pitch, clamp(v, 0.05, 1)));
      }
      break;
    }
    case 'wash': {
      const bleed = P.bleed ?? 0.5;
      const segs = discrete(2);
      segs.forEach((g, i) => {
        const len = g.end - g.start;
        const next = segs[i + 1];
        const overlap = next && next.start - g.end < 1 ? Math.round(len * (0.15 + bleed * 0.5)) : Math.round(len * bleed * 0.3);
        const arc = segs.length > 1 ? Math.sin((Math.PI * (i + 0.5)) / segs.length) : 1;
        const v = force * (0.55 + 0.45 * arc) * (0.8 + 0.4 * (g.pressure - 0.5));
        notes.push(makeNote(nid(), tid, stroke.id, g.start, g.end + overlap, g.pitch, clamp(v, 0.05, 1), {
          extensions: { [EXT]: { soft: Math.round((0.3 + bleed * 0.7) * 100) / 100 } },
        }));
      });
      break;
    }
    case 'stardust': {
      const segs = discrete(1);
      if ((P.main ?? 1) >= 0.5) {
        for (const g of segs) notes.push(makeNote(nid(), tid, stroke.id, g.start, g.end, g.pitch, velocityFrom(force, g.pressure)));
      }
      const s0 = span ? span.start : Math.round(r.tapTick);
      const s1 = span ? span.end : s0 + TAP_TICKS;
      const count = Math.min(64, Math.max(1, Math.round(((s1 - s0) / 960) * (0.5 + (P.density ?? 0.4) * 3.5))));
      const h = P.height ?? 0.5;
      const lifts = h < 0.34 ? [7, 12] : h < 0.67 ? [12, 19, 24] : [19, 24, 28, 31];
      for (let i = 0; i < count; i++) {
        let t = s0 + ((i + rng.next()) / count) * (s1 - s0);
        if (T > 0) t = Math.round(t / (T / 2)) * (T / 2);
        const raw = pitchAtTick(t) + rng.pick(lifts) + rng.gauss() * 0.4;
        const pitch = s.assistance.pitchSnap === 'off' ? roundPitch(raw) : (s.guide?.(raw, Math.round(t), 120) ?? snapPitch(raw, s.assistance));
        const d = rng.range(70, 160);
        notes.push(makeNote(nid(), tid, stroke.id, t, t + d, pitch, clamp(force * rng.range(0.28, 0.5), 0.05, 1)));
      }
      break;
    }
    case 'echo': {
      const delay = ECHO_DELAYS[Math.round(P.delay ?? 2)] ?? 360;
      const repeats = Math.round(P.repeats ?? 2);
      const segs = discrete(1);
      for (const g of segs) {
        const v = velocityFrom(force, g.pressure);
        const len = Math.max(30, Math.round((g.end - g.start) * 0.94));
        notes.push(makeNote(nid(), tid, stroke.id, g.start, g.start + len, g.pitch, v));
        for (let k = 1; k <= repeats; k++) {
          notes.push(makeNote(nid(), tid, stroke.id, g.start + delay * k, g.start + delay * k + Math.max(30, Math.round(len * 0.8 ** k)), g.pitch, v * 0.58 ** k));
        }
      }
      break;
    }
    case 'twin': {
      const iv = TWIN_INTERVALS[Math.round(P.interval ?? 0)] ?? TWIN_INTERVALS[0];
      const second = s.secondTrackId ?? tid;
      for (const g of discrete(1)) {
        const v = velocityFrom(force, g.pressure);
        const len = Math.max(30, Math.round((g.end - g.start) * 0.94));
        notes.push(makeNote(nid(), tid, stroke.id, g.start, g.start + len, g.pitch, v));
        let p2: number;
        if (s.assistance.pitchSnap === 'scale' && iv.steps !== 0) {
          p2 = g.pitch;
          for (let k = 0; k < Math.abs(iv.steps); k++) p2 = stepPitch(p2, iv.steps > 0 ? 1 : -1, s.assistance);
        } else {
          p2 = g.pitch + iv.semis;
        }
        notes.push(makeNote(nid(), second, stroke.id, g.start, g.start + len, p2, v * 0.82));
      }
      break;
    }
    case 'kaleido': {
      const segs = discrete(1);
      if (!segs.length) break;
      const S0 = Math.min(...segs.map((g) => g.start));
      const E = Math.max(...segs.map((g) => g.end));
      const L = Math.max(1, E - S0);
      const mode = Math.round(P.mirror ?? 2);
      const semis = KALEIDO_RANGES[Math.round(P.range ?? 0)] ?? 12;
      const ps = segs.map((g) => g.pitch);
      const lo0 = Math.min(...ps);
      const hi0 = Math.max(...ps);
      const axis = segs[0].pitch;
      const lo = semis ? Math.round((lo0 + hi0) / 2 - semis / 2) : lo0;
      const hi = semis ? lo + semis : hi0;
      /** Fold one pitch by octaves into [lo, hi] (a range narrower than an octave: the closest octave). */
      const foldOne = (p: number) => {
        let q = p;
        while (q > hi + 1e-9) q -= 12;
        while (q < lo - 1e-9) q += 12;
        if (q > hi + 1e-9 && Math.abs(q - 12 - lo) < Math.abs(q - hi)) q -= 12;
        return q;
      };
      /**
       * Move a whole mirrored block by octaves (keeps its contour). A block that is no
       * wider than the range is only moved, to where it sticks out least; a wider one
       * is moved and then each note that still sticks out is folded in.
       */
      const placeBlock = (ps: number[]): number[] => {
        const width = Math.max(...ps) - Math.min(...ps);
        const fits = width <= hi - lo;
        const mean = ps.reduce((a, p) => a + p, 0) / ps.length;
        let best = 0;
        let bestCost = Infinity;
        for (let k = -5; k <= 5; k++) {
          const sh = ps.map((p) => p + 12 * k);
          const cost = fits
            ? sh.reduce((n, p) => n + Math.max(0, lo - p, p - hi), 0)
            : sh.reduce((n, p) => n + (p < lo - 1e-9 || p > hi + 1e-9 ? 1 : 0), 0);
          const tie = Math.abs(mean + 12 * k - (lo + hi) / 2) / 100;
          if (cost + tie < bestCost) { bestCost = cost + tie; best = k; }
        }
        return ps.map((p) => (fits ? p + 12 * best : foldOne(p + 12 * best)));
      };
      const stepsFrom = (p: number) => {
        let q = axis;
        let k = 0;
        const dir = p >= axis ? 1 : -1;
        while ((dir > 0 ? q < p - 1e-9 : q > p + 1e-9) && k < 64) { q = stepPitch(q, dir, A); k++; }
        return dir * k;
      };
      const invert = (p: number) => (A.pitchSnap === 'scale' ? stepBy(axis, -stepsFrom(p)) : 2 * axis - p);
      const art = (g: Seg) => Math.max(30, Math.round((g.end - g.start) * 0.94));
      for (const g of segs) notes.push(makeNote(nid(), tid, stroke.id, g.start, g.start + art(g), g.pitch, velocityFrom(force, g.pressure)));
      const blocks: Array<{ retro: boolean; inv: boolean }> = mode === 0 ? [{ retro: true, inv: false }] : mode === 1 ? [{ retro: false, inv: true }] : [{ retro: true, inv: false }, { retro: false, inv: true }, { retro: true, inv: true }];
      blocks.forEach((b, k) => {
        const at = E + k * L;
        const placed = placeBlock(segs.map((g) => (b.inv ? invert(g.pitch) : g.pitch)));
        segs.forEach((g, i) => {
          const st = b.retro ? at + (E - g.end) : at + (g.start - S0);
          const d = art(g);
          notes.push(makeNote(nid(), tid, stroke.id, st, st + d, fit(placed[i], st, d), velocityFrom(force, g.pressure) * 0.9 ** (k + 1)));
        });
      });
      coverOutput = true;
      break;
    }
    case 'vine': {
      const second = s.secondTrackId ?? tid;
      const s0 = span ? span.start : Math.round(r.tapTick) - 240;
      const s1 = span ? span.end : Math.round(r.tapTick) + 240;
      const anchors = (s.context ?? [])
        .filter((n) => n.trackId === tid && n.velocity > 0 && n.startTick >= s0 - 60 && n.startTick < s1)
        .map((n) => ({ start: n.startTick, dur: n.durationTicks, pitch: n.pitch }))
        .sort((a, b) => a.start - b.start || a.pitch - b.pitch);
      if (anchors.length) usedAnchors = anchors.slice();
      if (!anchors.length) {
        // nothing to grow from yet: the stroke itself becomes the main line
        for (const g of discrete(1)) {
          const len = Math.max(30, Math.round((g.end - g.start) * 0.94));
          notes.push(makeNote(nid(), tid, stroke.id, g.start, g.start + len, g.pitch, velocityFrom(Math.max(force, 0.72), g.pressure)));
          anchors.push({ start: g.start, dur: len, pitch: g.pitch });
        }
      }
      const gap = [1920, 960, 480][Math.round(P.density ?? 1)] ?? 960;
      const count = [2, 3, 4][Math.round(P.length ?? 1)] ?? 3;
      let last = -Infinity;
      for (const m of anchors) {
        if (m.start - last < gap) continue;
        last = m.start;
        const dir = pitchAtTick(m.start + m.dur / 2) >= m.pitch ? 1 : -1;
        const unit = rng.next() < 0.6 ? 120 : 240;
        // answer inside the held note's second half, or right after a short one
        let t = m.start + Math.max(unit, Math.round(m.dur / 2 / unit) * unit);
        let p = stepBy(m.pitch, dir * 2);
        for (let k = 0; k < count; k++) {
          const d = k === count - 1 ? unit * 2 : unit;
          const pitch = fit(p, t, d);
          notes.push(makeNote(nid(), second, stroke.id, t, t + Math.round(d * 0.92), pitch, clamp(force * (0.9 - 0.08 * k), 0.05, 1)));
          t += d;
          p = stepBy(pitch, rng.next() < 0.72 ? dir : -dir);
        }
      }
      break;
    }
    case 'wild': {
      const amount = clamp(P.amount ?? 0.5, 0, 1);
      const reach = [1, 3, 5][Math.round(P.reach ?? 1)] ?? 3;
      const shift = clamp(P.shift ?? 0.3, 0, 1);
      const unit = T > 0 ? T : 120;
      const segs = discrete(1);
      segs.forEach((g, i) => {
        const first = i === 0;
        const lastSeg = i === segs.length - 1;
        // a rest now and then (never the first or last: the gesture keeps its ends)
        const restRoll = rng.next();
        if (!first && !lastSeg && restRoll < amount * 0.18) return;
        let pitch = g.pitch;
        const moveRoll = rng.next();
        const kRoll = rng.next();
        const sideRoll = rng.next();
        if (!first && moveRoll < amount) {
          const k = 1 + Math.floor(kRoll * reach);
          pitch = stepBy(pitch, sideRoll < 0.5 ? -k : k);
        }
        const leapRoll = rng.next();
        if (!first && reach >= 5 && leapRoll < amount * 0.15) pitch += sideRoll < 0.5 ? 12 : -12;
        let start = g.start;
        let end = g.end;
        const shiftRoll = rng.next();
        const shiftSide = rng.next();
        if (!first && shiftRoll < shift) {
          const off = (shiftSide < 0.5 ? -1 : 1) * Math.max(60, Math.round(unit / 2));
          start += off;
          end += off;
        }
        const len = end - start;
        const splitRoll = rng.next();
        const turn = rng.next() < 0.5 ? -1 : 1;
        const v = velocityFrom(force, g.pressure) * (0.85 + 0.3 * rng.next());
        if (len >= unit * 2 && splitRoll < amount * 0.4) {
          const half = Math.round(len / 2);
          notes.push(makeNote(nid(), tid, stroke.id, start, start + Math.round(half * 0.92), fit(pitch, start, half), clamp(v, 0.05, 1)));
          notes.push(makeNote(nid(), tid, stroke.id, start + half, start + half + Math.round((len - half) * 0.92), fit(stepBy(pitch, turn), start + half, len - half), clamp(v * 0.9, 0.05, 1)));
        } else {
          notes.push(makeNote(nid(), tid, stroke.id, start, start + Math.max(30, Math.round(len * 0.92)), fit(pitch, start, len), clamp(v, 0.05, 1)));
        }
      });
      coverOutput = true;
      break;
    }
  }

  const final = finalize(notes, s.lengthTicks);
  const regions: CompileResult['regions'] = [];
  const tracks = new Set(final.map((n) => n.trackId));
  if (!tracks.size) tracks.add(tid);
  let rs: number;
  let re: number;
  if (span) {
    rs = span.start;
    re = span.end;
    if (T > 0 && brush !== 'spray') { rs = Math.floor(rs / T) * T; re = Math.ceil(re / T) * T; }
    if (coverOutput && final.length) {
      rs = Math.min(rs, ...final.map((n) => n.startTick));
      re = Math.max(re, ...final.map((n) => n.startTick + n.durationTicks));
    }
  } else {
    rs = Math.min(...final.map((n) => n.startTick), Math.round(r.tapTick));
    re = Math.max(...final.filter((n) => n.trackId === tid).map((n) => n.startTick + n.durationTicks), rs + 1);
  }
  // echo / twin extend past the drawn span only with their own notes; the overwrite region stays the drawn area
  for (const t of tracks) regions.push({ trackId: t, start: clamp(rs, 0, s.lengthTicks), end: clamp(re, 0, s.lengthTicks) });
  return usedAnchors ? { notes: final, regions, anchors: usedAnchors } : { notes: final, regions };
}
