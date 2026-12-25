/**
 * Ten musicians and you, cut from ink like small woodcuts. Each one is a posture first: hip, neck, head, hands and feet,
 * then a garment and hair with its own outline. The instrument belongs to the seat, so anybody can sit anywhere.
 * Everything faces right, where the music is. Pure: pose in, shapes out (SVG path data), so canvas and SVG draw the same person.
 */
import type { Seat } from '@kit/profile';
import { curve, f1, joint, limb, mix, mixP, place, rot, type P, type Pt } from './geom';

export type PersonId = 'listener' | 'echo' | 'storyteller' | 'minimalist' | 'dancer' | 'explorer' | 'romantic' | 'architect' | 'trickster' | 'guardian' | 'you';
export const PEOPLE: PersonId[] = ['listener', 'echo', 'storyteller', 'minimalist', 'dancer', 'explorer', 'romantic', 'architect', 'trickster', 'guardian', 'you'];
export type Mood = 'listen' | 'play' | 'silent' | 'offer';
export type Tool = 'keys' | 'guitar' | 'bass' | 'drums' | 'wind' | 'bow' | 'odd';
/** What a person is doing right now. Weights so that one posture can turn into another; they add up to 1. */
export interface Act { w: Record<Mood, number>; /** Where the speaker is: −1 above, 1 below. */ toward: number; /** 1 at the start of a real note, fading. */ hit: number; /** Pitch of the last note in their range, 0…1. */ pitch: number; /** Counts notes: hands take turns. */ turn: number }
export const still = (m: Mood, x: Partial<Act> = {}): Act => ({ w: { listen: 0, play: 0, silent: 0, offer: 0, [m]: 1 }, toward: 0, hit: 0, pitch: 0.5, turn: 0, ...x });
export type Fill = 'ink' | 'paper' | 'wood' | 'pale' | 'accent' | 'none';
export interface Shape { d: string; fill: Fill; /** Drawn under the fill, so half of it shows as a cut. */ line?: Fill; w?: number; body?: boolean }
export interface Figure { shapes: Shape[]; /** Where the line comes out of the instrument (box units). */ out: P; head: P }
/** The box every person is drawn in; feet on GROUND. */
export const BOX = { w: 124, h: 140 }, GROUND = 134;

/** Which instrument a melodic seat gets: some people blow, some bow. */
const VOICE_TOOL: Record<PersonId, Tool> = { listener: 'wind', echo: 'wind', storyteller: 'wind', minimalist: 'bow', dancer: 'bow', explorer: 'odd', romantic: 'bow', architect: 'bow', trickster: 'wind', guardian: 'wind', you: 'wind' };
export const toolFor = (id: PersonId, seat: Seat): Tool => (seat === 'melody' || seat === 'answer' ? VOICE_TOOL[id] : seat === 'extra' ? 'odd' : seat);
export const personOf = (id: string | null | undefined): PersonId => (id && (PEOPLE as string[]).includes(id) ? (id as PersonId) : 'you');

interface Pose { hip: P; neck: P; /** From the neck to the middle of the head. */ head: P; tilt: number; fN: P; fF: P }
/** Torso frame: (a, b) = a up the spine (0 hip, 1 neck), b units forward. */
type Frame = (a: number, b: number) => P;
interface Look {
  pose: Pose; quiet: 'sit' | 'stand';
  /** Upper arm, forearm, thigh, shin. */ bones: [number, number, number, number];
  arm: [number, number, number]; leg: [number, number, number]; foot: number;
  shoulder: [number, number]; elbow?: number; hs: number;
  /** How much the body answers a note. */ sway: number;
  coat: (f: Frame, p: Pose, sit: number, k: number) => Pt[];
  hair: Pt[][]; /** Drawn behind everything. */ back?: (f: Frame, p: Pose, k: number, head: (x: Pt[]) => Pt[]) => string[];
  /** White lines cut into the body. */ cuts: (f: Frame, p: Pose, sit: number, head: (x: Pt[]) => Pt[]) => string[];
}
const pt = (p: P, c = 0): Pt => (c ? [p[0], p[1], 1] : p);
/** Side view, facing right; the middle of the skull is 0,0. */
const SIDE: Pt[] = [[-6.6, -5], [-2, -9.2], [3.6, -8.6], [6.4, -4.6], [6.6, -1.4], [9.6, 2.2, 1], [7, 3.2], [7.4, 5.6], [6, 8.2], [2.2, 9.4], [-0.6, 7.2], [-5.4, 5], [-7.6, 0]];
const arcCut = (a: P, b: P, bow: number): string => { const m = mixP(a, b, 0.5), dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return `M${f1(a[0])} ${f1(a[1])}Q${f1(m[0] - (dy / l) * bow)} ${f1(m[1] + (dx / l) * bow)} ${f1(b[0])} ${f1(b[1])}`; };

