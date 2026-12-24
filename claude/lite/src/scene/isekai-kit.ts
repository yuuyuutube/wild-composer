/** Small drawing marks shared by the snail, its town and the land it walks through. Everything here works in "picture units": 1 = the visible height. */
import { through, type P } from './ink';

export type G = CanvasRenderingContext2D;
const seen = new Map<string, [number, number, number]>();
const rgb = (hex: string): [number, number, number] => {
  let c = seen.get(hex);
  if (!c) { if (seen.size > 4000) seen.clear(); const n = parseInt(hex.slice(1), 16); c = [n >> 16, (n >> 8) & 255, n & 255]; seen.set(hex, c); }
  return c;
};
export const mix = (a: string, b: string, t: number): string => {
  const p = rgb(a), q = rgb(b), k = t < 0 ? 0 : t > 1 ? 1 : t;
  return '#' + ((1 << 24) | (Math.round(p[0] + (q[0] - p[0]) * k) << 16) | (Math.round(p[1] + (q[1] - p[1]) * k) << 8) | Math.round(p[2] + (q[2] - p[2]) * k)).toString(16).slice(1);
};
export const alpha = (hex: string, a: number): string => `rgba(${rgb(hex).join(',')},${a.toFixed(3)})`;
/** Colour along a list of [moment, hex] stops. */
export const along = (stops: [number, string][], t: number): string => {
  let i = 0; while (i < stops.length - 2 && t > stops[i + 1][0]) i++;
  return mix(stops[i][1], stops[i + 1][1], (t - stops[i][0]) / (stops[i + 1][0] - stops[i][0]));
};
/** Straight scissor-cut shape. */
export function cut(g: G, ps: P[], fill: string): void {
  g.beginPath(); ps.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fillStyle = fill; g.fill();
}
/** A band with its own width at every point: stems, necks, rivers, roads. */
export function ribbon(g: G, ps: P[], width: (t: number) => number, fill: string): void {
  const l: P[] = [], r: P[] = [], n = ps.length;
  for (let i = 0; i < n; i++) {
    const a = ps[Math.max(0, i - 1)], b = ps[Math.min(n - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, w = width(i / (n - 1)) / 2;
    const nx = -(b[1] - a[1]) / d * w, ny = (b[0] - a[0]) / d * w;
    l.push([ps[i][0] + nx, ps[i][1] + ny]); r.push([ps[i][0] - nx, ps[i][1] - ny]);
  }
  g.beginPath(); through(g, [...l], false, 1);
  g.lineTo(r[n - 1][0], r[n - 1][1]);
  for (let i = n - 1; i > 0; i--) {
    const p0 = r[Math.min(n - 1, i + 1)], p1 = r[i], p2 = r[i - 1], p3 = r[Math.max(0, i - 2)], k = 1 / 6;
    g.bezierCurveTo(p1[0] + (p2[0] - p0[0]) * k, p1[1] + (p2[1] - p0[1]) * k, p2[0] - (p3[0] - p1[0]) * k, p2[1] - (p3[1] - p1[1]) * k, p2[0], p2[1]);
  }
  g.closePath(); g.fillStyle = fill; g.fill();
}
/** A pointed leaf from its stem to its tip, one side fuller than the other. */
export function leaf(g: G, a: P, b: P, fat: number, fill: string, rib = ''): void {
  const dx = b[0] - a[0], dy = b[1] - a[1], at = (u: number, o: number): P => [a[0] + dx * u - dy * o, a[1] + dy * u + dx * o];
  g.beginPath(); g.moveTo(...a); g.bezierCurveTo(...at(0.16, fat * 1.1), ...at(0.62, fat * 1.05), ...b); g.bezierCurveTo(...at(0.7, -fat * 0.5), ...at(0.22, -fat * 0.95), ...a); g.fillStyle = fill; g.fill();
  if (rib) { g.beginPath(); g.moveTo(...at(0.06, 0)); g.quadraticCurveTo(...at(0.5, fat * 0.16), ...at(0.86, 0.01)); g.strokeStyle = rib; g.lineWidth = Math.hypot(dx, dy) * 0.022; g.lineCap = 'round'; g.stroke(); }
}
/** A lumpy, never perfectly round pebble shape. */
export function lump(x: number, y: number, rx: number, ry: number, wob: (i: number) => number, n = 7, turn = 0): P[] {
  const out: P[] = [];
  for (let i = 0; i < n; i++) { const a = turn + (i / n) * Math.PI * 2, k = 0.84 + 0.3 * wob(i); out.push([x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k]); }
  return out;
}
