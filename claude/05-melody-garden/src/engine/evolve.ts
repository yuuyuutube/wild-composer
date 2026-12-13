/**
 * MELODIC EVOLUTION (spec §4): ten directions, three amplitudes, locks, scope.
 *
 * Each direction is its own musical procedure (not one random walk with ten names):
 * it decides WHICH notes to touch from the music (metric position, leaps, the climax,
 * the ending…) and HOW (steps in the pitch space, onsets moved off the beat, notes
 * removed or split…). Randomness only chooses among musically meaningful options and
 * is seeded; the concrete notes are what is saved.
 *
 * Amplitude is a real edit budget, not a random range:
 *   親生姐妹 sister  — at most ~25 % of the notes (≥ 1), steps ≤ 2, the opening motif stays.
 *   遠房親戚 cousin  — at most ~50 %, steps ≤ 4, one tactic may reshape a whole bar.
 *   未知物種 alien   — any note, larger moves, several tactics combined.
 */
import { isStrong } from './phrase';
import { makeRng, type Rng } from '@core/domain/rng';
import { describe, diff, exactSig, ideaSig, mkNote, nid, noteEnd, sorted, trimCurve } from './mel';
import { freedomOf, imposeLocks, protectedIds, validateConstraints, describeLocks, type Freedom } from './locks';
import type { PitchSpace } from './space';
import { ENGINE_VERSION, type EnvPrefs, type LockSpec, type Mel, type Note, type Op } from './types';

export type Amplitude = 'sister' | 'cousin' | 'alien';
export const AMPLITUDES: Array<{ id: Amplitude; name: string; hint: string }> = [
  { id: 'sister', name: '親生姐妹', hint: '只動少數幾個音，開頭的動機不動' },
  { id: 'cousin', name: '遠房親戚', hint: '改一半左右，還認得出是誰' },
  { id: 'alien', name: '未知物種', hint: '大幅探索，可能變得很陌生' },
];

export type Direction = 'sing' | 'dance' | 'higher' | 'quieter' | 'suspense' | 'power' | 'retell' | 'mutate' | 'bass' | 'ending';
export const DIRECTIONS: Array<{ id: Direction; name: string; hint: string; touches: string }> = [
  { id: 'sing', name: '更像在唱歌', hint: '大跳變成一步一步走，音連起來，句尾留一口氣', touches: '音高、時值' },
  { id: 'dance', name: '更有舞步', hint: '起音提早或延後、音變短、同一個音多敲一下；音高順序完全不變', touches: '節奏、時值、重音' },
  { id: 'higher', name: '飛得更高', hint: '找到最高的地方往上跳，再慢慢回來（不是整段移高）', touches: '音高' },
  { id: 'quieter', name: '安靜一點', hint: '拿掉不必要的音、多一點休止、輕一點，核心動機留著', touches: '音的數量、時值、力度' },
  { id: 'suspense', name: '更有懸念', hint: '結尾停在還沒說完的地方，不一定回家', touches: '結尾的音高或長度' },
  { id: 'power', name: '更有力量', hint: '重音更清楚、音域更寬、多一點推進的音', touches: '力度、音域、密度' },
  { id: 'retell', name: '換個說法', hint: '開頭的動機留著，後面用別的輪廓或節奏再說一次', touches: '後半的音高或節奏' },
  { id: 'mutate', name: '意外的突變', hint: '局部倒影、三三二的重組、少見的大跳；仍看得出從哪裡來', touches: '局部的音高與節奏' },
  { id: 'bass', name: '變成低音', hint: '搬到低音區，留下重拍、拉長，大步走', touches: '音域、音的數量、時值' },
  { id: 'ending', name: '換個結尾', hint: '前面完全不動，只換最後一到三個音', touches: '最後幾個音' },
];
export const directionName = (d: string) => DIRECTIONS.find((x) => x.id === d)?.name ?? d;

export interface Ctx {
  space: PitchSpace;
  prefs: EnvPrefs;
  free: Freedom;
  amp: Amplitude;
  rng: Rng;
  /** Notes that may change (protected and out-of-scope notes are not in it). */
  mutable: Set<string>;
  /** Max notes changed (amplitude, or the person's own limit). */
  budget: number;
  lengthTicks: number;
  range: { low: number; high: number } | null;
}

type Gen = (src: Note[], ctx: Ctx) => { notes: Note[]; tactic: string } | { fail: string };

const STEPS: Record<Amplitude, number> = { sister: 2, cousin: 4, alien: 7 };
const metric = (t: number) => { const m = t % 3840; if (m === 0) return 1; if (m % 1920 === 0) return 0.8; if (m % 960 === 0) return 0.7; if (m % 480 === 0) return 0.45; if (m % 240 === 0) return 0.25; return 0.15; };
const r4 = (v: number) => Math.round(v * 10000) / 10000;
const clampV = (v: number) => Math.max(0.05, Math.min(1, r4(v)));
const inRange = (ctx: Ctx, p: number) => (!ctx.range || (p >= ctx.range.low && p <= ctx.range.high)) && p >= 0 && p <= 127;

/** A copy of the notes in time order (the directions work on copies). */
const copy = (src: Note[]) => src.map((n) => ({ ...n }));

