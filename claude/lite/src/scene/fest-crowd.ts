/** Everyone who climbed the hill: seen from behind, each with a different outline. */
import { clamp, ease, lerp, rnd, stroke, type P } from './ink';
import { bank } from './fest-land';
import { blob, mix, vary, type Air, type Lay, type Light } from './fest-air';
type G = CanvasRenderingContext2D;
type Kind = 'bob' | 'straw' | 'bun' | 'cap' | 'braids' | 'rabbit' | 'cat' | 'dog' | 'fox' | 'bear' | 'deer' | 'duck' | 'ride' | 'curls';
const HEAD: Record<Kind, string> = { bob: '#3E312C', straw: '#4A382F', bun: '#33292A', cap: '#54403A', braids: '#6B4631', rabbit: '#C9AE8C', cat: '#55484A', dog: '#B78A5B', fox: '#B9673B', bear: '#5F4735', deer: '#97693F', duck: '#DDC9A0', ride: '#3A302E', curls: '#4F382D' };
const WEAR = ['#8A5538', '#5B6167', '#BE7A44', '#70503F', '#CDAE82', '#7B6C47', '#A94E2C', '#4B5259', '#93684A', '#D8C29B'];
const SKIN = ['#C99B74', '#A87552', '#7C5540', '#D8AD87'];
const FUR: Partial<Record<Kind, true>> = { rabbit: true, cat: true, dog: true, fox: true, bear: true, deer: true, duck: true };

