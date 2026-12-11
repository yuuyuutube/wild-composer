/**
 * Melody lines: validation, identity, curve-safe time / pitch mappings and the
 * VARIATION ENGINE toolbox (spec §6, §14.2). Pure functions; every result is a
 * new object, the input is never changed.
 *
 * Rules that hold everywhere here:
 *  - ticks are integers, durationTicks ≥ 1, startTick + durationTicks ≤ lengthTicks;
 *  - pitches (base + every curve point) stay in 0–127, fractional pitches are kept as they are;
 *  - a curve's first point is at 0, offsets strictly increase, the last is ≤ duration;
 *  - the clip length is NOT the end of the last note: leading / trailing rests are kept;
 *  - an operation that cannot keep these rules returns an error instead of a quiet fix.
 */
import { newId } from '@core/domain/ids';
import { curveAt } from '@core/domain/music';
import { LEAD, type CurvePoint, type Mel, type Note } from './types';

export const MAX_NOTES = 10_000;
export const MAX_LENGTH = 16 * 3840 * 8; // 128 bars: far beyond what the garden grows (≥ 16 bars is required)

export const noteEnd = (n: Note) => n.startTick + n.durationTicks;
export const byTime = (a: Note, b: Note) => a.startTick - b.startTick || a.pitch - b.pitch || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
export const sorted = (m: Mel): Note[] => [...m.notes].sort(byTime);
export const nid = () => newId('g');

export function effRange(n: Note): [number, number] {
  let lo = n.pitch, hi = n.pitch;
  for (const p of n.pitchCurve ?? []) { lo = Math.min(lo, n.pitch + p.semitones); hi = Math.max(hi, n.pitch + p.semitones); }
  return [lo, hi];
}

/** Every problem of a line (empty = legal). */
export function melErrors(m: Mel): string[] {
  const e: string[] = [];
  if (!Number.isInteger(m.lengthTicks) || m.lengthTicks < 1) e.push('片段長度必須是正整數');
  if (m.lengthTicks > MAX_LENGTH) e.push('片段太長');
  if (m.notes.length > MAX_NOTES) e.push(`音符超過 ${MAX_NOTES} 個`);
  const ids = new Set<string>();
  for (const n of m.notes) {
    if (!n.id || ids.has(n.id)) e.push(`音符 id「${n.id}」重複或空白`);
    ids.add(n.id);
    if (!Number.isInteger(n.startTick) || n.startTick < 0) e.push(`音符「${n.id}」起點不合法`);
    if (!Number.isInteger(n.durationTicks) || n.durationTicks < 1) e.push(`音符「${n.id}」長度不合法`);
    if (noteEnd(n) > m.lengthTicks) e.push(`音符「${n.id}」超出片段`);
    if (!(n.velocity >= 0 && n.velocity <= 1)) e.push(`音符「${n.id}」力度不合法`);
    if (!Number.isFinite(n.pitch)) e.push(`音符「${n.id}」音高不合法`);
    const [lo, hi] = effRange(n);
    if (lo < 0 || hi > 127) e.push(`音符「${n.id}」音高超出 0–127`);
    const c = n.pitchCurve;
    if (c) {
      if (!c.length || c[0].tickOffset !== 0) e.push(`音符「${n.id}」曲線第一點必須在 0`);
      for (let i = 1; i < c.length; i++) if (!(c[i].tickOffset > c[i - 1].tickOffset)) { e.push(`音符「${n.id}」曲線時間必須遞增`); break; }
      if (c.length && c[c.length - 1].tickOffset > n.durationTicks) e.push(`音符「${n.id}」曲線超過音長`);
      if (c.some((p) => !Number.isInteger(p.tickOffset))) e.push(`音符「${n.id}」曲線時間必須是整數`);
    }
  }
  return e;
}
export const isLegal = (m: Mel) => melErrors(m).length === 0;

// ── identity ─────────────────────────────────────────────────────────────

