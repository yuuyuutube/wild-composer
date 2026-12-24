/** Draws a card's real notes as flat-brush strokes on one time axis shared by the nine cards. */
import { INKS } from '../scene/ink';
import { BAR } from '../music/theory';
import type { H, N, SceneId, SectionMusic, Step } from '../music/types';
import { band, barsIn } from './measure';

type Zone = 'tune' | 'mate' | 'chords' | 'bass';
interface Mark { t: number; d: number; p: number; v: number; z: Zone; old: boolean }
interface Hit { t: number; v: number; s: string; old: boolean }
export interface Score { marks: Mark[]; hits: Hit[]; len: number; cuts: number[] }

const ZONE: Record<string, Zone> = { lead: 'tune', second: 'mate', chords: 'chords', chords2: 'chords', chords3: 'chords', bass: 'bass' };
export function scoreOf(music: SectionMusic[], step: Step): Score {
  const marks: Mark[] = [], hits: Hit[] = [], cuts: number[] = []; let at = 0;
  music.forEach((s, i) => {
    // what came before the card's own part (the end of the first melody, the last bars before an ending)
    const old = (step === 'second' || step === 'ending') && i === 0;
    for (const p of s.parts) for (const n of p.notes as N[]) marks.push({ t: n.t + at, d: n.d, p: n.p, v: n.v, z: ZONE[p.lane], old });
    for (const h of s.drums as H[]) hits.push({ t: h.t + at, v: h.v, s: h.s, old });
    at += barsIn(s) * BAR; cuts.push(at);
  });
  return { marks, hits, len: at, cuts };
}

/** Where each group of players sits in the strip (0 top – 1 bottom), by step. */
const LAY: Record<Step, Partial<Record<Zone | 'drums', [number, number]>>> = {
  comp: { chords: [0.06, 0.62], bass: [0.7, 0.95] }, rhythm: { drums: [0.06, 0.94] },
  melody: { tune: [0.08, 0.68], chords: [0.76, 0.88], bass: [0.92, 0.98] }, second: { tune: [0.08, 0.68], chords: [0.76, 0.88], bass: [0.92, 0.98] },
  form: { tune: [0.06, 0.34], mate: [0.06, 0.34], chords: [0.4, 0.58], bass: [0.63, 0.75], drums: [0.8, 0.96] }, ending: { tune: [0.06, 0.4], mate: [0.06, 0.4], chords: [0.46, 0.64], bass: [0.69, 0.79], drums: [0.83, 0.97] },
};
export type Range = Partial<Record<Zone, [number, number]>>;
/** One pitch scale for all nine cards, so "higher" really looks higher. */
export function rangeOf(ss: Score[]): Range {
  const r: Range = {};
  for (const s of ss) for (const m of s.marks) for (const z of (m.z === 'tune' || m.z === 'mate' ? ['tune', 'mate'] : [m.z]) as Zone[]) { const x = r[z]; r[z] = x ? [Math.min(x[0], m.p), Math.max(x[1], m.p)] : [m.p, m.p]; }
  return r;
}
const ROW = { top: 0, mid: 0.5, low: 1 } as const;

export function draw(c: HTMLCanvasElement, s: Score, o: { scene: SceneId; step: Step; range: Range; longest: number; at: number | null; still: boolean }): void {
  const q = Math.min(3, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight; if (!w || !h) return;
  if (c.width !== Math.round(w * q) || c.height !== Math.round(h * q)) { c.width = Math.round(w * q); c.height = Math.round(h * q); }
  const g = c.getContext('2d')!, k = INKS[o.scene], lay = LAY[o.step], x = (t: number) => (t / o.longest) * w;
  g.setTransform(q, 0, 0, q, 0, 0); g.clearRect(0, 0, w, h);
  const line = (t: number, a: number, wide: number) => { g.globalAlpha = a; g.fillStyle = k.ink; g.fillRect(Math.min(w - wide, x(t)), 0, wide, h); };
  for (let t = 0; t <= s.len; t += BAR) line(t, 0.13, 1);
  s.cuts.slice(0, -1).forEach((t) => line(t, 0.55, 1.5));
  const now = (t: number, d: number) => o.at !== null && o.at >= t && o.at < t + d;
  const main: Zone[] = o.step === 'melody' || o.step === 'second' ? ['tune'] : ['tune', 'mate', 'chords', 'bass'];
  const tone: Record<Zone, string> = { tune: k.accent, mate: k.cool, chords: o.step === 'comp' ? k.accent : k.wash2, bass: k.ink };
  /** A stroke pressed at the start and lifted at the end. */
  const brush = (a: number, y: number, len: number, th: number) => { const b = a + Math.max(th * 0.8, len - 1.5); g.beginPath(); g.moveTo(a, y - th * 0.5); g.lineTo(b, y - th * 0.28); g.lineTo(b - 0.6, y + th * 0.34); g.lineTo(a + 0.5, y + th * 0.5); g.closePath(); g.fill(); };
  for (const z of ['bass', 'chords', 'mate', 'tune'] as Zone[]) {
    const box = lay[z], r = o.range[z]; if (!box || !r) continue;
    const top = box[0] * h, high = (box[1] - box[0]) * h, span = Math.max(z === 'tune' ? 12 : 7, r[1] - r[0]), strong = main.includes(z);
    const th = Math.max(strong ? (o.step === 'comp' || z === 'tune' || z === 'mate' ? 2.8 : 2) : 1.6, Math.min(strong ? (z === 'tune' ? 6 : 4.6) : 2.2, strong ? (high / span) * 1.9 : 2.2));
    for (const m of s.marks) {
      if (m.z !== z) continue;
      const on = now(m.t, m.d), y = top + high - ((m.p - r[0] + (span - r[1] + r[0]) / 2) / span) * high;
      g.globalAlpha = on ? 1 : (m.old ? 0.42 : 1) * (strong ? 0.62 + 0.38 * m.v : 0.75);
      // the band under a melody only firms up; the players the card is about change ink while they sound
      g.fillStyle = on && strong ? (z === 'bass' ? k.accent : k.ink) : m.old && z === 'tune' ? k.ink : tone[z];
      brush(x(m.t), y, x(m.d), th * (on && strong && !o.still ? 1.5 : 1));
    }
  }
  const box = lay.drums;
  if (box) {
    const top = box[0] * h, high = (box[1] - box[0]) * h, big = o.step === 'rhythm', row = high / 3;
    for (const e of s.hits) {
      const b = band(e.s), on = now(e.t, 260), cy = top + row / 2 + ROW[b] * (high - row), tall = row * (big ? 0.42 + 0.58 * e.v : 0.6) * (on && !o.still ? 1.25 : 1), wide = big ? (b === 'low' ? 9 : b === 'mid' ? 7 : 4.5) : 1.8;
      g.globalAlpha = (e.old ? 0.42 : 1) * (big ? 0.45 + 0.55 * e.v : 0.75);
      g.fillStyle = on ? (b === 'mid' ? k.ink : k.accent) : b === 'low' ? k.ink : b === 'mid' ? k.accent : k.wash2;
      // drums fall and thin out: a wedge with its weight on the stroke
      const a = x(e.t); g.beginPath(); g.moveTo(a, cy - tall / 2); g.lineTo(a + wide, cy - tall * 0.36); g.lineTo(a + wide * 0.45, cy + tall / 2); g.lineTo(a, cy + tall * 0.42); g.closePath(); g.fill();
    }
  }
  g.globalAlpha = 1;
}
