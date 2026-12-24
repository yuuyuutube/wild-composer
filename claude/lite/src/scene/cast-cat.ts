/** Cat: chords. Slim, near-black, white bib and paws, one ear nicked. */
import { ease, lerp, type P } from './ink';
import { CREAM, arm, blob, brush, cut, ground, lifts, lit, orb, put, stroke, strings, tube, turn, type Part } from './cast-kit';

const BODY = '#353036', DARK = '#242026', SOFT = '#565058';

function head(p: Part, x: number, y: number, a: number): void {
  const { g, k } = p, shut = p.blink || p.bow > 0.45;
  turn(g, x, y, a, () => {
    blob(g, [[2.2, -6.5], [4.6, -12.2], [7, -16.2], [8.6, -11], [9.3, -4.4]], DARK, 0.7);
    blob(g, [[-9.4, -2.5], [-9.7, -10], [-8.2, -17.6], [-6.6, -15.6], [-5.8, -15.9], [-2.6, -11.4], [0.8, -7.4], [-3, -4]], BODY, 0.6);
    blob(g, [[-7.6, -7], [-7.4, -13.4], [-2.6, -8.6], [-4.6, -6.6]], SOFT, 0.6);
    blob(g, [[-10.2, 0], [-9, -5.8], [-4, -9], [2.4, -9.2], [7.6, -7.2], [9.8, -3], [11.4, 0.9], [11, 4], [7.4, 6.6], [1, 8.2], [-6.6, 6.4]], BODY);
    blob(g, [[4, 3.2], [6.8, 0.9], [8.4, -1.6], [9.6, 0.6], [11.5, 1.6], [11, 4.2], [7.6, 6.5], [4.4, 5.8]], CREAM);
    blob(g, [[8.6, 0.8], [11.3, 0.7], [10.3, 2.4]], '#8C4B42', 0.6);
    brush(g, [[10.2, 2.4], [9.8, 4], [7.2, 4.4]], k.ink, 0.6);
    const eye = (ex: number, w: number) => { if (shut) stroke(g, [[ex - w, -1.5], [ex, -1], [ex + w, -1.5]], '#E6CF8A', 0.75); else { orb(g, ex, -1.7, w, 1.3, '#E9D28C', 0.08, ex); orb(g, ex + 0.3, -1.45, w * 0.55, 0.95, DARK); } };
    eye(2.6, 1.25); eye(7.8, 0.95);
    for (const [y0, y1] of [[2.7, 0.6], [3.9, 4.6]]) { stroke(g, [[10.4, y0], [14.5, (y0 + y1) / 2 - 0.3], [18, y1]], k.ink, 0.32); stroke(g, [[4.4, y0 + 0.4], [-1, y0], [-4.8, y1 - 0.3]], '#A79F9C', 0.28); }
  });
}
function paw(g: CanvasRenderingContext2D, x: number, y: number, a: number, k = 1): void { turn(g, x, y, a, () => { blob(g, [[-3.1, -1.8], [0.2, -2.6], [3.2, -1.4], [3.9, 0.8], [2, 2], [-1.4, 1.9], [-3.3, 0.9]], CREAM); stroke(g, [[1.4, 0.1], [2.6, 1.7]], '#A08F7E', 0.4); stroke(g, [[-0.4, 0.4], [0.5, 1.8]], '#A08F7E', 0.4); }, k); }
function tail(p: Part, root: P, ps: P[]): void {
  const wag = p.sway * 1.6 + p.air * 0.7 + p.hit * 1.4, q = ps.map(([x, y], i): P => [x + wag * ((i + 1) / ps.length) ** 2, y]);
  tube(p.g, [root, ...q], [6, 5.4, 5, 4.6, 3.6], BODY); const a = q[q.length - 2], b = q[q.length - 1]; tube(p.g, [[lerp(a[0], b[0], 0.55), lerp(a[1], b[1], 0.55)], b], [4.4, 3.6], CREAM);
}

