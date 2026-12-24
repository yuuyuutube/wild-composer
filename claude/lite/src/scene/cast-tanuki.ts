/** Tanuki: drums. Raccoon-dog: two separate slanting eye patches, fluffy cheeks, short dog muzzle, round cream belly, thick plain tail, a leaf on the head. */
import { ease, lerp, type P } from './ink';
import { CREAM, blob, brush, ground, lifts, loop, orb, round, stroke, tube, turn, within, type Part } from './cast-kit';

const BODY = '#8F7351', DARK = '#463730', PALE = '#DFCBA6', SHADE = '#6E5840', LIGHT = '#A98F6B';

function head(p: Part, x: number, y: number, a: number): void {
  const { g, k } = p, shut = p.blink || p.bow > 0.4;
  turn(g, x, y, a, () => {
    for (const m of [-1, 1]) { blob(g, [[m * 5.6, -8], [m * 6.6, -12.4], [m * 9.6, -14 - m * 0.3], [m * 12.6, -12], [m * 13, -6.6], [m * 10, -4]], DARK); blob(g, [[m * 8, -8.4], [m * 9, -11.2], [m * 11, -10.4], [m * 11, -7]], SHADE); }
    // fluffy outline: cheek tufts step down and out
    blob(g, [[0, -10.4], [6.6, -9.8], [11.4, -6.6], [14.8, -1.6], [20.4, 2], [17.4, 4], [19.6, 8.4], [14.8, 8.6], [13.6, 12], [6.6, 11.8], [0, 12.8], [-6.6, 12], [-13.8, 11.8], [-15.2, 8.4], [-20, 7.8], [-17.6, 3.8], [-20, 1.2], [-14.6, -2], [-11.4, -6.8], [-6.6, -10]], BODY, 0.8);
    // pale brow and cheeks
    for (const m of [-1, 1]) { blob(g, [[m * 1.6, -4.2], [m * 5, -6.4], [m * 9.4, -5.2], [m * 11.4, -2], [m * 7, -3.2]], LIGHT); blob(g, [[m * 3, 6.4], [m * 8, 6.6], [m * 13.4, 5], [m * 17, 6.8], [m * 13.4, 8], [m * 12, 10.6], [m * 5, 11]], PALE, 1); }
    // the patches: narrow by the nose, sagging outwards, never joined
    for (const m of [-1, 1]) blob(g, [[m * 2.6, 0.6], [m * 3.8, -2.4], [m * 6.8, -2.8], [m * 9.4, -0.2], [m * 12.4, 4.2], [m * 13, 7.4], [m * 9, 7.6], [m * 5.2, 5.6], [m * 3.2, 3.4]], DARK);
    blob(g, [[-5, 5.6], [-3.4, 1.8], [-1.6, -2.6], [0, -3.6], [1.6, -2.6], [3.4, 1.8], [5, 5.6], [3.8, 9.2], [0, 10.6], [-3.8, 9.2]], '#EFE0C0'); blob(g, [[-2.7, 2.6], [0, 1.7], [2.7, 2.6], [1.7, 4.8], [0, 5.5], [-1.7, 4.8]], k.ink, 0.9);
    brush(g, [[-2.8, 7.2], [-1.2, 7.8], [0, 6.9]], k.ink, 0.65); brush(g, [[0, 6.9], [1.2, 7.8], [3, 7]], k.ink, 0.65, 0.6); stroke(g, [[0, 5], [0, 6.9]], k.ink, 0.5);
    for (const m of [-1, 1]) if (shut) stroke(g, [[m * 4.4, 0.2], [m * 5.8, 0.9], [m * 7.2, 0.4]], PALE, 0.7); else { orb(g, m * 5.6, 0, 1.45, 1.55, '#F3E7CC', 0, m + 2); orb(g, m * 5.6 + 0.25, 0.1, 0.95, 1.1, '#1F1916', 0, m); }
    // the leaf
    const f = p.sway * 0.08 + p.hit * 0.1; turn(g, 0.6, -10.4, -0.32 + f, () => { blob(g, [[-1, 0.4], [2, -3.6], [7.4, -4.8], [12.4, -2.6], [8.4, 0.6], [3.4, 1.6]], '#6E8144', 0.9); brush(g, [[-1.6, 0.8], [4, -1.6], [11, -2.5]], '#4B5A2E', 0.7); });
  });
}
function tail(p: Part, x: number, y: number, up: number): void {
  const { g } = p, w = p.sway * 1.6 + p.air * 0.8 + p.hit * 1.4, a: P = [x, y], m: P = [x - 13, y - 2 - up * 3 + w * 0.4], n: P = [x - 22 - w * 0.4, y - 12 - up * 5 + w * 0.6], e: P = [x - 19.6 + w, y - 26 - up * 6];
  tube(g, [a, m, n, e], [7, 16, 19, 1.4], BODY); tube(g, [[lerp(n[0], e[0], 0.12), lerp(n[1], e[1], 0.2)], [lerp(n[0], e[0], 0.6), lerp(n[1], e[1], 0.62)], e], [16.4, 11, 1.2], DARK); brush(g, [[x - 7, y + 3], [x - 17, y + 0.6], [x - 26, y - 8]], SHADE, 1.5);
}
function belly(p: Part, x: number, y: number): void {
  const { g } = p, r = p.air * 0.3; blob(g, [[x - 9, y - 1], [x - 15, y + 8], [x - 18.4 - r, y + 21], [x - 14, y + 32], [x, y + 35.4], [x + 14, y + 32], [x + 18.4 + r, y + 21], [x + 15, y + 8], [x + 9, y - 1]], BODY);
  blob(g, [[x - 5, y + 8], [x - 11, y + 13], [x - 12.8 - r, y + 23], [x - 8, y + 31], [x, y + 33], [x + 8.4, y + 31], [x + 13 + r, y + 23], [x + 11, y + 13], [x + 5, y + 8]], PALE); brush(g, [[x - 1, y + 25.4], [x + 0.2, y + 26], [x + 1.3, y + 25.4]], SHADE, 0.7);
}
/** A stick swinging from the wrist: turns through its arc instead of shrinking past the hand. */
const swing = (hand: P, a0: number, a1: number, len: number, t: number): P => { const a = lerp(a0, a1, t); return [hand[0] + Math.cos(a) * len, hand[1] + Math.sin(a) * len]; };
/** Forearm, fist, and whatever it holds: `aim` is where the tip lands, `lift` 0 = on the skin. */
function strike(p: Part, sh: P, hand: P, tip: P, m: 1 | -1, up: number, kind: 'brush' | 'stick' | 'bachi', cuff?: string): void {
  const { g, k } = p, a = Math.atan2(tip[1] - hand[1], tip[0] - hand[0]), len = Math.hypot(tip[0] - hand[0], tip[1] - hand[1]);
  const e: P = [sh[0] + m * (7 + up * 2.4), sh[1] + 6.6 - up * 4]; tube(g, [[sh[0], sh[1] + 1], [e[0] + m * 0.4, e[1] + 1], [hand[0], hand[1] + 0.6]], [8, 7.4, 5.4], SHADE); tube(g, [sh, e, hand], [8, 7, 5.4], DARK);
  if (cuff) tube(g, [sh, [lerp(sh[0], e[0], 0.8), lerp(sh[1], e[1], 0.8)]], [9.4, 9.6], cuff);
  turn(g, hand[0], hand[1], a, () => {
    if (kind === 'brush') { tube(g, [[0, 0], [len * 0.45, 0]], [1.2, 1.2], k.ink); g.strokeStyle = '#7A6E62'; g.lineWidth = 0.3; g.beginPath(); for (let i = -3; i <= 3; i++) { g.moveTo(len * 0.45, 0); g.quadraticCurveTo(len * 0.75, i * 0.55, len, i * 1.15 + 0.4); } g.stroke(); }
    else if (kind === 'stick') { tube(g, [[-5, 0], [len * 0.7, 0], [len - 0.8, 0]], [1.5, 1.4, 0.9], '#E3C48F'); orb(g, len - 0.4, 0, 1.2, 0.95, '#E3C48F'); }
    else tube(g, [[-5, 0], [len, 0]], [2.3, 2.1], '#D9B27A');
    blob(g, [[-2.8, -2.8], [1.4, -3.2], [3.2, -0.8], [2.8, 2.4], [-1.4, 3], [-3.4, 0.8]], DARK); brush(g, [[0.8, -2.6], [1.6, -0.4], [0.9, 2.2]], SHADE, 0.7);
  });
}
/** A drum standing on end, seen a little from above. `y` is the skin. */
function tub(p: Part, x: number, y: number, rx: number, ry: number, h: number, tone: string, side: string, hit: number, seed: number): void {
  const { g } = p, dip = hit * 0.4; blob(g, [[x - rx, y], [x - rx * 0.96, y + h * 0.6], [x - rx * 0.86, y + h], [x, y + h + ry], [x + rx * 0.86, y + h], [x + rx * 0.96, y + h * 0.6], [x + rx, y], [x, y + ry]], tone, 0.75); blob(g, [[x + rx, y + 0.4], [x + rx * 0.96, y + h * 0.6], [x + rx * 0.86, y + h], [x + rx * 0.3, y + h + ry * 0.94], [x + rx * 0.42, y + ry * 0.8]], side, 0.75);
  orb(g, x, y + 0.7, rx * 1.05, ry * 1.12, '#D9CBAE', 0, seed); orb(g, x, y + dip, rx * 0.97, ry * 0.94, hit > 0.05 ? '#FBF3E0' : '#F1E6CE', 0, seed + 1); if (hit > 0.04) { g.save(); g.globalAlpha *= Math.min(1, hit); stroke(g, round(x, y + dip, rx * (0.8 - hit * 0.3), ry * (0.76 - hit * 0.3), 0, seed).slice(4, 9), p.k.accent, 0.6); g.restore(); }
}
/** A cymbal on its rod; a struck one tips and rights itself. */
function cymbal(p: Part, x: number, y: number, r: number, tilt: number, hit: number, foot?: P): void {
  const { g, k } = p, a = tilt + (p.s.still ? 0 : Math.sin(hit * 11) * hit * 0.16); if (foot) { stroke(g, [[x, y], foot], '#5E5750', 1); }
  turn(g, x, y, a, () => { blob(g, [[-r, 0.2], [-r * 0.5, -1.4], [-2, -1.9], [0, -3], [2, -1.9], [r * 0.52, -1.3], [r, 0.3], [r * 0.45, 1.5], [-r * 0.5, 1.5]], k.warm, 0.8); brush(g, [[-r * 0.86, 0.6], [0, 1.2], [r * 0.8, 0.7]], '#9A6B2C', 0.8); if (hit > 0.05) { g.save(); g.globalAlpha *= hit; brush(g, [[-r * 0.7, -0.8], [-r * 0.3, -1.3], [r * 0.2, -1.4]], '#FFF6DC', 0.8); g.restore(); } }); orb(g, x, y - 3.2, 0.8, 0.9, '#5E5750');
}
/** The bass drum's face, turned slightly away so its shell shows. */
function kick(p: Part, x: number, y: number, r: number, hoop: string, shell: string): void {
  const { g } = p, q = p.s.still ? 0 : p.s.drums.kick, R = r * (1 + q * 0.025); for (const m of [-1, 1]) stroke(g, [[x + m * r * 0.8, y + r * 0.5], [x + m * r * 1.12, 0]], '#5E5750', 1.1);
  orb(g, x + 3.4, y, r * 0.98, r, shell, 0, 5); orb(g, x, y, R, R * 1.02, hoop, 0, 3); orb(g, x, y, R * 0.88, R * 0.9, p.s.drums.kick > 0.06 ? '#FBF3E0' : '#F1E6CE', 0, 6);
  const c = p.s.drums.kick; g.save(); g.globalAlpha *= 0.28 + 0.6 * c; loop(g, round(x, y + 0.4, r * (0.52 + 0.14 * q), r * (0.54 + 0.14 * q), 0.4, 2), hoop, 0.6 + c * 0.5); g.restore();
}
const mixP = (a: P, b: P, t: number): P => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];

