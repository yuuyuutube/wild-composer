/** Drawing the loom: ink lines, two or three flat colours, and nothing that is not in the music. Pure: a scene in, marks on a canvas out. */
import { BAR } from '@kit/theory';
import type { DrumVoice } from '@core/domain/grooves';
import type { Ground, Hit, Note } from '@kit/types';
import type { Range } from '../../model/types';
import { guides, jobOf, rowH, rowsOf, unit, X, yOf, type Bounds, type Frame, type Row, type Show, type View, type Win } from './layout';
import { loose, onYarn, rideAt, thick, yarnOf, type Bit, type Strand, type Yarn } from './yarn';

export const C = { page: '#eeeae2', paper: '#f8f5ef', ink: '#1e1c1a', soft: '#5e5850', mute: '#8f877c', line: '#ddd5c8', warp: '#cdbd9c', wood: '#d3b78c', wood2: '#b89566', yarn: '#262b3d', ply: '#a9a693', madder: '#8e2f4a', madderPly: '#e3bfc0', wool: '#ece1cb', steel: '#d9d8d2' };
/** Four papers a shade apart: home, away, pulling, outside. */
const CLOTH = ['#f8f5ef', '#f2ecdf', '#ebe1d0', '#e7e5db'];
const FONT = '-apple-system, "Helvetica Neue", Helvetica, "PingFang TC", sans-serif';
type G2 = CanvasRenderingContext2D;
/** The same wobble every time for the same place. */
const h1 = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const wob = (n: number, k = 1) => (h1(n) - 0.5) * 2 * k;

export interface Scene {
  g: Ground; line: Note[]; ghost?: Note[] | null; compare?: Note[] | null; view: View; show: Show; f: Frame; w: Win; b: Bounds;
  /** While changing the vertical meaning: where the heights came from and how far along (0…1). */
  was?: { view: View; b: Bounds; k: number } | null;
  selected: ReadonlySet<string>; range: Range | null;
  /** Locked notes being tugged: a small pull that goes nowhere. */
  tug?: { ids: ReadonlySet<string>; y: number } | null;
}
export interface Drawn { yarn: Yarn; Y: (p: number, t: number) => number; row: number }
export const heightOf = (s: Pick<Scene, 'g' | 'view' | 'f' | 'b' | 'was'>) => (p: number, t: number) => { const y = yOf(s.f, s.b, unit(s.view, s.g, p, t)); return s.was && s.was.k < 1 ? y * s.was.k + yOf(s.f, s.was.b, unit(s.was.view, s.g, p, t)) * (1 - s.was.k) : y; };
export function weave(s: Scene, line = s.line): Drawn {
  const Y0 = heightOf(s), row = rowH(s.f, s.b, s.view), size = (s.f.phone ? 0.82 : 1) * Math.min(1.2, Math.max(0.74, s.f.main.h / (s.f.phone ? 290 : 400)));
  const tug = s.tug, Y = Y0, yarn = yarnOf(line, { X: (t) => X(s.f, s.w, t), Y, row, size, tps: (s.g.bpm * 960) / 60 });
  if (tug) for (const b of yarn.bits) if (tug.ids.has(b.note.id)) { const st = yarn.strands[b.strand], n = b.i1 - b.i0; for (let i = b.i0; i <= b.i1; i++) st.y[i] += tug.y * Math.sin((Math.PI * (i - b.i0)) / Math.max(1, n)); }
  return { yarn, Y, row };
}

