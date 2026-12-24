/** The bistro's room: wall, window and street, shelves, lamps, stage. */
import { dots } from './ink';
import { K, at, between, blob, calm, clamp, ease, fillIn, mix, plank, rnd, stroke, swing, through, type G, type P, type Room } from './bistro-kit';
import type { Stage } from './stage';

export interface Lamp { x: number; y: number; k: number; kind: number }
/** Hanging lamps. The second is the lead's: it goes out last. */
export const lamps = (r: Room): Lamp[] => [
  { x: between(r, -92, -158), y: -125, k: 0.92, kind: 0 },
  { x: between(r, -4, -8), y: between(r, -131, -126), k: 1.12, kind: 1 },
  { x: between(r, 52, 72), y: -139, k: 0.7, kind: 2 },
  { x: between(r, 104, 131), y: -122, k: 0.98, kind: 3 },
  { x: between(r, -190, -226), y: -140, k: 0.72, kind: 2 },
  { x: between(r, 200, 216), y: -136, k: 0.82, kind: 0 },
];
/** The order they go out while the band bows; the lead's never does. */
const OUT = [2, 9, 0, 1, 0, 3];
export const lit = (i: number, s: Stage) => (i === 1 ? 1 : 1 - ease((s.bow - 0.08 - OUT[i] * 0.17) / 0.2));

export function wall(g: G, r: Room, s: Stage): void {
  const late = s.progress, base = mix(K.paper, K.wash, 0.46 + late * 0.52);
  g.fillStyle = base; g.fillRect(r.left - 2, r.top - 2, r.right - r.left + 4, -r.top + 40);
  const chord = s.pulse.cat.hit * 0.6 + s.pulse.cat.hold * 0.25;
  lamps(r).forEach((l, i) => {
    const on = lit(i, s); if (on <= 0) return; const q = l.k * (1 + chord * 0.05);
    g.globalAlpha = on * (0.62 + chord * 0.2);
    at(g, l.x, l.y, () => { blob(g, [[-66, 4], [-49, -29], [-8, -38], [40, -34], [68, -4], [61, 38], [30, 66], [-14, 71], [-52, 48]], mix(base, K.paper, 0.8)); g.globalAlpha = on * (0.55 + chord * 0.35); blob(g, [[-38, 8], [-26, -17], [3, -21], [30, -15], [41, 9], [27, 34], [-2, 41], [-29, 30]], mix(K.paper, K.light, 0.75)); }, 0, q);
    g.globalAlpha = 1;
  });
  // wainscot
  const wood = mix(K.wash, K.wash2, 0.34 + late * 0.16);
  g.fillStyle = wood; g.fillRect(r.left - 2, -41, r.right - r.left + 4, 45);
  let x = r.left - 6, i = 0; while (x < r.right) { const w = 15 + rnd(i, 21) * 9; plank(g, x + 1.6, -35, w - 3.2, 34, mix(wood, i % 3 ? K.wash : K.wash2, 0.18 + rnd(i, 22) * 0.18), i + 40, 0.5); x += w; i++; }
  plank(g, r.left - 4, -43.5, r.right - r.left + 8, 4, mix(K.wash2, K.ink, 0.12), 3, 0.4);
}