/** Pick up to k mutable indices, weighted. */
function choose(src: Note[], ctx: Ctx, k: number, weight: (n: Note, i: number) => number): number[] {
  const pool = src.map((n, i) => ({ i, w: ctx.mutable.has(n.id) ? Math.max(0, weight(n, i)) : 0 })).filter((x) => x.w > 0);
  const out: number[] = [];
  while (out.length < k && pool.length) {
    const tot = pool.reduce((s, x) => s + x.w, 0);
    let r = ctx.rng.next() * tot;
    let j = 0;
    for (; j < pool.length - 1; j++) { r -= pool[j].w; if (r <= 0) break; }
    out.push(pool[j].i);
    pool.splice(j, 1);
  }
  return out.sort((a, b) => a - b);
}

/** Change a note's pitch keeping its relative curve; refuses (returns false) when out of range. */
function setPitch(n: Note, p: number, ctx: Ctx): boolean {
  if (!inRange(ctx, p)) return false;
  for (const c of n.pitchCurve ?? []) if (p + c.semitones < 0 || p + c.semitones > 127) return false;
  n.pitch = r4(p);
  return true;
}

/** Zero-gravity glide from the previous pitch into a moved note (only where freedom allows and the world asks). */
function maybeGlide(n: Note, prev: number | null, ctx: Ctx) {
  if (!ctx.prefs.glide || ctx.space.freedom !== 'zero-gravity' || prev === null || n.pitchCurve?.length) return;
  const d = prev - n.pitch;
  if (Math.abs(d) < 1.5 || n.durationTicks < 240) return;
  n.pitchCurve = [{ tickOffset: 0, semitones: r4(d) }, { tickOffset: Math.min(n.durationTicks, 180), semitones: 0 }];
}

const firstMotif = (src: Note[]) => new Set(src.slice(0, Math.min(3, src.length)).map((n) => n.id));

// ── the ten directions ───────────────────────────────────────────────────

const sing: Gen = (src, ctx) => {
  const out = copy(src);
  const keep = ctx.amp === 'sister' ? firstMotif(src) : new Set<string>();
  let used = 0;
  const tactics: string[] = [];
  if (ctx.free.pitch) {
    const limit = ctx.amp === 'alien' ? 2 : ctx.amp === 'cousin' ? 3 : 4 - Math.round(ctx.prefs.smooth);
    for (let i = 1; i < out.length && used < ctx.budget; i++) {
      const n = out[i];
      if (!ctx.mutable.has(n.id) || keep.has(n.id)) continue;
      const d = n.pitch - out[i - 1].pitch;
      if (Math.abs(d) <= limit) continue;
      const k = (d > 0 ? 1 : -1) * (ctx.rng.next() < 0.6 ? 1 : 2);
      if (setPitch(n, ctx.space.step(out[i - 1].pitch, k, n.startTick), ctx)) { used++; maybeGlide(n, out[i - 1].pitch, ctx); }
    }
    if (used) tactics.push('大跳改成一步一步走');
  }
  if (ctx.free.duration && used < ctx.budget) {
    let legato = 0;
    for (let i = 0; i < out.length && used + legato < ctx.budget; i++) {
      const n = out[i];
      if (!ctx.mutable.has(n.id)) continue;
      const next = out.slice(i + 1).find((x) => x.startTick > n.startTick);
      const gap = (next ? next.startTick : ctx.lengthTicks) - noteEnd(n);
      if (gap <= 0 || gap > 720) continue; // a real rest stays a rest
      const room = (next ? next.startTick : ctx.lengthTicks) - n.startTick;
      const dur = Math.min(room - (next ? 30 : 0), Math.round(n.durationTicks * Math.max(1.2, ctx.prefs.lengthen) + gap));
      if (dur > n.durationTicks) { n.durationTicks = dur; legato++; }
    }
    // a breath before the longest rest: the note before it ends a little earlier
    if (legato) tactics.push('音和音連起來');
    used += legato;
  }
  if (ctx.free.velocity && used) {
    const mid = (out.length - 1) / 2;
    out.forEach((n, i) => { if (ctx.mutable.has(n.id)) n.velocity = clampV(n.velocity * 0.85 + (0.62 + 0.12 * (1 - Math.abs(i - mid) / Math.max(1, mid))) * 0.15); });
  }
  return used ? { notes: out, tactic: tactics.join('、') } : { fail: '這段已經很像在唱歌（沒有大跳、也沒有可以連起來的空隙）' };
};

