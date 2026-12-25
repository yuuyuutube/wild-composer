/** A line of bass small enough to compare: the same yarn as on the loom, from the real notes. */
import { useEffect, useRef } from 'preact/hooks';
import { BAR } from '@kit/theory';
import type { Ground, Note } from '@kit/types';
import type { Range } from '../model/types';
import { isPeg } from './loom/paint';
import { loose, yarnOf } from './loom/yarn';

const INK = '#262b3d', MADDER = '#8e2f4a', LINE = '#d9d0c1', WOOD = '#b89566';
export interface ThreadProps {
  g: Ground; line: Note[]; range: Range; on?: boolean; h?: number; /** Bar lines and big-drum pegs underneath. */ rich?: boolean; class?: string;
  /** The tune above, faint. */ tune?: boolean;
  /** Heights shared by several rows, so that low looks low. */ span?: [number, number];
}
export const spanOf = (ls: Note[][]): [number, number] => { const ps = ls.flat().map((n) => n.p); return ps.length ? [Math.min(...ps) - 1, Math.max(Math.min(...ps) + 11, ...ps) + 1] : [28, 48]; };
export function Thread(p: ThreadProps) {
  const el = useRef<HTMLCanvasElement>(null), h = p.h ?? 44;
  useEffect(() => {
    const c = el.current!, draw = () => {
      const w = c.clientWidth; if (!w) return; const d = Math.min(2, devicePixelRatio || 1); c.width = Math.round(w * d); c.height = Math.round(h * d); const x = c.getContext('2d')!; x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, w, h);
      const r = p.range, per = (w - 6) / (r.b - r.a), X = (t: number) => 3 + (t - r.a) * per, ns = p.line.filter((n) => n.t + n.d > r.a && n.t < r.b), [lo, hi] = p.span ?? spanOf([ns]), foot = p.rich ? 12 : 4, top = p.tune ? h * 0.34 : 6, Y = (q: number) => h - foot - 5 - ((q - lo) / (hi - lo)) * (h - foot - top - 10), col = p.on ? MADDER : INK;
      if (p.rich) { x.beginPath(); for (let t = Math.ceil(r.a / BAR) * BAR; t <= r.b; t += BAR) { x.moveTo(X(t), 3); x.lineTo(X(t), h - 3); } x.strokeStyle = LINE; x.lineWidth = 1; x.stroke(); x.beginPath(); for (const k of p.g.drums) if (isPeg(k) && k.t >= r.a && k.t < r.b) { x.moveTo(X(k.t), h - 2); x.lineTo(X(k.t), h - 3 - 7 * k.v); } x.strokeStyle = WOOD; x.lineWidth = 2.4; x.stroke(); }
      if (p.tune && p.g.melody) { const m = p.g.melody.notes.filter((n) => n.t < r.b && n.t + n.d > r.a), a = Math.min(...m.map((n) => n.p)), b = Math.max(a + 7, ...m.map((n) => n.p)); x.beginPath(); for (const n of m) { const y = top - 4 - ((n.p - a) / (b - a)) * (top - 10); x.moveTo(X(n.t), y); x.lineTo(Math.max(X(n.t) + 2, X(n.t + n.d) - 1.5), y); } x.strokeStyle = '#ac9f89'; x.lineWidth = 1.6; x.lineCap = 'round'; x.stroke(); }
      x.save(); x.beginPath(); x.rect(0, 0, w, h); x.clip(); const y = yarnOf(ns, { X, Y, row: (h - foot - top) / (hi - lo), size: 0.3 * Math.min(1.35, h / 44), tps: (p.g.bpm / 60) * 960 }); x.fillStyle = col; x.beginPath();
      for (const s of y.strands) { const n = s.x.length; if (n < 2) continue; x.moveTo(s.x[0], s.y[0] - s.w[0] / 2); for (let i = 1; i < n; i++) x.lineTo(s.x[i], s.y[i] - s.w[i] / 2); for (let i = n - 1; i >= 0; i--) x.lineTo(s.x[i], s.y[i] + s.w[i] / 2); x.closePath(); } x.fill();
      x.beginPath(); for (const b of y.bits) if (loose(b.note)) { const s = y.strands[b.strand], a = s.x[b.i0], q = s.y[b.i0]; x.moveTo(a - 1.6, q - 2.4); x.lineTo(a + 2.4, q + 2.4); x.moveTo(a + 2.4, q - 2.4); x.lineTo(a - 1.6, q + 2.4); } x.strokeStyle = col; x.lineWidth = 1.2; x.stroke(); x.restore();
    };
    draw(); const ro = new ResizeObserver(draw); ro.observe(c); return () => ro.disconnect();
  }, [p.line, p.range.a, p.range.b, p.on, h, p.g, p.rich, p.tune, p.span?.[0], p.span?.[1]]);
  return <canvas ref={el} class={`bw-thread ${p.class ?? ''}`} style={{ height: `${h}px` }} aria-hidden="true" />;
}
