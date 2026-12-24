/** Drawing tools shared by the five musicians. Every figure is built in its own space: feet at 0,0, y up is negative, 100 units = at.size. */
import type { SceneId } from '../music/types';
import { blob as inkBlob, clamp, dots, lerp, stroke as inkStroke, through, type Inks, type P } from './ink';
import type { Stage } from './stage';

export interface Part {
  g: CanvasRenderingContext2D; k: Inks; sc: SceneId; s: Stage;
  /** Movement from the music; all zero when `still` or bowing. */
  hit: number; hold: number; pitch: number; odd: boolean; count: number;
  /** 0 when nothing plays: hands rest on the instrument instead of hovering. */
  live: number;
  /** The raw hit, for colour changes only (this is all that remains when `still`). */
  glow: number;
  /** Slow breathing, -1..1. */
  air: number;
  /** Shared body sway on the beat, -1..1, zero when nothing plays. */
  sway: number;
  /** Entrance after arrive(), and the raw 0..1. */
  u: number; on: number;
  bow: number; blink: boolean; px: number;
  /** Walking on: the phase of the stride and how much of it is left. */
  gait?: [number, number];
}
/** Smooth closed shape; the tension keeps a trace of the scissors at each turn. */
export const blob = (g: CanvasRenderingContext2D, ps: P[], fill: string, t = 1) => inkBlob(g, ps, fill, t * 0.6);
export const stroke = (g: CanvasRenderingContext2D, ps: P[], color: string, width: number) => inkStroke(g, ps, color, width, 0.55);
export const CREAM = '#EFE5CF';

