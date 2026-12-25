/**
 * Notes → one gesture of the hand. Sounding notes that touch are drawn in a single stroke; where nothing sounds the stroke really stops.
 * The path keeps what has to be readable: a note sits level at its own height from its onset to its end, and the hand travels just before the next onset.
 */
import { BEAT } from '@kit/theory';
import type { Note } from '@kit/types';
import { clamp, ease, hash, mix } from './geom';

export interface Scale { x: (t: number) => number; y: (p: number) => number; /** Pixels per semitone. */ row: number }
/** One sample of the hand: `w` pressure 0…1, `n` index of the note (−1 while travelling), `u` place inside the note 0…1. */
export interface Dot { x: number; y: number; w: number; n: number; u: number }
export interface Mark { i: number; id: string; x: number; x1: number; y: number; y1: number; v: number; art?: Note['art']; lock: boolean }
export interface Run { dots: Dot[]; marks: Mark[]; seed: number }

/** Longest silence a hand still crosses without leaving the paper (a normal gap between notes, not a rest). */
export const JOIN = BEAT * 0.27;
export const bendAt = (n: Note, dt: number): number => { const c = n.c; if (!c?.length) return 0; if (dt <= c[0][0]) return c[0][1]; for (let i = 1; i < c.length; i++) if (dt <= c[i][0]) return mix(c[i - 1][1], c[i][1], (dt - c[i - 1][0]) / Math.max(1, c[i][0] - c[i - 1][0])); return c[c.length - 1][1]; };

/** Which notes belong to one stroke. Two pitches at once cannot be one hand, so chords become parallel strokes. `cuts` = phrase boundaries (ticks). */
export function strokes(notes: Note[], cuts: number[] = []): number[][] {
  const order = notes.map((_, i) => i).sort((a, b) => notes[a].t - notes[b].t || notes[b].p - notes[a].p), out: number[][] = [];
  for (const i of order) {
    const n = notes[i]; let best = -1, score = 1e9;
    out.forEach((r, k) => { const l = notes[r[r.length - 1]], gap = n.t - (l.t + l.d); if (gap > JOIN || gap < -Math.max(30, l.d * 0.3) || n.t <= l.t || l.art === 'staccato' || l.art === 'mute' || l.art === 'fall' || n.art === 'staccato' || n.art === 'mute') return; if (cuts.some((c) => c > l.t && c <= n.t + 2)) return; const s = Math.abs(l.p - n.p) + Math.abs(gap) / 480; if (s < score) { score = s; best = k; } });
    if (best < 0) out.push([i]); else out[best].push(i);
  }
  return out;
}

const STEP = 2.6;
export function runs(notes: Note[], s: Scale, cuts: number[] = []): Run[] {
  return strokes(notes, cuts).map((r): Run => {
    const dots: Dot[] = [], marks: Mark[] = [], L = r.map((i) => { const n = notes[i], x = s.x(n.t), x1 = Math.max(x + 2.5, s.x(n.t + n.d)); return { n, i, x, x1 }; }), seed = Math.round(L[0].n.t + L[0].n.p * 31);
    const end = (k: number, at: number) => s.y(L[k].n.p + bendAt(L[k].n, at));
    L.forEach((a, k) => {
      const { n } = a, z = L[k + 1], len = a.x1 - a.x, legato = n.art === 'legato' || n.art === 'slide', slideTo = z?.n.art === 'slide', stop = z ? Math.min(a.x1, z.x) : a.x1;
      // the hand leaves early enough to arrive on time; a slide leaves much earlier
      const lift = z ? clamp((stop - a.x) * (slideTo ? 0.62 : 0.42), 2, slideTo ? 60 : 20) : 0, from = z ? Math.max(a.x + len * 0.3, Math.min(stop, z.x) - lift) : a.x1, press = n.art === 'ghost' ? 0.34 : clamp(0.22 + n.v * 0.86, 0.2, 1) * (n.art === 'accent' || n.art === 'slap' ? 1.22 : 1);
      const steps = Math.max(2, Math.ceil((from - a.x) / STEP)), bow = Math.min(1.5, len * 0.022) * (hash(n.t, n.p) > 0.5 ? 1 : -1);
      for (let j = 0; j <= steps; j++) { const u = j / steps, x = mix(a.x, from, u), at = ((x - a.x) / Math.max(1, len)) * n.d, q = clamp((x - a.x) / Math.max(1, len), 0, 1), fall = n.art === 'fall' ? ease((q - 0.45) / 0.55) * 3.4 * s.row : 0; dots.push({ x, y: end(k, at) - Math.sin(u * Math.PI) * bow + fall, w: press, n: a.i, u: q }); }
      if (z) { const y0 = dots[dots.length - 1].y, y1 = end(k + 1, 0), d = z.x - from, m = Math.max(3, Math.ceil(Math.hypot(d, y1 - y0) / STEP)); for (let j = 1; j < m; j++) { const u = j / m; dots.push({ x: from + d * u, y: mix(y0, y1, ease(u)), w: press * (slideTo || legato ? 0.8 : 0.36), n: -1, u }); } }
      marks.push({ i: a.i, id: n.id, x: a.x, x1: a.x1, y: end(k, 0), y1: end(k, n.d), v: press, lock: !!n.lock, ...(n.art ? { art: n.art } : {}) });
    });
    return { dots, marks, seed };
  });
}
/** The part of a stroke that belongs to one note, with the way it leaves for the next. */
export function partOf(r: Run, i: number): Run { const a = r.dots.findIndex((d) => d.n === i); let z = a; while (z < r.dots.length && (r.dots[z].n === i || r.dots[z].n < 0)) z++; return { dots: a < 0 ? [] : r.dots.slice(a, z), marks: r.marks.filter((m) => m.i === i), seed: r.seed }; }