const dance: Gen = (src, ctx) => {
  const out = copy(src);
  const tactics: string[] = [];
  let used = 0;
  const sync = 0.4 + ctx.prefs.syncopation * 0.5;
  if (ctx.free.onset) {
    const idx = choose(out, ctx, Math.max(1, Math.round(ctx.budget * sync)), (n, i) => (i === 0 ? 0 : metric(n.startTick) >= 0.7 ? 1 : 0.3));
    for (const i of idx) {
      const n = out[i];
      const prevEnd = i ? noteEnd(out[i - 1]) : 0;
      const nextStart = out[i + 1]?.startTick ?? ctx.lengthTicks;
      const early = n.startTick - 240;
      const late = n.startTick + 240;
      if (early >= Math.max(prevEnd, i ? out[i - 1].startTick + 60 : 0) && ctx.rng.next() < 0.7) { n.startTick = early; if (ctx.free.duration) n.durationTicks = Math.min(n.durationTicks + 240, nextStart - early); used++; }
      else if (late + Math.min(n.durationTicks, 120) <= nextStart && late + 60 <= ctx.lengthTicks) { n.startTick = late; n.durationTicks = Math.max(60, Math.min(n.durationTicks - 240 > 60 ? n.durationTicks - 240 : n.durationTicks, nextStart - late, ctx.lengthTicks - late)); used++; }
    }
    if (used) tactics.push('起音提早或延後（切分）');
  }
  if (ctx.free.duration && used < ctx.budget) {
    let st = 0;
    for (const i of choose(out, ctx, ctx.budget - used, (n) => (n.durationTicks >= 360 ? 1 : 0))) {
      const n = out[i];
      const d = Math.max(120, Math.round(n.durationTicks * (ctx.amp === 'sister' ? 0.6 : 0.45)));
      if (d < n.durationTicks) { n.durationTicks = d; if (n.pitchCurve) n.pitchCurve = trimCurve(n.pitchCurve, d); st++; }
    }
    if (st) tactics.push('音變短、有彈性');
    used += st;
  }
  if (ctx.free.count && ctx.amp !== 'sister') {
    // a long note becomes the same pitch twice (pitch ORDER unchanged: it repeats)
    const long = out.filter((n) => ctx.mutable.has(n.id) && n.durationTicks >= 720 && !n.pitchCurve).slice(0, ctx.amp === 'alien' ? 2 : 1);
    for (const n of long) {
      const first = ctx.rng.next() < 0.5 ? Math.round(n.durationTicks * 0.75 / 240) * 240 : Math.round(n.durationTicks * 0.5 / 240) * 240;
      if (first < 120 || n.durationTicks - first < 120) continue;
      const tail = mkNote(n.startTick + first, n.durationTicks - first, n.pitch, clampV(n.velocity * 0.8));
      n.durationTicks = first - 20;
      out.push(tail);
      used++;
    }
    if (long.length) tactics.push('同一個音多敲一下');
  }
  if (ctx.free.velocity && used) for (const n of out) if (ctx.mutable.has(n.id)) n.velocity = clampV(n.velocity + (metric(n.startTick) >= 0.7 ? -0.06 : 0.1));
  return used ? { notes: out.sort((a, b) => a.startTick - b.startTick), tactic: tactics.join('、') } : { fail: ctx.free.onset || ctx.free.duration ? '這段的節奏沒有可以挪動的空間' : '節奏和時值都鎖住了' };
};

const higher: Gen = (src, ctx) => {
  if (!ctx.free.pitch) return { fail: '音高鎖住了，不能往上飛' };
  const out = copy(src);
  const cand = out.map((n, i) => ({ n, i })).filter((x) => ctx.mutable.has(x.n.id));
  if (!cand.length) return { fail: '沒有可以改的音' };
  // the climax: the highest mutable note (ties → the later, a peak near the end of the first half reads well)
  const top = cand.reduce((b, x) => (x.n.pitch > b.n.pitch + 1e-6 || (Math.abs(x.n.pitch - b.n.pitch) < 1e-6 && x.i > b.i) ? x : b), cand[0]);
  const k = Math.max(2, Math.round(STEPS[ctx.amp] * (0.6 + ctx.rng.next() * 0.4)));
  const span = ctx.amp === 'sister' ? 1 : ctx.amp === 'cousin' ? 2 : 3;
  let used = 0;
  for (let j = top.i; j < out.length && j <= top.i + span && used < ctx.budget; j++) {
    const n = out[j];
    if (!ctx.mutable.has(n.id)) break;
    const kk = Math.round(k * (1 - (j - top.i) / (span + 1)));
    if (kk <= 0) break;
    if (setPitch(n, ctx.space.step(n.pitch, kk, n.startTick), ctx)) { used++; maybeGlide(n, j ? out[j - 1].pitch : null, ctx); }
  }
  // alien: the note before leaps too (approach from below for a bigger arc)
  if (ctx.amp === 'alien' && top.i > 0 && ctx.mutable.has(out[top.i - 1].id) && used < ctx.budget && setPitch(out[top.i - 1], ctx.space.step(out[top.i - 1].pitch, -2, out[top.i - 1].startTick), ctx)) used++;
  if (ctx.free.velocity && used) out[top.i].velocity = clampV(out[top.i].velocity + 0.08);
  return used ? { notes: out, tactic: `最高的地方往上跳 ${k} 步，再慢慢回來` } : { fail: '往上會超出音域' };
};

const quieter: Gen = (src, ctx) => {
  const out = copy(src);
  const tactics: string[] = [];
  const keep = firstMotif(src);
  let used = 0;
  if (ctx.free.count && out.length > 2) {
    const share = ctx.amp === 'sister' ? 0.2 : ctx.amp === 'cousin' ? 0.35 : 0.55;
    const k = Math.min(ctx.budget, Math.max(1, Math.round(out.length * (share + Math.max(0, -ctx.prefs.density) * 0.15))));
    const drop = new Set(choose(out, ctx, k, (n, i) => (keep.has(n.id) && ctx.amp !== 'alien' ? 0 : i === out.length - 1 ? 0 : (1 - metric(n.startTick)) * (n.durationTicks < 480 ? 1.5 : 0.5))).map((i) => out[i].id));
    if (drop.size) { tactics.push(`拿掉 ${drop.size} 個不必要的音`); used += drop.size; }
    const rest = out.filter((n) => !drop.has(n.id));
    out.length = 0;
    out.push(...rest);
  }
  if (ctx.free.duration) {
    let sh = 0;
    for (const n of out) if (ctx.mutable.has(n.id) && n.durationTicks > 480 && ctx.rng.next() < 0.5) { n.durationTicks = Math.round(n.durationTicks * 0.75); if (n.pitchCurve) n.pitchCurve = trimCurve(n.pitchCurve, n.durationTicks); sh++; }
    if (sh) { tactics.push('留更多空氣'); used += sh; }
  }
  if (ctx.free.velocity) {
    let v = 0;
    for (const n of out) if (ctx.mutable.has(n.id)) { n.velocity = clampV(n.velocity * 0.72); v++; }
    if (v) { tactics.push('輕一點'); used += v; }
  }
  return used ? { notes: out, tactic: tactics.join('、') } : { fail: '數量、時值和力度都鎖住了' };
};

