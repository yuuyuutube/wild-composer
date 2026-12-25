/** Where everything is, what a finger touches and what a gesture does to the notes. Pure and tested; the component only passes events in. */
import { BAR, BEAT } from '@kit/theory';
import type { Seat } from '@kit/profile';
import type { LaneRole, Note } from '@kit/types';
import type { Exchange, Phrase, Range, Turn, Voice } from '../../model/types';
import { clamp, hash } from './geom';
import type { Scale } from './strand';

/** One quotation: the notes in `to` come from the notes in `from`. Ticks. */
export interface Link { from: { voice: string } & Range; to: { voice: string } & Range; how?: string }
export const linksOf = (x: Exchange['links']): Link[] => x.map((l) => ({ from: { voice: l.from.voice, a: l.from.at * BEAT, b: (l.from.at + l.from.len) * BEAT }, to: { voice: l.to.voice, a: l.to.at * BEAT, b: (l.to.at + l.to.len) * BEAT }, how: l.how }));
export const seatOf = (r: LaneRole): Seat => (r === 'bass' ? 'bass' : r === 'answer' ? 'answer' : r === 'harmony' || r === 'pad' ? 'keys' : r === 'rhythm' ? 'drums' : r === 'fx' ? 'extra' : 'melody');

export interface Band extends Scale { id: string; /** y of pitch 0. */ base: number; top: number; h: number; lo: number; hi: number; /** Thickness of the loudest stroke. */ size: number; /** The musician: left edge, feet and height. */ seat: { x: number; foot: number; s: number } }
export interface Space { w: number; h: number; narrow: boolean; gutter: number; ruler: number; foot: number; bottom: number; bar: number; width: number; x: (t: number) => number; t: (x: number) => number; bands: Band[]; band: (id: string) => Band | undefined }
export type Mode = 'stacked' | 'shared';
const HOME: Partial<Record<LaneRole, [number, number]>> = { bass: [36, 52], melody: [62, 79], answer: [57, 74], harmony: [55, 70], pad: [52, 67] };
/** The pitches a voice needs room for. Never less than a tenth, so a drone does not become a mountain. */
export function reach(v: Pick<Voice, 'role' | 'notes'>, more: Note[] = []): [number, number] {
  let lo = 1e9, hi = -1e9; for (const n of [...v.notes, ...more]) { const c = (n.c ?? []).map((k) => k[1]); lo = Math.min(lo, n.p + Math.min(0, ...c)); hi = Math.max(hi, n.p + Math.max(0, ...c)); } if (hi < lo) return HOME[v.role] ?? [57, 74];
  const add = Math.max(0, 9 - (hi - lo)) / 2; return [lo - add, hi + add];
}
export interface SpaceAsk { w: number; h: number; len: number; voices: Array<Pick<Voice, 'id' | 'role' | 'notes'>>; focus: string; mode: Mode; ground?: boolean; chords?: boolean; /** Pitch windows kept from before, so nothing slides away under a moving hand. */ keep?: Record<string, [number, number]>; extra?: Record<string, Note[]> }
export const FOLD = 620;
export function spaceOf(o: SpaceAsk): Space {
  const { w, h } = o, narrow = w < FOLD, n = Math.max(1, o.voices.length), gutter = narrow ? 74 : clamp(w * 0.128, 104, 138), ruler = 44, foot = o.ground === false ? 10 : narrow ? 38 : 46, bottom = h - foot, bars = Math.max(1, o.len / BAR), tail = narrow ? 18 : 26, bar = clamp((w - gutter - tail) / bars, narrow ? 138 : 104, 360), width = Math.max(w, gutter + tail + bar * bars);
  const x = (t: number) => gutter + (t / BAR) * bar, t = (q: number) => ((q - gutter) / bar) * BAR, win = o.voices.map((v) => o.keep?.[v.id] ?? reach(v, o.extra?.[v.id])), mid = win.map(([a, b]) => (a + b) / 2), order = o.voices.map((_, i) => i).sort((a, b) => mid[b] - mid[a] || a - b), H = bottom - ruler;
  const heavy = narrow ? 2.7 : n > 2 ? 1.5 : 1.25, sum = o.voices.reduce((a, v) => a + (v.id === o.focus ? heavy : 1), 0), bands: Band[] = []; let top = ruler;
  if (o.mode === 'shared') {
    const lo = Math.min(...win.map((q) => q[0])), hi = Math.max(...win.map((q) => q[1])), pad = narrow ? 20 : 26, row = Math.min((H - pad * 2) / Math.max(12, hi - lo), 14), base = ruler + H / 2 + ((lo + hi) / 2) * row, slot = H / n, s = clamp(slot * 0.96, 46, narrow ? 80 : 132);
    order.forEach((i, k) => { const v = o.voices[i]; bands.push({ id: v.id, base, top: ruler, h: H, lo: win[i][0], hi: win[i][1], row, x, y: (p) => base - p * row, size: clamp(row * 1.5, 8, v.id === o.focus ? 16 : 14), seat: { x: 2, foot: ruler + slot * (k + 0.5) + s * 0.5, s } }); });
  } else order.forEach((i) => {
    const v = o.voices[i], fh = (H * (v.id === o.focus ? heavy : 1)) / sum, [lo, hi] = win[i], pad = clamp(fh * 0.16, 12, 30), row = Math.min((fh - pad * 2) / (hi - lo), clamp(fh * 0.045, 8, 14)), base = top + fh / 2 + ((lo + hi) / 2) * row, s = clamp(fh * 0.94, 46, narrow ? 84 : 140);
    bands.push({ id: v.id, base, top, h: fh, lo, hi, row, x, y: (p) => base - p * row, size: clamp(fh * 0.095, 8.5, narrow ? 15 : 18), seat: { x: 2, foot: top + fh / 2 + s * 0.49, s } }); top += fh;
  });
  return { w, h, narrow, gutter, ruler, foot, bottom, bar, width, x, t, bands, band: (id) => bands.find((b) => b.id === id) };
}