// ── small tools ──
const seen = (s: Scene, a: number, b: number, more = 40) => X(s.f, s.w, b) > s.f.x0 - more && X(s.f, s.w, a) < s.f.x1 + more;
/** A straight line as a hand draws it: it starts and ends true and leans a little on the way. */
function rule(c: G2, x0: number, y0: number, x1: number, y1: number, seed: number, k = 0.7) { const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, a = wob(seed, k), b = wob(seed + 0.37, k); c.moveTo(x0, y0); c.bezierCurveTo(x0 + dx * 0.33 + nx * a, y0 + dy * 0.33 + ny * a, x0 + dx * 0.68 + nx * b, y0 + dy * 0.68 + ny * b, x1, y1); }
/** A bar of wood, cut by hand: long edges not quite parallel, ends a bit worn. */
function plank(c: G2, x: number, y: number, w: number, h: number, seed: number) { c.beginPath(); c.moveTo(x + 2, y + wob(seed, 0.8)); c.bezierCurveTo(x + w * 0.3, y + wob(seed + 1, 1.4), x + w * 0.7, y + wob(seed + 2, 1.4), x + w - 1, y + wob(seed + 3, 0.8)); c.quadraticCurveTo(x + w + 1.5, y + h * 0.5, x + w - 1.5, y + h); c.bezierCurveTo(x + w * 0.66, y + h + wob(seed + 4, 1.2), x + w * 0.31, y + h + wob(seed + 5, 1.2), x + 1, y + h); c.quadraticCurveTo(x - 1.5, y + h * 0.45, x + 2, y); c.closePath(); }
/** Text on a scrap of the paper it sits on, so threads do not run through the letters. */
function word(c: G2, t: string, x: number, y: number, size: number, color: string, o: { bold?: boolean; align?: CanvasTextAlign; back?: string; halo?: number } = {}) { c.font = `${o.bold ? 600 : 400} ${size}px ${FONT}`; c.textAlign = o.align ?? 'left'; c.textBaseline = 'middle'; if (o.back) { c.lineWidth = o.halo ?? 4; c.lineJoin = 'round'; c.strokeStyle = o.back; c.strokeText(t, x, y); } c.fillStyle = color; c.fillText(t, x, y); }
export const chordName = (s: string) => s.replace(/([A-G])b/g, '$1♭').replace(/([A-G])#/g, '$1♯').replace(/b(\d)/g, '♭$1');

// ── yarn ──
/** Fill between two edges that swell with every turn of the two plies. */
function body(c: G2, s: Strand, i0: number, i1: number, more = 0, dy?: (i: number) => number) {
  const n = i1 - i0 + 1; if (n < 2) return; const lx: number[] = [], ly: number[] = [];
  for (let i = i0; i <= i1; i++) {
    const a = Math.max(0, i - 1), b = Math.min(s.x.length - 1, i + 1), dx = s.x[b] - s.x[a], ddy = s.y[b] - s.y[a], l = Math.hypot(dx, ddy) || 1, w = s.w[i], r = (w / 2) * (w > 3 && more < 3 ? 0.89 + 0.16 * Math.abs(Math.sin((s.s[i] / pitch(w)) * Math.PI)) : 1) + more, nx = (-ddy / l) * r, ny = (dx / l) * r, o = dy ? dy(i) : 0;
    if (i === i0) c.moveTo(s.x[i] + nx, s.y[i] + ny + o); else c.lineTo(s.x[i] + nx, s.y[i] + ny + o); lx.push(s.x[i] - nx); ly.push(s.y[i] - ny + o);
  }
  for (let i = n - 1; i >= 0; i--) c.lineTo(lx[i], ly[i]); c.closePath();
}
/** One turn of the twist. Even along a note, so the marks do not crawl. */
const pitch = (w: number) => Math.min(9.5, Math.max(4.2, w * 0.78));
/** The groove between the plies: a slanting S from edge to edge. */
function twist(c: G2, s: Strand, i0: number, i1: number, dy?: (i: number) => number) {
  let next = Math.ceil(s.s[i0] / 3) * 3;
  for (let i = i0; i < i1; i++) while (s.s[i + 1] > next) {
    const d = s.s[i + 1] - s.s[i] || 1, u = (next - s.s[i]) / d, w = s.w[i] + (s.w[i + 1] - s.w[i]) * u; if (w < 2.6) { next += 4; continue; }
    const x = s.x[i] + (s.x[i + 1] - s.x[i]) * u, y = s.y[i] + (s.y[i + 1] - s.y[i]) * u + (dy ? dy(i) : 0), tx = (s.x[i + 1] - s.x[i]) / d, ty = (s.y[i + 1] - s.y[i]) / d, r = w * 0.4, a = pitch(w) * 0.42;
    c.moveTo(x - tx * a - ty * r, y - ty * a + tx * r); c.bezierCurveTo(x - tx * a * 0.1 - ty * r * 0.7, y - ty * a * 0.1 + tx * r * 0.7, x + tx * a * 0.1 + ty * r * 0.7, y + ty * a * 0.1 - tx * r * 0.7, x + tx * a + ty * r, y + ty * a - tx * r); next += pitch(w);
  }
}
/** A few hairs that stand off the wool, always the same ones, and the cut ends where the plies come apart. */
function fuzz(c: G2, s: Strand) {
  for (let i = 3; i < s.x.length - 3; i += 3) { const q = h1(s.s[i] * 0.31 + s.x.length); if (q > 0.16 || s.w[i] < 6) continue; const up = q > 0.08 ? 1 : -1, x = s.x[i], y = s.y[i] + (up * s.w[i]) / 2, l = 3 + q * 14; c.moveTo(x, y - up); c.quadraticCurveTo(x + l * 0.6, y + up * l * 0.5, x + l, y + up * l * 0.3); }
  const n = s.x.length - 1; for (const [i, j, k] of [[0, 1, -1], [n, n - 1, 1]] as const) { const l = Math.hypot(s.x[i] - s.x[j], s.y[i] - s.y[j]) || 1, tx = (s.x[i] - s.x[j]) / l, ty = (s.y[i] - s.y[j]) / l, w = s.w[i]; if (w < 3) continue; for (let q = 0; q < 5; q++) { const o = (q / 4 - 0.5) * 0.84 * w, z = 1.6 + h1(s.x.length * 1.3 + q * 5.1 + k) * w * 0.3, x = s.x[i] - ty * o, y = s.y[i] + tx * o, e = (q / 4 - 0.5) * 2.4; c.moveTo(x - tx * 1.5, y - ty * 1.5); c.lineTo(x + tx * z - ty * e, y + ty * z + tx * e); } }
}
/** A dead note: the yarn goes slack and runs through a few loose loops. */
function tangle(c: G2, x: number, y: number, wide: number, r: number, seed: number, muted: boolean, color: string) {
  const loops = muted ? 4 : 3, m = loops * 14, go = () => { c.beginPath(); for (let i = 0; i <= m; i++) { const u = i / m, k = Math.floor((i / 14) % loops), e = i / 14 - Math.floor(i / 14), q = r * (0.72 + 0.5 * (h1(seed + k * 3.3) * (1 - e) + h1(seed + ((k + 1) % loops) * 3.3) * e)) * Math.min(1, 0.55 + Math.sin(Math.PI * u) * 0.8), a = (i / 14) * Math.PI * 2 + 0.5, px = x + r * 0.5 + u * (wide - r) - Math.sin(a) * q * 0.8, py = y - Math.cos(a) * q + q * 0.45; if (i) c.lineTo(px, py); else c.moveTo(px, py); } };
  c.lineCap = 'round'; c.lineJoin = 'round'; go(); c.strokeStyle = C.paper; c.globalAlpha = 0.85; c.lineWidth = 3; c.stroke(); c.globalAlpha = 1; go(); c.strokeStyle = color; c.lineWidth = muted ? 1.9 : 1.3; c.stroke();
}
/** Marks of touch that sit on the yarn: a pulled-tight binding for an accent, a taut cross for a slapped string, turns for a short knot. */
function touchMark(c: G2, s: Strand, b: Bit, dark: string, light: string, dy = 0) {
  const n = b.note, i = Math.min(b.i1, b.i0 + 2), x = s.x[i], y = s.y[i] + dy, w = b.w;
  if (loose(n)) { tangle(c, s.x[b.i0] - 1, s.y[b.i0] + dy, Math.min(26, Math.max(w > 11 ? 21 : 15, s.x[b.i1] - s.x[b.i0] + 3)), (w > 11 ? 4 : 3) + n.v * 4, Math.round(n.t / 60) + n.p, n.art === 'mute', dark); return; }
  if (n.art === 'accent') { const r = w * 0.66, bw = Math.max(5, w * 0.62); c.beginPath(); c.ellipse(x + bw * 0.4, y, bw * 0.62, r, 0.06, 0, 7); c.fillStyle = dark; c.fill(); c.beginPath(); for (const k of [-0.18, 0.4, 0.95]) { c.moveTo(x + bw * k + 1, y - r * 0.82); c.quadraticCurveTo(x + bw * k - 1.6, y, x + bw * k + 0.4, y + r * 0.82); } c.strokeStyle = light; c.lineWidth = 1.1; c.stroke(); }
  if (n.art === 'slap') { const r = w * 0.5 + 6.5, q = 5.5; for (const [col, lw] of [[C.paper, 4.4], [dark, 2.5]] as const) { c.beginPath(); c.moveTo(x - q, y - r); c.lineTo(x + q + 1, y + r); c.moveTo(x + q + 1, y - r + 1); c.lineTo(x - q, y + r - 0.5); c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'round'; c.stroke(); } }
  if (n.art === 'staccato') { const m = Math.round((b.i0 + b.i1) / 2), kx = s.x[m], ky = s.y[m] + dy, r = s.w[m] * 0.5; c.beginPath(); c.moveTo(kx - r * 0.75, ky - r * 0.5); c.bezierCurveTo(kx - r * 0.1, ky - r * 0.55, kx + r * 0.05, ky + r * 0.7, kx + r * 0.7, ky + r * 0.55); c.moveTo(kx - r * 0.2, ky - r * 0.88); c.bezierCurveTo(kx + r * 0.35, ky - r * 0.7, kx + r * 0.45, ky + r * 0.1, kx + r * 0.95, ky + r * 0.1); c.strokeStyle = light; c.lineWidth = 1.2; c.stroke(); }
}
/** Every second half-beat thread passes in front of the yarn: over, under, over, under. */
function crossings(c: G2, s: Scene, st: Strand, a: number, b: number, dark: string) {
  const { f, w } = s, k0 = Math.ceil((w.t0 + (Math.max(a, f.x0 - 4) - f.x0) / w.per) / 480), k1 = Math.floor((w.t0 + (Math.min(b, f.x1 + 4) - f.x0) / w.per) / 480), at: Array<[number, number, number]> = [];
  for (let k = k0; k <= k1; k++) { if (!(k & 1)) continue; const x = X(f, w, k * 480), p = onYarn(st, x); if (p && p.steep < 2.4 && p.w > 2.4) at.push([x, p.y, p.w / 2 + 1.5]); } if (!at.length) return;
  const tw = f.phone ? 1.7 : 2; c.lineCap = 'butt';
  for (const [col, lw] of [[dark, tw + 2.4], [C.warp, tw + 0.4]] as const) { c.beginPath(); for (const [x, y, r] of at) { c.moveTo(x, y - r); c.lineTo(x, y + r); } c.strokeStyle = col; c.lineWidth = lw; c.stroke(); }
}
function pinMark(c: G2, x: number, y: number, hot: boolean) {
  c.save(); c.translate(x, y); c.rotate(-0.16); c.scale(1.25, 1.25); c.lineCap = 'round'; c.lineJoin = 'round';
  const path = () => { c.beginPath(); c.moveTo(9, 2.6); c.lineTo(-6.5, 3.2); c.bezierCurveTo(-11.5, 3.4, -11.6, -2.6, -7, -2.7); c.bezierCurveTo(-3.8, -2.8, -4.6, 1, -7, 0.2); c.moveTo(-7, -2.7); c.lineTo(8, -4.2); };
  path(); c.strokeStyle = C.paper; c.lineWidth = 5; c.stroke(); path(); c.strokeStyle = hot ? C.madder : C.soft; c.lineWidth = 1.5; c.stroke();
  c.beginPath(); c.moveTo(7.4, -5.4); c.bezierCurveTo(12, -6.2, 13.6, -3, 12.8, 0.4); c.bezierCurveTo(12.4, 3.6, 10, 4.2, 7.6, 3.7); c.closePath(); c.fillStyle = C.steel; c.fill(); c.lineWidth = 1.2; c.stroke(); c.restore();
}

// ── drums ──
const PEG = new Set<DrumVoice>(['kick', 'kickSoft', 'chipKick', 'taiko']), LOW = new Set<DrumVoice>(['tomLow', 'conga', 'woodLow', 'knock', 'tomMid', 'tomHigh', 'bongo']), CROSS = new Set<DrumVoice>(['snare', 'snareSoft', 'chipSnare', 'clap', 'brush']);
export const isPeg = (h: Hit) => PEG.has(h.s);
/** The bass and the big drum speak together when they start within a hand's looseness of each other. */
export function ties(g: Ground, line: Note[]): Array<{ hit: Hit; note: Note }> { const k = g.drums.filter(isPeg), out: Array<{ hit: Hit; note: Note }> = []; for (const note of line) { let best: Hit | null = null; for (const h of k) if (Math.abs(h.t - note.t) <= 75 && (!best || Math.abs(h.t - note.t) < Math.abs(best.t - note.t))) best = h; if (best) out.push({ hit: best, note }); } return out; }
const pegH = (f: Frame, v: number) => (f.phone ? 9 : 13) + v * (f.phone ? 14 : 22);
export function pegs(c: G2, s: Scene, pos: number | null) {
  if (!s.show.drums) return; const { f } = s;
  for (const h of s.g.drums) {
    if (!isPeg(h) || !seen(s, h.t, h.t, 12)) continue; const x = X(f, s.w, h.t), H = pegH(f, h.v), r = (f.phone ? 3.4 : 4.4) + h.v * (f.phone ? 2.6 : 4), q = Math.round(h.t / 60), age = pos === null ? -1 : pos - h.t, dip = age >= 0 && age < 420 ? 4 * (1 - age / 420) ** 2 : 0, y = f.beam.y + 2 + dip, top = y - H, l = wob(q, 0.7);
    // a turned peg: a low cap, a groove cut under it, a shaft that widens into the beam
    const t = r * 0.9, k = r * 0.62;
    c.beginPath(); c.moveTo(x - k * 1.15, y); c.lineTo(x - k * 0.8 + l, top + t * 1.5); c.lineTo(x - k * 0.62 + l, top + t * 1.05); c.quadraticCurveTo(x - r * 1.12 + l, top + t * 1.02, x - r * 1.02 + l, top + t * 0.45); c.quadraticCurveTo(x - r * 0.8 + l, top + 0.4, x + r * 0.1 + l, top); c.quadraticCurveTo(x + r * 1.05 + l, top + 0.6, x + r * 1.08 + l, top + t * 0.52); c.quadraticCurveTo(x + r * 1.06 + l, top + t * 1.06, x + k * 0.66 + l, top + t * 1.08); c.lineTo(x + k * 0.82 + l, top + t * 1.5); c.lineTo(x + k * 1.2, y); c.closePath();
    c.fillStyle = dip ? C.wood2 : C.wood; c.fill(); c.strokeStyle = C.ink; c.lineWidth = f.phone ? 1 : 1.2; c.lineJoin = 'round'; c.stroke();
    c.beginPath(); c.moveTo(x - k * 0.8 + l, top + t * 1.5); c.lineTo(x + k * 0.82 + l, top + t * 1.5); c.moveTo(x + k * 0.35, top + t * 2.1); c.lineTo(x + k * 0.5, y - 3); c.lineWidth = 0.8; c.stroke();
  }
}
function stitches(c: G2, s: Scene) {
  const { f } = s, k = f.phone ? 0.78 : 1, y1 = f.stitch.y + f.stitch.h * 0.33, y2 = f.stitch.y + f.stitch.h * 0.74; c.lineCap = 'round';
  for (const h of s.g.drums) {
    if (isPeg(h) || !seen(s, h.t, h.t, 12)) continue; const x = X(f, s.w, h.t), q = Math.round(h.t / 60) + h.s.length;
    if (CROSS.has(h.s)) { const r = (2.2 + h.v * 5.4) * k, e = wob(q, 0.7); c.beginPath(); c.moveTo(x - r, y1 - r + e); c.lineTo(x + r, y1 + r); c.strokeStyle = C.yarn; c.lineWidth = (1 + h.v * 1.5) * k; c.stroke(); c.beginPath(); c.moveTo(x + r - e * 0.6, y1 - r * 0.95); c.lineTo(x - r, y1 + r * 1.02 + e * 0.4); c.strokeStyle = C.paper; c.lineWidth = (3 + h.v * 1.5) * k; c.stroke(); c.strokeStyle = C.yarn; c.lineWidth = (1 + h.v * 1.5) * k; c.stroke(); }
    else if (LOW.has(h.s)) { const r = (2 + h.v * 3) * k; c.beginPath(); c.moveTo(x - r, y1 + r * 0.8); c.lineTo(x + wob(q, 0.6), y1 - r); c.lineTo(x + r, y1 + r * 0.7); c.strokeStyle = C.soft; c.lineWidth = 1.5 * k; c.stroke(); }
    else { const open = h.s === 'hatO' || h.s === 'crash' || h.s === 'ride', l = (open ? 5 : 2) + h.v * 3.4 * k, rim = h.s === 'rim' || h.s === 'clave' || h.s === 'snap' || h.s === 'woodHigh' || h.s === 'cowbell', y = rim ? y1 : y2; c.beginPath(); if (rim) { c.moveTo(x + wob(q, 0.5), y - l * 0.9); c.lineTo(x, y + l * 0.9); } else { c.moveTo(x - (open ? 1 : l * 0.5), y + l * 0.42 + wob(q, 0.5)); if (open) c.quadraticCurveTo(x + l * 0.7, y - l * 0.9, x + l * 1.4, y + l * 0.1); else c.lineTo(x + l * 0.5, y - l * 0.42); } c.strokeStyle = C.mute; c.lineWidth = (0.9 + h.v * 0.8) * k; c.stroke(); }
  }
}

// ── the loom without the yarn ──
export function paintBack(c: G2, s: Scene, dpr: number) {
  const { f, w, g, show } = s, fade = s.was && s.was.k < 1 ? s.was.k : 1; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, f.w, f.h);
  const a = Math.max(f.x0, X(f, w, 0)), z = Math.min(f.x1, X(f, w, g.len)), y0 = f.top.y + 3, y1 = f.beam.y + 3, end = f.stitch.y + f.stitch.h - 1;
  c.save(); c.beginPath(); c.rect(f.x0 - 9, 0, f.x1 - f.x0 + 18, f.h); c.clip();
  c.fillStyle = CLOTH[0]; c.fillRect(a, y0, z - a, end - y0);
  if (show.chords) for (const ch of g.chords) {
    if (!seen(s, ch.start, ch.start + ch.dur)) continue; const xa = Math.max(a, X(f, w, ch.start)), xb = Math.min(z, X(f, w, ch.start + ch.dur)); if (xb <= xa) continue;
    c.fillStyle = CLOTH[jobOf(g.key, ch)]; c.fillRect(xa, y0, xb - xa, y1 - y0);
    const rows = (view: View, b: Bounds, k: number) => { c.globalAlpha = k; for (const r of guides(view, g, ch, b)) { const y = yOf(f, b, r.u); if (y < f.main.y - 6 || y > f.beam.y) continue; if (r.w === 2) { c.strokeStyle = '#b9ab90'; c.lineWidth = 1; c.beginPath(); rule(c, xa + 2, y, xb - 2, y, r.u + ch.start, 0.8); c.stroke(); } else { c.strokeStyle = '#d2c7b2'; c.lineWidth = 1; c.setLineDash([2, 6]); c.beginPath(); c.moveTo(xa + 5, y); c.lineTo(xb - 3, y); c.stroke(); c.setLineDash([]); } } c.globalAlpha = 1; };
    rows(s.view, s.b, fade); if (fade < 1) rows(s.was!.view, s.was!.b, 1 - fade);
  }
  if (s.view === 'simple') { c.globalAlpha = fade; c.strokeStyle = '#c9bca4'; c.lineWidth = 1; c.beginPath(); for (const u of [1, 2]) { const y = yOf(f, s.b, u); rule(c, a, y, z, y, u, 1.2); } c.stroke(); c.globalAlpha = 1; }
  if (show.backing) back(c, s, a, z);
  warps(c, s, a, z, y0, end); if (show.melody && g.melody) song(c, s);
  if (show.drums) stitches(c, s);
  c.restore();
  for (const [y, h, seed] of [[f.top.y, f.top.h, 3], [f.beam.y, f.beam.h, 11]] as const) { plank(c, f.x0 - 8, y, f.x1 - f.x0 + 15, h, seed); c.fillStyle = C.wood; c.fill(); c.strokeStyle = C.ink; c.lineWidth = 1.3; c.lineJoin = 'round'; c.stroke(); c.beginPath(); rule(c, f.x0 + (f.x1 - f.x0) * 0.08, y + h * 0.58, f.x0 + (f.x1 - f.x0) * 0.46, y + h * 0.5, seed, 1.6); rule(c, f.x0 + (f.x1 - f.x0) * 0.58, y + h * 0.42, f.x0 + (f.x1 - f.x0) * 0.87, y + h * 0.6, seed + 5, 1.6); c.strokeStyle = C.wood2; c.lineWidth = 1; c.stroke(); }
  loops(c, s, a, z); heads(c, s); names(c, s, fade);
}
/** What the accompaniment holds, folded into the bass's own heights: pale crosswise threads. */
function back(c: G2, s: Scene, a: number, z: number) {
  const { f, w, g } = s, Y = heightOf(s), [pa, pb] = [LOWP(s), HIGHP(s)]; c.beginPath();
  for (const l of g.backing) for (const n of l.notes) { if (!seen(s, n.t, n.t + n.d, 0)) continue; const xa = Math.max(a, X(f, w, n.t) + 2), xb = Math.min(z, X(f, w, n.t + n.d) - 2); if (xb - xa < 2) continue; for (let p = Math.round(n.p) - 60; p <= pb; p += 12) { if (p < pa) continue; const y = Y(p, n.t); if (y > f.main.y - 4 && y < f.beam.y - 2) rule(c, xa, y, xb, y, n.t + p, 0.5); } }
  c.strokeStyle = '#d3c6ae'; c.lineWidth = f.phone ? 2.2 : 3; c.lineCap = 'round'; c.stroke();
}
const LOWP = (s: Scene) => (s.view === 'pitch' ? Math.floor(s.b.lo) : 24), HIGHP = (s: Scene) => (s.view === 'pitch' ? Math.ceil(s.b.hi) : 60);
const each = (s: Scene, fn: (k: number, x: number) => void) => { const { f, w, g } = s; for (let k = Math.max(0, Math.ceil(w.t0 / 480 - 0.01)); k * 480 <= g.len; k++) { const x = X(f, w, k * 480); if (x > f.x1 + 1) break; fn(k, x); } };
function warps(c: G2, s: Scene, _a: number, _z: number, y0: number, y1: number) {
  const { f } = s, tw = f.phone ? 1.2 : 1.4; for (const kind of [0, 1, 2]) { c.beginPath(); each(s, (k, x) => { if ((k % 8 === 0 ? 2 : k % 2 === 0 ? 1 : 0) === kind) rule(c, x, y0, x, y1, k, 0.5); }); c.strokeStyle = kind === 2 ? '#a8946f' : C.warp; c.globalAlpha = kind === 0 ? 0.62 : 1; c.lineWidth = kind === 2 ? tw + 1 : tw; c.lineCap = 'butt'; c.stroke(); } c.globalAlpha = 1;
}
/** Each warp thread is tied round the beam it hangs from. */
function loops(c: G2, s: Scene, _a: number, _z: number) { const { f } = s; c.beginPath(); each(s, (k, x) => { const e = wob(k + 0.5, 0.8), q = k % 8 === 0 ? 1.6 : 0; c.moveTo(x - 1.4 - q + e, f.top.y - 0.5); c.quadraticCurveTo(x + 0.5 + e, f.top.y + f.top.h * 0.5, x - 0.6 + e, f.top.y + f.top.h + 1); if (q) { c.moveTo(x + 1.6 + e, f.top.y - 0.5); c.quadraticCurveTo(x + 2.6 + e, f.top.y + f.top.h * 0.5, x + 1.4, f.top.y + f.top.h + 1); } }); c.strokeStyle = C.soft; c.lineWidth = 1.1; c.lineCap = 'round'; c.stroke(); }
function heads(c: G2, s: Scene) {
  const { f, w, g, show } = s, y = f.ruler.h * 0.55, size = f.phone ? 12 : 13; let last = -99;
  if (show.chords && g.chords.length) { c.font = `600 ${size}px ${FONT}`; g.chords.forEach((ch, i) => { if (i && g.chords[i - 1].sym === ch.sym && ch.start % BAR) return; const x = X(f, w, ch.start), xe = X(f, w, ch.start + ch.dur); if (xe < f.x0 + 14 || x > f.x1 - 10) return; const at = Math.max(x, f.x0) + 3, t = chordName(ch.sym), tw = c.measureText(t).width; if (at < last + 5 || at + tw > f.x1 + 6 || (x < f.x0 && at + tw > xe)) return; word(c, t, at, y, size, C.ink, { bold: true }); last = at + tw; }); }
  for (let b = Math.floor(w.t0 / BAR); b * BAR < g.len; b++) { const x = X(f, w, b * BAR); if (x > f.x1 - 8) break; if (x < f.x0 - 2) continue; const t = String(b + 1); word(c, t, show.chords && g.chords.length ? x - 4 : x + 3, y + 0.5, 10, C.mute, { align: show.chords && g.chords.length ? 'right' : 'left' }); }
}
function names(c: G2, s: Scene, fade: number) { const { f } = s, put = (rs: Row[], b: Bounds, k: number) => { if (k < 0.02) return; c.globalAlpha = k; for (const r of rs) { const y = yOf(f, b, r.u); if (y > f.main.y - 8 && y < f.beam.y - 4) word(c, r.name, f.x0 - (f.phone ? 7 : 12), y, f.phone ? 9.5 : 10.5, r.w === 2 ? C.ink : r.w ? C.soft : C.mute, { align: 'right' }); } c.globalAlpha = 1; }; put(rowsOf(s.view, s.line, f, s.b, s.g.key), s.b, fade); if (fade < 1) put(rowsOf(s.was!.view, s.line, f, s.was!.b, s.g.key), s.was!.b, 1 - fade); }
/** The song itself: where it speaks, where it breathes, how high it goes. */
function song(c: G2, s: Scene) {
  const { f, w, g } = s, ns = g.melody!.notes; if (!ns.length || !f.melody.h) return; let lo = 200, hi = 0; for (const n of ns) { lo = Math.min(lo, n.p); hi = Math.max(hi, n.p); } const m = f.melody, Y = (p: number) => m.y + m.h - 7 - ((p - lo) / Math.max(7, hi - lo)) * (m.h - 14); c.beginPath(); let px = 0, py = 0, pe = -1e9;
  for (const n of ns) { const x = X(f, w, n.t), x1 = X(f, w, n.t + n.d); if (n.t + n.d < w.t0 - BAR) continue; if (x > f.x1 + 20) break; const y = Y(n.p); if (n.t - pe < 150) { const m = (px + x) / 2; c.bezierCurveTo(m, py, m, y, x, y); } else { c.moveTo(x - 1.5, y + 3); c.lineTo(x + 0.5, y); } const e = x + Math.max(2, (x1 - x) * 0.72); c.lineTo(e, y); px = e; py = y; pe = n.t + n.d; }
  c.lineJoin = 'round'; c.lineCap = 'round'; c.strokeStyle = '#ac9f89'; c.lineWidth = f.phone ? 1.3 : 1.5; c.stroke();
}

