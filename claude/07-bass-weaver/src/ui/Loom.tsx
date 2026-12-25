/**
 * BASS LOOM: the main editor. It draws what it is given and says what the hand did; it never changes the notes itself
 * and never makes a sound. The clock is the caller's (`getPos`), so the shuttle is where the music is.
 */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { BAR, BEAT } from '@kit/theory';
import { degreeIn, nameIn } from '../app/names';
import { noteId } from '@kit/ground';
import type { Ground, Note } from '@kit/types';
import type { Range } from '../model/types';
import { beatAt, boundsOf, chordFor, degreeName, frameOf, hitNote, inBox, pitchAt, T, unit, winOf, X, yOf, zoneAt, zoomAt, type Bounds, type Frame, type Show, type View, type Win } from './loom/layout';
import { add, bend, copy, describe, erase, move, over, pin, plainSketch, plainSnap, press, slideInto, step, stretch, tidy, type Phase, type Pt, type Snap } from './loom/gesture';
import { grip, hint, keptMarks, lasso, pathPins, paintBack, paintLit, paintShuttle, paintTight, paintYarn, pegs, tagNote, trace, type Drawn, type Scene } from './loom/paint';
import './loom.css';

export type { Show, View } from './loom/layout';
export type { Phase, Pt, Snap, SnapCtx } from './loom/gesture';
export type Tool = 'hand' | 'draw' | 'slide' | 'touch' | 'erase' | 'pick';
export interface LoomProps {
  ground: Ground; line: Note[];
  /** A candidate being looked at (dashed) and the line before it (pale). */
  ghost?: Note[] | null; compare?: Note[] | null;
  view: View; show: Show; tool: Tool;
  range: Range | null; selected: readonly string[];
  onSelect(ids: string[]): void;
  /** `live` while the hand moves (always worked out from the line as it was), `done` when it lets go, `cancel` hands the old line back. */
  onEdit(next: Note[], phase: Phase, label: string): void;
  onRange(r: Range | null): void;
  onHear(note: Note): void;
  /** Where a note settles; without it whole semitones on a sixteenth grid. */
  snap?: Snap;
  /** A drawn stroke → notes. */
  sketch?(points: Pt[]): Note[];
  getPos(): number | null; getLit(): ReadonlySet<string>;
  reduced: boolean;
  /** Bars in view. Pinch and wheel change it from here on and report through onBars. */
  bars: number; onBars?(n: number): void;
  /** A hand pulled at a locked note. */
  onStuck?(note: Note): void;
  /** Stretches that nothing may touch, rests included. */
  kept?: readonly Range[];
  /** Choosing the two ends of a path: the next press on the cloth names a place instead of writing a note. */
  aim?: { from: Pt | null; to: Pt | null } | null; onAim?(at: Pt): void;
}
type At = { x: number; y: number };
type Act =
  | { k: 'move' | 'length' | 'touch'; id: string; at: At; line: Note[]; ids: Set<string>; grab: number; moved: boolean; freeT: boolean; freeP: boolean; heard: number }
  | { k: 'add'; id: string; at: At; line: Note[]; note: Note; moved: boolean; heard: number }
  | { k: 'draw'; line: Note[]; pts: Pt[]; px: Array<[number, number]> }
  | { k: 'slide'; id: string; at: At; line: Note[]; moved: boolean }
  | { k: 'erase'; line: Note[]; gone: Set<string>; last: At }
  | { k: 'box'; at: At; to: At; had: string[] }
  | { k: 'stuck'; id: string; at: At }
  | { k: 'range'; from: number; edge: boolean; x: number; moved: boolean; had: Range | null }
  | { k: 'pan'; x: number; t0: number }
  | { k: 'pinch'; d: number; x: number; w: Win };
const NONE: ReadonlySet<string> = new Set(), LAB = { move: '移動', length: '長短', touch: '力度', add: '加一個音', draw: '畫一條線', slide: '滑音', erase: '擦掉' };
const ease = (u: number) => (u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2);

