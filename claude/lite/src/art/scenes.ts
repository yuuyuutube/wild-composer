/**
 * Scene illustrations (Canvas 2D, original drawing code). Flat, overprinted shapes on warm paper
 * with a grain overlay, after the user's own "color surfers" artwork: three wave layers, a striped
 * sun, circle / square / triangle shapes with offset shadows.
 *
 * Time is in BEATS. While a scene's music plays, the UI passes the audio position in beats, so
 * waves, wine and magic move with the music; idle, it passes a slow drift. Every motion is
 * periodic in 16 beats and every horizontal pattern has a whole number of periods across the
 * width, so loops never jump and the picture has no seam.
 */
import type { GenreId } from '../music/types';

export type SceneId = GenreId | 'home';
export interface SceneOpts { energy?: number; variant?: number }

const TAU = Math.PI * 2;
export const PAL = {
  sky: '#f1e6d2', sun: '#f3c48d', foam: '#fbf3e3', ink: '#232b3a',
  wave: ['#b7d6cb', '#4b9790', '#1d5a62'], coral: '#e5533d', mustard: '#f0b43c', pink: '#ef9c94',
};

const smooth = (x: number) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };

let grainTile: HTMLCanvasElement | null = null;
function grain(g: CanvasRenderingContext2D, W: number, H: number, alpha: number) {
  if (typeof document === 'undefined') return;
  if (!grainTile) {
    grainTile = document.createElement('canvas');
    grainTile.width = grainTile.height = 128;
    const x = grainTile.getContext('2d')!;
    const id = x.createImageData(128, 128);
    let s = 7;
    const r = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    for (let i = 0; i < id.data.length; i += 4) { const v = 110 + r() * 145; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = r() * 70; }
    x.putImageData(id, 0, 0);
  }
  g.save();
  g.globalAlpha = alpha;
  g.globalCompositeOperation = 'overlay';
  g.fillStyle = g.createPattern(grainTile, 'repeat')!;
  g.fillRect(0, 0, W, H);
  g.restore();
}

/** Wave surface: whole periods across the width (seamless), one swell per bar. */
function surf(x: number, b: number, layer: number, W: number, base: number, amp: number, periods: number) {
  const k = (TAU * periods) / W * (layer === 2 ? 1 : layer === 1 ? 1 : 1);
  const n = layer === 2 ? 1 : layer === 1 ? 2 : 3; // different but whole-number speeds
  const th = k * x * (layer === 0 ? 1 : 1) + (TAU * b * n) / 16 + layer * 1.3;
  const c = Math.pow((1 + Math.sin(th)) / 2, 1.7);
  const A = amp * (layer === 2 ? 1 : layer === 1 ? 0.65 : 0.4);
  const y0 = base - (2 - layer) * amp * 0.55;
  return y0 - A * c - A * 0.08 * Math.sin(2 * k * x - (TAU * b) / 8 + layer);
}

function waves(g: CanvasRenderingContext2D, W: number, H: number, b: number, base: number, amp: number, periods: number, colors = PAL.wave, foam = true) {
  const step = Math.max(3, Math.round(W / 240));
  for (let L = 0; L < 3; L++) {
    g.fillStyle = colors[L];
    g.beginPath();
    g.moveTo(0, H);
    for (let x = 0; x <= W + step; x += step) g.lineTo(x, surf(x, b, L, W, base, amp, periods));
    g.lineTo(W, H);
    g.closePath();
    g.fill();
    if (L === 2 && foam) {
      g.strokeStyle = PAL.foam;
      g.lineCap = 'round';
      const k = (TAU * periods) / W;
      for (let x = 0; x <= W; x += step) {
        const th = k * x + (TAU * b) / 16 + 2.6;
        const crest = smooth((Math.pow((1 + Math.sin(th)) / 2, 1.7) - 0.6) / 0.3);
        if (crest < 0.05) continue;
        g.globalAlpha = crest;
        g.lineWidth = 1.5 + 3 * crest * (amp / 40);
        g.beginPath();
        g.moveTo(x, surf(x, b, 2, W, base, amp, periods) + 2);
        g.lineTo(x + step, surf(x + step, b, 2, W, base, amp, periods) + 2);
        g.stroke();
      }
      g.globalAlpha = 1;
    }
  }
}

function stripedSun(g: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string, stripe: string) {
  g.fillStyle = fill;
  g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  g.save();
  g.beginPath(); g.arc(x, y, r, 0, TAU); g.clip();
  g.fillStyle = stripe;
  for (let k = 0; k < 4; k++) g.fillRect(x - r, y + r * (0.15 + k * 0.22), r * 2, r * 0.06 * (k + 1));
  g.restore();
}

