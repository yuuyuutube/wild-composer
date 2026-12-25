/**
 * The surface of a vessel: one printed plate of flat colour, slightly off register, and ink lines that swell and thin
 * like a burin's to give it volume. Fifteen materials are fifteen ways of drawing. Everything sits on the turning body, so it turns with it.
 */
import type { Skin } from '../model/types';
import type { Look, Place } from './form';

export const INK = '#1e1c1a', PAPER = '#f8f5ef', ACCENT = '#2456a6';
const N = 72, M = 96, TILT = 0.23, TAU = Math.PI * 2, PI = Math.PI;
/** Rows and columns of the drawn mesh. */
const VR = 56, VC = 96;
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x)), S = (f: number) => f * f * (3 - 2 * f);
export function hash(a: number, b: number): number { let h = (Math.imul(a | 0, 374761393) ^ Math.imul(Math.round(b * 100) | 0, 668265263)) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
/** Smooth noise around the body (x in turns, closed) and up the side. */
function noise(x: number, y: number, per: number, seed: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), fx = S(x - xi), fy = S(y - yi), w = (i: number) => ((i % per) + per) % per, g = (i: number, j: number) => hash(w(i) + j * 131, seed);
  return (g(xi, yi) * (1 - fx) + g(xi + 1, yi) * fx) * (1 - fy) + (g(xi, yi + 1) * (1 - fx) + g(xi + 1, yi + 1) * fx) * fy;
}

export interface Ink {
  /** Flat plate, and a second flat tone for the side away from the light. */
  tint: string; deep: string; /** Other batches of the same ink. */ alts?: string[];
  /** Outline weight; 0 = no outline. */
  edge: number; line?: string; /** false = no flat plate. */ plate?: boolean; /** false = no mouth ring. */ mouth?: boolean;
  /** Changes the body itself. Radius factor at height u, angle th (0…2π). */
  form?: (u: number, th: number, l: Look) => number;
  draw: (s: Surf) => void;
}
interface Motion { breath: number; lean: number; swell: number; press: number }
interface Mesh { g: Float32Array; d: Float32Array; slope: Float32Array; /** Height of each drawn row: closer together where the outline turns fast. */ U: Float32Array }
const meshes = new WeakMap<Look, Mesh>();
function meshOf(l: Look): Mesh {
  const old = meshes.get(l); if (old) return old;
  const W = M + 1, g = new Float32Array((N + 1) * W), d = new Float32Array((N + 1) * W), slope = new Float32Array(N + 1), own = SKINS[l.skin].form, oth = l.graft && SKINS[l.graft.skin].form, share = l.graft ? clamp(l.graft.at, 0, 1) : 1;
  const cs = l.ribs.map((r) => Array.from({ length: W }, (_, j) => [Math.cos(r.k * (j / M) * TAU + r.phase), Math.sin(r.k * (j / M) * TAU + r.phase)]));
  for (let i = 0; i <= N; i++) {
    const u = i / N, tw = l.twist * u;
    const rot = l.ribs.map((r) => [Math.cos(tw * r.k * 0.35), Math.sin(tw * r.k * 0.35)]);
    for (let j = 0; j < W; j++) { let m = 1; for (let q = 0; q < cs.length; q++) m += l.ribs[q].amp[i] * (cs[q][j][0] * rot[q][0] - cs[q][j][1] * rot[q][1]); const th = (j / M) * TAU; if (own) m *= 1 + (own(u, th, l) - 1) * share; if (oth) m *= 1 + (oth(u, th, l) - 1) * (1 - share); g[i * W + j] = m; }
    for (let j = 0; j < W; j++) { const a = g[i * W + Math.max(0, j - 1)], b = g[i * W + Math.min(M, j + 1)]; d[i * W + j] = (b - a) / ((j > 0 && j < M ? 2 : 1) * (TAU / M)) / g[i * W + j]; }
    slope[i] = (l.rad[Math.min(N, i + 1)] - l.rad[Math.max(0, i - 1)]) * N / 2;
  }
  const len = [0]; for (let i = 1; i <= N; i++) len.push(len[i - 1] + Math.hypot(1 / N, (l.rad[i] - l.rad[i - 1]) * 0.55) + 0.2 / N);
  const U = new Float32Array(VR + 1); for (let q = 0, i = 1; q <= VR; q++) { const t = (q / VR) * len[N]; while (i < N && len[i] < t) i++; U[q] = clamp((i - 1 + (t - len[i - 1]) / (len[i] - len[i - 1])) / N, 0, 1); }
  const m = { g, d, slope, U }; meshes.set(l, m); return m;
}

