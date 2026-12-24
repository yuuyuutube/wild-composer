/** The world the snail crosses: sky, moons, drifting islands, mesas, winding rivers, giant plants. x runs in picture units; every layer is an endless row of numbered cells, so nothing ever loops or jumps. */
import { blob, clamp, dots, ease, lerp, rnd, stroke, through, type P } from './ink';
import type { Stage } from './stage';
import { alpha, along, cut, leaf, lump, mix, ribbon, type G } from './isekai-kit';

/** l..r and t..b are the canvas edges in picture units. */
export interface View { l: number; r: number; t: number; b: number; px: number }

function cells(v: View, offset: number, width: number, margin: number, draw: (i: number, x: number) => void): void {
  const a = Math.floor((v.l + offset - margin) / width), b = Math.ceil((v.r + offset + margin) / width);
  for (let i = a; i <= b; i++) draw(i, i * width - offset);
}
const HORIZON = 0.635;

export function drawSky(g: G, v: View, s: Stage, scroll: number, headX: number): void {
  const p = s.progress, t = s.still ? 0 : s.time;
  const high = along([[0, '#DCE5DD'], [0.35, '#CFE0DB'], [0.62, '#DCE1CC'], [0.8, '#E6D6B0'], [0.91, '#CFC9C8'], [1, '#8E9CB8']], p);
  const low = along([[0, '#F6E6CF'], [0.35, '#F1EBD9'], [0.62, '#F6E6BE'], [0.8, '#FAD9A0'], [0.91, '#F6C9A2'], [1, '#DDB9AE']], p);
  const w = g.createLinearGradient(0, 0, 0, HORIZON); w.addColorStop(0, high); w.addColorStop(1, low);
  g.fillStyle = w; g.fillRect(v.l, v.t, v.r - v.l, v.b - v.t);
  const night = ease((p - 0.8) / 0.2);
  if (night > 0) for (let i = 0; i < 46; i++) {
    const on = ease(night * 1.7 - rnd(i, 300)); if (on <= 0) continue;
    const x = lerp(v.l, v.r, rnd(i, 301)), y = lerp(v.t, 0.5, Math.pow(rnd(i, 302), 1.3)), z = (0.0022 + 0.0042 * Math.pow(rnd(i, 303), 3)) * (1 + 0.16 * Math.sin(t * (0.5 + rnd(i, 304)) + i));
    if (i % 6 === 0) cut(g, [[x, y - z * 2.6], [x + z * 0.6, y - z * 0.6], [x + z * 2.3, y], [x + z * 0.6, y + z * 0.6], [x, y + z * 2.5], [x - z * 0.6, y + z * 0.6], [x - z * 2.2, y], [x - z * 0.6, y - z * 0.6]], alpha('#FFF7DC', on));
    else blob(g, lump(x, y, z, z, (k) => rnd(k + i, 305), 5), alpha('#FFF7DC', on * 0.9));
  }
  // clouds: long torn strips
  const cloud = along([[0, '#FBF5E6'], [0.35, '#F8F4E6'], [0.8, '#FBDDB0'], [1, '#A9A9BC']], p);
  cells(v, scroll * 0.05 + t * 0.0016, 0.74, 0.5, (i, x0) => {
    const x = x0 + rnd(i, 320) * 0.36, y = 0.1 + rnd(i, 321) * 0.36, w2 = 0.13 + rnd(i, 322) * 0.2, h = w2 * (0.13 + 0.07 * rnd(i, 323));
    blob(g, [[x - w2, y + h * 0.4], [x - w2 * 0.62, y - h * 0.3], [x - w2 * 0.28, y - h * 0.25], [x - w2 * 0.02, y - h * 1.2], [x + w2 * 0.36, y - h * 0.7], [x + w2 * 0.6, y - h * 0.2], [x + w2, y + h * 0.25], [x + w2 * 0.4, y + h * 0.62], [x - w2 * 0.3, y + h * 0.5]], alpha(cloud, 0.85));
  });
  // two moons, printed a little out of register (the picture's only misprint)
  const glow = mix('#F9F0D3', '#FFFDF2', night), shade = along([[0, '#E3D3B4'], [0.8, '#EDB27C'], [1, '#C9B5AE']], p);
  const mx = headX - 0.03, my = 0.2, r = 0.2;
  const big = lump(mx, my, r, r * 0.97, (i) => 0.5 + 0.09 * (rnd(i, 310) - 0.5), 12);
  blob(g, big.map(([x, y]) => [x + 0.013, y + 0.01] as P), alpha(shade, 0.8), 0.5); blob(g, big, glow, 0.5);
  g.save(); g.beginPath(); through(g, big, true, 0.5); g.clip();
  g.beginPath(); through(g, [[mx - r * 1.2, my + r * 0.35], [mx - r * 0.2, my + r * 0.62], [mx + r * 0.5, my + r * 0.2], [mx + r * 0.82, my - r * 0.6], [mx + r * 1.4, my - r * 0.4], [mx + r, my + r * 1.3], [mx - r, my + r * 1.3]], true, 1);
  g.scale(1 / v.px, 1 / v.px); g.fillStyle = dots(g, along([[0, '#DCC79F'], [1, '#CDAF92']], p), 5, 1.35); g.fill(); g.restore();
  for (const [a, b, z] of [[-0.45, -0.3, 0.17], [0.1, -0.52, 0.09], [-0.2, 0.25, 0.11]]) blob(g, lump(mx + a * r, my + b * r, z * r, z * r * 0.74, (i) => rnd(i, 311 + Math.round(z * 100)), 7), alpha(shade, 0.55));
  const nx = headX - 0.33, ny = 0.075; blob(g, lump(nx, ny, 0.043, 0.041, (i) => 0.5 + 0.22 * (rnd(i, 312) - 0.5), 9), along([[0, '#EBC9A8'], [0.8, '#E99D70'], [1, '#E6B59B']], p), 0.55);
  // floating islands, each with its own trees and a thread of water
  cells(v, scroll * 0.09 + 0.55, 1.5, 0.4, (i, x0) => {
    const x = x0 + rnd(i, 330) * 0.4, y = 0.25 + rnd(i, 331) * 0.17 + Math.sin(t * 0.32 + i * 2) * 0.006, z = 0.1 + rnd(i, 332) * 0.05;
    const rock = along([[0, '#A9B5AC'], [0.8, '#C39A7D'], [1, '#6F7690']], p), dark = mix(rock, '#5D7391', 0.28), top = along([[0, '#A9BC8B'], [0.8, '#BFAE6E'], [1, '#66788A']], p);
    stroke(g, [[x + z * 0.52, y + z * 0.02], [x + z * 0.55, y + z * 0.7], [x + z * 0.52, y + z * 1.5]], alpha('#F8F6EA', 0.8), z * 0.07);
    cut(g, [[x - z, y], [x - z * 0.78, y + z * 0.34], [x - z * 0.42, y + z * 0.42], [x - z * 0.2, y + z * 1.02], [x + z * 0.06, y + z * 0.78], [x + z * 0.3, y + z * 0.5], [x + z * 0.74, y + z * 0.26], [x + z * 0.96, y]], rock);
    cut(g, [[x - z * 0.1, y], [x + z * 0.02, y + z * 0.4], [x - z * 0.2, y + z * 1.02], [x + z * 0.06, y + z * 0.78], [x + z * 0.3, y + z * 0.5], [x + z * 0.74, y + z * 0.26], [x + z * 0.96, y]], dark);
    blob(g, [[x - z * 1.04, y + z * 0.02], [x - z * 0.6, y - z * 0.17], [x - z * 0.1, y - z * 0.12], [x + z * 0.42, y - z * 0.24], [x + z * 1.02, y + z * 0.01], [x + z * 0.5, y + z * 0.12], [x - z * 0.4, y + z * 0.13]], top);
    for (let k = 0; k < 4; k++) { const tx = x + z * (-0.66 + k * 0.33 + rnd(k + i, 333) * 0.14), h = z * (0.34 + 0.5 * rnd(k + i, 334)); blob(g, [[tx - h * 0.26, y - z * 0.1], [tx - h * 0.2, y - h * 0.7], [tx + h * 0.05, y - h * 1.15], [tx + h * 0.24, y - h * 0.6], [tx + h * 0.22, y - z * 0.1]], k % 2 ? mix(top, '#4C897F', 0.4) : mix(top, '#4C897F', 0.18)); }
  });
}

