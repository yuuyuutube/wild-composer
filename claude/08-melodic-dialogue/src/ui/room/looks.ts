/** Ten ways to draw a voice. Each is a different object, not a different colour, and each keeps onset, length, height, loudness and slides readable. */
import { clamp, hash, mix, wob, type P } from './geom';
import type { PersonId } from './people';
import { partOf, type Dot, type Mark, type Run } from './strand';

export type LookId = 'ribbon' | 'brush' | 'beads' | 'stitch' | 'fold' | 'spring' | 'chalk' | 'wire' | 'twin' | 'rope';
export const LOOKS: LookId[] = ['ribbon', 'brush', 'beads', 'stitch', 'fold', 'spring', 'chalk', 'wire', 'twin', 'rope'];
/** First choice, then what to use when somebody already has it. */
const LIKES: Record<PersonId, LookId[]> = { you: ['ribbon', 'brush'], listener: ['chalk', 'wire'], echo: ['twin', 'stitch'], storyteller: ['brush', 'ribbon'], minimalist: ['wire', 'chalk'], dancer: ['beads', 'spring'], explorer: ['stitch', 'twin'], romantic: ['ribbon', 'brush', 'twin'], architect: ['fold', 'wire'], trickster: ['spring', 'beads'], guardian: ['rope', 'fold'] };
export function looksFor(ids: PersonId[]): LookId[] { const used = new Set<LookId>(); return ids.map((id) => { const l = LIKES[id].find((x) => !used.has(x)) ?? LOOKS.find((x) => !used.has(x)) ?? LIKES[id][0]; used.add(l); return l; }); }