const suspense: Gen = (src, ctx) => {
  const out = copy(src);
  const last = [...out].reverse().find((n) => ctx.mutable.has(n.id));
  if (!last) return { fail: '結尾被保護了' };
  const opts: Array<() => string | null> = [];
  if (ctx.free.pitch) {
    opts.push(() => {
      // a tone a step or two away that is NOT home and, when known, not the chord root
      const core = ctx.space.coreAt(last.startTick);
      const homePc = ((ctx.space.root % 12) + 12) % 12;
      const tries = [1, -1, 2, 3, -2].map((k) => ctx.space.step(last.pitch, k, last.startTick)).filter((p) => (((Math.round(p) % 12) + 12) % 12) !== homePc && (!core || (((Math.round(p) % 12) + 12) % 12) !== core[0]));
      const p = tries[Math.floor(ctx.rng.next() * Math.min(3, tries.length))];
      return p !== undefined && Math.abs(p - last.pitch) > 1e-6 && setPitch(last, p, ctx) ? '最後停在還沒回家的音' : null;
    });
  }
  if (ctx.free.duration) opts.push(() => {
    const d = Math.max(120, Math.round(last.durationTicks * 0.35));
    if (d >= last.durationTicks) return null;
    last.durationTicks = d; if (last.pitchCurve) last.pitchCurve = trimCurve(last.pitchCurve, d);
    return '最後一個音突然收住，留下安靜';
  });
  if (ctx.free.count && ctx.free.pitch && ctx.amp !== 'sister' && last.durationTicks >= 480) opts.push(() => {
    // delayed resolution: a neighbour tone first, the original pitch arrives late (or not at all, alien)
    const half = Math.round(last.durationTicks / 2 / 120) * 120;
    const nb = ctx.space.step(last.pitch, ctx.rng.next() < 0.5 ? 1 : -1, last.startTick);
    if (!inRange(ctx, nb)) return null;
    const lateNote = mkNote(last.startTick + half, last.durationTicks - half, ctx.amp === 'alien' ? ctx.space.step(last.pitch, 2, last.startTick) : last.pitch, clampV(last.velocity * 0.85));
    last.durationTicks = half; last.pitch = nb; delete last.pitchCurve;
    out.push(lateNote);
    return ctx.amp === 'alien' ? '先繞到旁邊的音，最後也沒有回去' : '先繞到旁邊的音，晚一點才落下';
  });
  while (opts.length) {
    const i = Math.floor(ctx.rng.next() * opts.length);
    const t = opts.splice(i, 1)[0]();
    if (t) return { notes: out.sort((a, b) => a.startTick - b.startTick), tactic: t };
  }
  return { fail: '結尾的音高和長度都不能改' };
};

const power: Gen = (src, ctx) => {
  const out = copy(src);
  const tactics: string[] = [];
  let used = 0;
  if (ctx.free.velocity) {
    for (const n of out) if (ctx.mutable.has(n.id)) n.velocity = clampV(n.velocity + (metric(n.startTick) >= 0.7 ? 0.16 : 0.06) + ctx.prefs.spread * 0.05 * (ctx.rng.next() - 0.3));
    tactics.push('重拍更清楚'); used++;
  }
  if (ctx.free.pitch && out.length > 1) {
    const f = ctx.amp === 'sister' ? 1.25 : ctx.amp === 'cousin' ? 1.5 : 1.8 + ctx.prefs.spread * 0.4;
    const pivot = out[0].pitch;
    let w = 0;
    for (const n of out) {
      if (!ctx.mutable.has(n.id) || w >= ctx.budget) continue;
      const target = ctx.space.snap(pivot + (n.pitch - pivot) * f, n.startTick);
      if (Math.abs(target - n.pitch) > 1e-6 && setPitch(n, target, ctx)) w++;
    }
    if (w) { tactics.push('音域打開'); used += w; }
  }
  if (ctx.free.count && ctx.amp !== 'sister') {
    let add = 0;
    for (const n of [...out]) {
      if (add >= (ctx.amp === 'alien' ? 3 : 2) || !ctx.mutable.has(n.id) || metric(n.startTick) < 0.7) continue;
      const at = n.startTick - 240;
      if (at < 0 || out.some((x) => x !== n && x.startTick < n.startTick && noteEnd(x) > at)) continue;
      out.push(mkNote(at, 200, n.pitch, clampV(n.velocity * 0.75)));
      add++;
    }
    if (add) { tactics.push('重拍前多推一下'); used += add; }
  }
  return used ? { notes: out.sort((a, b) => a.startTick - b.startTick), tactic: tactics.join('、') } : { fail: '力度、音高和數量都鎖住了' };
};