/** Between two arrangements of the room, so a voice walks to its new place instead of jumping there. */
export function between(a: Space, b: Space, k: number): Space {
  if (k >= 1 || a.w !== b.w || a.h !== b.h) return b; const m = (p: number, q: number) => p + (q - p) * k;
  const bands = b.bands.map((z): Band => { const o = a.band(z.id); if (!o) return z; const row = m(o.row, z.row), base = m(o.base, z.base); return { ...z, row, base, y: (p) => base - p * row, top: m(o.top, z.top), h: m(o.h, z.h), size: m(o.size, z.size), seat: { x: z.seat.x, foot: m(o.seat.foot, z.seat.foot), s: m(o.seat.s, z.seat.s) } }; });
  return { ...b, bands, band: (id) => bands.find((q) => q.id === id) };
}

// ── what is under a finger ──
export const pitchAt = (b: Band, y: number) => b.lo + (b.y(b.lo) - y) / b.row;
export interface Touch { voice: string; i: number; edge: boolean }
/** The nearest note, with a hand-sized margin. Only `only` voices are looked at when given. The right end is a grip for length. */
export function touch(s: Space, voices: Voice[], px: number, py: number, finger: boolean, only?: string, picked?: Set<string>): Touch | null {
  let best: (Touch & { k: number }) | null = null; const mx = finger ? 14 : 7, my = finger ? 24 : 13;
  for (const v of voices) { if (only && v.id !== only) continue; const b = s.band(v.id); if (!b) continue; v.notes.forEach((n, i) => { const a = s.x(n.t), z = s.x(n.t + n.d), sel = picked?.has(n.id), out = sel ? 24 : mx; if (px < a - mx || px > z + out) return; const at = clamp((px - a) / Math.max(1, z - a), 0, 1) * n.d; let c = 0; if (n.c?.length) { for (const q of n.c) if (q[0] <= at) c = q[1]; } const dy = Math.abs(py - b.y(n.p + c)); if (dy > Math.max(my, b.size)) return; const k = dy + (px < a ? a - px : px > z ? px - z : 0) - (sel ? 6 : 0); if (!best || k < best.k) best = { voice: v.id, i, edge: px > z - Math.min(10, (z - a) * 0.3) && (sel || z - a > 16), k }; }); }
  return best && { voice: (best as Touch).voice, i: (best as Touch).i, edge: (best as Touch).edge };
}
/** Which voice a point on empty paper belongs to. In shared space it is always the one being written. */
export const voiceAt = (s: Space, py: number, mode: Mode, focus: string): string => (mode === 'shared' ? focus : s.bands.find((b) => py >= b.top && py < b.top + b.h)?.id ?? focus);
export const boxed = (s: Space, v: Voice, x0: number, y0: number, x1: number, y1: number): string[] => { const b = s.band(v.id); if (!b) return []; const [l, r] = x0 < x1 ? [x0, x1] : [x1, x0], [t, u] = y0 < y1 ? [y0, y1] : [y1, y0]; return v.notes.filter((n) => s.x(n.t + n.d) > l && s.x(n.t) < r && b.y(n.p) > t - 5 && b.y(n.p) < u + 5).map((n) => n.id); };

