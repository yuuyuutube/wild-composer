/**
 * A square print for a finished piece: two inks on warm paper, drawn from its own notes.
 *   餐酒館 a table of turned vessels: each profile is one section's melody read from the foot up; the branch is the second melody
 *   音樂祭 long banners in the evening wind: each banner is one section's melody; the crowd is the drum pattern
 *   異世界 islands in the air: each upper edge is one section's melody; the trees stand where notes begin, the roots are drums
 * The only words are the title, when there is one.
 */
import { INKS, clamp, lerp, rnd, type P } from '../scene/ink';
import { BAR } from '../music/theory';
import type { N, SceneId, SectionMusic } from '../music/types';
import type { Piece } from '../state/piece';

const W = 1200;
const f1 = (x: number) => String(Math.round(x * 10) / 10);
const at = ([x, y]: P) => `${f1(x)} ${f1(y)}`;
/** A smooth line through points (the same curve the scenes use), as path data. */
function curve(ps: P[], closed = false, k = 1 / 6): string {
  const n = ps.length, q = (i: number) => (closed ? ps[(i + n) % n] : ps[clamp(i, 0, n - 1)]);
  let d = `M${at(ps[0])}`;
  for (let i = 0; i < (closed ? n : n - 1); i++) { const [a, b, c, e] = [q(i - 1), q(i), q(i + 1), q(i + 2)]; d += `C${at([b[0] + (c[0] - a[0]) * k, b[1] + (c[1] - a[1]) * k])} ${at([c[0] - (e[0] - b[0]) * k, c[1] - (e[1] - b[1]) * k])} ${at(c)}`; }
  return closed ? `${d}Z` : d;
}
/** Continue an open path through more points without lifting the pen. */
const then = (ps: P[], k?: number) => curve(ps, false, k).replace(/^M/, 'L');
// eslint-disable-next-line no-control-regex
const esc = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// ── what the pictures are made of ─────────────────────────────────────────

interface Line { /** 0…1 pitch at even steps through the section */ c: number[]; on: Array<{ u: number; h: number; d: number }>; full: number }
interface Score { lines: Line[]; other: Line; hits: Array<{ u: number; v: number; low: boolean }>; seed: number }
const LOW = new Set(['kick', 'kickSoft', 'chipKick', 'taiko', 'tomLow', 'conga', 'woodLow']);
const tune = (s: SectionMusic): N[] => (s.parts.find((p) => p.role === 'melody') ?? s.parts.find((p) => p.role === 'response'))?.notes ?? [];

function read(music: SectionMusic[], seed: number): Score {
  const all = music.flatMap(tune).map((n) => n.p), lo = Math.min(...all, 90), hi = Math.max(...all, 40), span = Math.max(7, hi - lo), len = 4 * BAR;
  const weigh = (s: SectionMusic) => s.parts.reduce((m, p) => m + p.notes.length, 0) + s.drums.length, heavy = Math.max(1, ...music.map(weigh));
  const line = (ns: N[], full: number): Line => {
    const h = (n: N) => (n.p - lo) / span, K = 32;
    const c = Array.from({ length: K + 1 }, (_, i) => { const t = (i / K) * len, k = ns.findIndex((n) => n.t > t), b = ns[k < 0 ? ns.length - 1 : k], a = ns[k < 0 ? ns.length - 1 : Math.max(0, k - 1)]; return a === b ? h(a) : lerp(h(a), h(b), clamp((t - a.t) / Math.max(1, b.t - a.t))); });
    return { c, on: ns.map((n) => ({ u: n.t / len, h: h(n), d: n.d / len })), full };
  };
  const seen = new Set<string>(), lines: Line[] = [];
  for (const s of music) { const ns = tune(s); if (ns.length < 3) continue; const k = ns.map((n) => `${n.t}:${n.p % 12}`).join(); if (seen.has(k)) continue; seen.add(k); lines.push(line(ns, weigh(s) / heavy)); }
  if (!lines.length) lines.push({ c: Array.from({ length: 33 }, (_, i) => 0.5 + 0.3 * Math.sin(i / 4 + seed)), on: [{ u: 0.2, h: 0.5, d: 0.1 }], full: 0.5 });
  const r = music.flatMap((s) => s.parts).find((p) => p.role === 'response' && p.notes.length > 2)?.notes;
  const drums = music.reduce((m, s) => (s.drums.length > m.length ? s.drums : m), music[0].drums).filter((x) => x.t < 2 * BAR);
  return { lines, other: r ? line(r, 1) : lines[1] ?? lines[0], hits: drums.map((x) => ({ u: x.t / (2 * BAR), v: x.v, low: LOW.has(x.s) })), seed };
}
/** The contour at u, softened over a few steps. */
const soft = (c: number[], u: number, w = 1) => { let s = 0, m = 0; for (let k = -2 * w; k <= 2 * w; k++) { const i = clamp(Math.round(u * (c.length - 1)) + k, 0, c.length - 1), g = Math.exp(-((k / w) ** 2)); s += c[i] * g; m += g; } return s / m; };

