/** The shell and the town that climbs it. The still parts are printed once to an offscreen sheet; windows, smoke, sails and people are drawn live. */
import { INKS, blob, clamp, dots, ease, lerp, rnd, stroke, through, type P } from './ink';
import type { Stage } from './stage';
import { alpha, cut, lump, mix, ribbon, type G } from './isekai-kit';

const K = INKS.isekai;
export const SHELL = { base: '#4C897F', mid: '#649E92', high: '#7FB1A3', top: '#9AC3B3', deep: '#386C66', road: '#EBDFC0', roadEdge: '#C9B48A' };
const WALLS = ['#F6EBD0', '#EFDDB9', '#F9F2DF', '#E9D3B0', '#F2E1C6'];
const ROOFS = [K.warm, '#C9633F', '#E08B62', '#BE5B3F', '#E59E70'];
const DARK = '#33464A';

/* ---- the spiral: u counts turns inward from the lip beside the neck ---- */
const R = 0.445, KX = 1.13, KY = 0.86, Q = 0.6, START = 0.62;
export const spiral = (u: number, inset = 0): P => {
  const k = Math.pow(Q, u), r = R * (k - inset), a = START + u * Math.PI * 2;
  return [Math.cos(a) * r * KX - 0.1 * R * (1 - k), Math.sin(a) * r * KY - 0.56 * R * KY * (1 - k)];
};
const run = (a: number, b: number, n: number, inset = 0): P[] => Array.from({ length: n + 1 }, (_, i) => spiral(lerp(a, b, i / n), inset));

/** The mill stands at the very end of the road. */
export const MILL: P = [-0.1 * R + 0.006, -0.56 * R * KY + 0.03];
interface Win { x: number; y: number; w: number; h: number; /** covered by a nearer house */ hid?: boolean }
interface House { x: number; y: number; w: number; h: number; lean: number; kind: number; u: number; id: number; flip: number; wins: Win[]; chimney: P | null; steep: number }
function plan(): House[] {
  const out: House[] = []; let u = 0.3, id = 0;
  while (u < 2.5) {
    const k = Math.pow(Q, u), size = 0.126 * Math.pow(k, 0.62) * (0.78 + 0.5 * rnd(id, 1));
    const [x, y] = spiral(u, 0.012), [x2, y2] = spiral(u + 0.01);
    if (Math.abs(x - MILL[0]) < 0.082 && y < MILL[1]) { u += 0.02; continue; } // the mill keeps its own piece of sky
    const steep = Math.abs(y2 - y) / (Math.hypot(x2 - x, y2 - y) || 1), kind = [3, 2, 4, 1, 3, 0, 2, 1, 3, 2, 1, 4, 2, 0, 3, 1, 2, 3, 0, 1][id % 20];
    const w = size * [0.66, 0.8, 0.72, 1.02, 0.5][kind], h = size * [0.8, 0.62, 0.7, 0.58, 1.18][kind] * lerp(1, 0.86, steep);
    const flip = rnd(id, 3) > 0.5 ? 1 : -1, lean = (rnd(id, 4) - 0.5) * 0.16;
    const hs: House = { x, y: y + size * 0.03, w, h, lean, kind, u, id, flip, wins: [], chimney: null, steep };
    const at = (px: number, py: number): P => [hs.x + px * w + (-py) * h * lean, hs.y + py * h];
    const ww = Math.min(w * 0.3, size * 0.2), wh = ww * (1.15 + 0.4 * rnd(id, 5));
    const spots: P[] = kind === 3 ? [[-0.27, -0.62], [0.24, -0.58]] : kind === 4 ? [[0.02, -0.8], [-0.02, -0.42]] : kind === 1 ? [[-0.2 * flip, -0.56]] : [[0.03 * flip, -0.68], ...(rnd(id, 6) > 0.6 ? [[-0.24 * flip, -0.3] as P] : [])];
    for (const [px, py] of spots) { const [wx, wy] = at(px, py); hs.wins.push({ x: wx, y: wy, w: ww, h: wh }); }
    if (id % 3 === 1 && kind !== 4) hs.chimney = at(0.3 * flip, -1 - 0.5 * (kind === 0 ? 1.3 : kind === 1 ? 1.35 : 1.05));
    out.push(hs); id++;
    u += (w * (1.1 + 0.5 * rnd(id, 9)) + 0.008) / (Math.PI * 2 * R * k * 0.98) * lerp(1, 1.12, steep);
  }
  return out;
}
export const HOUSES = plan();
const ORDER = [...HOUSES].sort((a, b) => a.y - b.y);
const covered = (h: House, x: number, y: number) => ORDER.some((o, n) => n > ORDER.indexOf(h) && Math.abs(x - o.x) < o.w * 0.56 && y < o.y && y > o.y - o.h * 1.45);
for (const h of HOUSES) for (const w of h.wins) w.hid = covered(h, w.x, w.y);
const MILL_H = 0.185;