function shadowed(g: CanvasRenderingContext2D, off: number, dark: string, color: string, path: () => void) {
  g.save(); g.translate(off, off); g.fillStyle = dark; path(); g.fill(); g.restore();
  g.fillStyle = color; path(); g.fill();
}

function rider(g: CanvasRenderingContext2D, kind: 'disc' | 'square' | 'tri', x: number, y: number, s: number, ang: number, color: string) {
  const off = Math.max(2, s * 0.07);
  g.save(); g.translate(x, y); g.rotate(ang);
  if (kind === 'disc') {
    const r = s / 2;
    shadowed(g, off, '#7a2a20', color, () => { g.beginPath(); g.arc(0, -r, r, 0, TAU); });
    g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(-r * 0.9, -r * 1.12, r * 1.8, r * 0.24);
  } else if (kind === 'square') {
    const h = s * 0.9;
    shadowed(g, off, '#7c5a17', color, () => { g.beginPath(); g.roundRect(-h / 2, -h, h, h, h * 0.08); });
    g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = Math.max(1, s * 0.035);
    g.beginPath(); g.roundRect(-h * 0.3, -h * 0.8, h * 0.6, h * 0.6, h * 0.04); g.stroke();
  } else {
    const t = s * 1.05, hh = t * 0.87;
    shadowed(g, off, '#0d1117', color, () => { g.beginPath(); g.moveTo(0, -hh); g.lineTo(t / 2, 0); g.lineTo(-t / 2, 0); g.closePath(); });
    g.fillStyle = PAL.mustard; g.beginPath(); g.moveTo(0, -hh * 0.5); g.lineTo(t * 0.12, -hh * 0.3); g.lineTo(-t * 0.12, -hh * 0.3); g.closePath(); g.fill();
  }
  g.restore();
}

// ── scenes ──────────────────────────────────────────────────────────────

function home(g: CanvasRenderingContext2D, W: number, H: number, b: number, o: SceneOpts) {
  g.fillStyle = PAL.sky; g.fillRect(0, 0, W, H);
  const sr = Math.min(W * 0.11, H * 0.32);
  stripedSun(g, W * 0.78, H * 0.38, sr, PAL.sun, 'rgba(241,230,210,.6)');
  const amp = H * 0.12 * (0.75 + 0.25 * (o.energy ?? 1));
  const periods = W > H * 2.4 ? 2 : 1;
  const base = H * 0.86;
  waves(g, W, H, b, base, amp, periods);
  const kinds: Array<['disc' | 'square' | 'tri', string, number]> = [['disc', PAL.coral, 0.22], ['square', PAL.mustard, 0.46], ['tri', PAL.ink, 0.64]];
  const s = Math.min(H * 0.17, W * 0.06);
  for (const [kind, color, fx] of kinds) {
    const x = W * fx + Math.cos((TAU * b) / 16 + fx * 9) * s * 0.3;
    const y = surf(x, b, 2, W, base, amp, periods);
    const e = 3;
    const ang = Math.atan2(surf(x + e, b, 2, W, base, amp, periods) - surf(x - e, b, 2, W, base, amp, periods), 2 * e);
    rider(g, kind, x, y + 2, s, ang, color);
  }
}

function fest(g: CanvasRenderingContext2D, W: number, H: number, b: number, o: SceneOpts) {
  // orange dusk: one smooth gradient (no stepped bands)
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#ee8a4f'); sky.addColorStop(0.45, '#f4b072'); sky.addColorStop(0.8, '#f6d2a2'); sky.addColorStop(1, '#f6d9b0');
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  const sr = Math.min(W * 0.16, H * 0.27);
  const pulse = 1 + 0.025 * Math.pow(Math.max(0, Math.cos((TAU * b) / 4)), 8) * (o.energy ?? 1);
  stripedSun(g, W * 0.68, H * 0.42, sr * pulse, '#f7e3a4', 'rgba(244,176,114,.55)');
  // far stage lights: three thin beams that sway with the bar
  g.save();
  g.globalAlpha = 0.18;
  for (let i = 0; i < 3; i++) {
    const x0 = W * (0.15 + i * 0.13), a = Math.sin((TAU * b) / 16 + i * 2) * 0.25 - 0.1;
    g.fillStyle = '#fbf3e3';
    g.beginPath(); g.moveTo(x0, H * 0.78); g.lineTo(x0 + Math.sin(a - 0.06) * H, H * 0.78 - Math.cos(a - 0.06) * H); g.lineTo(x0 + Math.sin(a + 0.06) * H, H * 0.78 - Math.cos(a + 0.06) * H); g.closePath(); g.fill();
  }
  g.restore();
  const amp = H * 0.13 * (0.7 + 0.3 * (o.energy ?? 1));
  const base = H * 0.88;
  const periods = W > H * 1.8 ? 2 : 1;
  waves(g, W, H, b, base, amp, periods);
  const s = Math.min(H * 0.16, W * 0.09);
  const kinds: Array<['disc' | 'square' | 'tri', string, number]> = [['disc', PAL.coral, 0.2], ['tri', PAL.ink, 0.42]];
  if (W > 320) kinds.push(['square', PAL.mustard, 0.86]);
  for (const [kind, color, fx] of kinds) {
    const x = W * fx;
    const jump = Math.max(0, Math.sin((TAU * (b - fx * 8)) / 8)) ** 6 * s * 0.6 * (o.energy ?? 1);
    const y = surf(x, b, 2, W, base, amp, periods) - jump;
    rider(g, kind, x, y + 2, s, Math.sin((TAU * b) / 8 + fx) * 0.15, color);
  }
}

