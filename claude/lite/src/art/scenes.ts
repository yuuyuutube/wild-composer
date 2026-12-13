/**
 * Scene illustrations (Canvas 2D). Minimal: each picture is a few large flat shapes, no outlines,
 * no texture. One palette for the whole app; each scene is built from tints of ONE main colour
 * plus at most one accent, so every picture stays calm and the scenes sit well together.
 *
 * Time is in BEATS: while a scene's music plays, the UI passes the audio position in beats and the
 * shapes breathe and drift with it; idle, a slow drift. Every motion repeats within 64 beats and
 * waves have whole periods across the width, so loops never jump.
 */
import type { GenreId } from '../music/types';

export type SceneId = GenreId | 'home';
export interface SceneOpts { energy?: number; variant?: number }

const TAU = Math.PI * 2;

/** The palette: scene colours muted to the same range so they harmonise. Index 0 lightest → 4 darkest. */
export const PAL = {
  paper: '#f4f1ec', ink: '#24222c',
  wine: ['#f3e3e1', '#d9a3a3', '#a4505a', '#6e2f3a', '#43222a'],
  dusk: ['#f8e6cf', '#f0c08f', '#e09663', '#5f8f88', '#3e6964'],
  lilac: ['#ece8f6', '#bdb3e3', '#8a7cc6', '#4f4588', '#2e2a52'],
  sea: ['#e4f0f4', '#a9d2e0', '#5a9fbd', '#2f6f8f', '#f2d27a'],
  lemon: '#ecc768', sage: '#9cbfa8', mint: '#a9dcc8',
};

const breathe = (b: number) => 0.5 + 0.5 * Math.cos(TAU * b); // 1 on the beat

function wave(g: CanvasRenderingContext2D, W: number, H: number, base: number, amp: number, periods: number, phase: number, color: string) {
  const step = Math.max(4, Math.round(W / 160));
  g.fillStyle = color;
  g.beginPath(); g.moveTo(0, H);
  for (let x = 0; x <= W + step; x += step) g.lineTo(x, base + Math.sin((TAU * periods * x) / W + phase) * amp);
  g.lineTo(W, H); g.closePath(); g.fill();
}

function disc(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
}

function home(g: CanvasRenderingContext2D, W: number, H: number, b: number, o: SceneOpts) {
  const e = 0.5 + 0.5 * (o.energy ?? 1);
  g.fillStyle = PAL.paper; g.fillRect(0, 0, W, H);
  // the three scenes as three circles in a row; each rises a little on its own beat
  const R = Math.min(W * 0.085, H * 0.2);
  const gap = R * 2.5;
  const cx = W > 700 ? W * 0.68 : W * 0.5;
  const cols = [PAL.wine[2], PAL.dusk[2], PAL.lilac[2]];
  cols.forEach((c, i) => {
    const lift = Math.pow(Math.max(0, Math.cos(TAU * (b / 3 - i / 3))), 8) * R * 0.25 * e;
    disc(g, cx + (i - 1) * gap, H * 0.52 - lift, R, c);
  });
  g.fillStyle = '#e4ded3';
  g.fillRect(cx - gap - R * 1.6, H * 0.52 + R + R * 0.35, gap * 2 + R * 3.2, Math.max(2, R * 0.06));
}

function jazz(g: CanvasRenderingContext2D, W: number, H: number, b: number, o: SceneOpts) {
  const e = 0.5 + 0.5 * (o.energy ?? 1);
  const P = PAL.wine;
  const m = Math.min(W, H);
  g.fillStyle = P[4]; g.fillRect(0, 0, W, H);
  // lamp
  disc(g, W * 0.8, H * 0.26, m * (0.17 + 0.006 * breathe(b) * e), 'rgba(243,227,225,.10)');
  disc(g, W * 0.8, H * 0.26, m * 0.07, P[0]);
  // the wine: two smooth bands
  const wy = (x: number) => H * 0.66 + Math.sin((TAU * x) / W + (TAU * b) / 16) * H * 0.05 * e;
  wave(g, W, H, H * 0.66, H * 0.05 * e, 1, (TAU * b) / 16, P[2]);
  wave(g, W, H, H * 0.77, H * 0.04 * e, 1, (TAU * b) / 16 + 1.4, P[3]);
  // the glass: bowl and stem; the wine inside tips a little with the beat
  const gx = W * 0.24, gy = H * 0.2, r = Math.min(W * 0.075, H * 0.16);
  const pale = 'rgba(243,227,225,.2)';
  g.fillStyle = pale;
  g.beginPath(); g.arc(gx, gy, r, 0, Math.PI); g.closePath(); g.fill();
  g.save(); g.beginPath(); g.arc(gx, gy, r, 0, Math.PI); g.closePath(); g.clip();
  g.translate(gx, gy + r * 0.35); g.rotate(Math.sin((TAU * b) / 4) * 0.06 * e);
  g.fillStyle = P[2]; g.fillRect(-r * 2, 0, r * 4, r * 2);
  g.restore();
  g.fillStyle = pale;
  g.fillRect(gx - r * 0.04, gy + r, r * 0.08, r * 0.95);
  g.fillRect(gx - r * 0.45, gy + r * 1.92, r * 0.9, r * 0.08);
  // lemon slices floating on the wine (the one accent colour)
  for (const fx of [0.52, 0.78]) {
    const x = W * fx, y = wy(x) - m * 0.03;
    disc(g, x, y, m * 0.06, PAL.lemon);
    disc(g, x, y, m * 0.042, '#f5dc93');
  }
  // one leaf
  const s = m * 0.16;
  g.save(); g.translate(W * 0.44, H * 0.34); g.rotate(-0.5 + Math.sin((TAU * b) / 16) * 0.1);
  g.fillStyle = PAL.sage;
  g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(s * 0.5, -s * 0.32, s, 0); g.quadraticCurveTo(s * 0.5, s * 0.32, 0, 0); g.fill();
  g.restore();
}