function drawHouse(g: G, h: House): void {
  const { x, y, w, h: ht, id, kind, flip } = h, lean = ht * h.lean;
  const wall = WALLS[Math.floor(rnd(id, 7) * WALLS.length)], roof = ROOFS[Math.floor(rnd(id, 8) * ROOFS.length)];
  const at = (px: number, py: number): P => [x + px * w * flip + -py * lean, y + py * ht];
  if (h.steep > 0.55) { // a plank balcony and its brace where the road is too steep to stand on
    cut(g, [[x - w * 0.62, y], [x + w * 0.62, y - ht * 0.02], [x + w * 0.58, y + ht * 0.1], [x - w * 0.6, y + ht * 0.1]], '#A98458');
    const side = x < -0.04 ? 1 : -1;
    cut(g, [[x + side * w * 0.42, y + ht * 0.08], [x + side * w * 0.56, y + ht * 0.08], [x + side * w * 0.1 + side * w * 0.3, y + ht * 0.44], [x + side * w * 0.3, y + ht * 0.42]], '#8D6C48');
  }
  cut(g, [at(-0.44, 0.06), at(-0.47, -1), at(0.47, -1.02), at(0.42, 0.06)], wall);
  cut(g, [at(0.24, 0.06), at(0.27, -1), at(0.47, -1.02), at(0.42, 0.06)], mix(wall, '#B99B76', 0.38));
  if (h.chimney) { const [cx, cy] = h.chimney, c = w * 0.085; cut(g, [[cx - c, cy], [cx + c, cy - c * 0.2], [cx + c * 1.1, cy + ht * 0.6], [cx - c, cy + ht * 0.6]], '#9A6A52'); cut(g, [[cx - c * 1.5, cy], [cx + c * 1.5, cy - c * 0.3], [cx + c * 1.4, cy + c * 0.9], [cx - c * 1.5, cy + c]], '#7C5445'); }
  g.fillStyle = roof; g.beginPath();
  if (kind === 0) { // bent witch-hat gable
    const a = at(-0.64, -0.93), b = at(0.34, -1.74), c = at(0.66, -0.95);
    g.moveTo(...a); g.quadraticCurveTo(...at(-0.12, -1.42), ...b); g.quadraticCurveTo(...at(0.4, -1.3), ...c); g.quadraticCurveTo(...at(0, -0.86), ...a);
  } else if (kind === 1) { // one long slope
    g.moveTo(...at(-0.66, -0.8)); g.lineTo(...at(0.36, -1.62)); g.lineTo(...at(0.62, -1.5)); g.lineTo(...at(0.58, -0.98)); g.quadraticCurveTo(...at(0, -0.92), ...at(-0.66, -0.8));
  } else if (kind === 2) { // sagging bell
    g.moveTo(...at(-0.62, -0.92)); g.bezierCurveTo(...at(-0.52, -1.5), ...at(-0.24, -1.42), ...at(-0.02, -1.95)); g.bezierCurveTo(...at(0.16, -1.4), ...at(0.52, -1.56), ...at(0.64, -0.96)); g.quadraticCurveTo(...at(0.02, -0.84), ...at(-0.62, -0.92));
  } else if (kind === 3) { // broad twin ridge
    g.moveTo(...at(-0.6, -0.92)); g.lineTo(...at(-0.4, -1.66)); g.lineTo(...at(0.02, -1.5)); g.lineTo(...at(0.36, -1.78)); g.lineTo(...at(0.6, -0.96)); g.quadraticCurveTo(...at(0, -0.88), ...at(-0.6, -0.92));
  } else { // tower cap
    g.moveTo(...at(-0.72, -0.96)); g.quadraticCurveTo(...at(-0.3, -1.34), ...at(0.02, -1.42)); g.quadraticCurveTo(...at(0.34, -1.36), ...at(0.74, -0.98)); g.closePath();
  }
  g.fill();
  if (h.w > 0.045) { g.beginPath(); g.moveTo(...at(-0.42, -1.08)); g.quadraticCurveTo(...at(-0.05, -1.02), ...at(0.3, -1.1)); g.strokeStyle = mix(roof, '#7A3324', 0.45); g.lineWidth = w * 0.045; g.lineCap = 'round'; g.stroke(); }
  if (kind !== 4 && h.w > 0.04) { const d = kind === 1 ? 0.12 : kind === 3 ? 0 : 0.14; cut(g, [at(d - 0.1, 0.05), at(d - 0.1, -0.34), at(d, -0.44), at(d + 0.12, -0.33), at(d + 0.12, 0.05)], '#6E4C3C'); }
  for (const q of h.wins) pane(g, q, DARK);
}
const pane = (g: G, q: Win, fill: string, grow = 1) => {
  const a = q.w * 0.5 * grow, b = q.h * 0.5 * grow;
  g.beginPath(); g.moveTo(q.x - a, q.y + b); g.lineTo(q.x - a * 0.96, q.y - b * 0.35); g.quadraticCurveTo(q.x - a * 0.4, q.y - b * 1.15, q.x + a * 0.15, q.y - b); g.quadraticCurveTo(q.x + a, q.y - b * 0.8, q.x + a, q.y - b * 0.25); g.lineTo(q.x + a * 0.94, q.y + b); g.closePath(); g.fillStyle = fill; g.fill();
};
function tree(g: G, x: number, y: number, s: number, i: number): void {
  cut(g, [[x - s * 0.05, y], [x - s * 0.02, y - s * 0.5], [x + s * 0.04, y - s * 0.5], [x + s * 0.07, y]], '#6E563F');
  const c = ['#8FA262', '#6F8B57', '#A9B676'][i % 3];
  if (i % 2) blob(g, [[x - s * 0.24, y - s * 0.32], [x - s * 0.2, y - s * 0.72], [x + s * 0.03, y - s * 1.12], [x + s * 0.22, y - s * 0.66], [x + s * 0.2, y - s * 0.3]], c);
  else blob(g, [[x - s * 0.36, y - s * 0.45], [x - s * 0.26, y - s * 0.85], [x + s * 0.08, y - s * 0.98], [x + s * 0.4, y - s * 0.7], [x + s * 0.28, y - s * 0.38], [x - s * 0.04, y - s * 0.3]], c);
}
function stairs(g: G, a: P, b: P, w: number, n: number): void {
  const pts: P[] = [], back: P[] = [];
  for (let i = 0; i <= n; i++) { const x = lerp(a[0], b[0], i / n), y = lerp(a[1], b[1], i / n), y2 = lerp(a[1], b[1], Math.min(1, (i + 1) / n)); pts.push([x, y], [x, y2]); back.unshift([x + w * 0.18, y + w]); }
  cut(g, [...pts, ...back], SHELL.road); stroke(g, [[a[0], a[1] + w], [b[0], b[1] + w]], SHELL.roadEdge, w * 0.18);
}
/** stairs and bridges join one turn of the road to the next */
const STAIRS: [number, number][] = [[0.36, 1.3], [1.22, 2.14], [0.93, 1.9]];