const r3 = (v: number) => Math.round(v * 1000) / 1000;
const curveSig = (c?: CurvePoint[]) => (c && c.length ? `~${c.map((p) => `${p.tickOffset}:${r3(p.semitones)}`).join('/')}` : '');

/** Absolute content (ids ignored): equal ⇔ the same music. */
export function exactSig(m: Mel): string {
  return `${m.lengthTicks}|` + sorted(m).map((n) => `${n.startTick},${n.durationTicks},${r3(n.pitch)},${r3(n.velocity)}${curveSig(n.pitchCurve)}`).join(';');
}

/**
 * Musical idea signature used to drop meaningless duplicates inside a batch: relative
 * intervals + relative rhythm (so a mere transposition of the same line is the same idea).
 */
export function ideaSig(m: Mel): string {
  const s = sorted(m);
  if (!s.length) return `empty|${m.lengthTicks}`;
  const p0 = s[0].pitch;
  return s.map((n) => `${n.startTick - s[0].startTick},${n.durationTicks},${r3(n.pitch - p0)}${curveSig(n.pitchCurve)}`).join(';') + `|${m.lengthTicks - s[0].startTick}`;
}

// ── curves ───────────────────────────────────────────────────────────────

/** Curve cut to a new (shorter or equal) duration: an interpolated end point keeps the sounding pitch. */
export function trimCurve(c: CurvePoint[] | undefined, dur: number): CurvePoint[] | undefined {
  if (!c || !c.length) return c;
  const keep = c.filter((p) => p.tickOffset <= dur);
  const last = keep[keep.length - 1];
  if (last.tickOffset < dur && c.some((p) => p.tickOffset > dur)) keep.push({ tickOffset: dur, semitones: r4(curveAt(c, dur)) });
  return keep;
}

/** Curve of the part of a note from offset `a` to `b` (relative to the new start), first point at 0. */
export function sliceCurve(c: CurvePoint[] | undefined, a: number, b: number): CurvePoint[] | undefined {
  if (!c || !c.length) return undefined;
  const pts: CurvePoint[] = [{ tickOffset: 0, semitones: r4(curveAt(c, a)) }];
  for (const p of c) if (p.tickOffset > a && p.tickOffset < b) pts.push({ tickOffset: p.tickOffset - a, semitones: p.semitones });
  const end = curveAt(c, b);
  if (pts[pts.length - 1].tickOffset < b - a && Math.abs(end - pts[pts.length - 1].semitones) > 1e-9) pts.push({ tickOffset: b - a, semitones: r4(end) });
  return pts;
}

const r4 = (v: number) => Math.round(v * 10000) / 10000;

/**
 * Curve under a time factor. Offsets are rounded; when two points land on the same
 * offset the LATER one wins (stated merge rule) and `merged` says so.
 */
export function scaleCurve(c: CurvePoint[] | undefined, f: number, dur: number): { curve: CurvePoint[] | undefined; merged: boolean } {
  if (!c || !c.length) return { curve: c, merged: false };
  const out: CurvePoint[] = [];
  let merged = false;
  for (const p of c) {
    const o = Math.min(dur, Math.round(p.tickOffset * f));
    const last = out[out.length - 1];
    if (last && o <= last.tickOffset) { merged = true; out[out.length - 1] = { tickOffset: last.tickOffset, semitones: p.semitones }; continue; }
    out.push({ tickOffset: o, semitones: p.semitones });
  }
  out[0] = { ...out[0], tickOffset: 0 };
  return { curve: out, merged };
}

export const invertCurve = (c?: CurvePoint[]) => (c && c.length ? c.map((p) => ({ tickOffset: p.tickOffset, semitones: p.semitones === 0 ? 0 : -p.semitones })) : c);

/**
 * Retrograde of a curve over a note of length `dur`: the sounding pitch function f(t)
 * (held after the last point) becomes g(t) = f(dur − t), written back as a legal curve.
 */