const retell: Gen = (src, ctx) => {
  const out = copy(src);
  const core = firstMotif(src);
  const rest = out.filter((n) => !core.has(n.id) && ctx.mutable.has(n.id));
  if (rest.length < 1) return { fail: '這段太短，只有動機本身（試試生長或換個結尾）' };
  const tactics: Array<() => string | null> = [];
  if (ctx.free.pitch) tactics.push(() => {
    // the motif's own steps, from a different starting point: the rest restates the motif's contour
    const motif = src.filter((n) => core.has(n.id));
    const shape = motif.slice(1).map((n, i) => Math.sign(n.pitch - motif[i].pitch) * Math.min(3, Math.max(1, Math.round(Math.abs(n.pitch - motif[i].pitch) / 2))));
    if (!shape.length) return null;
    const startShift = (ctx.rng.next() < 0.5 ? -1 : 1) * (ctx.amp === 'sister' ? 1 : 2);
    let p = ctx.space.step(rest[0].pitch, startShift, rest[0].startTick);
    let w = 0;
    rest.slice(0, ctx.budget).forEach((n, i) => { if (i) p = ctx.space.step(p, shape[(i - 1) % shape.length], n.startTick); if (setPitch(n, p, ctx)) w++; });
    return w ? '後面照著動機的上下形狀，從別的高度再說一次' : null;
  });
  if (ctx.free.pitch) tactics.push(() => {
    // the latter half answered upside down around its first pitch (scale steps)
    const pivot = rest[0].pitch;
    let w = 0;
    for (const n of rest.slice(0, ctx.budget)) {
      const steps = Math.round((n.pitch - pivot) / 1.75);
      if (steps === 0) continue;
      if (setPitch(n, ctx.space.step(pivot, -steps, n.startTick), ctx)) w++;
    }
    return w ? '後半上下翻轉，像換一個方向說' : null;
  });
  if (ctx.free.onset && ctx.free.duration) tactics.push(() => {
    // rhythmic displacement of the latter half by an eighth (inside its own room)
    const shift = ctx.rng.next() < 0.5 ? 480 : -240;
    let w = 0;
    for (const n of rest.slice(0, ctx.budget)) {
      const i = out.indexOf(n);
      const lo = i ? out[i - 1].startTick + 60 : 0;
      const ns = n.startTick + shift;
      const nextStart = out[i + 1]?.startTick ?? ctx.lengthTicks;
      if (ns < lo || ns + 60 > Math.min(ctx.lengthTicks, nextStart + (shift > 0 ? shift : 0))) continue;
      const lim = Math.min(ctx.lengthTicks, out[i + 1] ? out[i + 1].startTick + (shift > 0 ? shift : 0) : ctx.lengthTicks) - ns;
      n.startTick = ns; n.durationTicks = Math.max(60, Math.min(n.durationTicks, lim)); if (n.pitchCurve) n.pitchCurve = trimCurve(n.pitchCurve, n.durationTicks); w++;
    }
    return w ? `後面的音整體${shift > 0 ? '晚半拍' : '早四分之一拍'}，同樣的音換個時間說` : null;
  });
  while (tactics.length) {
    const i = Math.floor(ctx.rng.next() * tactics.length);
    const t = tactics.splice(i, 1)[0]();
    if (t) return { notes: out.sort((a, b) => a.startTick - b.startTick), tactic: t };
  }
  return { fail: '音高和節奏都鎖住了，沒有別的說法' };
};

const mutate: Gen = (src, ctx) => {
  let out = copy(src);
  const ops = ctx.amp === 'sister' ? 1 : ctx.amp === 'cousin' ? 2 : 3;
  const done: string[] = [];
  const kinds: Array<() => string | null> = [];
  if (ctx.free.pitch) kinds.push(() => {
    // mirror a 3–5 note segment around its first pitch
    const len = Math.min(out.length, 3 + Math.floor(ctx.rng.next() * 3));
    const start = Math.floor(ctx.rng.next() * Math.max(1, out.length - len + 1));
    const seg = out.slice(start, start + len).filter((n) => ctx.mutable.has(n.id));
    if (seg.length < 2) return null;
    const pv = seg[0].pitch;
    let w = 0;
    for (const n of seg.slice(1)) { const t = ctx.space.snap(2 * pv - n.pitch, n.startTick); if (Math.abs(t - n.pitch) > 1e-6 && setPitch(n, t, ctx)) { if (n.pitchCurve) n.pitchCurve = n.pitchCurve.map((c) => ({ ...c, semitones: -c.semitones })); w++; } }
    return w ? '一小段上下鏡像' : null;
  });
  if (ctx.free.pitch) kinds.push(() => {
    // one unusual interval: a tritone, a seventh or a ninth, then the line continues from there
    const idx = choose(out, ctx, 1, (_n, i) => (i ? 1 : 0))[0];
    if (idx === undefined) return null;
    const prev = out[idx - 1].pitch;
    const ivs = [6, 10, 11, 13, 14, -6, -10, -11];
    const iv = ivs[Math.floor(ctx.rng.next() * ivs.length)];
    const t = ctx.space.snap(prev + iv, out[idx].startTick);
    if (Math.abs(t - prev) < 5 || !setPitch(out[idx], t, ctx)) return null;
    return `一個少見的大跳（${Math.abs(Math.round(t - prev))} 個半音）`;
  });
  if (ctx.free.onset && (ctx.free.duration || true)) kinds.push(() => {
    // regroup one bar's onsets as 3+3+2 sixteenths (pitch order kept)
    const bar = Math.floor(ctx.rng.next() * Math.ceil(ctx.lengthTicks / 3840));
    const inBar = out.filter((n) => n.startTick >= bar * 3840 && n.startTick < (bar + 1) * 3840 && ctx.mutable.has(n.id));
    if (inBar.length < 2) return null;
    const grid = [0, 720, 1440, 1920, 2640, 3360, 3600];
    const pos = grid.slice(0, inBar.length);
    if (pos.length < inBar.length) return null;
    let w = 0;
    inBar.forEach((n, i) => {
      const ns = bar * 3840 + pos[i];
      const next = i + 1 < inBar.length ? bar * 3840 + pos[i + 1] : Math.min(ctx.lengthTicks, (bar + 1) * 3840);
      const nd = Math.max(60, Math.min(ctx.free.duration ? next - ns - 20 : n.durationTicks, ctx.lengthTicks - ns));
      if (ns === n.startTick && nd === n.durationTicks) return;
      if (!ctx.free.duration && ns + n.durationTicks > ctx.lengthTicks) return;
      n.startTick = ns; n.durationTicks = nd; if (n.pitchCurve) n.pitchCurve = trimCurve(n.pitchCurve, nd); w++;
    });
    return w ? `第 ${bar + 1} 小節換成三、三、二的步伐` : null;
  });
  if (ctx.prefs.crossGroup && kinds.length > 1) kinds.push(kinds[kinds.length - 1]);
  for (let k = 0; k < ops * 3 && done.length < ops && kinds.length; k++) {
    const backup = out.map((n) => ({ ...n }));
    const t = kinds[Math.floor(ctx.rng.next() * kinds.length)]();
    if (t && !done.includes(t)) done.push(t); else if (!t) out = backup;
  }
  return done.length ? { notes: out.sort((a, b) => a.startTick - b.startTick), tactic: done.join('、') } : { fail: '鎖定太多，突變找不到可以動的地方' };
};