/** Roofs across the street: [x, top, width, roof kind] on a −100…100 strip. */
const HOUSES: [number, number, number, number][] = [[-108, -112, 31, 0], [-78, -128, 24, 1], [-55, -119, 34, 2], [-22, -134, 21, 0], [-2, -115, 38, 1], [35, -126, 26, 2], [60, -110, 29, 0], [88, -131, 27, 1]];
export const windowSpan = (r: Room): [number, number] => [between(r, -48, -86), between(r, 91, 112)];
export function street(g: G, r: Room, s: Stage): void {
  const [a, b] = windowSpan(r), mid = (a + b) / 2, half = (b - a) / 2, late = ease(s.progress), T = -152, B = -52, rain = 1 - ease((s.progress - 0.42) / 0.3), t = calm(s, s.time);
  const sky = mix(mix(K.cool, K.paper, 0.6), K.cool, late * 0.62), far = mix(sky, K.cool, 0.36 + late * 0.12), near = mix(sky, mix(K.cool, K.ink, 0.35), 0.62);
  const shape: P[] = [[a, B], [a - 0.6, -100], [a + 0.4, T + 7], [mid - half * 0.5, T], [mid + half * 0.55, T - 1], [b, T + 6], [b + 0.7, -98], [b - 0.3, B]];
  g.save(); g.beginPath(); shape.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.closePath(); g.clip();
  g.fillStyle = sky; g.fillRect(a - 4, T - 4, b - a + 8, B - T + 8);
  // one long cloud bank, drifting back and forth
  at(g, mid + Math.sin(t * 0.05) * 9, 0, () => blob(g, [[-104, -139], [-70, -146], [-33, -141], [-9, -147], [30, -143], [64, -148], [104, -141], [92, -131], [41, -134], [8, -129], [-46, -134], [-92, -128]], mix(sky, K.paper, 0.2 * (1 - late * 0.5))));
  const q = half / 100;
  HOUSES.forEach(([x, top, w, roof], i) => {
    const X = mid + x * q, W = w * Math.max(q, 0.85) + 1.5, c = mix(far, i % 2 ? near : sky, 0.16 + rnd(i, 31) * 0.14);
    g.fillStyle = c; g.beginPath(); g.moveTo(X, B); g.lineTo(X + 0.5, top);
    if (roof === 0) { g.lineTo(X + W * 0.46, top - 8); g.lineTo(X + W, top + 0.7); } else if (roof === 1) { g.lineTo(X + W * 0.1, top - 6); g.lineTo(X + W * 0.88, top - 5.4); g.lineTo(X + W, top); } else { g.lineTo(X + W * 0.62, top - 0.8); g.lineTo(X + W * 0.63, top - 6); g.lineTo(X + W * 0.78, top - 6.3); g.lineTo(X + W * 0.79, top); g.lineTo(X + W, top + 0.4); }
    g.lineTo(X + W + 0.4, B); g.closePath(); g.fill();
    for (let k = 0; k < 6; k++) { // windows across the street come on one by one as it gets late
      if (rnd(i * 7 + k, 33) < 0.24) continue; const when = 0.12 + rnd(i * 9 + k, 34) * 0.95, on = ease((s.progress + s.crowd * 0.08 - when) / 0.14), wx = X + W * (k % 2 ? 0.58 : 0.2) + rnd(k + i, 35) * 2, wy = top + 6 + Math.floor(k / 2) * 11.5 + rnd(i, 36) * 3;
      plank(g, wx, wy, W * (0.15 + rnd(i, 37) * 0.08), 5.4 + rnd(i + k, 38) * 2, mix(mix(c, K.cool, 0.35), K.light, on * 0.88), i * 11 + k, 0.4);
    }
  });
  // street lamps
  const glow = ease((s.progress - 0.22) / 0.22);
  [[-0.62, -121, 1], [0.34, -126, -1]].forEach(([k, y, d], i) => {
    const X = mid + k * half; stroke(g, [[X, B], [X + 0.4, y + 14], [X + 0.3, y + 1], [X + d * 3, y - 3.4], [X + d * 7.5, y - 2]], near, 1.5);
    if (glow > 0) { g.globalAlpha = glow * 0.34; at(g, X + d * 8, y + 3, () => blob(g, [[-13, 1], [-7, -10], [4, -12], [13, -3], [11, 9], [1, 14], [-10, 10]], K.light), 0, 0.8 + i * 0.14); g.globalAlpha = 1; }
    at(g, X + d * 7.6, y, () => { blob(g, [[-3.4, 1], [-1.6, -3], [1.8, -3], [3.5, 1]], near, 0.7); blob(g, [[-2.5, 1], [2.6, 1], [1.5, 5], [-1.3, 5.2]], mix(sky, K.light, 0.2 + glow * 0.8)); });
  });
  // people going home: heads and umbrellas above the café curtain
  const range = b - a + 60;
  for (let i = 0; i < 4; i++) {
    const d = i % 2 ? -1 : 1, v = i % 2 ? 4.4 : 3.2, raw = (i > 1 ? 0.56 : 0.08) * range + rnd(i, 42) * 12 + (i % 2) * 31 + t * v, X = d > 0 ? a - 30 + (raw % range) : b + 30 - (raw % range), k = 0.86 + rnd(i, 44) * 0.36, step = s.still ? 0 : Math.abs(Math.sin(t * v * 0.62 + i)) * 0.8, c = mix(near, K.ink, 0.14 + rnd(i, 45) * 0.2), open = clamp(rain * 1.5 - rnd(i, 46) * 0.4);
    at(g, X, -83 - step, () => {
      blob(g, [[-8, 14], [-7.4, 2], [-3.4, -2.8], [2.6, -3], [7.4, 1.6], [8.6, 14]], c); blob(g, i === 2 ? [[-4, -5], [-4.2, -9.6], [-1, -13], [3.4, -11.6], [4.4, -6.6], [2.6, -2.4], [-1.6, -1.8]] : [[-3.7, -7], [-2.6, -11.6], [1.4, -12.4], [4.2, -9], [4, -4.6], [0.8, -2], [-2.4, -3]], c);
      if (open > 0.02) { stroke(g, [[5.4, 14], [5, -14 + (1 - open) * 26]], c, 0.8); at(g, 4.4, -13 + (1 - open) * 26, () => blob(g, [[-15.5, 1.2], [-11.6, -5.6], [-4, -9.8], [1, -10.6], [8, -8.6], [13.4, -3.6], [15.6, 2], [10, 0.4], [5.4, 1.8], [0, 0.2], [-5.6, 1.7], [-10.4, 0]], i === 1 ? mix(K.accent, sky, 0.28) : mix(c, [K.warm, K.cool, K.wash][i % 3], 0.42), 0.8), d * 0.1, 0.12 + open * 0.88, 1.5 - open * 0.5); }
    }, 0, k * d, k);
  }
  if (rain > 0.01) { // long threads of rain, all leaning with one wind
    g.globalAlpha = rain * 0.42;
    for (let i = 0; i < 15; i++) { const L = 27 + rnd(i, 51) * 30, H = B - T + L + 10, y = T - L + ((rnd(i, 52) * H + t * (52 + rnd(i, 53) * 16)) % H), x = a + ((i + rnd(i, 54) * 0.8) / 15) * (b - a + 14); stroke(g, [[x, y], [x - L * 0.13, y + L]], mix(sky, K.paper, 0.75), 0.35 + rnd(i, 55) * 0.4); }
    g.globalAlpha = 1;
  }
  // drops on the glass: hats make them glint, and the big ones slide
  const hat = s.drums.hat, wet = 0.35 + rain * 0.65;
  for (let i = 0; i < 26; i++) {
    const big = rnd(i, 61) > 0.72, k = (big ? 1.5 : 0.7) + rnd(i, 62) * 0.7, x = a + 4 + rnd(i, 63) * (b - a - 8), H = 76, slide = big ? (rnd(i, 64) * H + t * (1.6 + rnd(i, 65) * 1.6)) % (H + 24) : rnd(i, 64) * H, y = T + 2 + slide, pick = (i + s.pulse.tanuki.count) % 3 === 0 ? 1 : 0.25;
    g.globalAlpha = wet * (0.4 + hat * 0.6 * pick);
    if (big) ribbon2(g, x, y, 13 + rnd(i, 66) * 13, mix(sky, K.paper, 0.5));
    blob(g, [[x, y - 2 * k], [x + 1.05 * k, y + 0.3 * k], [x + 0.4 * k, y + 1.5 * k], [x - 0.8 * k, y + 1.25 * k], [x - 0.95 * k, y]], mix(mix(sky, K.paper, 0.62), K.light, hat * pick));
  }
  g.globalAlpha = 1; g.restore();
}
function ribbon2(g: G, x: number, y: number, L: number, c: string): void { g.beginPath(); g.moveTo(x - 0.7, y); g.quadraticCurveTo(x - 0.9, y - L * 0.5, x + 0.3, y - L); g.quadraticCurveTo(x + 0.5, y - L * 0.4, x + 0.7, y); g.closePath(); g.fillStyle = c; g.globalAlpha *= 0.6; g.fill(); g.globalAlpha /= 0.6; }