const WHO: Record<PersonId, Look> = {
  // a hill of cloth, tipped over towards the sound
  listener: {
    pose: { hip: [36, 104], neck: [52, 66], head: [8, -9], tilt: 12, fN: [66, 132], fF: [56, 133] }, quiet: 'sit', bones: [20, 19, 22, 24], arm: [10, 8.6, 6], leg: [13, 11, 8], foot: 12, shoulder: [0.84, 0], hs: 1.1, sway: 0.6,
    coat: (f, p) => [pt(f(1.08, -5)), pt(f(1.02, 6)), pt(f(0.66, 15)), [p.hip[0] + 31, p.hip[1] - 3], [p.hip[0] + 35, p.hip[1] + 13], [p.hip[0] + 22, p.hip[1] + 24, 1], [p.hip[0] - 2, p.hip[1] + 20], [p.hip[0] - 25, p.hip[1] + 26, 1], [p.hip[0] - 21, p.hip[1] - 2], pt(f(0.6, -18)), pt(f(0.95, -12))],
    hair: [[[-7.6, 7, 1], [-10, 0], [-8, -8], [-1, -12], [5.4, -10.4], [7.6, -5.6, 1], [2, -5.6], [-1, -1.6], [-2, 5.6, 1]]],
    cuts: (f, p) => [arcCut(f(1.02, 6), f(0.86, -13), 5), arcCut([p.hip[0] + 23, p.hip[1] + 19], f(0.34, 9), 7)],
  },
  // slim, and always there twice
  echo: {
    pose: { hip: [45, 82], neck: [47, 45], head: [3, -12], tilt: 4, fN: [51, 133], fF: [40, 133] }, quiet: 'sit', bones: [20, 20, 25, 25], arm: [8, 6.6, 5], leg: [11, 8.4, 6], foot: 12, shoulder: [0.88, 0], hs: 1, sway: 1,
    coat: (f, p, s) => [pt(f(1.04, -4)), pt(f(1, 4)), pt(f(0.8, 9)), pt(f(0.4, 6.5)), pt(f(0, 9)), [p.hip[0] + 9 + s * 12, p.hip[1] + 14 - s * 9, 1], [p.hip[0] - 9, p.hip[1] + 14 - s * 6, 1], pt(f(0.1, -9)), pt(f(0.5, -7)), pt(f(0.88, -9))],
    hair: [[[-8, 2], [-9, -5], [-3, -11.4], [5, -11], [8.4, -6.4, 1], [3, -5.6], [-1.4, -2], [-2.4, 3], [-6, 6]]],
    back: (f, _p, k) => [limb([f(0.96, -2), f(0.86, -12), f(0.6, -18 - k * 5), f(0.34, -17 - k * 9)], [8, 8, 7.4, 8.4], true)],
    cuts: (f) => [arcCut(f(0.93, -8), f(0.9, 7), 3)],
  },
  // sits, wide hat, one sleeve as big as the story
  storyteller: {
    pose: { hip: [38, 102], neck: [38, 60], head: [3, -12], tilt: -7, fN: [66, 133], fF: [54, 133] }, quiet: 'sit', bones: [21, 20, 25, 27], arm: [10, 12, 15], leg: [15, 13, 10], foot: 13, shoulder: [0.86, 1], hs: 1.05, sway: 0.8,
    coat: (f, p) => [pt(f(1.03, -5)), pt(f(1, 5)), pt(f(0.74, 12)), pt(f(0.3, 12)), [p.hip[0] + 28, p.hip[1] - 7], [p.hip[0] + 33, p.hip[1] + 5], [p.hip[0] + 30, p.hip[1] + 24, 1], [p.hip[0] + 6, p.hip[1] + 20], [p.hip[0] - 20, p.hip[1] + 30, 1], [p.hip[0] - 15, p.hip[1]], pt(f(0.5, -13)), pt(f(0.9, -11))],
    hair: [[[-20, -3.4, 1], [-9, -7], [-7, -16.5], [1, -18.5], [7.4, -14], [8.4, -6.4], [19, -1.6, 1], [5, -3], [-8, -2]], [[-7.4, -3], [-10, 3], [-8, 9.4], [-4, 7], [-4, 0]]],
    cuts: (f, p, _s, h) => [curve(h([[-8.6, -6.4], [0, -7.8], [8.2, -5.8]]), true), arcCut([p.hip[0] + 27, p.hip[1] + 20], [p.hip[0] + 4, p.hip[1] + 1], 6), arcCut(f(0.96, 3), f(0.42, 8), -3)],
  },
  // one upright mark
  minimalist: {
    pose: { hip: [46, 82], neck: [46, 40], head: [1, -12.5], tilt: 0, fN: [49, 133], fF: [45, 133] }, quiet: 'stand', bones: [21, 21, 24, 24.4], arm: [7, 6, 4.6], leg: [9, 8, 6], foot: 9, shoulder: [0.9, 0], hs: 0.94, sway: 0.25,
    coat: (f, p) => [pt(f(1.03, -3.4), 1), pt(f(1.03, 3.4), 1), pt(f(0.93, 8.4)), pt(f(0.4, 8.6)), [p.hip[0] + 8.4, p.hip[1] + 37, 1], [p.hip[0] - 8.6, p.hip[1] + 38, 1], pt(f(0.4, -8.6)), pt(f(0.93, -8.6))],
    hair: [], cuts: (f, p) => [`M${f1(f(0.86, 1)[0])} ${f1(f(0.86, 1)[1])}L${f1(p.hip[0] + 0.6)} ${f1(p.hip[1] + 38)}`],
  },
  // weight on one foot, the rest swings
  dancer: {
    pose: { hip: [40, 80], neck: [49, 45], head: [1, -12], tilt: -10, fN: [72, 127], fF: [38, 133] }, quiet: 'sit', bones: [21, 21, 26, 27], arm: [7.4, 6, 4.4], leg: [13, 14, 17], foot: 11, shoulder: [0.9, 0], hs: 0.96, sway: 1.7,
    coat: (f, p) => [pt(f(1.03, -3)), pt(f(1, 4)), pt(f(0.78, 8)), pt(f(0.4, 6)), pt(f(0.02, 9)), [p.hip[0] + 9, p.hip[1] + 6], [p.hip[0] - 9, p.hip[1] + 7], pt(f(0.1, -9)), pt(f(0.44, -6)), pt(f(0.86, -8))],
    hair: [[[-7.4, 3], [-8.8, -4], [-3, -10.6], [4, -10.4], [7.4, -6, 1], [2, -5], [-2, 0], [-4, 4]]],
    back: (_f, p, k, h) => [limb([h([[-6, -4]])[0] as P, h([[-13, -6 - k * 3]])[0] as P, h([[-21, -1 - k * 7]])[0] as P], [2.6, 4, 5.4], true), limb([[p.hip[0] - 5, p.hip[1] - 4], [p.hip[0] - 17, p.hip[1] + 2 - k * 5], [p.hip[0] - 27, p.hip[1] + 13 - k * 11]], [4, 6, 8], true)],
    cuts: (f, _p, _s, h) => [arcCut(f(0.16, -9), f(0.1, 8), 3), curve(h([[-8, -3.6], [0, -5.6], [7, -5]]), true)],
  },
  // mid-stride with everything on the back
  explorer: {
    pose: { hip: [43, 82], neck: [53, 47], head: [6, -11], tilt: 8, fN: [70, 132], fF: [26, 130] }, quiet: 'sit', bones: [20, 20, 27, 28], arm: [9, 7.4, 5.4], leg: [13, 10, 7.4], foot: 14, shoulder: [0.86, 1], hs: 1, sway: 1,
    coat: (f, p, s) => [pt(f(1.06, -5)), pt(f(1.02, 5)), pt(f(0.78, 9)), pt(f(0.3, 8)), [p.hip[0] + 13 + s * 8, p.hip[1] + 11 - s * 6, 1], [p.hip[0] - 11, p.hip[1] + 13 - s * 4, 1], pt(f(0.4, -8)), pt(f(0.9, -9))],
    hair: [[[-9, 6], [-10.4, -3], [-5.6, -10.8], [1, -12], [7, -8.6], [13.4, -4.8, 1], [6.4, -4.6], [0, -5.4], [-3, 1], [-3, 8]]],
    back: (f) => [curve([pt(f(1.12, -12), 1), pt(f(1.06, -6)), pt(f(0.24, -7)), pt(f(0.1, -13)), pt(f(0.2, -25)), pt(f(0.94, -27)), pt(f(1.12, -20))]), limb([f(1.24, -29), f(1.21, -5)], [11, 10])],
    cuts: (f) => [arcCut(f(1.1, -27), f(1.08, -7), 1), arcCut(f(0.98, -5), f(0.36, -7), -9), arcCut(f(0.66, -25), f(0.64, -10), 1.6)],
  },
  // chest open, head back, hair and scarf left behind in the air
  romantic: {
    pose: { hip: [40, 83], neck: [45, 47], head: [-1, -12.5], tilt: -24, fN: [55, 133], fF: [36, 133] }, quiet: 'sit', bones: [21, 21, 26, 27], arm: [9, 7.6, 5], leg: [12, 10, 7], foot: 12, shoulder: [0.88, 0], hs: 1, sway: 1.35,
    coat: (f, p, s, k) => [pt(f(1.04, -3)), pt(f(1, 5)), pt(f(0.76, 12)), pt(f(0.42, 8)), pt(f(0.1, 7)), [p.hip[0] + 13 + s * 10, p.hip[1] + 26 - s * 14], [p.hip[0] + 19 + s * 8, p.hip[1] + 44 - s * 24, 1], [p.hip[0], p.hip[1] + 41 - s * 20], [p.hip[0] - 25 - k * 5, p.hip[1] + 45 - s * 20, 1], [p.hip[0] - 13, p.hip[1] + 18 - s * 6], pt(f(0.3, -6)), pt(f(0.86, -8))],
    hair: [[[7.8, -5.4], [2, -11.4], [-6, -10], [-10.4, -3], [-13, 6], [-20, 12], [-17, 17], [-9, 14.6], [-4, 7], [-2.4, 0], [2, -4.6]]],
    cuts: (f, p, s) => [arcCut(f(0.8, 9), [p.hip[0] + 8 + s * 8, p.hip[1] + 38 - s * 20], 5), arcCut(f(0.98, 4), f(0.9, -7), 3)],
  },
  // drawn with a ruler
  architect: {
    pose: { hip: [44, 82], neck: [44, 42], head: [2, -12.5], tilt: 0, fN: [50, 133], fF: [40, 133] }, quiet: 'stand', bones: [21, 21, 24, 24.6], arm: [8, 7, 5], leg: [10, 9, 8], foot: 12, shoulder: [0.92, 0], hs: 1, sway: 0.45,
    coat: (f, p) => [pt(f(1.04, -4), 1), pt(f(1.04, 5), 1), pt(f(0.94, 13), 1), pt(f(0.1, 9), 1), [p.hip[0] + 15, p.hip[1] + 30, 1], [p.hip[0] - 14, p.hip[1] + 30, 1], pt(f(0.1, -9), 1), pt(f(0.94, -14), 1)],
    hair: [[[-9, 5.6, 1], [-9, -11, 1], [8, -11, 1], [8, -5.6, 1], [-1.6, -5.6, 1], [-1.6, 1.4, 1], [-3.8, 5.6, 1]]],
    cuts: (f, p) => [`M${f1(f(1, 4)[0])} ${f1(f(1, 4)[1])}L${f1(f(0.62, 1)[0])} ${f1(f(0.62, 1)[1])}L${f1(p.hip[0] + 1)} ${f1(p.hip[1] + 30)}`],
  },
  // knees out, hat somewhere else
  trickster: {
    pose: { hip: [36, 96], neck: [47, 63], head: [7, -10], tilt: 14, fN: [63, 133], fF: [18, 133] }, quiet: 'sit', bones: [20, 20, 25, 25], arm: [7.6, 6.4, 4.6], leg: [11, 8.6, 5.6], foot: 15, shoulder: [0.86, 0], hs: 1.05, sway: 1.6,
    coat: (f, p) => [pt(f(1.04, -4)), pt(f(1, 4)), pt(f(0.7, 8)), pt(f(0.24, 7)), [p.hip[0] + 15, p.hip[1] + 9, 1], [p.hip[0] + 6, p.hip[1] + 5], [p.hip[0] - 1, p.hip[1] + 15, 1], [p.hip[0] - 7, p.hip[1] + 5], [p.hip[0] - 17, p.hip[1] + 7, 1], pt(f(0.3, -8)), pt(f(0.88, -8))],
    hair: [[[7, -5, 1], [5, -9.4], [0, -9.8], [-7, -13, 1], [-8, -7], [-16, -7.4, 1], [-10.4, -2], [-15, 3.6, 1], [-7.4, 3.4], [-4, 6, 1], [-2, -2.4]], [[-15, -14, 1], [-7, -17], [-7.4, -25], [-1, -29], [6, -27.4], [8.4, -20], [17, -20.6, 1], [2, -14]]],
    cuts: (_f, _p, _s, h) => [curve(h([[-7.4, -18.6], [0, -18], [8, -21.4]]), true)],
  },
  // a mountain that keeps time
  guardian: {
    pose: { hip: [43, 86], neck: [45, 49], head: [5, -8], tilt: 7, fN: [62, 133], fF: [28, 133] }, quiet: 'stand', bones: [22, 21, 25, 24], arm: [14, 12, 8], leg: [17, 15, 12], foot: 15, shoulder: [0.8, 3], hs: 1.02, sway: 0.5,
    coat: (f, p, s) => [pt(f(1.12, -5)), pt(f(1.08, 6)), pt(f(0.9, 18)), pt(f(0.5, 19)), [p.hip[0] + 19 + s * 4, p.hip[1] + 6], [p.hip[0] + 22, p.hip[1] + 27, 1], [p.hip[0] - 2, p.hip[1] + 30], [p.hip[0] - 26, p.hip[1] + 32, 1], [p.hip[0] - 22, p.hip[1] - 4], pt(f(0.66, -23)), pt(f(0.98, -16))],
    hair: [[[-8, 4], [-9, -5], [-3, -10.6], [4.4, -10], [7, -5.4, 1], [0, -5.6], [-3, 0], [-4, 6]]],
    cuts: (f, p) => [arcCut(f(1.05, 6), f(0.84, -18), 9), arcCut(f(0.5, -14), [p.hip[0] - 14, p.hip[1] + 26], 4)],
  },
  // the only white cut-out in the room
  you: {
    pose: { hip: [43, 82], neck: [46, 45], head: [3, -12], tilt: 2, fN: [54, 133], fF: [37, 133] }, quiet: 'sit', bones: [20, 20, 25, 25], arm: [9, 7.6, 5.6], leg: [12, 10, 7], foot: 12, shoulder: [0.88, 0], hs: 1.04, sway: 1,
    coat: (f, p, s) => [pt(f(1.04, -5)), pt(f(1, 5)), pt(f(0.78, 10)), pt(f(0.36, 9)), [p.hip[0] + 11 + s * 10, p.hip[1] + 7 - s * 4, 1], [p.hip[0] - 10, p.hip[1] + 8, 1], pt(f(0.4, -9)), pt(f(0.88, -10))],
    hair: [[[-8.4, 4], [-9.4, -4], [-5, -11], [2, -12.4], [8.6, -8, 1], [6, -5], [0, -5], [-2.6, 0], [-3.6, 5]]],
    cuts: (f) => [arcCut(f(0.96, -5), f(0.96, 5), 3)],
  },
};