function jazz(g: CanvasRenderingContext2D, W: number, H: number, b: number, o: SceneOpts) {
  g.fillStyle = '#f3e4cf'; g.fillRect(0, 0, W, H);
  // lamp glow
  g.fillStyle = '#f3c48d';
  g.beginPath(); g.arc(W * 0.8, H * 0.28, Math.min(W, H) * 0.2, 0, TAU); g.fill();
  g.fillStyle = 'rgba(243,228,207,.5)';
  for (let k = 0; k < 3; k++) g.fillRect(W * 0.8 - Math.min(W, H) * 0.2, H * 0.28 + Math.min(W, H) * (0.05 + k * 0.06), Math.min(W, H) * 0.4, Math.min(W, H) * 0.012 * (k + 1));
  // flowing wine: two ribbons, whole periods across the width
  const e = 0.7 + 0.3 * (o.energy ?? 1);
  const ribbon = (y0: number, amp: number, thick: number, color: string, speed: number, ph: number) => {
    const step = Math.max(3, Math.round(W / 200));
    const k = (TAU * 1) / W;
    const y = (x: number) => y0 + amp * Math.sin(k * x + (TAU * b * speed) / 16 + ph) + amp * 0.25 * Math.sin(2 * k * x - (TAU * b) / 8 + ph);
    const t = (x: number) => thick * (0.75 + 0.25 * Math.sin(k * x * 2 + (TAU * b) / 16 + ph));
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(0, y(0) - t(0) / 2);
    for (let x = 0; x <= W + step; x += step) g.lineTo(x, y(x) - t(x) / 2);
    for (let x = W + step; x >= 0; x -= step) g.lineTo(x, y(x) + t(x) / 2);
    g.closePath(); g.fill();
  };
  ribbon(H * 0.7, H * 0.08 * e, H * 0.2, '#5e1a2a', 1, 0.4);
  ribbon(H * 0.66, H * 0.09 * e, H * 0.15, '#9c2c3d', 1, 0);
  ribbon(H * 0.62, H * 0.06 * e, H * 0.035, '#c9545e', 2, 0.8);
  // glass (outline + wine level that tilts with the beat)
  const gx = W * 0.2, gy = H * 0.2, gw = Math.min(W * 0.12, H * 0.32), gh = gw * 1.05;
  const tilt = Math.sin((TAU * b) / 4) * 0.04 * e;
  g.save(); g.translate(gx, gy);
  g.fillStyle = 'rgba(35,43,58,.18)';
  g.beginPath(); g.ellipse(gw * 0.08, gh * 1.95 + 4, gw * 0.42, gw * 0.07, 0, 0, TAU); g.fill();
  g.save(); g.beginPath(); g.moveTo(-gw / 2, 0); g.quadraticCurveTo(-gw / 2, gh, 0, gh); g.quadraticCurveTo(gw / 2, gh, gw / 2, 0); g.closePath(); g.clip();
  g.fillStyle = '#9c2c3d'; g.save(); g.translate(0, gh * 0.48); g.rotate(tilt); g.fillRect(-gw, 0, gw * 2, gh); g.restore();
  g.restore();
  g.strokeStyle = PAL.ink; g.lineWidth = Math.max(1.5, gw * 0.035);
  g.beginPath(); g.moveTo(-gw / 2, 0); g.quadraticCurveTo(-gw / 2, gh, 0, gh); g.quadraticCurveTo(gw / 2, gh, gw / 2, 0); g.stroke();
  g.beginPath(); g.moveTo(0, gh); g.lineTo(0, gh * 1.9); g.moveTo(-gw * 0.32, gh * 1.92); g.lineTo(gw * 0.32, gh * 1.92); g.stroke();
  g.restore();
  // lemon slices, turning slowly on the wine
  const lemons = [[0.48, 0.58, 0.075, 0], [0.66, 0.74, 0.055, 1], [0.88, 0.6, 0.065, 2]] as const;
  for (const [fx, fy, fr, i] of lemons) {
    if (W < 360 && i === 1) continue;
    const r = Math.min(W, H * 1.6) * fr;
    const x = W * fx, y = H * fy + Math.sin((TAU * b) / 8 + i) * H * 0.02 * e;
    const rot = (TAU * b) / 64 + i;
    g.save(); g.translate(x, y); g.rotate(rot);
    g.fillStyle = 'rgba(94,26,42,.5)'; g.beginPath(); g.arc(r * 0.08, r * 0.08, r, 0, TAU); g.fill();
    g.fillStyle = PAL.mustard; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
    g.fillStyle = '#f9e7a8'; g.beginPath(); g.arc(0, 0, r * 0.84, 0, TAU); g.fill();
    g.fillStyle = '#f6d36b';
    for (let k = 0; k < 8; k++) { g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, r * 0.76, (k * TAU) / 8 + 0.07, ((k + 1) * TAU) / 8 - 0.07); g.closePath(); g.fill(); }
    g.restore();
  }
  // a few leaves
  const leaf = (x: number, y: number, s: number, a: number, c: string) => {
    g.save(); g.translate(x, y); g.rotate(a);
    g.fillStyle = c; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(s * 0.5, -s * 0.35, s, 0); g.quadraticCurveTo(s * 0.5, s * 0.35, 0, 0); g.fill();
    g.strokeStyle = 'rgba(251,243,227,.6)'; g.lineWidth = Math.max(1, s * 0.03); g.beginPath(); g.moveTo(s * 0.08, 0); g.lineTo(s * 0.85, 0); g.stroke();
    g.restore();
  };
  const ls = Math.min(W, H) * 0.16;
  const sway = Math.sin((TAU * b) / 16) * 0.12;
  leaf(W * 0.38, H * 0.24, ls, -0.5 + sway, PAL.wave[1]);
  leaf(W * 0.38, H * 0.24, ls * 0.8, 0.4 + sway, PAL.wave[2]);
  if (W > 360) leaf(W * 0.58, H * 0.18, ls * 0.6, -1.9 - sway, PAL.wave[1]);
}

