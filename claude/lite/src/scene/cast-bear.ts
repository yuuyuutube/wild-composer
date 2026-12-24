/** Bear: bass. Heavy shoulders, small ears, long tan muzzle; everything he does is slow. */
import { ease, lerp, type P } from './ink';
import { CREAM, arm, blob, brush, cut, dotted, ground, lit, orb, put, stroke, strings, tube, tubePath, turn, within, type Part } from './cast-kit';

const BODY = '#6F4A34', DARK = '#543626', SOFT = '#8A6248', TAN = '#C79F74';

function head(p: Part, x: number, y: number, a: number): void {
  const { g, k } = p, shut = p.blink || p.bow > 0.4;
  turn(g, x, y, a, () => {
    orb(g, 9.4, -9.4, 3.7, 4, DARK, 0.3, 2); orb(g, 9.6, -8.8, 1.8, 2.2, TAN, 0.3, 1);
    orb(g, -8.6, -9.6, 4.5, 4.7, BODY, -0.4, 4); orb(g, -8.6, -8.9, 2.4, 2.7, SOFT, -0.3, 1);
    blob(g, [[-13, 2], [-12.2, -5.6], [-6.6, -11], [1.4, -12], [8.4, -9.8], [12.2, -4], [13.4, 2.4], [11, 8.4], [3.4, 11.8], [-6.4, 11.2], [-12.4, 7.6]], BODY);
    blob(g, [[-2.2, 4.4], [0.4, 0.2], [4.2, -1.8], [8.8, -1.4], [12.6, 1.4], [14, 5], [11.8, 8.8], [6, 10.8], [0.4, 9.4]], TAN);
    blob(g, [[5.4, -0.6], [9.4, -1.9], [13.2, -0.2], [12.4, 2.4], [9.6, 3.6], [6.6, 2]], k.ink, 0.85); brush(g, [[7.4, -0.5], [9, -0.9], [10.4, -0.6]], '#7E6A5C', 0.5);
    brush(g, [[9.6, 3.6], [9.4, 6.2], [5.6, 7.6], [2.6, 6.4]], k.ink, 0.8); 
    const eye = (ex: number, w: number) => { if (shut) stroke(g, [[ex - w * 1.2, -3.8], [ex, -3.2], [ex + w * 1.2, -3.8]], k.ink, 0.8); else { orb(g, ex, -4, w, w * 1.15, '#1F1815', 0, ex); orb(g, ex + 0.3, -4.5, 0.3, 0.35, CREAM); } };
    eye(0.6, 1.2); eye(8.8, 1.05); brush(g, [[-1.4, -7.2], [0.6, -7.9], [2.6, -7.3]], DARK, 0.8); brush(g, [[7.4, -7.5], [9, -7.8], [10.6, -6.8]], DARK, 0.7);
  });
}
function paw(g: CanvasRenderingContext2D, x: number, y: number, a: number, k = 1, tone = BODY): void {
  turn(g, x, y, a, () => { blob(g, [[-4.4, -2.8], [0, -3.8], [3.6, -2.8], [4.8, 0.4], [3.4, 3], [-1, 3.4], [-4.6, 2.4]], tone); for (const yy of [-1.6, 0.4, 2]) brush(g, [[1.8, yy], [3.6, yy + 0.2], [5.6, yy + 0.5]], '#2C1F18', 0.7); }, k);
}
function trunk(p: Part, x: number, y: number, sw: number, b: number): void {
  const { g } = p, t: P = [x + sw * 1.4 + b * 3, y + b * 4], ps: P[] = [[t[0] - 11, t[1] - 1], [t[0] - 19.5, t[1] + 7], [x - 22.6, y + 22], [x - 23.6 - p.air * 0.3, y + 34], [x - 20, y + 47], [x - 8, y + 52], [x + 8, y + 52], [x + 19.6, y + 47], [x + 22.6 + p.air * 0.3, y + 33], [x + 20.8, y + 20], [t[0] + 17.6, t[1] + 6.4], [t[0] + 10, t[1] - 1]];
  blob(g, ps, BODY);
  within(g, ps, () => { blob(g, [[x - 9, y + 20], [x + 3, y + 15], [x + 14, y + 22], [x + 15, y + 38], [x + 4, y + 48], [x - 9, y + 42], [x - 13, y + 31]], SOFT); dotted(p, [[x - 26, y + 4], [x - 17, y + 10], [x - 15, y + 28], [x - 12, y + 44], [x - 4, y + 56], [x - 28, y + 56]], DARK); });
}
function legs(p: Part, x: number, y: number): void {
  const { g } = p, foot = (fx: number, tone: string, tap: number) => turn(g, fx - 4, 0, tap, () => { blob(g, [[-3.4, -7], [5, -7.4], [12.4, -4.6], [14.4, -1.2], [12.6, 0.9], [-3.6, 0.9], [-5, -2.6]], tone); for (const c of [9.4, 11.8, 13.8]) brush(g, [[c - 1, -2.4], [c, -1], [c + 0.6, 0.6]], '#2C1F18', 0.75); });
  const [ph, much] = p.gait ?? [0, 0], n = Math.sin(ph) * 6 * much, nl = Math.max(0, Math.cos(ph)) * 4 * much, fl = Math.max(0, -Math.cos(ph)) * 4 * much;
  g.save(); g.translate(0, -fl); tube(g, [[x + 11, y + 44], [x + 11.4 - n * 0.5, y + 54], [x + 11 - n, -6.4]], [18, 16.4, 13], DARK); foot(x + 10.4 - n, DARK, -p.hit * 0.12 - fl * 0.05); g.restore();
  g.save(); g.translate(0, -nl); tube(g, [[x - 11, y + 44], [x - 12.4 + n * 0.5, y + 54], [x - 12 + n, -6.8]], [19.6, 17.4, 14], BODY); foot(x - 13 + n, BODY, -nl * 0.05); g.restore();
}