function paint(g: G, px: number): void {
  // body whorl and the three smaller ones; the lip side is hidden by moss and neck
  const tone = [SHELL.base, SHELL.mid, SHELL.high, SHELL.top, SHELL.top];
  for (let n = 0; n < 5; n++) {
    const ring = run(n, n + (n ? 1 : 0.9), 40);
    if (n === 0) ring.push([0.365, 0.04], [0.395, 0.13], [0.41, 0.2]); // the flared lip the neck comes out of
    g.beginPath(); through(g, ring, true, 1); g.fillStyle = tone[n]; g.fill();
    g.save(); g.clip();
    // a pale stripe rides the middle of the whorl, and growth lines cross it
    if (n < 3) {
      ribbon(g, Array.from({ length: 34 }, (_, i) => { const u = n + 0.02 + (i / 33) * 0.98, a = spiral(u), b = spiral(u + 1); return [lerp(a[0], b[0], 0.52), lerp(a[1], b[1], 0.52)] as P; }), (t) => 0.034 * Math.pow(Q, n + t) * (1 + 0.25 * Math.sin(t * 23)), mix(tone[n], '#DDE6CF', 0.34));
      for (let i = 0; i < 17; i++) { const u = n + 0.08 + (i + rnd(i, 21 + n) * 0.5) * 0.054, a = spiral(u + 0.012), b = spiral(u + 0.985), f = 0.2 + 0.25 * rnd(i, 31 + n), c = 0.5 + 0.4 * rnd(i, 41 + n); stroke(g, [[lerp(a[0], b[0], f), lerp(a[1], b[1], f)], [lerp(a[0], b[0], (f + c) / 2) + 0.004, lerp(a[1], b[1], (f + c) / 2)], [lerp(a[0], b[0], c), lerp(a[1], b[1], c)]], mix(tone[n], SHELL.deep, 0.42), 0.0028); }
    }
    if (n === 0) { // the one halftone shadow of the snail: under its belly
      g.beginPath(); through(g, [[-0.5, 0.02], [-0.36, 0.14], [-0.14, 0.2], [0.1, 0.19], [0.4, 0.1], [0.5, 0.5], [-0.5, 0.5]], true, 1);
      g.save(); g.scale(1 / px, 1 / px); g.fillStyle = dots(g, SHELL.deep, 5.5, 1.7); g.fill(); g.restore();
    }
    g.restore();
    const road = run(n, n + 1.02, 44, -0.002);
    ribbon(g, road.map(([x, y]) => [x, y + 0.006 * Math.pow(Q, n)] as P), (t) => 0.026 * Math.pow(Q, (n + t) * 0.7), SHELL.roadEdge);
    ribbon(g, road, (t) => 0.02 * Math.pow(Q, (n + t) * 0.7), SHELL.road);
  }
  for (const [a, b] of STAIRS) { const p = spiral(a, 0.02), q = spiral(b, -0.01); stairs(g, p, q, 0.014, 9); }
  ORDER.forEach((h, i) => {
    if (i % 4 === 2) { const [tx, ty] = spiral(h.u + 0.022 / Math.pow(Q, h.u) * 0.5, -0.01); tree(g, tx, ty + 0.004, h.w * (0.7 + 0.45 * rnd(i, 12)), i); }
    drawHouse(g, h);
  });
  // the mill at the very top of the road
  const [mx, my] = MILL, m = MILL_H;
  cut(g, [[mx - m * 0.24, my + 0.01], [mx - m * 0.15, my - m * 0.86], [mx + m * 0.16, my - m * 0.88], [mx + m * 0.27, my + 0.012]], WALLS[0]);
  cut(g, [[mx + m * 0.08, my + 0.01], [mx + m * 0.07, my - m * 0.87], [mx + m * 0.16, my - m * 0.88], [mx + m * 0.27, my + 0.012]], '#DCC59E');
  g.beginPath(); g.moveTo(mx - m * 0.23, my - m * 0.82); g.quadraticCurveTo(mx - m * 0.12, my - m * 1.24, mx + m * 0.05, my - m * 1.3); g.quadraticCurveTo(mx + m * 0.22, my - m * 1.14, mx + m * 0.24, my - m * 0.84); g.closePath(); g.fillStyle = K.warm; g.fill();
  cut(g, [[mx - m * 0.07, my + 0.01], [mx - m * 0.06, my - m * 0.24], [mx, my - m * 0.31], [mx + m * 0.07, my - m * 0.23], [mx + m * 0.08, my + 0.01]], '#6E4C3C');
}