export function Loom(props: LoomProps) {
  const P = useRef(props); P.current = props;
  const host = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), [said, say] = useState('');
  const S = useRef({ w: 0, h: 0, f: null as Frame | null, win: null as Win | null, bars: props.bars, b: null as Bounds | null, view: props.view, was: null as { view: View; b: Bounds; k: number; at: number } | null, draft: null as Note[] | null, act: null as Act | null, tug: null as { ids: Set<string>; y: number; at: number } | null, hover: null as Note | null, tag: '', back: true, yarn: true, top: true, glide: null as { from: number; to: number; at: number } | null, rest: 0, len: 480, drawn: null as Drawn | null, fingers: new Map<number, At>(), hold: 0, touch: false, raf: 0 }).current;
  const sel = useMemo(() => new Set(props.selected), [props.selected]), selRef = useRef(sel); selRef.current = sel;

  const line = () => S.draft ?? P.current.line;
  const fit = (hold = false) => { const p = P.current; if (!S.f) return; const next = boundsOf(p.view, p.ground, [line(), p.ghost ?? [], p.compare ?? []], S.view === p.view ? S.b ?? undefined : undefined); if (hold && S.b) return; const old = S.b; if (old && (S.view !== p.view || old !== next) && !p.reduced) S.was = { view: S.view, b: old, k: 0, at: performance.now() }; else if (S.view !== p.view) S.was = null; S.b = next; S.view = p.view; S.back = S.yarn = true; };
  const reframe = () => { const p = P.current; if (!S.w) return; S.f = frameOf(S.w, S.h, p.show); S.win = winOf(S.f, p.ground.len, S.bars, S.win?.t0 ?? 0); S.back = S.yarn = true; };
  const scene = (): Scene => { const p = P.current; return { g: p.ground, line: line(), ghost: p.ghost, compare: p.compare, view: p.view, show: p.show, f: S.f!, w: S.win!, b: S.b!, was: S.was, selected: selRef.current, range: p.range, tug: S.tug }; };

  // what changed decides what is redrawn
  useEffect(() => { S.bars = props.bars; reframe(); }, [props.bars]);
  useEffect(() => { reframe(); fit(); }, [props.show, props.ground]);
  useEffect(() => { fit(!!S.act); }, [props.view, props.line, props.ghost, props.compare]);
  useEffect(() => { S.yarn = true; const p = P.current; say(p.selected.length === 1 ? (() => { const n = p.line.find((x) => x.id === p.selected[0]); return n ? describe(p.ground, n) : ''; })() : p.selected.length ? `選了 ${p.selected.length} 個音` : ''); }, [props.selected, props.line]);
  useEffect(() => { S.yarn = true; }, [props.range]);
  useEffect(() => { S.hover = null; S.top = true; }, [props.tool, props.aim, props.kept]);

  useEffect(() => {
    const el = host.current!, c = cv.current!, g = c.getContext('2d')!, mk = () => { const x = document.createElement('canvas'); return [x, x.getContext('2d')!] as const; }, [bc, bg] = mk(), [yc, yg] = mk(); let dpr = 1, lastPos: number | null = -1, lastLit: ReadonlySet<string> = NONE, dead = false, ready = false;
    const size = () => { const r = el.getBoundingClientRect(); if (!r.width || !r.height) return; dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1)); S.w = r.width; S.h = r.height; for (const x of [c, bc, yc]) { x.width = Math.round(r.width * dpr); x.height = Math.round(r.height * dpr); } const was = S.was; reframe(); fit(); S.was = was; /* a new size wipes the canvas after this frame was drawn: draw again before it is shown */ if (ready) paint(); };
    const ro = new ResizeObserver(size); ro.observe(el); size();
    const frame = () => {
      if (dead) return; S.raf = requestAnimationFrame(frame); paint();
    };
    const paint = () => {
      if (!S.f || !S.win || !S.b) return; const p = P.current, now = performance.now(), pos = p.getPos(), lit = p.getLit();
      if (S.was) { const u = Math.min(1, (now - S.was.at) / 440); S.was.k = ease(u); if (u >= 1) S.was = null; S.back = S.yarn = true; }
      if (S.tug && S.act?.k !== 'stuck') { const u = (now - S.tug.at) / 420; if (u >= 1) S.tug = null; else S.tug = { ...S.tug, y: S.tug.y * (1 - u) * Math.cos(u * 22) }; S.yarn = true; }
      if (pos !== null && !S.act && !S.glide && now > S.rest) { const x = X(S.f, S.win, pos), end = S.f.x1 - (S.f.x1 - S.f.x0) * 0.06; const stop = X(S.f, S.win, p.range && pos >= p.range.a && pos < p.range.b ? p.range.b : p.ground.len); /* a loop that fits stays put */ if ((x > end && stop > S.f.x1 + 2) || x < S.f.x0 - 1) { const to = winOf(S.f, p.ground.len, S.bars, Math.floor((pos + 60) / BAR) * BAR).t0; if (Math.abs(to - S.win.t0) > 1) S.glide = p.reduced ? null : { from: S.win.t0, to, at: now }; if (p.reduced) { S.win = { ...S.win, t0: to }; S.back = S.yarn = true; } } }
      if (S.glide) { const u = Math.min(1, (now - S.glide.at) / 360); S.win = { ...S.win, t0: S.glide.from + (S.glide.to - S.glide.from) * ease(u) }; if (u >= 1) S.glide = null; S.back = S.yarn = true; }
      if (!S.back && !S.yarn && !S.top && pos === lastPos && lit === lastLit && (pos === null ? !lit.size || lit === lastLit : false)) return;
      const s = scene(); if (S.back) paintBack(bg, s, dpr); if (S.yarn || !S.drawn) S.drawn = paintYarn(yg, s, dpr); S.back = S.yarn = S.top = false; lastPos = pos; lastLit = lit;
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); g.drawImage(bc, 0, 0); g.setTransform(dpr, 0, 0, dpr, 0, 0); const from = p.range && pos !== null && pos >= p.range.a && pos <= p.range.b ? p.range.a : 0;
      if (pos !== null) paintTight(g, s, pos, from); pegs(g, s, pos); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(yc, 0, 0); g.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (p.kept?.length) keptMarks(g, s, p.kept); paintLit(g, s, S.drawn, lit, pos, p.reduced); if (p.aim) pathPins(g, s, S.drawn, p.aim); if (pos !== null) paintShuttle(g, s, S.drawn, pos);
      const a = S.act; if (S.hover && !a && pos === null) hint(g, s, S.hover); if (a?.k === 'draw') trace(g, a.px); if (a?.k === 'box') lasso(g, a.at.x, a.at.y, a.to.x, a.to.y);
      if (s.selected.size === 1) { const id = [...s.selected][0], n = s.line.find((x) => x.id === id); if (n) { if (p.tool === 'hand' && a?.k !== 'move') grip(g, s, S.drawn, id); tagNote(g, s, S.drawn, id, S.tag || label(n), !!a && S.touch); } }
    };
    ready = true; S.raf = requestAnimationFrame(frame);
    const wheel = (e: WheelEvent) => { if (!S.f || !S.win) return; e.preventDefault(); const p = P.current; S.rest = performance.now() + 4000; S.glide = null; if (e.ctrlKey || e.metaKey) zoom(e.clientX - c.getBoundingClientRect().left, Math.exp(-e.deltaY * 0.008), S.win); else S.win = winOf(S.f, p.ground.len, S.bars, S.win.t0 + (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) / S.win.per); S.back = S.yarn = true; };
    el.addEventListener('wheel', wheel, { passive: false }); return () => { dead = true; cancelAnimationFrame(S.raf); clearTimeout(S.hold); ro.disconnect(); el.removeEventListener('wheel', wheel); };
  }, []);

  const label = (n: Note) => { const g = P.current.ground; return `${nameIn(n.p, g.key)}${g.chords.length ? ` ${degreeIn(degreeName(chordFor(g, n.t), n.p), n.p, g.key)}` : ''}`; };
  const zoom = (x: number, by: number, w: Win) => { const p = P.current; S.win = zoomAt(S.f!, w, p.ground.len, x, by); const n = (S.f!.x1 - S.f!.x0) / S.win.per / BAR; S.back = S.yarn = true; if (Math.abs(n - S.bars) > 0.01) { S.bars = n; p.onBars?.(n); } };
  const yn = (n: Note) => yOf(S.f!, S.b!, unit(P.current.view, P.current.ground, n.p, n.t));
  const where = () => ({ f: S.f!, w: S.win!, yOf: yn });
  const snap = (n: Note, how: Parameters<Snap>[1]['how'], from: Note | null, all: Note[], dir?: 1 | -1) => { const p = P.current, r = (p.snap ?? plainSnap(p.ground.feel))(n, { how, from, line: all.filter((x) => x.id !== n.id), dir }); return { ...r, t: Math.min(p.ground.len - 60, Math.max(0, Math.round(r.t))), d: Math.max(60, Math.round(r.d)) }; };
  const edit = (next: Note[] | null, phase: Phase, what: string) => { if (next) S.draft = next; const out = S.draft ?? P.current.line; if (phase !== 'live') { S.draft = null; S.tag = ''; } S.yarn = true; P.current.onEdit(out, phase, what); };
  const hear = (a: { heard: number }, n: Note | undefined) => { if (n && n.p !== a.heard) { a.heard = n.p; P.current.onHear(n); } };
  const choose = (ids: string[]) => { selRef.current = new Set(ids); S.yarn = true; P.current.onSelect(ids); };
  const pull = (n: Note, y: number) => { S.tug = { ids: new Set([n.id]), y: P.current.reduced ? 0.01 : y, at: performance.now() }; S.yarn = true; };
  /** Give back the line as it was before the hand touched it. */
  const drop = () => { const a = S.act; S.act = null; clearTimeout(S.hold); if (!a) return; if ('line' in a) { if (S.draft) { S.draft = a.line; edit(a.line, 'cancel', ''); } } else if (a.k === 'range') P.current.onRange(a.had); if (a.k === 'add') choose([]); S.top = S.yarn = true; };

  const newNote = (q: At): Note => { const p = P.current, t = Math.max(0, T(S.f!, S.win!, q.x)), n: Note = { id: 'new', t, d: Math.round(S.len * 0.94), p: pitchAt(p.view, p.ground, S.f!, S.b!, q.y, t), v: 0.76 }; const s = snap(n, 'add', null, p.line); return { ...s, p: Math.abs(s.t - t) > 40 && p.view !== 'pitch' ? snap({ ...s, p: pitchAt(p.view, p.ground, S.f!, S.b!, q.y, s.t) }, 'add', null, p.line).p : s.p }; };
  const spot = (e: PointerEvent): At => { const r = cv.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };

  const down = (e: PointerEvent) => {
    if (!S.f || !S.win || !S.b || (e.pointerType === 'mouse' && e.button !== 0)) return; const p = P.current, q = spot(e), touch = e.pointerType !== 'mouse'; host.current!.setPointerCapture(e.pointerId); S.fingers.set(e.pointerId, q); S.touch = touch; S.hover = null; S.glide = null; S.top = true;
    if (S.fingers.size === 2) { drop(); const [a, b] = [...S.fingers.values()]; S.act = { k: 'pinch', d: Math.max(30, Math.hypot(a.x - b.x, a.y - b.y)), x: (a.x + b.x) / 2, w: S.win }; return; } if (S.fingers.size > 2 || S.act) return;
    const z = zoneAt(S.f, S.win, p.range, q.x, q.y, touch);
    if (z === 'ruler' || z === 'edgeA' || z === 'edgeB') { const t = z === 'edgeA' ? p.range!.b : z === 'edgeB' ? p.range!.a : beatAt(T(S.f, S.win, q.x) - BEAT * 0.4, p.ground.len); S.act = { k: 'range', from: t, edge: z !== 'ruler', x: q.x, moved: false, had: p.range }; return; }
    if (z === 'drums') { S.act = { k: 'pan', x: q.x, t0: S.win.t0 }; return; }
    const L = p.line, h = hitNote(L, selRef.current, where(), q.x, q.y, touch), n = h && L.find((x) => x.id === h.id)!;
    if (p.aim && p.onAim) { const near = L.find((x) => Math.abs(X(S.f!, S.win!, x.t) - q.x) < (touch ? 22 : 12)), t = near ? near.t : beatAt(T(S.f, S.win, q.x), p.ground.len - BEAT / 2, BEAT / 2); p.onAim({ t, p: near && Math.abs(yn(near) - q.y) < (touch ? 30 : 16) ? near.p : snap({ id: 'aim', t, d: BEAT, p: pitchAt(p.view, p.ground, S.f, S.b, q.y, t), v: 0.8 }, 'key', null, L).p }); return; }
    if (p.tool === 'draw') { S.act = { k: 'draw', line: L, pts: [], px: [] }; trail(S.act, q); return; }
    if (p.tool === 'erase') { S.act = { k: 'erase', line: L, gone: new Set(), last: q }; rub(S.act, q, touch); return; }
    if (p.tool === 'touch') { const near = n ?? L.filter((x) => X(S.f!, S.win!, x.t) <= q.x + 8 && X(S.f!, S.win!, x.t + x.d) >= q.x - 8).sort((a, b) => Math.abs(yn(a) - q.y) - Math.abs(yn(b) - q.y))[0]; if (!near) { choose([]); return; } grab(near, 'touch', q, L); return; }
    if (p.tool === 'slide') { if (!n) { choose([]); return; } if (n.lock) { stuck(n, q); return; } choose([n.id]); S.act = { k: 'slide', id: n.id, at: q, line: L, moved: false }; return; }
    if (n) { if (e.shiftKey || p.tool === 'pick') { const has = selRef.current.has(n.id); if (!(has && p.tool === 'pick' && !e.shiftKey)) { choose(has ? [...selRef.current].filter((x) => x !== n.id) : [...selRef.current, n.id]); if (has) return; } } grab(n, h!.part === 'tail' ? 'length' : 'move', q, L); return; }
    const box = () => { S.act = { k: 'box', at: q, to: q, had: e.shiftKey ? [...selRef.current] : [] }; if (!e.shiftKey) choose([]); S.top = true; };
    if (e.shiftKey || p.tool === 'pick') { box(); return; }
    const made = { ...newNote(q), id: noteId() }, next = add(L, made, p.ground.len); if (!next) return; S.act = { k: 'add', id: made.id, at: q, line: L, note: made, moved: false, heard: NaN }; choose([made.id]); edit(next, 'live', LAB.add); hear(S.act, made);
    // a finger that rests on empty cloth is about to gather notes, not to write one
    if (touch) { clearTimeout(S.hold); S.hold = window.setTimeout(() => { const a = S.act; if (a?.k === 'add' && !a.moved) { drop(); box(); } }, 420); }
  };
  const grab = (n: Note, k: 'move' | 'length' | 'touch', q: At, L: Note[]) => { const ids = selRef.current.has(n.id) ? new Set(selRef.current) : new Set([n.id]); if (!selRef.current.has(n.id)) choose([n.id]); if (n.lock) { stuck(n, q); return; } S.act = { k, id: n.id, at: q, line: L, ids, grab: q.y - yn(n), moved: false, freeT: false, freeP: false, heard: n.p }; P.current.onHear(n); };
  const stuck = (n: Note, q: At) => { S.act = { k: 'stuck', id: n.id, at: q }; choose([n.id]); P.current.onHear(n); };
  const trail = (a: Act & { k: 'draw' }, q: At) => { const p = P.current, x = Math.min(S.f!.x1, Math.max(S.f!.x0, q.x)), t = Math.min(p.ground.len - 1, Math.max(0, T(S.f!, S.win!, x))); a.px.push([x, q.y]); a.pts.push({ t, p: pitchAt(p.view, p.ground, S.f!, S.b!, q.y, t) }); if (a.pts.length < 2) return; const pts = tidy(a.pts), made = p.sketch ? p.sketch(pts) : plainSketch(pts, p.ground.feel, (i) => `draw${Math.round(a.pts[0].t)}-${i}`); if (!made.length) return; const s = Math.min(pts[0].t, ...made.map((n) => n.t)), z = Math.max(...made.map((n) => n.t + n.d)); edit(over(a.line, made, s, z), 'live', LAB.draw); };
  const rub = (a: Act & { k: 'erase' }, q: At, touch: boolean) => { const steps = Math.max(1, Math.ceil(Math.hypot(q.x - a.last.x, q.y - a.last.y) / 6)); let hit = false; for (let i = 0; i <= steps; i++) { const h = hitNote(a.line, NONE, where(), a.last.x + ((q.x - a.last.x) * i) / steps, a.last.y + ((q.y - a.last.y) * i) / steps, touch); if (h && !a.gone.has(h.id)) { const n = a.line.find((x) => x.id === h.id)!; if (n.lock) { if (!S.tug) { pull(n, 5); P.current.onStuck?.(n); } } else { a.gone.add(h.id); hit = true; } } } a.last = q; if (hit) edit(erase(a.line, a.gone), 'live', LAB.erase); };

  const moved = (e: PointerEvent) => {
    if (!S.f || !S.win || !S.b) return; const p = P.current, q = spot(e), touch = e.pointerType !== 'mouse', len = p.ground.len;
    if (!S.fingers.has(e.pointerId)) { if (!touch) idle(q); return; } S.fingers.set(e.pointerId, q); const a = S.act; if (!a) return; S.top = true;
    if (a.k === 'pinch') { const [u, v] = [...S.fingers.values()]; if (!u || !v) return; const x = (u.x + v.x) / 2, w = zoomAt(S.f, a.w, len, a.x, Math.hypot(u.x - v.x, u.y - v.y) / a.d), n = (S.f.x1 - S.f.x0) / w.per / BAR; S.win = winOf(S.f, len, n, w.t0 - (x - a.x) / w.per); S.rest = performance.now() + 4000; S.back = S.yarn = true; if (Math.abs(n - S.bars) > 0.01) { S.bars = n; p.onBars?.(n); } return; }
    if (a.k === 'pan') { S.win = winOf(S.f, len, S.bars, a.t0 - (q.x - a.x) / S.win.per); S.rest = performance.now() + 4000; S.back = S.yarn = true; return; }
    if (a.k === 'range') { if (!a.moved && Math.abs(q.x - a.x) < 6) return; a.moved = true; const t = beatAt(T(S.f, S.win, q.x), len), lo = Math.min(a.from, t), hi = Math.max(a.from, t); if (hi - lo >= BEAT && (p.range?.a !== lo || p.range?.b !== hi)) p.onRange({ a: lo, b: hi }); return; }
    if (a.k === 'box') { a.to = q; const ids = [...new Set([...a.had, ...inBox(p.line, where(), a.at.x, a.at.y, q.x, q.y)])]; if (ids.length !== selRef.current.size || ids.some((i) => !selRef.current.has(i))) choose(ids); return; }
    if (a.k === 'draw') { const l = a.px[a.px.length - 1]; if (Math.hypot(q.x - l[0], q.y - l[1]) >= 2) trail(a, q); return; }
    if (a.k === 'erase') { rub(a, q, touch); return; }
    if (a.k === 'stuck') { const n = p.line.find((x) => x.id === a.id), dx = q.x - a.at.x, dy = q.y - a.at.y; if (n && Math.hypot(dx, dy) > 5) { if (!S.tug) p.onStuck?.(n); pull(n, 9 * Math.tanh((dy || dx) / 40)); if (said !== '這個音鎖住了') say('這個音鎖住了'); } return; }
    if (a.k === 'slide') { if (!a.moved && Math.hypot(q.x - a.at.x, q.y - a.at.y) < 7) return; a.moved = true; const n = a.line.find((x) => x.id === a.id)!, h = hitNote(a.line, NONE, where(), q.x, q.y, true), to = h && a.line.find((x) => x.id === h.id)!; if (to && to.id !== n.id && to.t > n.t) { edit(to.art === 'slide' ? a.line : slideInto(a.line, to.id), 'live', LAB.slide); return; } const t = T(S.f, S.win, a.at.x), pt = pitchAt(p.view, p.ground, S.f, S.b, q.y, n.t), g = snap({ ...n, p: pt }, 'slide', n, a.line).p; S.tag = `${nameIn(n.p, P.current.ground.key)} → ${nameIn(g, P.current.ground.key)}`; edit(bend(a.line, n.id, t, g - n.p), 'live', LAB.slide); return; }
    const dx = q.x - a.at.x, dy = q.y - a.at.y;
    if (a.k === 'add') { if (!a.moved && Math.hypot(dx, dy) < 6) return; a.moved = true; clearTimeout(S.hold); let n = a.note; if (Math.abs(dy) > 8) n = { ...n, p: snap({ ...n, p: pitchAt(p.view, p.ground, S.f, S.b, q.y, n.t) }, 'add', a.note, a.line).p }; if (dx > 8) n = { ...n, d: snap({ ...n, d: Math.max(120, T(S.f, S.win, q.x) - n.t) }, 'length', a.note, a.line).d }; const next = add(a.line, n, len); if (next) { edit(next, 'live', LAB.add); hear(a, next.find((x) => x.id === a.id)); } return; }
    const n = a.line.find((x) => x.id === a.id)!; if (!a.moved && Math.hypot(dx, dy) < (touch ? 7 : 3)) return; a.moved = true;
    if (a.k === 'touch') { const by = -dy / 130, next = press(a.line, a.ids, by); S.tag = `${Math.round(next.find((x) => x.id === a.id)!.v * 100)}`; edit(next, 'live', LAB.touch); return; }
    if (a.k === 'length') { const d = snap({ ...n, d: Math.max(120, n.d + dx / S.win.per) }, 'length', n, a.line).d; edit(stretch(a.line, a.ids, d - n.d, len), 'live', LAB.length); return; }
    // small slips do not count: a note pulled straight up keeps its exact time, one pushed sideways keeps its pitch
    if (Math.abs(dx) > 8) a.freeT = true; if (Math.abs(dy) > 7) a.freeP = true; const t = a.freeT ? Math.min(len - 60, Math.max(0, n.t + dx / S.win.per)) : n.t, pt = a.freeP ? pitchAt(p.view, p.ground, S.f, S.b, q.y - a.grab, t) : n.p, to = snap({ ...n, t, p: pt }, 'move', n, a.line), next = move(a.line, a.ids, a.freeT ? to.t - n.t : 0, a.freeP ? to.p - n.p : 0, len); if (next) { edit(next, 'live', LAB.move); hear(a, next.find((x) => x.id === a.id)); }
  };
  const up = (e: PointerEvent) => {
    if (!S.fingers.delete(e.pointerId)) return; clearTimeout(S.hold); const p = P.current, a = S.act; if (!a) return; if (e.type === 'pointercancel') { drop(); return; }
    if (a.k === 'pinch') { if (!S.fingers.size) S.act = null; return; } S.act = null; S.top = S.yarn = true;
    if (a.k === 'range') { if (!a.moved && !a.edge) { const b = Math.floor(Math.max(0, T(S.f!, S.win!, a.x)) / BAR) * BAR, z = Math.min(p.ground.len, b + BAR); p.onRange(p.range && p.range.a === b && p.range.b === z ? null : { a: b, b: z }); } return; }
    if (a.k === 'stuck') { if (S.tug) S.tug.at = performance.now(); return; } if (a.k === 'box' || a.k === 'pan') return;
    if (a.k === 'slide' && !a.moved) { const n = a.line.find((x) => x.id === a.id)!, next = slideInto(n.c ? bend(a.line, n.id, 0, 0) : a.line, a.id); edit(next, 'done', LAB.slide); const m = next.find((x) => x.id === a.id); if (m) p.onHear(m); return; }
    if (S.draft) { const n = 'id' in a ? S.draft.find((x) => x.id === a.id) : undefined; if (n && (a.k === 'add' || a.k === 'length')) S.len = Math.min(BAR, n.d / 0.94); if (a.k === 'draw') choose([]); edit(null, 'done', LAB[a.k]); if (n && (a.k === 'touch' || a.k === 'slide')) p.onHear(n); fit(); }
  };
  /** The mouse without a button: say with the cursor, and with a pencilled outline, what a press would do here. */
  const idle = (q: At) => { const p = P.current, z = zoneAt(S.f!, S.win!, p.range, q.x, q.y, false), h = z === 'main' ? hitNote(p.line, selRef.current, where(), q.x, q.y, false) : null, n = h && p.line.find((x) => x.id === h.id); const cur = z === 'edgeA' || z === 'edgeB' ? 'ew-resize' : z === 'ruler' ? 'col-resize' : z === 'drums' ? 'grab' : p.aim || p.tool === 'draw' ? 'crosshair' : p.tool === 'touch' ? 'ns-resize' : n ? (n.lock ? 'not-allowed' : p.tool === 'erase' ? 'pointer' : p.tool === 'hand' && h!.part === 'tail' ? 'ew-resize' : p.tool === 'slide' ? 'pointer' : 'grab') : p.tool === 'hand' ? 'copy' : 'default'; if (host.current!.style.cursor !== cur) host.current!.style.cursor = cur; const was = S.hover; S.hover = z === 'main' && !h && !p.aim && p.tool === 'hand' && q.x >= S.f!.x0 - 2 && q.x <= S.f!.x1 && q.y > S.f!.main.y - 6 ? newNote(q) : null; if (was?.t !== S.hover?.t || was?.p !== S.hover?.p) S.top = true; };

  const key = (e: KeyboardEvent) => {
    const p = P.current, L = p.line, ids = selRef.current, mine = L.filter((n) => ids.has(n.id)).sort((a, b) => a.t - b.t), first = mine[0], stop = () => { e.preventDefault(); e.stopPropagation(); }, len = p.ground.len;
    const done = (next: Note[] | null, what: string) => { if (next && next !== L) { S.draft = next; edit(next, 'done', what); } };
    const held = () => { const n = mine.find((x) => x.lock); if (n && mine.every((x) => x.lock)) { pull(n, 6); p.onStuck?.(n); say('這個音鎖住了'); return true; } return false; };
    if (e.key === 'Escape') { if (S.act) { stop(); drop(); } else if (ids.size) { stop(); choose([]); } return; }
    if (e.key === 'Tab') { const id = step(L, e.shiftKey ? mine[0]?.id ?? null : mine[mine.length - 1]?.id ?? null, e.shiftKey ? -1 : 1); if (id && !(e.shiftKey && !ids.size)) { stop(); choose([id]); const n = L.find((x) => x.id === id)!; p.onHear(n); reveal(n); } else if (ids.size) choose([]); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') { stop(); choose(L.map((n) => n.id)); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') { stop(); const r = copy(L, ids, len, () => noteId()); if (r) { done(r.line, '再來一次'); choose(r.ids); } else if (ids.size) say('後面有鎖住的音，放不下'); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Enter') { stop(); const at = first ? mine[mine.length - 1].t + mine[mine.length - 1].d : p.range?.a ?? S.win?.t0 ?? 0, base = first ?? { p: 36, v: 0.76 }, n = { ...snap({ id: 'new', t: at, d: Math.round(S.len * 0.94), p: base.p, v: base.v }, 'add', null, L), id: noteId() }, next = n.t < len ? add(L, n, len) : null; if (next) { done(next, LAB.add); choose([n.id]); p.onHear(n); reveal(n); } return; }
    if (!first) return;
    if (e.key === 'Delete' || e.key === 'Backspace') { stop(); if (held()) return; const id = step(L, mine[mine.length - 1].id, 1) ?? step(L, first.id, -1); done(erase(L, ids), LAB.erase); choose(id && !ids.has(id) ? [id] : []); return; }
    if (e.key.toLowerCase() === 'l') { stop(); done(pin(L, ids), mine.every((n) => n.lock) ? '解開' : '鎖住'); return; }
    const x = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0, y = e.key === 'ArrowDown' ? -1 : e.key === 'ArrowUp' ? 1 : 0; if (!x && !y) return; stop(); if (held()) return; const lead = mine.find((n) => !n.lock)!;
    if (x && e.shiftKey) { done(stretch(L, ids, x * 240, len), LAB.length); return; }
    let next: Note[] | null; if (x) next = move(L, ids, x * 240, 0, len); else { let to = lead.p + y * (e.shiftKey ? 12 : 1); if (!e.shiftKey) for (let k = 1; k <= 12; k++) { const s = snap({ ...lead, p: lead.p + y * k }, 'key', lead, L, y as 1 | -1).p; if ((s - lead.p) * y > 0) { to = s; break; } } next = move(L, ids, 0, to - lead.p, len); }
    done(next, LAB.move); const n = next?.find((m) => m.id === lead.id); if (n) { if (y) p.onHear(n); reveal(n); }
  };
  /** Keep the note in hand on screen. */
  const reveal = (n: Note) => { if (!S.f || !S.win) return; const x = X(S.f, S.win, n.t); if (x >= S.f.x0 - 2 && X(S.f, S.win, n.t + Math.min(n.d, 480)) <= S.f.x1) return; const to = winOf(S.f, P.current.ground.len, S.bars, Math.floor(n.t / BAR) * BAR).t0; S.rest = performance.now() + 4000; if (P.current.reduced) { S.win = { ...S.win, t0: to }; S.back = S.yarn = true; } else S.glide = { from: S.win.t0, to, at: performance.now() }; };

  // where a time and a pitch are on screen: for the browser checks, which press real pixels
  useEffect(() => { Object.assign(host.current!, { place: (t: number, pitch: number) => { const r = cv.current!.getBoundingClientRect(); return { x: r.left + X(S.f!, S.win!, t), y: r.top + yOf(S.f!, S.b!, unit(P.current.view, P.current.ground, pitch, t)), x0: r.left + S.f!.x0, x1: r.left + S.f!.x1, ruler: r.top + S.f!.ruler.h / 2 }; } }); }, []);

  return <div class="loom" ref={host} tabIndex={0} role="application" aria-roledescription="低音織布台" aria-label={`低音，${props.line.length} 個音。Tab 走過每個音，方向鍵移動，Shift 加左右改長短，Enter 加一個音，L 鎖住`} onPointerDown={down} onPointerMove={moved} onPointerUp={up} onPointerCancel={up} onPointerLeave={() => { if (S.hover) { S.hover = null; S.top = true; } }} onKeyDown={key} onContextMenu={(e) => e.preventDefault()} onDragStart={(e) => e.preventDefault()}>
    <canvas ref={cv} aria-hidden="true" /><span class="loom-said" aria-live="polite">{said}</span>
  </div>;
}