const bass: Gen = (src, ctx) => {
  if (!ctx.free.pitch) return { fail: '音高鎖住了，不能搬到低音區' };
  let out = copy(src);
  const d = describe({ notes: src, lengthTicks: ctx.lengthTicks });
  const target = 45 + ctx.prefs.register * 0.3;
  const oct = Math.round((target - d.center) / 12) * 12 || -12;
  const tactics = [`往下搬 ${Math.abs(oct / 12)} 個八度`];
  if (ctx.free.count && out.length > 2) {
    const keep = out.filter((n, i) => !ctx.mutable.has(n.id) || i === 0 || metric(n.startTick) >= 0.7 || n.durationTicks >= 720);
    if (keep.length >= 1 && keep.length < out.length) { tactics.push(`留下重拍的 ${keep.length} 個音`); out = keep; }
  }
  for (const n of out) {
    if (!ctx.mutable.has(n.id)) continue;
    let p = n.pitch + oct;
    const core = ctx.space.coreAt(n.startTick);
    if (core && metric(n.startTick) >= 0.7 && ctx.rng.next() < 0.6) {
      const root = core[0];
      let best = p;
      for (let q = Math.floor(p) - 7; q <= Math.ceil(p) + 7; q++) if (((q % 12) + 12) % 12 === root && Math.abs(q - p) < Math.abs(best - p) + (best === p ? 99 : 0)) best = q;
      p = best;
    }
    if (!setPitch(n, Math.max(24, p), { ...ctx, range: ctx.range })) return { fail: '搬到低音區會超出指定的音域' };
  }
  if (ctx.free.duration) {
    out.forEach((n, i) => {
      if (!ctx.mutable.has(n.id)) return;
      const next = out[i + 1]?.startTick ?? ctx.lengthTicks;
      n.durationTicks = Math.max(n.durationTicks, Math.min(next - n.startTick - 40, Math.round(n.durationTicks * 1.6)));
      if (n.pitchCurve) n.pitchCurve = trimCurve(n.pitchCurve, n.durationTicks);
    });
    tactics.push('拉長');
  }
  if (ctx.free.velocity) for (const n of out) if (ctx.mutable.has(n.id)) n.velocity = clampV(n.velocity + 0.05);
  return { notes: out, tactic: tactics.join('、') };
};