export interface Ink { ink: string; paper: string; /** Thickness of the loudest stroke, px. */ size: number }
type G = CanvasRenderingContext2D;
const N = (d: Dot[], i: number): P => { const a = d[Math.max(0, i - 1)], b = d[Math.min(d.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.y - a.y) || 1; return [-(b.y - a.y) / l, (b.x - a.x) / l]; };
/** A filled band along the dots. `w` gives the half width on each side. */
function band(g: G, d: Dot[], w: (q: Dot, i: number) => [number, number]) {
  if (d.length < 2) return; const up: P[] = [], dn: P[] = []; d.forEach((q, i) => { const n = N(d, i), [a, b] = w(q, i); up.push([q.x - n[0] * a, q.y - n[1] * a]); dn.push([q.x + n[0] * b, q.y + n[1] * b]); });
  g.beginPath(); g.moveTo(up[0][0], up[0][1]); for (let i = 1; i < up.length - 1; i++) g.quadraticCurveTo(up[i][0], up[i][1], (up[i][0] + up[i + 1][0]) / 2, (up[i][1] + up[i + 1][1]) / 2); g.lineTo(up[up.length - 1][0], up[up.length - 1][1]); g.lineTo(dn[dn.length - 1][0], dn[dn.length - 1][1]); for (let i = dn.length - 2; i > 0; i--) g.quadraticCurveTo(dn[i][0], dn[i][1], (dn[i][0] + dn[i - 1][0]) / 2, (dn[i][1] + dn[i - 1][1]) / 2); g.lineTo(dn[0][0], dn[0][1]); g.closePath(); g.fill();
}
function trace(g: G, d: Dot[], off = 0) { if (!d.length) return; g.beginPath(); d.forEach((q, i) => { const n = off ? N(d, i) : [0, 0]; const x = q.x + n[0] * off, y = q.y + n[1] * off; if (i) g.lineTo(x, y); else g.moveTo(x, y); }); }
/** Pressure smoothed along the hand, so thickness never jumps. */
function soft(d: Dot[], k = 2): number[] { return d.map((_, i) => { let s = 0, n = 0; for (let j = Math.max(0, i - k); j <= Math.min(d.length - 1, i + k); j++) { s += d[j].w; n++; } return s / n; }); }
/** The same path with its corners taken by a wrist. */
const calm = (d: Dot[], k: number): Dot[] => d.map((q, i) => { let x = 0, y = 0, n = 0; const r = Math.min(k, i, d.length - 1 - i); for (let j = i - r; j <= i + r; j++) { x += d[j].x; y += d[j].y; n++; } return { ...q, x: x / n, y: y / n }; });
/** Half widths from a rule that knows how far (px) the hand is from the last onset, then smoothed. */
function swell(d: Dot[], f: (q: Dot, x: number) => number, k: number): number[] { let from = d[0].x, n = d[0].n; const w = d.map((q) => { if (q.n >= 0 && q.n !== n) { n = q.n; from = q.x; } return f(q, q.x - from); }); return w.map((_, i) => { let s = 0, c = 0; for (let j = Math.max(0, i - k); j <= Math.min(w.length - 1, i + k); j++) { s += w[j]; c++; } return s / c; }); }
/** A broad nib held at one angle: thick along the line, thin on the way up and down. */
function nib(g: G, d: Dot[], h: (i: number) => number) { const a = -1.02, c = Math.cos(a), s = Math.sin(a), up: Dot[] = [], dn: Dot[] = []; d.forEach((q, i) => { const w = h(i), n = N(d, i), m = 0.34; const vx = c * (1 - m) - n[0] * m, vy = s * (1 - m) - n[1] * m; up.push({ ...q, x: q.x + vx * w, y: q.y + vy * w }); dn.push({ ...q, x: q.x - vx * w, y: q.y - vy * w }); }); g.beginPath(); up.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y))); for (const q of dn.reverse()) g.lineTo(q.x, q.y); g.closePath(); g.fill(); g.lineWidth = 0.9; g.lineJoin = 'round'; g.stroke(); }
/** Evenly spaced places along the path. */
function along(d: Dot[], gap: (q: Dot) => number, first = 0): Array<Dot & { nx: number; ny: number; s: number }> { const out: Array<Dot & { nx: number; ny: number; s: number }> = []; let need = first, s = 0; for (let i = 1; i < d.length; i++) { const a = d[i - 1], b = d[i], l = Math.hypot(b.x - a.x, b.y - a.y); let at = 0; while (l - at >= need) { at += need; const k = at / (l || 1), n = N(d, i); out.push({ x: mix(a.x, b.x, k), y: mix(a.y, b.y, k), w: mix(a.w, b.w, k), n: b.n, u: b.u, nx: n[0], ny: n[1], s: s + at }); need = Math.max(1, gap(b)); } need -= l - at; s += l; } return out; }
/** An uneven drop, never a circle. */
function drop(g: G, x: number, y: number, rx: number, ry: number, seed: number) { g.beginPath(); for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2, k = 1 + (hash(seed, i) - 0.5) * 0.12, px = x + Math.cos(a) * rx * k, py = y + Math.sin(a) * ry * k, b = ((i + 0.5) / 9) * Math.PI * 2; if (!i) g.moveTo(px, py); const c = (i + 1) / 9 * Math.PI * 2, kk = i === 8 ? 1 + (hash(seed, 0) - 0.5) * 0.12 : 1 + (hash(seed, i + 1) - 0.5) * 0.12; g.quadraticCurveTo(x + Math.cos(b) * rx * 1.09, y + Math.sin(b) * ry * 1.09, x + Math.cos(c) * rx * kk, y + Math.sin(c) * ry * kk); } g.closePath(); g.fill(); }
const short = (m: Mark) => m.art === 'staccato' || m.art === 'mute';

