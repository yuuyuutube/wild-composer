/** Listeners seen from behind, their tables and cups, and what waits on an empty stage. */
import { K, at, between, blob, calm, clamp, ease, mix, plank, ribbon, rnd, stroke, swing, type G, type P, type Room } from './bistro-kit';
import { arrive } from './ink';
import type { Stage } from './stage';

interface Guest { narrow: [number, number, number]; wide: [number, number, number]; who: 'rabbit' | 'dog' | 'bun' | 'mouse' | 'cap' | 'deer'; coat: string; fur: string; nod: number; reach: number }
/** In order of arrival. [x, neck y, size]; each has its own way of nodding and clapping. */
const GUESTS: Guest[] = [
  { narrow: [-116, 35, 0.86], wide: [-202, 27, 1.06], who: 'dog', coat: mix(K.cool, K.ink, 0.22), fur: mix(K.wash2, K.warm, 0.3), nod: 1, reach: 0.7 },
  { narrow: [121, 39, 0.82], wide: [175, 30, 1], who: 'rabbit', coat: mix(K.warm, K.wash2, 0.5), fur: mix(K.paper, '#ffffff', 0.35), nod: 0.62, reach: 1 },
  { narrow: [-37, 45, 0.74], wide: [-104, 33, 0.94], who: 'bun', coat: mix(K.wash2, K.ink, 0.42), fur: mix(K.ink, K.wash2, 0.26), nod: 0.8, reach: 0.5 },
  { narrow: [38, 46, 0.76], wide: [79, 38, 0.92], who: 'cap', coat: mix(K.cool, K.wash2, 0.42), fur: mix(K.wash2, K.ink, 0.5), nod: 0.45, reach: 0.2 },
  { narrow: [158, 41, 0.8], wide: [222, 24, 1.1], who: 'mouse', coat: mix(K.accent, K.ink, 0.34), fur: mix(K.wash2, K.cool, 0.36), nod: 1.2, reach: 0.6 },
  { narrow: [-160, 38, 0.8], wide: [-262, 38, 1.1], who: 'deer', coat: mix(K.wash2, K.ink, 0.25), fur: mix(K.wash2, K.warm, 0.45), nod: 0.5, reach: 0.8 },
];
/** Beats 2 and 4: a small lift, then the head drops onto the beat. */
export function nodding(beat: number | null, late: number): number {
  if (beat === null) return 0; const u = (((beat - late + 1) % 2) + 2) % 2; // 0 on beats 2 and 4
  return u > 1.6 ? -0.28 * Math.sin((u - 1.6) / 0.4 * Math.PI) : u < 0.14 ? ease(u / 0.14) : u < 1.1 ? 1 - ease((u - 0.14) / 0.96) : 0;
}
export function guests(g: G, r: Room, s: Stage): void {
  const here = 0.45 + s.crowd * 5.6;
  for (let i = GUESTS.length - 1; i >= 0; i--) {
    const q = GUESTS[i], x = between(r, q.narrow[0], q.wide[0]), y = between(r, q.narrow[1], q.wide[1]), k = between(r, q.narrow[2], q.wide[2]), a = clamp(here - i);
    if (x + 40 * k < r.left || x - 40 * k > r.right) continue;
    const nod = s.still ? 0 : nodding(s.beat, rnd(i, 170) * 0.07) * q.nod;
    at(g, x, y, () => {
      if (a > 0) { if (s.still) g.globalAlpha = a; at(g, 0, s.still ? 0 : (1 - arrive(a)) * 170, () => person(g, q, s, nod, i)); g.globalAlpha = 1; }
      chair(g, i, a);
    }, 0, k);
  }
}
function chair(g: G, i: number, a: number): void {
  const c = mix(K.ink, K.wash2, 0.24), hoop: P[] = [[-21, 230], [-20.6, 150], [-20, 95], [-19.4, 66], [-17, 47], [-8, 34.6], [4, 33.6], [15, 42], [19, 62], [20, 95], [20.6, 150], [21, 230]], inner: P[] = [[-12, 230], [-11.8, 150], [-11.6, 100], [-11, 74], [-7.6, 57], [0.6, 50], [8.6, 56.4], [11.4, 74], [11.8, 100], [12, 150], [12.2, 230]];
  stroke(g, hoop, c, 3 + rnd(i, 172) * 0.5); stroke(g, inner, c, 2); void a;
}
function person(g: G, q: Guest, s: Stage, nod: number, i: number): void {
  const up = ease((s.bow - 0.25 - rnd(i, 174) * 0.25) / 0.3), coat = q.coat, shade = mix(coat, K.ink, 0.24), beat = s.still ? 0.2 : Math.abs(Math.sin(s.time * (7.2 + rnd(i, 175) * 1.6) + i * 1.9)), sway = calm(s, Math.sin(s.time * 0.5 + i * 0.8) * 0.4);
  const cheer = q.who === 'rabbit' || q.who === 'deer', human = q.who === 'bun' || q.who === 'cap';
  if (up > 0) for (const d of [-1, 1]) { // arms come up from the lap, beyond the head: some clap, some wave
    const hx = cheer ? d * (30 + beat * 5) + 2 : d * (4.6 + beat * 8) + q.reach * 3, hy = 46 - up * (cheer ? 74 + (d > 0 ? 8 : 0) : 77 + q.reach * 12), ex = d * (cheer ? 31 : 27), ey = 44 - up * (cheer ? 32 : 42);
    ribbon(g, [[d * 19, 32], [(d * 19 + ex) / 2 + d * 2, (32 + ey) / 2 + 1], [ex, ey], [(ex + hx) / 2 + d * (cheer ? 0.5 : 2.4), (ey + hy) / 2], [hx + d * 0.8, hy + 6]], (k) => 14 - k * 5.4, coat);
    at(g, hx, hy, () => hand(g, human ? mix(K.paper, K.wash2, 0.42) : q.who === 'rabbit' ? mix(q.fur, K.wash2, 0.16) : mix(q.fur, K.paper, 0.12), human), d * (cheer ? 0.3 + beat * 0.18 : 0.1 + beat * 0.2), -d, 1);
  }
  at(g, sway, nod * 0.7, () => {
    const broad = q.who === 'cap' ? 1.12 : q.who === 'mouse' ? 0.86 : q.who === 'bun' ? 0.9 : 1;
    blob(g, ([[-6, 2], [-16, 8], [-26, 17], [-30, 36], [-29, 68], [-30, 110], [-32, 170], [-33, 236], [34, 236], [33, 170], [31, 110], [29.4, 66], [31, 38], [25.6, 16.6], [15, 7.6], [6, 2]] as P[]).map(([x, y]) => [x * broad, y]), coat);
    stroke(g, [[-20.6 * broad, 34], [-19.4 * broad, 56], [-21 * broad, 92]], shade, 1.3); stroke(g, [[21 * broad, 32], [20 * broad, 58], [21.6 * broad, 94]], shade, 1.3);
    head(g, q, nod, coat, shade);
  });
}
/** Seen from the back: an open hand with a thumb, or a paw with three round toes. */
function hand(g: G, c: string, human: boolean): void {
  if (human) { for (const [x, y, a] of [[-3, -6, -0.2], [-0.9, -8, -0.05], [1.4, -7.8, 0.08], [3.4, -6, 0.24]]) stroke(g, [[x * 0.8, -1], [x + a * 6, y - 2.4]], c, 2.2); stroke(g, [[3, 2], [6.6, -2.4]], c, 2.3); blob(g, [[-3.8, 5], [-4.2, -1.4], [-1, -4], [3, -3.4], [4.4, 0.6], [3.4, 5.6]], c); }
  else { blob(g, [[-4, 6], [-5.2, -1], [-5, -5], [-3, -6.4], [-1.6, -5], [0, -8], [2.2, -6.6], [2.8, -4.6], [5, -5], [5.8, -1.6], [4.4, 6]], c, 0.9); }
}
function head(g: G, q: Guest, nod: number, coat: string, shade: string): void {
  const f = q.fur, dark = mix(f, K.ink, 0.26), pale = mix(f, K.paper, 0.3), skin = mix(K.paper, K.wash2, 0.42);
  blob(g, [[-6, 9], [-6.4, 0], [-5, -6], [5.4, -6], [6.4, 0], [6.4, 9]], q.who === 'bun' || q.who === 'cap' ? mix(skin, K.wash2, 0.25) : dark);
  at(g, 0, nod * 2.6, () => {
    if (q.who === 'rabbit') { ear(g, [[-6, -22], [-11, -34], [-13, -49], [-9.4, -56], [-5, -50], [-2, -36], [-1, -24]], f, nod * -0.05); ear(g, [[1, -23], [3, -36], [8, -47], [14, -50], [21, -43], [22.6, -36], [17, -39.6], [12.4, -37], [8.4, -23]], dark, nod * 0.07); blob(g, [[-11.6, -10], [-10, -20], [-3.4, -25.6], [4, -25.4], [10.4, -19.6], [12.2, -9], [8, 0], [0, 2.4], [-7.8, 0.6]], f); }
    else if (q.who === 'dog') { blob(g, [[-13, -11], [-11, -21.4], [-4, -26.4], [5, -26], [12, -20.4], [13.6, -9.6], [8.6, 0], [0, 2.6], [-8.6, 0.6]], f); ear(g, [[-9, -24], [-15.6, -23], [-20, -14], [-20.6, -3], [-16.4, 1.6], [-12, -4], [-9.4, -14]], dark, nod * 0.1); ear(g, [[9.4, -23.6], [16, -22], [19.6, -12], [18.4, -1.6], [14.4, 2.4], [11.4, -4], [9.6, -13.6]], dark, nod * -0.1); blob(g, [[-3, -26], [2, -26.4], [3, -14], [0.6, -5], [-2, -13]], pale); }
    else if (q.who === 'mouse') { ear(g, [[-7, -17], [-15, -16.4], [-21, -23.4], [-19.6, -33], [-11.4, -36], [-5, -30], [-3.6, -22]], f, nod * -0.05); ear(g, [[5, -20], [6, -30], [13, -36.6], [21, -32], [21.4, -22.6], [15, -16.6], [7.6, -16]], f, nod * 0.05); blob(g, [[-16.4, -22], [-15, -29], [-10, -31], [-7.6, -25], [-10.4, -19.6]], mix(f, K.paper, 0.22)); blob(g, [[8, -25], [11.6, -31], [16.8, -28], [16.6, -22], [11, -19.8]], mix(f, K.paper, 0.22)); blob(g, [[-10.6, -9], [-9, -18], [-3, -23], [3.4, -23], [9.4, -17.6], [10.8, -8.6], [6.8, 0], [0, 2.4], [-7, 0.4]], f); }
    else if (q.who === 'deer') { for (const d of [-1, 1]) { stroke(g, [[d * 4, -22], [d * 7, -33], [d * (d > 0 ? 13 : 15), -40], [d * 13, -51]], mix(K.wash2, K.ink, 0.42), 2.3); stroke(g, [[d * 8, -35], [d * 5, -42], [d * 6.4, -47]], mix(K.wash2, K.ink, 0.42), 1.8); ear(g, [[d * 8, -19], [d * 15, -24.6], [d * 24, -24], [d * 20, -17], [d * 12, -13]], dark, 0); } blob(g, [[-10, -10], [-9.4, -20], [-4, -25.6], [4, -25.6], [9.6, -19.6], [10.4, -9.4], [7, 0], [0, 2.4], [-7, 0.4]], f); }
    else if (q.who === 'bun') { for (const d of [-1, 1]) blob(g, [[d * 10.6, -13], [d * 14, -14.6], [d * 14, -8.6], [d * 10.8, -6.4]], skin); blob(g, [[-11.4, -11], [-10.6, -20.6], [-4, -26], [4, -26], [11, -20], [11.8, -10], [7.6, -2], [0, 0.4], [-7.4, -2]], f); at(g, 2.6, -27, () => { blob(g, [[-8, 0], [-6.4, -6.8], [0.6, -9], [7.4, -5.6], [8, 1], [2.6, 5], [-5, 4.4]], mix(f, K.ink, 0.12)); stroke(g, [[-4.6, 0.6], [-1, -4.4], [4, -4], [4.4, 0.4], [0.6, 1.6]], mix(f, K.wash, 0.32), 0.9); }); stroke(g, [[-12.6, -24.4], [-6, -26]], K.warm, 1.5); stroke(g, [[10.6, -30.6], [18, -32.6]], K.warm, 1.5); stroke(g, [[-8, -12], [-5, -19], [0, -22.4]], mix(f, K.wash, 0.28), 0.9); }
    else { for (const d of [-1, 1]) blob(g, [[d * 11, -14], [d * 15, -15.4], [d * 14.6, -8], [d * 11, -6.4]], skin); blob(g, [[-11.8, -13], [-10.4, -5], [-5, -0.4], [0, 0.2], [5.4, -0.6], [10.8, -5.4], [12, -13], [9, -22], [-9, -22]], f); blob(g, [[-14.6, -16], [-15.6, -23], [-8, -30], [3, -31.4], [14, -27], [18, -20.4], [13.6, -15.6], [0, -13.6]], mix(K.wash2, K.warm, 0.18)); stroke(g, [[-13.6, -16.4], [0, -14.4], [13.6, -16.2]], mix(K.wash2, K.ink, 0.35), 1.6); blob(g, [[-1.2, -31], [0.6, -33.6], [2.6, -31.2]], mix(K.wash2, K.ink, 0.2)); }
  }, nod * 0.02, 1, 1 - nod * 0.045);
  // what each one wears round the neck
  if (q.who === 'rabbit') { blob(g, [[-12, 6], [-9, 0], [0, 2.4], [9.6, 0], [12.6, 6], [6, 11], [-6, 11.4]], mix(K.paper, K.wash, 0.4)); blob(g, [[3, 8], [9, 9], [11, 26], [5, 27.6]], mix(K.paper, K.wash, 0.62)); }
  else if (q.who === 'bun') blob(g, [[-23, 15], [-12, 5], [0, 7.4], [12, 5], [24, 15.6], [15, 25], [3, 45], [-2, 45.6], [-15, 26]], mix(K.accent, K.wash2, 0.34));
  else if (q.who === 'cap') blob(g, [[-15, 12], [-10, 6], [0, 8], [10.4, 6], [15.4, 12], [0, 16]], shade);
  else if (q.who === 'dog') { blob(g, [[-13, 8], [-9, 1.4], [0, 4.2], [9, 1.4], [13.4, 8], [0, 12.4]], mix(K.accent, K.wash2, 0.1)); }
  else blob(g, [[-10.6, 8], [-7.6, 2], [0, 4.4], [7.8, 2], [10.8, 8], [0, 11.4]], mix(coat, K.paper, 0.3));
}
const ear = (g: G, ps: P[], fill: string, turn: number) => at(g, ps[0][0], ps[0][1], () => blob(g, ps.map(([x, y]) => [x - ps[0][0], y - ps[0][1]]), fill), turn);