// ── the yarn layer ──
export function paintYarn(c: G2, s: Scene, dpr: number, clear = true): Drawn {
  const { f } = s; c.setTransform(dpr, 0, 0, dpr, 0, 0); if (clear) c.clearRect(0, 0, f.w, f.h); c.save(); c.beginPath(); c.rect(f.x0 - 10, f.top.y, f.x1 - f.x0 + 19, f.h - f.top.y); c.clip();
  const d = weave(s), { yarn } = d, vis = (b: Bit) => seen(s, b.note.t, b.note.t + b.note.d, 60);
  if (s.compare?.length) { const o = weave(s, s.compare).yarn; c.beginPath(); for (const st of o.strands) thread(c, st); c.strokeStyle = '#98918a'; c.lineWidth = f.phone ? 1.8 : 2.2; c.lineCap = 'round'; c.stroke(); c.beginPath(); for (const b of o.bits) { const st = o.strands[b.strand]; c.moveTo(st.x[b.i0], st.y[b.i0] - 3.5); c.lineTo(st.x[b.i0], st.y[b.i0] + 3.5); } c.lineWidth = 1.4; c.stroke(); }
  if (s.show.drums) { // cords between the big drum and the notes that land on it
    const at = new Map(yarn.bits.map((b) => [b.note.id, b])), ts = ties(s.g, s.line).filter((t) => seen(s, t.note.t, t.note.t, 10)); c.beginPath();
    for (const t of ts) { const b = at.get(t.note.id)!, st = yarn.strands[b.strand], x = X(f, s.w, t.hit.t), y = f.beam.y + 2 - pegH(f, t.hit.v) + 3, xn = knot(s, st, b).x, yn = knot(s, st, b).y + b.w * 0.4; if (yn >= y - 2) continue; c.moveTo(x, y); c.quadraticCurveTo(x + wob(t.hit.t, 1.4), (y + yn) / 2, xn, yn); const r = f.phone ? 2.4 : 3.2; c.moveTo(x - r, y + 2.4); c.lineTo(x + r, y + 1.6); c.moveTo(x - r, y + 4.2); c.lineTo(x + r, y + 3.4); }
    c.strokeStyle = C.soft; c.lineWidth = f.phone ? 1 : 1.25; c.lineCap = 'round'; c.stroke();
  }
  for (const b of yarn.bits) if (s.selected.has(b.note.id) && vis(b)) { c.beginPath(); body(c, yarn.strands[b.strand], b.i0, b.i1, loose(b.note) ? 8 : 4.5); c.fillStyle = C.paper; c.fill(); c.strokeStyle = C.madder; c.lineWidth = 1.6; c.lineJoin = 'round'; c.stroke(); }
  const on = yarn.strands.filter((x) => x.x[x.x.length - 1] > f.x0 - 40 && x.x[0] < f.x1 + 40);
  c.beginPath(); for (const st of on) body(c, st, 0, st.x.length - 1); c.fillStyle = C.yarn; c.fill();
  c.beginPath(); for (const st of on) fuzz(c, st); c.strokeStyle = C.yarn; c.globalAlpha = 0.55; c.lineWidth = 0.7; c.lineCap = 'round'; c.stroke(); c.globalAlpha = 1;
  c.beginPath(); for (const st of on) twist(c, st, 0, st.x.length - 1); c.strokeStyle = C.ply; c.lineWidth = f.phone ? 0.85 : 1.05; c.stroke();
  for (const st of on) crossings(c, s, st, st.x[0] + 2, st.x[st.x.length - 1] - 2, C.yarn);
  for (const b of yarn.bits) if (vis(b)) touchMark(c, yarn.strands[b.strand], b, C.yarn, C.ply);
  if (s.show.drums) { const at = new Map(yarn.bits.map((b) => [b.note.id, b])); c.beginPath(); for (const t of ties(s.g, s.line)) { const b = at.get(t.note.id)!; if (!vis(b) || loose(b.note)) continue; const { x, y, w } = knot(s, yarn.strands[b.strand], b), r = w * 0.5 + 1.6; c.moveTo(x - 1.6, y - r); c.quadraticCurveTo(x + 1.8, y, x - 0.6, y + r); c.moveTo(x + 1.4, y - r); c.quadraticCurveTo(x + 4.6, y, x + 2.2, y + r); } c.strokeStyle = C.wood; c.lineWidth = 1.2; c.stroke(); }
  for (const b of yarn.bits) if (b.note.lock && vis(b)) { const st = yarn.strands[b.strand], m = Math.round((b.i0 + b.i1) / 2), tug = !!s.tug?.ids.has(b.note.id); pinMark(c, st.x[m], st.y[m] - b.w * 0.5 - 4, tug); }
  if (s.ghost?.length) { const o = weave(s, s.ghost).yarn; for (const [col, lw] of [[C.paper, 5], [C.madder, f.phone ? 1.9 : 2.3]] as const) { c.beginPath(); for (const st of o.strands) thread(c, st); c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'round'; c.setLineDash(col === C.madder ? [6, 5] : []); c.stroke(); c.setLineDash([]); } c.beginPath(); for (const b of o.bits) { const st = o.strands[b.strand], r = 2.2 + b.note.v * 1.8; c.moveTo(st.x[b.i0] + r, st.y[b.i0]); c.ellipse(st.x[b.i0], st.y[b.i0], r, r * 0.92, 0.3, 0, 7); } c.fillStyle = C.madder; c.fill(); }
  veil(c, s); c.restore(); clamps(c, s); return d;
}
/** Where a drum's cord takes hold: at the moment the note starts, also when it is still sliding in. */
function knot(s: Scene, st: Strand, b: Bit) { const x = X(s.f, s.w, b.note.t) + (s.f.phone ? 3 : 5), q = onYarn(st, x); return q ? { x, y: q.y, w: q.w } : { x: st.x[b.i0], y: st.y[b.i0], w: b.w }; }
function thread(c: G2, s: Strand) { c.moveTo(s.x[0], s.y[0]); for (let i = 1; i < s.x.length; i++) c.lineTo(s.x[i], s.y[i]); }
/** Outside the chosen stretch the cloth is laid under thin paper. */
function veil(c: G2, s: Scene) { const { f, w, range: r } = s; if (!r) return; const a = Math.max(f.x0, X(f, w, r.a)), b = Math.min(f.x1, X(f, w, r.b)); c.fillStyle = 'rgba(238,234,226,.62)'; const y = f.top.y + f.top.h + 1, h = f.h - y; if (a > f.x0 - 9) c.fillRect(f.x0 - 9, y, a - f.x0 + 9, h); if (b < f.x1 + 9) c.fillRect(b, y, f.x1 + 9 - b, h); }
function clamps(c: G2, s: Scene) { const { f, w, range: r } = s; if (!r) return; c.fillStyle = C.ink; const y = f.top.y + f.top.h; for (const [t, d] of [[r.a, 1], [r.b, -1]] as const) { const x = X(f, w, t); if (x < f.x0 - 3 || x > f.x1 + 3) continue; c.beginPath(); c.moveTo(x - d * 1.5, y - f.top.h - 5); c.lineTo(x + d * 6, y - f.top.h - 4.4); c.lineTo(x + d * 6.6, y + 3); c.lineTo(x + d * 1, y + 11); c.lineTo(x - d * 1.6, y + 10.6); c.closePath(); c.fill(); } const a = Math.max(f.x0, X(f, w, r.a)), b = Math.min(f.x1, X(f, w, r.b)); if (b > a) { c.beginPath(); rule(c, a, f.top.y - 3.5, b, f.top.y - 3.5, r.a + 1, 0.6); c.strokeStyle = C.ink; c.lineWidth = 2; c.stroke(); } }

