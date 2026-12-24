/** Heron: the first melody. All neck and legs; a black brow-stripe that trails off as a plume. Wings do the work of hands. */
import { ease, lerp, type P } from './ink';
import { CREAM, blob, brush, cut, ground, joint, lit, mix, orb, put, stroke, tube, turn, type Part } from './cast-kit';
import { electric } from './cast-cat';

const BODY = '#93A9B4', WING = '#728995', DEEP = '#556A77', TIP = '#2C3238', NECK = '#CBD5D4', FACE = '#EAE8DC', BEAK = '#D39A3C', BEAK2 = '#A8742A', LEG = '#8C6C49', LEG2 = '#6E5439';

function head(p: Part, x: number, y: number, a: number): void {
  const { g } = p, shut = p.blink || p.bow > 0.4, fl = p.sway * 0.12 + p.hit * 0.22;
  turn(g, x, y, a, () => {
    // crest: two plumes from behind the eye
    turn(g, -3, -2.6, -fl, () => { brush(g, [[2, 0], [-6, -0.6], [-13, 2.6], [-18, 7.4]], TIP, 1.9); brush(g, [[1, 1], [-5, 1.8], [-10, 6], [-13, 11]], TIP, 1.3); });
    blob(g, [[-6, 0.6], [-4.6, -3.6], [0, -5], [5, -3.8], [8.6, -1.4], [9, 1.8], [5, 3.6], [-0.6, 4.2], [-4.6, 3.4]], FACE);
    cut(g, [[7, 0.4], [27, 1.7], [8, 3.4], [6, 2.4]], BEAK2, 0.4); cut(g, [[6.6, -2.6], [14, -1.3], [27.4, 1.5], [14, 1.6], [6.4, 1.2]], BEAK, 0.5);
    brush(g, [[7, 0.9], [12, 1.4], [20, 1.6]], TIP, 0.45);
    tube(g, [[4.6, -3], [0, -3.6], [-5, -2.2]], [0.8, 2.6, 2], TIP);
    if (shut) stroke(g, [[2, -0.7], [3.5, -0.2], [5, -0.7]], TIP, 0.7); else { orb(g, 3.4, -0.9, 1.15, 1.15, '#1D1B1A', 0, 1); orb(g, 3.8, -1.3, 0.28, 0.3, CREAM); }
  });
}
/** S-curve from the chest to the head: bulges forward low, back high. */
function neck(p: Part, b: P, h: P, a: number, bend = 1): void {
  const { g } = p, n: P = [h[0] - 3 * Math.cos(a) - 1.4 * Math.sin(a), h[1] - 3 * Math.sin(a) + 1.8], d = Math.hypot(n[0] - b[0], n[1] - b[1]) || 1, qx = -(n[1] - b[1]) / d, qy = (n[0] - b[0]) / d, p1: P = [lerp(b[0], n[0], 0.26) + 5.6 * bend * qx, lerp(b[1], n[1], 0.26) + 5.6 * bend * qy], p2: P = [lerp(b[0], n[0], 0.7) - 3.8 * bend * qx, lerp(b[1], n[1], 0.7) - 3.8 * bend * qy], ps: P[] = [[b[0] - 2, b[1] + 5], b, p1, p2, n];
  tube(g, ps, [14, 11, 7, 5, 5.4], NECK); const f = (q: P, d: number, e = 0): P => [q[0] + d, q[1] + e];
  brush(g, [f(b, -4.6, 2), f(p1, -3.2, 1), f(p2, -2.2, 1), f(n, -1.6, 2)], WING, 1.4, 0.6);
  for (let i = 0; i < 5; i++) { const t = 0.08 + i * 0.19, q = t < 0.5 ? mix(b, p1, t * 2) : mix(p1, p2, t * 2 - 1); brush(g, [[q[0] + 1.6, q[1] - 1.8], [q[0] + 1.9, q[1]], [q[0] + 1.2, q[1] + 1.6 - i * 0.12]], TIP, 1.1 - i * 0.13); }
}
/** Shoulder, wrist, and a sleeve of feathers hanging from the forearm; the last quills close round the instrument. */
function wing(p: Part, s: P, w: P, side: number, near: boolean, hang: P, l1 = 14, l2 = 15, spread = 0): void {
  const { g } = p, e = joint(s, w, l1, l2, side), a = near ? WING : DEEP, n = 7;
  for (let i = 0; i < n; i++) { const t = i / (n - 1), r: P = t < 0.62 ? mix(w, e, t / 0.62) : mix(e, s, (t - 0.62) / 0.38), L = lerp(9, 14, Math.sin(t * 2.6)) * (0.8 + spread * 0.6), dx = hang[0] + (t - 0.4) * 0.5 - spread * (0.9 - t), dy = hang[1], d = Math.hypot(dx, dy); tube(g, [r, [r[0] + (dx / d) * L * 0.55, r[1] + (dy / d) * L * 0.55], [r[0] + (dx / d) * L - 0.8, r[1] + (dy / d) * L]], [3.4, 4.4, 1.1], i < 3 ? TIP : i % 2 ? DEEP : near ? '#647B88' : '#4C5F6B'); }
  tube(g, [s, e, w], [near ? 12 : 9, near ? 8.4 : 7, 4.6], a); if (near) brush(g, [[s[0] - 3, s[1] - 3.6], [lerp(s[0], e[0], 0.7) - 1.4, lerp(s[1], e[1], 0.7) - 2.2], mix(e, w, 0.4)], BODY, 1.6);
}
/** Feather fingers over whatever is held at w. */
function grip(g: CanvasRenderingContext2D, w: P, a: number, near: boolean, k = 1): void { if (k <= 0.02) return; turn(g, w[0], w[1], a, () => { for (let i = 0; i < 3; i++) tube(g, [[-2.6, -2 + i * 1.7], [1, -2.4 + i * 1.9], [4.4, -1.6 + i * 1.7]], [2.4, 2.6, 0.9], i === 1 ? TIP : near ? DEEP : TIP); }, k); }
interface Rig { hip: P; b: P; s: P; at: (q: P) => P; lean: number }
/** Legs, tail, trunk. cr: 0 standing, 1 folded down to the ground. */
function build(p: Part, x: number, cr: number, lean: number): Rig {
  const { g } = p, hip: P = [x + p.sway * 0.8 - cr * 1, -41 + cr * 27 + p.hit * 0.5 - p.air * 0.25], at = (q: P): P => put(hip[0], hip[1], lean, q);
  ground(p, x - 13, x + 17, 0.5, 2.8);
  const leg = (h: P, f: P, tone: string, tap: number) => { const j = joint(h, [f[0], f[1] - 1], 17.4, 25, 1); tube(g, [h, mix(h, j, 0.5), j], [8, 4.4, 2.4], tone === LEG ? BODY : WING); tube(g, [mix(h, j, 0.62), j, [f[0], f[1] - 0.8]], [2.2, 2.7, 1.8], tone); orb(g, j[0], j[1], 1.7, 1.9, tone); turn(g, f[0], f[1], tap, () => { tube(g, [[-0.4, -1], [4, -0.8], [9.4, 0.3]], [1.8, 1.5, 0.7], tone); tube(g, [[0, -0.8], [3, 0.4], [6.4, 1.6]], [1.7, 1.4, 0.7], tone); tube(g, [[0, -1], [-3, -0.3], [-5.4, 0.5]], [1.6, 1.1, 0.6], tone); }); };
  leg([hip[0] + 4, hip[1] + 1], [x + 6.6, -0.6], LEG2, -p.hit * 0.2); leg([hip[0] - 1, hip[1] + 2], [x - 3.4, 0.2], LEG, 0);
  // tail feathers lift on the hit
  const t = at([-13, -1]), up = p.hit * 0.3 + p.sway * 0.05; for (let i = 0; i < 4; i++) turn(g, t[0], t[1], lean + 0.42 - i * 0.17 + up * (1 + i * 0.25), () => tube(g, [[4, 0], [-7, 0.6], [-16 + i * 1.4, 1.8]], [5, 5.4, 1.4], [TIP, DEEP, WING, DEEP][i]));
  blob(g, [[-15, -1.6], [-9, -9], [0, -14.6], [8, -17.4], [13.4, -14], [13, -6.6], [8, 1.4], [0, 5.4], [-8, 4.6]].map((q) => at(q as P)), BODY); blob(g, [[6, -15], [12.6, -13.6], [12.6, -6.4], [8, 0.6], [2, 3.4], [6, -5]].map((q) => at(q as P)), NECK);
  return { hip, b: at([8.6, -14.6]), s: at([1.4, -10.4]), at, lean };
}
/** The folded wing on the back when an arm is not enough to cover it. */
function back(p: Part, r: Rig): void { const { g } = p, m = (q: P) => r.at(q); blob(g, [[-1, -13.4], [5.4, -11.6], [3, -3], [-6, 2.4], [-17, 5.6], [-12, -2]].map((q) => m(q as P)), WING); for (const [i, L] of [[0, -20], [1, -18], [2, -15]]) tube(g, [m([-4, -1 + i * 2]), m([-11, 2.4 + i * 1.4]), m([L, 7 + i * 1.2])], [3.4, 3.6, 0.9], i === 1 ? DEEP : TIP); }

