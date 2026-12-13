/**
 * Second melody (B): ways to DEVELOP the main melody A (pure). Each method really changes notes,
 * lengths, order, direction or placement; all of them answer A — B starts near where A stopped
 * and (except the open ones) comes home at the end.
 */
import { makeRng } from '@core/domain/rng';
import { BAR, BEAT, avoidPcs, chordAt, m12 } from './theory';
import { fitStrong, fixCrossings, landing, octaveSmooth, polish, snapScale, stepFrom, tameLeap, type Cadence, type MelodyCtx } from './melody';
import type { GNote } from './types';

export type DevMethod =
  | 'sequence' | 'answer' | 'invert' | 'augment' | 'diminish' | 'fragment' | 'displace' | 'climax' | 'retro'
  | 'enclose' | 'riff' | 'descend' | 'callback';

const strongAt = (t: number, d: number) => { const m = t % BAR; return m === 0 || m === 1920 || d >= 1440 || (m % BEAT === 0 && d >= 720); };

interface Slot { t: number; d: number; v: number }

/** Put an ideal line on the harmony: strong beats on chord tones, weak notes in the scale, leaps recovered, last note lands. */
export function placeLine(slots: Slot[], ideal: number[], ctx: MelodyCtx, cadence: Cadence | null, maxLeap = 9): GNote[] {
  const out: number[] = [];
  slots.forEach((s, i) => {
    let p = ideal[i];
    while (p > ctx.hi + 2) p -= 12;
    while (p < ctx.lo - 2) p += 12;
    const last = out.length ? out[out.length - 1] : null;
    const dir = last === null ? 0 : Math.sign(p - last);
    if (i === slots.length - 1 && cadence) p = landing(ctx, cadence, last ?? p, s.t);
    else if (strongAt(s.t, s.d)) p = fitStrong(ctx, p, s.t, dir);
    else {
      p = snapScale(ctx, p, s.t);
      if (s.d >= 360 && avoidPcs(chordAt(ctx.chords, s.t), ctx.key).includes(m12(p))) p = stepFrom(ctx, p, last !== null && p < last ? -1 : 1, s.t);
    }
    if (out.length >= 2 && i < slots.length - 1) {
      const leap = out[out.length - 1] - out[out.length - 2];
      if (Math.abs(leap) >= 5 && Math.sign(p - out[out.length - 1]) === Math.sign(leap)) {
        p = stepFrom(ctx, out[out.length - 1], -Math.sign(leap), s.t);
        if (strongAt(s.t, s.d)) p = fitStrong(ctx, p, s.t, -Math.sign(leap));
      }
    }
    if (last !== null && Math.abs(p - last) > maxLeap) p = tameLeap(ctx, p, last, maxLeap, s.t, strongAt(s.t, s.d));
    out.push(p);
  });
  const notes = octaveSmooth(polish(slots.map((s, i) => ({ t: s.t, d: s.d, p: out[i], v: s.v })), ctx, cadence ? 1 : 0), ctx, maxLeap);
  const lastN = notes[notes.length - 1];
  if (lastN && cadence) lastN.d = Math.max(lastN.d, Math.min(4 * BAR - lastN.t - 240, 1920));
  return fixCrossings(notes, ctx);
}

/** Notes of one bar (0..3), times relative to the phrase. */
const barOf = (a: GNote[], b: number) => a.filter((n) => Math.floor(n.t / BAR) === b);

/** Shift a line by k scale steps (each note on the ladder at its own time). */
const shiftSteps = (ctx: MelodyCtx, line: GNote[], k: number, dt = 0): GNote[] => line.map((n) => ({ ...n, t: n.t + dt, p: stepFrom(ctx, n.p, k, n.t + dt) }));

/** A cadence bar: an approach by step into the landing (rhythm: two quarters + a held note). */
const CAD_RHYTHMS: number[][][] = [
  [[0, 480, 0.7], [480, 480, 0.68], [960, 960, 0.72], [1920, 1680, 0.76]],
  [[0, 960, 0.72], [960, 960, 0.68], [1920, 1680, 0.76]],
  [[0, 1440, 0.72], [1440, 480, 0.64], [1920, 1680, 0.76]],
];
function cadenceBar(ctx: MelodyCtx, from: number, bar: number, kind: Cadence, rhythm: number[][] = CAD_RHYTHMS[0]): GNote[] {
  const t0 = bar * BAR;
  const target = landing(ctx, kind, from, t0 + rhythm[rhythm.length - 1][0]);
  const n = rhythm.length;
  const line: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const remain = n - 1 - i;
    const dir = Math.sign(target - from) || -1;
    const want = target + (-dir) * remain * 1.6;
    line.push(want);
  }
  line.push(target);
  return rhythm.map(([t, d, v], i) => ({ t: t0 + t, d, v, p: line[i] }));
}

