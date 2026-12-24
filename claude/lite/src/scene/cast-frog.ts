/** Frog: the second melody. Low, wide, all mouth; the throat fills while a note is held. */
import { ease, lerp, type P } from './ink';
import { CREAM, arm, blob, brush, cut, ground, lit, mix, orb, put, stroke, strings, tube, turn, within, type Part } from './cast-kit';

const BODY = '#7D8C48', DARK = '#596832', LIGHT = '#98A55E', PALE = '#E0D7A6', PALE2 = '#C4B97E';

function head(p: Part, x: number, y: number, a: number, blow: number, band = ''): void {
  const { g, k } = p, shut = p.blink || p.bow > 0.4, full = p.hold;
  turn(g, x, y, a, () => {
    // throat pouch hangs under the jaw
    const w = 9 + full * 5.4, h = 4 + full * 8 + p.air * 0.5; blob(g, [[4 - w, 6], [4 - w * 0.94, 7 + h * 0.6], [4 - w * 0.3, 8 + h], [6 + w * 0.5, 7.4 + h], [6 + w * 0.94, 6 + h * 0.5], [6 + w * 0.9, 4]], PALE); if (full > 0.15) { brush(g, [[4 - w * 0.7, 8 + h * 0.5], [4, 6.4 + h * 0.9], [5 + w * 0.6, 6 + h * 0.6]], PALE2, 1.1); brush(g, [[5 + w * 0.3, 7], [6 + w * 0.62, 7 + h * 0.2], [6 + w * 0.66, 6.6 + h * 0.42]], '#F4EFCF', 1); }
    orb(g, 11, -9.6, 4.9, 5, DARK, 0.1, 3); orb(g, -5.4, -9.8, 5.9, 5.9, BODY, -0.1, 1);
    blob(g, [[-18.4, 3.4], [-17, -3], [-11.4, -7.4], [-3, -8], [5, -8.2], [13, -7.2], [18.6, -2.8], [20.4, 2], [17.4, 6.6], [8, 9.6], [-5, 10], [-14.6, 8.4]], BODY);
    blob(g, [[-15.4, 4.6], [-6, 6.2], [8, 5.8], [19.4, 2.6], [17.2, 6.8], [8, 9.8], [-5, 10.2], [-13.4, 8.2]], PALE);
    brush(g, [[-17, 2.4], [-13, 5], [2, 6.4], [12, 5.4], [20, 1.8]], k.ink, 1.2); brush(g, [[-17.4, 0.8], [-17.6, 2.4], [-16.2, 3.6]], k.ink, 0.8);
    orb(g, 15.2, -2.6, 0.6, 0.5, DARK, 0.4); orb(g, 17.8, -1.9, 0.5, 0.45, DARK, 0.4);
    for (const [sx, sy, r, q] of [[-12.4, -2.4, 2, 1], [-9, 1, 1.2, 3], [2.4, -5, 1.6, 2], [6.8, -3.2, 0.9, 4]]) orb(g, sx, sy, r * 1.2, r, DARK, 0.3, q);
    if (band) { tube(g, [[-17.6, -2.4], [-10, -5], [0, -5], [10, -5.2], [19, -1.6]], [2.4, 3.2, 3.4, 3, 2], band); blob(g, [[-16.6, -3.4], [-21, -8], [-23.4, -5], [-19.6, -3], [-24, 0], [-19, 0.8], [-16.4, -1.4]], band, 0.8); }
    if (blow > 0) { blob(g, [[16.6, 0.4], [20, -1.4], [22.6, 0], [22.4, 2.6], [19.6, 4], [16.8, 3.2]], LIGHT); }
    for (const [ex, ey, r, q] of [[-4.6, -10.4, 3.7, 1], [11.6, -10.4, 3, 2]]) { if (shut) { brush(g, [[ex - r, ey], [ex, ey + 1.4], [ex + r, ey]], k.ink, 1, 0.6); } else { orb(g, ex, ey, r, r * 0.9, '#EBD78E', 0, q); blob(g, [[ex - r * 0.62, ey], [ex, ey - r * 0.4], [ex + r * 0.7, ey], [ex, ey + r * 0.44]], '#1E1C18'); brush(g, [[ex - r * 1.1, ey - r * 0.36], [ex, ey - r * 0.98], [ex + r * 1.1, ey - r * 0.4]], DARK, 1.3); } }
  });
}
function foot(g: CanvasRenderingContext2D, x: number, y: number, tone: string, k = 1): void { turn(g, x, y, 0, () => { blob(g, [[-4, -2.6], [1, -3], [6, -2.2], [13.6, -1.6], [11, -0.2], [15, 1], [10.4, 1.2], [11.4, 2.8], [5, 1.9], [-4, 1.4]], tone, 0.85); orb(g, 13.8, -1.4, 1.2, 0.9, tone); orb(g, 15, 1, 1.3, 0.95, tone); orb(g, 11.4, 2.5, 1.2, 0.9, tone); }, k); }
function hand(g: CanvasRenderingContext2D, x: number, y: number, a: number, tone: string, press = 0): void { turn(g, x, y, a, () => { orb(g, -0.6, 0, 2.5, 2.2, tone); for (let i = 0; i < 3; i++) { const d = i === press - 1 ? 0.9 : 0; tube(g, [[0, -1.4 + i * 1.4], [2.6, -2.4 + i * 2.2], [4.6 + d, -2.7 + i * 2.6]], [1.6, 1.4, 1.2], tone); orb(g, 4.8 + d, -2.7 + i * 2.6, 1.2, 1.1, tone, 0, i); } }); }
/** Haunches and trunk, facing right. */
function build(p: Part, x: number, y: number, b: number): void {
  const { g } = p, r = p.air * 0.3 + p.hit * 0.3;
  tube(g, [[x + 6, -8], [x + 16.6, -13], [x + 13, -3]], [9, 8.6, 5], DARK); foot(g, x + 12, -1.6, DARK, 0.86);
  const t: P[] = [[x - 13 + b * 3, y + 4], [x - 17.4 - r, y + 15], [x - 16.8 - r, -9], [x - 9, -2.4], [x + 6, -2], [x + 13, -7.4], [x + 13.4 + r, y + 15], [x + 12 + b * 3, y + 4]]; blob(g, t, BODY); within(g, t, () => blob(g, [[x + 2, y], [x + 16, y], [x + 18, -10], [x + 9, 0], [x - 3, -1], [x - 5, -10], [x - 2, y + 12]], PALE)); orb(g, x - 11.6, y + 13, 1.9, 1.5, DARK, 0.5, 2); orb(g, x - 14, y + 18.6, 1.1, 1, DARK, 0.5, 4);
}
function haunch(p: Part, x: number): void { const { g } = p; blob(g, [[x - 19.4, -4], [x - 21, -11], [x - 15.4, -17], [x - 6.4, -15], [x + 0.6, -9], [x + 0.4, -3.4], [x - 8, -0.6], [x - 16, -0.8]], BODY); brush(g, [[x - 17.6, -14.4], [x - 9, -15], [x - 0.6, -9.6], [x + 0.4, -4]], DARK, 1.2, 0.6); orb(g, x - 13, -11, 1.8, 1.4, DARK, 0.4, 5); orb(g, x - 9, -8.4, 1, 0.9, DARK, 0.4, 6); foot(g, x - 7, -0.8, BODY); }
function trumpet(p: Part, big: number, mute: boolean, press: number): void {
  const { g, k } = p, B = k.warm, D = '#99692A', loopPath: P[] = [[1, 0], [9, 0], [18, 0], [21.4, 1.6], [21.6, 5.2], [18.6, 7], [9, 7.2], [5, 6.6], [3.4, 4.4], [4.8, 2.2], [9, 1.7]];
  if (mute) { blob(g, [[31, -4.6], [35, -5], [38, -3.2], [39, 0], [38, 3.4], [35, 5.2], [31, 4.6]], k.accent); brush(g, [[35.6, -4.2], [37.4, -0.4], [35.8, 4]], '#6F2B27', 0.9); tube(g, [[38.6, 0], [40.8, 0]], [2.4, 3], '#6F2B27'); }
  blob(g, [[-1.4, -1.6], [0.4, -0.9], [2.4, -0.7], [2.4, 0.7], [0.4, 0.9], [-1.4, 1.6]], D, 0.8);
  stroke(g, loopPath.map(([X, Y]): P => [X + 0.2, Y + 0.5]), D, 1.7); stroke(g, loopPath, B, 1.5);
  blob(g, [[15, -0.8], [22, -1.2], [26.4, -2.3], [29.6, -4 * big], [31.8, -7 * big], [32.4, 0], [31.8, 7 * big], [29.6, 4.2 * big], [26.4, 2.4], [22, 1.2], [15, 0.8]], B, 0.9); brush(g, [[21, 0.7], [27, 1.7], [30.6, 4.6 * big]], D, 1.1, 0.6);
  blob(g, [[31.8, -7.2 * big], [33.4, -4 * big], [33.8, 0], [33.4, 4.2 * big], [31.8, 7.2 * big], [30.9, 3.6 * big], [30.7, 0], [30.9, -3.6 * big]], '#F0CD86'); blob(g, [[32, -6 * big], [33, -3 * big], [33.2, 0], [32.9, 3.2 * big], [31.9, 6 * big], [31.4, 0]], '#7D5222'); lit(p, [[31.8, -7.2 * big], [33.4, -4 * big], [33.8, 0], [33.4, 4.2 * big], [31.8, 7.2 * big]], 1);
  for (let i = 0; i < 3; i++) { const d = i === press - 1 ? 1.4 : 0; tube(g, [[9.2 + i * 2.9, -4.8 + d], [9.2 + i * 2.9, -2]], [0.7, 0.7], D); cut(g, [[8.1 + i * 2.9, -2.6], [10.3 + i * 2.9, -2.6], [10.3 + i * 2.9, 9], [8.1 + i * 2.9, 9]], i % 2 ? '#E2B563' : '#C28E3A', 0.6); orb(g, 9.2 + i * 2.9, -5 + d, 1.3, 0.7, CREAM, 0, i); }
}
function blower(p: Part, prop: number): void {
  const { g, k } = p, loud = p.sc === 'fest', b = ease(p.bow), sw = p.sway, x = -14, up = p.pitch - 0.5, y = -31 - p.air * 0.4 + p.hit * 0.5 + b * 7;
  ground(p, x - 22, x + 28, 0.8, 3.8); const hx = x + 1 + sw * 0.6 + b * 6, hy = y - 7 - up * 1.6 + b * 6, ha = (loud ? -0.14 : -0.03) - up * 0.14 - p.hold * (loud ? 0.1 : 0.04) + sw * 0.02 + b * 0.5;
  const m = put(hx, hy, ha, [21.6, 1.2]), ta = lerp(ha - (loud ? 0.16 : 0.02) - p.hit * 0.05, 0.3, b), o: P = [lerp(m[0], x + 15, b), lerp(m[1], -14.5, b)], on = (q: P): P => put(o[0], o[1], ta, q, 0.95), press = p.hold > 0.2 || p.hit > 0.3 ? (p.count % 3) + 1 : 0;
  const knee: P = [x + 9, -9], lo = mix(knee, on([17.4, 6.4]), prop), top = mix([x + 6, -10], on([12.2, 2.4]), prop);
  arm(g, [x + 9, y + 10], [lo[0] - 0.8, lo[1] + 1.6], 14, 15, 1, [6, 4.6, 3.6], DARK); hand(g, lo[0], lo[1] + 0.8, -0.8, DARK);
  build(p, x, y, b);
  if (loud) { for (const m2 of [-1, 1]) blob(g, m2 < 0 ? [[x - 12, y + 3], [x - 18.4, y + 14], [x - 18.6, -8], [x - 10, -5], [x - 2.6, -6], [x - 3, y + 12], [x - 1, y + 3]] : [[x + 5, y + 3], [x + 4, y + 13], [x + 5, -7], [x + 13, -8], [x + 14.6, y + 14], [x + 11, y + 3]], m2 < 0 ? k.cool : '#484C51', 0.9); brush(g, [[x - 1.6, y + 4], [x - 2.8, y + 13], [x - 2.6, -6.4]], CREAM, 2); }
  if (b > 0.02 && prop > 0) { turn(g, lerp(x + 14, o[0], prop), lerp(-12, o[1], prop), ta, () => trumpet(p, loud ? 1.2 : 0.86, !loud, press), prop * 0.95); }
  head(p, hx, hy, ha, prop * (1 - b), loud ? k.accent : '');
  if (b <= 0.02 && prop > 0) turn(g, lerp(x + 14, o[0], prop), lerp(-12, o[1], prop), ta, () => trumpet(p, loud ? 1.2 : 0.86, !loud, press), prop * 0.95);
  haunch(p, x); const sh: P = [x - 3 + b * 4, y + 11], w: P = [top[0] - 0.4, top[1] + 4.4], e = arm(g, sh, w, 17, 18, lerp(1, 0.25, b), [7.6, 5.8, 4], BODY, DARK, [0.2, 0.9]);
  hand(g, w[0], w[1] - 0.4, lerp(0.6, ta - 1.25, prop), BODY, press); if (loud) tube(g, [[sh[0] - 2, sh[1] - 2], sh, [lerp(sh[0], e[0], 0.5), lerp(sh[1], e[1], 0.5)]], [8, 9.4, 8.6], k.cool);
}
function isekai(p: Part, prop: number): void {
  const { g, k } = p, b = ease(p.bow), sw = p.sway, x = -13, y = -31 - p.air * 0.4 + p.hit * 0.5 + b * 6, CL = '#C08A45', CL2 = '#97682F';
  ground(p, x - 23, x + 34, 0.8, 3.8);
  // pack on the back
  blob(g, [[x - 13, y + 3], [x - 23, y + 5], [x - 25.4, y + 13], [x - 23, y + 22], [x - 13, y + 22]], '#7A5A3C'); tube(g, [[x - 25, y + 2.6], [x - 13, y + 1]], [6, 6], k.accent);
  const fx = 21 + sw * 0.4, fy = -3, fa = 0.1 + b * 0.1, on = (q: P): P => put(fx, fy, fa, q), f = on([0, lerp(-37, -26, p.pitch)]);
  arm(g, [x + 9, y + 9], [f[0] - 0.6, f[1] + 0.6], 12, 13, 1, [6, 4.8, 3.6], DARK);
  build(p, x, y, b); const hx = x + 1 + sw * 0.8 + b * 1, hy = y - 7 + b * 2.4, ha = -0.02 + sw * 0.04 - p.hold * 0.05 + b * 0.24;
  blob(g, [[x - 12, y + 3], [x - 19, y + 14], [x - 20, -7], [x - 10, -8], [x + 2, y + 15], [x + 13, y + 11], [x + 12, y + 3], [x, y + 5]], CL); brush(g, [[x - 11, y + 7], [x - 14.4, y + 15], [x - 14, -9]], CL2, 1.2);
  blob(g, [[x - 13, y + 2], [x, y + 5], [x + 12, y + 1.6], [x + 14.4, y + 4.4], [x + 8, y + 8.4], [x - 2, y + 9.6], [x - 13, y + 7]], k.accent);
  head(p, hx, hy, ha, 0);
  // a little upright fiddle on its peg
  if (prop > 0) turn(g, fx, fy, fa, () => {
    stroke(g, [[0, -2], [0, 3.4]], '#4C3024', 1); const o: P[] = [[0, -22], [4, -20.6], [5.4, -16.4], [4.4, -12.6], [7, -9], [7.4, -4.4], [4, -1.4], [0, -1], [-4, -1.4], [-7.4, -4.4], [-7, -9], [-4.4, -12.6], [-5.4, -16.4], [-4, -20.6]];
    blob(g, o.map(([X, Y]): P => [X + 1.6, Y + 0.4]), '#7F3F2A'); blob(g, o, '#B0603A'); brush(g, [[-6, -8.4], [-6, -4.6], [-3.6, -2.6]], '#D28A55', 1); for (const m of [-1, 1]) brush(g, [[m * 2.8, -11], [m * 3.6, -9], [m * 3, -6.6], [m * 4, -5]], '#33261F', 0.8);
    tube(g, [[0, -20], [0, -40]], [2.6, 2.1], '#4C3024'); tube(g, [[0, -40], [0.6, -43.4], [3, -43.6], [2.8, -41.6]], [2.4, 2.4, 1.8, 1], '#7F3F2A'); for (const [m, Y] of [[-1, -39.6], [1, -41]]) { stroke(g, [[0, Y], [m * 3.6, Y - 0.3]], '#33261F', 0.7); orb(g, m * 3.8, Y - 0.3, 0.7, 1.1, '#33261F'); }
    cut(g, [[-2.2, -8], [2.2, -8], [1.7, -9.6], [-1.7, -9.6]], CREAM, 0.3); strings(g, [0, -3], [0, -40], 3, 2, 1.4, '#F3E8CF', 0.26, p.hold * 0.5); lit(p, [[0, -3], [0, -40]], 0.8);
  }, prop);
  if (prop > 0) hand(g, f[0] + 0.6, f[1], Math.PI + 0.1, DARK, (p.count % 3) + 1); 
  haunch(p, x);
  // the bow: one stroke per note, there and back
  const run = p.live * (p.odd ? 1 : -1) * (1 - 2 * p.hit), c = on([0, -13]), ba = 0.1 - run * 0.03 + b * 0.22, bo: P = [lerp(c[0] + run * 7, c[0] + 1, b), c[1] + b * 6], h: P = put(bo[0], bo[1], ba, [-17, 0.6]);
  if (prop > 0) turn(g, bo[0], bo[1], ba, () => { tube(g, [[-19, -0.6], [0, -2.6], [18, -0.8]], [1.1, 1, 0.8], '#6B3A26'); stroke(g, [[-17, 0.9], [18, 0]], '#F8F1DE', 0.7); cut(g, [[-18.6, -0.8], [-15.6, -0.8], [-16, 1.3], [-18.4, 1.3]], '#33261F', 0.3); }, prop);
  arm(g, [x - 6 + b * 4, y + 9], [h[0] - 1.6, h[1]], 12, 12, 1, [7.4, 5.6, 4], BODY, DARK, [0.2, 0.9]); hand(g, h[0] - 1, h[1], 0.15, BODY);
  blob(g, [[x - 11, y + 3], [x - 14.4, y + 9], [x - 9, y + 14.4], [x - 1.6, y + 12], [x - 1, y + 5]], CL);
}
/** In the air: long, legs trailing, arms tucked. */
function leap(p: Part, t: number): void {
  const { g } = p, x = lerp(-92, -10, t), y = -16 - Math.sin(Math.min(1, t) * Math.PI) * 46, a = lerp(-0.7, 0.55, t), s = Math.sin(Math.min(1, t * 1.1) * Math.PI);
  turn(g, x, y, a, () => { for (const [d, c] of [[-4, DARK], [2, BODY]] as [number, string][]) { tube(g, [[-10, 2 + d], [-18 - s * 6, 6 + d - s * 3], [-26 - s * 12, 2 + d], [-32 - s * 16, 5 + d]], [9, 6.6, 4.4, 3], c); foot(g, -34 - s * 16, 6 + d, c, 0.8); } tube(g, [[-13, 2], [-2, 0], [6, -2]], [14, 19, 17], BODY); if (p.sc !== 'bistro') tube(g, [[-8, 1], [0, 0]], [18, 19.4], p.sc === 'fest' ? p.k.cool : '#C08A45'); brush(g, [[-12, 8.6], [-2, 9.6], [9, 7]], PALE, 4); tube(g, [[2, 6], [8, 11], [15, 11 - s * 3]], [6, 4.6, 3.4], BODY); });
  const h = put(x, y, a, [11, -4]); head(p, h[0], h[1], a * 0.8, 0, p.sc === 'fest' ? p.k.accent : '');
}
export function frog(p: Part): void {
  const { g } = p, land = 0.66;
  if (p.on < land && !p.s.still) { const t = Math.max(0, (p.on - 0.1) / (land - 0.1)); if (t <= 0) return; g.save(); g.globalAlpha *= Math.min(1, t * 6); leap(p, t); g.restore(); return; }
  const t = p.s.still ? 1 : (p.on - land) / (1 - land), prop = ease(t / 0.7), give = t < 1 ? Math.exp(-t * 4) * Math.cos(t * 9) * 0.2 * (1 - t) : 0;
  g.save(); g.scale(1 + give * 0.7, 1 - give); if (p.sc === 'isekai') isekai(p, prop); else blower(p, prop); g.restore();
}