function sax(p: Part, ring: number): void {
  const { g, k } = p, B = k.warm, D = '#99692A';
  tube(g, [[-1.6, -0.4], [2.6, 0.6]], [2.2, 1.7], TIP); tube(g, [[2, 0.4], [5.4, 1.4], [6.8, 4.6], [6.4, 9]], [1.6, 1.8, 2, 2.4], B);
  tube(g, [[15.4, 24.6], [14.4, 32], [12.6, 39.4], [7.6, 43], [3.4, 40], [3.4, 34]], [13, 7.4, 5.8, 5.2, 4.8, 4.6], D);
  tube(g, [[6.4, 8.6], [5, 21], [3.2, 34], [3.4, 40], [7.6, 42.4], [12, 39], [13.8, 32], [15, 25]], [2.4, 3, 3.9, 4.6, 5.2, 5.6, 7, 12], B);
  blob(g, [[8.6, 25.4], [12, 21.8], [18, 21.4], [21.6, 23.8], [18.4, 26.6], [12.4, 27.4]], ring > 0.05 ? '#6E4418' : '#7D5222'); brush(g, [[8.8, 25], [12, 21.6], [18, 21.2], [21.6, 23.8]], '#F0CD86', 1); brush(g, [[4.4, 12], [3.4, 22], [1.8, 33]], '#F0CD86', 0.8);
  lit(p, [[8.8, 25], [12, 21.6], [18, 21.2], [21.6, 23.8]], 1.1);
  stroke(g, [[8, 11], [6.8, 22], [5.6, 33]], D, 0.55); for (let i = 0; i < 6; i++) orb(g, 5.9 - i * 0.52 + (i > 2 ? 0.2 : 0), 13 + i * 3.7 + (i > 2 ? 1.4 : 0), 1.05, 1.1, i === p.count % 6 && ring > 0.1 ? CREAM : D, 0, i);
}
function bistro(p: Part, cr: number, prop: number): void {
  const { g } = p, b = ease(p.bow), up = p.pitch - 0.5, lean = -0.06 - p.hold * 0.05 + p.sway * 0.02 + b * 0.3, r = build(p, -10, cr, lean);
  const h: P = [lerp(lerp(1 + up * 1.4 + p.sway * 0.8, 23, b), -3, cr), lerp(lerp(-86.6 - up * 7 - p.hold * 1.4 + p.hit * 1, -36, b), -34, cr)], a = lerp(lerp(0.72 - up * 0.12 - p.hold * 0.06, 1.2, b), 0.9, cr), tip = put(h[0], h[1], a, [26.4, 1.6]);
  const o: P = [lerp(tip[0], 5, b), lerp(tip[1], -61, b)], oa = 0.1 - up * 0.16 - p.hold * 0.08 + b * 0.16, on = (q: P): P => put(o[0], o[1], oa, q), hi = mix(r.at([10, 0]), on([5.6, 17]), prop), lo = mix(r.at([-7, 3]), on([4, 28.6]), prop);
  const out = (o2: P, draw: () => void) => { const q = mix(r.at([7, -2]), o2, prop); turn(g, q[0], q[1], oa, draw, prop); };
  wing(p, r.at([7, -11]), hi, 1, false, [-0.5, 1], 12, 13); if (b > 0) neck(p, r.b, h, a, lerp(1, -0.7, b));
  if (prop > 0) out(o, () => sax(p, p.glow)); if (!b) neck(p, r.b, h, a, 1); head(p, h[0], h[1], a);
  grip(g, hi, 0.5, false, prop); back(p, r);
  const n: P = [lerp(lo[0], -33, b), lerp(lo[1], -64, b)]; wing(p, r.s, n, lerp(1, -1, b), true, [lerp(-0.55, -0.3, b), 1], 14, 15, b); grip(g, n, 0.15 + p.hit * 0.1, true, prop * (1 - b * 2));
}
function fest(p: Part, cr: number, prop: number): void {
  const { g, k } = p, b = ease(p.bow), up = p.pitch - 0.5, soar = p.hold * Math.max(0, up) * 2, lean = -0.34 - soar * 0.16 - p.hold * 0.05 + p.sway * 0.03 + b * 0.5, r = build(p, -6, cr, lean);
  const h: P = [lerp(lerp(-1 - soar * 7 + p.sway * 1.4, 27, b), 0, cr), lerp(lerp(-87 - up * 6 + soar * 1.5 + p.hit * 1.2, -40, b), -34, cr)], a = lerp(lerp(0.3 - up * 0.5 - soar * 0.55, 1.15, b), 0.8, cr);
  const gc = r.at([10, -4]), o: P = [lerp(gc[0] + 1, gc[0] - 5, b), gc[1] + 5], oa = -0.36 - soar * 0.14 + p.hit * 0.03 + b * 0.2, on = (q: P): P => put(o[0], o[1], oa, q), f = mix(r.at([10, 0]), on([lerp(27, 15, p.pitch), 1.4]), prop);
  const out = (o2: P, draw: () => void) => { const q = mix(r.at([7, -2]), o2, prop); turn(g, q[0], q[1], oa, draw, prop); };
  neck(p, r.b, h, a, lerp(1, -0.6, b));
  brush(g, [on([-9, -4]), r.at([-1, -13]), r.at([7, -17.4])], k.accent, 2, 0.6);
  wing(p, r.at([9, -12]), [f[0], f[1] + 1], 1, false, [-0.2, 1], 11, 13);
  if (prop > 0) { out(o, () => electric(p, k.warm, '#B24A1F', 29, 2, p.hold * 0.5 + p.hit * 0.4)); grip(g, [f[0], f[1] - 0.4], oa - 1.5, false, prop); }
  { const q = r.b; tube(g, [[q[0] - 5.6, q[1] - 0.6], [q[0] + 1, q[1] + 1], [q[0] + 6.6, q[1] - 4]], [3.4, 4.2, 3], k.accent); blob(g, [[q[0] - 4, q[1] + 1], [q[0] - 7, q[1] - 1], [q[0] - 15 - p.hit * 1.5, q[1] - 2 + p.sway * 1.4], [q[0] - 13, q[1] + 3], [q[0] - 6, q[1] + 4]], '#B24A1F'); }
  head(p, h[0], h[1], a); back(p, r); const pick = on([-1.6 + p.hit * 1.4, (p.odd ? 1 : -1) * (p.hit * 5 - 2.5) * p.live]), pk = mix(r.at([-7, 3]), pick, prop), n: P = [lerp(pk[0], -33, b), lerp(pk[1], -66, b)];
  wing(p, r.s, n, lerp(1, -1, b), true, [-0.35, 1], 13, 13, b); grip(g, n, 0.9, true, prop * (1 - b * 2));
}
function isekai(p: Part, cr: number, prop: number): void {
  const { g, k } = p, b = ease(p.bow), up = p.pitch - 0.5, lean = -0.08 - p.hold * 0.04 + p.sway * 0.02 + b * 0.32, r = build(p, -9, cr, lean), CL = '#8C4A3A', CL2 = '#6F392E';
  const h: P = [lerp(lerp(2 + up * 1.4 + p.sway * 0.8, 24, b), -2, cr), lerp(lerp(-86.4 - up * 7 - p.hold * 1.4 + p.hit, -36, b), -34, cr)], a = lerp(lerp(0.52 - up * 0.2 - p.hold * 0.06, 1.2, b), 0.9, cr), tip = put(h[0], h[1], a, [26.6, 1.6]);
  const o: P = [lerp(tip[0], 9, b), lerp(tip[1], -58, b)], oa = 1.2 - up * 0.26 - p.hold * 0.08 + b * 0.2, on = (q: P): P => put(o[0], o[1], oa, q), hi = mix(r.at([10, 0]), on([11, 0]), prop), lo = mix(r.at([-7, 3]), on([21, 0]), prop);
  // cloak falling from the back, small pack under it
  blob(g, [[8, -16], [-2, -16], [-11, -11], [-20, 2 - p.hit], [-25 - p.sway, 16], [-17, 14.6], [-12, 18.6], [-6, 12], [2, 8], [8, -4]].map((q) => r.at(q as P)), CL2);
  const out = (o2: P, draw: () => void) => { const q = mix(r.at([7, -2]), o2, prop); turn(g, q[0], q[1], oa, draw, prop); };
  wing(p, r.at([7, -11]), hi, 1, false, [-0.4, 1], 12, 13); if (b > 0) neck(p, r.b, h, a, lerp(1, -0.7, b));
  if (prop > 0) out(o, () => {
    tube(g, [[-1.6, 0], [10, 0], [24, 0], [33, 0], [36, 0]], [2.2, 3, 3.2, 3.6, 6], '#B67B45'); for (const x of [4.6, 15.6, 28.4]) tube(g, [[x, -1.7], [x + 0.2, 1.7]], [1.5, 1.5], k.accent); for (let i = 0; i < 5; i++) orb(g, 8 + i * 4.6 + (i > 1 ? 1.4 : 0), -0.5, 0.7, 0.75, TIP, 0, i); blob(g, [[36, -3], [38, 0], [36, 3], [35, 0]], '#5E3626'); lit(p, [[35.6, -3], [37.6, 0], [35.6, 3]], 0.9);
    tube(g, [[28.6, 1.6], [28 - p.sway * 0.6, 6], [31 + p.hit * 1.5, 10]], [0.6, 1.8, 0.8], k.warm);
  });
  if (!b) neck(p, r.b, h, a, 1); head(p, h[0], h[1], a); grip(g, hi, 0.4, false, prop);
  const n: P = [lerp(lo[0], -33, b), lerp(lo[1], -64, b)]; wing(p, r.s, n, lerp(1, -1, b), true, [-0.5, 1], 13, 15, b); grip(g, n, 0.2 + p.hit * 0.1, true, prop * (1 - b * 2));
  blob(g, [[10.6, -18.4], [1, -18], [-9, -13], [-14.6, -3], [-15.4, 4], [-6, 1.6], [2, -1.4], [6, -7], [12, -12]].map((q) => r.at(q as P)), CL); brush(g, [[-1, -15], [-7, -8.6], [-11, 1.4]].map((q) => r.at(q as P)), CL2, 1.2); brush(g, [[4, -14], [0, -8], [-1.6, -1.4]].map((q) => r.at(q as P)), CL2, 0.9);
  const q = r.b; blob(g, [[q[0] + 1.6, q[1] - 1], [q[0] + 5.6, q[1] - 1], [q[0] + 7 + p.sway * 0.6, q[1] + 11 + p.hit], [q[0] + 2, q[1] + 10.4]], '#C9A54F'); blob(g, [[q[0] - 7, q[1] - 2.6], [q[0], q[1] + 0.2], [q[0] + 5.6, q[1] - 5.8], [q[0] + 8, q[1] - 2.8], [q[0] + 4, q[1] + 1.8], [q[0] - 1, q[1] + 3.6], [q[0] - 7.4, q[1] + 1.4]], '#DDBB66');
}
export function heron(p: Part): void {
  // unfolds: legs first, then the neck, the instrument last
  const e = p.on >= 1 || p.s.still, cr = e ? 0 : Math.max(-0.04, 1 - p.u), prop = e ? 1 : ease((p.on - 0.6) / 0.3);
  (p.sc === 'bistro' ? bistro : p.sc === 'fest' ? fest : isekai)(p, cr, prop);
}