export function retroCurve(c: CurvePoint[] | undefined, dur: number): CurvePoint[] | undefined {
  if (!c || !c.length) return c;
  const pts = new Map<number, number>();
  pts.set(0, r4(curveAt(c, dur)));
  for (const p of c) if (p.tickOffset <= dur) pts.set(dur - p.tickOffset, p.semitones);
  const last = c[c.length - 1];
  if (last.tickOffset < dur) pts.set(dur - last.tickOffset, last.semitones);
  return [...pts.entries()].sort((a, b) => a[0] - b[0]).map(([tickOffset, semitones]) => ({ tickOffset, semitones }));
}

// ── constructors ─────────────────────────────────────────────────────────

export function mkNote(startTick: number, durationTicks: number, pitch: number, velocity: number, id = nid(), pitchCurve?: CurvePoint[]): Note {
  const n: Note = { id, trackId: LEAD, startTick: Math.round(startTick), durationTicks: Math.max(1, Math.round(durationTicks)), pitch: r4(pitch), velocity: Math.max(0, Math.min(1, r4(velocity))) };
  if (pitchCurve && pitchCurve.length) n.pitchCurve = pitchCurve;
  return n;
}

export const emptyMel = (lengthTicks: number): Mel => ({ notes: [], lengthTicks });

/** Fresh ids for every note (copies must never share ids with the original). */
export function reId(m: Mel): Mel {
  return { ...m, notes: m.notes.map((n) => ({ ...n, id: nid() })) };
}

// ── toolbox (spec §6) ────────────────────────────────────────────────────

export type ToolResult = { ok: true; mel: Mel; notes: string[] } | { ok: false; reason: string };
const ok = (mel: Mel, notes: string[] = []): ToolResult => {
  const e = melErrors(mel);
  return e.length ? { ok: false, reason: e[0] } : { ok: true, mel, notes };
};
const pick = (_m: Mel, ids?: Set<string> | null) => (n: Note) => !ids || ids.has(n.id);

/** 原樣再說一次: the whole clip again (rests and expression included), new ids for the copy. */
export function repeat(m: Mel, times = 1): ToolResult {
  const notes = [...m.notes];
  for (let k = 1; k <= times; k++) for (const n of m.notes) notes.push({ ...n, id: nid(), startTick: n.startTick + k * m.lengthTicks });
  return ok({ notes, lengthTicks: m.lengthTicks * (times + 1) });
}

/** Append `b` after `a` with `gap` ticks of silence between the clips (both kept exactly). */
export function append(a: Mel, b: Mel, gap = 0): ToolResult {
  const at = a.lengthTicks + gap;
  const used = new Set(a.notes.map((n) => n.id));
  return ok({ notes: [...a.notes, ...b.notes.map((n) => ({ ...n, id: used.has(n.id) ? nid() : n.id, startTick: n.startTick + at }))], lengthTicks: at + b.lengthTicks });
}

/** 移調／八度: pitch + k; relative curves unchanged; refused when anything would leave 0–127. */
export function transpose(m: Mel, semis: number, ids?: Set<string> | null): ToolResult {
  const notes = m.notes.map((n) => (pick(m, ids)(n) ? { ...n, pitch: r4(n.pitch + semis) } : n));
  for (const n of notes) { const [lo, hi] = effRange(n); if (lo < 0 || hi > 127) return { ok: false, reason: '移調後會超出可以發聲的音域（0–127），這次沒有移' }; }
  return ok({ ...m, notes });
}

/**
 * 慢慢說／快一點 (augmentation / diminution of the material, NOT the tempo): onsets,
 * lengths, the clip length and curve offsets × factor with one rounding rule
 * (Math.round of each start and end). A note that would vanish keeps 1 tick.
 */
