/** The festival's shared causes: one gust that starts at the speakers, the evening light, and what the melodies just did. */
import { blob as cut, clamp, lerp, rnd, type P } from './ink';
import type { Frame, Stage } from './stage';

/** Drawing units: the origin is the middle of the stage's front edge; one unit is one pixel on a 1280×800 screen. */
export interface Lay { u: number; /** canvas edges in units */ l: number; r: number; t: number; b: number; /** visible top and bottom in units */ vt: number; vb: number; narrow: boolean }
export function layout(f: Frame): { cx: number; cy: number; lay: Lay } {
  const vis = Math.max(120, f.h - f.top - f.bottom), narrow = f.w < 560;
  // A phone gets a closer view; a wide screen keeps some hillside on both sides.
  const u = Math.min(vis / 486, f.w / (narrow ? 640 : lerp(760, 1120, clamp((f.w - 820) / 460)))), spare = vis - 486 * u;
  const cx = f.w * 0.5, cy = f.h - f.bottom - 84 * u - spare * 0.42;
  return { cx, cy, lay: { u, l: -cx / u, r: (f.w - cx) / u, t: -cy / u, b: (f.h - cy) / u, vt: (f.top - cy) / u, vb: (f.h - f.bottom - cy) / u, narrow } };
}

/** Moments a value jumped up, so that a push can still be travelling after the drum itself has faded. */
class Hits {
  at: [number, number][] = []; prev = 0; n = 0;
  read(v: number, t: number, first: boolean): void {
    if (first ? v > 0.05 : v > this.prev + 0.14) { this.at.push([first ? t - 0.15 : t, v]); this.n++; if (this.at.length > 7) this.at.shift(); }
    this.prev = v;
  }
  sum(t: number, delay: number, shape: (age: number) => number): number { let a = 0; for (const [t0, k] of this.at) a += k * shape(t - t0 - delay); return a; }
}
const punch = (age: number): number => { if (age <= 0 || age > 1.5) return 0; if (age < 0.09) { const x = age / 0.09; return x * x * (3 - 2 * x); } const d = age - 0.09; return Math.exp(-d * 4.6) * Math.cos(d * 7.2); };
const swell = (age: number): number => { if (age <= 0 || age > 3) return 0; if (age < 0.28) { const x = age / 0.28; return x * x * (3 - 2 * x); } const d = age - 0.28; return Math.exp(-d * 1.9) * Math.cos(d * 3.1); };
const hop = (age: number): number => (age <= 0 || age > 0.36 ? 0 : Math.sin((age / 0.36) * Math.PI));

class Memory {
  t = -1; kick = new Hits(); snare = new Hits(); hat = new Hits(); chord = new Hits(); heron = new Hits(); frog = new Hits();
  trail: Record<'heron' | 'frog', [number, number][]> = { heron: [], frog: [] };
}
const memories = new WeakMap<object, Memory>();

export interface Air {
  t: number; still: boolean; playing: boolean;
  /** Push from the stage at a distance in units: 0 calm, 1 full, a little negative as things swing back. */
  gust(d: number): number;
  kick: number; chord: number; hats: number; hat: number; heron: number; frog: number;
  hopAt(delay: number): number;
  /** Slow breeze −1..1, always from the same side. */
  breeze(phase: number): number;
  melody(who: 'heron' | 'frog', delay: number): number;
}
export function air(g: CanvasRenderingContext2D, s: Stage): Air {
  let m = memories.get(g.canvas);
  const first = !m || s.time < m.t - 0.001 || s.time - m.t > 1.2;
  if (!m || first) { m = new Memory(); memories.set(g.canvas, m); }
  const t = s.time, mv = s.still ? 0 : 1, mem = m;
  m.kick.read(s.drums.kick, t, first); m.snare.read(s.drums.snare, t, first); m.hat.read(s.drums.hat, t, first);
  m.chord.read(s.pulse.cat.hit * s.on.cat, t, first); m.heron.read(s.pulse.heron.hit, t, first); m.frog.read(s.pulse.frog.hit, t, first);
  for (const who of ['heron', 'frog'] as const) {
    const tr = m.trail[who], v = s.pulse[who].pitch;
    if (first && s.beat !== null) for (let i = 40; i > 0; i--) tr.push([t - i * 0.1, clamp(v + 0.34 * Math.sin(i * 0.21 + (who === 'frog' ? 2 : 0)) + 0.14 * Math.sin(i * 0.47))]);
    if (!tr.length || t > tr[tr.length - 1][0]) tr.push([t, v]);
    while (tr.length > 2 && tr[1][0] < t - 4.5) tr.shift();
  }
  m.t = t;
  return {
    t, still: s.still, playing: s.beat !== null,
    gust: (d) => mv * clamp(mem.kick.sum(t, Math.max(0, d) / 1500, punch), -0.5, 1.15),
    kick: mv * clamp(mem.kick.sum(t, 0, punch), -0.4, 1.1), chord: mv * clamp(mem.chord.sum(t, 0, swell), -0.6, 1.2),
    heron: mv * clamp(mem.heron.sum(t, 0, punch), -0.4, 1), frog: mv * clamp(mem.frog.sum(t, 0, punch), -0.4, 1),
    hats: mem.hat.n, hat: s.drums.hat,
    hopAt: (d) => mv * clamp(mem.snare.sum(t, d, hop)),
    breeze: (ph) => mv * Math.sin(t * 0.62 - ph),
    melody: (who, d) => {
      if (s.still) return 0.5 + 0.32 * Math.sin(d * 2.5 + (who === 'frog' ? 1.6 : 0)); // reduced motion: a resting line
      const tr = mem.trail[who], at = t - d; if (!tr.length) return 0.5;
      if (at <= tr[0][0]) return tr[0][1];
      let a = 0, b = tr.length - 1; while (b - a > 1) { const c = (a + b) >> 1; if (tr[c][0] <= at) a = c; else b = c; }
      const [t0, v0] = tr[a], [t1, v1] = tr[b]; return t1 > t0 ? lerp(v0, v1, clamp((at - t0) / (t1 - t0))) : v1;
    },
  };
}

