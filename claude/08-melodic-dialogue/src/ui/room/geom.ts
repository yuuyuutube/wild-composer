/** Drawing with a hand, not a compass: closed curves through placed points, limbs of changing thickness, seeded unevenness. Pure. */
export type P = [number, number];
/** [x, y] or [x, y, 1]: 1 = a scissor corner, the curve does not round it. */
export type Pt = [number, number] | [number, number, number];
export const f1 = (n: number) => Math.round(n * 10) / 10;
export const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
export const mixP = (a: P, b: P, k: number): P => [mix(a[0], b[0], k), mix(a[1], b[1], k)];
export const ease = (k: number) => { const x = clamp(k, 0, 1); return x * x * (3 - 2 * x); };
/** Same place, same unevenness, every time. 0…1. */
export function hash(a: number, b = 0): number { let h = (Math.imul(a | 0, 374761393) ^ Math.imul(Math.round(b * 100) | 0, 668265263)) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
/** Smooth 1-D noise, −1…1. */
export function wob(x: number, seed = 0): number { const i = Math.floor(x), f = ease(x - i); return mix(hash(i, seed), hash(i + 1, seed), f) * 2 - 1; }

/** A curve through points as path data. Closed unless `open`. */
export function curve(pts: Pt[], open = false, t = 1 / 6): string {
  const n = pts.length; if (n < 2) return ''; const g = (i: number) => (open ? pts[clamp(i, 0, n - 1)] : pts[(i + n) % n]), k = (i: number) => (g(i)[2] ? 0 : t);
  let d = `M${f1(pts[0][0])} ${f1(pts[0][1])}`;
  for (let i = 0; i < (open ? n - 1 : n); i++) { const [a, b, c, e] = [g(i - 1), g(i), g(i + 1), g(i + 2)], kb = k(i), kc = k(i + 1); d += `C${f1(b[0] + (c[0] - a[0]) * kb)} ${f1(b[1] + (c[1] - a[1]) * kb)} ${f1(c[0] - (e[0] - b[0]) * kc)} ${f1(c[1] - (e[1] - b[1]) * kc)} ${f1(c[0])} ${f1(c[1])}`; }
  return open ? d : `${d}Z`;
}
/** A limb: a line through points with its own thickness at each. */
export function limb(pts: P[], ws: number[], flat = false): string {
  const n = pts.length, up: Pt[] = [], dn: Pt[] = []; let a: P = [1, 0], z: P = [1, 0];
  for (let i = 0; i < n; i++) { const p = pts[Math.max(0, i - 1)], q = pts[Math.min(n - 1, i + 1)], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, u: P = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], w = ws[i] / 2; if (!i) a = u; z = u; up.push([pts[i][0] + u[1] * w, pts[i][1] - u[0] * w, flat && (!i || i === n - 1) ? 1 : 0]); dn.push([pts[i][0] - u[1] * w, pts[i][1] + u[0] * w, flat && (!i || i === n - 1) ? 1 : 0]); }
  const cap = (p: P, u: P, w: number, s: number): Pt[] => (flat ? [] : [[p[0] + u[0] * w * 0.46 * s, p[1] + u[1] * w * 0.46 * s]]);
  return curve([...up, ...cap(pts[n - 1], z, ws[n - 1], 1), ...dn.reverse(), ...cap(pts[0], a, ws[0], -1)]);
}
/** Elbow or knee: where two bones of given length meet. `bend` picks the side. Too far = the arm is straight and simply reaches. */
export function joint(a: P, b: P, l1: number, l2: number, bend: number): P {
  const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 0.01, k = clamp(d, Math.abs(l1 - l2) + 0.1, l1 + l2 - 0.1), u = (l1 * l1 - l2 * l2 + k * k) / (2 * k), h = Math.sqrt(Math.max(0, l1 * l1 - u * u)), r = d > l1 + l2 ? d / (l1 + l2) : 1;
  return [a[0] + (dx / d) * u * r + (dy / d) * h * bend, a[1] + (dy / d) * u * r - (dx / d) * h * bend];
}
export const rot = (p: P, o: P, deg: number): P => { const r = (deg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r), x = p[0] - o[0], y = p[1] - o[1]; return [o[0] + x * c - y * s, o[1] + x * s + y * c]; };
/** Points given around (0,0) → placed, turned and scaled. */
export const place = (pts: Pt[], o: P, deg = 0, s = 1): Pt[] => pts.map((p) => { const q = rot([p[0] * s, p[1] * s], [0, 0], deg); return p[2] ? [q[0] + o[0], q[1] + o[1], 1] : [q[0] + o[0], q[1] + o[1]]; });
