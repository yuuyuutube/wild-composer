/** Runs the picture: which place is open, who is on stage, and what the audio clock says they are playing. */
import type { RenderPlan } from '@song/model/materialize';
import { PLACES } from '../scene';
import { INKS, clamp, ease, grain, lerp, rnd } from '../scene/ink';
import { ACTORS, restStage, type Actor, type Frame, type Stage } from '../scene/stage';
import { SCENES } from '../music/lib';
import type { SceneId } from '../music/types';
import { sound } from './sound';

const WHO: Record<string, Actor> = { 'lane-lead': 'heron', 'lane-second': 'frog', 'lane-chords': 'cat', 'lane-chords2': 'cat', 'lane-chords3': 'cat', 'lane-bass': 'bear', 'lane-drums': 'tanuki' };
interface Track { t: Float64Array; end: Float64Array; p: Float32Array }
interface Score { tracks: Record<Actor, Track>; kick: Float64Array; snare: Float64Array; hat: Float64Array }
const KICK = ['kick', 'kickSoft', 'chipKick', 'taiko'], SNARE = ['snare', 'snareSoft', 'clap', 'chipSnare', 'rim', 'snap', 'brush'];

function read(plan: RenderPlan): Score {
  const raw: Record<Actor, Array<[number, number, number]>> = { cat: [], bear: [], tanuki: [], heron: [], frog: [] };
  for (const n of plan.notes) { const a = WHO[n.laneId]; if (a) { const l = raw[a][raw[a].length - 1]; if (a === 'cat' && l && Math.abs(l[0] - n.start) < 60) { l[1] = Math.max(l[1], n.start + n.dur); l[2] = Math.max(l[2], n.pitch); } else raw[a].push([n.start, n.start + n.dur, n.pitch]); } }
  for (const d of plan.drums) { const l = raw.tanuki[raw.tanuki.length - 1]; if (!l || d.at - l[0] > 30) raw.tanuki.push([d.at, d.at + 200, 60]); }
  const at = (names: string[] | null) => Float64Array.from(plan.drums.filter((d) => (names ? names.includes(d.voice) : !KICK.includes(d.voice) && !SNARE.includes(d.voice))).map((d) => d.at).sort((a, b) => a - b));
  const tracks = {} as Record<Actor, Track>;
  for (const a of ACTORS) { const r = raw[a].sort((x, y) => x[0] - y[0]); const ps = r.map((x) => x[2]), lo = Math.min(...ps, 200), hi = Math.max(...ps, 0), w = Math.max(5, hi - lo); tracks[a] = { t: Float64Array.from(r, (x) => x[0]), end: Float64Array.from(r, (x) => x[1]), p: Float32Array.from(r, (x) => (x[2] - lo) / w) }; }
  return { tracks, kick: at(KICK), snare: at(SNARE), hat: at(null) };
}
/** Index of the last value ≤ x, or −1. */
const last = (a: Float64Array, x: number) => { let lo = 0, hi = a.length; while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] <= x) lo = m + 1; else hi = m; } return lo - 1; };

export interface Want {
  /** One place filling the window, or all three side by side. */
  open: SceneId | null;
  /** The place under the pointer or focus while choosing. */
  hover: SceneId | null;
  on: Actor[];
  /** 0–6 steps done; sets the crowd and the hour. */
  steps: number;
  /** The whole piece is playing or ready to play: the hour follows the song. */
  whole: boolean;
  /** Where the ending begins, in ticks, when the current sound has one. */
  endFrom: number | null;
  top: number; bottom: number;
}
export type PanelRect = { x: number; y: number; w: number; h: number };

export class View {
  want: Want = { open: null, hover: null, on: [...ACTORS], steps: 6, whole: false, endFrom: null, top: 0, bottom: 0 };
  /** Called every frame while the three places are side by side, so buttons can follow. */
  onPanels: ((r: Record<SceneId, PanelRect>) => void) | null = null;
  private g: CanvasRenderingContext2D;
  s: Stage = restStage({ on: { cat: 0, bear: 0, tanuki: 0, heron: 0, frog: 0 } });
  private weights: number[] = [1, 1, 1];
  private off: HTMLCanvasElement[] = [];
  private turn = 0;
  private raf = 0;
  private then = 0;
  private plan: RenderPlan | null = null;
  private score: Score | null = null;
  private top = 0; private bottom = 0;
  private frames = 0;
  private slow = 0;
  private ratio = 2;
  still = false;

