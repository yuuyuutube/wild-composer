/** The two melodies in the sky: a kite whose long tail keeps the heron's line, and birds that fly along the frog's. */
import { clamp, ease, lerp, rnd, stroke, type P } from './ink';
import { KITE } from './fest-crowd';
import { blob, mix, type Air, type Lay, type Light } from './fest-air';
import { MAST } from './fest-stand';
type G = CanvasRenderingContext2D;
/** The strip of sky the melodies may use. */
const band = (L: Lay): { hi: number; lo: number } => { const lo = Math.max(-352, L.vt + 74); return { hi: Math.max(L.vt + 26, lo - 104), lo }; };
export function kite(g: G, L: Lay, c: Light, a: Air, on: number, hold: number): void {
  if (on <= 0.01) return;
  const { hi, lo } = band(L), up = a.still ? 1 : ease(on), x0 = L.narrow ? L.l + 42 : Math.max(-392, L.l + 60), len = (L.narrow ? 0.44 : 0.62) * Math.min(620, L.r - x0), y = (d: number) => { const w = 0.07 + d * 0.05; return lerp(lo, hi, (a.melody('heron', d) * 2 + a.melody('heron', Math.max(0, d - w)) + a.melody('heron', d + w) + a.melody('heron', d + w * 1.9) * 0.7 + a.melody('heron', Math.max(0, d - w * 1.9)) * 0.7) / 5.4); };
  const hand: P = L.l < -400 ? [KITE[0] + 15, KITE[1] - 82] : [L.l - 40, -120];
  const kx = lerp(hand[0], x0, up) - a.heron * 5, ky = lerp(hand[1], y(0), up) + a.breeze(0.2) * 3;
  stroke(g, [hand, [lerp(hand[0], kx, 0.5) - 14, lerp(hand[1], ky, 0.5) + 16], [kx, ky + 8]], c.under, 1.1);
  // The tail: newest note at the kite, older ones further down the wind.
  const n = 30, up_: P[] = [], dn: P[] = [], mid: P[] = [];
  for (let i = 0; i <= n; i++) { const u = i / n, d = u * 2.6, wx = kx + 12 + u * len * up, wy = lerp(ky, lerp(ky + 40 * u, y(d), up), Math.min(1, u * 5)) + a.breeze(u * 5 + 1) * 5 * u, w = (5.4 + 2.6 * Math.sin(u * 13 + 0.6)) * (1 - u * 0.72) * (0.85 + 0.25 * hold); mid.push([wx, wy]); up_.push([wx, wy - w]); dn.unshift([wx, wy + w]); }
  blob(g, [...up_, ...dn], c.cloth2, 0.95); stroke(g, mid.slice(1, 27).map(([x, yy], i) => [x, yy + 1.6 + (i % 3) * 0.4] as P), c.cloth, 1.6);
  const s = 25 * (1 + 0.07 * a.heron), tilt = (a.melody('heron', 0) - a.melody('heron', 0.14)) * -0.7 - 0.5;
  g.save(); g.translate(kx, ky); g.rotate(tilt);
  blob(g, [[2, -s * 1.25], [s * 0.86, -s * 0.2], [3, s * 1.18], [-s * 0.8, -s * 0.12]], c.cloth, 0.22); blob(g, [[2, -s * 1.25], [s * 0.86, -s * 0.2], [1, -s * 0.12]], c.cloth2, 0.15); blob(g, [[1, -s * 0.12], [3, s * 1.18], [-s * 0.8, -s * 0.12]], c.sun2, 0.15);
  stroke(g, [[2, -s * 1.2], [1, 0], [3, s * 1.12]], c.under, 1.3); stroke(g, [[-s * 0.76, -s * 0.13], [0, -s * 0.24], [s * 0.82, -s * 0.2]], c.under, 1.3); g.restore();
}
function bird(g: G, x: number, y: number, s: number, flap: number, fly: number, i: number, fill: string): void {
  g.save(); g.translate(x, y); g.scale(s, s); g.rotate(fly * -0.06);
  if (fly < 0.35) { blob(g, [[-0.62, -0.72], [-0.4, -0.98], [-0.1, -0.9], [0.2, -0.55], [0.72, -0.1], [0.32, -0.12], [0, 0], [-0.32, -0.16], [-0.45, -0.52]], fill, 0.9); g.restore(); return; }
  blob(g, [[-0.95, -0.02], [-0.62, -0.2], [-0.2, -0.19], [0.35, -0.08], [0.98, -0.16], [0.74, 0.06], [0.3, 0.17], [-0.3, 0.17], [-0.66, 0.08]], fill, 0.9);
  const w = lerp(0.55, -1.0, flap); blob(g, [[-0.32, -0.08], [-0.12, w * 0.62], [0.42 + rnd(i, 2) * 0.2, w * 1.12], [0.3, w * 0.4], [0.28, 0]], fill, 0.7); blob(g, [[-0.16, -0.06], [0.2, w * 0.45], [0.86, w * 0.74], [0.5, w * 0.24], [0.26, 0.04]], fill, 0.7);
  g.restore();
}
export function birds(g: G, L: Lay, c: Light, a: Air, on: number, beat: number | null): void {
  const { hi, lo } = band(L), x0 = L.narrow ? 76 : Math.min(262, L.r * 0.5), x1 = Math.min(L.r - 28, 590), n = L.narrow ? 6 : clamp(Math.round((x1 - x0) / 34) + 1, 5, 9);
  for (let i = n - 1; i >= 0; i--) {
    const u = (i + (i ? (rnd(i, 401) - 0.5) * 0.4 : 0)) / (n - 1), take = a.still ? (on > 0.5 ? 1 : 0) : ease(clamp(on * 1.7 - (i / n) * 0.7)), s = (L.narrow ? 10 : 11.5) * lerp(0.82, 1.24, rnd(i, 402)) * (i ? 1 : 1.2);
    // Before the frog arrives they sit along the lamp string.
    const t = 0.16 + (i / n) * 0.72, sit: P = L.narrow ? [lerp(60, 250, i / n), -326] : [lerp(MAST.r[0], 300, t), lerp(MAST.r[1], -281, t) + 44 * 2 * t * (1 - t)];
    const px = lerp(x0, x1, u) + a.breeze(i * 1.3) * 3 - (i ? 0 : a.frog * 6), py = lerp(lo, hi, a.melody('frog', u * 1.9)) + (rnd(i, 403) - 0.5) * 9;
    if (L.narrow && take <= 0) continue;
    const slow = a.still ? 0.6 : 0.5 + 0.5 * Math.sin((beat ?? a.t * 1.1) * Math.PI - i * 0.75), y = lerp(sit[1], py, take) - Math.sin(take * Math.PI) * 14;
    bird(g, lerp(sit[0], px, take), y, s, slow, take, i, mix(c.box, c.sky, 0.12));
  }
}
