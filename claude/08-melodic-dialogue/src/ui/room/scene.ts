/** The picture itself: data and state in, ink out. `drawRoom` changes only when the music or the view does; `drawLive` runs every frame. */
import type { Seat } from '@kit/profile';
import { BAR, BEAT, noteName } from '@kit/theory';
import type { Ground, Hit, Note } from '@kit/types';
import type { Phrase, Range, Turn, Voice } from '../../model/types';
import { clamp, curve, ease, wob, type Pt } from './geom';
import { fixed, leads, patch, turnAt, type Band, type Link, type Space } from './layout';
import { paint, paintGhost, type LookId } from './looks';
import { BOX, GROUND, figure, toolFor, type Act, type Fill, type PersonId } from './people';
import { partOf, runs, type Run } from './strand';

export const PAGE = '#eeeae2', LIGHT = '#fbf9f3', INK = '#1e1c1a', INK2 = '#5e5850', INK3 = '#8f877c', LINE = '#d3cabb', WOOD = '#cda878', PALE = '#cdc4b5', ACCENT = '#0b7f86';
/** Quiet printing inks, by seat order. */
export const INKS = ['#1e1c1a', '#7a4a36', '#5b5f3a', '#44566a', '#6a5560', '#5e5850'];
export const FONT = '-apple-system, "Helvetica Neue", Helvetica, "PingFang TC", sans-serif';
export interface Show { chords: boolean; ground: boolean; names: boolean; phrases: boolean; links: boolean; turns: boolean }
export interface Scene {
  s: Space; ground: Ground; voices: Voice[]; focus: string; look: Record<string, LookId>; ink: Record<string, string>; players: Record<string, { id: PersonId; seat: Seat }>;
  phrases: Record<string, Phrase[]>; links: Link[]; turns: Turn[]; ghost: { voice: string; notes: Note[] } | null; range: Range | null; selected: Set<string>; show: Show;
  /** Strokes per voice, made once per change. */ strands: Record<string, Run[]>; ghostRuns: Run[];
  /** Horizontal scroll, px. */ sx: number;
}
export function strandsOf(s: Space, voices: Voice[], phrases: Record<string, Phrase[]>): Record<string, Run[]> { return Object.fromEntries(voices.map((v) => { const b = s.band(v.id); return [v.id, b ? runs(v.notes, b, (phrases[v.id] ?? []).slice(1).map((p) => p.a)) : []]; })); }
type G = CanvasRenderingContext2D;
/** Strokes of the notes that pass, and of the rest: travelling parts go with the note they leave. */
function split(rs: Run[], pass: (i: number) => boolean): [Run[], Run[]] { const a: Run[] = [], b: Run[] = []; for (const r of rs) { const f = r.marks.map((m) => pass(m.i)); if (f.every(Boolean)) a.push(r); else if (!f.some(Boolean)) b.push(r); else { let from = 0; for (let i = 1; i <= f.length; i++) if (i === f.length || f[i] !== f[from]) { const ms = r.marks.slice(from, i), x0 = ms[0].x, x1 = i < f.length ? r.marks[i].x : Infinity, part = { ...r, marks: ms, dots: r.dots.filter((d) => (d.n >= 0 ? ms.some((m) => m.i === d.n) : d.x >= x0 && d.x < x1 - 0.5 && i === f.length)) }; (f[from] ? a : b).push(part); from = i; } } } return [a, b]; }
const seen = (sc: Scene, x0: number, x1: number) => x1 > sc.sx + sc.s.gutter - 60 && x0 < sc.sx + sc.s.w + 60;
const near = (sc: Scene, rs: Run[]) => rs.filter((r) => seen(sc, r.dots[0].x, r.dots[r.dots.length - 1].x));

