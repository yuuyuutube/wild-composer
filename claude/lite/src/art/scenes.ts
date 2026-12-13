/**
 * Scene illustrations (Canvas 2D). CLAUDE LITE's own design language, "staff ribbons":
 *
 *  - five-line staff ribbons: bundles of five parallel curves that flow across the picture
 *    (they become the wine, the sea, the magic);
 *  - sound rings: concentric circles that open on every beat;
 *  - note heads riding the ribbons;
 *  - thin line drawing over translucent colour washes, and a halftone dot screen for texture.
 *
 * Time is in BEATS: while a scene's music plays, the UI passes the audio position in beats, so the
 * picture moves with the music; idle, a slow drift. Every motion repeats within 64 beats and every
 * horizontal pattern has whole periods across the width, so loops never jump and nothing has a seam.
 */
import type { GenreId } from '../music/types';

export type SceneId = GenreId | 'home';
export interface SceneOpts { energy?: number; variant?: number }

const TAU = Math.PI * 2;
export const PAL = {
  paper: '#f6f3ee', ink: '#1f1b2e',
  wine: '#8c2f39', amber: '#e8952a', violet: '#6a52c8', mint: '#5fc4a8', sky: '#3f8fd8',
};
const pulse = (b: number, sharp = 6) => Math.pow(Math.max(0, Math.cos(TAU * b)), sharp); // 1 on each beat

type YFn = (x: number) => number;

/** Five-line staff ribbon: centre y(x), half-width spread(x). Optional fill between the outer lines. */
function ribbon(g: CanvasRenderingContext2D, W: number, y: YFn, spread: YFn, line: string, lw: number, fill?: string | CanvasGradient) {
  const step = Math.max(3, Math.round(W / 220));
  if (fill) {
    g.fillStyle = fill;
    g.beginPath();
    for (let x = 0; x <= W + step; x += step) { const yy = y(x) - spread(x) * 2; if (x) g.lineTo(x, yy); else g.moveTo(x, yy); }
    for (let x = W + step; x >= 0; x -= step) g.lineTo(x, y(x) + spread(x) * 2);
    g.closePath(); g.fill();
  }
  g.strokeStyle = line; g.lineWidth = lw; g.lineCap = 'round';
  for (let k = -2; k <= 2; k++) {
    g.beginPath();
    for (let x = 0; x <= W + step; x += step) { const yy = y(x) + spread(x) * k; if (x) g.lineTo(x, yy); else g.moveTo(x, yy); }
    g.stroke();
  }
}

/** Sound rings: n circles, the whole set opens outward once per beat (seamless). */
function rings(g: CanvasRenderingContext2D, x: number, y: number, r0: number, gap: number, n: number, color: string, b: number, lw: number, energy: number) {
  const ph = ((b % 1) + 1) % 1;
  g.strokeStyle = color; g.lineWidth = lw;
  for (let i = 0; i < n; i++) {
    const t = (i + ph * energy) / n;
    g.globalAlpha = Math.max(0, 1 - t) * 0.9;
    g.beginPath(); g.arc(x, y, r0 + gap * (i + ph * energy), 0, TAU); g.stroke();
  }
  g.globalAlpha = 1;
}

/** A note head (tilted oval) with a short stem. */
function note(g: CanvasRenderingContext2D, x: number, y: number, s: number, color: string, stem = true, open = false) {
  g.save(); g.translate(x, y); g.rotate(-0.38);
  g.fillStyle = color; g.strokeStyle = color; g.lineWidth = Math.max(1.2, s * 0.18);
  g.beginPath(); g.ellipse(0, 0, s * 0.62, s * 0.44, 0, 0, TAU);
  if (open) g.stroke(); else g.fill();
  g.restore();
  if (stem) { g.strokeStyle = color; g.lineWidth = Math.max(1.2, s * 0.13); g.beginPath(); g.moveTo(x + s * 0.55, y - s * 0.15); g.lineTo(x + s * 0.55, y - s * 2.3); g.stroke(); }
}

/** Halftone screen: dot radius from 0..1 by `amount(x, y)`. */
function halftone(g: CanvasRenderingContext2D, W: number, H: number, color: string, cell: number, amount: (x: number, y: number) => number) {
  g.fillStyle = color;
  for (let y = cell / 2; y < H; y += cell) {
    const off = (Math.round(y / cell) % 2) * cell / 2;
    for (let x = cell / 2 - off; x < W + cell; x += cell) {
      const a = amount(x, y);
      if (a <= 0.04) continue;
      g.beginPath(); g.arc(x, y, Math.min(1, a) * cell * 0.42, 0, TAU); g.fill();
    }
  }
}