/* ───────── tables ───────── */
export interface Cup { x: number; y: number }
export const tableAt = (r: Room, side: 0 | 1): [number, number, number] => (side ? [between(r, 78, 128), between(r, 43, 42), between(r, 0.8, 1)] : [between(r, -77, -154), between(r, 42, 40), between(r, 0.78, 1)]);
export const steamFrom = (r: Room, who: 0 | 1): P => { const [x, y, k] = tableAt(r, who); return [x + (who ? -15 : 14) * k, y - 9 * k]; };
/** The skin of a drink shivers when the kick lands. */
const shiver = (s: Stage, n: number, x: number) => (s.still ? 0 : Math.sin(x * 1.5 + (1 - s.drums.kick) * 13 + n) * s.drums.kick * 0.75);

export function tables(g: G, r: Room, s: Stage): void {
  let [x, y, k] = tableAt(r, 0);
  at(g, x, y, () => { // cloth table: candle in a bottle, coffee
    const cloth = mix(K.paper, K.wash, 0.2), fold = mix(cloth, K.wash2, 0.34);
    stroke(g, [[-2, 30], [-1, 130]], mix(K.ink, K.wash2, 0.3), 5);
    blob(g, [[-36, 0], [-40, 22], [-36, 44], [-27, 38], [-19, 49], [-6, 43], [6, 51], [18, 43], [28, 48], [35, 37], [41, 41], [40, 20], [37, 0]], mix(cloth, K.wash, 0.45), 0.8);
    for (const [fx, l] of [[-27, 32], [-13, 38], [4, 43], [17, 35], [31, 32]]) { g.beginPath(); g.moveTo(fx - 0.8, 4); g.quadraticCurveTo(fx + 1.4, l * 0.5, fx - 3, l); g.quadraticCurveTo(fx + 5, l * 0.55, fx + 1.2, 4); g.closePath(); g.fillStyle = fold; g.fill(); }
    blob(g, [[-37, 0.4], [-26, -5.6], [-3, -8], [22, -6.6], [37.6, -0.6], [27, 5.4], [2, 7.6], [-25, 6]], cloth);
    candle(g, s); saucer(g, 14, -0.4, mix(K.cool, K.wash, 0.3)); coffee(g, s, 14, -1, K.paper, 0);
  }, 0, k);
  [x, y, k] = tableAt(r, 1);
  at(g, x, y, () => { // marble table: wine, tea, half a croissant
    const marble = mix(K.paper, K.wash, 0.42), iron = mix(K.ink, K.wash2, 0.22);
    stroke(g, [[1, 6], [-0.6, 60], [0, 130]], iron, 4.4); stroke(g, [[-13, 7], [-6, 13], [0, 22], [7, 13], [14, 7]], iron, 2);
    blob(g, [[-36.2, 1.4], [-25, 8], [1, 10.4], [26, 8.2], [36.6, 1.2], [25, -4], [-25, -4]], mix(K.warm, K.wash2, 0.5));
    blob(g, [[-36.4, 0], [-25, -6], [0, -8.2], [25, -6.4], [36.8, -0.4], [26, 5.6], [1, 7.8], [-26, 6]], marble); stroke(g, [[-24, 2.6], [-11, 4.4], [-3, 2.2], [9, 5]], mix(marble, K.wash2, 0.3), 0.7);
    saucer(g, -15, -0.2, mix(K.warm, K.paper, 0.4)); coffee(g, s, -15, -0.8, mix(K.accent, K.paper, 0.1), 1); wine(g, s, 13, 1.6);
    blob(g, [[19, 3.4], [21, -0.4], [26, -2.2], [30.4, 0.4], [30, 3], [26, 1.4], [22.4, 4.4]], mix(K.warm, K.wash2, 0.22));
  }, 0, k);
}
const saucer = (g: G, x: number, y: number, c: string) => blob(g, [[x - 9.6, y], [x - 5, y - 2.2], [x + 4.6, y - 2.3], [x + 9.8, y - 0.1], [x + 5, y + 2.5], [x - 5, y + 2.4]], c);
function coffee(g: G, s: Stage, x: number, y: number, c: string, n: number): void {
  at(g, x, y, () => {
    stroke(g, [[5, -7.2], [9.6, -7.6], [9, -3.6], [4, -2.4]], c, 1.5); blob(g, [[-6.6, -9], [-6, -4], [-3.4, -0.4], [3.4, -0.2], [5.8, -4], [6.6, -9]], c, 0.8); blob(g, [[-6.6, -9], [-3, -10.6], [3.4, -10.6], [6.7, -9], [3.2, -7.5], [-3.2, -7.4]], mix(c, K.paper, 0.45));
    const ps: P[] = []; for (let i = 0; i <= 6; i++) ps.push([-5.2 + i * 1.74, -9.2 - Math.sin(i / 6 * Math.PI) * 0.7 + shiver(s, n, i)]); blob(g, [...ps, [3, -8], [-3, -7.9]], mix(K.wash2, K.ink, 0.5));
  });
}
function wine(g: G, s: Stage, x: number, y: number): void {
  at(g, x, y, () => {
    const glass = mix(K.paper, K.cool, 0.2); blob(g, [[-6.4, 0], [0, -1.7], [6.6, -0.1], [0, 1.7]], glass); stroke(g, [[0, -0.4], [0.2, -13]], glass, 1.2);
    g.globalAlpha = 0.62; blob(g, [[-6, -31], [-7.8, -23], [-5.4, -15.4], [0, -12.6], [5.8, -15.4], [8, -23], [6.2, -31.2], [0, -30]], glass); g.globalAlpha = 1;
    const top: P[] = []; for (let i = 0; i <= 7; i++) top.push([-7.1 + i * 2.05, -21.6 + shiver(s, 2, i) * 1.3]); blob(g, [...top, [5.2, -16], [0, -13.6], [-4.9, -15.8]], K.accent, 0.8);
    stroke(g, [[-4.6, -28], [-5.7, -23], [-4.4, -18.4]], mix(K.paper, '#ffffff', 0.4), 0.9); stroke(g, [[-6, -31], [0, -32.1], [6.2, -31.2], [0, -30], [-6, -31]], mix(K.paper, '#ffffff', 0.3), 0.6);
  });
}
function candle(g: G, s: Stage): void {
  const L = 17 - s.progress * 12, out = ease((s.bow - 0.7) / 0.2), jig = calm(s, Math.sin(s.time * 2.3) * 0.4 + swing(s.drums.snare) * 2.4), hot = 1 + s.drums.snare * 0.22;
  at(g, -14, 0, () => {
    const glass = mix(K.cool, K.wash2, 0.25), wax = mix(K.paper, K.light, 0.4);
    blob(g, [[-5.4, 0.6], [-5.8, -8], [-4.6, -13], [-2, -17], [-1.8, -21], [2, -21.1], [2.2, -17], [5, -13], [6, -8], [5.5, 0.6], [0, 1.6]], glass, 0.8);
    plank(g, -1.7, -20 - L, 3.5, L + 1, wax, 180, 0.25); blob(g, [[-2.6, -21], [2.7, -21.2], [3.6, -16 + s.progress * 3], [2.2, -14.6 + s.progress * 4], [1, -17.6], [-1.4, -16.4], [-2.8, -12.6 + s.progress * 4], [-4, -14.6]], wax, 0.8);
    if (out < 1) at(g, 0.1, -21.4 - L, () => { g.globalAlpha = 0.4; blob(g, [[-7, -4], [-3.6, -12], [2, -13.6], [7, -7], [6, 1], [0, 4], [-5.6, 1.6]], K.light); g.globalAlpha = 1; blob(g, [[-2.1, -1], [-1.6, -4.6], [jig, -9.6 * hot], [2, -4.2], [2, -0.8], [0, 0.8]], K.warm); blob(g, [[-0.9, -1], [jig * 0.3, -5], [1, -1], [0, 0.2]], K.light); }, 0, 1 - out);
    else stroke(g, [[0, -20 - L], [0.4, -23 - L]], K.ink, 0.6);
  });
}
/** Our own table, closest to us: mostly under the interface, a warm edge when it is open. */
export function ourTable(g: G, r: Room, s: Stage): void {
  const y = between(r, 98, 92); if (y - 12 > r.floor) return;
  const top = mix(K.wash2, K.warm, 0.16), x = between(r, 6, -14);
  const slab = (o: number, c: string) => { g.beginPath(); g.moveTo(x - 97 - o, y + 160); g.lineTo(x - 95 - o, y + 40 + o); g.bezierCurveTo(x - 94, y + 8 + o, x - 48, y - 5 + o, x + 4, y - 5 + o); g.bezierCurveTo(x + 56, y - 4 + o, x + 97, y + 9 + o, x + 99 + o, y + 42); g.lineTo(x + 102 + o, y + 160); g.closePath(); g.fillStyle = c; g.fill(); };
  slab(2.6, mix(top, K.ink, 0.3)); slab(0, top);
  for (let i = 0; i < 5; i++) { const q = -60 + i * 29 + rnd(i, 190) * 8; stroke(g, [[x + q * 0.8, y + 5 + Math.abs(q) * 0.09], [x + q * 0.95, y + 40], [x + q * 1.02, y + 110]], mix(top, K.ink, 0.14), 0.7 + rnd(i, 191) * 0.6); }
  at(g, x + 34, y + 20, () => { saucer(g, 0, 0, K.paper); coffee(g, s, 0, -0.6, mix(K.cool, K.wash, 0.18), 3); }, 0, 2);
  at(g, x - 36, y + 24, () => { blob(g, [[-20, 6], [-12, -8], [19, -5], [22, 9], [2, 13]], mix(K.paper, K.wash, 0.16), 0.3); stroke(g, [[-10, 2], [2, 3.4], [15, 3]], mix(K.wash2, K.ink, 0.1), 1.2); blob(g, [[13, 1.4], [19, 0.6], [22, 3], [18, 5.4], [13, 4.6]], mix(K.wash2, K.ink, 0.1)); }, -0.12);
}