/** One giant plant; g0 is how far it has grown (0 = a sprout in the grass). */
function plant(g: G, x: number, y: number, h: number, kind: number, i: number, t: number, far: number, jump: number): void {
  const lean = (rnd(i, 401) - 0.5) * 0.3 + Math.sin(t * 0.5 + i) * 0.012, haze = (c: string) => mix(c, '#D9E2D2', far);
  const stem = haze(['#6F9A7E', '#87A06A', '#5F8F86'][Math.abs(i) % 3]), dark = haze('#4E7F77');
  if (kind === 0) { // fiddlehead: a stalk that rolls itself up
    const ps: P[] = []; for (let k = 0; k <= 9; k++) { const q = k / 9; ps.push([x + lean * h * q * q, y - h * 0.8 * q]); }
    const c: P = [x + lean * h + h * 0.13, y - h * 0.82]; for (let k = 1; k <= 13; k++) { const a = Math.PI + k * 0.62, r = h * 0.13 * Math.pow(0.88, k); ps.push([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r * 1.05]); }
    for (let k = 1; k < 8; k++) { const [px, py] = ps[k], sgn = k % 2 ? 1 : -1, l = h * (0.24 - k * 0.018); leaf(g, [px, py], [px + sgn * l, py - l * (0.5 + 0.3 * rnd(k, i))], sgn * 0.36, k % 3 ? stem : dark, k % 2 ? haze('#A5BD94') : ''); }
    ribbon(g, ps, (q) => h * lerp(0.066, 0.02, q), dark);
  } else if (kind === 1) { // seed-head umbel: rays of unequal length
    const tx = x + lean * h, ty = y - h * 0.78; ribbon(g, [[x, y], [x + lean * h * 0.2, y - h * 0.4], [tx, ty]], (q) => h * lerp(0.05, 0.022, q), stem);
    leaf(g, [x, y - h * 0.06], [x - h * 0.27, y - h * 0.4], 0.3, dark, haze('#A5BD94')); leaf(g, [x, y - h * 0.02], [x + h * 0.26, y - h * 0.25], -0.32, stem, haze('#C4D3A6'));
    for (let k = 0; k < 11; k++) { const a = -Math.PI * (0.03 + k * 0.094) + (rnd(k, i) - 0.5) * 0.12, l = h * (0.17 + 0.09 * rnd(k, i + 1)) * (1 + jump * 0.12 * rnd(k, i + 2)), ex = tx + Math.cos(a) * l, ey = ty + Math.sin(a) * l; stroke(g, [[tx, ty], [(tx + ex) / 2, (ty + ey) / 2 - h * 0.01], [ex, ey]], stem, h * 0.007); blob(g, lump(ex, ey, h * 0.034, h * 0.028, (n) => rnd(n + k, i + 5), 6), haze(k % 3 === 1 ? '#E6A27A' : '#F3E4BC')); }
  } else if (kind === 2) { // a fan of broad, torn leaves
    for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + (k - 2) * 0.42 + (rnd(k, i) - 0.5) * 0.2, l = h * (0.66 + 0.3 * rnd(k, i + 1)) * (k === 2 ? 1.1 : 1), c = Math.cos(a), d = Math.sin(a), at = (u: number, o: number): P => [x + c * u * l - d * o * l, y + d * u * l + c * o * l + u * u * Math.abs(c) * l * 0.42];
      cut(g, [at(0, 0.012), at(0.3, 0.1), at(0.42, 0.085), at(0.5, 0.135), at(0.62, 0.1), at(0.72, 0.12), at(1, 0.01), at(0.78, -0.1), at(0.66, -0.085), at(0.54, -0.135), at(0.44, -0.09), at(0.28, -0.1), at(0, -0.012)], [stem, dark, haze('#93AE79')][k % 3]); stroke(g, [at(0.04, 0), at(0.5, 0.004), at(0.93, 0.006)], haze('#C4D3A6'), h * 0.007); }
  } else { // hanging bell
    const top = y - h * 0.86, dir = i % 2 ? 1 : -1, bx = x + dir * h * 0.3, by = y - h * 0.59 + Math.sin(t * 0.7 + i) * h * 0.006;
    const bend = Array.from({ length: 8 }, (_, k) => { const a = Math.PI * (1 - k / 7); return [x + dir * h * (0.15 + 0.15 * Math.cos(a)), top + h * 0.1 - Math.sin(a) * h * 0.13] as P; });
    ribbon(g, [[x, y], [x - dir * h * 0.025, y - h * 0.3], [x - dir * h * 0.015, y - h * 0.55], ...bend], (q) => h * lerp(0.05, 0.016, q), stem);
    leaf(g, [x, y - h * 0.02], [x - dir * h * 0.25, y - h * 0.5], dir * 0.26, dark, haze('#A5BD94')); leaf(g, [x, y - h * 0.01], [x + dir * h * 0.2, y - h * 0.26], -dir * 0.34, stem);
    blob(g, [[bx - h * 0.045, by - h * 0.17], [bx + h * 0.05, by - h * 0.17], [bx + h * 0.105, by - h * 0.06], [bx + h * 0.15, by + h * 0.05], [bx + h * 0.06, by + h * 0.028], [bx, by + h * 0.068], [bx - h * 0.065, by + h * 0.03], [bx - h * 0.145, by + h * 0.058], [bx - h * 0.1, by - h * 0.07]], haze('#DE835F'));
    stroke(g, [[bx, by + h * 0.05], [bx + h * 0.004, by + h * 0.12]], haze('#EFD79A'), h * 0.014);
  }
}