function isekai(g: CanvasRenderingContext2D, W: number, H: number, b: number, o: SceneOpts) {
  const sky = g.createLinearGradient(0, 0, W * 0.3, H);
  sky.addColorStop(0, '#2e2350'); sky.addColorStop(0.55, '#5a4590'); sky.addColorStop(1, '#a995d6');
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  const e = 0.7 + 0.3 * (o.energy ?? 1);
  // magic circle (turns one full step per 16 beats)
  const cx = W * 0.66, cy = H * 0.56, R = Math.min(W * 0.3, H * 0.42);
  g.save(); g.translate(cx, cy); g.scale(1, 0.62);
  g.strokeStyle = 'rgba(143,227,200,.85)'; g.lineWidth = Math.max(1.5, R * 0.018);
  g.beginPath(); g.arc(0, 0, R, 0, TAU); g.stroke();
  g.strokeStyle = 'rgba(214,200,245,.7)';
  g.beginPath(); g.arc(0, 0, R * 0.82, 0, TAU); g.stroke();
  g.save(); g.rotate((TAU * b) / 64);
  g.strokeStyle = 'rgba(143,227,200,.6)';
  for (let k = 0; k < 2; k++) {
    g.beginPath();
    for (let i = 0; i <= 3; i++) { const a = (i * TAU) / 3 + k * Math.PI; const x = Math.cos(a) * R * 0.8, y = Math.sin(a) * R * 0.8; if (i) g.lineTo(x, y); else g.moveTo(x, y); }
    g.stroke();
  }
  g.restore();
  g.save(); g.rotate(-(TAU * b) / 32);
  for (let i = 0; i < 12; i++) {
    const a = (i * TAU) / 12; const x = Math.cos(a) * R * 0.91, y = Math.sin(a) * R * 0.91;
    g.fillStyle = i % 3 === 0 ? '#f0b43c' : 'rgba(143,227,200,.9)';
    g.save(); g.translate(x, y); g.rotate(a);
    if (i % 2) g.fillRect(-R * 0.025, -R * 0.025, R * 0.05, R * 0.05);
    else { g.beginPath(); g.moveTo(0, -R * 0.035); g.lineTo(R * 0.03, R * 0.025); g.lineTo(-R * 0.03, R * 0.025); g.closePath(); g.fill(); }
    g.restore();
  }
  g.restore();
  g.restore();
  // light column from the circle
  g.fillStyle = 'rgba(143,227,200,.12)';
  g.beginPath(); g.moveTo(cx - R * 0.55, cy); g.lineTo(cx - R * 0.2, 0); g.lineTo(cx + R * 0.2, 0); g.lineTo(cx + R * 0.55, cy); g.closePath(); g.fill();
  // gems rising diagonally (positions wrap every 16 beats)
  const gems = 9;
  const cols = ['#8fe3c8', '#ef9c94', '#f0b43c', '#d6c8f5'];
  for (let i = 0; i < gems; i++) {
    const ph = ((b / 16 + i / gems) % 1 + 1) % 1;
    const x = ((i * 0.37 + ph * 0.35) % 1) * W;
    const y = H * (1.1 - ph * 1.25);
    const s = Math.min(W, H) * (0.035 + (i % 3) * 0.012) * e;
    const rot = ph * TAU * 0.5;
    g.save(); g.translate(x, y); g.rotate(rot);
    g.globalAlpha = Math.min(1, ph * 4, (1 - ph) * 4);
    shadowed(g, s * 0.18, 'rgba(20,14,40,.55)', cols[i % 4], () => { g.beginPath(); g.moveTo(0, -s); g.lineTo(s * 0.62, 0); g.lineTo(0, s); g.lineTo(-s * 0.62, 0); g.closePath(); });
    g.fillStyle = 'rgba(255,255,255,.45)'; g.beginPath(); g.moveTo(0, -s); g.lineTo(s * 0.2, -s * 0.1); g.lineTo(-s * 0.2, -s * 0.1); g.closePath(); g.fill();
    g.restore();
  }
  g.globalAlpha = 1;
  // twinkles on the beat
  for (let i = 0; i < 14; i++) {
    const x = ((i * 0.6180339) % 1) * W, y = ((i * 0.41421) % 1) * H * 0.6;
    const tw = Math.pow(Math.max(0, Math.cos((TAU * (b + i * 0.5)) / 4)), 6);
    const s = Math.min(W, H) * 0.012 * (0.5 + tw);
    g.fillStyle = `rgba(251,243,227,${(0.35 + 0.6 * tw).toFixed(3)})`;
    g.beginPath(); g.moveTo(x, y - s * 2); g.lineTo(x + s * 0.5, y); g.lineTo(x, y + s * 2); g.lineTo(x - s * 0.5, y); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(x - s * 2, y); g.lineTo(x, y + s * 0.5); g.lineTo(x + s * 2, y); g.lineTo(x, y - s * 0.5); g.closePath(); g.fill();
  }
}

