/** The home-made stage: planks, poles, a patched cloth, boxes that push air, and everything hung on strings. */
import { clamp, lerp, rnd, stroke, through, type P } from './ink';
import { shade } from './fest-land';
import { blob, mix, vary, type Air, type Lay, type Light } from './fest-air';
type G = CanvasRenderingContext2D;
const poly = (g: G, ps: P[], fill: string) => { g.beginPath(); ps.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fillStyle = fill; g.fill(); };
const quadAt = (a: P, m: P, b: P, t: number): P => { const u = 1 - t; return [u * u * a[0] + 2 * u * t * m[0] + t * t * b[0], u * u * a[1] + 2 * u * t * m[1] + t * t * b[1]]; };

/** Half the stage's width: pulled in on a phone so nobody stands outside the picture. */
export const half = (L: Lay): number => Math.min(304, (L.r - L.l) / 2 - 6);

/** One loudspeaker box. The cone comes toward you with the kick. */
function box(g: G, x: number, y: number, w: number, h: number, tilt: number, i: number, c: Light, push: number, cones: [number, number, number][], horn = false): void {
  g.save(); g.translate(x, y); g.rotate(tilt);
  const d = w * 0.13 * (x < 0 ? 1 : -1), e = (k: number) => vary(i * 9 + k, 5, -1.6, 1.6);
  poly(g, [[d > 0 ? w / 2 - 1 : -w / 2 + 1, 0], [(d > 0 ? w / 2 : -w / 2) + d, -5], [(d > 0 ? w / 2 : -w / 2) + d, -h - 4], [d > 0 ? w / 2 - 1 : -w / 2 + 1, -h]], c.box2);
  poly(g, [[-w / 2 + e(1), 0], [-w / 2 + e(2), -h + e(3)], [w / 2 + e(4), -h + e(5)], [w / 2 + e(6), 0]], c.box);
  if (horn) { blob(g, [[-w * 0.34, -h * 0.2], [-w * 0.3, -h * 0.76], [w * 0.05, -h * 0.68], [w * 0.36, -h * 0.8], [w * 0.33, -h * 0.22], [0, -h * 0.32]], c.cone, 0.5); blob(g, [[-w * 0.13, -h * 0.36], [-w * 0.1, -h * 0.6], [w * 0.14, -h * 0.58], [w * 0.13, -h * 0.38]], c.box2, 0.6); }
  cones.forEach(([cx, cy, r0], k) => {
    const ring = (r: number, salt: number, dy: number): P[] => Array.from({ length: 9 }, (_, j) => { const an = (j / 9) * Math.PI * 2 + i, q = r * vary(i * 31 + k * 9 + j, salt, 0.94, 1.05); return [cx * w + Math.cos(an) * q, -cy * h + dy + Math.sin(an) * q * 0.98]; });
    const r = r0 * w, p = push * (r0 > 0.2 ? 1 : 0.5);
    blob(g, ring(r * (1 + 0.05 * p), 11, 0), c.box2, 1); blob(g, ring(r * (0.82 + 0.1 * p), 12, 0), c.cone, 1); blob(g, ring(r * (0.35 + 0.13 * p), 13, 1.2 * p), mix(c.cone, c.straw, 0.16 + 0.24 * clamp(p)), 1);
  });
  g.restore();
}
export function towers(g: G, L: Lay, c: Light, a: Air): void {
  const at = L.narrow ? half(L) - 18 : 366, k = (d: number) => a.gust(d);
  g.fillStyle = c.slope2; blob(g, [[-at - 74, 16], [-at - 20, 8], [-at + 80, 14], [-at + 40, 30], [-at - 50, 30]], c.ridge, 1); blob(g, [[at - 70, 16], [at + 10, 8], [at + 78, 18], [at + 30, 32], [at - 50, 28]], c.ridge, 1);
  box(g, -at, 20, 104, 92, 0.012, 1, c, k(0), [[0, 0.5, 0.37]]); box(g, -at + 7, -72, 82, 88, -0.02, 2, c, k(20), [[-0.02, 0.36, 0.31], [0.2, 0.83, 0.1], [-0.2, 0.8, 0.12]]); box(g, -at - 5, -161, 66, 36, 0.045, 3, c, 0, [], true);
  box(g, at + 2, 22, 88, 128, -0.01, 4, c, k(0), [[0, 0.27, 0.35], [0.02, 0.74, 0.25]]); box(g, at - 6, -106, 72, 60, 0.03, 5, c, k(30), [[0.12, 0.46, 0.28], [-0.33, 0.72, 0.09]]);
  if (!L.narrow) { box(g, at + 82, 26, 58, 50, 0.035, 6, c, k(60), [[0, 0.5, 0.33]]); }
}
const RISER = { x: 44, w: 206 };
export const riserX = RISER.x;
export function deck(g: G, L: Lay, c: Light): void {
  const W = half(L), B = W * 0.87;
  // dark under the boards, crooked legs
  poly(g, [[-W + 8, 2], [W - 8, 2], [W - 14, 50], [-W + 12, 50]], c.under);
  poly(g, [[-W, 0], [-B, -62], [B, -62], [W, 0]], c.wood);
  g.beginPath(); let x = -1; const joints: number[] = [];
  for (let i = 0; x < 0.94; i++) { x += vary(i, 101, 0.1, 0.19); if (x < 0.96) joints.push(x); }
  for (const j of joints) { g.moveTo(j * W, 0); g.lineTo(j * B, -62); } g.strokeStyle = c.wood2; g.lineWidth = 1.5; g.stroke();
  joints.forEach((j, i) => { if (i % 4 === 1) { const n = joints[i + 1] ?? 1; poly(g, [[j * W, 0], [j * B, -62], [n * B, -62], [n * W, 0]], mix(c.wood, c.wood2, 0.45)); } });
  // the drummer's little platform on crates, with a rug over the edge
  const rx = RISER.x, rw = RISER.w / 2;
  poly(g, [[rx - rw + 4, -70], [rx + rw - 5, -70], [rx + rw - 9, -40], [rx - rw + 8, -40]], c.under);
  poly(g, [[rx - rw - 2, -74], [rx - rw + 16, -100], [rx + rw - 14, -100], [rx + rw + 3, -74]], c.wood);
  poly(g, [[rx - rw - 3, -75], [rx + rw + 4, -74], [rx + rw + 3, -65], [rx - rw - 2, -64]], c.wood2);
  for (const [px, pw] of [[-rw + 9, 40], [-18, 34], [rw - 50, 41]] as P[]) { poly(g, [[rx + px, -64], [rx + px + pw, -64], [rx + px + pw - 2, -39], [rx + px + 1, -39]], c.wood2); poly(g, [[rx + px + 5, -56], [rx + px + pw - 5, -57], [rx + px + pw - 6, -51], [rx + px + 5, -50]], c.under); }
  blob(g, [[rx - 58, -95], [rx + 62, -96], [rx + 74, -76], [rx + 71, -53], [rx + 28, -49], [rx - 20, -52], [rx - 66, -50], [rx - 71, -75]], c.cloth2, 0.3);
  stroke(g, [[rx - 66, -60], [rx - 20, -61], [rx + 26, -59], [rx + 70, -63]], c.cloth, 2.4, 1); stroke(g, [[rx - 64, -87], [rx, -88], [rx + 66, -88]], c.cloth, 1.5, 1);
}
/** What waits on the boards before anybody comes. */
export function gear(g: G, L: Lay, c: Light, a: Air): void {
  const k = half(L) / 304;
  box(g, -190 * k, -40, 82, 70, 0.01, 11, c, a.kick, [[-0.17, 0.42, 0.24], [0.26, 0.42, 0.2]]); box(g, -184 * k, -110, 58, 44, -0.03, 12, c, a.kick * 0.7, [[0.02, 0.48, 0.25]]);
  box(g, 196 * k, -40, 74, 92, -0.012, 13, c, a.kick, [[0.02, 0.32, 0.29], [-0.2, 0.75, 0.14], [0.2, 0.74, 0.16]]); box(g, -92 * k, -52, 46, 40, 0.02, 14, c, a.kick * 0.7, [[0, 0.48, 0.3]]);
  const line = (ps: P[]) => stroke(g, ps, c.under, 2, 1);
  line([[-168 * k, -42], [-150 * k, -30], [-182 * k, -20], [-140 * k, -11], [-112 * k, -21], [-60 * k, -14]]); line([[182 * k, -42], [160 * k, -26], [196 * k, -14], [146 * k, -9], [118 * k, -22], [92 * k, -16]]);
}
/** Seats and stands that make sense only while their player is away. */
export function waiting(g: G, L: Lay, c: Light, on: { bear: number; cat: number; heron: number; tanuki: number; frog: number }): void {
  const k = half(L) / 304, show = (v: number, f: () => void) => { const q = clamp(1 - v * 2.5); if (q <= 0) return; g.save(); g.globalAlpha *= q; f(); g.restore(); };
  const mic = (x: number, h: number, lean: number) => { stroke(g, [[x - 11, -14], [x, -21], [x + 12, -13]], c.box2, 2.4, 0.4); stroke(g, [[x, -20], [x + 1, -h * 0.55], [x + lean * 0.3, -h]], c.box2, 2.4, 0.6); stroke(g, [[x + lean * 0.3 - lean * 0.4, -h + 3], [x + lean, -h - 9]], c.box2, 2.2); blob(g, [[x + lean - 4, -h - 8], [x + lean + 1, -h - 15], [x + lean + 8, -h - 14], [x + lean + 7, -h - 6], [x + lean + 1, -h - 3]], c.cone, 1); };
  show(on.heron, () => mic(-32 * k, 122, -15)); show(on.frog, () => mic(150 * k, 92, -13));
  show(on.bear, () => { const x = -226 * k; poly(g, [[x - 24, -8], [x - 20, -44], [x - 15, -44], [x - 17, -8]], c.wood2); poly(g, [[x + 16, -8], [x + 14, -44], [x + 19, -44], [x + 24, -8]], c.wood2); blob(g, [[x - 29, -48], [x - 24, -56], [x + 4, -58], [x + 29, -54], [x + 28, -45], [x, -43]], c.cloth2, 0.8); });
  show(on.cat, () => {
    // the guitar, still in its case, leaning on the amplifier
    const body: P[] = [[-21, -3], [-24, -18], [-19, -33], [-13, -41], [-17, -53], [-12, -64], [-6, -68], [-7, -100], [-10, -112], [-5, -120], [6, -120], [9, -111], [6, -100], [7, -69], [14, -64], [18, -53], [14, -41], [20, -32], [25, -17], [21, -3], [0, 1]];
    g.save(); g.translate(236 * k, -14); g.rotate(-0.13); blob(g, body, c.box2, 0.9); blob(g, body.map(([x, y]) => [x * 0.8 - 1.5, y * 0.955 - 3]), c.cloth2, 0.9);
    blob(g, [[-4, -9], [-9, -22], [-3, -33], [4, -24], [6, -12]], c.cloth, 0.6); stroke(g, [[19, -38], [27, -45], [18, -52]], c.box2, 2.6); g.restore();
  });
  show(on.tanuki, () => { const x = RISER.x; stroke(g, [[x - 14, -77], [x + 13, -103]], c.under, 3); stroke(g, [[x + 14, -78], [x - 12, -103]], c.under, 3); blob(g, [[x - 23, -106], [x - 18, -114], [x + 6, -116], [x + 23, -111], [x + 22, -103], [x, -101]], c.box, 0.9); });
}
interface Cloth { fl: P; fr: P; bl: P; br: P; hem: (t: number) => P; top: (t: number) => P }
export function cloth(L: Lay, a: Air): Cloth {
  const W = half(L), lift = a.chord * 13 + a.gust(120) * 8 + a.breeze(0.4) * 2.5, side = a.chord * 6 + a.breeze(1.1) * 3;
  const fl: P = [-W - 8, -266], fr: P = [W + 12, -280], bl: P = [-W * 0.74, -314], br: P = [W * 0.66, -324];
  return { fl, fr, bl, br, hem: (t) => { const p = quadAt(fl, [side, -262 + 26 - lift * 1.6], fr, t); return [p[0], p[1] + Math.sin(t * 9 + a.t * (a.still ? 0 : 0.8)) * 1.3]; }, top: (t) => quadAt(bl, [10 + side * 0.6, -300 - lift], br, t) };
}
export function poles(g: G, L: Lay, c: Light, k: Cloth, front: boolean): void {
  const W = half(L), pole = (x0: number, y0: number, to: P, w: number) => poly(g, [[x0 - w * 0.62, y0], [to[0] - w * 0.4, to[1] - 9], [to[0] + w * 0.42, to[1] - 11], [x0 + w * 0.6, y0]], c.wood2);
  if (!front) { pole(-W * 0.8, -58, k.bl, 8); pole(W * 0.8, -58, k.br, 7); return; }
  pole(-W + 9, 6, k.fl, 11); pole(W - 8, 6, k.fr, 10);
  stroke(g, [[-W + 1, -66], [-W + 14, -60]], c.straw, 2.4); stroke(g, [[-W + 1, -60], [-W + 14, -55]], c.straw, 2.4); stroke(g, [[W - 15, -78], [W + 1, -73]], c.straw, 2.4);
}
export function canopy(g: G, L: Lay, c: Light, a: Air, k: Cloth): void {
  // ropes to pegs
  if (!L.narrow) { stroke(g, [k.fl, [k.fl[0] - 58, -118], [k.fl[0] - 138, 14]], c.under, 1.3, 0.4); stroke(g, [k.fr, [k.fr[0] + 60, -126], [k.fr[0] + 150, 8]], c.under, 1.3, 0.4); }
  const cuts = [0, 0.09, 0.2, 0.285, 0.41, 0.5, 0.605, 0.715, 0.79, 0.9, 1], tone = [c.cloth, c.cloth2, c.cloth, c.cloth2, c.cloth, c.straw, c.cloth, c.cloth2, c.cloth, c.cloth2];
  const strip = (t0: number, t1: number, fill: string | CanvasPattern) => { const m = (t0 + t1) / 2, h0 = k.hem(t0), h1 = k.hem(t1), hm = k.hem(m), p0 = k.top(t0), p1 = k.top(t1), pm = k.top(m); g.beginPath(); g.moveTo(...p0); g.quadraticCurveTo(pm[0], pm[1] - 1, ...p1); g.quadraticCurveTo((p1[0] + h1[0]) / 2, (p1[1] + h1[1]) / 2 + 7, ...h1); g.quadraticCurveTo(...hm, ...h0); g.quadraticCurveTo((p0[0] + h0[0]) / 2, (p0[1] + h0[1]) / 2 + 7, ...p0); g.fillStyle = fill; g.fill(); };
  for (let i = 0; i < tone.length; i++) strip(cuts[i], cuts[i + 1] + (i < 9 ? 0.004 : 0), tone[i]);
  strip(0.62, 1, shade(g, mix(c.cloth2, c.under, 0.3)));
  // a patch somebody sewed on
  const q = k.hem(0.35), r = k.top(0.36), px = lerp(q[0], r[0], 0.42), py = lerp(q[1], r[1], 0.42) + 3; poly(g, [[px - 13, py - 8], [px + 10, py - 10], [px + 15, py + 7], [px - 11, py + 9]], c.straw);
  // the hem hangs in uneven tongues
  for (let i = 0; i < tone.length; i++) {
    const n = cuts[i + 1] - cuts[i] > 0.1 ? 2 : 1;
    for (let j = 0; j < n; j++) {
      const t0 = lerp(cuts[i], cuts[i + 1], j / n), t1 = lerp(cuts[i], cuts[i + 1], (j + 1) / n), p = k.hem(t0), q1 = k.hem(t1), d = 17 + vary(i * 3 + j, 111, -4, 6), x = (p[0] + q1[0]) / 2, w = a.gust(Math.abs(x) * 0.8) * 7 * Math.sign(x) + a.breeze(x * 0.012) * 2;
      blob(g, [[p[0] - 0.6, p[1] - 2], [q1[0] + 0.6, q1[1] - 2], [q1[0] - 1 + w * 0.6, q1[1] + d * 0.62], [x + 2 + w, (p[1] + q1[1]) / 2 + d], [p[0] + 1.5 + w * 0.6, p[1] + d * 0.6]], mix(tone[i], c.under, 0.1), 0.55);
    }
  }
}
/** Lantern light on the boards and the air above them; grows as the sky gives up. */
export function glow(g: G, L: Lay, c: Light): void {
  const v = clamp((c.lamp - 0.25) / 0.75); if (v <= 0) return;
  const W = half(L); g.save();
  g.globalAlpha = 0.4 * v; poly(g, [[-W + 14, -2], [-W * 0.86, -60], [W * 0.86, -60], [W - 12, -2]], c.glow); g.restore();
}
const bulb = (g: G, x: number, y: number, r: number, i: number, c: Light, a: Air, still: boolean) => {
  const lit = clamp(c.lamp * 2.2 - rnd(i, 121) * 1.1), wink = i % 3 === a.hats % 3 ? a.hat : 0, s = r * (1 + (still ? 0 : 0.42 * wink)), warm = clamp(lit + wink * 0.75);
  if (lit > 0.2) { g.globalAlpha = 0.24 * lit + 0.2 * wink; blob(g, [[x - s * 2.1, y + 1], [x - s * 1.2, y - s * 1.7], [x + s * 1.3, y - s * 1.6], [x + s * 2.2, y + s * 0.5], [x + s * 0.9, y + s * 2.3], [x - s * 1.3, y + s * 2.1]], c.glow, 1); g.globalAlpha = 1; }
  blob(g, [[x - s * 0.42, y - s], [x + s * 0.42, y - s], [x + s * 0.95, y + s * 0.35], [x + s * 0.3, y + s * 1.25], [x - s * 0.45, y + s * 1.2], [x - s * 0.95, y + s * 0.25]], mix(c.straw, '#FFF3C9', warm), 1);
};
function wire(g: G, p: P, m: P, q: P, color: string): void { g.beginPath(); g.moveTo(...p); g.quadraticCurveTo(...m, ...q); g.strokeStyle = color; g.lineWidth = 1.5; g.lineCap = 'round'; g.stroke(); }
export const MAST = { l: [-520, -286] as P, r: [566, -262] as P };
export function strings(g: G, L: Lay, c: Light, a: Air, k: Cloth): void {
  const bend = (x: number) => a.gust(Math.abs(x)) * 13 + a.breeze(x * 0.01) * 3, far = L.narrow || L.r < 470;
  const lights = (p: P, q: P, sag: number, n: number, salt: number, r: number) => { const m: P = [(p[0] + q[0]) / 2 + bend(p[0] + q[0]) * 0.6, (p[1] + q[1]) / 2 + sag - bend(p[0] + q[0]) * 0.7]; wire(g, p, m, q, c.under); for (let i = 0; i < n; i++) { const [x, y] = quadAt(p, m, q, (i + 0.5 + vary(i, salt, -0.22, 0.22)) / n); bulb(g, x, y + r + 2, r * vary(i, salt + 1, 0.82, 1.18), i + salt, c, a, a.still); } };
  const flags = (p: P, q: P, sag: number, n: number, salt: number) => {
    const m: P = [(p[0] + q[0]) / 2 + bend(p[0] + q[0]) * 0.5, (p[1] + q[1]) / 2 + sag - bend(p[0] + q[0]) * 0.8], ink = [c.cloth2, c.cloth, c.box, c.sun2, c.cloth2, c.cloth, c.sky3]; wire(g, p, m, q, c.under);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.18 + vary(i, salt, 0, 0.16)) / n, w = vary(i, salt + 1, 0.56, 0.74) / n, u0 = quadAt(p, m, q, t), u1 = quadAt(p, m, q, Math.min(1, t + w)), h = vary(i, salt + 2, 21, 32), mx = (u0[0] + u1[0]) / 2, s = a.gust(Math.abs(mx)) * 15 * Math.sign(mx) + a.breeze(mx * 0.012) * 4 + 3, my = (u0[1] + u1[1]) / 2 + h - Math.abs(s) * 0.25, f = ink[Math.floor(rnd(i, salt + 3) * ink.length)];
      if (rnd(i, salt + 4) > 0.68) poly(g, [u0, u1, [u1[0] + s - 1, my], [mx + s * 0.8, my - h * 0.3], [u0[0] + s + 1, my - 2]], f); else poly(g, [u0, u1, [mx + s + vary(i, salt + 5, -3, 3), my + 2]], f);
    }
  };
  if (!far) {
    for (const [x, y, w] of [[MAST.l[0], MAST.l[1], 8], [MAST.r[0], MAST.r[1], 7]] as [number, number, number][]) poly(g, [[x - w * 0.7 + 6, y + 200], [x - w * 0.35, y - 8], [x + w * 0.35, y - 9], [x + w * 0.7 + 6, y + 200]], c.wood2);
    flags(k.fl, MAST.l, 34, 8, 131); flags(MAST.l, [-1020, -330], 60, 14, 141); lights(k.fr, MAST.r, 44, 9, 151, 4.4); lights(MAST.r, [1040, -330], 70, 14, 161, 4.8);
    lights([k.fl[0] + 2, k.fl[1] + 12], [MAST.l[0] + 3, MAST.l[1] + 52], 40, 7, 171, 4); flags([k.fr[0], k.fr[1] + 14], [MAST.r[0] + 2, MAST.r[1] + 46], 36, 8, 181);
  } else { flags(k.fl, [L.l - 60, k.fl[1] - 44], 14, 5, 131); lights(k.fr, [L.r + 70, k.fr[1] - 40], 14, 5, 151, 4.2); }
  // under the cloth: one long string of bulbs, and paper lanterns of three sizes
  const u0 = k.hem(0.05), u1 = k.hem(0.95); lights([u0[0], u0[1] + 13], [u1[0], u1[1] + 13], 44, L.narrow ? 11 : 15, 191, 4);
}
export function lanterns(g: G, L: Lay, c: Light, a: Air, k: Cloth): void {
  const one = (x: number, y: number, r: number, i: number, tone: string) => {
    const lit = clamp(c.lamp * 2.4 - i * 0.5), s = a.gust(Math.abs(x)) * 7 * Math.sign(x) + a.breeze(x * 0.01 + 0.7) * 2.5, cx = x + s, cy = y + 13 + r;
    if (lit > 0) { g.globalAlpha = 0.26 * lit; blob(g, [[cx - r * 2, cy], [cx - r * 1.3, cy - r * 1.5], [cx + r * 1.2, cy - r * 1.6], [cx + r * 2.1, cy + r * 0.2], [cx + r * 1.1, cy + r * 1.9], [cx - r * 1.2, cy + r * 1.7]], c.glow, 1); g.globalAlpha = 1; }
    stroke(g, [[x, y], [x + s * 0.7, y + 13]], c.under, 1.4);
    blob(g, [[cx - r * 0.55, cy - r * 0.95], [cx + r * 0.5, cy - r], [cx + r * 1.02, cy - r * 0.1], [cx + r * 0.58, cy + r * 0.95], [cx - r * 0.5, cy + r], [cx - r, cy + r * 0.08]], mix(tone, '#F8CF7C', lit * 0.85), 0.9);
    stroke(g, [[cx - r * 0.8, cy - r * 0.38], [cx, cy - r * 0.26], [cx + r * 0.8, cy - r * 0.42]], c.cloth2, 1.1); stroke(g, [[cx - r * 0.86, cy + r * 0.36], [cx, cy + r * 0.48], [cx + r * 0.82, cy + r * 0.34]], c.cloth2, 1.1);
    poly(g, [[cx - r * 0.4, cy - r * 1.12], [cx + r * 0.4, cy - r * 1.14], [cx + r * 0.42, cy - r * 0.9], [cx - r * 0.42, cy - r * 0.88]], c.under); poly(g, [[cx - r * 0.36, cy + r * 0.9], [cx + r * 0.38, cy + r * 0.88], [cx + r * 0.34, cy + r * 1.12], [cx - r * 0.34, cy + r * 1.12]], c.under);
  };
  const p = k.hem(0.03), q = k.hem(0.965), r = k.hem(0.9); one(p[0] - 9, p[1] + 8, 15, 0, c.cloth); one(q[0] + 14, q[1] + 6, 12, 1, c.cloth); if (!L.narrow) one(r[0] + 14, r[1] + 16, 9, 2, c.sun2);
}
/** Front of the boards: a thick edge, planks nailed on by eye, and steps. */
export function apron(g: G, L: Lay, c: Light): void {
  const W = half(L); let x = -W + 4;
  for (let i = 0; x < W - 12; i++) { const w = Math.min(vary(i, 201, 20, 44), W - 5 - x), gap = vary(i, 202, 1, 5); if (rnd(i, 203) > 0.13) poly(g, [[x, 7], [x + w - gap, 7], [x + w - gap - vary(i, 204, -1, 1.6), vary(i, 205, 42, 50)], [x + vary(i, 206, -1, 1.6), vary(i, 207, 42, 50)]], mix(c.wood2, c.under, vary(i, 208, 0.05, 0.42))); x += w; }
  poly(g, [[-W - 5, -1], [W + 5, -2], [W + 4, 9], [-W - 4, 10]], c.wood);
  g.beginPath(); through(g, [[-W - 4, 10], [0, 9.4], [W + 4, 9]], false); g.strokeStyle = c.under; g.lineWidth = 1.4; g.stroke();
}