export function windowFrame(g: G, r: Room, s: Stage): void {
  const [a, b] = windowSpan(r), mid = (a + b) / 2, half = (b - a) / 2, T = -152, wood = mix(K.wash2, K.ink, 0.36), hi = mix(wood, K.wash, 0.3);
  const n = r.wide > 0.5 ? 4 : 3;
  for (let i = 1; i < n; i++) plank(g, a + (b - a) * i / n - 1.1, T + 2, 2.3, 100, wood, i + 70, 0.35);
  plank(g, a, -127, b - a, 1.9, wood, 75, 0.35);
  // outer frame as one drawn band
  g.beginPath(); g.moveTo(a - 5, -48); g.quadraticCurveTo(a - 5.9, -100, a - 4.8, T + 6); g.bezierCurveTo(mid - half * 0.45, T - 6, mid + half * 0.4, T - 6.6, b + 5, T + 5); g.quadraticCurveTo(b + 6, -97, b + 4.8, -48); g.closePath();
  g.moveTo(a, -53); g.lineTo(b, -53); g.lineTo(b + 0.4, -98); g.lineTo(b - 0.3, T + 9.6); g.bezierCurveTo(mid + half * 0.4, T - 1.6, mid - half * 0.45, T - 1, a + 0.4, T + 10.4); g.lineTo(a - 0.4, -99); g.closePath(); g.fillStyle = wood; g.fill('evenodd');
  stroke(g, [[a - 3.2, -56], [a - 3.7, -98], [a - 3, T + 9]], hi, 0.8);
  // café curtain on a rod: gathers of different widths
  const linen = mix(K.paper, K.wash, 0.24 + s.progress * 0.16), fold = mix(linen, K.wash2, 0.36);
  [[a + 1, mid - half * 0.05], [mid + half * 0.05, b - 1]].forEach(([x0, x1], side) => {
    const ps: P[] = [], w = x1 - x0, m = 7; for (let i = m; i >= 0; i--) ps.push([x0 + w * i / m + (rnd(i, 80 + side) - 0.5) * 3, -52.5 - (i % 2 ? 1.8 : 0) - rnd(i, 82) * 1.2]);
    g.beginPath(); through(g, ps, false, 0.5); g.quadraticCurveTo(x0 - 0.7, -66, x0, -79); g.lineTo(x1, -79.4); g.quadraticCurveTo(x1 + 0.8, -66, ps[0][0], ps[0][1]); g.closePath(); g.fillStyle = linen; g.fill();
    for (let i = 0; i < 8; i++) { const x = x0 + w * (i + 0.5 + rnd(i, 84 + side) * 0.7) / 8.6, e = (rnd(i, 85) - 0.5) * 4; g.beginPath(); g.moveTo(x - 0.4, -78.6); g.quadraticCurveTo(x + e, -66, x + e + 1.5, -55); g.quadraticCurveTo(x + e - 1, -66, x + 0.6, -78.6); g.closePath(); g.fillStyle = fold; g.fill(); }
  });
  stroke(g, [[a - 1, -79.6], [mid, -79], [b + 1, -79.7]], mix(K.warm, K.ink, 0.3), 1.3);
  plank(g, a - 9, -51.5, b - a + 18, 5.4, mix(wood, K.wash2, 0.3), 77, 0.6);
}