  constructor(private c: HTMLCanvasElement) {
    this.g = c.getContext('2d')!;
    const m = matchMedia('(prefers-reduced-motion: reduce)');
    this.still = m.matches; m.addEventListener('change', () => { this.still = m.matches; });
  }
  start() { this.then = performance.now(); const loop = (n: number) => { this.raf = requestAnimationFrame(loop); this.frame(n); }; this.raf = requestAnimationFrame(loop); }
  stop() { cancelAnimationFrame(this.raf); }
  /** Straight to the wished state, without the opening movement (first paint, tests). */
  settle() { const w = this.want; this.weights = SCENES.map((x) => (w.open ? (x === w.open ? 1 : 0) : 1)); this.top = w.top; this.bottom = w.bottom; for (const a of ACTORS) this.s.on[a] = w.on.includes(a) ? 1 : 0; }

  private frame(now: number) {
    const dt = Math.min(0.1, (now - this.then) / 1000); this.then = now;
    // a slow machine gets fewer pixels rather than fewer frames
    this.frames++; this.slow = lerp(this.slow, dt, 0.05); if (this.frames > 90 && this.slow > 0.03 && this.ratio > 1) { this.ratio -= 0.5; this.frames = 0; }
    const box = this.c.getBoundingClientRect(), w = Math.round(box.width), h = Math.round(box.height), q = Math.min(this.ratio, devicePixelRatio || 1);
    if (!w || !h) return;
    if (this.c.width !== Math.round(w * q) || this.c.height !== Math.round(h * q)) { this.c.width = Math.round(w * q); this.c.height = Math.round(h * q); }
    this.advance(dt);
    const g = this.g; g.setTransform(q, 0, 0, q, 0, 0);
    const f: Frame = { w, h, top: this.top, bottom: this.bottom };
    const sum = this.weights.reduce((a, b) => a + b, 0), only = SCENES.findIndex((_, i) => this.weights[i] / sum > 0.999);
    if (only >= 0) this.paint(g, SCENES[only], f);
    else this.triptych(g, f, sum, q);
  }

  private paint(g: CanvasRenderingContext2D, id: SceneId, f: Frame) {
    g.save(); g.fillStyle = INKS[id].paper; g.fillRect(0, 0, f.w, f.h); PLACES[id](g, f, this.s); g.restore(); grain(g, f.w, f.h);
  }

  /** The three places next to each other, divided by torn paper. Choosing one pulls its neighbours off the table. */
  private triptych(g: CanvasRenderingContext2D, f: Frame, sum: number, q: number) {
    const tall = f.w < 700, len = tall ? f.h : f.w, wide = tall ? f.w : f.h, k = Math.min(q, 1.5);
    let at = 0; const cut = [0]; for (const x of this.weights) { at += (x / sum) * len; cut.push(at); }
    this.turn = (this.turn + 1) % 3;
    const rects = {} as Record<SceneId, PanelRect>;
    SCENES.forEach((id, i) => {
      const a = cut[i], b = cut[i + 1]; rects[id] = tall ? { x: 0, y: a, w: f.w, h: b - a } : { x: a, y: 0, w: b - a, h: f.h };
      if (b - a < 1) return;
      const c = (this.off[i] ??= document.createElement('canvas')); const W = Math.round(f.w * k), H = Math.round(f.h * k), fresh = c.width !== W || c.height !== H;
      if (fresh) { c.width = W; c.height = H; }
      if (fresh || this.turn === i || this.weights[i] / sum > 0.5) { const o = c.getContext('2d')!; o.setTransform(k, 0, 0, k, 0, 0); this.paint(o, id, tall ? f : { ...f, bottom: Math.max(f.bottom, 40) }); }
      // the middle of the picture (where the players are) sits in the middle of its strip
      const mid = tall ? (f.top + (f.h - f.bottom - f.top) * (id === 'isekai' ? 0.74 : 0.62)) : f.w / 2, share = (b - a) / len, d = ((a + b) / 2 - mid) * (1 - ease((share - 0.4) / 0.6));
      g.save(); g.beginPath(); this.tear(g, a, wide, tall, i, i === 0); this.tear(g, b, wide, tall, i + 1, i === 2, true); g.closePath(); g.clip();
      g.fillStyle = INKS[id].paper; g.fillRect(0, 0, f.w, f.h);
      const over = 1; g.drawImage(c, tall ? 0 : d, tall ? d : 0, f.w * over, f.h * over); g.restore();
    });
    for (let i = 1; i < 3; i++) if (cut[i] > 1 && cut[i] < len - 1) { g.beginPath(); this.tear(g, cut[i] - 3, wide, tall, i, false); this.tear(g, cut[i] + 4, wide, tall, i + 5, false, true); g.closePath(); g.fillStyle = '#F7F1E4'; g.fill(); }
    this.onPanels?.(rects);
  }
  private tear(g: CanvasRenderingContext2D, at: number, wide: number, tall: boolean, salt: number, straight: boolean, back = false) {
    const n = 26, pts: Array<[number, number]> = [];
    for (let j = 0; j <= n; j++) { const u = (j / n) * wide, v = at + (straight ? 0 : (rnd(j, salt * 3 + 11) - 0.5) * 9 + Math.sin(j * 0.9 + salt) * 5); pts.push(tall ? [u, v] : [v, u]); }
    if (back) pts.reverse();
    pts.forEach(([x, y], j) => (j === 0 && !back ? g.moveTo(x, y) : g.lineTo(x, y)));
  }