/** How the two halves of the picture stand during the entrance: the kit unfolds, he hops. Both 1 / 0 at rest. */
interface Act { kit: number; me: boolean; hop: number; give: number }
const AT_REST: Act = { kit: 1, me: true, hop: 0, give: 0 };
const self = (p: Part, c: Act, draw: () => void) => { if (!c.me) return; if (!c.hop && !c.give) { draw(); return; } const { g } = p; g.save(); g.translate(0, -c.hop); g.scale(1 + c.give * 0.7, 1 - c.give); draw(); g.restore(); };

const shade = (p: Part, c: Act, x0: number, x1: number, y: number, h: number) => { p.g.save(); p.g.globalAlpha *= Math.min(1, c.kit); ground(p, lerp(0, x0, Math.min(1, c.kit)), lerp(0, x1, Math.min(1, c.kit)), y, h); p.g.restore(); };
function bistro(p: Part, c: Act): void {
  const { g, k } = p, b = ease(p.bow), [l0, l1] = lifts(p), sw = p.sway, x = 1, y = -44 - p.air * 0.4 + p.hit * 0.5, sh: P = [x + sw * 0.8, y + b * 3], d = p.s.drums;
  shade(p, c, -38, 40, 0.6, 4); self(p, c, () => tail(p, x - 11, -13, 0.2));
  turn(g, 0, 0, 0, () => cymbal(p, 31, -43, 12, -0.16, d.hat, [31.6, 0]), 1, c.kit);
  self(p, c, () => {
  tube(g, [[x - 9, -15], [x - 17, -11], [x - 17.4, -4]], [11, 9, 7], DARK); tube(g, [[x + 9, -15], [x + 17, -11], [x + 18, -4]], [11, 9, 7], DARK);
  for (const m of [-1, 1]) blob(g, [[x + m * 14, -5], [x + m * 19, -5.4], [x + m * 23, -2], [x + m * 22, 0.6], [x + m * 13.6, 0.6]], DARK);
  belly(p, sh[0] * 0.5 + 0.5, y); head(p, sh[0], y - 11 + p.hit * 0.8 + b * 7.6, sw * 0.05 + b * 0.05); });
  turn(g, 0, 0, 0, () => { kick(p, 4, -13, 12.8, k.accent, '#6F2B27'); for (const [a, z] of [[-26, -31], [-22, -17.4]]) stroke(g, [[-24, -18], [(a + z) / 2, -9], [z, 0.2]], '#5E5750', 1); tub(p, -24, -26.4, 9.4, 2.9, 6, k.cool, '#3A4E50', d.snare, 1); }, 1, c.kit);
  self(p, c, () => {
    const s0: P = [sh[0] - 11.4, y + 6 + b * 2], s1: P = [sh[0] + 11.4, y + 6 + b * 2], pat = b * Math.max(0, Math.sin(p.bow * Math.PI * 5)) * 2;
    const h0 = mixP([-15.4, -30.4 - l0 * 5], [x - 7, y + 20 - pat], b), h1 = mixP([21, -40 - l1 * 4], [x + 7, y + 20 + pat - 2], b);
    strike(p, s0, h0, mixP([-26, -26.6 - l0 * 10], [x - 15, y + 27], b), -1, 0, 'brush'); strike(p, s1, h1, mixP([29, -45.4 - l1 * 8], [x + 15, y + 27], b), 1, 0.1, 'brush');
  });
}
function fest(p: Part, c: Act): void {
  const { g, k } = p, b = ease(p.bow), [l0, l1] = lifts(p), sw = p.sway, x = 0, y = -50 - p.air * 0.4 + p.hit * 1, sh: P = [x + sw * 1.3, y + b * 3], d = p.s.drums;
  shade(p, c, -46, 47, 0.6, 4.4); self(p, c, () => tail(p, x - 11, -20, 0.7));
  turn(g, 0, 0, 0, () => { cymbal(p, -35, -49, 12.6, 0.14, d.hat, [-34, 0]); cymbal(p, 36, -54, 13.4, -0.18, d.hat * 0.8, [36.4, 0]); }, 1, c.kit);
  self(p, c, () => {
  belly(p, sh[0] * 0.5, y);
  // short festival coat, open over the belly
  for (const m of [-1, 1]) { const q = sh[0] * 0.5; blob(g, [[q + m * 7, y - 1], [q + m * 15, y + 6], [q + m * 19.4, y + 20], [q + m * 17, y + 33], [q + m * 11.4, y + 31], [q + m * 12, y + 14], [q + m * 5, y + 5]], m < 0 ? k.accent : '#B24A1F', 0.9); brush(g, [[q + m * 6, y + 1], [q + m * 11.6, y + 13], [q + m * 11.4, y + 32]], CREAM, 2.2, 0.6); }
  const hx = sh[0] + sw * 0.4, hy = y - 11 + p.hit * 1.4 + b * 7.6, ha = sw * 0.07 + b * 0.05; head(p, hx, hy, ha);
  turn(g, hx, hy, ha, () => { tube(g, [[-12.6, -4.6], [-7, -8.2], [0, -9.4], [7, -8.2], [12.4, -4.6]], [2.4, 3.2, 3.4, 3.2, 2.4], '#F7EEDA'); for (const q of [-7.6, -2.6, 2.6, 7.6]) brush(g, [[q - 0.6, -10.8 + Math.abs(q) * 0.2], [q + 0.2, -9 + Math.abs(q) * 0.1], [q + 0.8, -7 + Math.abs(q) * 0.16]], k.accent, 0.7); blob(g, [[12, -5.6], [15.6, -9], [17.6, -6.4], [14, -4.4], [17, -1.8], [14, -1.2]], '#F7EEDA', 0.8); }); });
  turn(g, 0, 0, 0, () => { for (const m of [-1, 1]) stroke(g, [[m * 10, -26], [m * 7, -30]], '#5E5750', 1.2); kick(p, -1, -15.4, 15.2, k.cool, '#3F4347');
    for (const [a, z] of [[-28, -36], [-26, -19.6]]) stroke(g, [[-27.4, -16], [(a + z) / 2, -8], [z, 0.2]], '#5E5750', 1); tub(p, -27.6, -25, 9.6, 3, 6.4, '#E9C98B', '#C79A55', d.snare, 1);
    for (const z of [18.6, 33.6]) stroke(g, [[z, -14], [z, 0.4]], '#5E5750', 1.1); tub(p, 26, -23, 10.6, 3.3, 15, k.accent, '#B24A1F', d.kick * 0.5, 2); }, 1, c.kit);
  self(p, c, () => {
    const s0: P = [sh[0] - 11.6, y + 6 + b * 2], s1: P = [sh[0] + 11.6, y + 6 + b * 2], pat = b * Math.max(0, Math.sin(p.bow * Math.PI * 5)) * 2;
    const h0 = mixP(mixP([-19, -34], [-24, -60], l0), [x - 7, y + 20 - pat], b), h1 = mixP(mixP([20, -33], [24, -62], l1), [x + 7, y + 18 + pat], b);
    strike(p, s0, h0, mixP(swing(h0, 2.43, 5.0, lerp(13.4, 17, l0), l0), [x - 16, y + 28], b), -1, l0 * (1 - b), 'stick', k.accent); strike(p, s1, h1, mixP(swing(h1, 0.87, -1.85, lerp(12.6, 17, l1), l1), [x + 16, y + 28], b), 1, l1 * (1 - b), 'stick', '#B24A1F');
  });
}
function isekai(p: Part, c: Act): void {
  const { g, k } = p, b = ease(p.bow), [l0, l1] = lifts(p), sw = p.sway, x = -2, y = -50 - p.air * 0.4 + p.hit * 0.8, sh: P = [x + sw * 1, y + b * 3], d = p.s.drums, W = '#A7683F', W2 = '#7C4A30';
  shade(p, c, -42, 44, 0.6, 4.6); self(p, c, () => tail(p, x - 12, -16, 0.7));
  // bell branch: a bent pole with a small gong
  turn(g, 0, 0, 0, () => { tube(g, [[34, 0.4], [35.4, -26], [38, -50], [34, -56.4], [29.4, -55]], [2.6, 2.2, 2, 1.8, 1.4], W2); const q = p.s.still ? 0 : Math.sin(d.hat * 9) * d.hat * 0.22; stroke(g, [[30, -55], [30 + q * 5, -50]], k.ink, 0.5); turn(g, 30, -50, q, () => { orb(g, 0, 5.4, 6.2, 5.8, '#B27B2F', 0, 2); orb(g, -0.6, 5.2, 5.2, 5, '#D9A548', 0, 4); orb(g, -0.6, 5.2, 1.7, 1.6, '#B27B2F', 0, 1); }); }, 1, c.kit);
  self(p, c, () => {
  blob(g, [[x - 11, y + 2], [x - 20, y + 18], [x - 22 - sw, y + 44], [x, y + 46], [x + 22 - sw, y + 44], [x + 20, y + 18], [x + 11, y + 2]], '#53703F');
  belly(p, sh[0] * 0.6 - 0.8, y);
  for (const m of [-1, 1]) { const q = sh[0]; blob(g, [[q + m * 1, y + 3], [q + m * 6, y - 1.6], [q + m * 14, y + 3], [q + m * 20, y + 17], [q + m * 14, y + 14], [q + m * 6, y + 12]], m < 0 ? '#6E8C54' : '#5E7A47', 0.9); } tube(g, [[sh[0] - 9, y + 1], [sh[0], y + 4.4], [sh[0] + 9, y + 1]], [3.6, 4.6, 3.6], k.warm);
  head(p, sh[0], y - 11 + p.hit * 1.1 + b * 7.6, sw * 0.05 + b * 0.05); });
  // the wide drum lies on a crossed frame
  turn(g, 0, 0, 0, () => {
    const Y = -23, q = d.kick * (p.s.still ? 0 : 1), rx = 26, ry = 7.6, X = -1;
    tube(g, [[X - 21, -13], [X - 26, 0]], [3.6, 3], W2); tube(g, [[X + 21, -13], [X + 26, 0]], [3.6, 3], W2); tube(g, [[X - 25, -4.4], [X, -2.4], [X + 25, -4.4]], [2.4, 2.8, 2.4], W2);
    const barrel: P[] = [[X - rx, Y], [X - rx * 1.05, Y + 7], [X - rx * 0.9, Y + 14], [X - rx * 0.45, Y + 18.4], [X, Y + 19.6], [X + rx * 0.45, Y + 18.4], [X + rx * 0.9, Y + 14], [X + rx * 1.05, Y + 7], [X + rx, Y], [X, Y + ry]]; blob(g, barrel, W); within(g, barrel, () => { blob(g, [[X + 9, Y], [X + 30, Y], [X + 30, Y + 20], [X + 6, Y + 21], [X + 11, Y + 12]], '#8D5535'); for (const a of [-17, -7, 4]) brush(g, [[X + a, Y + 5], [X + a * 1.1, Y + 12], [X + a * 0.96, Y + 19]], W2, 0.7); });
    orb(g, X, Y + 1, rx * 1.02, ry * 1.08, '#D8C197', 0, 2); for (let i = 0; i < 11; i++) { const a = 0.18 + i * 0.279; orb(g, X + Math.cos(a) * rx * 1.0, Y + 2.4 + Math.sin(a) * ry * 1.04, 0.75, 0.7, k.ink, 0, i); }
    orb(g, X, Y + q * 0.4, rx * 0.95, ry * 0.93, d.kick > 0.05 ? '#FBF3E0' : '#F1E6CE', 0, 3); const ringing = Math.max(d.kick, d.snare * 0.6); g.save(); g.globalAlpha *= 0.3 + ringing * 0.7; loop(g, round(X, Y + q * 0.4, rx * (0.5 + q * 0.14), ry * (0.46 + q * 0.14), 0, 4), k.accent, 0.8 + ringing * 0.5); g.restore();
  }, 1, c.kit);
  self(p, c, () => {
    const s0: P = [sh[0] - 11.6, y + 6 + b * 2], s1: P = [sh[0] + 11.6, y + 6 + b * 2], pat = b * Math.max(0, Math.sin(p.bow * Math.PI * 5)) * 2;
    const h0 = mixP(mixP([-20, -33.4], [-26, -52], l0), [x - 7, y + 18 - pat], b), h1 = mixP(mixP([17, -33.4], [22, -54], l1), [x + 7, y + 18 + pat], b);
    strike(p, s0, h0, mixP(swing(h0, 0.8, -1.5, lerp(14, 16.6, l0), l0), [x - 15, y + 24], b), -1, l0 * (1 - b), 'bachi'); strike(p, s1, h1, mixP(swing(h1, 2.26, 4.6, lerp(14, 16.6, l1), l1), [x + 15, y + 24], b), 1, l1 * (1 - b), 'bachi');
  });
}
/** Rolling in: a ball with a face tucked in and the tail wrapped round. */
function ball(p: Part, x: number, spin: number): void {
  const { g } = p, r = 15; ground(p, x - 13, x + 14, 0.6, 3);
  turn(g, x, -r, spin, () => { orb(g, 0, 0, r, r * 0.96, BODY, 0, 2); blob(g, [[-4, -12], [6, -11], [11, -4], [7, 4], [-1, 3], [-6, -4]], PALE); for (const m of [-1, 1]) blob(g, [[2 + m * 1.6, -5], [2 + m * 4.4, -8], [2 + m * 7.6, -4.4], [2 + m * 6, -1.6]], DARK); orb(g, 2, -2, 1.6, 1.2, '#1F1916'); tube(g, [[9, 9], [-3, 13.6], [-13, 5], [-13.6, -6]], [6, 11, 10, 3], SHADE); tube(g, [[-13.4, 1], [-13.8, -4], [-12.4, -9]], [9, 7, 2], DARK); });
}
export function tanuki(p: Part): void {
  const draw = p.sc === 'bistro' ? bistro : p.sc === 'fest' ? fest : isekai; if (p.on >= 1 || p.s.still) { draw(p, AT_REST); return; }
  // the kit stands up like a page in a pop-up book while he rolls in behind it; then he hops up into place
  const roll = 0.52, e = ease((p.on - 0.12) / 0.4), kit = Math.max(0.01, e + Math.sin(e * Math.PI) * 0.08);
  if (p.on < roll) { const x = lerp(-82, 0, ease(p.on / roll)); ball(p, x, x / 15); draw(p, { kit, me: false, hop: 0, give: 0 }); return; }
  const t = (p.on - roll) / (1 - roll), hop = t < 0.55 ? Math.sin((t / 0.55) * Math.PI) * 17 : 0, give = t < 0.16 ? lerp(0.5, -0.1, ease(t / 0.16)) : t < 0.55 ? lerp(-0.1, 0, (t - 0.16) / 0.39) : Math.sin(((t - 0.55) / 0.45) * Math.PI * 2) * 0.09 * (1 - t) * 2.2;
  draw(p, { kit: 1, me: true, hop, give });
}