// ── the print ─────────────────────────────────────────────────────────────

/** Marks for each plate, in the order they are printed. */
interface Plates { a: string[]; b: string[]; defs: string[] }
const fill = (d: string, c: string) => `<path d="${d}" fill="${c}"/>`;
const line = (d: string, c: string, w: number, cap = 'round') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${f1(w)}" stroke-linecap="${cap}" stroke-linejoin="round"/>`;
/** Halftone tints of an ink, light to dark. */
const TINTS = [1.9, 2.7, 3.5, 4.3];
const tints = (id: string, color: string, angle: number) => TINTS.map((r, i) => `<pattern id="${id}${i}" width="11" height="11" patternUnits="userSpaceOnUse" patternTransform="rotate(${angle})"><circle cx="5.5" cy="5.5" r="${r}" fill="${color}"/></pattern>`).join('');
/** An uneven edge: hand-cut, never ruled. */
const edge = (x0: number, x1: number, y: number, amp: number, salt: number, n = 14): P[] => Array.from({ length: n + 1 }, (_, i) => [lerp(x0, x1, i / n), y + (rnd(i, salt) - 0.5) * amp]);
const lump = (x: number, y: number, rx: number, ry: number, salt: number, n = 9, wob = 0.12): P[] => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, k = 1 + (rnd(i, salt) - 0.5) * 2 * wob; return [x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k]; });
type Ink = { a: string; b: string };