/* ---------- bistro: the upright piano, seen from its treble end ---------- */
const PX = 0, PY = -10.6;
/** u along the keys (far → near), v into the cabinet, h up. */
const at = (u: number, v: number, h: number): P => [PX + u * 0.34 + v * 0.8, PY + u * 0.175 - v * 0.12 - h];
function piano(p: Part): void {
  const { g, k } = p, W = '#A0663F', W2 = '#7C4A30', W3 = '#5E3626', L = 58, D = 20, H = 47;
  ground(p, -8, 42, 0.8, 4);
  cut(g, [at(0, 0, 0), at(L, 0, 0), at(L, 0, H), at(0, 0, H)], W2);
  cut(g, [at(5, 0, 2.5), at(L - 5, 0, 2.5), at(L - 5, 0, 20), at(5, 0, 20)], W3);
  cut(g, [at(5, 0, 32), at(L - 5, 0, 32), at(L - 5, 0, H - 3), at(5, 0, H - 3)], W3);
  // near end panel, with a brushed grain
  cut(g, [at(L, 0, 0), at(L, D, 0), at(L, D, H), at(L, 0, H)], W);
  brush(g, [at(L, 5, 4), at(L, 6.5, 20), at(L, 4.4, 41)], W2, 0.8); brush(g, [at(L, 12, 9), at(L, 10.8, 24), at(L, 12.6, 43)], W2, 0.7, 0.6); brush(g, [at(L, 16, 3), at(L, 16.6, 15), at(L, 15.4, 28)], W2, 0.6);
  // lid
  cut(g, [at(-2, -1.6, H), at(L + 1.6, -1.6, H), at(L + 1.6, D + 1.4, H), at(-2, D + 1.4, H)], '#B97C4C');
  cut(g, [at(-2, -1.6, H), at(L + 1.6, -1.6, H), at(L + 1.6, -1.6, H - 1.8), at(-2, -1.6, H - 1.8)], W); cut(g, [at(L + 1.6, -1.6, H), at(L + 1.6, D + 1.4, H), at(L + 1.6, D + 1.4, H - 1.8), at(L + 1.6, -1.6, H - 1.8)], W2);
  // music on the desk
  cut(g, [at(17, -1.6, 30.5), at(39, -1.6, 30.5), at(38.6, 1, 43), at(17.4, 1, 43)], CREAM, 0.3); stroke(g, [at(28, -1.5, 30.8), at(28, 0.8, 42.6)], k.wash2, 0.35);
  for (const [a, b, h] of [[19.5, 26, 39.5], [19.5, 25, 36.4], [19.5, 26, 33.4], [30, 36.6, 39.5], [30, 35.6, 36.4]]) stroke(g, [at(a, -1.2, h), at((a + b) / 2, -1.2, h + 0.4), at(b, -1.2, h - 0.1)], k.ink, 0.38);
  // key bed
  const KB = 24.5;
  cut(g, [at(0, -11, KB), at(L, -11, KB), at(L, -11, KB - 4.4), at(0, -11, KB - 4.4)], W3);
  cut(g, [at(L, -11, KB + 0.4), at(L, 0, KB + 5.2), at(L, 0, KB - 4.4), at(L, -9, KB - 4.4)], '#8D5636');
  cut(g, [at(0, -11, KB), at(L, -11, KB), at(L, 0, KB), at(0, 0, KB)], '#E9DCC0', 0.2);
  g.strokeStyle = '#8B7A66'; g.lineWidth = 0.28; g.beginPath(); for (let i = 1; i < 19; i++) { const a = at((i / 19) * L, -10.8, KB), b = at((i / 19) * L, 0, KB); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); } g.stroke();
  for (let i = 0; i < 19; i++) if (![2, 6].includes(i % 7)) { const u = ((i + 1) / 19) * L; cut(g, [at(u - 0.95, -6.2, KB + 0.6), at(u + 0.95, -6.2, KB + 0.6), at(u + 0.95, 0, KB + 0.6), at(u - 0.95, 0, KB + 0.6)], DARK, 0.15); }
  cut(g, [at(L - 5, -9.4, 0), at(L - 1, -9.4, 0), at(L - 1.6, -9, KB - 4.4), at(L - 4.4, -9, KB - 4.4)], W3); cut(g, [at(L - 5.4, -10, 0), at(L - 0.6, -10, 0), at(L - 0.6, -1, 0), at(L - 0.6, -1, 2.4), at(L - 0.6, -10, 2.4), at(L - 5.4, -10, 2.4)], W3);
}
function stool(p: Part): void {
  const { g, k } = p;
  ground(p, -34, -6, 0.4, 3); for (const [a, c] of [[-27, -31.5], [-15, -10.5]]) tube(g, [[a, -17], [c, 0]], [2.6, 1.8], '#5E3626'); tube(g, [[-21, -17], [-21.6, 0.9]], [2.4, 1.7], '#7C4A30'); tube(g, [[-29, -7], [-12.4, -6.6]], [1.1, 1.1], '#5E3626');
  orb(g, -20.5, -18, 11.2, 2.7, k.accent, 0.02, 2);
}
function bistro(p: Part): void {
  const { g, k } = p, b = ease(p.bow), [l0, l1] = lifts(p), lean = p.sway * 0.6 + p.hit * 0.7;
  const sh: P = [-13 + lean + b * 5, -43 - p.air * 0.4 + b * 3.4], hd: P = [-9 + lean * 1.5 + b * 9, -56 + p.hit * 1 - p.air * 0.5 + b * 8.5];
  tail(p, [-28, -22], [[-34.5, -18], [-35.6, -9], [-31.4, -4.4], [-35.5, -0.2], [-41, -3.4]]);
  // far leg and far arm
  tube(g, [[-19, -22], [-6.5, -23.4], [-4.4, -13], [-6, -4.4]], [11, 8.6, 6, 4.4], DARK); blob(g, [[-8.6, -4.6], [-4, -5], [1.6, -2], [1.8, -0.4], [-8.4, -0.6]], '#CFC4AF');
  const key = (u: number, v: number) => at(u, v, 24.5), pu = p.odd ? 25 : 47; if (p.glow > 0.04) { g.save(); g.globalAlpha *= p.glow; for (const d of [-6.1, 0, 6.1]) cut(g, [key(pu + d - 1.4, -10.6), key(pu + d + 1.4, -10.6), key(pu + d + 1.4, -6.4), key(pu + d - 1.4, -6.4)], k.accent, 0.1); g.restore(); }
  const far = key(25, -6), fh: P = [lerp(far[0], -9, b), lerp(far[1] - 1.6 - l0 * 5.5, -26, b)];
  arm(g, [sh[0] + 2.4, sh[1] + 1], fh, 12, 13, -1, [6.4, 5.4, 4.2], DARK); paw(g, fh[0] + 0.8, fh[1], 0.25 - l0 * 0.3, 0.88);
  // body
  blob(g, [[-30, -21], [-31.4, -28], [-28, -36], [-22.6, -43 + b * 1.6], [sh[0] - 4.4, sh[1] - 4], [sh[0] + 2.8, sh[1] - 4.6], [sh[0] + 5.6, sh[1] + 2], [-9.2 + b * 2, -34], [-10, -26], [-13, -19.4], [-23, -18]], BODY);
  blob(g, [[sh[0] + 0.6, sh[1] - 4], [sh[0] + 5, sh[1] - 2.8], [sh[0] + 6, sh[1] + 2], [-8.8 + b * 2, -34], [-11, -30.4], [sh[0] + 0.8, sh[1] + 3]], CREAM);
  // near leg
  tube(g, [[-22, -23.4], [-9, -23], [-8.4, -12], [-10.6, -4]], [12.4, 9.6, 6.6, 4.8], BODY); brush(g, [[-25, -19.4], [-16, -18.2], [-8, -18.6]], DARK, 0.9);
  blob(g, [[-13.2, -4.6], [-8, -5.2], [-2, -2], [-1.6, 0.5], [-12.8, 0.6]], CREAM); stroke(g, [[-4, -1.6], [-3, 0.2]], '#A08F7E', 0.4);
  // head and bow tie
  tube(g, [[sh[0] + 0.4, sh[1]], [hd[0] - 1.5, hd[1] + 5]], [10, 9], BODY); head(p, hd[0], hd[1], 0.04 + p.sway * 0.03 + p.hit * 0.06 + b * 0.62);
  turn(g, sh[0] + 4.4 + b * 1.4, sh[1] - 3.6 + b * 0.8, 0.12 + b * 0.3, () => { blob(g, [[0, -0.7], [3.4, -2.6], [4, 0.4], [3.2, 2.4], [0, 0.9], [-3.6, 2.7], [-4.4, 0], [-3.6, -2.4]], k.accent, 0.6); orb(g, 0, 0, 1.1, 1.2, '#6F2B27'); });
  // near arm over the keys
  const near = key(47, -7), nh: P = [lerp(near[0], -6, b), lerp(near[1] - 1.6 - l1 * 6, -25, b)];
  arm(g, [sh[0] - 2.2, sh[1] + 2.4], nh, 14.5, 14.5, -1, [8.4, 6.6, 4.8], BODY, SOFT, [-0.2, -0.7]); paw(g, nh[0] + 1, nh[1], 0.3 - l1 * 0.35);
}