/** A loop of pencil around the quoted notes, run a little past where it began. A long quotation (a canon) is only taken by its beginning: the loop stays open. */
const LONG = BEAT * 9, TAKE = BEAT * 4.5;
interface Loop { pts: Pt[]; d: string }
function lasso(b: Band, notes: Note[], r: Range): Loop | null {
  const open = r.b - r.a > LONG, ns = notes.filter((n) => n.t >= r.a - 20 && n.t < (open ? r.a + TAKE : r.b - 20)); if (!ns.length) return null; const a = Math.min(...ns.map((n) => n.t)), z = Math.max(...ns.map((n) => n.t + n.d)), pad = b.size * 0.5 + 6, k = Math.max(3, Math.round((b.x(z) - b.x(a)) / 30)), up: Pt[] = [], dn: Pt[] = [], w = (b.x(z) - b.x(a)) / k;
  for (let i = 0; i <= k; i++) { const x = b.x(a) + w * i, n = ns.filter((q) => b.x(q.t) < x + 58 && b.x(q.t + q.d) > x - 58), ys = (n.length ? n : ns).map((q) => b.y(q.p)); up.push([x, Math.min(...ys) - pad + wob(i * 0.9, a) * 2.5]); dn.push([x, Math.max(...ys) + pad + wob(i * 0.8, z) * 2.5]); }
  const left: Pt = [b.x(a) - pad * 0.9, (up[0][1] + dn[0][1]) / 2]; if (open) return { pts: [...up, ...dn], d: curve([...[...up].reverse(), left, ...dn.slice(0, -1)], true) };
  const p: Pt[] = [...up, [b.x(z) + pad * 0.9, (up[k][1] + dn[k][1]) / 2], ...[...dn].reverse(), left]; return { pts: p, d: curve([...p, [p[0][0] - 1, p[0][1] - 2.4], [p[1][0], p[1][1] - 3], [p[2][0] - 8, p[2][1] - 1.5]], true) };
}
interface Arc { link: Link; from: Loop; to: Loop; c: [number, number][] }
function arcOf(sc: Scene, l: Link): Arc | null {
  const a = sc.s.band(l.from.voice), b = sc.s.band(l.to.voice), va = sc.voices.find((v) => v.id === l.from.voice), vb = sc.voices.find((v) => v.id === l.to.voice); if (!a || !b || !va || !vb) return null; const own = (v: Voice) => (sc.ghost?.voice === v.id ? [...v.notes, ...sc.ghost.notes] : v.notes), f = lasso(a, own(va), l.from), t = lasso(b, own(vb), l.to); if (!f || !t) return null;
  // leave from the side of the loop that faces the answer, arrive at its beginning
  const box = (p: Pt[]) => ({ x0: Math.min(...p.map((q) => q[0])), x1: Math.max(...p.map((q) => q[0])), y0: Math.min(...p.map((q) => q[1])), y1: Math.max(...p.map((q) => q[1])) }), F = box(f.pts), T = box(t.pts), down = (T.y0 + T.y1) / 2 > (F.y0 + F.y1) / 2, edge = (p: Pt[], x: number, low: boolean) => { const c = p.filter((q) => Math.abs(q[0] - x) < 24), y = (c.length ? c : p).map((q) => q[1]); return low ? Math.max(...y) : Math.min(...y); };
  const apart = T.x0 > F.x1 - 12, sx = apart ? F.x1 - Math.min(26, (F.x1 - F.x0) * 0.2) : F.x0 + (F.x1 - F.x0) * 0.3, ex = apart ? T.x0 + Math.min(20, (T.x1 - T.x0) * 0.15) : T.x0 + (T.x1 - T.x0) * 0.16, sy = edge(f.pts, sx, down), ey = edge(t.pts, ex, !down), hang = clamp(Math.abs(ey - sy) * 0.55, 26, 90) * (down ? 1 : -1), pull = clamp((ex - sx) * 0.3, 10, 60);
  return { link: l, from: f, to: t, c: [[sx, sy], [sx + pull, sy + hang], [ex - pull * 1.2, ey - hang * 0.5], [ex, ey]] };
}
const onArc = (c: Arc['c'], u: number): [number, number] => { const v = 1 - u, k = [v * v * v, 3 * v * v * u, 3 * v * u * u, u * u * u]; return [c.reduce((a, p, i) => a + p[0] * k[i], 0) + wob(u * 4, c[0][0]) * 1.1, c.reduce((a, p, i) => a + p[1] * k[i], 0) + wob(u * 4 + 9, c[0][1]) * 1.1]; };
function drawArc(g: G, a: Arc, u0: number, u1: number, head: boolean) { g.beginPath(); const n = 34; for (let i = 0; i <= n; i++) { const p = onArc(a.c, u0 + ((u1 - u0) * i) / n); if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); } g.stroke(); if (head) { const e = onArc(a.c, u1), f = onArc(a.c, Math.max(0, u1 - 0.06)), k = Math.atan2(e[1] - f[1], e[0] - f[0]); g.beginPath(); g.moveTo(e[0] - Math.cos(k - 0.55) * 7, e[1] - Math.sin(k - 0.55) * 7); g.lineTo(e[0], e[1]); g.lineTo(e[0] - Math.cos(k + 0.5) * 8, e[1] - Math.sin(k + 0.5) * 8); g.stroke(); } }
export const arcsOf = (sc: Scene): Arc[] => (sc.show.links ? sc.links.flatMap((l) => { const a = arcOf(sc, l); return a ? [a] : []; }) : []);