const sheets = new Map<number, HTMLCanvasElement>();
const BOX = { x: -0.56, y: -0.56, w: 1.12, h: 1.08 };
/** Print (or reuse) the still town at a resolution at or just above what is needed. */
export function drawShell(g: G, pxPerUnit: number): void {
  const step = Math.ceil(Math.log(Math.max(120, pxPerUnit)) / Math.log(1.18)), px = Math.round(Math.pow(1.18, step));
  let c = sheets.get(step);
  if (!c) {
    if (sheets.size > 3) sheets.delete(sheets.keys().next().value!);
    c = document.createElement('canvas'); c.width = Math.ceil(BOX.w * px); c.height = Math.ceil(BOX.h * px);
    const k = c.getContext('2d')!; k.scale(px, px); k.translate(-BOX.x, -BOX.y); paint(k, px / 2); sheets.set(step, c);
  }
  g.drawImage(c, BOX.x, BOX.y, BOX.w, BOX.h);
}

/** Everything in the town that answers the music, before the evening tint. */
export function drawTownLife(g: G, s: Stage, wind: number): void {
  const t = s.still ? 0 : s.time;
  // laundry between neighbours
  [4, 9, 15, 20].forEach((n, j) => {
    const a = HOUSES[n], b = HOUSES[n + 1]; if (!a || !b || Math.hypot(a.x - b.x, a.y - b.y) > 0.14) return;
    const p: P = [a.x, a.y - a.h * 0.86], q: P = [b.x, b.y - b.h * 0.84], len = Math.hypot(q[0] - p[0], q[1] - p[1]), sag = len * 0.2;
    stroke(g, [p, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 + sag], q], '#6A5A4C', 0.0022);
    for (let i = 0; i < 3; i++) {
      const f = 0.26 + i * 0.24, x = lerp(p[0], q[0], f), y = lerp(p[1], q[1], f) + sag * 4 * f * (1 - f), w = len * (0.15 + 0.05 * rnd(i, 50 + j)), d = len * (0.17 + 0.12 * rnd(i, 60 + j));
      const sw = (Math.sin(t * 0.9 + i + j * 2) * 0.12 + (s.still ? 0 : s.drums.hat * 0.35)) * d;
      cut(g, [[x - w / 2, y], [x + w / 2, y + 0.001], [x + w * 0.46 - sw, y + d], [x - w * 0.5 - sw, y + d * 0.94]], [K.light, '#C6D6D3', '#EBB08C'][(i + j) % 3]);
    }
  });
  // smoke answers chords: two sets of chimneys take turns
  const cat = s.pulse.cat, vents = HOUSES.filter((h) => h.chimney);
  vents.forEach((h, i) => {
    if (s.on.cat < 0.5) return;
    const mine = i % 2 === cat.count % 2, age = s.still ? 0.35 : 1 - cat.hit, a = cat.hit * (mine ? 1 : 0.28); if (a < 0.02) return;
    const [x, y] = h.chimney!, k = h.w * (0.3 + 0.24 * age);
    for (let j = 0; j < 3; j++) { const yy = y - h.w * (0.18 + (0.5 + age * 0.95) * (j * 0.62 + 0.16)), xx = x - h.w * (0.12 + 0.3 * j * age + 0.12 * j); blob(g, lump(xx, yy, k * (0.52 + 0.2 * j), k * (0.42 + 0.16 * j), (n) => rnd(n + j * 9, 70 + i)), alpha('#FBF6E6', Math.min(0.92, a * 1.5) * (1 - j * 0.16)), 0.65); }
  });
  // sails
  const [mx, my] = MILL, hx = mx - 0.004, hy = my - MILL_H * 0.86, r = 0.112;
  for (let i = 0; i < 4; i++) {
    const a = wind + i * Math.PI / 2 + (i % 2) * 0.05, c = Math.cos(a), d = Math.sin(a), at = (l: number, o: number): P => [hx + c * l * r - d * o * r, hy + d * l * r + c * o * r];
    cut(g, [at(0.2, 0.03), at(0.24, 0.3), at(1, 0.36 - i * 0.02), at(0.97, 0.02)], i % 2 ? '#FBF3DC' : '#F3E3BF');
    stroke(g, [at(0, 0), at(1.02, 0)], '#6E4C3C', 0.0052); stroke(g, [at(0.5, 0.02), at(0.5, 0.3)], '#C2A47C', 0.0024); stroke(g, [at(0.76, 0.02), at(0.76, 0.32)], '#C2A47C', 0.0024);
  }
  blob(g, lump(hx, hy, 0.0105, 0.01, (i) => rnd(i, 80), 6), '#6E4C3C');
}