/** One vessel, placed and turned: where every point of its skin is, how dark it is, and the tools to draw on it. */
export class Surf {
  x = 0; y = 0; /** 0 lit … 1 dark. */ sh = 0; /** > 0 = faces you. */ vis = 0; /** Angle its skin faces: π/2 = you. */ nt = 0;
  readonly k: number; readonly R: number; readonly H: number; /** Line weight. */ readonly w: number;
  private m: Mesh; private X!: Float32Array; private Y!: Float32Array; private ends!: Float32Array; private P!: number[]; private px: number[] = []; private body_: Path2D | null = null;
  /** Height of each row. */ U: Float32Array; shs!: Float32Array; nts!: Float32Array; viz!: Float32Array;
  constructor(readonly c: CanvasRenderingContext2D, readonly l: Look, readonly p: Place, readonly spin: number, readonly t: number, readonly mo: Motion) {
    this.m = meshOf(l); this.U = this.m.U; this.k = p.k; this.R = p.R * (1 + mo.press * 0.035); this.H = p.H * (1 - mo.press * 0.03); this.w = 0.55 + 0.75 * Math.min(1.25, p.k); this.mesh();
  }
  leanAt(u: number) { return this.mo.lean * u ** 1.5; }
  at(u: number, v: number): void {
    const { l, m, mo, p } = this, f = clamp(u, 0, 1) * N, i = Math.min(N - 1, f | 0), fu = f - i; let q = (v - this.spin) / TAU; q = (q - Math.floor(q)) * M; const j = Math.min(M - 1, q | 0), fj = q - j, a = i * (M + 1) + j, b = a + M + 1, w0 = (1 - fu) * (1 - fj), w1 = (1 - fu) * fj, w2 = fu * (1 - fj), w3 = fu * fj;
    const g = m.g[a] * w0 + m.g[a + 1] * w1 + m.g[b] * w2 + m.g[b + 1] * w3, d = m.d[a] * w0 + m.d[a + 1] * w1 + m.d[b] * w2 + m.d[b + 1] * w3, r = this.R * (l.rad[i] + (l.rad[i + 1] - l.rad[i]) * fu) * (1 + (g - 1) * (1 + mo.swell)) * (1 + mo.breath);
    const sl = (m.slope[i] + (m.slope[i + 1] - m.slope[i]) * fu) * this.R / this.H, nz = 1 / Math.sqrt(1 + sl * sl), ny = -sl * nz;
    this.x = p.cx + this.leanAt(u) + r * Math.cos(v); this.y = p.foot - u * this.H + r * Math.sin(v) * TILT; this.nt = v - d;
    this.vis = Math.sin(this.nt) * nz * 0.973 + ny * TILT; this.sh = clamp(0.5 - 0.62 * (Math.cos(this.nt - 2.25) * nz * 0.85 + ny * 0.4), 0, 1);
  }
  private mesh() {
    const n = (VR + 1) * VC, X = this.X = new Float32Array(n), Y = this.Y = new Float32Array(n), sh = this.shs = new Float32Array(n), nt = this.nts = new Float32Array(n), vz = this.viz = new Float32Array(n), e = this.ends = new Float32Array((VR + 1) * 4);
    for (let i = 0, o = 0; i <= VR; i++) { let lo = 1e9, hi = -1e9; for (let j = 0; j < VC; j++, o++) { this.at(this.U[i], (j / VC) * TAU); X[o] = this.x; Y[o] = this.y; sh[o] = this.sh; nt[o] = this.nt; vz[o] = this.vis; if (this.x < lo) lo = this.x; if (this.x > hi) hi = this.x; }
      // the edge you see is not where the row is widest: on a shoulder it lies behind, under a belly in front
      const v = this.rim(i), cx = this.p.cx + this.leanAt(this.U[i]), y = this.p.foot - this.U[i] * this.H, q = Math.sin(v) * TILT; e[i * 4] = cx + (lo - cx) * Math.cos(v); e[i * 4 + 1] = y + (cx - lo) * q; e[i * 4 + 2] = cx + (hi - cx) * Math.cos(v); e[i * 4 + 3] = y + (hi - cx) * q; }
    const P: number[] = []; for (let i = VR; i >= 0; i--) P.push(e[i * 4 + 2], e[i * 4 + 3]); const a = this.rim(0), b = this.rim(VR);
    for (let j = 0; j < VC; j += 2) { const v = (j / VC) * TAU; if (v > a + 0.04 && v < PI - a - 0.04) P.push(X[j], Y[j]); } for (let i = 0; i <= VR; i++) P.push(e[i * 4], e[i * 4 + 1]);
    for (let j = 0; j < VC; j += 2) { const q = (j + VC / 2 - 4) % VC, v = (q / VC) * TAU, w = v < PI / 2 ? v + TAU : v; if (w > PI - b + 0.04 && w < TAU + b - 0.04) P.push(X[VR * VC + q], Y[VR * VC + q]); }
    this.P = P;
  }
  /** Angle at which row i turns out of sight. */
  private rim(i: number) { const f = this.U[i] * N, a = Math.min(N - 1, Math.floor(f)), sl = (this.m.slope[a] + (this.m.slope[a + 1] - this.m.slope[a]) * (f - a)) * this.R / this.H; return Math.asin(clamp((sl * TILT) / 0.973, -0.985, 0.985)); }
  /** The whole silhouette, grown by `g` px. */
  hull(g = 0, ox = 0, oy = 0): Path2D {
    const h = new Path2D(), P = this.P, n = P.length / 2;
    for (let i = 0; i < n; i++) { let nx = 0, ny = 0; if (g) { const a = ((i + n - 1) % n) * 2, b = ((i + 1) % n) * 2, dx = P[b] - P[a], dy = P[b + 1] - P[a + 1], d = Math.hypot(dx, dy) || 1; nx = (dy / d) * g; ny = (-dx / d) * g; } if (i) h.lineTo(P[i * 2] + nx + ox, P[i * 2 + 1] + ny + oy); else h.moveTo(P[0] + nx + ox, P[1] + ny + oy); }
    h.closePath(); return h;
  }
  get body(): Path2D { return (this.body_ ??= this.hull(0)); }