/** Feet at the origin, one unit tall. `arms` 0 hanging → 1 up; `lean` tips the whole body with the music. */
function person(g: G, kind: Kind, i: number, shadow: string, dark: number, armL: number, armR: number, sit = false, legs = true): void {
  const fat = kind === 'bear' ? 1.22 : vary(i, 1, 0.82, 1.14), wear = mix(WEAR[Math.floor(rnd(i, 2) * WEAR.length)], shadow, dark), fur = mix(HEAD[kind], shadow, dark * 0.85), limb = FUR[kind] ? fur : mix(SKIN[Math.floor(rnd(i, 3) * SKIN.length)], shadow, dark * 0.5);
  if (kind === 'fox' && !sit) { blob(g, [[0.1, -0.24], [0.24, -0.3], [0.36, -0.2], [0.35, -0.05], [0.24, -0.02], [0.17, -0.12]], fur, 1); blob(g, [[0.34, -0.19], [0.38, -0.1], [0.33, -0.02], [0.27, -0.04]], mix('#EAD8B4', shadow, dark), 1); }
  if (kind === 'cat' && !sit) stroke(g, [[0.08, -0.2], [0.25, -0.14], [0.29, -0.3], [0.24, -0.42]], fur, 0.045);
  if (legs && !sit) { blob(g, [[-0.12, -0.24], [-0.02, -0.22], [-0.03, -0.01], [-0.12, 0.01], [-0.135, -0.05]], mix('#4A423E', shadow, dark), 0.6); blob(g, [[0.02, -0.22], [0.13, -0.24], [0.14, -0.03], [0.11, 0.015], [0.03, 0]], mix('#4A423E', shadow, dark), 0.6); }
  const arm = (side: number, up: number) => { const sx = side * 0.135 * fat, ex = side * lerp(0.185 * fat, 0.25, up) * (1 + rnd(i, side + 6) * 0.1), ey = lerp(-0.45, -0.79, up), hx = side * lerp(0.19 * fat, 0.17 + rnd(i, side + 8) * 0.15, up), hy = lerp(-0.27, -1.12, up); stroke(g, [[sx, -0.62], [ex, ey], [hx, hy]], limb, 0.068); };
  arm(-1, armL); arm(1, armR);
  const w = fat, skirt = rnd(i, 9) > 0.6 ? 1.28 : 1;
  if (sit) blob(g, [[-0.1 * w, -0.66], [0.09 * w, -0.67], [0.17 * w, -0.5], [0.21 * w, -0.16], [0.27, -0.02], [0.02, 0.02], [-0.26, 0], [-0.21 * w, -0.2], [-0.17 * w, -0.52]], wear, 1);
  else blob(g, [[-0.09 * w, -0.69], [0.1 * w, -0.7], [0.175 * w, -0.6], [0.165 * w * skirt, -0.36], [0.17 * w * skirt, -0.16], [0, -0.13], [-0.18 * w * skirt, -0.17], [-0.16 * w * skirt, -0.38], [-0.17 * w, -0.59]], wear, 0.9);
  if (rnd(i, 10) > 0.62) { const l = mix('#E6CFA2', shadow, dark); stroke(g, [[-0.15 * w, -0.47], [0, -0.45], [0.15 * w, -0.475]], l, 0.03); stroke(g, [[-0.16 * w, -0.36], [0, -0.34], [0.16 * w, -0.365]], l, 0.03); }
  else if (rnd(i, 10) < 0.2) blob(g, [[-0.09, -0.6], [0.08, -0.61], [0.11, -0.45], [0.09, -0.31], [-0.1, -0.3], [-0.115, -0.46]], mix('#7A6A4A', shadow, dark), 0.7);
  const head = (sx = 1, sy = 1, f = fur) => blob(g, ([[-0.13, -0.79], [-0.1, -0.9], [0.01, -0.945], [0.11, -0.905], [0.14, -0.79], [0.09, -0.69], [-0.07, -0.68]] as P[]).map(([x, y]) => [x * sx, -0.8 + (y + 0.8) * sy]), f, 1);
  const inner = (c: string) => mix(c, shadow, dark);
  switch (kind) {
    case 'bob': blob(g, [[-0.15, -0.68], [-0.155, -0.83], [-0.07, -0.95], [0.07, -0.95], [0.155, -0.84], [0.16, -0.67], [0.02, -0.65]], fur, 0.9); break;
    case 'curls': blob(g, [[-0.13, -0.69], [-0.21, -0.75], [-0.18, -0.86], [-0.1, -0.96], [0.01, -0.96], [0.1, -0.99], [0.17, -0.9], [0.21, -0.8], [0.15, -0.69], [0.03, -0.66]], fur, 1.15); break;
    case 'straw': head(); blob(g, [[-0.27, -0.79], [-0.13, -0.85], [-0.1, -0.97], [0.03, -1.0], [0.12, -0.95], [0.14, -0.85], [0.28, -0.82], [0.14, -0.77], [-0.05, -0.755]], inner('#D9B777'), 0.8); stroke(g, [[-0.12, -0.855], [0.01, -0.835], [0.13, -0.86]], inner('#A04A2C'), 0.03); break;
    case 'bun': head(); blob(g, [[-0.05, -0.93], [-0.075, -1.0], [0.01, -1.055], [0.09, -1.01], [0.06, -0.93]], fur, 1); break;
    case 'cap': head(); blob(g, [[-0.145, -0.81], [-0.1, -0.93], [0.02, -0.97], [0.12, -0.92], [0.15, -0.82], [0.25, -0.79], [0.13, -0.775], [0, -0.79]], inner('#B4532E'), 0.9); break;
    case 'braids': head(1.04, 1); stroke(g, [[-0.1, -0.73], [-0.15, -0.62], [-0.12, -0.5]], fur, 0.055); stroke(g, [[0.1, -0.73], [0.15, -0.62], [0.13, -0.5]], fur, 0.055); break;
    case 'rabbit': blob(g, [[-0.09, -0.88], [-0.13, -1.06], [-0.1, -1.24], [-0.045, -1.23], [-0.02, -1.06], [-0.01, -0.9]], fur, 1); blob(g, [[0.02, -0.9], [0.04, -1.08], [0.12, -1.19], [0.2, -1.13], [0.15, -1.02], [0.1, -0.87]], fur, 1); head(); break;
    case 'cat': blob(g, [[-0.145, -0.79], [-0.15, -1.01], [-0.045, -0.93], [0.05, -0.93], [0.15, -1.02], [0.155, -0.79], [0.09, -0.69], [-0.08, -0.69]], fur, 0.55); break;
    case 'fox': blob(g, [[-0.14, -0.8], [-0.19, -1.05], [-0.05, -0.94], [0.05, -0.94], [0.18, -1.06], [0.15, -0.8], [0.08, -0.69], [-0.07, -0.69]], fur, 0.5); blob(g, [[-0.17, -0.99], [-0.19, -1.055], [-0.12, -1.0]], inner('#3A2D2A'), 0.4); blob(g, [[0.16, -0.99], [0.185, -1.065], [0.115, -1.005]], inner('#3A2D2A'), 0.4); break;
    case 'dog': head(1.02, 1); blob(g, [[-0.07, -0.93], [-0.17, -0.92], [-0.225, -0.79], [-0.19, -0.67], [-0.13, -0.72], [-0.11, -0.84]], inner('#7A5638'), 1); blob(g, [[0.08, -0.93], [0.18, -0.92], [0.23, -0.77], [0.2, -0.65], [0.135, -0.71], [0.12, -0.84]], inner('#7A5638'), 1); break;
    case 'bear': blob(g, [[-0.17, -0.76], [-0.15, -0.88], [-0.2, -0.96], [-0.14, -1.03], [-0.07, -0.96], [0.07, -0.965], [0.13, -1.03], [0.2, -0.96], [0.155, -0.88], [0.18, -0.76], [0.1, -0.67], [-0.09, -0.67]], fur, 0.95); break;
    case 'deer': { const h = inner('#6A4B34'); stroke(g, [[-0.05, -0.92], [-0.1, -1.08], [-0.17, -1.2]], h, 0.03); stroke(g, [[-0.095, -1.07], [-0.04, -1.17]], h, 0.026); stroke(g, [[0.05, -0.92], [0.11, -1.06], [0.16, -1.22]], h, 0.03); stroke(g, [[0.105, -1.05], [0.2, -1.1]], h, 0.026); blob(g, [[-0.1, -0.86], [-0.23, -0.93], [-0.25, -0.85], [-0.12, -0.79]], fur, 0.9); blob(g, [[0.1, -0.86], [0.23, -0.92], [0.25, -0.84], [0.12, -0.79]], fur, 0.9); head(0.94, 1.02); break; }
    case 'duck': head(0.92, 1.04); blob(g, [[0, -0.93], [-0.05, -1.03], [0.015, -1.0], [0.05, -1.06], [0.06, -0.93]], fur, 0.8); blob(g, [[0.1, -0.83], [0.23, -0.8], [0.22, -0.76], [0.1, -0.75]], inner('#D08A35'), 0.7); break;
    case 'ride': head(); break;
  }
  if (kind === 'ride') {
    // a child on the shoulders, holding on with the knees
    const kid = mix(WEAR[(i + 3) % WEAR.length], shadow, dark), kh = mix(HEAD.braids, shadow, dark), sk = mix(SKIN[1], shadow, dark);
    stroke(g, [[-0.07, -0.96], [-0.15, -0.8], [-0.12, -0.66]], sk, 0.05); stroke(g, [[0.07, -0.96], [0.15, -0.8], [0.13, -0.66]], sk, 0.05);
    stroke(g, [[-0.07, -1.16], [-0.17, lerp(-1.08, -1.3, armL)], [-0.16, lerp(-0.95, -1.46, armL)]], sk, 0.042); stroke(g, [[0.07, -1.16], [0.17, lerp(-1.08, -1.3, armR)], [0.19, lerp(-0.95, -1.46, armR)]], sk, 0.042);
    blob(g, [[-0.06, -1.2], [0.07, -1.2], [0.11, -1.04], [0.1, -0.91], [-0.1, -0.9], [-0.1, -1.04]], kid, 0.9); blob(g, [[-0.09, -1.27], [-0.06, -1.37], [0.03, -1.385], [0.1, -1.31], [0.08, -1.2], [-0.05, -1.19]], kh, 1);
  }
}
interface Spot { x: number; y: number; h: number; kind: Kind; from: number; i: number; sit?: boolean; d: number }
const MIX: Kind[] = ['rabbit', 'bob', 'cat', 'straw', 'bear', 'bun', 'fox', 'cap', 'dog', 'curls', 'deer', 'braids', 'duck', 'ride'];
const hill: Spot[] = [], rows: Spot[][] = [[], [], []];
{
  // On the bank: small groups with room between them. [x, below the ridge, sitting]
  const at: [number, number, number, Kind][] = [[-630, 6, 0, 'cap'], [-612, 9, 0, 'rabbit'], [-452, 7, 0, 'bun'], [-436, 10, 0, 'deer'], [-404, 12, 0, 'bob'], [-486, 46, 1, 'bear'], [-456, 50, 1, 'braids'], [-616, 74, 0, 'straw'], [-590, 80, 0, 'fox'], [-468, 150, 0, 'dog'], [-598, 172, 0, 'ride'], [-516, 186, 0, 'duck'],
    [410, 8, 0, 'straw'], [427, 11, 0, 'cat'], [482, 14, 1, 'curls'], [612, 8, 0, 'bob'], [628, 11, 0, 'bun'], [650, 62, 0, 'fox'], [672, 70, 0, 'cap'], [474, 148, 0, 'dog'], [-756, 20, 0, 'cat'], [-778, 24, 0, 'curls'], [-740, 96, 1, 'fox'], [-860, 110, 0, 'dog'], [790, 30, 0, 'bun'], [768, 34, 0, 'duck'], [740, 110, 0, 'bear'], [860, 100, 0, 'cap']];
  at.forEach(([x, dy, sit, kind], i) => { const y = bank(x) + dy; hill.push({ x, y, h: (40 + dy * 0.5) * (kind === 'bear' ? 1.12 : kind === 'duck' || kind === 'rabbit' ? 0.86 : vary(i, 301, 0.9, 1.08)), kind, from: 0.02 + (dy / 130) * 0.36 + rnd(i, 302) * 0.05, i: i + 40, sit: !!sit, d: Math.hypot(x, y) }); });
  hill.sort((a, b) => a.y - b.y);
  // In front of the boards: three rows that fill from the stage toward you.
  const row = (r: number, n: number, span: number, top: number, h: number, f0: number, f1: number) => { for (let i = 0; i < n; i++) { const k = r * 40 + i, u = (i + 0.5 + vary(k, 311, -0.3, 0.3)) / n, hh = h * vary(k, 312, 0.86, 1.1); const kind = MIX[(i * 5 + r * 3 + Math.floor(rnd(k, 314) * 3)) % MIX.length], x = lerp(-span, span, u);
    rows[r].push({ x, y: top + h + vary(k, 313, -7, 9), h: hh, kind: kind === 'ride' && Math.abs(x) < 330 ? 'curls' : kind, from: lerp(f0, f1, rnd(k, 315)), i: k + 100, d: 60 + r * 50 + Math.abs(x) * 0.4 }); } };
  row(0, 15, 430, 32, 112, 0.3, 0.66); row(1, 14, 560, 66, 146, 0.52, 0.88); row(2, 12, 640, 128, 190, 0.76, 0.97);
}
function one(g: G, L: Lay, p: Spot, c: Light, a: Air, crowd: number, bow: number, dark: number, legs: boolean): void {
  const in_ = clamp((crowd - p.from) / 0.05 + (p.from <= 0.1 ? 0.3 : 0)); if (in_ <= 0) return;
  const e = ease(in_), eager = rnd(p.i, 321), hop = a.hopAt(eager * 0.09 + p.d / 5200), up = p.sit ? 0.25 : 1, mine = rnd(p.i, 322);
  // Some keep a hand in the air while music plays; the snare lifts the rest, the bow lifts everyone.
  const lazy = a.playing && eager > 0.66 ? 0.86 + 0.12 * Math.max(0, a.gust(p.d)) : 0, all = ease(clamp(bow * 1.7 - mine * 0.6)), arm = (k: number) => Math.max((rnd(p.i, 323) > 0.5) === (k > 0) ? lazy : 0, all * (0.82 + 0.18 * rnd(p.i, 325 + k)), hop * (rnd(p.i, 327 + k) > 0.4 ? 0.8 : 0.15) * eager * 1.3);
  const lean = a.gust(p.d) * 0.035 * Math.sign(p.x || 1) + a.breeze(p.x * 0.01) * 0.008;
  // They walk in over the nearer edge of the picture, a step at a time, and stop at their place.
  const side = p.x < 0 ? -1 : 1, far = Math.max(30, (side < 0 ? p.x - L.l : L.r - p.x) + p.h * 0.45), walk = a.still ? 0 : side * far * (1 - e), step = a.still ? 0 : Math.abs(Math.sin(e * Math.PI * Math.max(2, Math.round(far / 46)))) * p.h * 0.045;
  g.save(); if (a.still) g.globalAlpha *= e; g.translate(p.x + walk, p.y - step - hop * p.h * 0.085 * up * (0.35 + eager)); g.transform(1, 0, -lean, 1, 0, 0); g.scale(p.h * (mine > 0.5 ? -1 : 1), p.h);
  person(g, p.kind, p.i, mix(c.box, c.under, 0.35), clamp(dark + c.night * 0.26), clamp(arm(0)), clamp(arm(1)), p.sit, legs); g.restore();
}
/** Where the child with the kite stands. */
export const KITE: P = [-548, -46];
export function onTheHill(g: G, L: Lay, c: Light, a: Air, crowd: number, bow: number, kite: number): void {
  if (L.r > 420) {
    // a blanket, a basket, two who came early
    const x = 556, y = -26, cl = mix(c.cloth, c.slope2, 0.12);
    blob(g, [[x - 74, y + 4], [x - 48, y - 17], [x + 8, y - 21], [x + 66, y - 14], [x + 82, y + 8], [x + 30, y + 17], [x - 30, y + 19]], cl, 0.45);
    stroke(g, [[x - 62, y - 5], [x + 4, y - 3], [x + 74, y - 3]], c.cloth2, 2.6); stroke(g, [[x - 24, y - 18], [x - 20, y], [x - 28, y + 17]], c.cloth2, 2.6); stroke(g, [[x + 28, y - 18], [x + 34, y], [x + 32, y + 16]], c.cloth2, 2.6);
    blob(g, [[x + 38, y - 9], [x + 36, y - 22], [x + 50, y - 25], [x + 65, y - 21], [x + 62, y - 7], [x + 50, y - 5]], c.wood2, 0.7); stroke(g, [[x + 38, y - 21], [x + 50, y - 37], [x + 63, y - 20]], c.under, 2.2);
    for (const [dx, k, i, s] of [[-34, 'rabbit', 7, 62], [2, 'bear', 8, 74]] as [number, Kind, number, number][]) { g.save(); g.translate(x + dx, y + 3); g.scale(s * (dx < 0 ? 1 : -1), s); person(g, k, i, c.box, 0.12 + c.night * 0.34, bow * 0.9, a.hopAt(0.05) * 0.8 + bow * 0.8, true); g.restore(); }
  }
  for (const p of hill) if (p.x > L.l - 60 && p.x < L.r + 60) one(g, L, p, c, a, crowd, bow, 0.14, true);
  if (L.l < -400) { g.save(); g.translate(KITE[0], KITE[1]); g.scale(74, 74); person(g, 'braids', 24, c.box, 0.1 + c.night * 0.34, bow * 0.9, Math.max(kite, 0.2), false); g.restore(); }
}
export function front(g: G, L: Lay, c: Light, a: Air, crowd: number, bow: number, r: number): void { for (const p of rows[r]) if (p.x > L.l - 70 && p.x < L.r + 70) one(g, L, p, c, a, crowd, bow, 0.2 + r * 0.13, r < 2); }