// ── phrases ──
/** Until the listening engine speaks: a phrase ends where at least most of a beat is silent. */
export function roughPhrases(notes: Note[]): Phrase[] { const ns = [...notes].sort((a, b) => a.t - b.t), out: Phrase[] = []; let end = 0; for (const n of ns) { const l = out[out.length - 1]; if (!l || n.t - end >= BEAT * 0.9) out.push({ id: `ph-${n.id}`, a: n.t, b: n.t + n.d, notes: [n.id], why: '', sure: 0.5, ending: 'unknown' }); else { l.notes.push(n.id); l.b = Math.max(l.b, n.t + n.d); } end = Math.max(end, n.t + n.d); } return out; }
export const phraseOf = (ps: Phrase[], id: string) => ps.find((p) => p.notes.includes(id));
/** Moving a boundary can only put whole notes on one side or the other, and both phrases keep at least one. */
export function cutAt(notes: Note[], a: Phrase, b: Phrase, t: number): number { const ns = notes.filter((n) => a.notes.includes(n.id) || b.notes.includes(n.id)).sort((p, q) => p.t - q.t), on = [...new Set(ns.map((n) => n.t))].slice(1); return on.length ? on.reduce((m, q) => (Math.abs(q - t) < Math.abs(m - t) ? q : m)) : b.a; }

