/** Shared bits for the bistro drawings. Everything is drawn in "stage units": x 0 = middle of the stage, y 0 = the players' floor, 100 = the lead's height. */
import { INKS, blob as rawBlob, clamp, ease, rnd, stroke as rawStroke, through, type P } from './ink';
import type { Stage } from './stage';

export type G = CanvasRenderingContext2D;
export const K = INKS.bistro;
/** ink.ts curves turn into corners above 0.5; here 1 means a full, smooth curve and less means nearer to a cut edge. */
export const blob = (g: G, ps: P[], fill: string, tension = 1) => rawBlob(g, ps, fill, tension * 0.55);
export const stroke = (g: G, ps: P[], color: string, width: number, tension = 1) => rawStroke(g, ps, color, width, tension * 0.55);
const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const mixed = new Map<string, string>();
/** Two inks printed over each other; t in 64 steps so the cache stays small and changes stay invisible. */
export function mix(a: string, b: string, t: number): string {
  const n = Math.round(clamp(t) * 64), key = a + b + n; let r = mixed.get(key);
  if (!r) { const A = hex(a), B = hex(b); r = '#' + A.map((v, i) => Math.round(v + (B[i] - v) * n / 64).toString(16).padStart(2, '0')).join(''); if (mixed.size > 4000) mixed.clear(); mixed.set(key, r); }
  return r;
}
/** The measured room: how far the picture reaches, in stage units. */
export interface Room { left: number; right: number; top: number; floor: number; /** 0 = phone / tablet framing, 1 = wide */ wide: number; base: DOMMatrix }
export const between = (r: Room, narrow: number, wide: number) => narrow + (wide - narrow) * r.wide;
/** 0 → 1 → 0 swing that starts and ends at rest, so a new hit never makes a lamp jump. */
export const swing = (hit: number) => Math.sin((1 - hit) * Math.PI * 2) * hit * hit;
export const at = (g: G, x: number, y: number, draw: () => void, turn = 0, sx = 1, sy = sx) => { g.save(); g.translate(x, y); if (turn) g.rotate(turn); if (sx !== 1 || sy !== 1) g.scale(sx, sy); draw(); g.restore(); };
/** Fill with a pattern whose dots stay in screen pixels. */
export function fillIn(g: G, r: Room, ps: P[], style: string | CanvasPattern, tension = 1): void { g.beginPath(); through(g, ps, true, tension); g.save(); g.setTransform(r.base); g.fillStyle = style; g.fill(); g.restore(); }
/** A hand-cut box: corners a little off, edges a little bowed. */
export function plank(g: G, x: number, y: number, w: number, h: number, fill: string, seed: number, off = 0.6): void {
  const o = (k: number) => (rnd(seed, k) - 0.5) * 2 * off;
  g.beginPath(); g.moveTo(x + o(1), y + o(2)); g.quadraticCurveTo(x + w / 2, y + o(3) * 1.4, x + w + o(4), y + o(5)); g.quadraticCurveTo(x + w + o(6), y + h / 2, x + w + o(7), y + h + o(8)); g.quadraticCurveTo(x + w / 2, y + h + o(9), x + o(10), y + h + o(11)); g.closePath(); g.fillStyle = fill; g.fill();
}
/** Line that is fat in the middle and thin at the ends. */
export function ribbon(g: G, ps: P[], width: (k: number) => number, fill: string): void {
  const n = ps.length, L: P[] = [], R: P[] = [];
  for (let i = 0; i < n; i++) { const a = ps[Math.max(0, i - 1)], b = ps[Math.min(n - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, w = width(i / (n - 1)) / 2, nx = -(b[1] - a[1]) / d * w, ny = (b[0] - a[0]) / d * w; L.push([ps[i][0] + nx, ps[i][1] + ny]); R.unshift([ps[i][0] - nx, ps[i][1] - ny]); }
  blob(g, [...L, ...R], fill);
}
export const calm = (s: Stage, x: number) => (s.still ? 0 : x);
export { clamp, ease, rnd, through, type P };