/* ---------- fest: standing with an electric guitar ---------- */
/** A solid-body guitar lying along +x from its bridge. Shared outline with the heron's, different build and colour. */
export function electric(p: Part, body: string, plate: string, len: number, horn: number, ring: number): void {
  const { g } = p;
  blob(g, [[-11.5, 0.6], [-10.6, -6.4], [-4.6, -8.2], [1.4, -5.6], [7 + horn, -9.2], [9.4 + horn, -6.6], [7, -2.4], [7.6, 2.6], [10.4 + horn * 0.4, 5.4], [7.4, 7.2], [1.4, 5.4], [-4.4, 8.8], [-10.2, 7]], body, 0.95);
  blob(g, [[-4, 1.2], [1.4, 3.2], [7.2, 3], [4, 5.2], [0.6, 4.4], [-4.4, 6.6], [-7, 4.2]], plate);
  cut(g, [[5, -1.7], [len, -1.15], [len, 1.15], [5, 1.7]], '#5E3B2A', 0.4); g.strokeStyle = '#C9B48E'; g.lineWidth = 0.3; g.beginPath(); for (let i = 1; i < 10; i++) { const x = len - (len - 8) * (1 - Math.pow(0.88, i)) * 1.35; g.moveTo(x, -1.3); g.lineTo(x, 1.3); } g.stroke();
  blob(g, [[len - 0.6, -1.3], [len + 2, -2.8], [len + 7.4, -2.8], [len + 8.6, -0.9], [len + 5.6, 1.6], [len - 0.6, 1.3]], body, 0.7); for (let i = 0; i < 3; i++) orb(g, len + 2.2 + i * 1.9, -3.4 + i * 0.1, 0.6, 0.9, '#D9CBAE', 0, i);
  cut(g, [[0.2, -2.1], [1.9, -2.1], [1.9, 2.1], [0.2, 2.1]], '#2C2524', 0.3); cut(g, [[-6.4, -2.2], [-5, -2.2], [-5, 2.2], [-6.4, 2.2]], '#D9CBAE', 0.3);
  strings(g, [-5.7, 0], [len + 0.4, 0], 3, 2.6, 1.6, '#F3E8CF', 0.24, ring); lit(p, [[-5.7, 0], [len, 0]], 0.8);
}
function fest(p: Part): void {
  const { g, k } = p, b = ease(p.bow), strum = p.live * (p.odd ? 1 : -1) * (1 - 2 * (1 - p.hit) * 0.5), dip = p.hit * 0.9, sw = p.sway;
  ground(p, -20, 17, 0.6, 3.4);
  const hip: P = [-2 + sw * 0.8, -27 + dip * 0.5], sh: P = [1 + sw * 1.5 + b * 4, -49 + dip - p.air * 0.4 + b * 6], hd: P = [4 + sw * 2.4 + b * 9, -61.5 + dip * 1.2 - p.air * 0.4 + b * 12];
  tail(p, [-6, -25], [[-16, -20], [-22, -10], [-29, -13], [-31, -24]]);
  // legs: weight on the near one, the far foot tapping
  tube(g, [[hip[0] + 3, hip[1] + 1], [8.4, -15], [9.4, -3.6]], [10.4, 8, 4.8], DARK); turn(g, 7.6, -0.6, -p.hit * 0.22, () => blob(g, [[-1.4, -3.4], [3, -4], [8.4, -1.4], [8.4, 0.6], [-1.6, 0.6]], '#CFC4AF'));
  tube(g, [[hip[0] - 3.4, hip[1] + 1], [-7.4, -14], [-7, -3.4]], [12, 9, 5.2], BODY); blob(g, [[-9.8, -4.2], [-5, -4.8], [1, -1.8], [1.2, 0.7], [-9.8, 0.7]], CREAM); stroke(g, [[-1.4, -1.6], [-0.4, 0.2]], '#A08F7E', 0.4);
  // torso
  blob(g, [[hip[0] - 9.4, hip[1]], [hip[0] - 7.6, hip[1] - 9], [sh[0] - 8.4, sh[1] + 5], [sh[0] - 6, sh[1] - 3], [sh[0] + 1, sh[1] - 5.4], [sh[0] + 6.6, sh[1] - 2], [sh[0] + 7.4, sh[1] + 6], [hip[0] + 7, hip[1] - 8], [hip[0] + 8.6, hip[1] + 1], [hip[0], hip[1] + 4.6]], BODY);
  blob(g, [[sh[0] - 1, sh[1] - 4.6], [sh[0] + 5.6, sh[1] - 2.4], [sh[0] + 6, sh[1] + 5], [sh[0] + 2.6, sh[1] + 11.6], [sh[0] - 0.4, sh[1] + 5]], CREAM);
  const ga = -0.3 - p.hit * 0.03 + b * 0.16, gx = -4 + sw * 1.2 + b * 2, gy = -30 + dip + b * 3.4, on = (x: number, y: number) => put(gx, gy, ga, [x, y]);
  // strap, far arm on the neck
  brush(g, [on(-10, -3), [sh[0] - 5, sh[1] + 2], [sh[0] - 1, sh[1] - 4.6]], k.accent, 2.6, 0.6);
  const fr = on(lerp(29, 17, p.pitch), 0.8), fs: P = [sh[0] + 5.4, sh[1] + 1];
  arm(g, fs, [fr[0], fr[1] + 2.4], 11, 12, 1, [7, 5.6, 4.4], DARK);
  turn(g, gx, gy, ga, () => electric(p, k.accent, CREAM, 29, 0, p.hold * 0.5 * p.live + p.hit * 0.5));
  { const f = on(lerp(29, 17, p.pitch), 0); paw(g, f[0], f[1] + 1.2, -1.2, 0.78); }
  // towel, neck, head
  tube(g, [[sh[0], sh[1]], [hd[0] - 1.5, hd[1] + 5]], [10, 9], BODY); head(p, hd[0], hd[1], sw * 0.05 + p.hit * 0.09 + b * 0.55);
  tube(g, [[sh[0] - 6.6, sh[1] + 5.4], [sh[0] - 6, sh[1] - 2.4], [sh[0] + 1, sh[1] - 2.8], [sh[0] + 6.4, sh[1] - 3], [sh[0] + 7.6, sh[1] + 6.4]], [3.6, 3.8, 4.2, 3.8, 3.4], '#7F9A98'); stroke(g, [[sh[0] + 6, sh[1] + 4.4], [sh[0] + 9.1, sh[1] + 4]], CREAM, 0.7);
  // strumming arm
  const h = on(-0.4 + strum * 0.7, lerp(-0.6 + strum * 4.4, 0, b)); arm(g, [sh[0] - 6, sh[1] + 2.4], h, 12.6, 12.4, 1, [8.2, 6.6, 4.8], BODY, SOFT, [-0.7, 0.2]); paw(g, h[0] + 0.8, h[1] + 0.2, 0.9);
}