export function drawLand(g: G, v: View, s: Stage, scroll: number): void {
  const t = s.still ? 0 : s.time, p = s.progress;
  // far mesas: two depths, flat heads, uneven steps
  for (const d of [0, 1]) {
    const col = d ? '#A9C0B7' : '#C5D2C9', lit = d ? '#BCCEC2' : '#D3DCD0';
    cells(v, scroll * (d ? 0.17 : 0.11) + d * 0.31, d ? 0.92 : 0.66, 0.6, (i, x0) => {
      const x = x0 + rnd(i, 340 + d) * 0.3, w = 0.12 + rnd(i, 342 + d) * 0.17, h = 0.07 + rnd(i, 344 + d) * (d ? 0.13 : 0.19), y = HORIZON + 0.03, e = rnd(i, 346 + d);
      cut(g, [[x - w * 1.32, y], [x - w * 1.02, y - h * 0.4], [x - w * 0.86, y - h * 0.46], [x - w * 0.74, y - h * (0.95 + e * 0.06)], [x - w * 0.1, y - h], [x + w * (0.3 + e * 0.3), y - h * 0.96], [x + w * 0.72, y - h * (0.58 + e * 0.24)], [x + w * 0.96, y - h * (0.5 + e * 0.2)], [x + w * 1.1, y - h * 0.24], [x + w * 1.5, y]], col);
      cut(g, [[x - w * 0.74, y - h * (0.95 + e * 0.06)], [x - w * 0.1, y - h], [x - w * 0.2, y - h * 0.5], [x - w * 0.36, y], [x - w * 1.32, y], [x - w * 1.02, y - h * 0.4], [x - w * 0.86, y - h * 0.46]], lit);
    });
  }
  // the plain
  const plain = '#DFDDB9';
  g.beginPath(); g.moveTo(v.l, v.b); for (let k = 0; k <= 24; k++) { const x = lerp(v.l, v.r, k / 24), q = x + scroll * 0.3; g.lineTo(x, HORIZON + 0.018 * Math.sin(q * 2.1) + 0.009 * Math.sin(q * 5.3 + 1)); } g.lineTo(v.r, v.b); g.closePath(); g.fillStyle = '#D3D9BD'; g.fill();
  // rivers wind down out of the distance; they swell through the middle of the piece
  const flow = lerp(0.42, 1, ease((p - 0.2) / 0.3));
  g.beginPath(); g.moveTo(v.l, v.b); for (let k = 0; k <= 24; k++) { const x = lerp(v.l, v.r, k / 24), q = x + scroll * 0.42; g.lineTo(x, HORIZON + 0.062 + 0.022 * Math.sin(q * 1.7 + 2) + 0.008 * Math.sin(q * 4.7)); } g.lineTo(v.r, v.b); g.closePath(); g.fillStyle = plain; g.fill();
  cells(v, scroll * 0.42, 1.55, 0.8, (i, x0) => {
    const x = x0 + rnd(i, 350) * 0.5, ph = rnd(i, 351) * 6, ps: P[] = [];
    for (let k = 0; k <= 24; k++) { const q = k / 24; ps.push([x + Math.sin(q * 8.2 + ph) * (0.05 + 0.24 * q) * (1 - 0.25 * q), HORIZON + 0.05 + 0.3 * Math.pow(q, 1.35)]); }
    ribbon(g, ps.map(([a, b]) => [a, b + 0.004] as P), (q) => (0.012 + 0.11 * q * q) * flow + 0.008, '#C3C89C');
    ribbon(g, ps, (q) => (0.007 + 0.105 * q * q) * flow, '#B5D0CF');
    ribbon(g, ps.map(([a, b]) => [a + 0.004, b - 0.001] as P), (q) => (0.001 + 0.02 * q * q) * flow, '#DDE9E0');
  });
  // little groves give the plain its size
  cells(v, scroll * 0.42, 0.21, 0.2, (i, x0) => {
    if (rnd(i, 360) < 0.42) return; const x = x0 + rnd(i, 361) * 0.17, y = HORIZON + 0.075 + rnd(i, 362) * 0.1, z = 0.016 + (y - HORIZON) * 0.16 + 0.01 * rnd(i, 363);
    for (let k = 0; k < 2 + (Math.abs(i) % 2); k++) { const a = x + (k - 1) * z * 0.85, h = z * (0.8 + 0.6 * rnd(i + k, 364)); blob(g, [[a - h * 0.42, y], [a - h * 0.36, y - h * 0.6], [a + h * 0.02, y - h], [a + h * 0.4, y - h * 0.56], [a + h * 0.36, y]], k % 2 ? '#9DB08A' : '#B3BF93'); }
  });
  // giant plants: sprouts on the morning plain, a forest by evening
  for (const d of [0, 1]) cells(v, scroll * (d ? 0.72 : 0.55) + d * 0.37, d ? 0.62 : 0.5, 0.7, (i, x0) => {
    const x = x0 + rnd(i, 370 + d) * 0.3, first = rnd(i, 372 + d), grow = clamp((p - 0.02 - first * 0.62) / 0.3), e = ease(grow);
    if (d === 0 && first < 0.25) return;
    const h = lerp(0.07, d ? 0.5 + 0.34 * rnd(i, 374) : 0.4 + 0.2 * rnd(i, 375), e * (0.75 + 0.25 * e)); plant(g, x, d ? 0.93 : 0.8, h, Math.floor(rnd(i, 376 + d) * 4), i, t, d ? 0.06 : 0.44, s.still ? 0 : s.drums.hat);
  });
}