/** People who came out to listen. */
export function drawFolk(g: G, s: Stage, beat: number): void {
  const COAT = ['#5D7391', '#D9774F', '#8A6A9A', '#C8973F', '#3F6E6A'], FACE = ['#E9C9A2', '#C99B73', '#F1DCBB', '#9FB58B', '#B8A9B9'];
  HOUSES.forEach((h, i) => {
    const here = ease((s.crowd * 1.08 - rnd(i, 90) * 0.98) / 0.1); if (here <= 0.01 || i % 5 === 4 || (i % 3 && h.wins[0].hid)) return;
    const z = h.w * (0.3 + 0.1 * rnd(i, 91)), out = i % 3 === 0, w = h.wins[0];
    const hop = s.still ? 0 : Math.abs(Math.sin((beat + rnd(i, 92) * 0.3) * Math.PI)) * (s.beat === null ? 0 : 0.12) * z + s.drums.snare * z * 0.12;
    const x = out ? h.x + h.flip * h.w * 0.52 : w.x, y = (out ? h.y + h.w * 0.04 : w.y + w.h * 0.52) - hop;
    const full = z * here * (out ? 1.35 : 1), coat = COAT[Math.floor(rnd(i, 93) * 5)], face = FACE[Math.floor(rnd(i, 94) * 5)];
    const wave = (s.still || s.beat === null ? 0.35 : 0.5 + 0.5 * Math.sin((beat + rnd(i, 95)) * Math.PI)) * 0.9 - 0.2, side = rnd(i, 96) > 0.5 ? 1 : -1;
    blob(g, [[x - full * 0.34, y], [x - full * 0.26, y - full * 0.44], [x, y - full * 0.58], [x + full * 0.27, y - full * 0.42], [x + full * 0.36, y]], coat);
    if (i % 2) stroke(g, [[x + side * full * 0.22, y - full * 0.38], [x + side * full * 0.5, y - full * 0.62], [x + side * full * (0.52 + 0.2 * wave), y - full * (0.98 + 0.1 * wave)]], coat, full * 0.15);
    blob(g, lump(x, y - full * 0.78, full * 0.25, full * 0.27, (n) => rnd(n + i, 97), 6), face);
    const hat = i % 4;
    if (hat === 1) cut(g, [[x - full * 0.32, y - full * 0.88], [x + full * 0.04, y - full * 1.42], [x + full * 0.32, y - full * 0.92]], ROOFS[i % 5]);
    else if (hat === 2) { cut(g, [[x - full * 0.24, y - full * 0.9], [x - full * 0.26, y - full * 1.26], [x - full * 0.02, y - full * 1.0]], face); cut(g, [[x + full * 0.24, y - full * 0.9], [x + full * 0.27, y - full * 1.24], [x + full * 0.02, y - full * 1.0]], face); }
    else blob(g, [[x - full * 0.28, y - full * 0.78], [x - full * 0.18, y - full * 1.08], [x + full * 0.14, y - full * 1.1], [x + full * 0.28, y - full * 0.82], [x, y - full * 0.94]], DARK);
  });
}