/* ---------- isekai: a small frame harp on the lap ---------- */
function stump(p: Part): void {
  const { g, k } = p;
  ground(p, -36, 20, 0.6, 3.6);
  // seat: a rolled travelling pack on a stump
  blob(g, [[-29, -14], [-13, -15], [-4, -14], [-3.4, -5], [-1.4, 0], [-31.4, 0.4], [-29.4, -5]], '#8B6B4C', 0.7); brush(g, [[-25, -11], [-25.6, -5], [-27, -1]], '#6A4E38', 1); brush(g, [[-12, -10.4], [-11.4, -5], [-9.6, -1]], '#6A4E38', 0.9, 0.6);
  tube(g, [[-29, -17], [-16.6, -17.6], [-4.8, -16.8]], [7, 7.8, 7], k.warm); brush(g, [[-23, -20.8], [-22, -17], [-23.2, -13.8]], '#8C4630', 1); brush(g, [[-9.6, -20.6], [-8.8, -17], [-9.8, -13.8]], '#8C4630', 1);
}
function isekai(p: Part): void {
  const { g, k } = p, b = ease(p.bow), [l0, l1] = lifts(p), sw = p.sway, sh: P = [-9 + sw * 0.8 + b * 4, -41 - p.air * 0.4 + p.hit * 0.4 + b * 3], hd: P = [-5 + sw * 1.4 + b * 7, -54.5 - p.air * 0.5 + p.hit * 0.8 + b * 8];
  tail(p, [-26, -21], [[-34, -18], [-37, -8], [-32, -1.6], [-24.6, -1.4]]);
  // far leg
  tube(g, [[-13, -22], [6, -23], [8.6, -12], [6.6, -4]], [10.6, 8.4, 6, 4.4], DARK); blob(g, [[4, -4.6], [8.6, -5], [14.2, -2], [14.4, -0.4], [4.2, -0.6]], '#CFC4AF');
  // cloak behind, body
  blob(g, [[sh[0] - 5, sh[1] - 5], [sh[0] - 13, sh[1] + 7], [-32, -22], [-35, -9], [-27, -11.6], [-21, -8.6], [-16, -13], [-9, -24]], '#4A7A70');
  blob(g, [[-23, -21], [-22, -31], [sh[0] - 6, sh[1] - 2], [sh[0], sh[1] - 5.4], [sh[0] + 5.6, sh[1] - 2], [-1.8 + b * 2, -31], [-3, -22], [-13, -18.6]], BODY);
  blob(g, [[sh[0] - 0.5, sh[1] - 4.4], [sh[0] + 5, sh[1] - 2.6], [sh[0] + 5.8, sh[1] + 3], [-1.8 + b * 2, -30], [-4.4, -27], [sh[0] - 0.6, sh[1] + 4]], CREAM);
  // harp: soundbox leaning on the chest, arched neck, front pillar
  const hx = 2 + sw * 0.5, hy = -24.4 + b * 1, ha = 0.02 + b * 0.05, h = (q: P) => put(hx, hy, ha, q);
  const fh0 = h([10.4, -18.6 - 3 * p.pitch]), fh: P = [lerp(fh0[0] - l0 * 2.4, 2, b), lerp(fh0[1] - l0 * 1.4, -25, b)];
  arm(g, [sh[0] + 3.4, sh[1] + 5], fh, 11, 13, 1, [6.4, 5.2, 4], DARK);
  turn(g, hx, hy, ha, () => {
    tube(g, [[16, -1], [20.8, -14], [19.4, -28.4]], [3, 2.7, 2.6], '#8A5636');
    const ring = p.live * (p.hold * 0.25 + p.hit * 0.5); for (let i = 0; i < 8; i++) { const t = i / 7, a: P = [lerp(0.4, 14.6, t), lerp(-23, -3.4, t) + 2], c: P = [lerp(1.6, 18.4, t), lerp(-31.4, -28.8, t) + Math.sin(t * 5.4) * 2.4]; strings(g, a, c, 1, 0, 0, i % 7 === 0 ? k.warm : '#5C4A3A', 0.34, i % 4 === p.count % 4 ? ring : 0); if (i % 4 === p.count % 4) lit(p, [a, c], 0.8, k.warm); }
    tube(g, [[-1.6, -26], [4.6, -13], [15.6, -0.6]], [4.4, 7, 9.4], '#B9804F'); brush(g, [[1.2, -21], [7.2, -10.6], [15.6, -2.6]], '#8A5636', 0.9); 
    tube(g, [[-2, -26.4], [0, -33.4], [7.6, -31.4], [13.4, -26.6], [19.8, -29.4], [22, -34.2]], [4, 4.2, 3.6, 3.2, 3.6, 2.4], '#A06A41'); orb(g, 22.2, -34.6, 2.1, 1.9, '#A06A41', 0.4, 3);
    for (let i = 0; i < 3; i++) orb(g, 5.6 + i * 3.4, -10.6 + i * 3.7, 0.7, 0.9, k.warm, 0.7, i);
  });
  paw(g, fh[0], fh[1], -0.2, 0.82);
  // near leg, cloak shoulder, head
  tube(g, [[-18, -22.6], [2, -21.6], [3.4, -11], [0.6, -4]], [12, 9.4, 6.4, 4.8], BODY); blob(g, [[-2, -4.6], [3, -5.2], [9, -2], [9.4, 0.5], [-1.8, 0.6]], CREAM); stroke(g, [[7, -1.6], [8, 0.2]], '#A08F7E', 0.4);
  const nh0 = h([12.6, -7.4 - 3 * p.pitch]), nh: P = [lerp(nh0[0] - l1 * 3, 0, b), lerp(nh0[1] - l1 * 1.8, -24, b)], ns: P = [sh[0] - 3, sh[1] + 2];
  tube(g, [[sh[0], sh[1]], [hd[0] - 1.4, hd[1] + 5]], [10, 9], BODY); head(p, hd[0], hd[1], 0.06 + sw * 0.03 + p.hit * 0.04 + b * 0.62);
  const el = arm(g, ns, nh, 14, 14, 1, [8.2, 6.4, 4.8], BODY); paw(g, nh[0] + 0.4, nh[1], -0.1);
  blob(g, [[sh[0] + 4.6, sh[1] - 6], [sh[0] - 5, sh[1] - 6.4], [sh[0] - 12, sh[1] + 5], [-24, -26], [ns[0] - 1, ns[1] + 9], [el[0] + 1, el[1] - 2.4], [sh[0] + 5.4, sh[1] + 1]], '#5E9184'); brush(g, [[sh[0] - 6.4, sh[1] - 1], [sh[0] - 9.4, sh[1] + 7], [-19, -26.4]], '#3E6A61', 1);
  tube(g, [[sh[0] - 5, sh[1] - 4], [sh[0] + 1, sh[1] - 2.4], [sh[0] + 6, sh[1] - 4.6]], [4, 4.8, 3.6], k.warm);
}
export function cat(p: Part): void {
  const { g } = p, still = p.s.still, e = ease(p.on / 0.42), up = p.on >= 1 || still ? 1 : Math.max(0.01, e + Math.sin(e * Math.PI) * 0.06), rise = (draw: () => void) => { if (up === 1) draw(); else turn(g, 0, 0, 0, draw, 1, up); };
  // the furniture stands up like a page in a pop-up book; the cat drops in light: long in the air, then a small give in the knees
  if (p.sc === 'bistro') rise(() => { piano(p); stool(p); }); if (p.sc === 'isekai') rise(() => stump(p));
  const t = (p.on - 0.5) / 0.5, land = t > 0 && t < 1 && !still ? Math.exp(-t * 5) * Math.sin(t * 9) * 0.13 : 0, air = still ? 0 : Math.max(0, 1 - ease((p.on - 0.1) / 0.42));
  g.save(); g.translate(0, -85 * air * air); g.scale(1 + land * 0.8 - 0.05 * air, 1 - land + 0.1 * air);
  (p.sc === 'bistro' ? bistro : p.sc === 'fest' ? fest : isekai)(p); g.restore();
}