// ── gestures ──
/** Notes nobody may touch: the voice is locked, the note is, or the phrase around it is held. */
export const fixed = (v: Pick<Voice, 'lock' | 'held'>, n: Note) => v.lock || !!n.lock || v.held.some((h) => n.t < h.b && n.t + n.d > h.a);
export type Snap = (x: { voice: string; t: number; p: number; what: 'start' | 'end' | 'pitch' }) => { t: number; p: number };
export const plainSnap: Snap = (x) => ({ t: Math.round(x.t / 240) * 240, p: Math.round(x.p) });
/** The held note decides where the hand snaps; the others keep their distance. Returns null when a fixed note is among them. */
export function carry(v: Voice, ids: string[], lead: string, dt: number, dp: number, len: number, snap: Snap): Note[] | null {
  const set = new Set(ids), moving = v.notes.filter((n) => set.has(n.id)), l = moving.find((n) => n.id === lead); if (!l || moving.some((n) => fixed(v, n))) return null;
  const s = Math.abs(dt) < 1 ? { t: l.t, p: snap({ voice: v.id, t: l.t, p: l.p + dp, what: 'pitch' }).p } : snap({ voice: v.id, t: l.t + dt, p: l.p + dp, what: 'start' }), lo = Math.min(...moving.map((n) => n.t)), hi = Math.max(...moving.map((n) => n.t + n.d)), mt = clamp(s.t - l.t, -lo, len - hi), mp = Math.abs(dp) < 0.5 ? 0 : clamp(s.p - l.p, -Math.min(...moving.map((n) => n.p)), 127 - Math.max(...moving.map((n) => n.p)));
  return v.notes.map((n) => (set.has(n.id) ? { ...n, t: n.t + mt, p: n.p + mp } : n));
}
export function stretch(v: Voice, id: string, end: number, len: number, snap: Snap): Note[] | null { const n = v.notes.find((q) => q.id === id); if (!n || fixed(v, n)) return null; const e = clamp(snap({ voice: v.id, t: end, p: n.p, what: 'end' }).t, n.t + 120, len), scale = (e - n.t) / n.d; return v.notes.map((q) => (q.id === id ? { ...q, d: e - n.t, ...(q.c ? { c: q.c.map(([a, b]): [number, number] => [a * scale, b]) } : {}) } : q)); }
export const erase = (v: Voice, ids: Iterable<string>): Note[] => { const s = new Set(ids); return v.notes.filter((n) => !s.has(n.id) || fixed(v, n)); };
/** A new note takes the place it has, up to a beat, and never lands on a fixed one. */
export function put(v: Voice, t: number, p: number, len: number, id: string): Note[] | null { const next = Math.min(len, ...v.notes.filter((n) => n.t > t).map((n) => n.t)), d = Math.min(BEAT, next - t); if (d < 60 || t < 0 || v.lock || v.held.some((h) => t < h.b && t + d > h.a) || v.notes.some((n) => n.t <= t && n.t + n.d > t + 30 && fixed(v, n))) return null; return [...v.notes.map((n) => (n.t < t && n.t + n.d > t ? { ...n, d: t - n.t } : n)).filter((n) => n.t !== t || fixed(v, n)), { id, t, d: Math.round(d * 0.92), p, v: 0.75 }].sort((a, b) => a.t - b.t); }
/** What was drawn replaces what was there, except fixed notes. */
export function lay(v: Voice, drawn: Note[]): Note[] { if (!drawn.length) return v.notes; const a = Math.min(...drawn.map((n) => n.t)), b = Math.max(...drawn.map((n) => n.t + n.d)), keep = v.notes.filter((n) => fixed(v, n) || n.t + n.d <= a || n.t >= b), wall = keep.filter((n) => fixed(v, n)); return [...keep, ...drawn.filter((d) => !wall.some((w) => d.t < w.t + w.d && d.t + d.d > w.t) && !v.held.some((h) => d.t < h.b && d.t + d.d > h.a))].sort((p, q) => p.t - q.t); }
/** A drawn line when nobody else interprets it: one note per half beat or longer, where the hand stayed. */
export function rough(points: Array<{ t: number; p: number }>, voice: string, snap: Snap, id: (i: number) => string): Note[] { if (!points.length) return []; const ps = [...points].sort((a, b) => a.t - b.t), a = snap({ voice, t: ps[0].t, p: ps[0].p, what: 'start' }).t, z = ps[ps.length - 1].t, out: Note[] = []; for (let t = a; t < Math.max(z, a + 1); t += BEAT / 2) { const near = ps.reduce((m, q) => (Math.abs(q.t - t - BEAT / 4) < Math.abs(m.t - t - BEAT / 4) ? q : m)), p = snap({ voice, t, p: near.p, what: 'pitch' }).p, l = out[out.length - 1]; if (l && l.p === p && l.d < BEAT * 1.9) l.d += BEAT / 2; else out.push({ id: id(out.length), t, d: Math.round(BEAT / 2 - 38), p, v: 0.72 }); } return out; }

// ── turns ──
export const turnAt = (ts: Turn[], t: number) => ts.find((q) => t >= q.a && t < q.b);
export const leads = (q: Turn | undefined, id: string) => !q || q.lead === 'all' || q.lead === 'both' || q.lead === id;
/** A scissor-cut patch of paper around the notes between a and b: long straight cuts that follow the line, never a box. */
export function patch(b: Band, notes: Note[], r: Range, pad: number, step = 74): Array<[number, number, number]> {
  const x0 = b.x(r.a) - 3, x1 = b.x(r.b) - 5, k = Math.max(2, Math.round((x1 - x0) / step)), ns = notes.filter((n) => n.t < r.b && n.t + n.d > r.a), mid = b.y((b.lo + b.hi) / 2), up: Array<[number, number, number]> = [], dn: Array<[number, number, number]> = []; let last: [number, number] = [mid - pad, mid + pad];
  for (let i = 0; i <= k; i++) { const x = x0 + ((x1 - x0) * i) / k + (i && i < k ? (hash(i, r.a) - 0.5) * step * 0.4 : 0), near = ns.filter((n) => b.x(n.t) < x + step * 0.8 && b.x(n.t + n.d) > x - step * 0.8), at: [number, number] = near.length ? [Math.min(...near.map((n) => b.y(n.p))), Math.max(...near.map((n) => b.y(n.p)))] : last; last = at; up.push([x + (i ? 0 : 5), at[0] - pad - hash(i, r.b) * 9, 1]); dn.push([x - (i ? 4 : 0), at[1] + pad + hash(i + 40, r.a) * 9, 1]); }
  return [...up, ...dn.reverse()];
}