const ending: Gen = (src, ctx) => {
  const out = copy(src);
  const n = ctx.amp === 'sister' ? 1 : ctx.amp === 'cousin' ? 2 : 3;
  const tail = out.slice(-Math.min(n, out.length)).filter((x) => ctx.mutable.has(x.id));
  if (!tail.length) return { fail: '結尾被保護了' };
  const last = tail[tail.length - 1];
  const before = out[out.indexOf(tail[0]) - 1];
  const opts: Array<() => string | null> = [];
  if (ctx.free.pitch) {
    opts.push(() => {
      // walk down (or up) by steps into a home tone
      const home = ctx.space.home(before ? before.pitch : last.pitch);
      const from = before ? before.pitch : tail[0].pitch;
      const dir = home >= from ? 1 : -1;
      let w = 0;
      tail.forEach((x, i) => {
        const p = i === tail.length - 1 ? home : ctx.space.step(from, dir * (tail.length - i - 1 > 0 ? Math.max(1, Math.round(Math.abs(home - from) / 2 / (tail.length - i))) : 0) * (i + 1), x.startTick);
        if (Math.abs(p - x.pitch) > 1e-6 && setPitch(x, p, ctx)) w++;
      });
      return w ? '一步一步走回家' : null;
    });
    opts.push(() => {
      const p = ctx.space.step(before ? before.pitch : last.pitch, ctx.rng.next() < 0.5 ? 2 : 3, last.startTick);
      if (Math.abs(p - last.pitch) < 1e-6 || !setPitch(last, p, ctx)) return null;
      if (ctx.free.duration) { last.durationTicks = Math.max(120, Math.round(last.durationTicks * 0.6)); if (last.pitchCurve) last.pitchCurve = trimCurve(last.pitchCurve, last.durationTicks); }
      return '往上揚起，像一個問題';
    });
    if (before) opts.push(() => (Math.abs(before.pitch - last.pitch) > 1e-6 && setPitch(last, before.pitch, ctx) ? '最後重複前一個音，站穩' : null));
  }
  if (ctx.free.duration) opts.push(() => {
    const room = ctx.lengthTicks - last.startTick;
    const d = Math.min(room, Math.max(last.durationTicks + 480, 1440));
    if (d <= last.durationTicks) return null;
    last.durationTicks = d;
    return '最後一個音拉得很長';
  });
  if (ctx.free.count && tail.length && out.length > 2) opts.push(() => { out.splice(out.indexOf(last), 1); return '最後一個音不出現，用安靜結束'; });
  while (opts.length) {
    const i = Math.floor(ctx.rng.next() * opts.length);
    const t = opts.splice(i, 1)[0]();
    if (t) return { notes: out, tactic: t };
  }
  return { fail: '結尾的音高、長度和數量都鎖住了' };
};

export const GENERATORS: Record<Direction, Gen> = { sing, dance, higher, quieter, suspense, power, retell, mutate, bass, ending };

// ── batches ──────────────────────────────────────────────────────────────

export interface Candidate {
  id: string;
  mel: Mel;
  op: Op;
  seed: number;
  algorithmVersion: string;
  lockSpec: LockSpec;
  summary: { changed: string[]; kept: string[] };
  /** Ticks to highlight ([a, b)), null when only expression changed everywhere. */
  span: [number, number] | null;
  changedIds: string[];
  parentIds: string[];
}

export interface Batch {
  id: string;
  parentIds: string[];
  kind: 'evolve' | 'grow' | 'cross' | 'tool';
  candidates: Candidate[];
  /** Directions that had nothing to offer, with the reason (never a fake candidate). */
  skipped: Array<{ label: string; reason: string }>;
  locks: string[];
  seed: number;
  createdAt: number;
}

export interface VaryRequest {
  parent: Mel;
  parentId: string;
  directions: Direction[];
  count?: number;
  amp: Amplitude;
  locks: LockSpec;
  space: PitchSpace;
  prefs: EnvPrefs;
  seed: number;
  /** Only notes starting inside [a, b) may change. */
  scope?: { a: number; b: number } | null;
  /** The person's own limit on changed notes. */
  maxChanges?: number | null;
}

/** Plain-word summary of what changed and what stayed (intent, not a judgement of how it sounds). */
export function summarize(parent: Mel, cand: Mel, extraKept: string[] = []): { changed: string[]; kept: string[]; span: [number, number] | null; changedIds: string[] } {
  const d = diff(parent, cand);
  const changed: string[] = [];
  const kept: string[] = [];
  const pm = new Map(parent.notes.map((n) => [n.id, n]));
  let pc = 0, oc = 0, dc = 0, vc = 0;
  for (const id of d.changed) { const c = cand.notes.find((n) => n.id === id)!; const p = pm.get(id)!; if (Math.abs(c.pitch - p.pitch) > 1e-6 || JSON.stringify(c.pitchCurve ?? []) !== JSON.stringify(p.pitchCurve ?? [])) pc++; if (c.startTick !== p.startTick) oc++; if (c.durationTicks !== p.durationTicks) dc++; if (Math.abs(c.velocity - p.velocity) > 1e-6) vc++; }
  if (pc) changed.push(`${pc} 個音的高度`);
  if (oc) changed.push(`${oc} 個音的起點`);
  if (dc) changed.push(`${dc} 個音的長度`);
  if (vc) changed.push(`${vc} 個音的力度`);
  if (d.added.size) changed.push(`多了 ${d.added.size} 個音`);
  if (d.removed) changed.push(`少了 ${d.removed} 個音`);
  if (parent.lengthTicks !== cand.lengthTicks) changed.push(`長度 ${(parent.lengthTicks / 3840).toFixed(2).replace(/\.?0+$/, '')} → ${(cand.lengthTicks / 3840).toFixed(2).replace(/\.?0+$/, '')} 小節`);
  if (!d.rhythm && !oc && !d.added.size && !d.removed) kept.push('節奏（每個起音）完全一樣');
  if (!pc && !d.added.size && !d.removed) kept.push('音高順序完全一樣');
  const ps = sorted(parent);
  const head = ps.slice(0, Math.min(3, ps.length));
  if (head.length && head.every((n) => !d.changed.has(n.id) && cand.notes.some((c) => c.id === n.id))) kept.push(`開頭的動機（前 ${head.length} 個音）沒動`);
  const lastP = ps[ps.length - 1];
  if (lastP && !d.changed.has(lastP.id) && cand.notes.some((c) => c.id === lastP.id)) kept.push('最後一個音沒動');
  if (parent.lengthTicks === cand.lengthTicks) kept.push('長度一樣');
  return { changed, kept: [...kept, ...extraKept], span: d.span, changedIds: [...d.changed, ...d.added] };
}