/** Two breaths of steam remember the last seconds of the tune: what the lead just played is still rising. */
interface Trail { t: number[]; heron: number[]; frog: number[] }
const trails = new WeakMap<object, Trail>();
export function remember(g: G, s: Stage): Trail {
  let m = trails.get(g.canvas); const n = m ? m.t.length : 0;
  if (!m || (n && (s.time < m.t[n - 1] || s.time - m.t[n - 1] > 0.6))) { m = { t: [], heron: [], frog: [] }; trails.set(g.canvas, m); }
  if (!m.t.length || s.time > m.t[m.t.length - 1]) { m.t.push(s.time); m.heron.push(s.pulse.heron.pitch); m.frog.push(s.pulse.frog.pitch); if (m.t.length > 420) { m.t.splice(0, 120); m.heron.splice(0, 120); m.frog.splice(0, 120); } }
  return m;
}
function past(m: Trail, who: 'heron' | 'frog', t: number): number {
  const T = m.t; let a = 0, b = T.length - 1; if (t <= T[0]) return m[who][0]; if (t >= T[b]) return m[who][b];
  while (b - a > 1) { const c = (a + b) >> 1; if (T[c] <= t) a = c; else b = c; } return m[who][a] + (m[who][b] - m[who][a]) * (t - T[a]) / (T[b] - T[a]);
}
export function steam(g: G, r: Room, s: Stage): void {
  const m = remember(g, s);
  ([['heron', 1], ['frog', 0]] as const).forEach(([who, side]) => {
    const [x, y] = steamFrom(r, side), p = s.pulse[who], live = s.on[who] * (s.beat === null ? 0 : 1), H = (side ? 66 : 46) * (0.82 + 0.3 * live * p.pitch), ps: P[] = [];
    for (let i = 0; i <= 14; i++) { const k = i / 14, pit = s.still ? 0.5 : past(m, who, s.time - k * 1.9), drift = Math.sin(k * 5.2 - calm(s, s.time * 0.9) + side * 2) * (2 + k * 5); ps.push([x + drift - (side ? 17 : -5) * k + (pit - 0.5) * 34 * live * Math.sqrt(k) * (1 - k * 0.3), y - k * H]); }
    g.globalAlpha = 0.34 + live * (0.16 + p.hold * 0.14 + p.hit * 0.2);
    ribbon(g, ps, (k) => (0.9 + Math.sin(Math.min(1, k * 1.15) * Math.PI) * (3.4 + p.hit * live * 1.6)) * (1 - k * 0.55), mix(K.paper, side ? K.light : '#ffffff', 0.5)); g.globalAlpha = 1;
  });
}