function bistro(s: Score, ink: Ink): Plates {
  const p: Plates = { a: [], b: [], defs: [] }, sd = s.seed;
  p.a.push(fill(curve(lump(lerp(420, 780, rnd(1, sd)), 430, 430, 360, sd + 2, 10, 0.09), true), 'url(#a0)'));
  p.b.push(fill(`${curve(edge(-30, 1230, 862, 10, sd + 3))}L1230 1230L-30 1230Z`, 'url(#b1)'));
  const kinds = ['bottle', 'vase', 'goblet', 'jug', 'bowl', 'carafe'] as const;
  const env: Record<(typeof kinds)[number], (u: number) => number> = {
    bottle: (u) => (u < 0.55 ? 0.92 : u < 0.72 ? lerp(0.92, 0.3, (u - 0.55) / 0.17) : u > 0.95 ? 0.36 : 0.28),
    vase: (u) => 0.42 + 0.62 * Math.sin(Math.PI * clamp(u * 1.18)) + (u > 0.88 ? (u - 0.88) * 2.2 : 0),
    goblet: (u) => (u < 0.05 ? 0.74 : u < 0.42 ? 0.13 : 0.2 + 0.86 * Math.sin(Math.PI * clamp((u - 0.42) / 0.58) * 0.62)),
    jug: (u) => 0.62 + 0.42 * Math.sin(Math.PI * clamp(u * 1.35)) * (u < 0.74 ? 1 : 0.4) - (u > 0.6 ? 0.12 : 0),
    bowl: (u) => 0.4 + 0.75 * Math.sqrt(u),
    carafe: (u) => (u < 0.42 ? 1.02 : u < 0.8 ? lerp(1.02, 0.34, (u - 0.42) / 0.38) : lerp(0.34, 0.56, (u - 0.8) / 0.2)),
  };
  const tall = { bottle: 590, vase: 440, goblet: 400, jug: 380, bowl: 170, carafe: 470 }, wide = { bottle: 96, vase: 128, goblet: 118, jug: 122, bowl: 150, carafe: 132 };
  const n = clamp(s.lines.length, 4, 6), turn = Math.floor(rnd(5, sd) * 6);
  const set = Array.from({ length: n }, (_, i) => ({ i, l: s.lines[i % s.lines.length], k: kinds[(i * 5 + turn) % 6], front: i % 2 === 1 }));
  const slots = set.map((v) => v.i).sort((x, y) => rnd(x, sd + 9) - rnd(y, sd + 9));
  // the back row is printed first, the front row over it
  [...set].sort((x, y) => Number(x.front) - Number(y.front)).forEach((v) => {
    const g = slots.indexOf(v.i), h = tall[v.k] * (0.88 + 0.26 * v.l.full), wd = wide[v.k], x = lerp(195, 1005, (g + 0.5) / n) + (rnd(v.i, sd + 4) - 0.5) * 34, y = v.front ? 985 + rnd(v.i, sd) * 34 : 900 + rnd(v.i, sd) * 16;
    const K = 22, r = (u: number) => wd * env[v.k](u) * (0.68 + 0.62 * soft(v.l.c, u)), prof = Array.from({ length: K + 1 }, (_, j): P => [r(j / K), y - h * (j / K)]);
    const right = prof.map(([q, yy]): P => [x + q, yy]), left = prof.map(([q, yy]): P => [x - q * 0.985, yy]).reverse(), lip = prof[K][0], foot = prof[0][0];
    const body = `${curve(right)}C${at([x + lip * 0.5, y - h - 7])} ${at([x - lip * 0.5, y - h - 7])} ${at(left[0])}${then(left)}C${at([x - foot * 0.5, y + 13])} ${at([x + foot * 0.5, y + 13])} ${at(right[0])}Z`;
    const one = (g + turn) % 2 === 0, plate = one ? p.a : p.b, tone = one ? 'a' : 'b', other = one ? p.b : p.a, ot = one ? 'b' : 'a', id = `v${v.i}`;
    p.defs.push(`<clipPath id="${id}"><path d="${body}"/></clipPath>`);
    // its shadow lies on the cloth, towards the right
    p.b.push(fill(curve([[x - foot * 0.7, y + 4], [x + wd * 1.1, y + 2], [x + wd * 2.3, y + 20], [x + wd * 1.4, y + 36], [x, y + 26]], true), 'url(#b2)'));
    if (v.k === 'jug') plate.push(line(curve([[x + r(0.86), y - h * 0.86], [x + r(0.86) + 74, y - h * 0.8], [x + r(0.5) + 62, y - h * 0.46], [x + r(0.34) - 4, y - h * 0.32]]), ink[tone], 19));
    const look = v.i % 3;
    if (look === 2) plate.push(fill(body, `url(#${tone}2)`), line(body, ink[tone], 5)); else plate.push(fill(body, ink[tone]));
    // the glaze: one ring for every stroke of the drum pattern, thick where it is loud
    if (look !== 1 || v.k === 'bowl') {
      for (const q of s.hits.filter((e) => (one ? e.low : !e.low)).slice(0, 14)) { const yy = y - h * (0.06 + q.u * (v.k === 'bottle' ? 0.48 : 0.8)); other.push(`<g clip-path="url(#${id})">${line(curve([[x - wd * 1.6, yy - 12], [x - wd * 0.6, yy + 3], [x + wd * 0.6, yy + 4], [x + wd * 1.6, yy - 12]]), ink[ot], 3 + q.v * 9)}</g>`); }
    } else other.push(`<g clip-path="url(#${id})">${fill(curve(right.map(([q, yy], j): P => [q + 30, yy + (rnd(j, sd) - 0.5) * 6]).concat(prof.map(([q, yy]): P => [x + q * 0.28, yy]).reverse()), true), `url(#${ot}2)`)}</g>`);
    if (v.k !== 'bottle') other.push(fill(curve(lump(x, y - h - 1, lip * 0.86, Math.max(5, lip * 0.13), v.i + sd, 8, 0.03), true), ink[ot]));
    // a branch stands in the first open vessel: the second melody, a leaf to every note
    if (v.k === 'vase' || (v.k === 'carafe' && !set.some((q) => q.k === 'vase'))) branch(p, s, x, y - h, ink);
  });
  return p;
}
function branch(p: Plates, s: Score, x: number, y: number, ink: Ink): void {
  const sd = s.seed, lean = x > 700 ? -1 : x < 500 ? 1 : rnd(8, sd) > 0.5 ? 1 : -1, up = Math.min(350, y - 175), on = s.other.on.slice(0, 15);
  const stem = (u: number): P => [x + lean * (150 * u ** 1.6 + (soft(s.other.c, u, 2) - 0.5) * 60 * u), y + 6 - up * u];
  p.b.push(line(curve(Array.from({ length: 12 }, (_, i) => stem(i / 11))), ink.b, 6));
  on.forEach((n, i) => {
    const u = 0.2 + 0.8 * (i / Math.max(1, on.length - 1)), [sx, sy] = stem(u), side = i % 2 ? 1 : -1, a = -Math.PI / 2 + side * (0.55 + 0.5 * (1 - n.h)) + lean * 0.35 * u, L = 46 + 260 * Math.min(0.22, n.d) + 16 * n.h, q = (t: number, w: number): P => [sx + Math.cos(a) * L * t - Math.sin(a) * w, sy + Math.sin(a) * L * t + Math.cos(a) * w];
    (i % 3 === 1 ? p.a : p.b).push(fill(curve([q(0, 0), q(0.35, L * 0.17), q(0.72, L * 0.15), q(1, 0), q(0.7, -L * 0.12), q(0.32, -L * 0.13)], true), i % 3 === 1 ? ink.a : i % 3 === 2 ? 'url(#b3)' : ink.b));
  });
}

function fest(s: Score, ink: Ink): Plates {
  const p: Plates = { a: [], b: [], defs: [] }, sd = s.seed;
  // evening: the sky thickens towards the ground in four bands of dots
  const sky = [150, 430, 640, 800, 1010].map((y, k) => edge(-30, 1230, y, k === 4 ? 0 : 46, sd + k, 7));
  for (let k = 0; k < 4; k++) p.a.push(fill(`${curve(sky[k])}${then([...sky[k + 1]].reverse())}Z`, `url(#a${k})`));
  p.a.push(fill(curve(lump(lerp(330, 870, rnd(2, sd)), 640, 236, 228, sd + 6, 11, 0.022), true), ink.a));
  const ground = 985, grid = Array.from({ length: 33 }, (_, i) => Math.max(0, ...s.hits.filter((h) => Math.abs(h.u * 32 - i) < 0.51).map((h) => h.v * (h.low ? 1 : 0.62))));
  const n = clamp(s.lines.length, 4, 6);
  for (let i = 0; i < n; i++) {
    const l = s.lines[i % s.lines.length], x = [84, 430, 196, 560, 120, 330][i] + rnd(i, sd) * 60, y = lerp(150, 560, i / (n - 1)) + (rnd(i, sd + 1) - 0.5) * 30;
    const L = Math.min(1130 - x, lerp(560, 900, l.full)), th = lerp(62, 104, l.full) * (i % 3 === 2 ? 0.62 : 1), K = 26;
    const mid = (u: number): P => [x + L * u, y + 34 * u - (soft(l.c, u) - soft(l.c, 0)) * 190 * (0.25 + 0.75 * u)], half = (u: number) => (th / 2) * (1 - 0.62 * u) * (1 + 0.16 * Math.sin(u * 17 + i));
    const side = (k: number, dx: number) => Array.from({ length: K + 1 }, (_, j): P => { const q = mid(j / K); return [q[0] + dx, q[1] + k * half(j / K)]; }), up = side(-1, 0), dn = side(1, -6).reverse();
    const body = `${curve(up)}L${at(mid(0.93))}L${at(dn[0])}${then(dn)}Z`, one = i % 2 === 1, tone = one ? 'a' : 'b', id = `n${i}`;
    // the pole leans with the wind
    p.b.push(line(`M${f1(x + 2)} ${f1(y - th * 0.9)}Q${f1(x - 6)} ${f1((y + ground) / 2)} ${f1(x - 26)} ${ground + 40}`, ink.b, 9));
    p.defs.push(`<clipPath id="${id}"><path d="${body}"/></clipPath>`);
    p[tone].push(i % 3 === 2 ? fill(body, `url(#${tone}3)`) + line(body, ink[tone], 4) : fill(body, ink[tone]));
    // sewn across: one stripe where each note begins, as wide as the note is long
    if (i % 3 !== 1) for (const q of l.on) { const m = mid(q.u), ot = one ? 'b' : 'a'; p[ot].push(`<g clip-path="url(#${id})">${line(`M${f1(m[0] + 10)} ${f1(m[1] - th)}L${f1(m[0] - 10)} ${f1(m[1] + th)}`, ink[ot], 6 + 260 * Math.min(0.14, q.d), 'butt')}</g>`); }
  }
  // the crowd: a head for every step of the drum pattern, higher where it is louder; the loudest throw up their arms
  const people = Array.from({ length: 27 }, (_, i) => { const g = grid[Math.round((i * 32) / 26)]; return { x: 8 + i * 45.5 + (rnd(i, sd + 5) - 0.5) * 18, y: ground - 8 - 34 * g - 16 * rnd(i, sd + 7), r: 17 + 6 * rnd(i, sd + 8), g }; });
  const loud = [...people].sort((x, y) => y.g - x.g || rnd(Math.round(x.x), sd) - rnd(Math.round(y.x), sd)).slice(0, 7);
  people.forEach((q, i) => {
    const w = q.r * 1.9;
    p.b.push(fill(curve(lump(q.x, q.y, q.r * 0.9, q.r * 1.12, i + sd, 8, 0.05), true), ink.b), fill(`${curve([[q.x - w, ground + 80], [q.x - w * 0.86, q.y + q.r * 2.1], [q.x - q.r * 0.5, q.y + q.r * 1.15], [q.x + q.r * 0.5, q.y + q.r * 1.15], [q.x + w * 0.86, q.y + q.r * 2.1], [q.x + w, ground + 80]])}Z`, ink.b));
    if (!loud.includes(q)) return;
    for (const k of [-1, 1]) {
      const sway = (rnd(i, sd + k + 3) - 0.3) * 14, h = 84 + 34 * rnd(i, sd + k + 11), A: P = [q.x + k * w * 0.8, q.y + q.r * 2.2], B: P = [q.x + k * (w * 1.25 + sway), q.y - h * 0.25], C: P = [q.x + k * (w * 0.95 + sway * 1.6), q.y - h];
      p.b.push(fill(curve([[A[0] - 9, A[1]], [B[0] - 7, B[1]], [C[0] - 5, C[1]], [C[0] - 9, C[1] - 12], [C[0] - 5, C[1] - 25], [C[0] + 4, C[1] - 24], [C[0] + 8, C[1] - 10], [C[0] + 5, C[1]], [B[0] + 7, B[1]], [A[0] + 9, A[1]]], true, 0.13), ink.b));
    }
  });
  p.b.push(fill(`${curve(edge(-30, 1230, ground + 52, 12, sd + 9))}L1230 1230L-30 1230Z`, ink.b));
  return p;
}

function isekai(s: Score, ink: Ink): Plates {
  const p: Plates = { a: [], b: [], defs: [] }, sd = s.seed;
  const mx = rnd(3, sd) > 0.5 ? 860 : 340; p.b.push(fill(curve(lump(mx, 330, 250, 244, sd + 6, 12, 0.02), true), 'url(#b1)'));
  for (let i = 0; i < 5; i++) { const y = 200 + i * 190 + rnd(i, sd) * 70, x = rnd(i, sd + 2) * 700 - 60, L = 380 + 300 * rnd(i, sd + 3); p.a.push(line(curve([[x, y], [x + L * 0.3, y - 10], [x + L * 0.65, y + 8], [x + L, y - 4]]), 'url(#a0)', 16 + 20 * rnd(i, sd + 4))); }
  const n = clamp(s.lines.length, 3, 5), side = rnd(4, sd) > 0.5 ? 1 : -1;
  const spot = [[600 + side * 50, 640, 740], [600 - side * 310, 400, 370], [600 + side * 320, 905, 360], [600 + side * 370, 330, 230], [600 - side * 350, 905, 270]];
  const tops: Array<{ x: number; w: number; y: (u: number) => number }> = [];
  for (let i = n - 1; i >= 0; i--) {
    const l = s.lines[i % s.lines.length], [cx, cy, w] = spot[i], x0 = cx - w / 2, amp = w * 0.3, K = 24, far = i >= 3;
    const y = (u: number) => cy - (soft(l.c, u) - 0.35) * amp * Math.min(1, Math.sin(Math.PI * clamp(u, 0.02, 0.98)) * 1.7); tops[i] = { x: x0, w, y };
    const ridge = Array.from({ length: K + 1 }, (_, j): P => [x0 + (w * j) / K, y(j / K)]);
    // underneath, the rock hangs lower where the drums are strong
    const M = 17, under = Array.from({ length: M }, (_, j): P => { const u = 1 - (j + 0.5) / M, h = Math.max(0.12, ...s.hits.filter((q) => Math.abs(q.u - u) < 0.045).map((q) => q.v * (q.low ? 1 : 0.55))); return [x0 + w * lerp(0.5, u, 0.9), cy + w * (0.1 + 0.42 * Math.sin(Math.PI * u) ** 1.5 * (0.62 + 0.38 * h * (j % 2 ? 1 : 0.35)))]; });
    const rock = `${curve(ridge)}${then(under, 0.12)}Z`, id = `r${i}`; p.defs.push(`<clipPath id="${id}"><path d="${rock}"/></clipPath>`);
    p.a.push(fill(rock, far ? 'url(#a2)' : ink.a));
    if (!far) {
      // light falls from the moon's side: the other flank is printed twice, the grass only once
      const s2 = mx > cx ? 1 : -1, shade = ridge.map(([x, yy], j): P => [x, yy + w * (0.05 + 0.05 * rnd(j, sd + i))]);
      p.b.push(`<g clip-path="url(#${id})">${fill(`${curve(shade)}L${f1(x0 + w + 40)} ${f1(cy + w)}L${f1(x0 - 40)} ${f1(cy + w)}Z`, 'url(#b0)')}${fill(curve([[cx - s2 * w * 0.02, cy + w * 0.04], [cx + s2 * w * 0.06, cy + w * 0.2], [cx - s2 * w * 0.02, cy + w * 0.6], [cx - s2 * w * 0.7, cy + w * 0.6], [cx - s2 * w * 0.7, cy - amp * 0.1], [cx - s2 * w * 0.3, cy + w * 0.02]], true), 'url(#b2)')}</g>`);
    }
    // trees, one for each note, as tall as the note is high
    l.on.forEach((q, j) => {
      const u = 0.05 + q.u * 0.92, x = x0 + w * u, yy = y(u) + 5, h = w * (0.07 + 0.15 * q.h) * (0.8 + 0.4 * rnd(j, sd + i)), k = h * (0.2 + 1.6 * Math.min(0.12, q.d)), t = (rnd(j, sd) - 0.5) * h * 0.16, hot = j % 4 === 1 && !far, tone = hot ? 'b' : 'a';
      const crown = j % 3 === 2 ? curve([[x + t, yy - h * 1.25], [x + k * 0.62, yy - h * 0.62], [x + k * 0.5, yy - h * 0.22], [x - k * 0.5, yy - h * 0.22], [x - k * 0.62, yy - h * 0.62]], true) : curve(lump(x + t, yy - h * 0.78, k * 0.82, h * 0.42, j + sd, 8, 0.1), true);
      p[tone].push(line(`M${f1(x)} ${f1(yy + 4)}L${f1(x + t * 0.7)} ${f1(yy - h * 0.6)}`, far ? 'url(#a3)' : ink[tone], Math.max(3, h * 0.05)), fill(crown, hot ? ink.b : far || j % 3 === 1 ? 'url(#a3)' : ink.a));
    });
    // water leaves the outer edge of the largest island
    if (i === 0) { const u = side > 0 ? 0.03 : 0.97, k2 = side > 0 ? -1 : 1, x = x0 + w * u; for (let k = 0; k < 4; k++) p.a.push(line(curve([[x - k2 * k * 6, y(u) + 6], [x + k2 * (10 + k * 7), y(u) + 40], [x + k2 * (13 + k * 11), y(u) + 170], [x + k2 * (13 + k * 12), y(u) + 250 + 190 * rnd(k, sd)]]), k % 2 ? 'url(#a3)' : ink.a, 5 + 5 * rnd(k, sd + 5))); }
  }
  // rope ladders between neighbours
  for (const [i, j, u] of [[1, 0, side > 0 ? 0.9 : 0.1], [0, 2, side > 0 ? 0.95 : 0.05]]) {
    const A = tops[i], B = tops[j], x = A.x + A.w * u, y0 = A.y(u) + 6, y1 = B.y(clamp((x - B.x) / B.w)) + 4, sag = (t: number) => Math.sin(t * Math.PI) * 9 * side, rope = (dx: number) => line(curve(Array.from({ length: 7 }, (_, e): P => [x + dx + sag(e / 6), lerp(y0, y1, e / 6)])), ink.b, 4);
    p.b.push(rope(-9), rope(9)); for (let e = 1, m = Math.floor((y1 - y0) / 19); e < m; e++) p.b.push(line(`M${f1(x - 9 + sag(e / m))} ${f1(lerp(y0, y1, e / m))}h18`, ink.b, 4));
  }
  // birds: the second melody passing by
  s.other.on.slice(0, 9).forEach((q, i) => { const x = lerp(140, 1060, q.u * 0.9 + 0.05), y = 210 - q.h * 120 + 30 * rnd(i, sd), w = 13 + 12 * rnd(i, sd + 2); p.b.push(line(`M${f1(x - w)} ${f1(y - w * 0.45)}Q${f1(x - w * 0.3)} ${f1(y - w * 0.6)} ${f1(x)} ${f1(y)}Q${f1(x + w * 0.4)} ${f1(y - w * 0.7)} ${f1(x + w)} ${f1(y - w * 0.3)}`, ink.b, 4.5)); });
  return p;
}

const DRAW: Record<SceneId, (s: Score, ink: Ink) => Plates> = { bistro, fest, isekai };

export function coverSvg(piece: Piece): string {
  if (!piece.music?.length) throw new Error('作品還沒有完成，選完六個步驟才有封面');
  const k = INKS[piece.scene], ink: Ink = { a: k.accent, b: { bistro: k.cool, fest: k.ink, isekai: k.warm }[piece.scene] };
  const p = DRAW[piece.scene](read(piece.music, piece.seed % 9973), ink), title = [...piece.title.trim()].slice(0, 40).join('');
  const wide = [...title].reduce((m, c) => m + (c < '\u0250' ? 0.62 : 1), 0), size = Math.min(34, 1040 / Math.max(1, wide * 1.1)), low = title ? 1072 : 1144;
  const page: P[] = [...edge(56, 1144, 56, 3, 1, 8), ...edge(1144, 56, low, 3, 4, 8)];
  const grain = `<filter id="tooth" filterUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${W}"><feTurbulence type="fractalNoise" baseFrequency=".7" numOctaves="2" seed="${piece.seed % 97}" result="n"/><feColorMatrix in="n" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -11 8.3" result="m"/><feComposite in="SourceGraphic" in2="m" operator="in"/></filter>`;
  // the second plate lands a little off the first
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${W}" width="${W}" height="${W}"${title ? ` role="img" aria-label="${esc(title)}"` : ''}>`
    + `<defs>${tints('a', ink.a, 38)}${tints('b', ink.b, 14)}<clipPath id="page"><path d="${curve(page, true, 0.01)}"/></clipPath>${grain}${p.defs.join('')}</defs>`
    + `<rect width="${W}" height="${W}" fill="${k.paper}"/><g clip-path="url(#page)"><g filter="url(#tooth)">${p.a.join('')}</g><g style="mix-blend-mode:multiply"><g filter="url(#tooth)" transform="translate(5 -4)">${p.b.join('')}</g></g></g>`
    + (title ? `<text x="60" y="${f1(1118 + size * 0.36)}" font-family="Helvetica Neue,Helvetica,PingFang TC,Noto Sans TC,sans-serif" font-size="${f1(size)}" letter-spacing="${f1(size * 0.08)}" fill="${k.ink}">${esc(title)}</text>` : '')
    + '</svg>';
}