const budgetOf = (amp: Amplitude, count: number) => Math.max(1, Math.ceil(count * (amp === 'sister' ? 0.25 : amp === 'cousin' ? 0.5 : 1)));

/**
 * vary(parent, …) → a batch of 4–8 candidates (default 6). Different directions in one
 * batch when several are asked for; one direction → different tactics / seeds of it.
 * Candidates breaking a lock are dropped; directions with nothing to offer are listed
 * in `skipped` with the reason. Bounded work: ≤ 8 attempts per slot.
 */
export function vary(req: VaryRequest): Batch {
  const count = Math.max(1, Math.min(8, req.count ?? 6));
  const batch: Batch = { id: nid(), parentIds: [req.parentId], kind: 'evolve', candidates: [], skipped: [], locks: describeLocks(req.locks), seed: req.seed, createdAt: Date.now() };
  const parentSorted = sorted(req.parent);
  const free = freedomOf(req.locks);
  const prot = protectedIds(req.parent, req.locks);
  const mutable = new Set(parentSorted.filter((n) => !prot.has(n.id) && (!req.scope || (n.startTick >= req.scope.a && n.startTick < req.scope.b))).map((n) => n.id));
  if (!parentSorted.length) { batch.skipped.push({ label: '全部', reason: '這顆種子還沒有任何音：先畫幾個音，或從育苗室挑一顆' }); return batch; }
  if (!mutable.size) { batch.skipped.push({ label: '全部', reason: '所有的音都被保護或不在選取範圍裡，沒有可以改的地方' }); return batch; }
  if (!free.pitch && !free.onset && !free.duration && !free.count && !free.velocity) { batch.skipped.push({ label: '全部', reason: '音高、節奏、時值和表情全都鎖住了：解開其中一個才能產生變化' }); return batch; }
  const budget = Math.min(req.maxChanges ?? Infinity, budgetOf(req.amp, mutable.size));
  const dirs = req.directions.length ? req.directions : (['sing', 'dance', 'higher', 'retell', 'suspense', 'mutate'] as Direction[]);
  const seen = new Set<string>([ideaSig(req.parent), exactSig(req.parent)]);
  const failed = new Map<Direction, string>();
  const rng0 = makeRng(req.seed);
  let attempts = 0;
  for (let slot = 0; slot < count && attempts < count * 8; slot++) {
    const live = dirs.filter((d) => !failed.has(d));
    if (!live.length) break;
    const dir = live[slot % live.length];
    let done = false;
    for (let k = 0; k < 8 && !done && attempts < count * 8; k++) {
      attempts++;
      const seed = (rng0.next() * 4294967295) >>> 0;
      const ctx: Ctx = { space: req.space, prefs: req.prefs, free, amp: req.amp, rng: makeRng(seed), mutable, budget, lengthTicks: req.parent.lengthTicks, range: req.locks.range };
      const res = GENERATORS[dir](parentSorted, ctx);
      if ('fail' in res) { if (k >= 2 || /鎖住|保護|太短|已經/.test(res.fail)) { failed.set(dir, res.fail); break; } continue; }
      let mel: Mel | null = { notes: res.notes.map((n) => ({ ...n })), lengthTicks: req.parent.lengthTicks };
      mel = imposeLocks(req.parent, mel, req.locks);
      if (!mel) continue;
      // strong beats of the notes this candidate CHANGED sit on the chord (an intended tension
      // — 更有懸念、意外的突變 — is left alone; locked, protected and untouched notes too)
      if (free.pitch && dir !== 'suspense' && dir !== 'mutate') {
        const before = new Map(req.parent.notes.map((n) => [n.id, n.pitch]));
        const rg = req.locks.range;
        const m0: Mel = mel;
        mel = { ...m0, notes: m0.notes.map((n) => {
          const was = before.get(n.id);
          if ((was !== undefined && (was === n.pitch || !mutable.has(n.id))) || !isStrong(n.startTick, n.durationTicks)) return n;
          const p = req.space.fit(n.pitch, n.startTick, true);
          return p === n.pitch || (rg && (p < rg.low || p > rg.high)) ? n : { ...n, pitch: p };
        }) };
      }
      const v = validateConstraints(req.parent, mel, req.locks);
      if (!v.ok) continue;
      const sig = ideaSig(mel), ex = exactSig(mel);
      if (seen.has(ex) || (seen.has(sig) && dir !== 'power' && dir !== 'quieter')) continue;
      seen.add(sig); seen.add(ex);
      const s = summarize(req.parent, mel);
      batch.candidates.push({
        id: nid(), mel, seed, algorithmVersion: ENGINE_VERSION, lockSpec: req.locks, parentIds: [req.parentId], span: s.span, changedIds: s.changedIds,
        op: { kind: 'evolve', label: directionName(dir), params: { direction: dir, amp: req.amp, tactic: res.tactic, scope: req.scope ?? null } },
        summary: { changed: [res.tactic, ...s.changed], kept: s.kept },
      });
      done = true;
    }
    if (!done && !failed.has(dir)) failed.set(dir, '這次沒有可用變化（試試其他幅度或解開一個鎖）');
    if (!done) slot--; // try the next direction for the same slot
  }
  for (const [d, reason] of failed) batch.skipped.push({ label: directionName(d), reason });
  return batch;
}