/* ───────── what waits for the players ───────── */
export function waiting(g: G, s: Stage, spot: (who: 'cat' | 'bear' | 'tanuki' | 'heron' | 'frog') => P): void {
  const gone = (who: 'cat' | 'bear' | 'tanuki' | 'heron' | 'frog', draw: () => void) => { const a = 1 - ease(s.on[who] / 0.45); if (a <= 0) return; g.save(); const [x, y] = spot(who); g.translate(x, y + (1 - a) * 3); g.globalAlpha = a; draw(); g.restore(); };
  const wood = mix(K.wash2, K.ink, 0.3), dark = mix(K.wash2, K.ink, 0.55);
  gone('cat', () => { // a closed-up evening piano: runner on the lid, metronome, keys showing
    const body = mix(mix(K.accent, K.warm, 0.48), K.wash2, 0.3), panel = mix(body, K.ink, 0.36), lid = mix(body, K.paper, 0.18);
    plank(g, -34, -64, 67, 61, body, 200, 0.5); plank(g, -29, -56, 27.5, 15, panel, 201, 0.5); plank(g, 1.6, -56, 26.4, 15, panel, 202, 0.5); plank(g, -29, -25, 57, 18, panel, 203, 0.5);
    plank(g, -36, -38, 71, 9.6, lid, 204, 0.4); plank(g, -32, -35.6, 63, 5, mix(K.paper, K.light, 0.3), 205, 0.25); for (let i = 0; i < 24; i++) if (![2, 6].includes(i % 7)) plank(g, -30.6 + i * 2.52, -35.6, 1.3, 2.9, mix(K.ink, K.wash2, 0.12), 210 + i, 0.12);
    for (const x of [-34.6, 28]) plank(g, x, -29, 6, 29, mix(body, K.ink, 0.12), 240 + x, 0.4); for (const x of [-4, 2]) blob(g, [[x - 1.8, -4], [x + 1.8, -4], [x + 1.6, 0.6], [x - 1.7, 0.7]], K.warm, 0.5); plank(g, -37, -67.4, 73, 4.6, lid, 206, 0.5);
    g.beginPath(); g.moveTo(-4, -67.6); g.lineTo(27, -67.8); g.lineTo(26.6, -57); g.quadraticCurveTo(19, -53.4, 11.4, -52.4); g.quadraticCurveTo(3, -54, -4.2, -57.6); g.closePath(); g.fillStyle = mix(K.accent, K.wash2, 0.22); g.fill(); stroke(g, [[-2.6, -59.4], [11.4, -55], [25.4, -59]], mix(K.paper, K.accent, 0.3), 0.8);
    g.beginPath(); g.moveTo(-26, -67.4); g.lineTo(-20.4, -84.6); g.lineTo(-16.6, -84.8); g.lineTo(-10.8, -67.6); g.closePath(); g.fillStyle = mix(K.wash2, K.ink, 0.5); g.fill(); stroke(g, [[-18.4, -70], [-16, -82]], K.warm, 0.9); blob(g, [[-18, -78.4], [-16, -79.4], [-15.2, -76.8], [-17.2, -75.8]], K.warm, 0.5);
  });
  gone('bear', () => { // the bass in its case, leaning on the wall
    g.rotate(-0.07); blob(g, [[-15, -2], [-18.6, -14], [-16, -27], [-11.4, -35], [-14.4, -46], [-10, -58], [-4.6, -64], [-4, -88], [-1.6, -97], [3, -97], [5.4, -88], [5.6, -64], [11, -58], [15, -46], [12, -35], [17, -27], [19.4, -13], [15, -1.4], [0, 1]], dark);
    stroke(g, [[-11, -6], [-13.6, -15], [-11, -26]], mix(dark, K.wash, 0.3), 1.1); for (const y of [-14, -47]) plank(g, 10.4, y, 5, 3, K.warm, 205 - y, 0.3); stroke(g, [[1, -58], [3.6, -51], [1, -45]], K.warm, 1.6);
  });
  gone('tanuki', () => { // a drum on its side, sticks laid across the small one
    const hoop = mix(K.cool, K.wash2, 0.18), skin = mix(K.paper, K.light, 0.35);
    stroke(g, [[-15, -5], [-20, 1]], dark, 1.8); stroke(g, [[14, -5], [19.6, 1]], dark, 1.8);
    blob(g, [[-19, -19], [-15.4, -32], [-4, -38.6], [9, -36.4], [18.4, -25], [18, -11], [8.6, -1], [-5, 0.2], [-16, -7]], hoop); blob(g, [[-15.6, -19], [-12.4, -29.6], [-3, -35], [7.6, -33], [15.2, -24], [14.8, -12], [7, -4], [-4.4, -3], [-13, -8.6]], skin);
    blob(g, [[0, -28], [2.4, -22.4], [8, -21], [4, -16.8], [4.4, -11], [-0.4, -13.8], [-5.6, -11.4], [-4.4, -17], [-8, -21.4], [-2.6, -22.6]], mix(K.warm, K.paper, 0.1), 0.35); for (const a of [-2.6, -0.5, 0.75, 2.45]) { const c = Math.cos(a), n = Math.sin(a); stroke(g, [[c * 15.2 - 0.3, -19 + n * 15.8], [c * 20, -19 + n * 20.4]], K.warm, 2.1); }
    blob(g, [[19, -16.6], [19.6, 0], [31, 1.8], [42, 0], [42.6, -16.6]], mix(K.accent, K.wash2, 0.2), 0.5); for (const x of [24, 31, 37.4]) stroke(g, [[x, -13], [x + 0.2, -1.4]], mix(K.warm, K.paper, 0.2), 1); blob(g, [[18.4, -17], [24, -19.8], [37, -20], [43.2, -17], [37, -14], [24, -13.8]], skin); stroke(g, [[17, -20], [30, -17.4], [44.6, -19.4]], wood, 1.5); stroke(g, [[20, -16.8], [31, -18.8], [42, -23]], mix(wood, K.wash, 0.3), 1.5);
  });
  gone('heron', () => { // an open case with a red lining, waiting for whoever takes the lead
    const lining = mix(K.accent, K.wash2, 0.12);
    g.beginPath(); g.moveTo(-24, -3); g.lineTo(-27, -23); g.quadraticCurveTo(-27.6, -30, -20, -30.4); g.lineTo(23, -31); g.quadraticCurveTo(29.6, -30.6, 29, -24); g.lineTo(26, -3); g.closePath(); g.fillStyle = dark; g.fill();
    g.beginPath(); g.moveTo(-21, -4); g.lineTo(-23.6, -23); g.quadraticCurveTo(-23.8, -26.8, -19, -27); g.lineTo(21.6, -27.6); g.quadraticCurveTo(25.6, -27.4, 25.2, -23); g.lineTo(22.6, -4); g.closePath(); g.fillStyle = lining; g.fill();
    stroke(g, [[-22.6, -13.6], [0, -10.8], [24, -14]], mix(lining, K.ink, 0.25), 0.9); at(g, -6, -17, () => { plank(g, -6, -6, 12, 13, mix(K.paper, K.wash, 0.15), 250, 0.4); for (const y of [-2.6, 0.6, 3.6]) stroke(g, [[-3.6, y], [0, y + 0.4], [3.4, y - 0.2]], K.wash2, 0.6); }, -0.13); at(g, 9, -18, () => plank(g, -5, -5, 10, 8, mix(K.warm, K.paper, 0.3), 251, 0.4), 0.16);
    g.beginPath(); g.moveTo(-24, -4); g.lineTo(26, -4); g.lineTo(31, 3); g.lineTo(-29, 3); g.closePath(); g.fillStyle = mix(lining, K.ink, 0.28); g.fill();
    g.beginPath(); g.moveTo(-30, 2); g.quadraticCurveTo(1, 3.4, 32, 2); g.lineTo(31, 9); g.quadraticCurveTo(30.4, 11, 27, 11); g.lineTo(-25, 11.2); g.quadraticCurveTo(-29, 11, -29.2, 8.6); g.closePath(); g.fillStyle = mix(dark, K.wash2, 0.24); g.fill();
    stroke(g, [[-6, 5], [-5, 8.6], [1, 9.4], [7, 8.6], [8, 5]], mix(dark, K.ink, 0.3), 1.6); for (const x of [-19, 19]) plank(g, x, 2.4, 4, 4, K.warm, 252 + x, 0.3);
  });
  gone('frog', () => { // a three-legged stool, and a stand with the page already open
    for (const [a, b] of [[-7, -11], [0.6, 1], [7, 11.6]]) stroke(g, [[a, -22], [b, 1]], wood, 2.3); stroke(g, [[-9, -9], [0, -7.4], [9.6, -9.4]], wood, 1.4); blob(g, [[-12, -23], [-6, -26], [6, -26.2], [12.6, -23], [6, -19.6], [-6, -19.5]], mix(K.warm, K.wash2, 0.3));
    stroke(g, [[25, 1], [25.4, -34]], dark, 1.5); stroke(g, [[17, 2], [25, -7], [33, 2.4]], dark, 1.4); blob(g, [[12, -36], [14, -55], [26, -52.4], [38, -55.4], [39, -36.6], [26, -33.6]], K.paper, 0.35); stroke(g, [[26, -52], [25.8, -34.4]], mix(K.wash, K.wash2, 0.6), 0.8);
    for (let i = 0; i < 3; i++) { const y = -49 + i * 4.6; stroke(g, [[16, y - 0.4], [20, y + 0.5], [23.6, y + 0.6]], K.wash2, 0.6); stroke(g, [[28.6, y + 0.8], [32, y + 0.4], [36, y - 0.6]], K.wash2, 0.6); }
  });
}