/* ---------- bistro: the double bass ---------- */
const WOOD = '#B9713A', WOOD2 = '#8E4F2B', EBONY = '#33261F';
/** Stands on its spike at 0,0. */
function bass(p: Part, ring: number): void {
  const { g } = p, half: P[] = [[2.4, -56.4], [5.4, -53.4], [9.6, -49.6], [11.8, -44.4], [10.8, -38.6], [8.3, -34.6], [8, -30], [10.4, -26.4], [14.4, -22], [15.8, -15.6], [13.6, -8.8], [7.6, -5], [0, -4.4]];
  const outline = (d: number): P[] => [...half.map(([x, y]): P => [x + d, y]), ...half.slice(0, -1).reverse().map(([x, y]): P => [-x + d, y])];
  stroke(g, [[0, -5], [0.2, 0.6]], EBONY, 1);
  blob(g, outline(2.6), WOOD2, 0.95); blob(g, outline(0), WOOD, 0.95);
  within(g, outline(0), () => { brush(g, [[-13, -20], [-14.4, -13], [-9, -6.4]], '#D9964F', 1.5); brush(g, [[-9.8, -49], [-10.6, -43], [-8.4, -37.6]], '#D9964F', 1.2); }, 0.95);
  for (const m of [-1, 1]) { brush(g, [[m * 4.6, -32.6], [m * 6.4, -30.4], [m * 5.2, -26], [m * 7, -21.4], [m * 8.8, -23.2]], EBONY, 1.3); }
  // neck and scroll
  tube(g, [[0, -54], [0, -70], [0.1, -88]], [4.4, 3.4, 3], WOOD2); 
  tube(g, [[0.1, -87], [0.5, -92], [2.4, -96.4], [5.4, -96.4], [5.4, -93.6], [3.6, -93.6]], [3.8, 4, 3.4, 2.8, 2.2, 1.4], WOOD2); 
  for (const [m, y] of [[-1, -88.4], [1, -90], [-1, -91.6]]) { stroke(g, [[m * 1.4, y], [m * 4.6, y - 0.4]], EBONY, 0.8); orb(g, m * 5, y - 0.4, 0.9, 1.3, EBONY, 0, y); }
  cut(g, [[-1.5, -87], [1.7, -87], [2.8, -37.6], [-2.6, -37.6]], EBONY, 0.8);
  cut(g, [[-3.6, -24.6], [3.6, -24.6], [2.6, -28], [-2.6, -28]], CREAM, 0.6); blob(g, [[-2.4, -21], [0, -21.6], [2.4, -21], [1.6, -8.4], [0, -6.4], [-1.6, -8.4]], EBONY, 0.6);
  strings(g, [0, -20.8], [0.1, -87], 3, 3.4, 1.9, '#EBDCBD', 0.3, ring); lit(p, [[0, -20.8], [0.1, -87]], 0.8);
}
function bistro(p: Part): void {
  const { g, k } = p, b = ease(p.bow), sw = p.sway, x = -11, y = -62 - p.air * 0.35 + p.hit * 0.5;
  ground(p, -36, 38, 0.8, 4.6); legs(p, x, y); trunk(p, x, y, sw, b);
  // waistcoat
  const V = k.cool, V2 = '#3A4E50', tx = x + sw * 1.4 + b * 3, ty = y + b * 4;
  blob(g, [[tx - 12.6, ty - 0.6], [tx - 16.6, ty + 8], [x - 21.4, y + 22], [x - 22.8, y + 36], [x - 12, y + 41.6], [x - 1, y + 44.6], [x + 1.4, y + 30], [tx - 2, ty + 12]], V, 0.85);
  blob(g, [[tx + 11, ty - 0.6], [tx + 15, ty + 8], [x + 20, y + 22], [x + 21.8, y + 36], [x + 12, y + 42], [x + 2.6, y + 44.4], [x + 1.6, y + 30], [tx + 3, ty + 12]], V2, 0.85);
  blob(g, [[tx - 8, ty - 1], [tx + 8, ty - 1], [tx + 3.6, ty + 7], [x + 1.4, y + 25], [tx - 4.6, ty + 8]], CREAM, 0.6); for (const i of [0, 1, 2]) orb(g, x - 1.6 + i * 0.2, y + 29 + i * 5, 0.8, 0.85, '#D3A04A', 0, i);
  head(p, tx - 1 + sw * 0.8 + b * 4, y - 9.4 + p.hit * 0.9 + b * 9, 0.02 + sw * 0.035 + p.hit * 0.05 + b * 0.42);
  const bx = 19.5, ba = -0.075 + sw * 0.012, on = (q: P) => put(bx, 0, ba, q);
  turn(g, bx, 0, ba, () => bass(p, p.live * (p.hold * 0.35 + p.hit * 0.9)));
  // left arm: up behind the neck, fingers over the strings; slides with the pitch
  const h = on([1.2, lerp(-81, -62, p.pitch)]), s0: P = [tx + 14, ty + 8];
  const q: P = [lerp(h[0], h[0], b), lerp(h[1], on([0, -72])[1], b)];
  g.save(); g.beginPath(); g.rect(-60, -110, 120, 120); tubePath(g, [on([0.1, -88]), on([0, -40])], [3, 5]); g.clip('evenodd'); arm(g, s0, [q[0] + 1.6, q[1] + 1], 17, 18, 1, [13, 11, 8.4], BODY, DARK, [0.8, 1.2]); g.restore();
  turn(g, q[0], q[1], -0.1, () => { orb(g, 4.2, 0.6, 3.4, 4.4, BODY, 0.1, 3); for (let i = 0; i < 4; i++) tube(g, [[4.4, -2.8 + i * 2], [1, -3 + i * 2.1], [-1.4, -2.6 + i * 2.1]], [2.3, 2.2, 1.9], i % 2 ? BODY : SOFT); });
  // right arm: across the belly, plucks below the fingerboard
  const pl = on([-1.6 - p.hit * 2.2, -35.4 - p.hit * 0.6]), r: P = [lerp(pl[0], x + 6, b), lerp(pl[1], y + 34, b)];
  arm(g, [tx - 15.4, ty + 9], [r[0] - 2.4, r[1] + 0.4], 19, 20, -1, [14.4, 12, 9], BODY, DARK, [0.4, 1.4]); paw(g, r[0] - 0.6, r[1], 0.12 + p.hit * 0.2);
}

