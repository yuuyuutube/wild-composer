/** The print shop: papers, inks and the few marks every picture is made from. */
import type { SceneId } from '../music/types';

export interface Inks { paper: string; ink: string; /** large quiet areas */ wash: string; wash2: string; /** the scene's one accent (also the interface's) */ accent: string; warm: string; cool: string; light: string }
export const INKS: Record<SceneId, Inks> = {
  bistro: { paper: '#E9DFCD', ink: '#2B2521', wash: '#CDBDA3', wash2: '#A8917A', accent: '#9B3F37', warm: '#D3A04A', cool: '#4B6364', light: '#F6E7BE' },
  fest: { paper: '#F1E2C8', ink: '#2C2524', wash: '#EBB27A', wash2: '#D98A55', accent: '#D8602A', warm: '#F0C064', cool: '#5B5F63', light: '#FBEBC5' },
  isekai: { paper: '#ECE6D4', ink: '#2A2C33', wash: '#B9D0CB', wash2: '#8DB0A6', accent: '#2F7A70', warm: '#D9774F', cool: '#5D7391', light: '#F8EFC9' },
};

export type P = [number, number];
/** A stable 0..1 number for an index: use it for every "irregular" choice so nothing flickers. */
export const rnd = (i: number, salt = 0): number => { let x = Math.imul((i + 1) ^ Math.imul(salt + 7, 0x9e3779b1), 0x85ebca6b) >>> 0; x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35) >>> 0; x ^= x >>> 16; return (x >>> 0) / 4294967296; };
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const ease = (t: number) => { const x = clamp(t); return x * x * (3 - 2 * x); };
/** Prepare (a small dip back) → move → settle past the mark. For entrances. */
export const arrive = (t: number) => { const x = clamp(t); if (x < 0.18) return -0.06 * Math.sin((x / 0.18) * Math.PI / 2); const u = (x - 0.18) / 0.82; return 1 + -0.06 * (1 - u) - Math.pow(1 - u, 3) * Math.cos(u * 4.2) * 1; };

/** A smooth curve through points (Catmull–Rom). Closed shapes for bodies, open ones for tails and wires. */
export function through(g: CanvasRenderingContext2D, ps: P[], closed = true, tension = 0.5): void {
  const n = ps.length; if (n < 2) return;
  const at = (i: number) => (closed ? ps[(i + n) % n] : ps[clamp(i, 0, n - 1)]);
  g.moveTo(ps[0][0], ps[0][1]);
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)], k = tension / 3;
    g.bezierCurveTo(p1[0] + (p2[0] - p0[0]) * k, p1[1] + (p2[1] - p0[1]) * k, p2[0] - (p3[0] - p1[0]) * k, p2[1] - (p3[1] - p1[1]) * k, p2[0], p2[1]);
  }
  if (closed) g.closePath();
}
export function blob(g: CanvasRenderingContext2D, ps: P[], fill: string, tension = 1): void { g.beginPath(); through(g, ps, true, tension); g.fillStyle = fill; g.fill(); }
export function stroke(g: CanvasRenderingContext2D, ps: P[], color: string, width: number, tension = 1): void { g.beginPath(); through(g, ps, false, tension); g.strokeStyle = color; g.lineWidth = width; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(); }

const tiles = new Map<string, CanvasPattern | null>();
/** Riso dots, for one or two shadows per picture. */
export function dots(g: CanvasRenderingContext2D, color: string, step = 5, size = 1.25): CanvasPattern | string {
  const key = `${color}|${step}|${size}`;
  let p = tiles.get(key);
  if (p === undefined) {
    const c = document.createElement('canvas'), q = 2; c.width = c.height = step * 2 * q; const k = c.getContext('2d')!; k.scale(q, q); k.fillStyle = color;
    for (const [x, y] of [[step * 0.5, step * 0.5], [step * 1.5, step * 1.5]]) { k.beginPath(); k.arc(x, y, size, 0, 7); k.fill(); }
    p = g.createPattern(c, 'repeat'); p?.setTransform(new DOMMatrix().scale(1 / q)); tiles.set(key, p);
  }
  return p ?? color;
}
const grains = new Map<string, HTMLCanvasElement>();
/** Paper tooth over the finished picture; drawn last by the shell, not by scenes. */
export function grain(g: CanvasRenderingContext2D, w: number, h: number): void {
  let c = grains.get('g');
  if (!c) { c = document.createElement('canvas'); c.width = c.height = 256; const k = c.getContext('2d')!; const d = k.createImageData(256, 256); for (let i = 0; i < 65536; i++) { const v = rnd(i, 3); d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = v > 0.5 ? 255 : 40; d.data[i * 4 + 3] = v > 0.93 ? 26 : v < 0.08 ? 20 : 0; } k.putImageData(d, 0, 0); grains.set('g', c); }
  const p = g.createPattern(c, 'repeat'); if (p) { g.fillStyle = p; g.fillRect(0, 0, w, h); }
}
