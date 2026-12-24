/**
 * How a melody becomes a vine. Every line here comes from a note:
 * where a leaf starts = when the note starts, how high = pitch, how long = length, how full = loudness,
 * how it bends = the slide; silence is a bare tendril; the loudest notes flower; low notes are roots.
 * Small irregularities come from the note's own time and pitch, so the same melody always grows the same plant.
 */
import { curveAt } from '@core/domain/music';
import { BEAT, end, type Leaf, type Phrase } from '../music/model';

export interface Box { x: (t: number) => number; y: (p: number) => number; /** Height of one semitone. */ row: number }
export interface LeafArt { id: string; body: string; shade: string; rib: string; veins: string; x: number; y: number; ex: number; ey: number; w: number; root: boolean; flower: boolean; v: number; t: number }
export interface VineArt { stem: string; twigs: string[]; tendrils: string[]; leaves: LeafArt[]; foot: { x: number; y: number } }

const f1 = (n: number) => Math.round(n * 10) / 10;
export function hash(a: number, b: number): number { let h = (Math.imul(a | 0, 374761393) ^ Math.imul(Math.round(b * 100) | 0, 668265263)) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
export const ROOT = 50;

/** Closed smooth outline through points. */
function smooth(pts: Array<[number, number]>, close = false): string {
  const n = pts.length;
  if (n < 2) return '';
  const g = (i: number) => (close ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
  let d = `M${f1(pts[0][0])} ${f1(pts[0][1])}`;
  for (let i = 0; i < (close ? n : n - 1); i++) {
    const [p0, p1, p2, p3] = [g(i - 1), g(i), g(i + 1), g(i + 2)];
    d += `C${f1(p1[0] + (p2[0] - p0[0]) / 6)} ${f1(p1[1] + (p2[1] - p0[1]) / 6)} ${f1(p2[0] - (p3[0] - p1[0]) / 6)} ${f1(p2[1] - (p3[1] - p1[1]) / 6)} ${f1(p2[0])} ${f1(p2[1])}`;
  }
  return close ? `${d}Z` : d;
}

function leafArt(n: Leaf, b: Box): LeafArt {
  const x0 = b.x(n.s), x1 = Math.max(x0 + 5, b.x(end(n)) - 1), L = x1 - x0;
  const root = n.p < ROOT;
  const h = hash(n.s, n.p), h2 = hash(n.s + 77, n.p + 3);
  const full = b.row * (1.15 + n.v * 1.75);
  const W = Math.min(full, L * 0.42 + b.row * 0.35);
  const lean = (h - 0.5) * Math.min(b.row * 1.4, L * 0.14);
  const N = Math.max(5, Math.min(14, Math.round(L / 9)));
  const mid: Array<[number, number]> = [];
  for (let i = 0; i <= N; i++) { const u = i / N; mid.push([x0 + L * u, b.y(n.p + curveAt(n.c, n.d * u)) - Math.sin(u * Math.PI) * lean]); }
  // widest a third of the way along; the tip is drawn out. Roots are plumper and blunter.
  const belly = root ? 0.42 : 0.3 + h * 0.14;
  const prof = (u: number) => (u < belly ? Math.sin((u / belly) * Math.PI / 2) ** 0.72 : Math.cos(((u - belly) / (1 - belly)) * Math.PI / 2) ** (root ? 0.75 : 1.15 + h2 * 0.5));
  const up: Array<[number, number]> = [], dn: Array<[number, number]> = [];
  mid.forEach(([x, y], i) => {
    const u = i / N, w = W * 0.5 * prof(u), a = mid[Math.max(0, i - 1)], z = mid[Math.min(N, i + 1)], len = Math.hypot(z[0] - a[0], z[1] - a[1]) || 1;
    const nx = -(z[1] - a[1]) / len, ny = (z[0] - a[0]) / len;
    const wob = 1 + (hash(n.s + i * 13, n.p) - 0.5) * 0.14;
    if (i > 0 && i < N) { up.push([x - nx * w * wob * 1.08, y - ny * w * wob * 1.08]); dn.push([x + nx * w * wob * 0.92, y + ny * w * wob * 0.92]); }
  });
  const body = smooth([mid[0], ...up, mid[N], ...dn.reverse()], true);
  const shade = smooth([mid[0], ...mid.slice(1, N), mid[N], ...dn], true);
  let veins = '';
  if (L > 34 && W > 8) for (let i = 2; i < N - 1; i += 2) { const [x, y] = mid[i], w = W * 0.5 * prof(i / N) * 0.62; veins += `M${f1(x - 2)} ${f1(y)}l${f1(w * 0.8)} ${f1(-w)}M${f1(x - 2)} ${f1(y)}l${f1(w * 0.7)} ${f1(w * 0.85)}`; }
  return { t: n.s, id: n.id, body, shade, rib: smooth(mid.slice(0, N)), veins, x: x0, y: mid[0][1], ex: x1, ey: mid[N][1], w: W, root, flower: n.v >= 0.86, v: n.v };
}

/** The whole vine. `ground` is where the soil is (px); the stem rises from it at the left. */
export function drawVine(p: Phrase, b: Box, ground: number, from: number): VineArt {
  const leaves = p.notes.map((n) => leafArt(n, b));
  const foot = { x: from, y: ground };
  if (!leaves.length) return { stem: '', twigs: [], tendrils: [], leaves, foot };
  // the stem visits every note in time; overlapping notes hang on their own twig
  const nodes: Array<[number, number]> = [];
  const twigs: string[] = [], tendrils: string[] = [];
  let lastX = -Infinity;
  p.notes.forEach((n, i) => {
    const l = leaves[i];
    if (l.x - lastX < 3 && nodes.length) { const a = nodes[nodes.length - 1]; twigs.push(`M${f1(a[0])} ${f1(a[1])}Q${f1(a[0] - 6)} ${f1((a[1] + l.y) / 2)} ${f1(l.x)} ${f1(l.y)}`); return; }
    const prev = p.notes[i - 1];
    if (prev) {
      const gap = n.s - end(prev), pl = leaves[i - 1];
      if (gap >= BEAT * 0.4) tendrils.push(curl(b.x(end(prev)) + 1, pl.ey, Math.min(b.x(n.s) - b.x(end(prev)), b.row * 9), b.row, hash(n.s, 5)));
    }
    nodes.push([l.x, l.y]);
    lastX = l.x;
  });
  const z = p.notes[p.notes.length - 1], lz = leaves[leaves.length - 1];
  if (p.len - end(z) >= BEAT * 0.4) tendrils.push(curl(lz.ex, lz.ey, Math.min(b.x(p.len) - lz.ex, b.row * 10), b.row, hash(z.s, 9)));
  // between nodes the stem runs under the leaf and swings to the next one
  const way: Array<[number, number]> = [];
  nodes.forEach(([x, y], i) => {
    const q = nodes[i + 1];
    way.push([x, y]);
    if (q) { const dx = q[0] - x; way.push([x + dx * 0.55, y + (q[1] - y) * 0.16 + Math.min(b.row * 1.1, dx * 0.08)]); }
  });
  const [fx, fy] = way[0];
  const rise: Array<[number, number]> = [[foot.x, foot.y], [foot.x - 3, foot.y + (fy - foot.y) * 0.4], [foot.x + (fx - foot.x) * 0.35, foot.y + (fy - foot.y) * 0.82]];
  return { stem: smooth([...rise, ...way]), twigs, tendrils, leaves, foot };
}
/** Silence: a bare tendril that curls up, longer for longer rests. */
function curl(x: number, y: number, w: number, row: number, h: number): string {
  const L = Math.max(row * 1.5, w * 0.72), r = Math.min(row * 1.5, L * 0.24), up = h < 0.5 ? -1 : 1;
  return `M${f1(x)} ${f1(y)}c${f1(L * 0.35)} ${f1(up * r * 0.9)} ${f1(L * 0.55)} ${f1(-up * r * 1.6)} ${f1(L - r)} ${f1(-up * r * 0.5)}c${f1(r * 0.8)} ${f1(up * r * 0.7)} ${f1(r * 0.7)} ${f1(up * r * 1.6)} ${f1(-r * 0.2)} ${f1(up * r * 1.3)}c${f1(-r * 0.7)} ${f1(-up * r * 0.3)} ${f1(-r * 0.4)} ${f1(-up * r * 1.1)} ${f1(r * 0.15)} ${f1(-up * r * 0.8)}`;
}
/** Five uneven petals. */
export function flower(x: number, y: number, r: number, h: number): string {
  let d = '';
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + h * 2, q = r * (0.85 + hash(i * 31 + Math.round(h * 999), 2) * 0.4), s = 0.5;
    const p = (ang: number, k: number) => `${f1(x + Math.cos(ang) * k)} ${f1(y + Math.sin(ang) * k)}`;
    d += `M${f1(x)} ${f1(y)}C${p(a - s, q * 0.9)} ${p(a - s * 0.5, q * 1.25)} ${p(a, q * 1.08)}C${p(a + s * 0.6, q * 1.2)} ${p(a + s, q * 0.8)} ${f1(x)} ${f1(y)}Z`;
  }
  return d;
}
