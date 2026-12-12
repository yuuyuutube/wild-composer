/**
 * Melody → plant (§13). Every visible part comes from the notes; nothing decorative
 * pretends to be data:
 *  · the stem grows from the soil upward through time; its sideways lean IS the
 *    sounding pitch (glides bend it, a leap kinks it);
 *  · a rest is a bare, thinner piece of stem (no leaves);
 *  · one leaf per note at its onset: length = duration, width / opacity = velocity,
 *    side = the direction the melody moved into it (up → right, down → left,
 *    same note → alternates), steeper for bigger intervals;
 *  · a leap of a fourth or more grows a small spur;
 *  · a motif that comes back gets the same bud mark each time;
 *  · the last note is the flower: size from its length, petals from how many
 *    different pitch classes the line uses, colour from where it ends against home;
 *  · roots: one per octave the line spans; their spread is the range.
 * The only non-musical input is a tiny jitter seeded by the revision id (so twins
 * from different branches are still told apart), never larger than 2 px.
 */
import { makeRng } from '@core/domain/rng';
import { effRange, noteEnd, sorted } from './mel';
import type { Mel, Note } from './types';

export interface Leaf { noteId: string; x: number; y: number; angle: number; len: number; width: number; opacity: number; side: 1 | -1; pitch: number }
export interface Spur { x: number; y: number; dir: 1 | -1; size: number }
export interface Bud { x: number; y: number; glyph: number; noteId: string }
export interface Flower { x: number; y: number; r: number; petals: number; hue: number; open: number; noteId: string }
export interface StemPiece { d: string; width: number; rest: boolean; /** smoothed centre line, base → tip */ pts: Array<[number, number]> }
export interface Plant {
  width: number;
  height: number;
  ground: number;
  stem: StemPiece[];
  leaves: Leaf[];
  spurs: Spur[];
  buds: Bud[];
  flower: Flower | null;
  roots: string[];
  /** x of the stem at a tick (for highlighting a range on the plant). */
  yAt(tick: number): number;
  /** Plain words for screen readers. */
  alt: string;
}

const r1 = (v: number) => Math.round(v * 10) / 10;

/** Pitch heard at a tick inside a note (curve held after its last point). */
export function soundingPitch(n: Note, tick: number): number {
  const c = n.pitchCurve;
  if (!c || !c.length) return n.pitch;
  const off = tick - n.startTick;
  let prev = c[0];
  for (const p of c) {
    if (p.tickOffset > off) {
      const span = p.tickOffset - prev.tickOffset;
      const f = span > 0 ? (off - prev.tickOffset) / span : 0;
      return n.pitch + prev.semitones + (p.semitones - prev.semitones) * Math.max(0, Math.min(1, f));
    }
    prev = p;
  }
  return n.pitch + prev.semitones;
}

/** Recurring 3-note shapes (same intervals and the same inter-onset times) → glyph per note that starts one. */
export function motifs(notes: Note[]): Map<string, number> {
  const key = (i: number) => `${notes[i + 1].pitch - notes[i].pitch},${notes[i + 2].pitch - notes[i + 1].pitch}|${notes[i + 1].startTick - notes[i].startTick},${notes[i + 2].startTick - notes[i + 1].startTick}`;
  const at = new Map<string, number[]>();
  for (let i = 0; i + 2 < notes.length; i++) { const k = key(i); at.set(k, [...(at.get(k) ?? []), i]); }
  const out = new Map<string, number>();
  let glyph = 0;
  for (const [, idx] of at) {
    // non-overlapping occurrences only
    const used: number[] = [];
    for (const i of idx) if (!used.length || i >= used[used.length - 1] + 3) used.push(i);
    if (used.length < 2) continue;
    for (const i of used) if (!out.has(notes[i].id)) out.set(notes[i].id, glyph);
    glyph++;
  }
  return out;
}