/** Bottle outlines as [height, half width]; every silhouette is its own bottle. */
const GLASS: [number, number][][] = [
  [[0, 3.5], [12, 3.7], [15.4, 2.9], [17.4, 1.3], [22, 1.15], [23, 1.5]],
  [[0, 4.1], [6, 4.4], [11, 3.3], [16.5, 1.3], [21, 1.1], [21.7, 1.5]],
  [[0, 2.5], [15, 2.4], [19, 1.2], [25.4, 0.95], [26.2, 1.35]],
  [[0, 4.6], [3, 5.9], [8, 5.4], [11, 2.1], [14.6, 1.6], [15.6, 2.3]],
  [[0, 4.3], [10, 4.5], [11.6, 3.4], [12.4, 3.8], [14.4, 3.7]],
  [[0, 3.1], [5, 4.9], [10.4, 3.9], [13, 1.7], [18, 1.35], [19, 2]],
  [[0, 5], [9.5, 4.8], [12.4, 2.4], [16, 2], [17, 2.8]],
];
function bottle(g: G, x: number, y: number, kind: number, seed: number, tones: string[]): number {
  const pr = GLASS[kind], k = 0.88 + rnd(seed, 91) * 0.26, c = tones[Math.floor(rnd(seed, 92) * tones.length)], lean = (rnd(seed, 93) - 0.5) * 0.05, w = Math.max(...pr.map((p) => p[1])) * k;
  at(g, x + w, y, () => {
    g.beginPath(); const R: P[] = pr.map(([h, q]) => [q * (0.97 + rnd(seed, 94) * 0.08), -h]), L: P[] = pr.map(([h, q]): P => [-q, -h]).reverse(); through(g, [...R, ...L], true, 0.42); g.fillStyle = c; g.fill();
    if (rnd(seed, 95) > 0.3 && kind !== 4) { const h = pr[1][0] * 0.85 + 1, q = pr[1][1]; plank(g, -q * 0.86, -h - 1.4, q * 1.62, Math.min(6, h * 0.75), mix(K.paper, c, 0.12), seed + 9, 0.35); if (rnd(seed, 96) > 0.45) blob(g, [[-q * 0.35, -h + 1.2], [0, -h + 0.1], [q * 0.4, -h + 1.4], [0, -h + 2.6]], mix(c, K.accent, 0.4)); }
    stroke(g, [[-w * 0.62, -pr[1][0] * 0.95], [-w * 0.66, -2]], mix(c, K.paper, 0.5), 0.55);
    if (pr[pr.length - 1][0] > 18) blob(g, [[-1.2, -pr[pr.length - 1][0] - 1], [1.3, -pr[pr.length - 1][0] - 1.1], [1.5, -pr[pr.length - 1][0] + 2], [-1.5, -pr[pr.length - 1][0] + 2.1]], mix(K.wash2, K.warm, 0.4), 0.6);
  }, lean, k);
  return w * 2;
}
export function shelves(g: G, r: Room, s: Stage): void {
  const right = windowSpan(r)[0] - 12, wood = mix(K.wash2, K.ink, 0.3), dim = 0.12 * s.progress;
  const tones = [mix(K.cool, K.wash, 0.25), mix(K.cool, K.wash2, 0.5), mix(K.warm, K.wash2, 0.35), mix(K.wash2, K.ink, 0.35), mix(K.wash, K.paper, 0.2), mix(K.accent, K.wash2, 0.5), mix(K.cool, K.paper, 0.4), mix(K.warm, K.wash, 0.4)].map((c) => mix(c, K.wash2, dim));
  [[-86, 0], [-117, 7]].forEach(([y, row]) => {
    const x1 = right - row, x0 = r.left - 6; let x = x1 - 5, i = 0;
    while (x > x0) {
      const n = row * 9 + i, kind = Math.floor(rnd(n, 97) * 7.99);
      if (kind === 7) { for (let c = 0; c < 3; c++) cupBack(g, x - 6 + (c % 2) * 0.8, y - c * 4.6, 0.95 - c * 0.04, mix(K.paper, K.wash, 0.2 + c * 0.13)); x -= 13; }
      else { const w = Math.max(...GLASS[kind].map((p) => p[1])) * 2 * 1.14; bottle(g, x - w, y, kind, n, tones); x -= w + 0.7 + rnd(n, 98) * 2.6; if (rnd(n, 99) > 0.8) x -= 7; }
      i++;
    }
    plank(g, x0, y - 0.3, x1 - x0, 3.1, wood, 90 + row, 0.5);
    for (const bx of [x1 - 9, x1 - 74, x1 - 139]) if (bx > x0) { g.beginPath(); g.moveTo(bx, y + 2.6); g.quadraticCurveTo(bx + 0.6, y + 9, bx + 6.4, y + 2.6); g.closePath(); g.fillStyle = mix(wood, K.ink, 0.2); g.fill(); }
  });
}
const cupBack = (g: G, x: number, y: number, k: number, c: string) => at(g, x, y, () => blob(g, [[-4.4, -5.2], [4.6, -5.3], [4, -1.6], [2.2, 0], [-2, 0], [-3.9, -1.7]], c, 0.7), 0, k);