const KIND = (v: Hit['s']) => (/^(kick|chipKick|taiko|tomLow)/.test(v) ? 'low' : /^(snare|clap|rim|chipSnare|brush|snap)/.test(v) ? 'back' : /^(hat|chipHat|ride|shaker|tamb|crash|triangle)/.test(v) ? 'top' : 'mid');
/** Scrolled music goes behind the musicians: the paper ends where they sit, cut by hand. At the very start nothing is hidden. */
const edge = (g: G, sc: Scene) => { const x = sc.s.gutter - (sc.sx > 1 ? 6 : 26); g.beginPath(); g.moveTo(x + 3, 0); g.lineTo(sc.s.w, 0); g.lineTo(sc.s.w, sc.s.h); g.lineTo(x, sc.s.h); g.closePath(); g.clip(); };
export function drawRoom(g: G, sc: Scene, arcs: Arc[]) {
  const { s, voices } = sc; g.clearRect(0, 0, s.w, s.h); g.save(); edge(g, sc); g.translate(-sc.sx, 0); g.lineCap = 'round'; g.lineJoin = 'round';
  // ── whose turn it is: a cut piece of lighter paper under their line ──
  if (sc.show.turns) for (const t of sc.turns) for (const v of voices) { const b = s.band(v.id)!; if (!(t.lead === 'both' || t.lead === 'all' ? v.notes.some((n) => n.t < t.b && n.t + n.d > t.a) && !t.quiet.includes(v.id) : t.lead === v.id) || !seen(sc, b.x(t.a), b.x(t.b))) continue; g.fillStyle = LIGHT; g.fill(new Path2D(curve(patch(b, v.notes, t, b.size * 1.1 + 12).map(([x, y, c]): Pt => [x, clamp(y, s.ruler + 3, s.bottom - 1), c])))); }
  // ── time and harmony, at the top ──
  const bars = Math.round(sc.ground.len / BAR); g.textBaseline = 'alphabetic'; g.fillStyle = INK3; g.strokeStyle = INK3; g.lineWidth = 1;
  for (let i = 0; i <= bars; i++) { const x = s.x(i * BAR); if (!seen(sc, x, x)) continue; g.globalAlpha = 0.8; g.beginPath(); g.moveTo(x, s.ruler - 9); g.lineTo(x + 0.4, s.ruler - 2); g.stroke(); if (i < bars) for (let k = 1; k < 4; k++) { g.globalAlpha = 0.45; const bx = s.x(i * BAR + k * BEAT); g.beginPath(); g.moveTo(bx, s.ruler - 5); g.lineTo(bx, s.ruler - 2.4); g.stroke(); } } g.globalAlpha = 1;
  if (sc.show.chords) { g.font = `400 12.5px ${FONT}`; g.fillStyle = INK2; let last = ''; for (const c of sc.ground.chords) { const x = s.x(c.start); if (c.sym !== last || c.start % (4 * BAR) === 0) g.fillText(c.sym, x + 1, s.ruler - 18); last = c.sym; } }
  if (sc.range) { const a = s.x(sc.range.a), b = s.x(sc.range.b); g.fillStyle = ACCENT; g.globalAlpha = 0.14; g.fillRect(a, 6, b - a, s.ruler - 8); g.globalAlpha = 1; g.strokeStyle = ACCENT; g.lineWidth = 2; g.beginPath(); g.moveTo(a, s.ruler - 12); g.lineTo(a, s.ruler - 2); g.lineTo(b, s.ruler - 2); g.lineTo(b, s.ruler - 12); g.stroke(); }
  // ── who took what from whom: pencil, under the ink ──
  g.strokeStyle = INK3; g.lineWidth = 1.05; for (const a of arcs) { g.stroke(new Path2D(a.from.d)); g.stroke(new Path2D(a.to.d)); drawArc(g, a, 0, 1, true); }
  // ── the voices ──
  const solo = voices.some((v) => v.solo);
  for (const v of [...voices].sort((a, b) => Number(a.id === sc.focus) - Number(b.id === sc.focus))) {
    const b = s.band(v.id)!, rs = near(sc, sc.strands[v.id] ?? []), quiet = v.muted || (solo && !v.solo), [lead, back] = sc.show.turns ? split(rs, (i) => leads(turnAt(sc.turns, v.notes[i]?.t ?? 0), v.id)) : [rs, []];
    g.globalAlpha = quiet ? 0.26 : 1; paint(g, sc.look[v.id], back, { ink: sc.ink[v.id], paper: PAGE, size: b.size * 0.56 }); paint(g, sc.look[v.id], lead, { ink: sc.ink[v.id], paper: sc.show.turns && sc.turns.length ? LIGHT : PAGE, size: b.size }); g.globalAlpha = 1;
    // selected notes carry the accent, a level grip at the end
    v.notes.forEach((n, i) => { if (!sc.selected.has(n.id) || !seen(sc, s.x(n.t), s.x(n.t + n.d))) return; const r = rs.find((q) => q.marks.some((m) => m.i === i)); if (!r) return; paint(g, sc.look[v.id], [partOf(r, i)], { ink: ACCENT, paper: PAGE, size: b.size * 1.05 }); const x = s.x(n.t + n.d) + 5, y = r.marks.find((m) => m.i === i)!.y1; if (!fixed(v, n)) { g.strokeStyle = ACCENT; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y - 7); g.lineTo(x + 0.6, y + 7); g.stroke(); } });
    // pinned: held phrases, locked notes, a locked voice
    const pins = v.lock ? (v.notes[0] ? [v.notes[0]] : []) : [...v.held.flatMap((h) => { const n = v.notes.find((q) => q.t < h.b && q.t + q.d > h.a); return n ? [n] : []; }), ...v.notes.filter((n) => n.lock && !v.held.some((h) => n.t < h.b && n.t + n.d > h.a))];
    for (const n of pins) pin(g, s.x(n.t) - 1, b.y(n.p) - b.size * 0.7 - 5, sc.ink[v.id]);
    if (sc.show.names && v.id === sc.focus) { g.font = `500 10.5px ${FONT}`; g.fillStyle = INK2; let free = -99; for (const n of v.notes) { const x = s.x(n.t), t = noteName(Math.round(n.p)); if (x < free || !seen(sc, x, x + 20)) continue; g.strokeStyle = sc.show.turns && leads(turnAt(sc.turns, n.t), v.id) && sc.turns.length ? LIGHT : PAGE; g.lineWidth = 3.4; g.strokeText(t, x, b.y(n.p) + b.size * 0.62 + 13); g.fillText(t, x, b.y(n.p) + b.size * 0.62 + 13); free = x + g.measureText(t).width + 3; } }
    if (sc.show.phrases && v.id === sc.focus) { const y = braceY(b); g.strokeStyle = INK2; g.lineWidth = 1.1; for (const p of sc.phrases[v.id] ?? []) { const x0 = s.x(p.a), x1 = s.x(p.b) - 2; g.beginPath(); g.moveTo(x0, y - 4); g.quadraticCurveTo(x0 + 1, y, x0 + 7, y + 0.4); g.lineTo(x1 - 7, y - 0.4); g.quadraticCurveTo(x1 - 1, y, x1, y - 4); g.stroke(); } }
  }
  if (sc.ghost) { const b = s.band(sc.ghost.voice); if (b) paintGhost(g, sc.ghostRuns, { ink: ACCENT, paper: PAGE, size: b.size }); }
  // ── the floor: bass and drums as they came ──
  if (sc.show.ground) floor(g, sc);
  g.restore();
}
export const braceY = (b: Band) => b.top + b.h - 9;
function pin(g: G, x: number, y: number, ink: string) { g.save(); g.translate(x, y); g.fillStyle = ink; g.strokeStyle = ink; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-3, 0); g.quadraticCurveTo(-3.4, -5.4, 0.2, -5.6); g.quadraticCurveTo(3.6, -5.4, 3, 0); g.stroke(); g.beginPath(); g.moveTo(-4.8, -0.6); g.lineTo(4.8, -0.2); g.lineTo(4.4, 6.6); g.lineTo(-4.4, 6.2); g.closePath(); g.fill(); g.restore(); }
function floor(g: G, sc: Scene) {
  const { s, ground } = sc, y = s.bottom + s.foot * 0.62, bass = ground.bass && !sc.voices.some((v) => v.role === 'bass') ? ground.bass.notes : [];
  if (bass.length) { const ps = bass.map((n) => n.p), lo = Math.min(...ps), hi = Math.max(...ps, lo + 7), by = (p: number) => s.bottom + 13 - ((p - lo) / (hi - lo)) * 11; g.strokeStyle = INK3; g.lineWidth = 2; for (const n of bass) { const x = s.x(n.t); if (!seen(sc, x, x + 40)) continue; g.beginPath(); g.moveTo(x, by(n.p)); g.lineTo(s.x(n.t + n.d) - 1, by(n.p)); g.stroke(); } }
  g.strokeStyle = INK2; g.fillStyle = INK2; for (const h of ground.drums) { const x = s.x(h.t); if (!seen(sc, x, x)) continue; const k = 0.35 + h.v * 0.5; g.globalAlpha = 0.3 + h.v * 0.35; const kind = KIND(h.s); if (kind === 'low') { g.beginPath(); g.moveTo(x - 1, y + 9 - 5.5 * k); g.quadraticCurveTo(x + 5.5 * k, y + 8 - 4 * k, x + 4.6 * k, y + 10); g.quadraticCurveTo(x, y + 12 + 3 * k, x - 3.4 * k, y + 10); g.quadraticCurveTo(x - 3.6 * k, y + 7, x - 1, y + 9 - 5.5 * k); g.fill(); } else if (kind === 'back') { g.lineWidth = 1.7; g.beginPath(); g.moveTo(x - 0.8, y - 3 * k); g.lineTo(x + 0.6, y + 8 * k); g.stroke(); } else if (kind === 'top') { g.lineWidth = 1.1; g.beginPath(); g.moveTo(x - 1.8, y - 5.5); g.lineTo(x + 1.6, y - 5.5 - 3 * k); g.stroke(); } else { g.lineWidth = 1.3; g.beginPath(); g.moveTo(x - 2.4 * k, y + 3); g.lineTo(x + 2.4 * k, y + 2.4); g.stroke(); } } g.globalAlpha = 1;
}