export function scaleTime(m: Mel, factor: number): ToolResult {
  if (!(factor > 0) || !Number.isFinite(factor)) return { ok: false, reason: '倍率必須大於 0' };
  const L = Math.max(1, Math.round(m.lengthTicks * factor));
  const notes: string[] = [];
  let merged = false;
  const out = m.notes.map((n) => {
    const s = Math.round(n.startTick * factor);
    const e = Math.min(L, Math.max(s + 1, Math.round(noteEnd(n) * factor)));
    const dur = e - s;
    const c = scaleCurve(n.pitchCurve, dur / n.durationTicks, dur);
    merged ||= c.merged;
    const x: Note = { ...n, startTick: s, durationTicks: dur };
    if (c.curve) x.pitchCurve = c.curve; else delete x.pitchCurve;
    return x;
  });
  if (merged) notes.push('有幾個滑音點在縮短後疊在同一時間，保留了較後的那一點');
  return ok({ notes: out, lengthTicks: L }, notes);
}

/** 音高倒影 around an explicit pivot: p' = 2·pivot − p, relative curves change sign. */
export function invert(m: Mel, pivot: number, ids?: Set<string> | null): ToolResult {
  const notes = m.notes.map((n) => {
    if (!pick(m, ids)(n)) return n;
    const x: Note = { ...n, pitch: r4(2 * pivot - n.pitch) };
    if (n.pitchCurve) x.pitchCurve = invertCurve(n.pitchCurve);
    return x;
  });
  for (const n of notes) { const [lo, hi] = effRange(n); if (lo < 0 || hi > 127) return { ok: false, reason: '倒影後會超出 0–127，換一個中心音試試' }; }
  return ok({ ...m, notes });
}

/** 逆行 (P1): start' = L − (start + duration); curves reversed as sounding functions. */
export function retrograde(m: Mel): ToolResult {
  const L = m.lengthTicks;
  return ok({
    ...m,
    notes: m.notes.map((n) => {
      const x: Note = { ...n, startTick: L - noteEnd(n) };
      if (n.pitchCurve) x.pitchCurve = retroCurve(n.pitchCurve, n.durationTicks);
      return x;
    }),
  });
}

/** 修剪: remove these notes; the clip length (and its trailing rest) stays. */
export function prune(m: Mel, ids: Set<string>): ToolResult {
  return ok({ ...m, notes: m.notes.filter((n) => !ids.has(n.id)) });
}

/** 增添留白: shorten notes to leave a breath of `ticks` before the next onset (never below 60 ticks). */
export function breathe(m: Mel, ticks: number, ids?: Set<string> | null): ToolResult {
  const s = sorted(m);
  const notes = s.map((n, i) => {
    if (!pick(m, ids)(n)) return n;
    const next = s.slice(i + 1).find((x) => x.startTick > n.startTick);
    const room = (next ? next.startTick : m.lengthTicks) - n.startTick - ticks;
    const dur = Math.max(Math.min(60, n.durationTicks), Math.min(n.durationTicks, room));
    if (dur === n.durationTicks) return n;
    const x: Note = { ...n, durationTicks: dur };
    if (n.pitchCurve) x.pitchCurve = trimCurve(n.pitchCurve, dur);
    return x;
  });
  return ok({ ...m, notes });
}

/** 改變最後一句: only the last note(s) change (pitch / length); everything before stays identical. */
export function setEnding(m: Mel, change: { pitch?: number; durationTicks?: number; velocity?: number }, lastCount = 1): ToolResult {
  const s = sorted(m);
  const tail = new Set(s.slice(-lastCount).map((n) => n.id));
  const notes = m.notes.map((n) => {
    if (!tail.has(n.id)) return n;
    const x: Note = { ...n };
    if (change.pitch !== undefined) x.pitch = r4(change.pitch);
    if (change.velocity !== undefined) x.velocity = change.velocity;
    if (change.durationTicks !== undefined) {
      x.durationTicks = Math.max(1, Math.min(m.lengthTicks - n.startTick, Math.round(change.durationTicks)));
      if (x.pitchCurve) x.pitchCurve = trimCurve(x.pitchCurve, x.durationTicks);
    }
    return x;
  });
  return ok({ ...m, notes });
}