/** What hangs right of the window: a picture, and on wide screens a coat stand and a plant. */
export function rightWall(g: G, r: Room, s: Stage): void {
  const x = windowSpan(r)[1], wood = mix(K.wash2, K.ink, 0.36);
  at(g, x + between(r, 27, 47), between(r, -93, -104), () => { plank(g, -12, -17, 25, 32, wood, 120, 0.5); plank(g, -9.6, -14.6, 20.2, 27.2, mix(K.paper, K.light, 0.4), 121, 0.4); blob(g, [[-6, 7], [-7, 1], [-2.6, -3], [4.4, -2], [6.6, 3], [4, 8], [-2, 9]], mix(K.warm, K.paper, 0.15)); blob(g, [[-1, -2.4], [-2.6, -9], [0.8, -7], [4.4, -10.4], [3.4, -2.4]], mix(K.cool, K.wash, 0.2)); }, 0.035);
  if (r.wide < 0.2) return;
  g.globalAlpha = clamp((r.wide - 0.2) * 4);
  const X = x + 77; // coat stand with somebody's wet coat and hat
  stroke(g, [[X, 4], [X - 0.5, -50], [X + 0.4, -99]], wood, 2.6); stroke(g, [[X - 11, 5], [X - 4, -2], [X, -8], [X + 5, -2], [X + 12, 6]], wood, 2.2);
  stroke(g, [[X, -88], [X - 7, -89], [X - 10, -95]], wood, 1.8); stroke(g, [[X, -84], [X + 7, -86], [X + 11, -93]], wood, 1.8);
  blob(g, [[X - 9, -90], [X - 4, -86], [X - 1, -66], [X + 1, -34], [X - 7, -30], [X - 13, -34], [X - 21, -31], [X - 20, -58], [X - 15, -82]], mix(K.cool, K.wash2, 0.32)); stroke(g, [[X - 9.4, -85], [X - 10.6, -60], [X - 9.8, -35]], mix(K.cool, K.ink, 0.22), 0.9);
  blob(g, [[X + 1, -92], [X + 6, -95], [X + 8, -103], [X + 15, -103], [X + 17, -95], [X + 23, -91], [X + 12, -88.6]], mix(K.wash2, K.ink, 0.2)); stroke(g, [[X + 7, -95.4], [X + 12, -94], [X + 17, -95.2]], mix(K.accent, K.wash2, 0.2), 1.8);
  stroke(g, [[X + 9, -84], [X + 12, -62], [X + 10, -34]], mix(K.warm, K.wash2, 0.4), 4.6); // scarf
  g.globalAlpha = 1; void s;
}