  private advance(dt: number) {
    const s = this.s, w = this.want, go = (a: number, b: number, rate: number) => lerp(a, b, 1 - Math.exp(-dt * rate));
    s.still = this.still; if (!this.still) s.time += dt;
    this.top = go(this.top, w.top, 7); this.bottom = go(this.bottom, w.bottom, 7);
    const snap = this.still ? 60 : 4.6;
    this.weights = this.weights.map((x, i) => { const t = w.open ? (SCENES[i] === w.open ? 1 : 0) : w.hover === SCENES[i] ? 1.35 : 1; const y = go(x, t, snap); return Math.abs(y - t) < 0.002 ? t : y; });
    for (const a of ACTORS) { const t = w.on.includes(a) ? 1 : 0; s.on[a] = this.still ? t : clamp(s.on[a] + (t > s.on[a] ? dt / 1.15 : -dt / 0.5), 0, 1); }
    s.crowd = go(s.crowd, w.open ? 0.12 + (w.steps / 6) * 0.88 : 0.6, 1.2);
    const playing = sound.playing, plan = playing ? sound.plan : null;
    if (plan !== this.plan) { this.plan = plan; if (plan) this.score = read(plan); }
    const pos = plan ? sound.position() : 0;
    s.beat = plan ? pos / 960 : null;
    for (const a of ACTORS) {
      const p = s.pulse[a], k = plan && this.score ? this.score.tracks[a] : null, i = k ? last(k.t, pos) : -1;
      if (k && i >= 0) { const since = (pos - k.t[i]) / 960; p.hit = Math.exp(-since * 3.4); p.hold = go(p.hold, pos < k.end[i] ? 1 : 0, 16); p.pitch = go(p.pitch, k.p[i], 14); p.count = i + 1; } else { p.hit = go(p.hit, 0, 8); p.hold = go(p.hold, 0, 8); p.pitch = go(p.pitch, 0.5, 2); }
    }
    const d = (a: Float64Array | undefined) => { if (!plan || !a) return 0; const i = last(a, pos); return i < 0 ? 0 : Math.exp(-((pos - a[i]) / 960) * 4); };
    s.drums = { kick: d(this.score?.kick), snare: d(this.score?.snare), hat: d(this.score?.hat) };
    const hour = w.whole ? (plan ? clamp(pos / plan.lengthTicks) : sound.state.ended ? 1 : clamp(sound.position() / (32 * 3840))) : w.open ? 0.08 + w.steps * 0.09 : 0.4;
    s.progress = go(s.progress, hour, w.whole && plan ? 3 : 0.9);
    const bow = w.endFrom !== null && (plan ? pos > w.endFrom : sound.state.ended) ? (plan ? ease((pos - w.endFrom) / Math.max(1, plan.lengthTicks - w.endFrom)) : 1) : 0;
    s.bow = go(s.bow, bow, bow > s.bow ? 6 : 1.4); if (s.bow < 0.002) s.bow = 0;
  }
}
