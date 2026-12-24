/** Sky, sun, hills, tents, trees and grass. */
import { clamp, dots, lerp, rnd, stroke, through, type P } from './ink';
import { blob, mix, vary, type Air, type Lay, type Light } from './fest-air';
type G = CanvasRenderingContext2D;

/** Ground height along x, for the bank the listeners sit on. */
const BANK: P[] = [[-1700, -330], [-1050, -286], [-760, -222], [-620, -196], [-500, -148], [-390, -96], [-290, -66], [-120, -48], [60, -44], [230, -52], [350, -78], [450, -92], [560, -132], [690, -158], [900, -214], [1200, -236], [1700, -300]];
export const bank = (x: number): number => { for (let i = 1; i < BANK.length; i++) if (x <= BANK[i][0]) { const [a, b] = [BANK[i - 1], BANK[i]], t = clamp((x - a[0]) / (b[0] - a[0])); return lerp(a[1], b[1], t); } return -300; };

function cloud(g: G, x: number, y: number, len: number, th: number, i: number, fill: string): void {
  const n = 5 + Math.floor(rnd(i, 1) * 3), up: P[] = [], down: P[] = [];
  for (let k = 0; k <= n; k++) {
    const u = k / n, body = Math.pow(Math.sin(Math.PI * clamp(u * 0.9 + 0.05)), 0.7), px = x + (u - 0.5) * len + vary(i * 11 + k, 2, -0.04, 0.04) * len;
    up.push([px, y - th * body * vary(i * 11 + k, 3, 0.35, 1)]);
    if (k > 0 && k < n && k % 2) down.unshift([px + len * 0.05, y + th * body * vary(i * 11 + k, 4, 0.1, 0.42)]);
  }
  blob(g, [...up, ...down], fill, 1);
}
export function sky(g: G, L: Lay, c: Light, a: Air, bow: number): void {
  const x0 = L.l - 4, w = L.r - L.l + 8, hang = L.vt + 60;
  g.fillStyle = c.sky; g.fillRect(x0, L.t - 4, w, L.b - L.t + 8);
  // Two torn sheets of warmer paper, lower and lower.
  const sheet = (y: number, amp: number, salt: number, fill: string) => { const ps: P[] = [[-1800, 60]]; for (let i = 0; i <= 15; i++) ps.push([-1800 + i * 240 + vary(i, salt, -60, 60), y + vary(i, salt + 1, -amp, amp)]); ps.push([1800, 60]); blob(g, ps, fill, 0.9); };
  sheet(-292, 20, 21, c.sky2); sheet(-186, 13, 23, c.sky3);
  const stars = clamp((c.night - 0.62) / 0.3);
  if (stars > 0) { g.fillStyle = c.cloth; for (let i = 0; i < 46; i++) { const on = clamp(stars * 2.4 - rnd(i, 31) * 1.4); if (on <= 0) continue; const x = lerp(L.l, L.r, (i + rnd(i, 32)) / 46), y = lerp(L.t, -250, Math.pow(rnd(i, 33), 1.2)), r = vary(i, 34, 0.9, 2.5) * on; g.beginPath(); g.moveTo(x, y - r * 1.25); g.lineTo(x + r * 0.7, y - r * 0.1); g.lineTo(x + r * 0.2, y + r); g.lineTo(x - r * 0.9, y + r * 0.25); g.fill(); } }
  // The sun: cut with scissors, its second ink printed a little off.
  const low = lerp(-212, -44, Math.pow(clamp((c.night / 0.88)), 1.15)) + bow * 98, sx = 112, R = 128;
  const cut: P[] = [[-0.2, -1], [0.3, -0.97], [0.66, -0.72], [0.95, -0.33], [0.99, 0.12], [0.8, 0.57], [0.42, 0.9], [-0.06, 1], [-0.52, 0.84], [-0.87, 0.5], [-1.01, 0.04], [-0.88, -0.44], [-0.6, -0.8]];
  blob(g, cut.map(([x, y]) => [sx + 9 + x * R * 1.045, low - 7 + y * R * 1.03]), c.sun2, 0.72);
  blob(g, cut.map(([x, y]) => [sx + x * R, low + y * R]), c.sun, 0.72);
  const drift = (i: number) => (a.still ? 0 : Math.sin(a.t * 0.021 + i * 1.7) * 16);
  cloud(g, -330 + drift(1), hang + 72, 420, 25, 1, c.cloud); cloud(g, 470 + drift(2), hang + 128, 470, 26, 2, c.cloud);
  cloud(g, -760 + drift(3), hang + 40, 380, 22, 3, c.cloud); cloud(g, 860 + drift(4), hang + 20, 420, 28, 4, c.cloud);
  cloud(g, 262 + drift(5), -150, 250, 11, 5, c.cloud2); cloud(g, -20 + drift(6), -196, 200, 9, 6, c.cloud); cloud(g, -470 + drift(7), -232, 330, 14, 7, c.cloud2);
  if (L.vt < -480) { cloud(g, 180 + drift(8), L.vt + 30, 360, 24, 8, c.cloud); cloud(g, -250 + drift(9), -390, 300, 16, 9, c.cloud2); }
}
function clump(g: G, x: number, y: number, s: number, i: number, fill: string): void {
  const n = 7, ps: P[] = [[x - s * 0.5, y + 4]];
  for (let k = 0; k <= n; k++) { const an = Math.PI * (1 - k / n), r = s * vary(i * 13 + k, 5, 0.42, 0.62); ps.push([x + Math.cos(an) * r, y - s * 0.2 - Math.sin(an) * r * vary(i, 6, 0.8, 1.35)]); }
  ps.push([x + s * 0.5, y + 4]); blob(g, ps, fill, 1);
}
export function hills(g: G, L: Lay, c: Light): void {
  blob(g, [[-1800, 80], [-1800, -210], [-1240, -258], [-900, -196], [-640, -238], [-430, -186], [-250, -142], [-60, -118], [120, -112], [300, -134], [450, -178], [600, -166], [820, -232], [1130, -196], [1800, -262], [1800, 80]], c.far, 1);
  for (let i = 0; i < 17; i++) { const x = -720 + i * 88 + vary(i, 41, -34, 34); if (Math.abs(x) > 230 && x > L.l - 60 && x < L.r + 60) clump(g, x, -104 - Math.min(80, (Math.abs(x) - 200) * 0.16) + vary(i, 43, -6, 10), vary(i, 42, 26, 62), i, c.mid); }
  blob(g, [[-1800, 80], [-1800, -300], [-1100, -240], [-820, -190], [-560, -172], [-360, -112], [-160, -92], [20, -98], [170, -82], [340, -96], [520, -122], [700, -186], [980, -190], [1800, -250], [1800, 80]], c.mid, 1);
}
export function ground(g: G, c: Light): void {
  blob(g, [[-1800, 900], ...BANK, [1800, 900]] as P[], c.slope, 1);
  // The path people wore down to the stage, and a darker fold in the bank.
  blob(g, [[-1800, -190], [-900, -128], [-600, -60], [-430, -14], [-300, 6], [-420, 60], [-900, 40], [-1800, 120]], c.slope2, 1);
  blob(g, [[1800, -150], [980, -86], [690, -46], [520, -2], [380, 14], [470, 66], [900, 60], [1800, 130]], c.slope2, 1);
}
export function tent(g: G, x: number, y: number, s: number, i: number, c: Light, tone: string): void {
  const lit = clamp(c.lamp * 2 - i * 0.4), k = i % 2 ? -1 : 1;
  blob(g, [[x - s * 0.72 * k, y + 2], [x - s * 0.3 * k, y - s * 0.5], [x - s * 0.03 * k, y - s * 0.78], [x + s * 0.32 * k, y - s * 0.1], [x + s * 0.2 * k, y + s * 0.1]], tone, 0.35);
  blob(g, [[x - s * 0.03 * k, y - s * 0.78], [x + s * 0.4 * k, y - s * 0.62], [x + s * 0.62 * k, y - s * 0.3], [x + s * 0.88 * k, y - s * 0.02], [x + s * 0.2 * k, y + s * 0.1]], c.cloth2, 0.3);
  blob(g, [[x - s * 0.06 * k, y - s * 0.6], [x + s * 0.09 * k, y - s * 0.22], [x + s * 0.08 * k, y + s * 0.06], [x - s * 0.24 * k, y + s * 0.045], [x - s * 0.16 * k, y - s * 0.24]], lit > 0 ? c.glow : c.under, 0.5);
  stroke(g, [[x - s * 0.72 * k, y + 2], [x - s * 0.92 * k, y + s * 0.12]], c.under, 1.2); stroke(g, [[x + s * 0.88 * k, y], [x + s * 1.06 * k, y + s * 0.09]], c.under, 1.2);
}
export function tree(g: G, x: number, y: number, s: number, c: Light, a: Air): void {
  const push = a.gust(Math.abs(x)) * Math.sign(x) * s * 0.035 + a.breeze(x * 0.01) * s * 0.012;
  g.beginPath(); through(g, [[x - s * 0.07, y + 6], [x - s * 0.035, y - s * 0.3], [x - s * 0.02 + push * 0.4, y - s * 0.72], [x + s * 0.03 + push * 0.4, y - s * 0.72], [x + s * 0.045, y - s * 0.3], [x + s * 0.09, y + 6]], true, 0.8); g.fillStyle = c.under; g.fill();
  stroke(g, [[x, y - s * 0.34], [x + s * 0.12, y - s * 0.5], [x + s * 0.19 + push * 0.4, y - s * 0.66]], c.under, s * 0.03);
  const crown: P[] = [[-0.36, -0.52], [-0.45, -0.72], [-0.3, -0.92], [-0.13, -1.1], [0.1, -1.14], [0.24, -0.98], [0.42, -0.9], [0.47, -0.68], [0.36, -0.52], [0.16, -0.56], [0.02, -0.47], [-0.18, -0.55]];
  blob(g, crown.map(([p, q]) => [x + p * s + push * (0.3 - q), y + q * s]), c.leaf, 1);
  blob(g, ([[-0.3, -0.74], [-0.17, -0.94], [0.06, -1.03], [0.1, -0.9], [-0.06, -0.8], [-0.16, -0.68]] as P[]).map(([p, q]) => [x + p * s + push * (0.3 - q), y + q * s]), c.ridge, 1);
}
/** Standing grass. Every blade leans on the same breeze and is pushed by the same gust, later the further it stands from the stage. */
export function grass(g: G, L: Lay, c: Light, a: Air): void {
  const base = L.vb + 34, mid = (L.r - L.l) / 2, edge = (x: number) => Math.pow(clamp(Math.abs(x) / mid), 2.2), tall = L.narrow ? 0.62 : 1;
  const row = (n0: number, dy: number, h0: number, h1: number, fill: string, salt: number, wide: number) => {
    const n = Math.min(240, Math.round((L.r - L.l) / n0));
    blob(g, [[L.l - 60, L.b + 60], [L.l - 60, base + dy - 8], [L.l * 0.6, base + dy + 4], [L.l * 0.2, base + dy - 3], [L.r * 0.3, base + dy + 5], [L.r * 0.7, base + dy - 2], [L.r + 60, base + dy - 9], [L.r + 60, L.b + 60]], fill, 1);
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const x = lerp(L.l - 10, L.r + 10, (i + rnd(i, salt)) / n), h = (lerp(h0, h1, edge(x)) * vary(i, salt + 1, 0.55, 1.15) + 8) * tall, d = Math.hypot(x, base) + rnd(i, salt + 5) * 40, y = base + dy + 6;
      const lean = vary(i, salt + 2, -0.22, 0.34) * h + a.breeze(x * 0.006 + salt) * h * 0.05 + a.gust(d) * h * 0.34 * clamp(x / 160, -1, 1), dip = a.gust(d) * h * 0.08, b = vary(i, salt + 3, 0.6, 1) * wide;
      g.moveTo(x - b, y); g.quadraticCurveTo(x - b * 0.5 + lean * 0.2, y - h * 0.6, x + lean, y - h + dip); g.quadraticCurveTo(x + b + lean * 0.28, y - h * 0.5, x + b, y);
    }
    g.fillStyle = fill; g.fill();
  };
  row(11, -4, 14, 70, c.leaf, 51, 3.4);
  // Plumes that catch the last light, only toward the edges.
  for (let i = 0; i < 16; i++) {
    const side = i % 2 ? 1 : -1, x = side * mid * (1.02 - Math.pow(rnd(i, 61), 1.5) * 0.42), h = vary(i, 62, 66, 128) * tall * (0.55 + 0.45 * edge(x)), d = Math.hypot(x, base), y = base + 8;
    const lean = side * -h * 0.1 + h * 0.16 + a.breeze(x * 0.006) * h * 0.05 + a.gust(d) * side * h * 0.26, tx = x + lean, ty = y - h + a.gust(d) * 5;
    stroke(g, [[x, y], [x + lean * 0.3, y - h * 0.55], [tx, ty]], c.straw, 1.5);
    const q = h * 0.3, dx = lean * 0.26 + q * 0.12; blob(g, [[tx - lean * 0.1, ty + q * 0.75], [tx - 4.5 + lean * 0.05, ty + q * 0.2], [tx + dx * 0.4, ty - q * 0.35], [tx + dx + 3, ty - q * 0.52], [tx + dx * 0.8 + 3, ty - q * 0.05], [tx + 5, ty + q * 0.42]], c.straw, 1);
  }
  row(9, 24, 18, 86, c.grass, 71, 3.9);
  row(19, 96, 22, 36, mix(c.grass, c.leaf, 0.22), 81, 5); row(17, 172, 26, 40, c.grass, 91, 6);
}
export const shade = (g: G, color: string) => dots(g, color, 5, 1.2);
