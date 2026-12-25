/** The bass line as one piece of yarn: every note a thick stretch, every rest a real gap. Pure geometry. */
import type { Note } from '@kit/types';

export interface Strand { x: number[]; y: number[]; /** Thickness. */ w: number[]; /** Distance along the yarn. */ s: number[] }
export interface Bit { note: Note; strand: number; /** First and last point of the note itself, without the way into it. */ i0: number; i1: number; w: number; /** Joined to the note before / after. */ from: boolean; to: boolean }
export interface Yarn { strands: Strand[]; bits: Bit[] }
export interface Loom2D { X: (t: number) => number; Y: (p: number, t: number) => number; row: number; /** Overall thickness, 1 = desktop. */ size: number; /** Ticks per second, for the glides that last a fixed time. */ tps: number }

/** Loud and low is heavy. */
export const thick = (n: Note, size: number) => size * (5.4 + 16 * n.v) * Math.min(1.18, Math.max(0.82, 1 + (40 - n.p) * 0.011)) * (n.art === 'accent' ? 1.08 : 1);
export const loose = (n: Note) => n.art === 'ghost' || n.art === 'mute';
/** Does the sound run on into the next note? The small let-go of ordinary playing counts as joined; a short note or a rest does not. */
export const joined = (a: Note, b: Note) => { const gap = b.t - (a.t + a.d); return a.art !== 'staccato' && (gap < 24 || gap <= Math.min(340, Math.max(46, a.d * 0.1))); };
/** Semitones away from the written pitch, `at` ticks into the note: the same bends the player makes. */
export function bendAt(n: Note, at: number, tps: number, linked: boolean): number {
  let k = 0; const c = n.c;
  if (c?.length) { let i = 0; while (i + 1 < c.length && c[i + 1][0] <= at) i++; const a = c[i], b = c[i + 1]; k = at <= a[0] || !b ? a[1] : a[1] + ((b[1] - a[1]) * (at - a[0])) / Math.max(1, b[0] - a[0]); }
  else if (n.art === 'slide' && !linked) { const g = Math.min(0.11 * tps, n.d * 0.45); if (at < g) k = -2 * (1 - at / g); }
  if (n.art === 'fall') { const g = Math.min(n.d * 0.45, 0.35 * tps), a = n.d - g; if (at > a) k -= 5 * ((at - a) / g) ** 1.6; }
  return k;
}
/** How long it is really heard: a short note is let go early however long it is written. */
export const heard = (n: Note, tps: number) => (n.art === 'staccato' ? Math.max(90, Math.min(n.d * 0.5, 0.24 * tps)) : n.d);
export function yarnOf(line: Note[], o: Loom2D): Yarn {
  const strands: Strand[] = [], bits: Bit[] = []; let s: Strand | null = null;
  const put = (x: number, y: number, w: number) => { const k = s!.x.length; s!.s.push(k ? s!.s[k - 1] + Math.hypot(x - s!.x[k - 1], y - s!.y[k - 1]) : 0); s!.x.push(x); s!.y.push(y); s!.w.push(w); };
  const ns = [...line].sort((a, b) => a.t - b.t || a.p - b.p);
  ns.forEach((n, i) => {
    const prev = ns[i - 1], next = ns[i + 1], from = !!prev && !!s && joined(prev, n), to = !!next && joined(n, next), xa = o.X(n.t), /* one string: a note never sounds past the next one */ xe = Math.max(xa + 3, o.X(next ? Math.min(n.t + heard(n, o.tps), Math.max(n.t + 30, next.t)) : n.t + heard(n, o.tps))), w = loose(n) ? Math.min(1.6, thick(n, o.size)) : thick(n, o.size), len = xe - xa, slid = from && n.art === 'slide';
    // a glide comes in on a straight slant and arrives as late as it sounds
    const late = slid ? Math.min(0.11 * o.tps, n.d * 0.45) : 0, x0 = slid ? o.X(n.t + late) : xa;
    if (!from) { s = { x: [], y: [], w: [], s: [] }; strands.push(s); }
    else {
      const k = s!.x.length - 1, x1 = s!.x[k], y1 = s!.y[k], w1 = s!.w[k], y2 = o.Y(n.p, n.t + late), dx = x0 - x1, dy = Math.abs(y2 - y1), m = Math.max(3, Math.min(16, Math.round(Math.hypot(dx, dy) / 4))), h = slid ? 0 : Math.min(26, Math.max(1, dx * 0.62)), legato = prev.art === 'legato' || n.art === 'legato', neck = loose(n) || loose(prev) ? 1.3 : legato ? Math.min(w, w1) * 0.62 : Math.max(1.5, Math.min(w, thick(prev, o.size)) * (slid ? 0.42 : 0.26));
      for (let q = 1; q < m; q++) { const u = q / m, v = 1 - u, bx = v * v * v * x1 + 3 * v * v * u * (x1 + h) + 3 * v * u * u * (x0 - h) + u * u * u * x0, by = slid ? y1 + (y2 - y1) * u : y1 + (y2 - y1) * u * u * (3 - 2 * u); put(bx, by, neck + (w1 - neck) * Math.max(0, 1 - u * 3) + (w * (legato ? 0.8 : 0.5) - neck) * Math.max(0, u * 3 - 2)); }
    }
    const i0 = s!.x.length, gone = to ? Math.min(len * 0.4, 4 + Math.abs(o.Y(next.p, next.t) - o.Y(n.p, n.t)) * 0.2) : 0, end = xe - gone, step = Math.max(2.2, Math.min(5, len / 14)), count = Math.max(3, Math.ceil((end - x0) / step)), sag = n.d >= 1700 && !n.c ? Math.min(o.row * 0.5, 1.5 + (n.d / 960) * 1.1) : 0, soft = from && (prev.art === 'legato' || n.art === 'legato'), on = to && (n.art === 'legato' || next.art === 'legato'), knot = n.art === 'staccato';
    for (let q = 0; q <= count; q++) {
      const u = q / count, x = x0 + (end - x0) * u, at = Math.min(n.d, ((x - xa) / len) * n.d), y = o.Y(n.p + bendAt(n, at, o.tps, from), n.t) + sag * 4 * u * (1 - u), px = x - x0, left = end - x;
      // slub yarn: fat where it is struck, thinning while it rings, pinched where the next one starts
      let k = 1 - 0.24 * u; if (knot) k = 0.62 + 0.62 * Math.max(0, Math.sin(Math.PI * Math.min(1, u * 1.2 - 0.06))) ** 1.5; if (!soft) k *= Math.min(1, (from ? 0.6 : 0.84) + px / 7); if (to ? !on || gone > 9 : true) k *= Math.min(1, (to ? 0.4 : 0.86) + left / (w * 0.7));
      if (n.art === 'fall') k *= 1 - 0.55 * Math.min(1, Math.max(0, 1 - (n.d - at) / Math.min(n.d * 0.45, 0.35 * o.tps)));
      put(x, y, Math.max(loose(n) ? 1.2 : 1.6, w * k));
    }
    bits.push({ note: n, strand: strands.length - 1, i0, i1: s!.x.length - 1, w, from, to });
  });
  return { strands, bits };
}
/** The yarn at a given x: height and thickness. Null where there is none. */
export function onYarn(s: Strand, x: number): { y: number; w: number; steep: number } | null {
  let a = 0, b = s.x.length - 1; if (x < s.x[0] || x > s.x[b]) return null;
  while (b - a > 1) { const m = (a + b) >> 1; if (s.x[m] <= x) a = m; else b = m; }
  const d = s.x[b] - s.x[a], u = d > 0 ? (x - s.x[a]) / d : 0; return { y: s.y[a] + (s.y[b] - s.y[a]) * u, w: s.w[a] + (s.w[b] - s.w[a]) * u, steep: Math.abs(s.y[b] - s.y[a]) / Math.max(0.1, Math.abs(d)) };
}
/** Where the shuttle is: on the yarn while it sounds, in a low arc over a rest. */
export function rideAt(y: Yarn, x: number): { y: number; w: number; air: number } | null {
  let l: Strand | null = null, r: Strand | null = null;
  for (const s of y.strands) { const p = onYarn(s, x); if (p) return { y: p.y, w: p.w, air: 0 }; if (s.x[s.x.length - 1] < x) l = s; else if (!r && s.x[0] > x) r = s; }
  if (!l && !r) return null; const a = l ? [l.x[l.x.length - 1], l.y[l.y.length - 1]] : [r!.x[0] - 60, r!.y[0]], b = r ? [r.x[0], r.y[0]] : [a[0] + 60, a[1]], u = Math.min(1, Math.max(0, (x - a[0]) / Math.max(1, b[0] - a[0]))), e = u * u * (3 - 2 * u);
  return { y: a[1] + (b[1] - a[1]) * e, w: 0, air: Math.sin(Math.PI * u) };
}