function fest(g: CanvasRenderingContext2D, W: number, H: number, b: number, o: SceneOpts) {
  const e = 0.5 + 0.5 * (o.energy ?? 1);
  const P = PAL.dusk;
  const m = Math.min(W, H);
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, P[2]); sky.addColorStop(0.75, P[1]);
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  // pale gold sun, swelling a little on each beat
  disc(g, W * 0.64, H * 0.56, m * (0.25 + 0.012 * breathe(b) * e), 'rgba(248,230,207,.25)');
  disc(g, W * 0.64, H * 0.56, m * 0.17, P[0]);
  const per = W > H * 1.8 ? 2 : 1;
  wave(g, W, H, H * 0.76, H * 0.045 * e, per, (TAU * b) / 16, P[3]);
  wave(g, W, H, H * 0.87, H * 0.05 * e, per, (TAU * b * 2) / 16 + 2, P[4]);
}

function isekai(g: CanvasRenderingContext2D, W: number, H: number, b: number, o: SceneOpts) {
  const e = 0.5 + 0.5 * (o.energy ?? 1);
  const P = PAL.lilac;
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, P[4]); sky.addColorStop(1, P[3]);
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  // the magic circle: one ring seen at an angle, six points turning on it
  const cx = W * 0.62, cy = H * 0.68, R = Math.min(W * 0.26, H * 0.42);
  g.save(); g.translate(cx, cy); g.scale(1, 0.4);
  disc(g, 0, 0, R * (1 + 0.015 * breathe(b) * e), 'rgba(169,220,200,.14)');
  g.strokeStyle = PAL.mint; g.lineWidth = Math.max(2, R * 0.03);
  g.beginPath(); g.arc(0, 0, R * 0.82, 0, TAU); g.stroke();
  g.restore();
  for (let i = 0; i < 6; i++) {
    const a = (TAU * b) / 64 + (i * TAU) / 6;
    disc(g, cx + Math.cos(a) * R * 0.82, cy + Math.sin(a) * R * 0.82 * 0.4, Math.max(2.5, R * 0.035), PAL.mint);
  }
  // gems rising on a diagonal (plain rhombi), repeating every 16 beats
  for (let i = 0; i < 5; i++) {
    const ph = (((b / 16 + i / 5) % 1) + 1) % 1;
    const x = W * (0.1 + ((i * 0.29 + ph * 0.3) % 0.8));
    const y = H * (1.05 - ph * 1.15);
    const s = Math.min(W, H) * (0.035 + (i % 2) * 0.015);
    g.globalAlpha = Math.min(1, ph * 5, (1 - ph) * 5);
    g.fillStyle = i % 2 ? P[1] : PAL.mint;
    g.beginPath(); g.moveTo(x, y - s); g.lineTo(x + s * 0.62, y); g.lineTo(x, y + s); g.lineTo(x - s * 0.62, y); g.closePath(); g.fill();
  }
  g.globalAlpha = 1;
}

function citypop(g: CanvasRenderingContext2D, W: number, H: number, b: number, o: SceneOpts) {
  const e = 0.5 + 0.5 * (o.energy ?? 1);
  const P = PAL.sea;
  const m = Math.min(W, H);
  g.fillStyle = P[0]; g.fillRect(0, 0, W, H);
  disc(g, W * 0.3, H * 0.42, m * (0.16 + 0.008 * breathe(b) * e), P[4]);
  wave(g, W, H, H * 0.74, H * 0.03 * e, 2, (TAU * b) / 16, P[2]);
  wave(g, W, H, H * 0.86, H * 0.03 * e, 2, (TAU * b * 2) / 16 + 1, P[3]);
}

export function drawScene(g: CanvasRenderingContext2D, id: SceneId, W: number, H: number, beats: number, o: SceneOpts = {}) {
  const b = ((beats % 64) + 64) % 64;
  g.save();
  if (id === 'home') home(g, W, H, b, o);
  else if (id === 'fest') fest(g, W, H, b, o);
  else if (id === 'jazz') jazz(g, W, H, b, o);
  else if (id === 'isekai') isekai(g, W, H, b, o);
  else citypop(g, W, H, b, o);
  g.restore();
}