/** The ridge under the snail's foot and the grass that passes in front of it. */
export function drawGround(g: G, v: View, scroll: number): void {
  const edge = (q: number) => 0.925 + 0.007 * Math.sin(q * 3.1) + 0.004 * Math.sin(q * 8.3 + 1);
  g.beginPath(); g.moveTo(v.l, v.b); for (let k = 0; k <= 40; k++) { const x = lerp(v.l, v.r, k / 40); g.lineTo(x, edge(x + scroll)); } g.lineTo(v.r, v.b); g.closePath(); g.fillStyle = '#B9BD86'; g.fill();
  g.beginPath(); g.moveTo(v.l, v.b); for (let k = 0; k <= 40; k++) { const x = lerp(v.l, v.r, k / 40); g.lineTo(x, edge(x + scroll) + 0.062 + 0.012 * Math.sin((x + scroll) * 5.1)); } g.lineTo(v.r, v.b); g.closePath(); g.fillStyle = '#E4D9B2'; g.fill();
}
export function drawNear(g: G, v: View, s: Stage, scroll: number): void {
  const t = s.still ? 0 : s.time;
  // full-grown trees that only reach the snail's foot
  cells(v, scroll * 1.02, 0.17, 0.2, (i, x0) => {
    if (rnd(i, 380) < 0.38) return; const x = x0 + rnd(i, 381) * 0.12, y = 0.962 + rnd(i, 382) * 0.028, h = 0.034 + 0.03 * rnd(i, 383), c = ['#5F8465', '#7E9A5F', '#4E786B'][Math.abs(i) % 3];
    stroke(g, [[x, y + 0.004], [x + h * 0.03, y - h * 0.4]], '#6E563F', h * 0.1);
    if (i % 2) blob(g, [[x - h * 0.3, y - h * 0.22], [x - h * 0.22, y - h * 0.8], [x + h * 0.03, y - h * 1.25], [x + h * 0.25, y - h * 0.76], [x + h * 0.28, y - h * 0.2]], c);
    else blob(g, [[x - h * 0.46, y - h * 0.4], [x - h * 0.34, y - h * 0.86], [x + h * 0.1, y - h * 1.02], [x + h * 0.48, y - h * 0.7], [x + h * 0.36, y - h * 0.3], [x - h * 0.04, y - h * 0.24]], c);
  });
  // a road with stones, then grass, all the way down under the interface
  cells(v, scroll * 1.1, 0.13, 0.2, (i, x0) => { const y = 1.03 + rnd(i, 385) * 0.12, z = 0.006 + 0.012 * rnd(i, 386); blob(g, lump(x0 + rnd(i, 387) * 0.1, y, z * 1.5, z, (n) => rnd(n + i, 388), 6), '#D2C59C', 0.6); });
  for (let d = 0; d < 4; d++) {
    const y = 1.12 + d * 0.13; if (y - 0.1 > v.b) break;
    const q0 = scroll * (1.16 + d * 0.1), c = ['#A9B27A', '#8CA06B', '#6F8C62', '#587A5B'][d];
    g.beginPath(); g.moveTo(v.l, v.b); for (let k = 0; k <= 30; k++) { const x = lerp(v.l, v.r, k / 30), q = x + q0; g.lineTo(x, y + 0.016 * Math.sin(q * 2.7 + d * 2) + 0.007 * Math.sin(q * 7.1 + d)); } g.lineTo(v.r, v.b); g.closePath(); g.fillStyle = c; g.fill();
    cells(v, q0, 0.11, 0.15, (i, x0) => { const x = x0 + rnd(i, 390 + d) * 0.09, b = y + 0.03, h = 0.045 + 0.05 * rnd(i, 394 + d), w = Math.sin(t * 0.8 + i) * 0.004; for (let k = -1; k <= 1; k++) cut(g, [[x + k * 0.008 - 0.004, b], [x + k * h * 0.42 + w, b - h * (1 - 0.22 * Math.abs(k))], [x + k * 0.008 + 0.006, b]], c); if (rnd(i, 398 + d) > 0.72) blob(g, lump(x + w, b - h * 1.02, 0.011, 0.009, (n) => rnd(n + i, 399), 5), d % 2 ? '#E9B48D' : '#F3E6BF'); });
  }
}