function citypop(g: CanvasRenderingContext2D, W: number, H: number, b: number, o: SceneOpts) {
  g.fillStyle = '#cfe8ee'; g.fillRect(0, 0, W, H);
  stripedSun(g, W * 0.3, H * 0.4, Math.min(W * 0.14, H * 0.26), '#f7c948', 'rgba(207,232,238,.6)');
  const amp = H * 0.08 * (0.7 + 0.3 * (o.energy ?? 1));
  waves(g, W, H, b, H * 0.84, amp, W > H * 1.8 ? 3 : 2, ['#9fd3e0', '#3d9cc4', '#1f5f8f']);
  // the road: a band with dashes moving one dash per beat
  g.fillStyle = '#3a3f4b'; g.fillRect(0, H * 0.9, W, H * 0.1);
  g.fillStyle = '#f7e3a4';
  const dash = W / 8;
  for (let i = -1; i < 9; i++) g.fillRect(i * dash - ((b % 1) * dash), H * 0.945, dash * 0.5, H * 0.012);
}

export function drawScene(g: CanvasRenderingContext2D, id: SceneId, W: number, H: number, beats: number, o: SceneOpts = {}) {
  const b = ((beats % 64) + 64) % 64; // every motion repeats inside 64 beats (multiples of 16)
  g.save();
  if (id === 'home') home(g, W, H, b, o);
  else if (id === 'fest') fest(g, W, H, b, o);
  else if (id === 'jazz') jazz(g, W, H, b, o);
  else if (id === 'isekai') isekai(g, W, H, b, o);
  else citypop(g, W, H, b, o);
  g.restore();
  grain(g, W, H, 0.22);
}