  // ── tools ──
  /** Collect a line point by point, each with its own thickness, then lay it into the current path as one solid shape. */
  to(x: number, y: number, w: number) { if (w < 0.22) this.lift(); else this.px.push(x, y, w); }
  lift() {
    const p = this.px, n = p.length / 3; if (n > 1) { const c = this.c, side = (s: number, i: number) => { const a = Math.max(0, i - 1) * 3, b = Math.min(n - 1, i + 1) * 3, dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], q = (p[i * 3 + 2] / 2 / (Math.hypot(dx, dy) || 1)) * s; return [p[i * 3] - dy * q, p[i * 3 + 1] + dx * q] as const; }; for (let i = 0; i < n; i++) { const [x, y] = side(1, i); if (i) c.lineTo(x, y); else c.moveTo(x, y); } for (let i = n - 1; i >= 0; i--) { const [x, y] = side(-1, i); c.lineTo(x, y); } c.closePath(); } p.length = 0;
  }
  begin() { this.c.beginPath(); }
  fill(col = INK, a = 1) { this.lift(); const c = this.c; c.globalAlpha = a; c.fillStyle = col; c.fill(); c.globalAlpha = 1; }
  /** Up the side at body angle th. */
  merid(th: number, u0: number, u1: number, w: (sh: number, u: number) => number, step = 5) {
    const v = th + this.spin, n = Math.max(3, Math.round(((u1 - u0) * this.H) / (step * Math.max(0.6, this.k)))), z = Math.round(th * 100);
    for (let i = 0; i <= n; i++) { const u = u0 + ((u1 - u0) * i) / n; this.at(u, v); if (this.vis <= 0.02) this.lift(); else this.to(this.x + (hash(i, z) - 0.5) * 0.5 * this.k, this.y, w(this.sh, u) * (0.9 + hash(i + 7, z) * 0.2)); } this.lift();
  }
  /** Across the front at height u, or along any path u(v). */
  lat(u: number | ((v: number) => number), v0: number, v1: number, w: (sh: number, v: number) => number, step = 0.075, back = false) {
    const n = Math.max(3, Math.round(Math.abs(v1 - v0) / (this.k < 0.5 ? step * 2 : step)));
    for (let i = 0; i <= n; i++) { const v = v0 + ((v1 - v0) * i) / n, q = typeof u === 'number' ? u : u(v); if (q < 0 || q > 1) { this.lift(); continue; } this.at(q, v); if (back ? this.vis > 0 : this.vis <= -0.02) this.lift(); else this.to(this.x, this.y, w(this.sh, v)); } this.lift();
  }
  /** Lines all the way around, unevenly spaced about `gap` px apart at the widest. */
  ribs(gap: number, w: (sh: number, u: number) => number, u0 = 0.01, u1 = 0.99) { const n = Math.max(5, Math.round((TAU * this.R) / (gap * (0.42 + 0.58 * Math.min(1.2, this.k))))); for (let i = 0; i < n; i++) this.merid(((i + (hash(i, 31) - 0.5) * 0.3) / n) * TAU, u0 + hash(i, 6) * 0.02, u1 - hash(i, 8) * 0.03, w); }
  /** Fill wherever f ≥ 0 on the side facing you, with true edges between mesh points. */
  area(f: (u: number, v: number, sh: number, nt: number) => number) {
    const c = this.c, F = fld, i2 = VR + 1, st = this.k < 0.5 ? 2 : 1, j0 = -8, j1 = VC / 2 + 8;
    for (let i = 0; i < i2; i++) for (let j = j0; j <= j1; j += st) { const o = i * VC + ((j + VC) % VC); F[i * COLS + j - j0] = f(this.U[i], (j / VC) * TAU, this.shs[o], this.nts[o] + (this.nts[o] > PI * 1.6 ? -TAU : 0)); }
    const X = this.X, Y = this.Y, V = this.viz, at = (i: number, j: number) => i * VC + ((j + VC) % VC);
    for (let i = 0; i < VR; i += st) { const n = Math.min(VR, i + st), A = i * COLS - j0, B = n * COLS - j0; let run = NaN;
      // whole cells in a row are laid down as one strip: far fewer edges to print
      const strip = (to: number) => { if (run !== run) return; for (let j = run; j <= to; j += st) { const o = at(i, j); if (j === run) c.moveTo(X[o], Y[o]); else c.lineTo(X[o], Y[o]); } for (let j = to; j >= run; j -= st) { const o = at(n, j); c.lineTo(X[o], Y[o]); } c.closePath(); run = NaN; };
      for (let j = j0; j < j1; j += st) {
        const f = [F[A + j], F[A + j + st], F[B + j + st], F[B + j]], on = f.filter((q) => q >= 0).length;
        if (!on || V[at(i, j)] + V[at(i, j + st)] + V[at(n, j + st)] + V[at(n, j)] < -0.1) { strip(j); continue; }
        if (on === 4) { if (run !== run) run = j; continue; } strip(j);
        const o = [at(i, j), at(i, j + st), at(n, j + st), at(n, j)]; let first = true; const put = (x: number, y: number) => { if (first) c.moveTo(x, y); else c.lineTo(x, y); first = false; };
        for (let q = 0; q < 4; q++) { const z = (q + 1) % 4, a = o[q], b = o[z]; if (f[q] >= 0) put(X[a], Y[a]); if (f[q] >= 0 !== f[z] >= 0) { const s = f[q] / (f[q] - f[z]); put(X[a] + (X[b] - X[a]) * s, Y[a] + (Y[b] - Y[a]) * s); } }
        c.closePath();
      } strip(j1); }
  }
  /** Lines where f crosses whole numbers (rings of a tree, edges of a stain). */
  iso(f: (u: number, v: number) => number, w: (n: number) => number, col = INK) {
    const c = this.c, F = fld, st = this.k < 0.5 ? 2 : 1, j0 = 0, j1 = VC / 2, byW = new Map<number, number[]>();
    for (let i = 0; i <= VR; i += st) for (let j = j0; j <= j1; j += st) F[i * COLS + j] = f(this.U[i], (j / VC) * TAU);
    for (let i = 0; i + st <= VR; i += st) for (let j = j0; j < j1; j += st) {
      const q = [[i, j], [i, j + st], [i + st, j + st], [i + st, j]], z = q.map(([a, b]) => F[a * COLS + b]), lo = Math.ceil(Math.min(...z)), hi = Math.floor(Math.max(...z)); if (hi - lo > 3 || this.viz[i * VC + j] < 0) continue;
      for (let n = lo; n <= hi; n++) { const wd = Math.round(w(n) * 5) / 5; if (wd < 0.2) continue; const pt: number[] = []; for (let e = 0; e < 4; e++) { const a = z[e] - n, b = z[(e + 1) % 4] - n; if (a >= 0 === b >= 0) continue; const s = a / (a - b), A = q[e], B = q[(e + 1) % 4], o = A[0] * VC + A[1], p = B[0] * VC + B[1]; pt.push(this.X[o] + (this.X[p] - this.X[o]) * s, this.Y[o] + (this.Y[p] - this.Y[o]) * s); } if (pt.length >= 4) { const L = byW.get(wd); if (L) L.push(...pt.slice(0, 4)); else byW.set(wd, pt.slice(0, 4)); } }
    }
    c.strokeStyle = col; for (const [wd, L] of byW) { c.lineWidth = wd; c.beginPath(); for (let i = 0; i < L.length; i += 4) { c.moveTo(L[i], L[i + 1]); c.lineTo(L[i + 2], L[i + 3]); } c.stroke(); }
  }
  /** An uneven dab, never a perfect circle. */
  dab(x: number, y: number, r: number, z: number) { const c = this.c, a = hash(z, 3) * 3, q = r * (0.74 + 0.24 * hash(z, 4)); if (r < 0.9) { c.rect(x - r * 0.8, y - q * 0.8, r * 1.6, q * 1.6); return; } c.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); c.ellipse(x, y, r, q, a, 0, TAU); }
  /** n fixed places on the body, even but not regular, filled with `col` in small batches (one huge path is slow to print). */
  spots(n: number, z: number, col: string, f: (i: number, h: number) => void, alpha = 1) { let m = 0; this.begin(); for (let i = 0; i < n; i++) { const u = (i + 0.5) / n, a = i * 2.39996 + hash(i, z) * 0.9; if (Math.sin(a + this.spin) < -0.3) continue; this.at(clamp(u + (hash(i, z + 1) - 0.5) * 0.06, 0.005, 0.995), a + this.spin); if (this.vis > 0.03) { f(i, hash(i, z + 2)); if (++m % 160 === 0) { this.fill(col, alpha); this.begin(); } } } this.fill(col, alpha); }
  /** Work inside the silhouette. */
  inside(f: () => void) { const c = this.c; c.save(); c.clip(this.body); f(); c.restore(); }
  count(per: number) { return Math.round((this.R * this.H * 2.4) / (per * per * (0.35 + 0.65 * Math.min(1.2, this.k)) ** 2)); }

  // ── the print ──
  draw(k: Ink) {
    const c = this.c, w = this.w, ex = k.edge * w;
    if (k.edge) { c.fillStyle = k.line ?? INK; c.fill(this.hull(ex, ex * 0.22, ex * 0.18)); } if (k.plate !== false) { c.fillStyle = PAPER; c.fill(this.body); }
    if (k.plate !== false) { c.save(); c.globalCompositeOperation = 'multiply'; c.fillStyle = k.alts ? k.alts[this.l.seed % k.alts.length] : k.tint; c.fill(this.hull(-0.5, 3.4 * w - 1.4, -2 * w + 0.6)); c.restore(); }
    this.inside(() => { k.draw(this); this.dust(); });
    if (this.l.open > 0.7) this.inside(() => { this.begin(); this.merid(0.001, 0.06, 0.97, () => (0.5 + this.l.open) * this.w); this.fill(k.line ?? INK); });
    if (k.mouth !== false) this.mouth(k); (k as Ink & { after?: (s: Surf) => void }).after?.(this);
  }
  /** Noise in the sound: loose flecks where in its life the noise is. */
  private dust() { const g = this.l.grain, n = this.count(9); this.spots(n, 71, INK, (i, h) => { const u = (i + 0.5) / n, a = g[Math.round(u * N)]; if (h < a * 0.95 && a > 0.04) this.dab(this.x, this.y, (0.55 + hash(i, 5) * 1.25) * (0.5 + 0.6 * Math.min(1.2, this.k)), i); }, 0.85); }
  private mouth(k: Ink) {
    const c = this.c, o = VR * VC, cx = this.p.cx + this.leanAt(1), cy = this.p.foot - this.H, loop = (q: number, dy = 0, g = 0) => { c.beginPath(); for (let j = 0; j < VC; j += 2) { const v = (j / VC) * TAU, x = cx + (this.X[o + j] - cx) * q + g * Math.cos(v), y = cy + (this.Y[o + j] - cy) * q + dy + g * 0.8 * Math.sin(v); if (j) c.lineTo(x, y); else c.moveTo(x, y); } c.closePath(); };
    loop(1, 0, k.edge * this.w * 0.75); c.fillStyle = k.line ?? INK; c.fill(); loop(1); c.fillStyle = PAPER; c.fill(); loop(0.8, 0.4 * this.k); c.fillStyle = k.line ?? INK; c.fill();
    if (this.l.rad[N] > 0.4) { c.save(); loop(0.78, 0.4 * this.k); c.clip(); loop(0.78, 0.4 * this.k + this.R * 0.075); c.fillStyle = k.deep; c.fill(); c.restore(); }
  }
  /** Shade side as one hard-edged second printing. */
  dark(col: string, from = 0.72) { const c = this.c; c.save(); c.globalCompositeOperation = 'multiply'; c.beginPath(); this.area((_u, _v, sh) => sh - from); c.fillStyle = col; c.fill(); c.restore(); }
  /** Where the light catches: its height is how open the filter is, and it moves when the filter moves. */
  gleam(v0: number, half: number, tall: number, col = PAPER, a = 1) { const { at, rate, depth } = this.l.shine, m = at + (rate ? depth * Math.sin(TAU * rate * this.t) : 0); this.begin(); this.area((u, _v, _s, nt) => 1 - ((nt - v0) / half) ** 2 - Math.abs((u - m) / tall) ** 2.6); this.fill(col, a); }
  /** The outline alone. */
  contour(col: string, w: number, dx = 0, dy = 0) { const c = this.c; c.strokeStyle = col; c.lineWidth = w * this.w; c.stroke(this.hull(0, dx, dy)); if (this.l.rad[N] > 0) { c.beginPath(); for (let j = 0; j <= VC; j += 4) { const o = VR * VC + (j % VC); if (j) c.lineTo(this.X[o] + dx, this.Y[o] + dy); else c.moveTo(this.X[o] + dx, this.Y[o] + dy); } c.stroke(); } }
  /** Another layer of the sound, printed first in its own ink. */
  ghost(i: number, bare: boolean) { const c = this.c, col = BEHIND[i % 3]; if (bare) { this.contour(col, 1.8); return; } c.fillStyle = col; c.fill(this.hull(0)); if (this.k > 0.5) { this.begin(); for (const z of [0, 2]) { for (let q = 0; q <= VR; q++) this.to(this.ends[q * 4 + z] - 3 * this.w, this.ends[q * 4 + z + 1] - 2 * this.w, 1.1 * this.w); this.lift(); } this.fill('#5e5850'); } }
  /** A smaller one would be hidden: it shows through as a dashed line. */
  through(front: Surf, i: number) { const c = this.c; c.save(); c.clip(front.body); c.globalCompositeOperation = 'multiply'; c.setLineDash([7 * this.k, 5 * this.k]); this.contour(BEHIND[i % 3], 1.5); c.restore(); }
  /** The other parent's skin from the top down to `at`, joined along a crooked mended line. */
  graft(k: Ink, at: number) {
    const c = this.c, edge = (v: number) => at + 0.045 * Math.sin((v - this.spin) * 2 + 1) + 0.03 * Math.sin((v - this.spin) * 5), pts: number[] = []; for (let i = 0; i <= 30; i++) { const v = -0.12 + (i / 30) * (PI + 0.24); this.at(clamp(edge(v), 0, 1), v); pts.push(this.x + (i === 0 ? 60 : i === 30 ? -60 : 0) * this.k, this.y); }
    c.save(); c.beginPath(); c.moveTo(this.p.cx + this.R * 2, this.p.foot - this.H * 1.4); for (let i = 0; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]); c.lineTo(this.p.cx - this.R * 2, this.p.foot - this.H * 1.4); c.closePath(); c.clip(); c.fillStyle = '#eeeae2'; c.fill(this.hull(this.w * 5)); this.draw(k); c.restore();
    if (at > 0.02 && at < 0.98) { this.begin(); this.lat((v) => clamp(edge(v), 0, 1), 0, PI, (_s, v) => (2.2 + 1.2 * Math.sin(v * 7)) * this.w); this.fill(INK); }
  }
  /** A sounding note: one line of cobalt around the body, cut clear of the drawing below it. */
  ring(u: number, col: string, w: number) { const q = w * (0.5 + 0.55 * Math.min(1.3, this.k)); for (const [cc, g] of [[PAPER, q * 2.1], [col, q]] as const) { this.begin(); this.lat(clamp(u, 0, 1), -0.16, PI + 0.16, (_s, v) => g * (0.7 + 0.45 * Math.sin(clamp(v, 0, PI)))); this.fill(cc); } }
}
const COLS = VC / 2 + 24, fld = new Float32Array((VR + 1) * COLS);
const BEHIND = ['#b9c1ae', '#dcc595', '#c9ad9b'];