// ── every frame ──
export interface Live { pos: number | null; lit: Set<string>; acts: Record<string, Act>; reduced: boolean; /** A refused drag: which voice, and how long ago 0…1. */ no?: { voice: string; k: number } | null; hand?: Array<[number, number]> | null; box?: [number, number, number, number] | null; label?: { x: number; y: number; text: string } | null }
const paths = new Map<string, Path2D>(); const path = (d: string) => { let p = paths.get(d); if (!p) { if (paths.size > 1500) paths.clear(); p = new Path2D(d); paths.set(d, p); } return p; };
export function drawPerson(g: G, id: PersonId, seat: Seat, act: Act, o: { x: number; foot: number; s: number; ink: string; paper: string; alpha?: number }): [number, number] {
  const k = o.s / BOX.h, f = figure(id, toolFor(id, seat), act), col: Record<Fill, string> = { ink: id === 'you' ? INK : o.ink, paper: o.paper, wood: WOOD, pale: PALE, accent: ACCENT, none: 'transparent' }; g.save(); g.globalAlpha = o.alpha ?? 1; g.translate(o.x, o.foot - GROUND * k); g.scale(k, k); g.lineCap = 'round'; g.lineJoin = 'round';
  for (const s of f.shapes) { const p = path(s.d); if (s.line) { g.strokeStyle = col[s.line]; g.lineWidth = Math.max(s.w ?? 1, 0.95 / k); g.stroke(p); } if (s.fill !== 'none') { g.fillStyle = col[s.fill]; g.fill(p); } } g.restore(); return [o.x + f.out[0] * k, o.foot + (f.out[1] - GROUND) * k];
}
export function drawLive(g: G, sc: Scene, arcs: Arc[], l: Live) {
  const { s } = sc, pos = l.pos; g.clearRect(0, 0, s.w, s.h); g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  g.save(); edge(g, sc); g.translate(-sc.sx, 0);
  if (pos !== null) {
    // the quotation travels: from the last quoted note to the first answering one
    for (const a of arcs) { const { from, to } = a.link, start = to.a - from.b >= BEAT / 2 ? from.b - BEAT * 0.4 : Math.max(from.a, to.a - 2 * BEAT), k = (pos - start) / Math.max(1, to.a - start); g.strokeStyle = ACCENT; g.lineWidth = 1.7; if (pos >= to.a && pos < Math.min(to.b, to.a + BEAT * 1.5)) { g.globalAlpha = 1 - ease((pos - to.a) / (BEAT * 1.5)); g.stroke(path(a.to.d)); g.globalAlpha = 1; } if (k > 0 && k < 1.12) { if (l.reduced) drawArc(g, a, 0, 1, true); else { const e = ease(k); drawArc(g, a, Math.max(0, e - 0.42), Math.min(1, Math.max(0.02, e)), e > 0.3); } } }
    const px = s.x(pos); g.strokeStyle = INK; g.globalAlpha = 0.55; g.lineWidth = 1.2; g.beginPath(); g.moveTo(px, s.ruler - 6); g.lineTo(px, s.h - 3); g.stroke(); g.globalAlpha = 1; g.fillStyle = INK; g.beginPath(); g.moveTo(px - 4.6, s.ruler - 13); g.lineTo(px + 4.6, s.ruler - 13); g.lineTo(px + 0.3, s.ruler - 5); g.closePath(); g.fill();
  }
  for (const v of sc.voices) {
    const b = s.band(v.id)!, lead = !sc.show.turns || leads(turnAt(sc.turns, pos ?? 0), v.id);
    if (l.lit.size) v.notes.forEach((n, i) => { if (!l.lit.has(n.id)) return; const r = (sc.strands[v.id] ?? []).find((q) => q.marks.some((m) => m.i === i)); if (!r) return; const age = pos === null ? 1 : Math.max(0, pos - n.t) / BEAT, k = Math.exp(-age * 1.6) * n.v, part = partOf(r, i), amp = l.reduced ? 0 : 3.4 * k, ph = age * 21; const dots = amp > 0.15 ? part.dots.map((d) => ({ ...d, y: d.y + Math.sin(d.u * Math.PI * 2 + ph) * Math.sin(d.u * Math.PI) * amp })) : part.dots; paint(g, sc.look[v.id], [{ ...part, dots }], { ink: ACCENT, paper: PAGE, size: b.size * (lead ? 1.08 + (l.reduced ? 0 : 0.28 * k) : 0.7) }); });
    if (sc.ghost?.voice === v.id && l.lit.size) sc.ghost.notes.forEach((n, i) => { if (!l.lit.has(n.id)) return; const r = sc.ghostRuns.find((q) => q.marks.some((m) => m.i === i)); if (r) paint(g, sc.look[v.id], [partOf(r, i)], { ink: ACCENT, paper: PAGE, size: b.size }); });
    if (l.no?.voice === v.id) { const r = near(sc, sc.strands[v.id] ?? []); g.save(); g.globalAlpha = 1 - l.no.k; if (!l.reduced) g.translate(Math.sin(l.no.k * 22) * 4 * (1 - l.no.k), 0); paint(g, sc.look[v.id], r, { ink: INK3, paper: PAGE, size: b.size }); g.restore(); }
  }
  if (l.hand && l.hand.length > 1) { g.strokeStyle = ACCENT; g.lineWidth = 1.6; g.globalAlpha = 0.7; g.beginPath(); l.hand.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); g.globalAlpha = 1; }
  if (l.box) { const [a, b, c, d] = l.box; g.strokeStyle = ACCENT; g.lineWidth = 1.3; g.setLineDash([5, 4]); g.strokeRect(Math.min(a, c), Math.min(b, d), Math.abs(c - a), Math.abs(d - b)); g.setLineDash([]); }
  if (l.label) { g.font = `600 12px ${FONT}`; const w = g.measureText(l.label.text).width + 12, x = clamp(l.label.x - w / 2, sc.sx + s.gutter, sc.sx + s.w - w - 4), y = Math.max(s.ruler + 4, l.label.y); g.fillStyle = ACCENT; g.beginPath(); g.moveTo(x + 1, y); g.lineTo(x + w, y + 1); g.lineTo(x + w - 1, y + 20); g.lineTo(x, y + 19); g.closePath(); g.fill(); g.fillStyle = LIGHT; g.fillText(l.label.text, x + 6, y + 14.4); }
  g.restore();
  // ── the musicians, and the line coming out of each instrument ──
  for (const v of sc.voices) {
    const b = s.band(v.id)!, w = sc.players[v.id], act = l.acts[v.id]; if (!w || !act) continue; const quiet = v.muted || (sc.voices.some((q) => q.solo) && !v.solo), out = drawPerson(g, w.id, w.seat, act, { ...b.seat, ink: sc.ink[v.id], paper: PAGE, alpha: quiet ? 0.32 : 1 }), edge = sc.sx + s.gutter; let to: [number, number] | null = null;
    // it joins whatever crosses the edge of the paper there; in a silence it is only a loose end
    for (const r of sc.strands[v.id] ?? []) { const d = r.dots; if (d[0].x > edge + 14 || d[d.length - 1].x < edge) continue; const q = d.find((z) => z.x >= edge) ?? d[0]; to = [Math.max(s.gutter, q.x - sc.sx), q.y]; }
    const waiting = !v.notes.length && v.id === sc.focus && sc.ghost?.voice !== v.id && sc.sx < 2; if (waiting) to = [s.gutter + (s.narrow ? 14 : 26), b.y((b.lo + b.hi) / 2)];
    g.save(); g.globalAlpha = quiet ? 0.26 : 1; g.strokeStyle = l.no?.voice === v.id || v.notes.some((n) => l.lit.has(n.id)) ? ACCENT : sc.ink[v.id]; g.lineWidth = 1.5; g.beginPath(); g.moveTo(out[0], out[1]); if (to) { const dx = Math.max(12, to[0] - out[0]); g.bezierCurveTo(out[0] + dx * 0.6, out[1] + 3, to[0] - dx * 0.55, to[1], to[0] + 1, to[1]); } else { const c = s.narrow ? 0.6 : 1; g.bezierCurveTo(out[0] + 9 * c, out[1] + 1, out[0] + 13 * c, out[1] + 8 * c, out[0] + 8 * c, out[1] + 10 * c); g.bezierCurveTo(out[0] + 3 * c, out[1] + 11 * c, out[0] + 4 * c, out[1] + 4 * c, out[0] + 12 * c, out[1] + 6 * c); } g.stroke(); if (waiting && to) { g.fillStyle = sc.ink[v.id]; g.beginPath(); g.moveTo(to[0] - 3, to[1] - 1); g.quadraticCurveTo(to[0] + 2, to[1] - 7, to[0] + 9, to[1] + 0.6); g.quadraticCurveTo(to[0] + 3, to[1] + 6, to[0] - 3, to[1] + 1); g.fill(); } g.restore();
  }
  g.restore();
}