export function develop(a: GNote[], method: DevMethod, ctx: MelodyCtx, seed: number): GNote[] {
  const rng = makeRng(seed ^ 0xdee);
  const cadR = CAD_RHYTHMS[Math.floor(rng.next() * CAD_RHYTHMS.length)];
  if (!a.length) return [];
  const aLast = a[a.length - 1].p;
  const first = a[0].p;
  let slots: Slot[] = [];
  let ideal: number[] = [];
  let cad: Cadence | null = 'full';
  let maxLeap = 7;
  const enclosed: number[] = [];
  const take = (notes: GNote[]) => { slots = notes.map((n) => ({ t: n.t, d: n.d, v: n.v })); ideal = notes.map((n) => n.p); };
  switch (method) {
    case 'sequence': {
      // bars 1–2 of A one scale step up (two when A is low), then a new way home
      const k = first < (ctx.lo + ctx.hi) / 2 ? 2 : 1;
      const head = shiftSteps(ctx, [...barOf(a, 0), ...barOf(a, 1)], k);
      const lastHead = head.length ? head[head.length - 1].p : aLast;
      take([...head, ...shiftSteps(ctx, barOf(a, 2), k - 1), ...cadenceBar(ctx, lastHead, 3, 'full', cadR)]);
      break;
    }
    case 'answer': {
      // parallel period: the same opening, a different second half that lands at home
      const head = [...barOf(a, 0), ...barOf(a, 1)];
      const tailFrom = head.length ? head[head.length - 1].p : aLast;
      const bar3 = barOf(a, 2).map((n, i) => ({ ...n, p: tailFrom + (i + 1) * -1.5 }));
      take([...head, ...bar3, ...cadenceBar(ctx, tailFrom - 3, 3, 'full', cadR)]);
      break;
    }
    case 'invert': {
      // the contour upside down around A's first note, same rhythm
      take(a.map((n) => ({ ...n, p: first - (n.p - first) })));
      break;
    }
    case 'augment': {
      // A's line twice as slow (repeated notes merged so the slow line still moves), over three bars, then home
      const src: GNote[] = [];
      for (const n of a) { const prev = src[src.length - 1]; if (prev && prev.p === n.p) prev.d = n.t + n.d - prev.t; else src.push({ ...n }); }
      const out: GNote[] = [];
      let t = 0;
      for (const n of src) {
        const d = Math.max(960, Math.min(2 * n.d, 1920));
        if (t + d > 3 * BAR) break;
        out.push({ t, d: d - 40, p: n.p, v: n.v });
        t += d;
      }
      const lastP = out.length ? out[out.length - 1].p : aLast;
      take([...out, ...cadenceBar(ctx, lastP, 3, 'full', [[0, 960, 0.7], [960, 2600, 0.74]])]);
      break;
    }
    case 'diminish': {
      // diminution: A's first two bars at double speed fill one bar; said again a step higher;
      // then A's third bar at double speed (half a bar) and a running approach home
      const halve = (ns: GNote[], from: number, at: number) => ns.map((n) => ({ ...n, t: at + Math.round((n.t - from) / 2 / 120) * 120, d: Math.max(200, Math.round(n.d / 2) - 20) }));
      const head = halve(a.filter((n) => n.t < 2 * BAR), 0, 0);
      const again = shiftSteps(ctx, head.map((n) => ({ ...n, t: n.t + BAR })), 1);
      const third = halve(a.filter((n) => n.t >= 2 * BAR && n.t < 3 * BAR), 2 * BAR, 2 * BAR);
      const run = third.length ? third[third.length - 1].p : aLast;
      const fill = [0, 1, 2, 3].map((k) => ({ t: 2 * BAR + 1920 + k * 480, d: 460, p: run + (k % 2 ? -1 : 1) * (k + 1), v: 0.62 }));
      take([...head, ...again, ...third.filter((n) => n.t < 2 * BAR + 1920), ...fill, ...cadenceBar(ctx, run, 3, 'full', CAD_RHYTHMS[1])]);
      maxLeap = 7;
      break;
    }
    case 'fragment': {
      // only the first gesture of A (its first 2–3 notes), said three times, each a step higher
      const g = a.filter((n) => n.t < 2 * BEAT).slice(0, 3);
      const span = g.length ? g[g.length - 1].t + g[g.length - 1].d : BEAT;
      const step = Math.max(span, 2 * BEAT) <= 2 * BEAT ? 2 * BEAT : BAR;
      const out: GNote[] = [];
      for (let k = 0; k < 3; k++) for (const n of g) out.push({ ...n, t: n.t + k * step + (step === 2 * BEAT ? 0 : 0), p: n.p + k * 2 });
      const filled = out.filter((n) => n.t < 3 * BAR);
      const lastP = filled.length ? filled[filled.length - 1].p : aLast;
      take([...filled, ...cadenceBar(ctx, lastP, 3, 'full', cadR)]);
      break;
    }
    case 'displace': {
      // call and response: B waits two beats, then answers A's phrases half a bar later
      const out = a.map((n) => ({ ...n, t: n.t + 2 * BEAT })).filter((n) => n.t < 3 * BAR + BEAT);
      const lastP = out.length ? out[out.length - 1].p : aLast;
      const trimmed = out.filter((n) => n.t < 3 * BAR + 960).map((n) => ({ ...n, d: Math.min(n.d, 3 * BAR + 1920 - n.t - 60) }));
      take([...trimmed.filter((n) => n.t < 3 * BAR + 960), ...cadenceBar(ctx, lastP, 3, 'full', [[1920, 1680, 0.74]])]);
      break;
    }
    case 'climax': {
      // rise to the highest note of the whole song in bar 3 (the one big leap), then come down home
      const r = a.filter((n) => n.t < 2 * BAR).map((n) => ({ ...n }));
      const top = Math.min(ctx.hi + 2, Math.max(...a.map((n) => n.p)) + 4);
      const lead = r.map((n, i) => ({ ...n, p: n.p + Math.round((i / Math.max(1, r.length - 1)) * 3) }));
      const peak: GNote[] = [{ t: 2 * BAR, d: 1400, p: top, v: 0.86 }, { t: 2 * BAR + 1440, d: 440, p: top - 2, v: 0.72 }, { t: 2 * BAR + 1920, d: 900, p: top - 3, v: 0.7 }, { t: 2 * BAR + 2880, d: 900, p: top - 5, v: 0.68 }];
      take([...lead, ...peak, ...cadenceBar(ctx, top - 6, 3, 'full', cadR)]);
      maxLeap = 12;
      break;
    }
    case 'retro': {
      // A's pitches backwards, on A's rhythm (the shape runs the other way)
      const ps = a.map((n) => n.p).reverse();
      take(a.map((n, i) => ({ ...n, p: ps[i] })));
      break;
    }
    case 'enclose': {
      // bebop habit: each bar keeps A's opening, then circles its beat-3 target — a scale step
      // above, a half step below — and lands on it (the chromatic note is put back after placing)
      const out: GNote[] = [];
      for (let b = 0; b < 3; b++) {
        const T = b * BAR + 1920;
        const head = a.filter((n) => n.t >= b * BAR && n.t < T - 480);
        // the target: a chord tone close to where the line already is
        const lastP0 = head.length ? head[head.length - 1].p : out.length ? out[out.length - 1].p : first;
        const nextP = a.find((n) => n.t >= (b + 1) * BAR)?.p;
        const from = nextP === undefined ? lastP0 : Math.round((lastP0 + nextP) / 2);
        const tp = fitStrong(ctx, from, T);
        out.push(...head, { t: T - 480, d: 220, p: tp + 2, v: 0.6 }, { t: T - 240, d: 220, p: tp - 1, v: 0.58 }, { t: T, d: 1800, p: tp, v: 0.74 });
        enclosed.push(T);
      }
      const lastP = out[out.length - 1].p;
      take([...out, ...cadenceBar(ctx, lastP, 3, 'full', CAD_RHYTHMS[2])]);
      maxLeap = 9;
      break;
    }
    case 'riff': {
      // the first bar of A as a riff, three times the same, then an octave-jump hook into home
      const r = barOf(a, 0);
      const out: GNote[] = [];
      for (let k = 0; k < 3; k++) for (const n of r) out.push({ ...n, t: n.t + k * BAR });
      const lastP = out.length ? out[out.length - 1].p : aLast;
      take([...out, ...cadenceBar(ctx, lastP + 7, 3, 'full', [[0, 460, 0.8], [480, 460, 0.76], [960, 2800, 0.8]])]);
      maxLeap = 12;
      break;
    }
    case 'descend': {
      // a falling sequence: A's opening gesture repeated a step lower each bar, landing low at home
      const g = barOf(a, 0);
      const out: GNote[] = [];
      for (let k = 0; k < 3; k++) for (const n of g) out.push({ ...n, t: n.t + k * BAR, p: n.p - k * 2 + 2 });
      const lastP = out.length ? out[out.length - 1].p : aLast;
      take([...out, ...cadenceBar(ctx, lastP - 2, 3, 'full', cadR)]);
      break;
    }
    case 'callback': {
      // a new middle (long notes, a different register), then A's last bar comes back to finish
      const mid: GNote[] = [
        { t: 0, d: 1400, p: first + 5, v: 0.72 }, { t: 1440, d: 440, p: first + 4, v: 0.62 }, { t: 1920, d: 1880, p: first + 7, v: 0.74 },
        { t: BAR, d: 900, p: first + 5, v: 0.68 }, { t: BAR + 960, d: 900, p: first + 3, v: 0.64 }, { t: BAR + 1920, d: 1800, p: first + 2, v: 0.7 },
      ];
      const back = barOf(a, 0).map((n) => ({ ...n, t: n.t + 2 * BAR }));
      const lastP = back.length ? back[back.length - 1].p : aLast;
      take([...mid, ...back, ...cadenceBar(ctx, lastP, 3, 'full', cadR)]);
      break;
    }
  }
  // register: the octave that keeps the whole line inside the lead's range, then starts nearest A's last note
  if (ideal.length) {
    let best = 0, bestCost = Infinity;
    for (const k of [-24, -12, 0, 12, 24]) {
      let cost = 0;
      for (const p of ideal) cost += Math.max(0, p + k - ctx.hi) * 3 + Math.max(0, ctx.lo - (p + k)) * 3;
      cost += Math.max(0, Math.abs(ideal[0] + k - aLast) - 5);
      if (cost < bestCost) { bestCost = cost; best = k; }
    }
    ideal = ideal.map((p) => p + best);
  }
  // keep strictly inside the phrase, ordered, non-overlapping
  const pairs = slots.map((s, i) => ({ s, p: ideal[i] })).filter((x) => x.s.t >= 0 && x.s.t < 4 * BAR).sort((x, y) => x.s.t - y.s.t);
  const clean: typeof pairs = [];
  for (const x of pairs) {
    const prev = clean[clean.length - 1];
    if (prev && x.s.t < prev.s.t + 120) continue;
    if (prev && prev.s.t + prev.s.d > x.s.t) prev.s = { ...prev.s, d: Math.max(100, x.s.t - prev.s.t - 20) };
    clean.push({ s: { ...x.s, d: Math.min(x.s.d, 4 * BAR - x.s.t - 60) }, p: x.p });
  }
  void cad;
  const placed = placeLine(clean.map((x) => x.s), clean.map((x) => x.p), ctx, cad, maxLeap);
  // enclosures: the note just before each target is a half step below the PLACED target
  for (const T of enclosed) {
    const tgt = placed.find((n) => n.t === T);
    const below = placed.find((n) => n.t === T - 240);
    const above = placed.find((n) => n.t === T - 480);
    if (!tgt || !below || !above) continue;
    // the circle sits in the register of the line around it
    const i0 = placed.indexOf(above);
    const prevP = placed[i0 - 1]?.p ?? tgt.p;
    for (const k of [-12, 12]) {
      const q = tgt.p + k;
      if (q >= ctx.lo - 2 && q <= ctx.hi && Math.abs(q - prevP) < Math.abs(tgt.p - prevP)) tgt.p = q;
    }
    below.p = tgt.p - 1;
    above.p = stepFrom(ctx, tgt.p, 1, T - 480);
  }
  return enclosed.length ? octaveSmooth(placed, ctx, 9) : placed;
}

/** C: a sparse, slower version of A for quiet sections — A's structural notes, each held two beats. */
export function sparse(a: GNote[], ctx: MelodyCtx): GNote[] {
  const pick: GNote[] = [];
  for (let half = 0; half < 8; half++) {
    const t0 = half * 2 * BEAT;
    const inHalf = a.filter((n) => n.t >= t0 && n.t < t0 + 2 * BEAT);
    if (!inHalf.length) continue;
    const longest = inHalf.reduce((x, y) => (y.d > x.d ? y : x));
    pick.push({ t: t0, d: 2 * BEAT - 60, p: longest.p, v: 0.62 });
  }
  if (!pick.length) return [];
  // leave a breath every second bar
  const thinned = pick.filter((_n, i) => !(i % 4 === 3 && i < pick.length - 1));
  return placeLine(thinned.map((n) => ({ t: n.t, d: n.d, v: n.v })), thinned.map((n) => n.p), ctx, 'full');
}

export const pcOf = m12;
export const chordAtTick = chordAt;