export function lampsFront(g: G, r: Room, s: Stage): void {
  const bear = s.pulse.bear, side = bear.count % 2 ? 1 : -1, chord = clamp(s.pulse.cat.hit * 0.8 + s.pulse.cat.hold * 0.25);
  lamps(r).forEach((l, i) => {
    const on = lit(i, s), c = [mix(K.cool, K.wash, 0.12), mix(K.warm, K.wash2, 0.16), mix(K.paper, K.light, 0.35), mix(K.wash2, K.ink, 0.28)][l.kind], up = r.top - 30 - l.y, turn = s.still ? 0 : Math.sin(s.time * 0.55 + i * 0.4) * 0.008 + swing(bear.hit) * side * 0.034 * (0.8 + rnd(i, 130) * 0.5);
    at(g, l.x, r.top - 30, () => at(g, 0, -up, () => {
      const shine = mix(mix(K.wash2, K.wash, 0.5), mix(K.light, '#ffffff', chord * 0.5), on), k = l.k, dark = mix(c, K.ink, 0.28);
      stroke(g, [[0, up], [0.4, up * 0.5], [0, -18 * k]], mix(K.wash2, K.ink, 0.62), 0.9);
      at(g, 0, 0, () => {
        if (l.kind === 0) { blob(g, [[-14, 3], [0, 7.4], [14.4, 3], [0, 0]], shine); blob(g, [[-18, 3.4], [-15.4, -4.4], [-7, -11], [-2.6, -17.6], [2.8, -17.8], [6.6, -11.4], [15, -5], [18.6, 3], [9, 4.6], [-9, 4.8]], c); stroke(g, [[-13, -2.6], [-7, -8.2], [-3, -13]], mix(c, K.paper, 0.45), 1.2); }
        else if (l.kind === 1) { blob(g, [[-8, 1], [-5, 6.6], [0.4, 8.8], [6, 6.2], [8, 1]], shine); g.beginPath(); g.moveTo(-20, 3.2); g.quadraticCurveTo(-12, -7, -4.4, -17.4); g.lineTo(4.6, -17.7); g.quadraticCurveTo(11.6, -8, 20.6, 2.8); g.quadraticCurveTo(0, 6.8, -20, 3.2); g.closePath(); g.fillStyle = c; g.fill(); g.beginPath(); g.moveTo(3, -17.2); g.quadraticCurveTo(9, -7, 13.4, 4.2); g.quadraticCurveTo(17.6, 3.8, 20.6, 2.8); g.quadraticCurveTo(11.6, -8, 4.6, -17.7); g.closePath(); g.fillStyle = mix(c, K.wash2, 0.5); g.fill(); }
        else if (l.kind === 2) { blob(g, [[-10.6, -4], [-8, -13], [-2, -17], [5, -16], [10.4, -9], [10, 0], [4.6, 6.4], [-4, 6.8], [-9.6, 1.6]], mix(mix(c, K.wash2, 0.4), shine, 0.35 + on * 0.65)); stroke(g, [[-9.8, -6.6], [0, -4.2], [10, -6.8]], mix(c, K.wash2, 0.5), 0.8); stroke(g, [[-9, 1], [0, 3.2], [9.2, 0.6]], mix(c, K.wash2, 0.5), 0.8); }
        else { blob(g, [[-10, 3], [0, 8], [10.4, 3], [0, 0]], shine); blob(g, [[-15, 4.6], [-12.4, -1], [-10.6, -10], [-4, -17.6], [4.4, -17.4], [10.4, -10.4], [12.6, -1.4], [15.6, 4.2], [7.6, 3], [0, 5.2], [-7.6, 3.2]], c); }
        blob(g, [[-3, -16.4], [-2.4, -21], [2.4, -21.2], [3.1, -16.6]], dark, 0.7);
      }, 0, k);
    }), turn);
  });
}