/** Four hand-mixed moments of one evening: gold, orange, ember, blue hour. */
const EVENING = {
  sky: ['#F4E5C8', '#F1D6AC', '#DFB095', '#6F7593'], sky2: ['#F2D5A6', '#EFBF86', '#DE9E78', '#988390'], sky3: ['#EFBE82', '#E9A266', '#DE8350', '#C57C61'],
  sun: ['#E98B45', '#DE6A2F', '#D2552C', '#BF4B2E'], sun2: ['#F3C46C', '#F0B45E', '#E28C4C', '#C9694A'],
  cloud: ['#FBF0D6', '#F9E3BE', '#EBC3A0', '#A39A9F'], cloud2: ['#F0CFA0', '#E8AF7C', '#C58F7E', '#726F80'],
  far: ['#DDA984', '#CC8C6C', '#A5746B', '#686879'], mid: ['#C48B62', '#B1704F', '#835A53', '#4F5264'], ridge: ['#A27F4F', '#8D6A42', '#66523F', '#3E434D'],
  slope: ['#BE9C5E', '#A9834E', '#8A6A4B', '#504E55'], slope2: ['#AC8A50', '#967143', '#755A43', '#45444B'], field: ['#94783F', '#7D6138', '#574738', '#33373E'],
  leaf: ['#7D7040', '#695A37', '#4B4335', '#2F343A'], grass: ['#5F5733', '#50472E', '#3B352C', '#272A2F'], straw: ['#E4C98C', '#D9B076', '#B08C6C', '#7E7A78'],
  wood: ['#CDA06B', '#C08C58', '#A0744F', '#7D6152'], wood2: ['#B1814F', '#A16E43', '#7F573F', '#5D4A45'], under: ['#6E4C36', '#5F4131', '#48332C', '#332A2B'],
  cloth: ['#FBEFD3', '#F7E3BF', '#EED0A6', '#DDBE9C'], cloth2: ['#DE8350', '#D26F3E', '#B95C39', '#9A5341'],
  box: ['#4D403B', '#463935', '#3C312F', '#33302F'], box2: ['#362C2A', '#312725', '#2B2323', '#262323'], cone: ['#776258', '#6E5850', '#5E4B46', '#514744'],
  glow: ['#F4CF92', '#F1BF7B', '#EBA861', '#E59B58'],
} as const;
export type Light = { [K in keyof typeof EVENING]: string } & { night: number; lamp: number };
const rgb = new Map<string, number[]>();
const parts = (c: string) => { let v = rgb.get(c); if (!v) { v = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)); rgb.set(c, v); } return v; };
export const mix = (a: string, b: string, t: number): string => { const p = parts(a), q = parts(b), h = (i: number) => Math.round(lerp(p[i], q[i], t)).toString(16).padStart(2, '0'); return `#${h(0)}${h(1)}${h(2)}`; };
export function light(s: Stage): Light {
  const night = clamp(s.progress * 0.88 + s.bow * 0.12), x = night * 3, i = Math.min(2, Math.floor(x)), t = x - i, out: Record<string, string | number> = { night, lamp: clamp((night - 0.3) / 0.45) };
  for (const k in EVENING) { const c = EVENING[k as keyof typeof EVENING]; out[k] = mix(c[i], c[i + 1], t); }
  return out as Light;
}
export const vary = (i: number, salt: number, a: number, b: number) => a + (b - a) * rnd(i, salt);
/** Closed shape; `round` 1 is a full soft curve, small values leave the corners a pair of scissors would. */
export const blob = (g: CanvasRenderingContext2D, ps: P[], fill: string, round = 1): void => cut(g, ps, fill, round * 0.56);