const DRAW: Record<LookId, (g: G, r: Run, o: Ink) => void> = {
  // calligraphy with a broad nib: presses at the onset, thins while it holds, hairline between notes
  ribbon(g, r, o) {
    const d = calm(r.dots, 2), n = d.length, w = swell(d, (q, x) => o.size * q.w * (q.n < 0 ? 0.15 : 0.27 + 0.27 * Math.exp(-(((x - 5) / 8) ** 2)) + 0.1 * Math.exp(-((((1 - q.u) * 40) / 6) ** 2))), 2);
    nib(g, d, (i) => (w[i] + 0.4) * Math.min(1, 0.3 + i / 3) * Math.min(1, 0.16 + (n - 1 - i) / 4));
  },
  // a loaded brush: full at first, dry streaks before it is lifted
  brush(g, r, o) {
    const w = soft(r.dots, 4), n = r.dots.length; band(g, r.dots, (_q, i) => { const e = Math.min(1, 0.42 + i / 4) * Math.min(1, 0.42 + (n - 1 - i) / 7), h = o.size * 0.56 * w[i] * e + 0.5; return [h * (1 + wob(i * 0.16, r.seed) * 0.16 + (hash(i, 7) - 0.5) * 0.1), h * (1 + wob(i * 0.13, r.seed + 9) * 0.2 + (hash(i, 8) - 0.5) * 0.12)]; });
    g.save(); g.strokeStyle = o.paper; g.lineCap = 'round'; for (const m of r.marks) { const d = r.dots.filter((q) => q.n === m.i && q.u > 0.42), l = m.x1 - m.x; if (l < 22 || short(m)) continue; const N5 = 6; for (let k = 0; k < N5; k++) { const f = ((k + 0.5) / N5 - 0.5) * 1.02 + (hash(m.i, k) - 0.5) * 0.1, a = Math.floor(d.length * (0.08 + hash(m.i + 5, k) * 0.72)), z = Math.floor(d.length * (0.7 + hash(m.i + 2, k) * 0.34)); g.lineWidth = 0.45 + hash(k, m.i) * 0.65; trace(g, d.slice(a, z), f * o.size * m.v); g.stroke(); } } g.restore();
  },
  // one big bead where a note starts, small ones for as long as it lasts
  beads(g, r, o) {
    g.lineWidth = 1; g.globalAlpha *= 0.75; trace(g, r.dots); g.stroke(); g.globalAlpha /= 0.75;
    for (const m of r.marks) { const d = r.dots.filter((q) => q.n === m.i), R = o.size * (0.26 + 0.3 * m.v), len = m.x1 - m.x; drop(g, m.x + Math.min(R * 0.7, len / 2), d[0]?.y ?? m.y, R, R * 1.06, m.i * 7 + 1); if (short(m)) continue; const gap = R * 1.36; for (const [k, q] of along(d, () => gap, R * 2.05).entries()) { const s = R * (0.62 - 0.2 * q.u); drop(g, q.x, q.y, s, s * 0.92, m.i * 13 + k); } }
  },
  // thread: stitches of the note's length, a cross where it starts
  stitch(g, r, o) {
    g.lineCap = 'round'; const L = o.size * 0.82;
    for (const m of r.marks) { const d = r.dots.filter((q) => q.n === m.i), t = 1.5 + m.v * o.size * 0.17, c = o.size * (0.2 + 0.22 * m.v); g.lineWidth = t; const y = d[0]?.y ?? m.y, x = m.x + c * 0.7; g.beginPath(); g.moveTo(x - c, y - c * 1.1); g.lineTo(x + c * 0.9, y + c); g.moveTo(x + c, y - c); g.lineTo(x - c * 0.8, y + c * 1.1); g.stroke(); if (short(m)) continue; const room = m.x1 - m.x - c * 2; if (room > 3 && room < L * 1.6) { g.beginPath(); g.moveTo(m.x + c * 2 + 1.5, y + 0.6); g.lineTo(m.x1 - 1, y - 0.4); g.stroke(); continue; } for (const [k, q] of along(d, () => L * 1.5, c * 2.1 + L * 0.5).entries()) { const e = L * 0.46 * (0.9 + hash(m.i, k) * 0.25), tilt = (hash(k, m.i) - 0.5) * 1.6; g.beginPath(); g.moveTo(q.x - q.ny * e, q.y + q.nx * e - tilt); g.lineTo(q.x + q.ny * e, q.y - q.nx * e + tilt); g.stroke(); } }
    g.lineWidth = 1; g.globalAlpha *= 0.6; for (let i = 0; i < r.dots.length; ) { if (r.dots[i].n >= 0) { i++; continue; } let j = i; while (j < r.dots.length && r.dots[j].n < 0) j++; trace(g, r.dots.slice(Math.max(0, i - 1), j + 1)); g.stroke(); i = j; } g.globalAlpha /= 0.6;
  },
  // a folded strip: flat along the note, a crease at every change
  fold(g, r, o) {
    const pts = r.marks.map((m) => { const d = r.dots.filter((q) => q.n === m.i), a = d[0], z = d[d.length - 1]; return { m, a, z, d, h: o.size * (0.26 + 0.34 * m.v) }; });
    pts.forEach((p, k) => { const nx = pts[k + 1]; if (nx) { g.save(); g.globalAlpha *= 0.42; g.beginPath(); g.moveTo(p.z.x, p.z.y - p.h); g.lineTo(nx.a.x, nx.a.y - nx.h); g.lineTo(nx.a.x, nx.a.y + nx.h); g.lineTo(p.z.x, p.z.y + p.h); g.closePath(); g.fill(); g.restore(); } });
    pts.forEach((p, k) => { const cut = Math.min(5, (p.z.x - p.a.x) * 0.3), first = !k, last = k === pts.length - 1; g.beginPath(); g.moveTo(p.a.x, p.a.y - p.h); for (const q of p.d) g.lineTo(q.x, q.y - p.h); if (last) g.lineTo(p.z.x - cut, p.z.y); for (const q of [...p.d].reverse()) g.lineTo(q.x, q.y + p.h); if (first) g.lineTo(p.a.x + 0.5, p.a.y + p.h); g.closePath(); g.fill(); });
  },
  // a wire coil: the louder, the wider the turns; it uncoils while the note lasts
  spring(g, r, o) {
    const d = calm(r.dots, 1); g.lineWidth = 1.45; g.lineJoin = 'round'; g.lineCap = 'round'; g.beginPath(); let ph = -Math.PI / 2, first = true;
    for (let i = 1; i < d.length; i++) { const a = d[i - 1], b = d[i], l = Math.hypot(b.x - a.x, b.y - a.y), k = Math.max(1, Math.ceil(l / 0.55)); for (let j = 0; j < k; j++) { const u = j / k, q = mix(a.u, b.u, u), on = b.n < 0 ? 0 : Math.min(1, q * 7 + 0.35) * (1 - 0.5 * q), R = o.size * 0.56 * b.w * on; ph += (l / k) * ((Math.PI * 2) / (o.size * 0.46)); const x = mix(a.x, b.x, u) + Math.cos(ph) * R * 0.46, y = mix(a.y, b.y, u) + Math.sin(ph) * R; if (first) g.moveTo(x, y); else g.lineTo(x, y); first = false; } } g.stroke();
    for (const m of r.marks) { const h = o.size * (0.2 + 0.34 * m.v), y = r.dots.find((q) => q.n === m.i)?.y ?? m.y; g.lineWidth = 2.4; g.beginPath(); g.moveTo(m.x + 0.6, y - h); g.lineTo(m.x + 1.2, y + h); g.stroke(); }
  },
  // a stick of chalk on its side: a dry edge and the tooth of the paper showing through
  chalk(g, r, o) {
    for (const m of r.marks) {
      const d = r.dots.filter((q) => q.n === m.i), H = o.size * (0.24 + 0.32 * m.v); if (d.length < 2) continue;
      band(g, d, (_q, i) => { const e = Math.min(1, 0.55 + i / 4) * Math.min(1, 0.6 + (d.length - 1 - i) / 4); return [H * e * (0.86 + hash(m.i + i, 1) * 0.3), H * e * (0.86 + hash(m.i + i, 2) * 0.3)]; });
      g.save(); g.fillStyle = o.paper; for (const [k, q] of along(d, () => 1.9, 1).entries()) for (let j = 0; j < 3; j++) { const h = hash(m.i * 97 + k, j); if (h > 0.4 + q.u * 0.34) continue; const y = q.y + (hash(k, j + 5) - 0.5) * 2 * H, l = 1.2 + hash(j, k) * 3.4, t = 0.5 + hash(k + 3, j) * 0.9; g.beginPath(); g.moveTo(q.x - l / 2, y); g.quadraticCurveTo(q.x, y - t * 1.4, q.x + l / 2, y - 0.6); g.quadraticCurveTo(q.x, y + t, q.x - l / 2, y); g.fill(); } g.restore();
    }
    for (let i = 0; i < r.dots.length; i++) { const q = r.dots[i]; if (q.n < 0 && hash(i, r.seed) > 0.3) drop(g, q.x + (hash(i, 4) - 0.5) * 1.4, q.y, 1 + hash(i, 2) * 0.5, 0.8, i); }
  },
  // the least there can be: a thin wire, one knot
  wire(g, r, o) {
    g.lineCap = 'round'; g.lineWidth = 1.9; trace(g, r.dots); g.stroke(); for (const m of r.marks) { const R = o.size * (0.12 + 0.24 * m.v), d = r.dots.find((q) => q.n === m.i); drop(g, m.x + R * 0.8, d?.y ?? m.y, R, R, m.i + 3); }
  },
  // said twice: the stroke, and a hollow one just behind it
  twin(g, r, o) {
    const w = soft(r.dots), k = o.size * 0.3; g.lineJoin = 'round'; g.lineWidth = 1.3; g.save(); g.globalAlpha *= 0.62; g.translate(k * 0.85, k * 1.25); for (const m of r.marks) { const d = r.dots.filter((q) => q.n === m.i), h = o.size * 0.26 * m.v + 0.8; g.beginPath(); for (const q of d) g.lineTo(q.x, q.y - h); for (const q of [...d].reverse()) g.lineTo(q.x, q.y + h); g.closePath(); g.stroke(); } g.restore();
    band(g, r.dots, (q, i) => { const h = q.n < 0 ? 0.7 : o.size * 0.26 * w[i] * Math.min(1, 0.7 + q.u * 3) + 0.8; return [h, h]; });
  },
  // twisted cord: heavy, even, cut square; a single strand on the way to a far note
  rope(g, r, o) {
    const w = soft(r.dots, 3), H = (i: number) => o.size * (0.2 + 0.42 * w[i]), D = r.dots, thin = D.map((q, i) => { if (q.n >= 0) return 1; const a = D[Math.max(0, i - 1)], b = D[Math.min(D.length - 1, i + 1)]; return 0.72 - 0.5 * (Math.abs(b.y - a.y) / (Math.hypot(b.x - a.x, b.y - a.y) || 1)) ** 2; }); // a leap is one loose strand, or fast wide leaps would clot
    band(g, D, (_q, i) => { const h = H(i) * thin[i]; return [h, h]; }); g.save(); g.strokeStyle = o.paper; g.lineWidth = 1.5; g.lineCap = 'butt'; for (const q of along(r.dots, () => Math.max(5, o.size * 0.42), o.size * 0.55)) { if (q.n < 0) continue; const h = o.size * (0.2 + 0.42 * q.w) * 0.94; g.beginPath(); g.moveTo(q.x - h * 0.55, q.y + h); g.quadraticCurveTo(q.x - h * 0.05, q.y + h * 0.2, q.x + h * 0.55, q.y - h); g.stroke(); } g.restore();
    for (const m of r.marks) { const d = r.dots.find((q) => q.n === m.i), h = o.size * (0.26 + 0.44 * m.v); g.fillRect(m.x, (d?.y ?? m.y) - h, 3, h * 2); }
  },
};
/** Draw strokes in one look. The colour is the caller's: ink, or the accent for what sounds now. */
export function paint(g: G, look: LookId, rs: Run[], o: Ink) { g.save(); g.fillStyle = o.ink; g.strokeStyle = o.ink; for (const r of rs) if (r.dots.length) { g.save(); DRAW[look](g, r, o); g.restore(); } g.restore(); }
export const paintNote = (g: G, look: LookId, rs: Run[], i: number, o: Ink) => { const r = rs.find((x) => x.marks.some((m) => m.i === i)); if (r) paint(g, look, [partOf(r, i)], o); };
/** A proposal: the same gesture, only outlined with dashes. Rests stay empty. */
export function paintGhost(g: G, rs: Run[], o: Ink) {
  g.save(); g.strokeStyle = o.ink; g.fillStyle = o.ink; g.lineWidth = 1.5; g.lineJoin = 'round';
  for (const r of rs) { for (const m of r.marks) { const d = r.dots.filter((q) => q.n === m.i), h = o.size * (0.22 + 0.24 * m.v); g.beginPath(); g.moveTo(m.x, m.y); for (const q of d) g.lineTo(q.x, q.y - h * clamp(q.u * 12, 0, 1)); g.lineTo(m.x1, (d[d.length - 1]?.y ?? m.y)); for (const q of [...d].reverse()) g.lineTo(q.x, q.y + h * clamp(q.u * 12, 0, 1)); g.closePath(); g.save(); g.globalAlpha *= 0.13; g.fill(); g.restore(); g.setLineDash([4, 3]); g.stroke(); g.setLineDash([]); drop(g, m.x + 2, m.y, 2.7, 2.7, m.i); } g.setLineDash([1.5, 3.5]); for (let i = 0; i < r.dots.length; ) { if (r.dots[i].n >= 0) { i++; continue; } let j = i; while (j < r.dots.length && r.dots[j].n < 0) j++; trace(g, r.dots.slice(Math.max(0, i - 1), j + 1)); g.stroke(); i = j; } g.setLineDash([]); }
  g.restore();
}