/** Windows as a keyboard: the road is the scale, low doors at the start, high ones near the mill. Drawn after the evening tint so they keep their light. */
export function drawWindows(g: G, s: Stage, evening: number): void {
  const n = HOUSES.length;
  HOUSES.forEach((h, i) => {
    const pos = i / (n - 1);
    let v = 0, frog = 0;
    for (const who of ['heron', 'frog'] as const) {
      const p = s.pulse[who]; if (s.on[who] < 0.5) continue;
      const d = (pos - clamp(p.pitch)) * (n - 1), e = Math.exp(-d * d / 0.9) * Math.max(p.hit, p.hold * 0.85); if (e > v) { v = e; frog = who === 'frog' ? 1 : 0; }
    }
    const calm = Math.max(evening * (rnd(i, 98) < 0.72 ? 0.85 : 0.1), ease((s.bow * 1.18 - pos) / 0.12));
    if (v > 0.03) {
      const cx = h.x, cy = h.y - h.h * 0.62, z = Math.max(h.w, h.h) * (0.8 + 0.16 * v) * (h.w < 0.045 ? 1.2 : 1);
      blob(g, lump(cx, cy, z, z * 0.94, (k) => rnd(k + i, 99), 9, 0.3), alpha(frog ? '#F9B27C' : '#FFD98A', 0.4 * v * (1 - 0.45 * evening)), 0.55);
const ray = clamp((v - 0.4) / 0.5) * (1 - s.bow); // short wedges, like light through a door just opened
      if (ray > 0) for (let k = 0; k < 5; k++) { const a = -Math.PI * (0.14 + k * 0.18) + (rnd(k, i) - 0.5) * 0.14, r0 = z * 1.02, r1 = z * (1.1 + 0.3 * ray * (0.6 + 0.6 * rnd(k, i + 3))), c = Math.cos(a), d = Math.sin(a), o = z * 0.075; cut(g, [[cx + c * r0 - d * o * 0.4, cy + d * r0 + c * o * 0.4], [cx + c * r1 - d * o, cy + d * r1 + c * o], [cx + c * r1 + d * o, cy + d * r1 - c * o], [cx + c * r0 + d * o * 0.4, cy + d * r0 - c * o * 0.4]], alpha(frog ? '#EE9560' : '#F2B842', ray)); }
    }
    const lit = Math.max(v, calm); if (lit < 0.03) return;
    for (const w of h.wins) if (!w.hid) pane(g, w, alpha(mix('#8A5A3A', v > calm && frog ? '#FFB169' : '#FFD25E', lit * 1.25), clamp(lit * 3)), 1 + 0.34 * v);
  });
}