/** A rolled sleeve from the shoulder towards the elbow, with its turned-up band. */
function sleeve(g: CanvasRenderingContext2D, a: P, e: P, t: number, tone: string, w: number): void {
  const m = (q: number): P => [lerp(a[0], e[0], q), lerp(a[1], e[1], q)], an = Math.atan2(e[1] - a[1], e[0] - a[0]), c = m(t + 0.06);
  tube(g, [m(0), m(t * 0.6), m(t)], [w * 0.94, w * 1.04, w], tone); turn(g, c[0], c[1], an, () => tube(g, [[0, -w * 0.49], [0.7, 0], [0, w * 0.48]], [2.8, 3.3, 2.8], CREAM));
}

/* ---------- fest: electric bass slung low ---------- */
function fest(p: Part): void {
  const { g, k } = p, b = ease(p.bow), sw = p.sway, x = -3, y = -62 - p.air * 0.35 + p.hit * 0.8, tx = x + sw * 1.4 + b * 3, ty = y + b * 4;
  ground(p, -30, 28, 0.8, 4.6); legs(p, x, y); trunk(p, x, y, sw, b);
  // festival coat, sleeves rolled above the elbow
  blob(g, [[tx - 11, ty - 1.4], [tx - 20.6, ty + 7], [x - 24.4, y + 22], [x - 25.8, y + 44], [x - 15, y + 47.6], [x - 6, y + 47], [x - 5.6, y + 26], [tx - 4, ty + 3]], k.cool, 0.8);
  blob(g, [[tx + 10, ty - 1.4], [tx + 18.6, ty + 6.6], [x + 22.6, y + 22], [x + 24.8, y + 44], [x + 16, y + 47.4], [x + 8.6, y + 47], [x + 8.4, y + 26], [tx + 5, ty + 3]], '#484C51', 0.8);
  tube(g, [[tx - 7, ty - 0.4], [x - 5.2, y + 20], [x - 6, y + 46]], [3.6, 3.4, 3.2], CREAM); tube(g, [[tx + 7, ty - 0.4], [x + 8, y + 20], [x + 8.8, y + 46]], [3.4, 3.2, 3], CREAM);
  const gx = -11 + sw + b * 2, gy = -27.4 + p.hit * 0.8 + b * 2, ga = -0.34 + b * 0.12, on = (q: P) => put(gx, gy, ga, q);
  brush(g, [on([-11, -4]), [tx - 11, ty + 8], [tx - 4, ty - 2.4]], '#7A3A22', 3, 0.6);
  head(p, tx + 1 + sw + b * 4, y - 9.6 + p.hit * 1.3 + b * 9, sw * 0.045 + p.hit * 0.08 + b * 0.42);
  const f = on([lerp(41, 24, p.pitch), 0.4]);
  const ls: P = [tx + 14.4, ty + 9], le = arm(g, ls, [f[0], f[1] + 3], 15, 14, 1, [13, 11, 8.4], BODY, DARK, [0.8, 1.2]); sleeve(g, [ls[0] + 0.6, ls[1] + 0.4], [le[0] + 0.6, le[1]], 0.66, '#484C51', 15.6);
  turn(g, gx, gy, ga, () => { g.scale(1.1, 1.14);
    blob(g, [[-14, 1], [-12.6, -8], [-5, -9], [1, -6], [9, -11], [13.4, -8.4], [9, -3], [9.4, 3], [12.4, 6.6], [7, 8.4], [1.4, 6.4], [-5, 10.6], [-12.4, 8.4]], '#E9C98B'); blob(g, [[-5, 1.6], [2, 4], [9, 3.4], [5, 6.4], [0.6, 5.4], [-5.4, 8], [-9, 5]], '#7A3A22');
    cut(g, [[5, -1.9], [40, -1.3], [40, 1.3], [5, 1.9]], '#4C3024', 0.4); g.strokeStyle = '#C9B48E'; g.lineWidth = 0.35; g.beginPath(); for (const X of [16, 20, 24.4, 29.2, 34.4]) { g.moveTo(X, -1.5); g.lineTo(X, 1.5); } g.stroke();
    blob(g, [[39.4, -1.5], [42.6, -3], [48.6, -3.4], [50.4, -1], [46.6, 2], [39.4, 1.5]], '#E9C98B', 0.7); for (let i = 0; i < 4; i++) orb(g, 42 + i * 2, -4 - (i % 2) * 0.2, 0.7, 1.1, EBONY, 0, i);
    cut(g, [[-1, -2.6], [1.4, -2.6], [1.4, 2.6], [-1, 2.6]], EBONY, 0.4); cut(g, [[-8, -2.4], [-6.4, -2.4], [-6.4, 2.4], [-8, 2.4]], EBONY, 0.3); strings(g, [-7.2, 0], [40, 0], 4, 3.2, 2, '#FBF1DA', 0.3, p.live * (p.hold * 0.4 + p.hit * 0.8)); lit(p, [[-7.2, 0], [40, 0]], 0.9);
  });
  turn(g, f[0], f[1], ga, () => { for (let i = 0; i < 4; i++) tube(g, [[-2.8 + i * 2, 4], [-3 + i * 2.1, 0.6], [-2.6 + i * 2.1, -1.6]], [2.4, 2.2, 1.9], i % 2 ? BODY : SOFT); });
  const pl = on([-3 + p.hit * 0.6, 0.6 + p.hit * 2]), r: P = [pl[0], pl[1]];
  const e = arm(g, [tx - 16, ty + 9], [r[0] - 1.6, r[1] - 0.6], 17.6, 17, 1, [14, 12, 9], BODY, DARK, [-0.6, 0.8]); paw(g, r[0], r[1], 0.4 + p.hit * 0.2);
  sleeve(g, [tx - 16, ty + 8], e, 0.72, k.cool, 15.4);
}