// ── fifteen ways to draw ──
/** Rows where a stepped machine changes plate. */
const plates = (l: Look) => 5 + (l.seed % 3);
const plateRad = (u: number, l: Look) => { const n = plates(l), i = Math.min(n - 1, Math.floor(u * n)), mid = Math.round(((i + 0.5) / n) * N); return l.rad[mid] / Math.max(0.05, l.rad[Math.min(N, Math.round(u * N))]); };
const turns = (s: Surf, gap: number) => Math.max(5, Math.round(s.H / (gap * (0.5 + 0.5 * Math.min(1.3, s.k)))));

type Full = Ink & { after?: (s: Surf) => void };
export const SKINS: Record<Skin, Full> = {
  // you look through it: the far side in thin lines, two tall slits of light, colour only pooled in the thick base
  glass: {
    tint: '#dfe8e0', deep: '#a9c2b8', edge: 1.7, line: '#2c3f3b',
    draw(s) {
      s.begin(); const n = Math.max(5, Math.round(13 * Math.min(1, 0.4 + s.k * 0.6))); for (let i = 0; i < n; i++) { const v = PI + ((i + 0.5) / n) * PI; for (let q = 0; q <= 40; q++) { const u = 0.03 + (q / 40) * 0.93; s.at(u, Math.floor((v - s.spin) / (TAU / (2 * n))) * (TAU / (2 * n)) + s.spin); if (s.vis > 0) s.lift(); else s.to(s.x, s.y, 0.75 * s.w); } s.lift(); } s.fill('#6f8f86');
      s.c.save(); s.c.globalCompositeOperation = 'multiply'; s.begin(); s.area((u, v) => 0.1 + 0.05 * Math.sin(v * 2 + 1) - u); s.fill('#9dbab0'); s.begin(); s.area((_u, _v, _h, nt) => 0.42 - nt); s.fill('#bcd0c7'); s.c.restore();
      s.begin(); s.ribs(26, (sh) => (0.5 + sh * 0.9) * s.w); s.fill('#2c3f3b');
      s.gleam(2.5, 0.2, 0.3); s.gleam(2.12, 0.07, 0.2);
      s.begin(); s.lat(0.1, 0, PI, () => 1.1 * s.w); s.fill('#2c3f3b');
    },
  },
  // pile: only short brush strokes, dark in the middle and catching light at the edges, the way velvet does
  velvet: {
    tint: '#8a5a5c', deep: '#5d3a40', edge: 0,
    draw(s) {
      const n = s.count(5.6), L = 6.2 * (0.45 + 0.55 * s.k);
      for (const pass of [0, 1]) { s.spots(n, 11 + pass * 9, pass ? '#452a31' : '#d9b9ae', (i, h) => { const rim = 1 - Math.abs(Math.sin(s.nt)), x = s.x, y = s.y, up = 0.7 + h * 0.6, lean = Math.cos(s.nt) * 3.2 * s.k + (hash(i, 40) - 0.5) * 2; const lit = s.sh < 0.3 ? 0.35 : 0; if (pass ? h > 0.32 + rim * 0.5 + lit : h > 1.25 - rim * 1.15 - lit) return; if (pass) { s.to(x, y, 1.9 * s.w); s.to(x + lean * 0.5, y + L * 0.5 * up, 1.4 * s.w); s.to(x + lean, y + L * up, 0.4); } else { s.to(x, y, 1.3 * s.w); s.to(x + lean, y + L * up, 0.4); } s.lift(); }); }
    },
    after(s) { s.begin(); for (const z of [0, 1]) for (let i = 0; i < s.H / (2.6 * (0.4 + 0.6 * s.k)); i++) { const u = (i + hash(i, z)) / (s.H / (2.6 * (0.4 + 0.6 * s.k))), v = z ? 0.02 : PI - 0.02; if (u > 0.985) continue; s.at(u, v); const o = (1.2 + hash(i, z + 5) * 2) * (0.4 + 0.6 * s.k); s.to(s.x - (z ? 2 : -2), s.y - 1, 1.7 * s.w); s.to(s.x + (z ? o : -o), s.y + o * 0.9, 0.5); s.lift(); } s.fill('#6b4147'); },
  },
  // turned from one block: the rings of the tree cut through the curve, with one knot
  wood: {
    tint: '#d9b27a', alts: ['#d9b27a', '#cf9f74', '#e4cb9c'], deep: '#a9743f', edge: 1.7, line: '#3b2716',
    draw(s) {
      const z = s.l.seed, ox = 0.5 + hash(z, 1) * 0.5, oy = hash(z, 2) * 0.8 - 0.4, kn = 0.32 + hash(z, 3) * 0.3, kt = 1.1 + hash(z, 4) * 0.5, rich = s.l.ribs.reduce((a, b) => a + b.amp[20], 0) / 0.3, dens = (s.k < 0.5 ? 4 : 7.5) + rich * (s.k < 0.5 ? 2.5 : 5);
      s.dark('#dcae7c', 0.7);
      const rad = s.l.rad;
      s.iso((u, v) => { const th = v - s.spin, f = u * N, i = Math.min(N - 1, Math.floor(f)), r = rad[i] + (rad[i + 1] - rad[i]) * (f - i), x = r * Math.cos(th), y = r * Math.sin(th), t = ((th % TAU) + TAU) % TAU, dk = Math.min(Math.abs(t - kt), TAU - Math.abs(t - kt)); return dens * Math.hypot(x - ox + u * 0.55, y - oy - u * 0.25) + 0.35 * Math.sin(u * 9 + th) + 3.2 * Math.exp(-(dk * dk * 14 + (u - kn) ** 2 * 190)); }, (n) => (0.6 + (hash(n, z) ** 2) * 2.3) * s.w, '#5a3a1f');
      s.at(kn, kt + s.spin); if (s.vis > 0.15) { s.begin(); s.c.ellipse(s.x, s.y, 5.5 * s.k * Math.abs(Math.sin(s.nt)) + 0.4, 7.5 * s.k, 0.2, 0, TAU); s.fill('#3b2716'); }
    },
  },
  // hard reflections: black bars with knife edges that bend where the ribs bend
  metal: {
    tint: '#dcdfde', alts: ['#dcdfde', '#e2dcc6'], deep: '#7f8587', edge: 1.6,
    draw(s) {
      const bar = (c: number, h: number, wob = 0) => (u: number, _v: number, _s: number, nt: number) => h * (1 + 0.35 * Math.sin(u * 7 + c * 5) * wob) - Math.abs(nt - c);
      s.begin(); s.area((_u, _v, _s, nt) => 1.05 - nt); s.fill('#a5abad'); s.begin(); s.area(bar(2.75, 0.13)); s.fill('#a5abad');
      s.begin(); s.area(bar(0.66, 0.2, 1)); s.fill(); s.begin(); s.area(bar(1.42, 0.075, 1)); s.fill(); s.begin(); s.area(bar(2.96, 0.05)); s.fill();
      s.gleam(2.2, 0.16, 0.5); s.begin(); s.area(bar(0.2, 0.07)); s.fill(PAPER);
      s.begin(); s.lat(0.045, 0, PI, () => 1.3 * s.w); s.lat(0.965, 0, PI, () => 1.3 * s.w); s.fill();
    },
  },
  // clay below, glaze run down over it from above; fine cracks and the potter's rings
  ceramic: {
    tint: '#ead9c0', deep: '#8fa593', edge: 1.7,
    draw(s) {
      const z = s.l.seed, run = (u: number, v: number) => { const th = v - s.spin, d = 0.34 + 0.05 * Math.sin(th * 2 + z); let e = d; for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + hash(i, z) * 0.8, q = Math.atan2(Math.sin(th - a), Math.cos(th - a)) / (0.13 + hash(i, z + 4) * 0.12); e -= (0.05 + hash(i, z + 2) * 0.17) * Math.exp(-q * q); } return u - e; };
      s.begin(); const n = turns(s, 11); for (let i = 1; i < n; i++) s.lat((v) => (i + 0.16 * Math.sin(v * 2 + i)) / n, 0, PI, (sh) => (sh - 0.42) * 3.4 * s.w); s.fill('#5b4836');
      s.begin(); s.area(run); s.fill('#a7bba6'); s.c.save(); s.c.globalCompositeOperation = 'multiply'; s.begin(); s.area((u, v, sh) => Math.min(run(u, v) * 8, sh - 0.7)); s.fill('#c3cdb9'); s.c.restore();
      s.iso((u, v) => clamp(run(u, v), -0.4, 0.4), () => 1.5 * s.w, INK);
      if (s.k > 0.5) {
        // crackle: long wandering cracks, and short ones that run from one to the next
        const m = 9, way = (i: number, u: number) => ((i % m) / m) * TAU + 0.34 * (noise(u * 6, i % m, 99, z) + noise(u * 15, i % m, 99, z + 1) * 0.5 - 0.75), c = s.c; c.lineWidth = 0.65 * s.w; c.strokeStyle = '#5d7062'; c.beginPath();
        const trace = (n: number, f: (q: number) => [number, number]) => { let on = false; for (let q = 0; q <= n; q++) { const [u, th] = f(q / n), v = th + s.spin; s.at(u, v); if (s.vis > 0.05 && run(u, v) > 0.02) { if (on) c.lineTo(s.x, s.y); else c.moveTo(s.x, s.y); on = true; } else on = false; } };
        for (let i = 0; i < m; i++) { trace(34, (q) => [0.1 + q * 0.87, way(i, 0.1 + q * 0.87)]); const step = Math.max(4, Math.round(s.H / (46 * s.k))); for (let e = 0; e < step; e++) { const u0 = 0.18 + ((e + hash(e, i + z)) / step) * 0.76, u1 = clamp(u0 + (hash(e, i + z + 9) - 0.5) * 0.09, 0, 0.97); trace(5, (q) => { const u = u0 + (u1 - u0) * q, a = way(i, u), b = way(i + 1, u) + (i === m - 1 ? TAU : 0); return [u + 0.006 * Math.sin(q * 9 + e), a + (b - a) * q]; }); } } c.stroke();
      }
      s.gleam(2.35, 0.17, 0.12);
    },
  },
  // folded, not thrown: straight pleats, one side of each in shade, and a crease where it was turned
  paper: {
    tint: '#f1e4c6', deep: '#d6bd8c', edge: 1.1, line: '#4a4034',
    form: (_u, th, l) => { const n = 11 + (l.seed % 4), f = (th / TAU) * n; return 0.93 + 0.14 * Math.abs((f - Math.floor(f)) * 2 - 1); },
    draw(s) {
      const n = 11 + (s.l.seed % 4); s.begin(); s.area((_u, v, _sh, nt) => (nt < v ? 1 : -1) * 0.5); s.fill('#d3b985');
      s.c.lineWidth = 0.95 * s.w; s.c.strokeStyle = '#4a4034'; s.c.beginPath(); for (let i = 0; i < n * 2; i++) { let on = false; for (let q = 0; q <= 16; q++) { s.at(q / 16, (i / (2 * n)) * TAU + s.spin); if (s.vis < -0.12) { on = false; continue; } if (on) s.c.lineTo(s.x, s.y); else s.c.moveTo(s.x, s.y); on = true; } } s.c.stroke();
      const [a, d, h] = s.l.seg; s.begin(); for (const u of [a / s.l.size, (a + d) / s.l.size, (a + d + h) / s.l.size]) s.lat(u, 0, PI, () => 0.8 * s.w); s.fill('#4a4034');
    },
  },
  // one fat outline, almost nothing inside: a mould seam, a pinch, a blob of light
  rubber: {
    tint: '#bd7159', alts: ['#bd7159', '#b98b69', '#a4675a'], deep: '#70392c', edge: 3.9,
    draw(s) {
      s.dark('#d99a85', 0.76); const [a, d] = s.l.seg, u = (a + d * 0.55) / s.l.size;
      s.begin(); s.merid(0.9, 0.03, 0.96, () => 1.5 * s.w); for (const [q, w] of [[u, 2.6], [u + 0.035, 1.5]]) s.lat((v) => q + 0.012 * Math.sin(v), 0, PI, (sh, v) => (v < 1.1 || v > 2.2 ? w : 0) * (0.6 + sh * 0.5) * s.w); s.fill();
      s.gleam(2.3, 0.27, 0.13, '#f3d9c9');
    },
  },
  // level lines that will not keep still, half full, with drops
  liquid: {
    tint: '#e3e9e6', deep: '#6f929c', edge: 1.3, line: '#24383f',
    form: (u, th) => 1 + 0.03 * Math.sin(u * 26 + 1.5 * Math.sin(th)) + 0.014 * Math.sin(u * 47 + th * 2),
    draw(s) {
      const t = s.t, n = turns(s, 12), wave = (u: number, v: number, i: number) => u + 0.011 * Math.sin((v - s.spin) * 3 + i * 1.7 + t * 1.3) + 0.006 * Math.sin((v - s.spin) * 7 - t * 0.9 + i);
      const fullTo = clamp(s.l.shine.at + 0.12, 0.3, 0.86); s.begin(); s.area((u, v) => wave(fullTo, v, 0) - u); s.fill('#9ab4ba'); s.dark('#b9ccce', 0.74);
      s.begin(); for (let i = 1; i < n; i++) { const u = (i / n) ** 1.12; if (u > 0.97) continue; const a = 0.1 + hash(i, s.l.seed) * 0.9, b = PI - 0.1 - hash(i, s.l.seed + 1) * 0.9, part = u > fullTo; if (part && i % 3) continue; s.lat((v) => wave(u, v, i), part ? a : 0, part ? b : PI, (sh, v) => (0.5 + sh * 2.5) * (0.65 + 0.5 * Math.sin(v * 5 + i)) * s.w); } s.lat((v) => wave(fullTo, v, 0), 0, PI, () => 2.2 * s.w); s.fill('#24383f');
      s.gleam(2.4, 0.13, 0.13);
    },
    after(s) { for (const [i, z] of [[0, 1], [1, 0], [2, 1]]) { const u0 = 0.3 + hash(i, s.l.seed + 9) * 0.5, u = u0 - ((s.t * 0.018 + hash(i, 4)) % 1) * 0.16; s.at(u, z ? 0 : PI); const q = (4.4 + hash(i, 3) * 2.6) * (0.35 + 0.65 * s.k), x = s.x + (z ? q * 0.55 : -q * 0.55), y = s.y; s.c.beginPath(); s.c.moveTo(x, y - q * 1.9); s.c.bezierCurveTo(x + q * 0.35, y - q * 0.5, x + q, y - q * 0.1, x + q * 0.9, y + q * 0.55); s.c.bezierCurveTo(x + q * 0.7, y + q * 1.35, x - q * 0.75, y + q * 1.3, x - q * 0.88, y + q * 0.5); s.c.bezierCurveTo(x - q * 0.95, y - q * 0.15, x - q * 0.3, y - q * 0.6, x, y - q * 1.9); s.c.fillStyle = '#9ab4ba'; s.c.fill(); s.c.lineWidth = 1.4 * s.w; s.c.strokeStyle = '#24383f'; s.c.stroke(); } },
  },
  // no outline at all: a body only because the drops are closer together there
  mist: {
    tint: '#e9e7e6', deep: '#8d8a99', edge: 0, plate: false, mouth: false,
    draw() { /* all outside the silhouette too, see after */ },
    after(s) {
      const n = s.count(4.8); for (const pass of [0, 1]) { s.spots(n, 50 + pass, pass ? '#5c5966' : '#aaa6b6', (i, h) => { const rim = 1 - Math.sin(clamp(s.nt, 0, PI)), up = (i + 0.5) / n, p = (0.05 + rim ** 1.5 * 1.15 + s.sh ** 2 * 0.5) * (1.12 - up * 0.6); if (h > p) return; const far = hash(i, 90) ** 4 * 26 * s.k, dir = s.x > s.p.cx ? 1 : -1; s.dab(s.x + dir * far + 1.2 * s.k * Math.sin(s.t * 0.5 + i), s.y - far * 0.55, (0.55 + hash(i, 91) ** 3 * 1.8) * (0.4 + 0.6 * Math.min(1.2, s.k)) * (pass ? 1 : 1.35), i); }, pass ? 1 : 0.75); }
    },
  },
  // built by falling: layers of grains, darker where they pile up, and some that ran off
  sand: {
    tint: '#ecd9ae', deep: '#b98f4e', edge: 0, mouth: false,
    draw(s) {
      const z = s.l.seed, n = 5 + (z % 3), band = (u: number, v: number) => { const q = u * n + 0.35 * Math.sin((v - s.spin) * 2 + z) + 0.2 * Math.sin((v - s.spin) * 5); return Math.floor(q) % 2 ? 0.5 - Math.abs(q - Math.floor(q) - 0.5) : -Math.min(q - Math.floor(q), 1 - (q - Math.floor(q))); };
      s.c.save(); s.c.globalCompositeOperation = 'multiply'; s.begin(); s.area(band); s.fill('#e0bd82'); s.c.restore();
      const m = s.count(4.3); s.spots(m, 60, '#5f4420', (i, h) => { if (h < 0.1 + s.sh * 0.72 + (1 - Math.sin(clamp(s.nt, 0, PI))) * 0.5) s.dab(s.x, s.y, (0.55 + hash(i, 61) * 0.95) * (0.42 + 0.58 * Math.min(1.2, s.k)), i); });
    },
    after(s) { s.begin(); const w = s.R * 0.95; for (let i = 0; i < 26 + 74 * Math.min(1, s.k); i++) { const a = hash(i, 62) * TAU, d = s.R * 0.46 + hash(i, 63) ** 2.2 * w; s.dab(s.p.cx + Math.cos(a) * d, s.p.foot + 3 * s.k + Math.sin(a) * d * TILT * 0.9 - 5 * s.k * (1 - (d - s.R * 0.46) / w) ** 2 * Math.abs(Math.sin(a)), (0.6 + hash(i, 64)) * (0.45 + 0.55 * s.k), i); } s.fill('#7a5a2c'); },
  },
  // wound up from one long ribbon; the end has come loose
  tape: {
    tint: '#efe5d6', deep: '#5b4030', edge: 1.1, line: '#2f211a',
    form: (u, th) => { const q = u * 9 + th / TAU; return 0.975 + 0.05 * S(q - Math.floor(q)); },
    draw(s) {
      const n = turns(s, 31), q = (u: number, v: number) => { const x = u * n + (v - s.spin) / TAU; return x - Math.floor(x); };
      s.begin(); s.area((u, v) => 0.36 - Math.abs(q(u, v) - 0.5) * (0.9 + 0.1 * Math.sin(u * 30))); s.fill('#7d5a45');
      s.begin(); for (let i = -1; i <= n + 1; i++) for (const [o, w] of [[0.1, 1.5], [0.9, 1.1], [0.32, 0.5]]) s.lat((v) => { const b = (((v - s.spin) / TAU) % 1 + 1) % 1; return (i + o - b) / n; }, 0, PI, (sh) => w * (0.5 + sh) * s.w); s.fill('#2f211a');
      s.c.save(); s.c.globalCompositeOperation = 'multiply'; s.begin(); s.area((_u, _v, sh) => sh - 0.76); s.fill('#cbb3a0'); s.c.restore(); s.gleam(2.3, 0.1, 0.5, '#c9ab95');
    },
    after(s) { s.at(0.93, 0.25); const x = s.x, y = s.y, k = 0.35 + 0.65 * s.k, c = s.c, curl = () => { c.beginPath(); c.moveTo(x - 4 * k, y); c.bezierCurveTo(x + 26 * k, y - 16 * k, x + 44 * k, y + 14 * k, x + 34 * k, y + 32 * k); c.bezierCurveTo(x + 27 * k, y + 43 * k, x + 13 * k, y + 35 * k, x + 21 * k, y + 24 * k); }; c.lineCap = 'butt'; curl(); c.lineWidth = 9 * k; c.strokeStyle = '#2f211a'; c.stroke(); curl(); c.lineWidth = Math.max(1, 9 * k - 2.4 * s.w); c.strokeStyle = '#7d5a45'; c.stroke(); c.lineCap = 'round'; },
  },
  // nothing but one wire going round and round; you see the far side between the turns
  wire: {
    tint: '#c98a5e', deep: '#8b5533', edge: 0, plate: false, mouth: false,
    draw() { /* the wire itself is the silhouette */ },
    after(s) {
      const n = turns(s, 11.5), u = (v: number, i: number) => (i + (v / TAU) + (hash(i, s.l.seed) - 0.5) * 0.42) / n;
      s.begin(); for (let i = 0; i < n; i++) s.lat((v) => u(v, i) - 0.0, PI, TAU, () => 0.75 * s.w, 0.09, true); s.fill('#a98b74');
      for (const [col, w, dx] of [['#c98a5e', 2.9, 1.7], [INK, 1.55, 0]] as const) { s.begin(); for (let i = 0; i < n; i++) { const m = 40; for (let q = 0; q <= m; q++) { const v = -0.06 + (q / m) * (PI + 0.12), h = u(v, i); if (h < 0 || h > 1) { s.lift(); continue; } s.at(h, v); if (s.vis < -0.04) { s.lift(); continue; } s.to(s.x + dx * s.k, s.y + dx * 0.8 * s.k, w * (0.75 + 0.5 * s.sh) * s.w); } s.lift(); } s.fill(col); }
      s.at(0.99, 0.4); const x = s.x, y = s.y, k = 0.35 + 0.65 * s.k, c = s.c; c.strokeStyle = INK; c.lineWidth = 1.8 * s.w; c.beginPath(); c.moveTo(x, y); c.bezierCurveTo(x + 10 * k, y - 20 * k, x + 30 * k, y - 6 * k, x + 20 * k, y + 4 * k); c.bezierCurveTo(x + 10 * k, y + 12 * k, x + 8 * k, y - 8 * k, x + 34 * k, y - 26 * k); c.stroke();
      c.beginPath(); s.at(0.02, 2.4); c.moveTo(s.x, s.y); c.bezierCurveTo(s.x - 14 * k, s.y + 12 * k, s.x - 34 * k, s.y + 2 * k, s.x - 46 * k, s.y + 9 * k); c.stroke();
    },
  },
  // plates bolted on plates
  machine: {
    tint: '#b9b896', deep: '#6d6f4f', edge: 2.1,
    form: (u, th, l) => plateRad(u, l) * (Math.floor(u * plates(l)) % 3 === 1 ? 1 + 0.05 * Math.tanh(4 * Math.sin(th * 14)) : 1),
    draw(s) {
      const n = plates(s.l), c = s.c; s.dark('#c3c1a0', 0.66);
      for (let i = 0; i < n; i++) {
        const a = i / n, b = (i + 1) / n; s.begin(); s.lat(a + 0.006, 0, PI, () => 2 * s.w); if (i % 3 !== 1) s.lat(a + 0.028, 0, PI, () => 0.9 * s.w); s.fill();
        if (i % 3 === 1) { s.begin(); for (let q = 0; q < 28; q++) s.merid((q / 28) * TAU, a + 0.01, b - 0.004, (sh) => (0.5 + sh * 1.7) * s.w); s.fill(); }
        else if (i % 3 === 2) { s.begin(); for (let q = 0; q < 7; q++) for (let j = 0; j < 3; j++) { const u = a + ((b - a) * (j + 1.6)) / 4.6; for (let e = 0; e <= 5; e++) { s.at(u, (q / 7) * TAU + 0.12 + e * 0.09 + s.spin); if (s.vis > 0.05) s.to(s.x, s.y, 2.6 * s.w); } s.lift(); } s.fill(); }
        else for (let q = 0; q < 12; q++) { s.at(a + 0.055 + (b - a) * 0.12, (q / 12) * TAU + s.spin); if (s.vis < 0.08) continue; const r = 3.7 * (0.35 + 0.65 * s.k), f = Math.max(0.25, Math.sin(s.nt)); c.fillStyle = INK; c.beginPath(); c.ellipse(s.x + 0.6, s.y + 0.6, r * f, r, 0, 0, TAU); c.fill(); c.fillStyle = PAPER; c.beginPath(); c.ellipse(s.x - 0.5 * s.k, s.y - 0.6 * s.k, r * f * 0.58, r * 0.58, 0, 0, TAU); c.fill(); }
      }
      s.gleam(2.45, 0.09, 0.42);
    },
  },
  // it has a back, a belly, gills that open a little, and fine hair; three stub feet
  creature: {
    tint: '#d8cfa4', deep: '#7d7a48', edge: 1.5, line: '#33301c',
    form: (u, th) => 1 + 0.075 * Math.sin(u * PI) * Math.cos(th - 0.6) + 0.03 * Math.sin(u * 11 + 2 * Math.sin(th)),
    draw(s) {
      const z = s.l.seed; s.begin(); s.area((u, v) => noise((((v - s.spin) / TAU) * 5 + 50) % 5, u * 4.2 + z, 5, z) + 0.22 * Math.cos(v - s.spin - 3.6) - 0.56); s.fill('#8f8c56');
      s.spots(s.count(13), 80, '#33301c', (i, h) => { const x = s.x, y = s.y, q = (6 + h * 6) * (0.4 + 0.6 * s.k), dx = Math.cos(s.nt) * q * 0.8; if (h > 0.25 + s.sh) return; s.to(x, y, 1.5 * s.w); s.to(x + dx * 0.7 + (hash(i, 81) - 0.5) * 2, y + q * 0.55, 1.1 * s.w); s.to(x + dx, y + q, 0.35); s.lift(); });
      const open = 0.5 + 0.5 * Math.sin(s.t * 1.6); for (let i = 0; i < 3; i++) { const a = 1.05 + i * 0.3, m = 0.52 - i * 0.012, half = 0.075 - i * 0.012; s.begin(); for (let q = 0; q <= 10; q++) { const f = q / 10; s.at(m - half + 2 * half * f, a + s.spin + 0.16 * Math.sin(f * PI)); if (s.vis > 0.05) s.to(s.x, s.y, Math.sin(f * PI) * (3.2 + 2.4 * open) * s.w * Math.max(0.3, Math.sin(s.nt)) + 0.3); } s.fill('#33301c'); }
    },
    after(s) {
      s.begin(); const n = s.H / (6.5 * (0.45 + 0.55 * s.k)); for (const z of [0, 1]) for (let i = 0; i < n; i++) { const u = (i + hash(i, z + 3)) / n; if (u > 0.97 || u < 0.05) continue; s.at(u, z ? 0 : PI); const o = (5 + hash(i, z + 5) * 7) * (0.35 + 0.65 * s.k), d = z ? 1 : -1; s.to(s.x, s.y, 1.5 * s.w); s.to(s.x + d * o * 0.7, s.y + o * 0.15, 1.1 * s.w); s.to(s.x + d * o, s.y + o * 0.65, 0.4); s.lift(); } s.fill('#33301c');
      for (const [x, w] of [[-0.36, 1], [0.05, 1.1], [0.4, 0.92]]) { const q = 8.5 * (0.35 + 0.65 * s.k) * w, X = s.p.cx + x * s.R, Y = s.p.foot + s.R * 0.4 * TILT * Math.sqrt(1 - Math.min(0.9, (x * 2) ** 2)) - q * 0.1; s.c.beginPath(); s.c.moveTo(X - q * 0.8, Y - q * 0.4); s.c.bezierCurveTo(X - q * 1.1, Y + q * 1.1, X + q * 1.3, Y + q * 1.15, X + q * 0.85, Y - q * 0.4); s.c.fillStyle = '#d8cfa4'; s.c.fill(); s.c.lineWidth = 1.5 * s.w; s.c.strokeStyle = '#33301c'; s.c.stroke(); }
    },
  },
  // night inside: paper left bare for stars, and orbits that pass behind and come round again
  cosmic: {
    tint: '#55546a', deep: '#2f2e3f', edge: 1.4, line: '#26252f',
    draw(s) {
      s.dark('#8f8d9f', 0.66);
      s.spots(s.count(17), 95, '#f3ecd9', (i, h) => { const k = 0.4 + 0.6 * s.k; if (h > 0.9) { const r = (3.6 + hash(i, 96) * 3.4) * k, q = r * 0.2; s.c.moveTo(s.x, s.y - r); for (let e = 1; e < 8; e++) { const a = -PI / 2 + (e * PI) / 4, d = e % 2 ? q : r * (e % 4 ? 0.72 : 1); s.c.lineTo(s.x + Math.cos(a) * d, s.y + Math.sin(a) * d); } s.c.closePath(); } else s.dab(s.x, s.y, (0.5 + h * h * 1.5) * k, i); });
    },
    after(s) {
      const c = s.c, [a, d] = s.l.seg, u = (a + d * 0.2) / s.l.size, y = s.p.foot - u * s.H; for (const [q, tilt, up, sp] of [[1.26, -0.2, 0, 0.12], [1.46, 0.13, 0.05, -0.07]] as const) {
        const rx = s.R * q, ry = rx * 0.27, Y = y - up * s.H, P = (v: number) => [s.p.cx + Math.cos(v) * rx * Math.cos(tilt) - Math.sin(v) * ry * Math.sin(tilt), Y + Math.cos(v) * rx * Math.sin(tilt) + Math.sin(v) * ry * Math.cos(tilt)] as const;
        // in front of the body, then only the parts of the far half that stick out beside it
        for (const back of [true, false]) { c.save(); if (back) { const out = s.hull(3 * s.w); out.rect(s.p.cx - s.R * 3, s.p.foot - s.H * 2, s.R * 6, s.H * 3); c.clip(out, 'evenodd'); } s.begin(); for (let i = 0; i <= 40; i++) { const v = (back ? PI : 0) + (i / 40) * PI, [x, yy] = P(v); s.to(x, yy, (back ? 0.8 : 1 + Math.sin(v)) * s.w); } s.fill('#26252f'); if (!back) { s.begin(); for (let i = 0; i <= 40; i++) { const v = 0.18 + (i / 40) * (PI - 0.36), [x, yy] = P(v); s.to(x, yy - 1.5 * s.w, 0.9 * s.w); } s.fill('#f3ecd9'); } c.restore(); }
        const [x, yy] = P(0.7 + s.spin * (sp > 0 ? 1 : 0.6) + q * 3); s.begin(); s.dab(x, yy, (5.2 - q * 1.4) * (0.4 + 0.6 * s.k) * 1.25, 3); s.fill('#26252f'); s.begin(); s.dab(x, yy, (5.2 - q * 1.4) * (0.4 + 0.6 * s.k) * 0.8, 3); s.fill('#d6a552');
      }
    },
  },
};