/** 重複節奏、換音高: every onset / length / velocity stays; pitches come from `pitches` in order. */
export function withPitches(m: Mel, pitches: number[], keepCurves = false): ToolResult {
  const s = sorted(m);
  if (pitches.length !== s.length) return { ok: false, reason: '音高數量和音符數量不同' };
  const map = new Map(s.map((n, i) => [n.id, pitches[i]]));
  return ok({ ...m, notes: m.notes.map((n) => { const x: Note = { ...n, pitch: r4(map.get(n.id)!) }; if (!keepCurves) delete x.pitchCurve; return x; }) });
}

/** 重複音高、換節奏: the ordered pitches (and curves, velocities) stay; onsets / lengths come from `rhythm`. */
export function withRhythm(m: Mel, rhythm: Array<{ startTick: number; durationTicks: number }>, lengthTicks = m.lengthTicks): ToolResult {
  const s = sorted(m);
  if (rhythm.length !== s.length) return { ok: false, reason: '節奏的起音數量和音符數量不同' };
  return ok({
    notes: s.map((n, i) => {
      const dur = Math.max(1, Math.round(rhythm[i].durationTicks));
      const x: Note = { ...n, startTick: Math.round(rhythm[i].startTick), durationTicks: dur };
      if (n.pitchCurve) x.pitchCurve = trimCurve(scaleCurve(n.pitchCurve, dur / n.durationTicks, dur).curve, dur);
      return x;
    }),
    lengthTicks,
  });
}

/** 加一個聲音: one new note where there is room; locked / given notes are never touched. */
export function addNote(m: Mel, n: Omit<Note, 'id' | 'trackId'>): ToolResult {
  return ok({ ...m, notes: [...m.notes, mkNote(n.startTick, n.durationTicks, n.pitch, n.velocity, nid(), n.pitchCurve)] });
}

/**
 * 模進: the motif restated `reps` times, each shifted by `step` — 'exact' moves every
 * note by the same semitones, 'diatonic' moves by steps of the given ladder (so the
 * intervals adapt to the scale). The restatements follow the original clip.
 */
export function sequence(m: Mel, step: number, reps: number, mode: 'exact' | 'diatonic', ladder?: (p: number, k: number) => number): ToolResult {
  let out: Mel = m;
  for (let k = 1; k <= reps; k++) {
    const shift = (p: number) => (mode === 'exact' || !ladder ? p + step * k : ladder(p, step * k));
    const copy: Mel = { lengthTicks: m.lengthTicks, notes: m.notes.map((n) => ({ ...n, id: nid(), pitch: r4(shift(n.pitch)) })) };
    for (const n of copy.notes) { const [lo, hi] = effRange(n); if (lo < 0 || hi > 127) return { ok: false, reason: '模進會超出音域，少做幾次或換方向' }; }
    const r = append(out, copy, 0);
    if (!r.ok) return r;
    out = r.mel;
  }
  return ok(out);
}

/**
 * A stretch [a, b) of a line as its own clip. Notes crossing the edges are either cut
 * (the curve is rebuilt at the cut by interpolation) or kept whole (the range grows to
 * hold them) — the caller chooses, nothing is silently dropped.
 */
export function slice(m: Mel, a: number, b: number, crossing: 'cut' | 'whole' = 'cut'): { mel: Mel; a: number; b: number; cut: number } {
  let A = Math.max(0, Math.min(a, b)), B = Math.min(m.lengthTicks, Math.max(a, b));
  if (crossing === 'whole') for (const n of m.notes) if (n.startTick < B && noteEnd(n) > A) { A = Math.min(A, n.startTick); B = Math.max(B, noteEnd(n)); }
  let cut = 0;
  const notes: Note[] = [];
  for (const n of m.notes) {
    const s = Math.max(A, n.startTick), e = Math.min(B, noteEnd(n));
    if (e <= s) continue;
    if (s !== n.startTick || e !== noteEnd(n)) cut++;
    const x: Note = { ...n, startTick: s - A, durationTicks: e - s };
    if (n.pitchCurve) {
      const c = sliceCurve(n.pitchCurve, s - n.startTick, e - n.startTick);
      if (c) x.pitchCurve = c; else delete x.pitchCurve;
    }
    notes.push(x);
  }
  return { mel: { notes, lengthTicks: Math.max(1, B - A) }, a: A, b: B, cut };
}