/* ---------- isekai: a round travelling lute-bass ---------- */
function isekai(p: Part): void {
  const { g, k } = p, b = ease(p.bow), sw = p.sway, x = -3, y = -62 - p.air * 0.35 + p.hit * 0.6, tx = x + sw * 1.4 + b * 3, ty = y + b * 4, C = '#5D7391', C2 = '#465A75';
  ground(p, -32, 30, 0.8, 4.6);
  // pack with a bedroll behind the shoulder, cloak falling behind the legs
  tube(g, [[tx - 25, ty + 9], [tx - 12, ty + 4.6]], [10, 10], k.warm); orb(g, tx - 25.6, ty + 9.2, 2.6, 4.6, '#A9553A', 0.3, 2);
  blob(g, [[tx - 12, ty], [x - 26, y + 26], [x - 29.6 - sw, y + 53], [x - 16, y + 50], [x, y + 54], [x + 16, y + 50], [x + 27 - sw, y + 52.6], [x + 24, y + 24], [tx + 12, ty]], C2);
  legs(p, x, y); trunk(p, x, y, sw, b);
  const gx = -6 + sw + b * 2, gy = -29.4 + p.hit * 0.7 + b * 2, ga = -0.5 + b * 0.14, on = (q: P) => put(gx, gy, ga, q);
  brush(g, [on([-15, 2]), [tx - 13, ty + 10], [tx - 3, ty - 2]], '#8C4630', 3, 0.6);
  head(p, tx + 0.4 + sw + b * 4, y - 11 + p.hit * 1.1 + b * 9, sw * 0.04 + p.hit * 0.06 + b * 0.42);
  const f = on([lerp(43, 27, p.pitch), 0.4]);
  arm(g, [tx + 15, ty + 9], [f[0] + 0.6, f[1] + 3], 16, 17, 1, [13, 11, 8.4], BODY, DARK, [0.8, 1.2]);
  turn(g, gx, gy, ga, () => {
    const o: P[] = [[-17.6, 0.6], [-14.6, -10], [-5, -14.6], [6, -12], [15.6, -4.4], [18.4, 0], [15.6, 4.6], [6.4, 12.6], [-4.6, 15], [-14.4, 10.6]];
    blob(g, o.map(([X, Y]): P => [X - 1.2, Y + 2.2]), WOOD2); blob(g, o, '#CF9A5C'); within(g, o, () => { for (const Y of [-8, -3, 4.4, 9.4]) brush(g, [[-17, Y], [-2, Y * 1.18], [15, Y * 0.7]], '#B47C43', 0.6); });
    orb(g, 3, 0, 4.7, 4.5, EBONY, 0, 3); g.strokeStyle = '#8E4F2B'; g.lineWidth = 0.8; g.beginPath(); g.setLineDash([1.4, 1]); { const r = [[-3.2, 0], [0, -5.6], [5, -5.6], [9, 0], [5.4, 5.6], [0, 5.4]] as P[]; r.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.closePath(); } g.stroke(); g.setLineDash([]);
    cut(g, [[12, -2], [45, -1.5], [45, 1.5], [12, 2]], '#6B4028', 0.4); tube(g, [[44.6, 0], [48.6, 1.6], [50.4, 6]], [3.2, 3.4, 2.4], '#6B4028'); for (const [X, Y] of [[46.4, -2.6], [49.6, -1.4], [52.4, 2.2]]) orb(g, X, Y, 0.8, 1.4, CREAM, 0.4, X);
    cut(g, [[-10.4, -4.4], [-8.6, -4.4], [-8.6, 4.4], [-10.4, 4.4]], EBONY, 0.4); strings(g, [-9.4, 0], [45, 0], 4, 5, 2.2, '#F6EBD0', 0.3, p.live * (p.hold * 0.4 + p.hit * 0.9)); lit(p, [[-9.4, 0], [45, 0]], 0.9);
    tube(g, [[46, 2], [47.4, 7 + p.hit], [46 - sw * 0.8, 11.6]], [0.9, 2, 1], k.accent);
  });
  turn(g, f[0], f[1], ga, () => { for (let i = 0; i < 4; i++) tube(g, [[-2.8 + i * 2, 4], [-3 + i * 2.1, 0.6], [-2.6 + i * 2.1, -1.6]], [2.4, 2.2, 1.9], i % 2 ? BODY : SOFT); });
  const r = on([-1 + p.hit * 0.8, 0.4 + p.hit * 2.6]);
  arm(g, [tx - 16, ty + 9], [r[0] - 1.6, r[1] - 0.6], 17.6, 17, 1, [14, 12, 9], BODY, DARK, [-0.6, 0.8]); paw(g, r[0], r[1], 0.4 + p.hit * 0.2);
  // short cape over the shoulders, scarf knot
  blob(g, [[tx - 4, ty - 2], [tx - 14, ty + 1], [tx - 24, ty + 13], [tx - 25, ty + 19], [tx - 14, ty + 15], [tx - 6, ty + 9], [tx, ty + 6]], C, 0.9); blob(g, [[tx + 4, ty - 2], [tx + 13, ty + 1], [tx + 20.6, ty + 11], [tx + 20, ty + 17], [tx + 12, ty + 12], [tx + 5, ty + 8], [tx, ty + 6]], C, 0.9); brush(g, [[tx - 12, ty + 3], [tx - 17, ty + 9], [tx - 19, ty + 16]], C2, 1.1);
  tube(g, [[tx - 9, ty + 1.4], [tx, ty + 5], [tx + 9, ty + 1.2]], [4, 5, 4], k.warm); blob(g, [[tx + 1, ty + 4], [tx + 5, ty + 5], [tx + 6.6, ty + 13 + p.hit], [tx + 2.4, ty + 13.6]], '#B95F40', 0.8);
}
export function bear(p: Part): void {
  const { g } = p, walking = p.on < 1 && !p.s.still, left = Math.min(1, (1 - p.on) * 4), ph = p.on * Math.PI * 6;
  // walks in: heavy steps, weight rolling from foot to foot, then he stands
  g.save(); if (walking) { g.translate(-100 * Math.pow(1 - p.on, 1.5), -Math.abs(Math.cos(ph)) * 1.6 * left); g.rotate(Math.sin(ph + 0.8) * 0.045 * left); }
  const q: Part = walking ? { ...p, gait: [ph, left] } : p; (p.sc === 'bistro' ? bistro : p.sc === 'fest' ? fest : isekai)(q); g.restore();
}