const rgba = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

// ── scenes ──────────────────────────────────────────────────────────────

function home(g: CanvasRenderingContext2D, W: number, H: number, b: number, o: SceneOpts) {
  const e = 0.6 + 0.4 * (o.energy ?? 1);
  g.fillStyle = PAL.paper; g.fillRect(0, 0, W, H);
  // three colour washes = the three scenes, overlapping (multiply)
  g.save(); g.globalCompositeOperation = 'multiply';
  const R = Math.min(W * 0.14, H * 0.33);
  const spots: Array<[number, number, string]> = [[0.71, 0.4, PAL.amber], [0.79, 0.6, PAL.violet], [0.64, 0.6, PAL.wine]];
  spots.forEach(([fx, fy, c], i) => {
    const dx = Math.cos(TAU * b / 32 + i * 2.1) * R * 0.08, dy = Math.sin(TAU * b / 32 + i * 2.1) * R * 0.08;
    g.fillStyle = rgba(c, 0.26); g.beginPath(); g.arc(W * fx + dx, H * fy + dy, R, 0, TAU); g.fill();
  });
  g.restore();
  rings(g, W * 0.71, H * 0.53, R * 1.25, R * 0.14, 4, rgba(PAL.ink, 0.35), b, 1.2, e);
  halftone(g, W, H, rgba(PAL.ink, 0.12), 10, (x, y) => (y / H) * 0.9 - (x / W) * 0.5);
  // the staff ribbon: one long phrase across the picture
  const k = TAU / W;
  const y: YFn = (x) => H * 0.6 + Math.sin(k * x * 1 + TAU * b / 16) * H * 0.12 * e + Math.sin(k * x * 2 - TAU * b / 8) * H * 0.03;
  const sp: YFn = (x) => H * (0.022 + 0.008 * Math.sin(k * x + TAU * b / 16 + 1));
  ribbon(g, W, y, sp, rgba(PAL.ink, 0.85), 1.4);
  // notes ride the ribbon, each hops on its beat
  const cols = [PAL.wine, PAL.amber, PAL.violet, PAL.ink, PAL.mint];
  const n = W > 600 ? 5 : 3;
  for (let i = 0; i < n; i++) {
    const x = W * (0.12 + i * (0.76 / (n - 1)));
    const lineIdx = [1, -1, 0, 2, -2][i];
    const hop = pulse(b + i * 0.25, 10) * H * 0.04 * e;
    note(g, x, y(x) + sp(x) * lineIdx - hop, Math.max(7, H * 0.035), cols[i]);
  }
}

