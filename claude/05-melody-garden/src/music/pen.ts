/** A hand-drawn line → notes. Flat stretches become long notes, steps become new ones; with the magnet off the line itself is kept as one gliding note. */
import type { CurvePoint } from '@core/domain/types';
import { nearest, rungs, type Ground } from './harmony';
import { leafId, type Leaf, type Phrase, phrase, end } from './model';

export interface Dot { t: number; p: number }
export interface PenRules { ground: Ground; grid: number; magnet: boolean; only?: number[]; a: number; b: number }

export function snapPitch(p: number, t: number, r: PenRules): number {
  if (r.only) return nearest(r.only, p);
  if (!r.magnet || r.ground.free) return Math.round(p * 20) / 20;
  return nearest(rungs(r.ground, t, p - 8, p + 8), p);
}
export const snapTime = (t: number, grid: number, up = false) => (grid ? (up ? Math.round(t / grid) : Math.floor(t / grid + 0.35)) * grid : Math.round(t));
const at = (ds: Dot[], t: number): number => { if (t <= ds[0].t) return ds[0].p; for (let i = 1; i < ds.length; i++) if (ds[i].t >= t) { const a = ds[i - 1], b = ds[i], k = (t - a.t) / Math.max(1, b.t - a.t); return a.p + (b.p - a.p) * k; } return ds[ds.length - 1].p; };

export function penNotes(raw: Dot[], r: PenRules): Leaf[] {
  // time only moves forward along the line: going back over it keeps the later pitch
  const ds: Dot[] = [];
  for (const d of [...raw].sort((x, y) => x.t - y.t)) { const l = ds[ds.length - 1]; if (l && d.t - l.t < 8) l.p = d.p; else ds.push({ ...d }); }
  if (!ds.length) return [];
  const g = r.grid || 240, a = Math.max(r.a, Math.min(r.b - Math.min(g, r.b - r.a), snapTime(ds[0].t, r.grid)));
  const b = Math.min(r.b, Math.max(a + Math.min(g, r.b - r.a), r.grid ? Math.ceil((ds[ds.length - 1].t - r.grid * 0.35) / r.grid) * r.grid : Math.round(ds[ds.length - 1].t)));
  const v = 0.74, tap = ds[ds.length - 1].t - ds[0].t < g * 0.4;
  if (tap) return [{ id: leafId(), s: a, d: Math.max(60, Math.min(r.b - a, Math.max(g, 480)) - 24), p: snapPitch(ds[0].p, a, r), v }];
  if ((!r.magnet || r.ground.free) && !r.only) {
    const p0 = snapPitch(at(ds, a), a, r), d = b - a, c: CurvePoint[] = [];
    for (let i = 0; i <= 16; i++) { const o = Math.round((d * i) / 16), s = Math.round((at(ds, a + o) - p0) * 100) / 100; if (!c.length || o > c[c.length - 1].tickOffset) c.push({ tickOffset: o, semitones: i ? s : 0 }); }
    return [{ id: leafId(), s: a, d, p: p0, v, ...(c.some((x) => Math.abs(x.semitones) > 0.2) ? { c } : {}) }];
  }
  const out: Leaf[] = [];
  for (let t = a; t < b; t += g) {
    const w = Math.min(g, b - t), p = snapPitch(at(ds, t + w * 0.5), t, r), l = out[out.length - 1];
    if (l && l.p === p) l.d += w; else out.push({ id: leafId(), s: t, d: w, p, v });
  }
  return out.map((n, i) => ({ ...n, d: Math.max(60, n.d - 24), v: i === 0 ? 0.8 : v }));
}
/** The new line takes its own stretch of time; what it covers goes, what only touches it is shortened. */
export function drawInto(p: Phrase, ns: Leaf[]): Phrase {
  if (!ns.length) return p;
  const a = ns[0].s, b = Math.max(...ns.map(end));
  const kept = p.notes.filter((n) => !(n.s >= a - 20 && n.s < b)).map((n) => (n.s < a && end(n) > a ? { ...n, d: a - n.s - (a - n.s > 60 ? 20 : 0), ...(n.c ? { c: n.c.filter((x) => x.tickOffset <= a - n.s - (a - n.s > 60 ? 20 : 0)) } : {}) } : n)).filter((n) => n.d >= 30);
  return phrase(p.len, [...kept, ...ns]);
}