export function growPlant(mel: Mel, o: { width?: number; height?: number; seedKey?: string; home?: number } = {}): Plant {
  const W = o.width ?? 160, H = o.height ?? 240;
  const ground = r1(H * 0.885);
  const top = r1(H * 0.15);
  const L = Math.max(1, mel.lengthTicks);
  const ns = sorted(mel).filter((n) => n.startTick < L);
  const yAt = (t: number) => r1(ground - (Math.max(0, Math.min(L, t)) / L) * (ground - top));
  let low = 127, high = 0;
  for (const n of ns) { const [a, b] = effRange(n); low = Math.min(low, a); high = Math.max(high, b); }
  if (!ns.length) { low = 60; high = 72; }
  const center = (low + high) / 2;
  const span = Math.max(12, high - low);
  const kx = (W * 0.27) / (span / 2);
  const cx = W / 2;
  const xOf = (p: number) => r1(cx + (p - center) * kx);
  const rng = makeRng(hash(o.seedKey ?? 'plant'));
  const jit = () => (rng.next() - 0.5) * 2; // ±1 px
  const sc = Math.min(1.25, Math.max(0.45, Math.min(W / 160, H / 240)));

  // stem: sample every 60 ticks; the topmost sounding note wins where notes overlap.
  // The line is then eased (a short gaussian) so a step in pitch reads as a bend in the stem, not a stair.
  const STEP = 60;
  const stem: StemPiece[] = [];
  const endT = ns.length ? Math.min(L, Math.max(...ns.map(noteEnd))) : L; // no bare stem above the flower
  const raw: Array<{ t: number; x: number; rest: boolean; vel: number }> = [];
  let x = ns.length ? xOf(ns[0].pitch) : cx;
  for (let t = 0; t <= endT; t += STEP) {
    const on = ns.filter((n) => n.startTick <= t && noteEnd(n) > t);
    const top1 = on.reduce<Note | null>((a, n) => (!a || n.pitch > a.pitch ? n : a), null);
    if (top1) x = xOf(soundingPitch(top1, t));
    raw.push({ t, x, rest: !top1, vel: top1?.velocity ?? 0 });
  }
  if (raw[raw.length - 1].t < endT) raw.push({ ...raw[raw.length - 1], t: endT });
  const SIG = 5; // samples (300 ticks)
  const sm = raw.map((_, i) => {
    let sw = 0, sx = 0;
    for (let k = -3 * SIG; k <= 3 * SIG; k++) {
      const j = Math.max(0, Math.min(raw.length - 1, i + k));
      const w = Math.exp(-(k * k) / (2 * SIG * SIG));
      sw += w; sx += raw[j].x * w;
    }
    return sx / sw;
  });
  const stemX = (t: number) => sm[Math.max(0, Math.min(sm.length - 1, Math.round(t / STEP)))];
  type Run = { pts: string[]; rest: boolean; vel: number };
  let cur = null as Run | null;
  const flush = () => { if (cur && cur.pts.length > 1) stem.push({ d: smooth(cur.pts), width: cur.rest ? 1.2 : r1(1.6 + cur.vel * 2.2), rest: cur.rest, pts: centre(cur.pts) }); };
  raw.forEach((r, i) => {
    const pt = `${r1(sm[i])},${yAt(r.t)}`;
    if (!cur || cur.rest !== r.rest) {
      const last: string | undefined = cur ? cur.pts[cur.pts.length - 1] : undefined;
      flush();
      cur = { pts: last ? [last, pt] : [`${r1(sm[0])},${ground}`, pt], rest: r.rest, vel: r.vel };
    } else {
      cur.pts.push(pt);
      cur.vel = Math.max(cur.vel, r.vel);
    }
  });
  flush();

  const leaves: Leaf[] = [];
  const spurs: Spur[] = [];
  let alt: 1 | -1 = 1;
  ns.forEach((n, i) => {
    const prev = ns[i - 1];
    const iv = prev ? n.pitch - prev.pitch : 0;
    const side: 1 | -1 = iv > 0.5 ? 1 : iv < -0.5 ? -1 : (alt = (alt === 1 ? -1 : 1));
    const y = yAt(n.startTick);
    const lx = stemX(n.startTick);
    const steep = Math.min(1, Math.abs(iv) / 12);
    leaves.push({
      noteId: n.id, x: r1(lx + jit()), y, side, pitch: n.pitch,
      angle: r1(side * (70 - steep * 45) + jit() * 2),
      len: r1((8 + Math.sqrt(n.durationTicks / 240) * 8.5) * sc),
      // a leaf keeps a botanical proportion (about 1 : 2.6–3.6); a louder note is a broader leaf
      width: r1((8 + Math.sqrt(n.durationTicks / 240) * 8.5) * sc * (0.28 + n.velocity * 0.1)),
      opacity: Math.round((0.35 + n.velocity * 0.65) * 100) / 100,
    });
    if (prev && Math.abs(iv) >= 5) spurs.push({ x: r1(lx), y, dir: iv > 0 ? 1 : -1, size: r1(3 + Math.min(12, Math.abs(iv)) * 0.6) });
  });

  const mm = motifs(ns);
  const buds: Bud[] = ns.filter((n) => mm.has(n.id)).map((n) => ({ x: stemX(n.startTick), y: yAt(n.startTick), glyph: mm.get(n.id)!, noteId: n.id }));

  let flower: Flower | null = null;
  if (ns.length) {
    const last = ns.reduce((a, n) => (noteEnd(n) > noteEnd(a) || (noteEnd(n) === noteEnd(a) && n.startTick > a.startTick) ? n : a), ns[0]);
    const pcs = new Set(ns.map((n) => ((Math.round(n.pitch) % 12) + 12) % 12)).size;
    const home = o.home ?? 0;
    const rel = ((((Math.round(last.pitch) - home) % 12) + 12) % 12);
    // home → warm gold, the fifth → green, anything else → cooler (an ending that still asks)
    const hue = rel === 0 ? 42 : rel === 7 ? 120 : rel === 4 || rel === 3 ? 80 : 200 + rel * 8;
    flower = { x: r1(stemX(noteEnd(last))), y: yAt(noteEnd(last)), r: r1(5 + Math.sqrt(last.durationTicks / 240) * 3.2), petals: Math.max(3, Math.min(9, pcs)), hue, open: Math.round(last.velocity * 100) / 100, noteId: last.id };
  }

  // roots: a fan of fine rootlets under the base, one pair per octave the line spans (plus the tap root)
  const octaves = Math.max(1, Math.ceil((high - low + 0.01) / 12));
  const roots: string[] = [];
  const bx = sm[0];
  const n = octaves * 2 + 1;
  for (let k = 0; k < n; k++) {
    const f = n === 1 ? 0 : (k / (n - 1)) * 2 - 1; // -1 … 1
    const reach = H * (0.045 + (1 - Math.abs(f)) * 0.025);
    const ex = bx + f * W * (0.05 + Math.min(1, span / 24) * 0.05);
    const ey = ground + reach;
    roots.push(`M${r1(bx)},${ground} C${r1(bx + f * 2)},${r1(ground + reach * 0.4)} ${r1(ex - f * 3)},${r1(ey - reach * 0.3)} ${r1(ex)},${r1(ey)}`);
  }

  const altText = ns.length
    ? `一株 ${ns.length} 片葉子的植物，從 ${pname(low)} 到 ${pname(high)}，${spurs.length ? `${spurs.length} 個大跳的分枝，` : ''}${buds.length ? `${new Set(buds.map((b) => b.glyph)).size} 種重複出現的芽，` : ''}頂端開著一朵 ${flower!.petals} 瓣的花`
    : '還沒有長出葉子的幼苗';
  return { width: W, height: H, ground, stem, leaves, spurs, buds, flower, roots, yAt, alt: altText };
}