function jazz(g: CanvasRenderingContext2D, W: number, H: number, b: number, o: SceneOpts) {
  const e = 0.6 + 0.4 * (o.energy ?? 1);
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#2a1b26'); bg.addColorStop(1, '#4a2331');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  // the lamp: warm halftone light with sound rings
  const lx = W * 0.78, ly = H * 0.24, lr = Math.min(W, H) * 0.12;
  halftone(g, W, H, rgba('#f2c47a', 0.55), 9, (x, y) => 1 - Math.hypot(x - lx, (y - ly) * 1.3) / (Math.min(W, H) * 0.6));
  g.fillStyle = '#f6d79a'; g.beginPath(); g.arc(lx, ly, lr * 0.55, 0, TAU); g.fill();
  rings(g, lx, ly, lr * 0.7, lr * 0.28, 4, rgba('#f6d79a', 0.6), b, 1.2, e);
  // the wine: a staff ribbon filled with wine, flowing
  const k = TAU / W;
  const y: YFn = (x) => H * 0.7 + Math.sin(k * x + TAU * b / 16) * H * 0.07 * e + Math.sin(2 * k * x - TAU * b / 8) * H * 0.02;
  const sp: YFn = (x) => H * (0.035 + 0.012 * Math.sin(k * x * 2 + TAU * b / 16));
  const wine = g.createLinearGradient(0, H * 0.5, 0, H);
  wine.addColorStop(0, '#b23c4a'); wine.addColorStop(1, '#6e1f2b');
  ribbon(g, W, y, sp, 'rgba(250,214,220,.7)', 1.3, wine);
  // the glass: line drawing, wine level tilting with the beat
  const gx = W * 0.22, gy = H * 0.16, gw = Math.min(W * 0.13, H * 0.3), gh = gw * 1.1;
  const tilt = Math.sin(TAU * b / 4) * 0.05 * e;
  g.save(); g.translate(gx, gy);
  const bowl = () => { g.beginPath(); g.moveTo(-gw / 2, 0); g.bezierCurveTo(-gw / 2, gh * 0.8, -gw * 0.15, gh, 0, gh); g.bezierCurveTo(gw * 0.15, gh, gw / 2, gh * 0.8, gw / 2, 0); };
  g.save(); bowl(); g.closePath(); g.clip();
  g.fillStyle = 'rgba(178,60,74,.9)'; g.save(); g.translate(0, gh * 0.5); g.rotate(tilt); g.fillRect(-gw, 0, gw * 2, gh); g.restore();
  g.restore();
  g.strokeStyle = '#f3e6dc'; g.lineWidth = Math.max(1.4, gw * 0.03);
  bowl(); g.stroke();
  g.beginPath(); g.moveTo(0, gh); g.lineTo(0, gh * 1.85); g.moveTo(-gw * 0.3, gh * 1.88); g.lineTo(gw * 0.3, gh * 1.88); g.stroke();
  g.restore();
  // lemon slices floating on the wine (line drawing + translucent segments), turning slowly
  const lemons: Array<[number, number, number]> = [[0.47, 0.012, 0], [0.66, 0.009, 1], [0.88, 0.011, 2]];
  for (const [fx, fr, i] of lemons) {
    if (W < 360 && i === 1) continue;
    const r = Math.min(W, H * 1.7) * fr * 6.2;
    const x = W * fx, yy = y(x) - sp(x) * 2.2;
    g.save(); g.translate(x, yy); g.rotate(TAU * b / 64 + i);
    g.fillStyle = 'rgba(246,205,90,.92)'; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
    g.strokeStyle = '#fff3c4'; g.lineWidth = Math.max(1, r * 0.06);
    for (let s = 0; s < 8; s++) { g.beginPath(); g.moveTo(0, 0); const a = s * TAU / 8; g.lineTo(Math.cos(a) * r * 0.82, Math.sin(a) * r * 0.82); g.stroke(); }
    g.beginPath(); g.arc(0, 0, r * 0.84, 0, TAU); g.stroke();
    g.strokeStyle = '#d99a1e'; g.lineWidth = Math.max(1, r * 0.08); g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke();
    g.restore();
  }
  // a few leaves: outline + vein, translucent green
  const leaf = (x: number, yy: number, s: number, a: number) => {
    g.save(); g.translate(x, yy); g.rotate(a);
    g.fillStyle = 'rgba(95,196,168,.55)'; g.strokeStyle = '#bfeadd'; g.lineWidth = Math.max(1, s * 0.025);
    g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(s * 0.5, -s * 0.34, s, 0); g.quadraticCurveTo(s * 0.5, s * 0.34, 0, 0); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(s * 0.06, 0); g.lineTo(s * 0.86, 0); g.stroke();
    g.restore();
  };
  const ls = Math.min(W, H) * 0.17, sway = Math.sin(TAU * b / 16) * 0.12;
  leaf(W * 0.4, H * 0.3, ls, -0.55 + sway);
  leaf(W * 0.4, H * 0.3, ls * 0.75, 0.35 + sway);
  if (W > 360) leaf(W * 0.58, H * 0.2, ls * 0.6, -2 - sway);
  // a note drifting up from the glass on the beat
  const nb = (b % 4) / 4;
  g.globalAlpha = Math.min(1, (1 - nb) * 1.5);
  note(g, gx + gw * 0.85, gy + gh * 0.55 - nb * H * 0.14, Math.max(6, H * 0.03), '#f3e6dc');
  g.globalAlpha = 1;
}