/** Points along a smooth open curve. */
export function along(ps: P[], per = 7): P[] {
  const out: P[] = [], n = ps.length;
  for (let i = 0; i < n - 1; i++) {
    const p0 = ps[Math.max(0, i - 1)], p1 = ps[i], p2 = ps[i + 1], p3 = ps[Math.min(n - 1, i + 2)];
    for (let j = 0; j < per; j++) {
      const t = j / per, a = t * t, b = a * t;
      out.push([0, 1].map((q) => 0.5 * (2 * p1[q] + (p2[q] - p0[q]) * t + (2 * p0[q] - 5 * p1[q] + 4 * p2[q] - p3[q]) * a + (3 * p1[q] - p0[q] - 3 * p2[q] + p3[q]) * b)) as P);
    }
  }
  out.push(ps[n - 1]); return out;
}
/** A body part with bones: a curve whose thickness changes on the way. Widths are full thickness at each point. */
export function tubePath(g: CanvasRenderingContext2D, ps: P[], ws: number[], per = 7): void {
  const c = along(ps, per), n = c.length, L: P[] = [], R: P[] = [];
  let first = 0, last = 0;
  for (let i = 0; i < n; i++) {
    const a = c[Math.max(0, i - 1)], b = c[Math.min(n - 1, i + 1)], an = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const f = (i / (n - 1)) * (ws.length - 1), q = Math.min(ws.length - 2, Math.floor(f)), t = f - q, e = t * t * (3 - 2 * t), w = lerp(ws[q], ws[q + 1], e) / 2;
    if (!i) first = an; if (i === n - 1) last = an;
    L.push([c[i][0] + Math.sin(an) * w, c[i][1] - Math.cos(an) * w]); R.push([c[i][0] - Math.sin(an) * w, c[i][1] + Math.cos(an) * w]);
  }
  g.moveTo(L[0][0], L[0][1]);
  const run = (q: P[]) => { for (let i = 1; i < q.length - 1; i++) g.quadraticCurveTo(q[i][0], q[i][1], (q[i][0] + q[i + 1][0]) / 2, (q[i][1] + q[i + 1][1]) / 2); const e = q[q.length - 1]; g.lineTo(e[0], e[1]); };
  run(L); const we = ws[ws.length - 1] / 2, w0 = ws[0] / 2, e = c[n - 1];
  if (we > 0.05) g.arc(e[0], e[1], we, last - Math.PI / 2, last + Math.PI / 2);
  R.reverse(); g.lineTo(R[0][0], R[0][1]); run(R);
  if (w0 > 0.05) g.arc(c[0][0], c[0][1], w0, first + Math.PI / 2, first + Math.PI * 1.5);
  g.closePath();
}
export function tube(g: CanvasRenderingContext2D, ps: P[], ws: number[], fill: string, per = 7): void { g.beginPath(); tubePath(g, ps, ws, per); g.fillStyle = fill; g.fill(); }
/** One brush stroke: starts thin, swells, leaves thin. */
export function brush(g: CanvasRenderingContext2D, ps: P[], color: string, w: number, swell = 0.4): void { tube(g, ps, swell < 0.5 ? [w * 0.15, w, w * 0.55, w * 0.08] : [w * 0.1, w * 0.5, w, w * 0.2], color, 6); }
/** Straight-edged shape with softened corners. */
export function cut(g: CanvasRenderingContext2D, ps: P[], fill: string, r = 0.8): void {
  g.beginPath(); const n = ps.length;
  for (let i = 0; i < n; i++) {
    const a = ps[(i + n - 1) % n], b = ps[i], c = ps[(i + 1) % n], q = (o: P): P => { const d = Math.hypot(o[0] - b[0], o[1] - b[1]) || 1, m = Math.min(r, d / 2) / d; return [b[0] + (o[0] - b[0]) * m, b[1] + (o[1] - b[1]) * m]; };
    const s = q(a), e = q(c); if (i) g.lineTo(s[0], s[1]); else g.moveTo(s[0], s[1]); g.quadraticCurveTo(b[0], b[1], e[0], e[1]);
  }
  g.closePath(); g.fillStyle = fill; g.fill();
}
/** A hand-cut round: never a true ellipse. `seed` gives each its own slight lopsidedness. */
export function round(cx: number, cy: number, rx: number, ry: number, rot = 0, seed = 0): P[] {
  const n = 9, c = Math.cos(rot), s = Math.sin(rot), out: P[] = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + seed * 0.7, w = 1 + 0.028 * Math.sin(a * 2 + seed * 2.1) + 0.018 * Math.sin(a * 3 + seed * 4.7), x = Math.cos(a) * rx * w, y = Math.sin(a) * ry * w; out.push([cx + x * c - y * s, cy + x * s + y * c]); }
  return out;
}
export const orb = (g: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, fill: string, rot = 0, seed = 0) => blob(g, round(cx, cy, rx, ry, rot, seed), fill);
/** Paint only inside a closed shape. */
export function within(g: CanvasRenderingContext2D, ps: P[], draw: () => void, tension = 1): void { g.save(); g.beginPath(); through(g, ps, true, tension * 0.6); g.clip(); draw(); g.restore(); }
/** Riso dots at a size that belongs to the page, not to the figure's scale. */
export function dotted(p: Part, ps: P[], color: string, step = 3.4, size = 0.95): void { const { g } = p; g.beginPath(); through(g, ps, true, 0.6); g.save(); g.scale(1 / p.px, 1 / p.px); g.fillStyle = dots(g, color, step, size); g.fill(); g.restore(); }
/** The middle joint of a two-bone limb. `side` picks which way it bends; values between -1 and 1 pass smoothly through straight. */
export function joint(a: P, b: P, l1: number, l2: number, side: number): P {
  const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.max(0.01, Math.hypot(dx, dy)), q = Math.min(d, (l1 + l2) * 0.995), x = (l1 * l1 - l2 * l2 + q * q) / (2 * q), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)), m = x * (d / q);
  return [a[0] + (dx / d) * m - (dy / d) * h * side, a[1] + (dy / d) * m + (dx / d) * h * side];
}
/** A closed line. */
export function loop(g: CanvasRenderingContext2D, ps: P[], color: string, width: number): void { g.beginPath(); through(g, ps, true, 0.55); g.strokeStyle = color; g.lineWidth = width; g.stroke(); }
/** Shoulder → elbow → wrist as one piece, with an optional shade slipping out below it so it reads over a body of the same tone. */
export function arm(g: CanvasRenderingContext2D, a: P, b: P, l1: number, l2: number, side: number, ws: number[], fill: string, shade?: string, slip: P = [0.5, 1.1]): P {
  const e = joint(a, b, l1, l2, side);
  if (shade) tube(g, [[a[0] + slip[0], a[1] + slip[1]], [e[0] + slip[0], e[1] + slip[1]], [b[0] + slip[0] * 0.5, b[1] + slip[1] * 0.5]], ws, shade);
  tube(g, [a, e, b], ws, fill); return e;
}
export function turn(g: CanvasRenderingContext2D, x: number, y: number, a: number, draw: () => void, sx = 1, sy = sx): void { g.save(); g.translate(x, y); g.rotate(a); if (sx !== 1 || sy !== 1) g.scale(sx, sy); draw(); g.restore(); }
/** Where a point of a turned part lands. */
export const put = (x: number, y: number, a: number, q: P, k = 1): P => [x + (q[0] * Math.cos(a) - q[1] * Math.sin(a)) * k, y + (q[0] * Math.sin(a) + q[1] * Math.cos(a)) * k];
export const mix = (a: P, b: P, t: number): P => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
export const line = (g: CanvasRenderingContext2D, a: P, b: P, color: string, w: number) => stroke(g, [a, b], color, w);
/** Strings: straight at rest, swollen into a thin lens while they sound. */
export function strings(g: CanvasRenderingContext2D, a: P, b: P, n: number, wa: number, wb: number, color: string, w: number, ring: number): void {
  const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1, nx = -dy / d, ny = dx / d;
  g.strokeStyle = color; g.lineWidth = w; g.beginPath();
  for (let i = 0; i < n; i++) {
    const o = n < 2 ? 0 : i / (n - 1) - 0.5, x0 = a[0] + nx * o * wa, y0 = a[1] + ny * o * wa, x1 = b[0] + nx * o * wb, y1 = b[1] + ny * o * wb, m = ring * (0.5 + 0.5 * ((i * 7) % 3));
    for (const q of m > 0.05 ? [m, -m] : [0]) { g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2 + nx * q, (y0 + y1) / 2 + ny * q, x1, y1); }
  }
  g.stroke();
}
/** The note itself, as a line that lights up and fades: all that shows when motion is reduced. */
export function lit(p: Part, ps: P[], w = 0.7, color = p.k.light): void { if (p.glow < 0.04) return; p.g.save(); p.g.globalAlpha *= Math.min(1, p.glow * 0.9); stroke(p.g, ps, color, w); p.g.restore(); }
/** The shade under anything that stands: a flat, lopsided stroke on the ground. */
export function ground(p: Part, x0: number, x1: number, y = 0.6, h = 3.2): void { const { g } = p; g.save(); g.globalAlpha *= 0.3; tube(g, [[x0, y], [lerp(x0, x1, 0.35), y + 0.5], [x1, y - 0.2]], [h * 0.3, h, h * 0.2], p.k.ink); g.restore(); }
/** Alternating hands. The hand that just played rebounds a little; the other one climbs, ready for its turn. No jump except the stroke itself. */
export const lifts = (p: Part): [number, number] => { const a = 0.3 * (1 - p.hit), b = 0.3 + 0.7 * (1 - p.hit); const l = p.live; return p.odd ? [a * l, b * l] : [b * l, a * l]; };
export const hush = (x: number, a: number, b: number) => clamp((x - a) / (b - a));