/** The line with `ins` placed from `at` (ins notes get fresh ids when they collide). */
export function overlay(base: Mel, ins: Mel, at: number, lengthTicks = Math.max(base.lengthTicks, at + ins.lengthTicks)): Mel {
  const used = new Set(base.notes.map((n) => n.id));
  return { notes: [...base.notes, ...ins.notes.map((n) => ({ ...n, id: used.has(n.id) ? nid() : n.id, startTick: n.startTick + at }))], lengthTicks };
}

// ── descriptors (for diversity and plain-word summaries; never a quality score) ──

export interface Describe {
  count: number;
  low: number;
  high: number;
  span: number;
  center: number;
  /** Notes per bar. */
  density: number;
  /** Share of the clip that sounds. */
  fill: number;
  leaps: number;
  steps: number;
  repeats: number;
  meanVel: number;
}

export function describe(m: Mel): Describe {
  const s = sorted(m);
  if (!s.length) return { count: 0, low: 0, high: 0, span: 0, center: 60, density: 0, fill: 0, leaps: 0, steps: 0, repeats: 0, meanVel: 0 };
  let low = 127, high = 0, leaps = 0, steps = 0, repeats = 0, vel = 0;
  const cov = new Uint8Array(Math.ceil(m.lengthTicks / 60));
  s.forEach((n, i) => {
    const [lo, hi] = effRange(n);
    low = Math.min(low, lo); high = Math.max(high, hi); vel += n.velocity;
    for (let t = Math.floor(n.startTick / 60); t < Math.ceil(noteEnd(n) / 60); t++) cov[t] = 1;
    if (i) { const d = Math.abs(n.pitch - s[i - 1].pitch); if (d < 0.5) repeats++; else if (d <= 2.5) steps++; else leaps++; }
  });
  const filled = cov.reduce((a, b) => a + b, 0);
  return { count: s.length, low, high, span: high - low, center: (low + high) / 2, density: s.length / (m.lengthTicks / 3840), fill: filled / cov.length, leaps, steps, repeats, meanVel: vel / s.length };
}

/** Which notes differ between a parent and a candidate (ids where kept, else by time). */
export function diff(parent: Mel, cand: Mel): { changed: Set<string>; added: Set<string>; removed: number; pitch: boolean; rhythm: boolean; duration: boolean; velocity: boolean; span: [number, number] | null } {
  const pm = new Map(parent.notes.map((n) => [n.id, n]));
  const changed = new Set<string>(), added = new Set<string>();
  let pitch = false, rhythm = false, duration = false, velocity = false;
  let a = Infinity, b = -Infinity;
  const mark = (n: Note) => { a = Math.min(a, n.startTick); b = Math.max(b, noteEnd(n)); };
  for (const n of cand.notes) {
    const p = pm.get(n.id);
    if (!p) { added.add(n.id); mark(n); rhythm = true; continue; }
    const dp = Math.abs(p.pitch - n.pitch) > 1e-6 || curveSig(p.pitchCurve) !== curveSig(n.pitchCurve);
    const dr = p.startTick !== n.startTick;
    const dd = p.durationTicks !== n.durationTicks;
    const dv = Math.abs(p.velocity - n.velocity) > 1e-6;
    if (dp || dr || dd || dv) { changed.add(n.id); mark(n); mark(p); }
    pitch ||= dp; rhythm ||= dr; duration ||= dd; velocity ||= dv;
  }
  const candIds = new Set(cand.notes.map((n) => n.id));
  let removed = 0;
  for (const p of parent.notes) if (!candIds.has(p.id)) { removed++; mark(p); rhythm = true; }
  if (parent.lengthTicks !== cand.lengthTicks) { rhythm = true; }
  return { changed, added, removed, pitch, rhythm, duration, velocity, span: a <= b ? [a, b] : null };
}