function fest(g: CanvasRenderingContext2D, W: number, H: number, b: number, o: SceneOpts) {
  const e = 0.6 + 0.4 * (o.energy ?? 1);
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#d9643a'); sky.addColorStop(0.5, '#f0a25a'); sky.addColorStop(0.85, '#f7cf94');
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  halftone(g, W, H, 'rgba(120,40,30,.22)', 10, (_x, y) => 0.9 - (y / H) * 1.6);
  // pale gold sun, and sound rings opening on every beat
  const sx = W * 0.66, sy = H * 0.5, sr = Math.min(W * 0.12, H * 0.22);
  g.fillStyle = '#fbe6a6'; g.beginPath(); g.arc(sx, sy, sr * (1 + 0.03 * pulse(b, 8) * e), 0, TAU); g.fill();
  rings(g, sx, sy, sr * 1.15, sr * 0.3, 5, 'rgba(251,230,166,.85)', b, 1.6, e);
  // the sea: three staff ribbons, nearest last; each fills down to the bottom
  const k = TAU / W;
  const periods = W > H * 1.8 ? 2 : 1;
  const layers: Array<[number, number, string, string, number]> = [
    [0.74, 0.04, 'rgba(46,120,128,.55)', 'rgba(220,240,236,.55)', 1],
    [0.82, 0.055, 'rgba(32,96,110,.8)', 'rgba(220,240,236,.7)', 2],
    [0.9, 0.07, '#173f52', 'rgba(240,250,246,.85)', 3],
  ];
  for (const [base, amp, fill, line, n] of layers) {
    const y: YFn = (x) => H * base + Math.sin(k * periods * x + TAU * b * n / 16 + n) * H * amp * e;
    const sp: YFn = () => H * 0.012;
    g.fillStyle = fill;
    g.beginPath(); g.moveTo(0, H);
    const step = Math.max(3, Math.round(W / 220));
    for (let x = 0; x <= W + step; x += step) g.lineTo(x, y(x) - sp(x) * 2);
    g.lineTo(W, H); g.closePath(); g.fill();
    ribbon(g, W, y, sp, line, 1.2);
  }
  // notes leap out of the front wave, one per beat
  const yFront: YFn = (x) => H * 0.9 + Math.sin(k * periods * x + TAU * b * 3 / 16 + 3) * H * 0.07 * e;
  for (let i = 0; i < 4; i++) {
    const ph = (((b - i) % 4) + 4) % 4 / 4; // each note's own 4-beat arc
    if (ph > 0.6) continue;
    const x = W * (0.12 + i * 0.13);
    const hgt = Math.sin(Math.PI * ph / 0.6) * H * 0.18 * e;
    note(g, x, yFront(x) - H * 0.03 - hgt, Math.max(6, H * 0.03), '#fff6df');
  }
}