const MOODS: Mood[] = ['listen', 'play', 'silent', 'offer'];
/** Everything of one person, back to front. */
export function figure(id: PersonId, tool: Tool, act: Act): Figure {
  const L = WHO[id], b = L.pose, { w, hit } = act, k = L.sway, up = 1 - act.pitch, floor = tool === 'keys' || tool === 'drums' || tool === 'bass' || tool === 'odd', seated = b.hip[1] > 100;
  // ── posture: each mood moves the same few joints; the mixture is what you see ──
  const sit = L.quiet === 'sit' && !seated ? w.silent : 0, lift = hit * w.play * k, sum = (f: (m: Mood) => number) => MOODS.reduce((a, m) => a + w[m] * f(m), 0);
  const hip: P = [b.hip[0] - sit * 8, mix(b.hip[1], 106, sit) + lift * 1.6], T = act.toward;
  const neck: P = [hip[0] + (b.neck[0] - b.hip[0]) + sum((m) => (m === 'listen' ? 5 : m === 'play' ? 1.5 + lift * 2.4 - act.pitch * 1.5 * k : m === 'offer' ? 4 : 2)), hip[1] + (b.neck[1] - b.hip[1]) + sum((m) => (m === 'listen' ? 1.5 + T * 2 : m === 'play' ? lift * 1.4 : m === 'silent' ? 3 : -1.5))];
  const tilt = b.tilt + sum((m) => (m === 'listen' ? 7 + T * 13 : m === 'play' ? (up - 0.5) * 12 + lift * 7 : m === 'silent' ? 17 : -9)), hc: P = [neck[0] + b.head[0] + sum((m) => (m === 'listen' ? 3 : m === 'silent' ? 3 : 0)), neck[1] + b.head[1] + sum((m) => (m === 'listen' ? 1 + T * 1.5 : m === 'silent' ? 3 : 0))];
  const p: Pose = { ...b, hip, neck, fN: mixP(b.fN, [hip[0] + 31, 133], sit), fF: mixP(b.fF, [hip[0] + 21, 133], sit) };
  const ax: P = [neck[0] - hip[0], neck[1] - hip[1]], al = Math.hypot(ax[0], ax[1]), f: Frame = (a, c) => [hip[0] + ax[0] * a - (ax[1] / al) * c, hip[1] + ax[1] * a + (ax[0] / al) * c], onHead = (x: Pt[]) => place(x, hc, tilt, L.hs), mouth = rot([hc[0] + 7.6 * L.hs, hc[1] + 5 * L.hs], hc, tilt);
  const g = held(tool, act, { f, hip, neck, mouth, id, seated: seated || sit > 0.5 });

  // ── hands: on the instrument, resting, or up ──
  const lapN: P = seated || sit ? [hip[0] + 21, hip[1] - 8] : [hip[0] + 7, hip[1] + 9], lapF: P = seated || sit ? [hip[0] + 25, hip[1] - 5] : [hip[0] + 13, hip[1] + 6];
  const asks: P = [neck[0] + 25, neck[1] - 33], mixH = (pl: P, li: P, si: P, of: P): P => [w.play * pl[0] + w.listen * li[0] + w.silent * si[0] + w.offer * of[0], w.play * pl[1] + w.listen * li[1] + w.silent * si[1] + w.offer * of[1]];
  const ear: P = rot([hc[0] - 6.4, hc[1] - 0.4], hc, tilt), hN = mixH(g.hN, id === 'listener' ? ear : g.restN ?? lapN, g.restN && !floor ? g.restN : lapN, floor ? lapN : g.restN ?? lapN), hF = mixH(g.hF, id === 'listener' && g.restN && !floor ? g.restN : g.restF ?? lapF, floor ? lapF : g.restF ?? lapF, asks);
  const sN = f(...L.shoulder), sF = f(L.shoulder[0], L.shoulder[1] + 3.5), eb = L.elbow ?? -1, [a1, a2, l1, l2] = L.bones, eN = joint(sN, hN, a1, a2, id === 'listener' && w.listen > 0.5 ? 1 : eb), eF = joint(sF, hF, a1, a2, eb);
  const arm = (s: P, e: P, h: P) => { const d = Math.hypot(h[0] - e[0], h[1] - e[1]) || 1, u: P = [(h[0] - e[0]) / d, (h[1] - e[1]) / d], wide = L.arm[2] > 12, wr: P = [h[0] - u[0] * 1.5, h[1] - u[1] * 1.5], hand = curve([[h[0] - u[0] * 3 - u[1] * 2.6, h[1] - u[1] * 3 + u[0] * 2.6], [h[0] + u[0] * 3 - u[1] * 2.7, h[1] + u[1] * 3 + u[0] * 2.7], [h[0] + u[0] * 5.8, h[1] + u[1] * 5.8], [h[0] + u[0] * 2.6 + u[1] * 2.6, h[1] + u[1] * 2.6 - u[0] * 2.6], [h[0] - u[0] * 3 + u[1] * 2.6, h[1] - u[1] * 3 - u[0] * 2.6]]); return { hand, sleeve: limb([s, mixP(s, e, 0.5), mixP(s, e, 0.86), mixP(e, wr, 0.14), mixP(e, wr, 0.6), wr], [L.arm[0], mix(L.arm[0], L.arm[1], 0.5), L.arm[1], L.arm[1], mix(L.arm[1], L.arm[2], 0.6), L.arm[2]], wide) }; };
  const leg = (h: P, t: P) => { const an: P = [t[0], t[1] - (L.leg[2] > 14 ? 5 : 2)], kn = joint(h, an, l1, l2, 1), w3 = L.leg; return { d: limb([h, mixP(h, kn, 0.5), kn, mixP(kn, an, 0.5), an], [w3[0], mix(w3[0], w3[1], 0.4), w3[1], mix(w3[1], w3[2], 0.5), w3[2]], true), foot: curve([[t[0] - Math.min(6.4, w3[2] * 0.55), t[1] - 4.6], [t[0] + Math.min(4, w3[2] * 0.5), t[1] - 4.8], [t[0] + L.foot * 0.62, t[1] - 1.6], [t[0] + L.foot * 0.74, t[1] + 1, 1], [t[0] - Math.min(6.4, w3[2] * 0.55), t[1] + 1, 1]]) }; };
  const legN = leg([hip[0] + 2, hip[1]], p.fN), legF = leg([hip[0] - 1, hip[1]], p.fF), armN = arm(sN, eN, hN), armF = arm(sF, eF, hF), palm = w.offer > 0.4 ? [curve(place([[-3, 3, 1], [-3.6, -3], [-7, -7], [-5, -8.6], [-2.4, -5.6], [-2.4, -12], [0.2, -12.6], [1, -7], [2.6, -12.4], [4.8, -11.4], [3.8, -4], [3, 3, 1]], hF, 22))] : [armF.hand], coat = L.coat(f, p, sit, lift);

  const ink = (d: string, cut = 0): Shape => ({ d, fill: 'ink', body: true, ...(cut ? { line: 'paper' as Fill, w: cut } : {}) }), S: Shape[] = [];
  const stool = seated ? 1 : sit; if (stool > 0.35) S.push({ d: limb([[hip[0] - 10, hip[1] + 6], [hip[0] - 12, GROUND]], [4, 3], true), fill: 'wood' }, { d: limb([[hip[0] + 7, hip[1] + 6], [hip[0] + 10, GROUND]], [4, 3], true), fill: 'wood' }, { d: curve([[hip[0] - 15, hip[1] + 4.6, 1], [hip[0] + 12, hip[1] + 4, 1], [hip[0] + 11, hip[1] + 9.4, 1], [hip[0] - 14, hip[1] + 9.4, 1]]), fill: 'wood' });
  const body: Shape[] = [...(L.back?.(f, p, lift, onHead).map((d) => ink(d)) ?? []), ink(armF.sleeve), ...palm.map((d) => ink(d)), ink(legF.d), ink(legF.foot), ink(legN.d, 2), ink(legN.foot), ink(limb([f(0.9, 0), [hc[0] - 1.4, hc[1] + 2]], [8.4 * L.hs, 7 * L.hs])), ink(curve(onHead(SIDE)), w.offer > 0.3 ? 2.4 : 0), ink(curve(coat)), ...L.hair.map((h, i) => ink(curve(onHead(h)), i ? 0 : id === 'storyteller' ? 2.2 : 0))];
  if (id === 'echo') S.push(...body.map((s): Shape => ({ d: shift(s.d, -7, -2.5), fill: 'pale' })), { d: shift(armN.sleeve, -7, -2.5), fill: 'pale' });
  if (id === 'you') S.push(...body.map((s): Shape => ({ d: s.d, fill: 'none', line: 'ink', w: 4.2 })));
  S.push(...g.back, ...body, ...(id === 'you' ? [] : []), ...L.cuts(f, p, sit, onHead).map((d): Shape => ({ d, fill: 'none', line: 'paper', w: 1.7, body: true })), ...g.front);
  if (id === 'you') S.push({ d: armN.sleeve, fill: 'none', line: 'ink', w: 4.2 }, { d: armN.hand, fill: 'none', line: 'ink', w: 4.2 }); else S.push({ d: armN.hand, fill: 'none', line: 'paper', w: 3 });
  S.push(ink(armN.sleeve, id === 'you' ? 0 : 3), ink(armN.hand), ...g.over);
  // you are the same drawing with ink and paper exchanged
  const shapes = id === 'you' ? S.map((s): Shape => (s.body ? { ...s, fill: s.fill === 'ink' ? 'paper' : s.fill, ...(s.line ? { line: 'ink', w: s.fill === 'ink' ? 4.2 : 1.6 } : {}) } : s)) : S;
  return { shapes, out: g.out, head: hc };
}
const shift = (d: string, x: number, y: number) => { let i = 0; return d.replace(/-?\d+(\.\d+)?/g, (n) => f1(Number(n) + (i++ % 2 ? y : x)).toString()); };