// ── while it plays ──
const cloth = new WeakMap<object, CanvasPattern>();
/** Where the shuttle has been the cloth is beaten tight: a plain weave of fine weft, with the uneven edge of work in progress. */
export function paintTight(c: G2, s: Scene, pos: number, from: number) {
  const { f, w } = s, cell = Math.max(5, (480 * w.per) / Math.max(1, Math.round((480 * w.per) / 9))), key = c.canvas as object as { cell?: number }; let pt = key.cell === cell ? cloth.get(key) : undefined;
  if (!pt) { const q = document.createElement('canvas'), k = 3, H = 6; q.width = Math.round(cell * 2 * k); q.height = H * k; const g = q.getContext('2d')!; g.scale(q.width / (cell * 2), k); g.strokeStyle = '#cbbd9f'; g.lineWidth = 1.5; g.lineCap = 'round'; g.beginPath(); g.moveTo(cell * 0.1, 1.6); g.quadraticCurveTo(cell * 0.5, 1.2, cell * 0.9, 1.6); g.moveTo(cell * 1.1, 4.6); g.quadraticCurveTo(cell * 1.5, 4.2, cell * 1.9, 4.6); g.stroke(); pt = c.createPattern(q, 'repeat')!; pt.setTransform(new DOMMatrix().scale((cell * 2) / q.width, 1 / k)); cloth.set(key, pt); key.cell = cell; }
  const y0 = f.main.y - 6, y1 = f.beam.y, a = Math.max(f.x0, X(f, w, from)), x = Math.min(f.x1, X(f, w, pos)); if (x <= a) return; c.save(); c.beginPath(); c.moveTo(a, y0); for (let y = y0, i = 0; y < y1; y += 6, i++) { const e = x - 2 - h1(i * 1.7) * Math.min(26, x - a); c.lineTo(e, y); c.lineTo(e, Math.min(y1, y + 6)); } c.lineTo(a, y1); c.closePath(); c.clip();
  const ox = X(f, w, 0) - cell / 2; c.translate(ox, y0); c.fillStyle = pt; c.globalAlpha = 0.8; c.fillRect(a - ox, 0, x - a, y1 - y0); c.restore();
}
/** The notes that sound now turn madder red and tremble like the string they are. */
export function paintLit(c: G2, s: Scene, d: Drawn, lit: ReadonlySet<string>, pos: number | null, still: boolean) {
  if (!lit.size) return; const { f } = s; c.save(); c.beginPath(); c.rect(f.x0 - 10, f.top.y, f.x1 - f.x0 + 19, f.h); c.clip();
  for (const b of d.yarn.bits) { if (!lit.has(b.note.id) || !seen(s, b.note.t, b.note.t + b.note.d, 20)) continue; const st = d.yarn.strands[b.strand], age = pos === null ? 0 : Math.max(0, pos - b.note.t) / ((s.g.bpm * 960) / 60), amp = still || pos === null || loose(b.note) ? 0 : 2.1 * Math.exp(-age * 5) * Math.min(1, (st.x[b.i1] - st.x[b.i0]) / 40), n = Math.max(1, b.i1 - b.i0), dy = (i: number) => amp * Math.sin((Math.PI * (i - b.i0)) / n) * Math.sin(age * 62);
    if (!loose(b.note)) { c.beginPath(); body(c, st, b.i0, b.i1, 0.9 + amp * 0.35, dy); c.fillStyle = C.madder; c.fill(); c.beginPath(); twist(c, st, b.i0, b.i1, dy); c.strokeStyle = C.madderPly; c.lineWidth = f.phone ? 0.9 : 1.1; c.lineCap = 'round'; c.stroke(); crossings(c, s, st, st.x[b.i0], st.x[b.i1], C.madder); }
    touchMark(c, st, b, C.madder, C.madderPly); }
  c.restore();
}
/** A boat shuttle: pointed at both ends, a slot in the middle with the wound yarn in it. Its nose is at the moment that sounds. */
export function paintShuttle(c: G2, s: Scene, d: Drawn, pos: number) {
  const { f } = s, x = X(f, s.w, pos); if (x < f.x0 - 1 || x > f.x1 + 2) return; const r = rideAt(d.yarn, x), y = r ? r.y : f.main.y + f.main.h * 0.6, k = f.phone ? 0.78 : 1, was = rideAt(d.yarn, x - 16), next = rideAt(d.yarn, x + 16), lean = was && next ? Math.max(-0.26, Math.min(0.26, Math.atan2(next.y - was.y, 90))) : 0, py = Math.max(f.main.y + 4, y - (r?.w ?? 0) / 2 - 15 * k - (r?.air ?? 0) * 6);
  c.save(); c.lineJoin = 'round'; c.lineCap = 'round'; c.beginPath(); c.moveTo(x - 20 * k, py + 1); c.bezierCurveTo(x - 8, py + 11 * k, x - 3, y - 4, x, y); c.strokeStyle = C.yarn; c.lineWidth = 1.5; c.stroke();
  c.translate(x, py); c.rotate(lean); c.scale(k, k);
  // the boat: flat below, bowed above, with a dark tip at each end
  c.beginPath(); c.moveTo(3, 1.6); c.bezierCurveTo(-5, -4.6, -14, -7.6, -26, -7.8); c.lineTo(-50, -7.4); c.bezierCurveTo(-62, -7, -71, -3.4, -78, 2.4); c.bezierCurveTo(-68, 5.6, -58, 6.6, -48, 6.7); c.lineTo(-24, 6.6); c.bezierCurveTo(-13, 6.4, -4, 4.8, 3, 1.6); c.closePath(); c.fillStyle = C.wood; c.fill(); c.strokeStyle = C.ink; c.lineWidth = 1.5; c.stroke();
  c.beginPath(); c.moveTo(3, 1.6); c.quadraticCurveTo(-2, -2.6, -7, -4.6); c.lineTo(-7.6, 4.9); c.quadraticCurveTo(-1, 3.8, 3, 1.6); c.moveTo(-78, 2.4); c.quadraticCurveTo(-73, -1.6, -68, -4); c.lineTo(-67.4, 5.4); c.quadraticCurveTo(-74, 4.2, -78, 2.4); c.fillStyle = C.ink; c.fill();
  // the open slot and the wound pin in it
  c.beginPath(); c.moveTo(-16, -3.9); c.lineTo(-57, -3.6); c.lineTo(-57.4, 3.7); c.lineTo(-15.7, 3.6); c.closePath(); c.fillStyle = C.paper; c.fill(); c.lineWidth = 1.1; c.stroke();
  c.beginPath(); c.moveTo(-57, 0.2); c.lineTo(-16, 0); c.strokeStyle = C.wood2; c.lineWidth = 1.8; c.stroke(); c.beginPath(); c.moveTo(-52, -3); c.lineTo(-27, -2.6); c.lineTo(-21, -0.2); c.lineTo(-27, 2.6); c.lineTo(-52, 3); c.closePath(); c.fillStyle = C.yarn; c.fill(); c.beginPath(); for (let i = 0; i < 7; i++) { const q = -50 + i * 3.6; c.moveTo(q, 2.4); c.lineTo(q + 1.5, -2.4); } c.strokeStyle = C.ply; c.lineWidth = 0.9; c.stroke(); c.restore();
}
/** Name and place of the one note in hand. */
export function tagNote(c: G2, s: Scene, d: Drawn, id: string, text: string, finger = false) { const b = d.yarn.bits.find((x) => x.note.id === id); if (!b) return; const st = d.yarn.strands[b.strand], x = st.x[b.i0], y = st.y[b.i0] - b.w / 2 - (finger ? 46 : b.note.lock ? 31 : 14); if (x < s.f.x0 - 8 || x > s.f.x1) return; const up = y > s.f.main.y - 4; word(c, text, Math.min(x, s.f.x1 - 40), up ? y : st.y[b.i0] + b.w / 2 + (finger ? 40 : 15), 12, C.madder, { bold: true, back: C.paper, halo: 6 }); }
/** Where to pull to make the note longer. */
export function grip(c: G2, s: Scene, d: Drawn, id: string) { const b = d.yarn.bits.find((x) => x.note.id === id); if (!b || b.note.lock) return; const st = d.yarn.strands[b.strand], x = Math.max(st.x[b.i1], X(s.f, s.w, b.note.t + b.note.d)) + 8, y = st.y[b.i0 + ((b.i1 - b.i0) >> 1)]; if (x > s.f.x1 + 8) return; c.beginPath(); c.ellipse(x, y, 4.6, 5, 0.2, 0, 7); c.fillStyle = C.paper; c.fill(); c.strokeStyle = C.madder; c.lineWidth = 1.7; c.stroke(); }
/** Under an idle mouse: the place a new note would take. */
export function hint(c: G2, s: Scene, n: Note) { const { f, w } = s, y = heightOf(s)(n.p, n.t), a = X(f, w, n.t), b = X(f, w, n.t + n.d), r = thick(n, f.phone ? 0.8 : 1) * 0.42; if (b < f.x0 || a > f.x1) return; c.beginPath(); c.moveTo(a, y - r); c.lineTo(b, y - r * 0.8); c.lineTo(b, y + r * 0.8); c.lineTo(a, y + r); c.closePath(); c.setLineDash([4, 3]); c.strokeStyle = C.mute; c.lineWidth = 1.2; c.stroke(); c.setLineDash([]); }
/** The stroke of a drawing hand, and the frame that gathers notes. */
export function trace(c: G2, pts: Array<[number, number]>) { if (pts.length < 2) return; c.beginPath(); c.moveTo(...pts[0]); for (const q of pts) c.lineTo(...q); c.strokeStyle = C.madder; c.globalAlpha = 0.5; c.lineWidth = 1.5; c.lineJoin = 'round'; c.lineCap = 'round'; c.stroke(); c.globalAlpha = 1; }
export function lasso(c: G2, x0: number, y0: number, x1: number, y1: number) { c.beginPath(); c.rect(x0, y0, x1 - x0, y1 - y0); c.setLineDash([6, 4]); c.strokeStyle = C.madder; c.lineWidth = 1.3; c.stroke(); c.setLineDash([]); }
/** Stretches tied down: a cord along the top of the cloth with a knot at each end. */
export function keptMarks(c: G2, s: Scene, rs: readonly Range[]) { const { f, w } = s; c.strokeStyle = C.madder; c.fillStyle = C.madder; c.lineWidth = 2.2; c.lineCap = 'round'; for (const r of rs) { const a = Math.max(f.x0, X(f, w, r.a)), b = Math.min(f.x1, X(f, w, r.b)), y = f.main.y - 5; if (b - a < 2) continue; c.beginPath(); c.moveTo(a, y); c.bezierCurveTo(a + 8, y + 2.4, b - 8, y - 2, b, y); c.stroke(); for (const [t, x] of [[r.a, a], [r.b, b]] as const) if (Math.abs(X(f, w, t) - x) < 1) { c.beginPath(); c.ellipse(x, y, 4, 3.4, 0.3, 0, 7); c.fill(); c.beginPath(); c.moveTo(x, y); c.lineTo(x + (t === r.a ? 3 : -3), y + 9); c.stroke(); } } }
/** The two ends of a path: a hollow pin where it starts, a filled one where it must arrive. */
export function pathPins(c: G2, s: Scene, d: Drawn, m: { from: { t: number; p: number } | null; to: { t: number; p: number } | null }) { const at = (q: { t: number; p: number }): [number, number] => [X(s.f, s.w, q.t), d.Y(q.p, q.t)]; if (m.from && m.to) { const [a, b] = at(m.from), [x, y] = at(m.to); c.beginPath(); c.moveTo(a, b); c.quadraticCurveTo((a + x) / 2, Math.min(b, y) - 22, x, y); c.setLineDash([3, 6]); c.strokeStyle = C.madder; c.lineWidth = 1.6; c.stroke(); c.setLineDash([]); } for (const [q, full] of [[m.from, false], [m.to, true]] as const) { if (!q) continue; const [x, y] = at(q); if (x < s.f.x0 - 8 || x > s.f.x1 + 8) continue; c.beginPath(); c.ellipse(x, y, 8, 7.6, 0.2, 0, 7); c.fillStyle = full ? C.madder : C.paper; c.fill(); c.strokeStyle = C.madder; c.lineWidth = 2.4; c.stroke(); } }