/** The stem's centre line as smooth samples (corner-cutting), for a tapered, brush-like stem. */
function centre(pts: string[]): Array<[number, number]> {
  let P = corners(pts);
  for (let k = 0; k < 3 && P.length > 2; k++) {
    const Q: Array<[number, number]> = [P[0]];
    for (let i = 0; i < P.length - 1; i++) {
      const [a, b] = [P[i], P[i + 1]];
      Q.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    Q.push(P[P.length - 1]);
    P = Q;
  }
  return P.map(([x, y]) => [r1(x), r1(y)]);
}

/** A step line through the sample points, eased at each change (midpoint quadratic smoothing): a vine, not stairs. */
/** Drop points in the middle of straight runs so a curve bends only where the pitch moves. */
function corners(pts: string[]): Array<[number, number]> {
  const P = pts.map((t) => t.split(',').map(Number) as [number, number]);
  const K: Array<[number, number]> = [P[0]];
  for (let i = 1; i < P.length - 1; i++) {
    const [a, b, c] = [K[K.length - 1], P[i], P[i + 1]];
    if (Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) > 0.01) K.push(b);
  }
  K.push(P[P.length - 1]);
  return K;
}

function smooth(pts: string[]): string {
  const K = corners(pts);
  if (K.length < 3) return 'M' + K.map((p) => p.join(',')).join(' L');
  let d = `M${K[0].join(',')}`;
  for (let i = 1; i < K.length - 1; i++) {
    const m: [number, number] = [r1((K[i][0] + K[i + 1][0]) / 2), r1((K[i][1] + K[i + 1][1]) / 2)];
    d += ` Q${K[i].join(',')} ${m.join(',')}`;
  }
  return d + ` L${K[K.length - 1].join(',')}`;
}

const NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
export const pname = (p: number) => `${NAMES[((Math.round(p) % 12) + 12) % 12]}${Math.floor(Math.round(p) / 12) - 1}`;

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