// ── instruments ──
interface Hold { back: Shape[]; front: Shape[]; over: Shape[]; hN: P; hF: P; restN?: P; restF?: P; out: P }
function held(tool: Tool, act: Act, o: { f: Frame; hip: P; neck: P; mouth: P; id: PersonId; seated: boolean }): Hold {
  const u = act.w.play, k = act.hit * u, { f, mouth, id } = o, wood = (d: string, cut = 2.4): Shape => ({ d, fill: 'wood', line: 'paper', w: cut }), dark = (d: string, w = 1.6): Shape => ({ d, fill: 'none', line: 'ink', w });
  const at = (s: P, a: number, x: number, y = 0): P => rot([s[0] + x, s[1] + y], s, a), L2 = (a: P, b: P) => `M${f1(a[0])} ${f1(a[1])}L${f1(b[0])} ${f1(b[1])}`;
  const none = { back: [], front: [], over: [] };
  if (tool === 'wind') {
    const rest: P = o.seated ? [o.hip[0] + 24, o.hip[1] - 26] : [o.hip[0] + 11, o.hip[1] - (o.hip[1] > 90 ? 17 : 4)], s = mixP(rest, mouth, u), a = mix(o.seated ? 62 : 74, 34 - act.pitch * 22 - k * 5, u), q = (x: number, y = 0) => at(s, a, x, y);
    return { ...none, front: [wood(curve([pt(q(0, -1.3), 1), pt(q(30, -2.4)), pt(q(38, -3.6)), pt(q(47, -8.4), 1), pt(q(48.6, 0)), pt(q(47, 8.4), 1), pt(q(38, 3.6)), pt(q(30, 2.4)), pt(q(0, 1.3), 1)])), dark(L2(q(43.5, -5), q(43.5, 5)), 1.3)], hN: q(13, 3 - (act.turn % 2) * k * 2.4), hF: q(26, 3 - ((act.turn + 1) % 2) * k * 2.4), restN: q(11, 1), restF: undefined, out: q(48) };
  }
  if (tool === 'bow') {
    const ruler = id === 'architect', s = mixP(o.seated ? [o.hip[0] + 14, o.hip[1] - 20] : [o.hip[0] + 8, o.hip[1] - 13], f(0.93, 7), u), a = mix(o.seated ? 50 : 62, 5 - act.pitch * 10, u), q = (x: number, y = 0) => at(s, a, x, y);
    const slide = (act.turn % 2 ? 1 : -1) * (1 - k) * 7, hN: P = u > 0.02 ? mixP(q(9, 14), at(q(15, -2), 58, 21 + slide), u) : q(9, 14), dir = mix(-150, 58 + 180 + (ruler ? 6 : 0), u), tip = at(hN, dir, 43);
    const fiddle = curve([pt(q(0, -5)), pt(q(5, -7.6)), pt(q(10, -4.4)), pt(q(17, -6)), pt(q(21.5, -2)), pt(q(21.5, 2.6)), pt(q(17, 6)), pt(q(10, 4.6)), pt(q(5, 7.8)), pt(q(0, 5.4))]);
    return { ...none, front: [wood(limb([q(18), q(42)], [4, 3], true)), wood(fiddle), { d: curve([pt(q(40, -2.4), 1), pt(q(46, -4)), pt(q(47.6, 0.6)), pt(q(44, 2.6)), pt(q(40, 2), 1)]), fill: 'wood' }, dark(L2(q(4), q(40)), 1.2)], over: [ruler ? { d: limb([at(hN, dir, -3), tip], [5, 5], true), fill: 'wood', line: 'paper', w: 2 } : { d: arcCut(at(hN, dir, -3), tip, 2.6), fill: 'none', line: 'ink', w: 1.9 }, ...(ruler ? [10, 18, 26, 34].map((x) => dark(L2(at(hN, dir, x, -2.4), at(hN, dir, x, 0.2)), 1.1)) : [])], hN, hF: q(36, 3), restN: q(9, 13), restF: undefined, out: q(47) };
  }
  if (tool === 'guitar') {
    const s = mixP(f(0.1, 7), f(0.32, 9), u), a = mix(-3, -20 - act.pitch * 9, u), q = (x: number, y = 0) => at(s, a, x, y);
    return { ...none, front: [wood(limb([q(8), q(46)], [4.6, 3.8], true)), wood(curve([pt(q(-15, -9)), pt(q(-6, -11.4)), pt(q(1, -7.4)), pt(q(9, -9)), pt(q(14.5, -2)), pt(q(12, 7)), pt(q(3, 7.6)), pt(q(-5, 12)), pt(q(-15, 9.6)), pt(q(-19, 0))])), { d: curve([pt(q(45, -3), 1), pt(q(55, -5.4), 1), pt(q(54, 2.4), 1), pt(q(45, 2.4), 1)]), fill: 'wood' }, { d: curve([pt(q(-1, -3)), pt(q(3, -0.4)), pt(q(0.4, 3.4)), pt(q(-3.4, 1))]), fill: 'ink' }, dark(L2(q(-10), q(46)), 1.2)], hN: q(-3, -3 + (act.turn % 2 ? 1 : -1) * (1 - k) * 4), hF: q(36 - act.pitch * 12, 4), restN: q(-4, -8), restF: q(30, 4), out: q(54) };
  }
  if (tool === 'bass') {
    const s: P = [Math.max(81, mouth[0] + 19) + (1 - u) * 1.5, 132], a = -7 + (1 - u) * 3 - k * 1.2, q = (x: number, y: number) => at(s, a, x, y);
    return { ...none, front: [wood(limb([q(0, -50), q(0, -104)], [5.4, 4.4], true)), wood(curve([pt(q(-8, -54)), pt(q(0, -58)), pt(q(8, -54)), pt(q(13, -45)), pt(q(9, -34)), pt(q(17, -21)), pt(q(16, -6)), pt(q(0, 0)), pt(q(-16, -6)), pt(q(-17, -21)), pt(q(-9, -34)), pt(q(-13, -45))])), { d: curve([pt(q(-2.4, -102), 1), pt(q(2.6, -102), 1), pt(q(5, -111)), pt(q(0, -115)), pt(q(-3.6, -110))]), fill: 'wood' }, dark(L2(q(-1.4, -100), q(-1.4, -14)), 1.1), dark(L2(q(1.8, -100), q(1.8, -14)), 1.1), dark(arcCut(q(-10, -28), q(-8, -16), -3), 1.4), dark(arcCut(q(10, -28), q(8, -16), 3), 1.4)], hN: q(-1 + k * 3, -40), hF: q(-2, -72 - act.pitch * 22), restN: undefined, restF: q(-2, -84), out: q(16, -30) };
  }
  if (tool === 'keys') {
    const y = 88, l = 47, r = 114, press = (n: number) => (act.turn % 2 === n ? k : 0) * 2.6, hx = 70 + act.pitch * 22;
    return { ...none, front: [wood(limb([[58, y + 8], [98, GROUND]], [3.6, 3.6], true), 2), wood(limb([[102, y + 8], [62, GROUND]], [3.6, 3.6], true), 2), wood(curve([[l, y - 2, 1], [r - 2, y - 4, 1], [r + 1, y + 8, 1], [l + 2, y + 10, 1]])), { d: curve([[l + 4, y - 0.4, 1], [r - 5, y - 2.2, 1], [r - 4.4, y + 3.4, 1], [l + 4.6, y + 5, 1]]), fill: 'paper' }, ...[0, 1, 3, 4, 5, 7, 8, 10, 11].map((i): Shape => ({ d: limb([[l + 8.5 + i * 4.5, y - 0.4 - i * 0.12], [l + 8.8 + i * 4.5, y + 2.6 - i * 0.12]], [2, 2], true), fill: 'ink' }))], hN: [hx - 10, y - 4 + press(0)], hF: [hx + 4, y - 5 + press(1)], restF: undefined, out: [r, y + 1] };
  }
  if (tool === 'drums') {
    const x = 84, y = 88, hN: P = [68, 78 - (act.turn % 2 ? 1 - k : 0) * 9 * u], hF: P = [76, 72 - (act.turn % 2 ? 0 : 1 - k) * 9 * u], tN: P = [x + 1, y - 1.5 - (act.turn % 2 ? 1 - k : 0.1) * 14 * u], tF: P = [104 - 2, 66 - (act.turn % 2 ? 0.1 : 1 - k) * 12 * u];
    return { ...none, front: [dark(L2([106, 68], [107, GROUND]), 1.8), { d: curve([[92, 71], [106, 65.6], [119, 67], [107, 70.4]]), fill: 'wood' }, wood(limb([[x - 10, y + 16], [x - 15, GROUND]], [3, 2.6], true), 1.6), wood(limb([[x + 10, y + 16], [x + 14, GROUND]], [3, 2.6], true), 1.6), wood(curve([[x - 17, y, 1], [x + 17, y, 1], [x + 16, y + 20], [x, y + 23], [x - 16, y + 20]])), { d: curve([[x - 17, y], [x, y - 4], [x + 17, y], [x, y + 4.4]]), fill: 'paper', line: 'ink', w: 1.6 }, dark(`M${x - 15} ${y + 7}L${x - 7} ${y + 20}L${x} ${y + 8}L${x + 7} ${y + 20}L${x + 15} ${y + 7}`, 1.2)], over: u > 0.3 ? [dark(L2(hN, tN), 2), dark(L2(hF, tF), 2)] : [], hN, hF, out: [x + 17, y + 8] };
  }
  // odd: a listening shell with a crank
  const c: P = [84, 108], t = (act.turn + (1 - k)) * 1.05 * u, cr: P = [c[0] - 3 + Math.cos(t - 0.7) * 11, c[1] - 12 + Math.sin(t - 0.7) * 11];
  return { ...none, front: [wood(curve([[c[0] - 23, c[1] + 6], [c[0] - 21, c[1] - 14], [c[0] - 4, c[1] - 25], [c[0] + 8, c[1] - 30], [c[0] + 12, c[1] - 42], [c[0] + 10, c[1] - 52, 1], [c[0] + 26, c[1] - 57], [c[0] + 37, c[1] - 47, 1], [c[0] + 27, c[1] - 38], [c[0] + 24, c[1] - 22], [c[0] + 24, c[1] + 4], [c[0] + 14, c[1] + 22], [c[0] - 6, c[1] + 26, 1], [c[0] - 18, c[1] + 20]])), { d: curve([[c[0] + 12, c[1] - 51], [c[0] + 26, c[1] - 55], [c[0] + 35, c[1] - 47.4], [c[0] + 22, c[1] - 46]]), fill: 'ink' }, dark(curve([[c[0] + 20, c[1] - 24], [c[0] + 4, c[1] - 20], [c[0] - 14, c[1] - 6], [c[0] - 10, c[1] + 14], [c[0] + 8, c[1] + 14], [c[0] + 13, c[1] - 2], [c[0] + 1, c[1] - 8], [c[0] - 4, c[1] + 2], [c[0] + 3, c[1] + 5]], true), 1.7)], over: [{ d: L2([c[0] - 3, c[1] - 12], cr), fill: 'none', line: 'ink', w: 2.4 }, { d: curve([[cr[0] - 3, cr[1] - 1.4], [cr[0] + 0.6, cr[1] - 3.4], [cr[0] + 3.4, cr[1] + 0.4], [cr[0] - 0.4, cr[1] + 3.2]]), fill: 'ink' }], hN: cr, hF: [c[0] + 9, c[1] - 34], restF: undefined, out: [c[0] + 34, c[1] - 50] };
}