function isekai(g: CanvasRenderingContext2D, W: number, H: number, b: number, o: SceneOpts) {
  const e = 0.6 + 0.4 * (o.energy ?? 1);
  const sky = g.createLinearGradient(0, H, W * 0.4, 0);
  sky.addColorStop(0, '#b9a7ea'); sky.addColorStop(0.5, '#5a43a6'); sky.addColorStop(1, '#22184a');
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  halftone(g, W, H, 'rgba(143,232,204,.18)', 11, (x, y) => (x / W) * 0.8 - (y / H) * 0.3);
  // magic circle (line drawing) seen at an angle, turning
  const cx = W * 0.66, cy = H * 0.62, R = Math.min(W * 0.28, H * 0.42);
  g.save(); g.translate(cx, cy); g.scale(1, 0.55);
  g.strokeStyle = 'rgba(143,232,204,.9)'; g.lineWidth = Math.max(1.4, R * 0.015);
  for (const f of [1, 0.86, 0.5]) { g.beginPath(); g.arc(0, 0, R * f, 0, TAU); g.stroke(); }
  g.save(); g.rotate(TAU * b / 64);
  for (let k = 0; k < 2; k++) {
    g.beginPath();
    for (let i = 0; i <= 3; i++) { const a = i * TAU / 3 + k * Math.PI; const x = Math.cos(a) * R * 0.84, y = Math.sin(a) * R * 0.84; if (i) g.lineTo(x, y); else g.moveTo(x, y); }
    g.stroke();
  }
  // five-line staff bent into the ring, with notes on it
  g.strokeStyle = 'rgba(214,200,245,.7)'; g.lineWidth = 1;
  for (let l = 0; l < 5; l++) { g.beginPath(); g.arc(0, 0, R * (0.88 + l * 0.024), 0, TAU); g.stroke(); }
  g.restore();
  g.save(); g.rotate(-TAU * b / 32);
  for (let i = 0; i < 8; i++) { const a = i * TAU / 8; g.save(); g.scale(1, 1 / 0.55); note(g, Math.cos(a) * R * 0.93, Math.sin(a) * R * 0.93 * 0.55, Math.max(4, R * 0.04), i % 2 ? '#f6d36b' : '#8fe8cc', false); g.restore(); }
  g.restore();
  g.restore();
  // light rising from the circle
  const beam = g.createLinearGradient(0, cy, 0, 0);
  beam.addColorStop(0, 'rgba(143,232,204,.25)'); beam.addColorStop(1, 'rgba(143,232,204,0)');
  g.fillStyle = beam;
  g.beginPath(); g.moveTo(cx - R * 0.5, cy); g.lineTo(cx - R * 0.25, 0); g.lineTo(cx + R * 0.25, 0); g.lineTo(cx + R * 0.5, cy); g.closePath(); g.fill();
  // gems rising diagonally: faceted outlines with translucent fills (positions repeat every 16 beats)
  const cols = ['#8fe8cc', '#d6c8f5', '#f6d36b', '#f29bb0'];
  for (let i = 0; i < 9; i++) {
    const ph = (((b / 16 + i / 9) % 1) + 1) % 1;
    const x = ((i * 0.37 + ph * 0.35) % 1) * W;
    const y = H * (1.1 - ph * 1.25);
    const s = Math.min(W, H) * (0.03 + (i % 3) * 0.012) * e;
    g.save(); g.translate(x, y); g.rotate(ph * Math.PI);
    g.globalAlpha = Math.min(1, ph * 4, (1 - ph) * 4);
    g.fillStyle = rgba(cols[i % 4], 0.45); g.strokeStyle = cols[i % 4]; g.lineWidth = Math.max(1, s * 0.08);
    g.beginPath(); g.moveTo(0, -s); g.lineTo(s * 0.6, -s * 0.2); g.lineTo(s * 0.35, s); g.lineTo(-s * 0.35, s); g.lineTo(-s * 0.6, -s * 0.2); g.closePath(); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(-s * 0.6, -s * 0.2); g.lineTo(s * 0.6, -s * 0.2); g.moveTo(0, -s); g.lineTo(-s * 0.2, -s * 0.2); g.lineTo(0, s); g.lineTo(s * 0.2, -s * 0.2); g.lineTo(0, -s); g.stroke();
    g.restore();
  }
  g.globalAlpha = 1;
  // twinkles on the beat
  for (let i = 0; i < 12; i++) {
    const x = ((i * 0.6180339) % 1) * W, y = ((i * 0.41421) % 1) * H * 0.55;
    const tw = pulse(b + i * 0.5, 6);
    const s = Math.min(W, H) * 0.012 * (0.5 + tw);
    g.strokeStyle = `rgba(246,243,238,${(0.3 + 0.6 * tw).toFixed(3)})`; g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(x - s * 1.6, y); g.lineTo(x + s * 1.6, y); g.moveTo(x, y - s * 1.6); g.lineTo(x, y + s * 1.6); g.stroke();
  }
}

function citypop(g: CanvasRenderingContext2D, W: number, H: number, b: number, o: SceneOpts) {
  const e = 0.6 + 0.4 * (o.energy ?? 1);
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#7cc4f0'); sky.addColorStop(1, '#d8f0fa');
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  const sx = W * 0.3, sy = H * 0.38, sr = Math.min(W * 0.1, H * 0.2);
  g.fillStyle = '#ffd34d'; g.beginPath(); g.arc(sx, sy, sr, 0, TAU); g.fill();
  rings(g, sx, sy, sr * 1.15, sr * 0.3, 4, 'rgba(255,255,255,.8)', b, 1.4, e);
  const k = TAU / W;
  const y: YFn = (x) => H * 0.78 + Math.sin(k * 2 * x + TAU * b / 16) * H * 0.04 * e;
  g.fillStyle = '#2f7fb8'; g.beginPath(); g.moveTo(0, H);
  for (let x = 0; x <= W + 4; x += 4) g.lineTo(x, y(x) - H * 0.03);
  g.lineTo(W, H); g.closePath(); g.fill();
  ribbon(g, W, y, () => H * 0.012, 'rgba(255,255,255,.75)', 1.2);
  // the road: dashes moving one dash per beat
  g.fillStyle = '#2b2f3a'; g.fillRect(0, H * 0.9, W, H * 0.1);
  g.fillStyle = '#fbe6a6';
  const dash = W / 8;
  for (let i = -1; i < 9; i++) g.fillRect(i * dash - (b % 1) * dash, H * 0.945, dash * 0.5, H * 0.012);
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