/** The platform the band stands on. */
export const stageHalf = (r: Room) => between(r, 146, 188);
export function floor(g: G, r: Room, s: Stage): void {
  const a = mix(K.wash, K.wash2, 0.42 + s.progress * 0.16), b = mix(a, K.paper, 0.2);
  g.fillStyle = a; g.fillRect(r.left - 2, 2, r.right - r.left + 4, r.floor + 4);
  // old floor tiles, running to one vanishing point behind the band
  const vy = -120, rows = [3, 10, 20, 34, 53, 80, 118, 170, 240];
  for (let j = 0; j < rows.length - 1 && rows[j] < r.floor; j++) for (let i = -9; i < 9; i++) { if ((i + j) % 2) continue; const y0 = rows[j], y1 = rows[j + 1], u = (n: number, y: number) => n * 26 * (y - vy) / 123, o = rnd(i * 13 + j, 140) * 0.9; if (u(i + 1, y1) < r.left || u(i, y1) > r.right) continue; g.beginPath(); g.moveTo(u(i, y0) + o, y0); g.lineTo(u(i + 1, y0) - 0.4, y0 + 0.3); g.lineTo(u(i + 1, y1) - o, y1); g.lineTo(u(i, y1) + 0.5, y1 - 0.4); g.closePath(); g.fillStyle = mix(a, b, 0.55 + rnd(i * 5 + j, 141) * 0.45); g.fill(); }
}
export function platform(g: G, r: Room, s: Stage): void {
  const H = stageHalf(r), top = mix(mix(K.wash, K.warm, 0.24), K.wash2, 0.12 + s.progress * 0.1), face = mix(K.wash2, K.ink, 0.2);
  fillIn(g, r, [[-H - 5, 24], [-H * 0.4, 31], [H * 0.3, 32], [H + 9, 25], [H + 2, 17], [-H, 17]], dots(g, mix(K.wash2, K.ink, 0.45), 4, 1.15), 0.7);
  g.beginPath(); g.moveTo(-H - 1, 11); g.lineTo(H + 1, 11); g.lineTo(H + 0.2, 25); g.quadraticCurveTo(0, 26.6, -H + 0.3, 25.2); g.closePath(); g.fillStyle = face; g.fill();
  for (let i = 0, x = -H; x < H; i++) { const w = 21 + rnd(i, 150) * 19; if (x + w < H) stroke(g, [[x + w, 14], [x + w + (rnd(i, 151) - 0.5), 24.6]], mix(face, K.ink, 0.35), 0.7); x += w; }
  g.beginPath(); g.moveTo(-H + 15, -15); g.quadraticCurveTo(0, -16, H - 14, -15); g.lineTo(H + 1.4, 12.4); g.quadraticCurveTo(0, 13.6, -H - 1.2, 12.6); g.closePath(); g.fillStyle = top; g.fill();
  // boards run toward us
  for (let i = 0; i <= 15; i++) { const k = -1 + (i + 0.3 + rnd(i, 152) * 0.4) / 8; stroke(g, [[k * (H - 14), -14.6], [k * H, 12]], mix(top, K.wash2, 0.55), 0.5 + rnd(i, 153) * 0.35); }
  stroke(g, [[-H - 0.6, 12.9], [0, 13.9], [H + 0.8, 12.7]], mix(top, K.paper, 0.55), 1.3);
  rug(g, r, s);
}
function rug(g: G, r: Room, s: Stage): void {
  const a = between(r, -58, -72), b = between(r, 74, 88), red = mix(K.accent, K.wash2, 0.16 + s.progress * 0.06), pale = mix(K.paper, K.accent, 0.16), w = b - a;
  const X = (k: number, y: number) => a + w * k + (k - 0.5) * (y + 9) * 0.62;
  for (const [k, d] of [[0, -1], [1, 1]] as const) for (let i = 0; i < 9; i++) { const y = -7.4 + i * 1.95; stroke(g, [[X(k, y), y], [X(k, y) + d * (3 + rnd(i, 160 + d) * 2.4), y + (rnd(i, 162) - 0.4) * 2]], pale, 0.7); }
  const edge = (i: number, y: number, amp = 0.5): P[] => { const ps: P[] = []; for (let n = 0; n <= 8; n++) ps.push([X(i + (1 - 2 * i) * n / 8, y), y + (rnd(n + i * 9, 163) - 0.5) * amp]); return ps; };
  blob(g, edge(0, -8).concat(edge(1, 9.6)).map(([x, y]) => [x + 1.6, y + 1]), mix(K.warm, K.wash2, 0.25), 0.5); // printed a hair off register
  blob(g, edge(0, -8.4).concat(edge(1, 9)), red, 0.5);
  stroke(g, [[X(0.045, -6), -6], [X(0.5, -6.3), -6.3], [X(0.955, -6), -6], [X(0.96, 6.4), 6.4], [X(0.5, 6.8), 6.8], [X(0.04, 6.4), 6.4], [X(0.045, -6), -6]], pale, 0.9, 0.1);
  for (let i = 0; i < 7; i++) { const k = 0.13 + i * 0.123, y = 0.2 + (rnd(i, 165) - 0.5), q = 0.8 + rnd(i, 166) * 0.45, x = X(k, y); blob(g, [[x - 5.4 * q, y], [x, y - 3.4 * q], [x + 5.8 * q, y + 0.3], [x + 0.4, y + 3.7 * q]], i % 2 ? mix(K.warm, red, 0.3) : mix(K.cool, red, 0.25), 0.35); }
  blob(g, [[X(0.36, 3), 3], [X(0.45, 1), 0.6], [X(0.57, 2), 2.2], [X(0.55, 6), 5.7], [X(0.42, 6), 6]], mix(red, K.paper, 0.2)); // worn by years of feet
}
