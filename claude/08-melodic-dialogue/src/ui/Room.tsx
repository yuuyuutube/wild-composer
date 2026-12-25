/**
 * DIALOGUE CANVAS. Musicians sit at the left and pull their lines out over one shared time.
 * The room never changes music and never makes a sound: it reports gestures (`onEdit`, `onHear`…) and draws what it is given back.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { noteId } from '@kit/ground';
import { BAR, BEAT, noteName } from '@kit/theory';
import type { Seat } from '@kit/profile';
import type { Ground, Note } from '@kit/types';
import type { Phrase, Range, Turn, Voice } from '../model/types';
import { clamp, ease, mix } from './room/geom';
import { between, boxed, carry, cutAt, erase, fixed, lay, phraseOf, pitchAt, plainSnap, put, reach, rough, roughPhrases, spaceOf, stretch, touch, turnAt, voiceAt, type Link, type Mode, type Snap, type Space } from './room/layout';
import type { LookId } from './room/looks';
import { still, type Act, type Mood, type PersonId } from './room/people';
import { INKS, arcsOf, braceY, drawLive, drawRoom, strandsOf, type Scene, type Show } from './room/scene';
import { runs } from './room/strand';
import './room.css';

export type { Link, Mode, Show, Snap };
export type RoomTool = 'write' | 'select' | 'phrase' | 'erase';
export type Phase = 'start' | 'move' | 'end' | 'cancel';
export interface RoomProps {
  ground: Ground; voices: Voice[];
  /** The voice being written: taller, and the only one gestures can change. */
  focus: string; onFocus: (voice: string) => void;
  look: Record<string, LookId>; players: Record<string, { id: PersonId; seat: Seat; /** Leave out to let the music decide. */ state?: Mood }>; ink?: Record<string, string>;
  layout?: Mode; tool?: RoomTool; show?: Partial<Show>;
  phrases?: Record<string, Phrase[]>; links?: Link[]; turns?: Turn[];
  /** A proposal, drawn over the silence of that voice. */
  ghost?: { voice: string; notes: Note[] } | null;
  range?: Range | null; selected?: string[];
  /** `next` is the whole voice. 'start' once, 'move' while the hand moves, 'end' when it lets go; 'cancel' = go back to what 'start' gave. */
  onEdit: (voice: string, next: Note[], phase: Phase, label: string) => void;
  onSelect: (ids: string[]) => void; onRange?: (r: Range | null) => void; onSeek?: (t: number) => void;
  onHear?: (voice: string, p: number, v: number) => void;
  /** A phrase boundary was moved: `left` ends and `right` begins at `at`. */
  onCut?: (voice: string, left: string, right: string, at: number) => void;
  /** A gesture was refused because the voice, phrase or note is kept. */
  onKept?: (voice: string) => void;
  snap?: Snap; /** Turns a drawn line into notes. */ sketch?: (voice: string, points: Array<{ t: number; p: number }>) => Note[];
  /** Song position in ticks from the audio clock; null = stopped. */
  getPos: () => number | null; getLit?: () => Set<string>;
  reduced?: boolean; label?: string;
}
type Drag = { kind: 'carry' | 'stretch'; voice: Voice; ids: string[]; lead: Note; x: number; y: number; moved: boolean; no: boolean; last: number }
  | { kind: 'draw'; voice: Voice; dots: Array<{ t: number; p: number }>; hand: Array<[number, number]>; x: number; y: number; moved: boolean; last: number }
  | { kind: 'rub'; voice: Voice; gone: Set<string>; x: number; y: number }
  | { kind: 'box'; voice: Voice; x: number; y: number; x1: number; y1: number; moved: boolean; keep: string[]; slow: boolean }
  | { kind: 'range'; a: number; moved: boolean; x: number; from: Range | null }
  | { kind: 'cut'; voice: Voice; left: Phrase; right: Phrase; at: number }
  | { kind: 'pan'; x: number; sx: number };
const DEFAULT: Show = { chords: true, ground: true, names: false, phrases: true, links: true, turns: true };
const MOODS: Mood[] = ['listen', 'play', 'silent', 'offer'];

export function Room(props: RoomProps) {
  const { ground, voices, focus, layout = 'stacked', tool = 'write', phrases, links, turns, ghost, range = null, selected, reduced = false } = props;
  const scroll = useRef<HTMLDivElement>(null), ink = useRef<HTMLCanvasElement>(null), live = useRef<HTMLCanvasElement>(null), P = useRef<RoomProps & { tool: RoomTool }>({ ...props, tool }); P.current = { ...props, tool };
  const [size, setSize] = useState({ w: 0, h: 0 }), [say, setSay] = useState('');
  useLayoutEffect(() => { const el = scroll.current!, f = () => setSize({ w: el.clientWidth, h: el.clientHeight }); f(); const o = new ResizeObserver(f); o.observe(el); return () => o.disconnect(); }, []);
  const byHand = useRef(false), drag = useRef<Drag | null>(null), fingers = useRef(new Map<number, { x: number; y: number }>()), wins = useRef<Record<string, [number, number]>>({});
  const m = useRef({ sx: 0, dirty: true, acts: {} as Record<string, Act>, no: null as { voice: string; at: number } | null, label: null as { x: number; y: number; text: string } | null, last: 0, touched: 0, tap: { t: 0, id: '' }, press: 0, idle: 0 });

  // ── what to draw ──
  const show = useMemo(() => ({ ...DEFAULT, ...props.show }), [JSON.stringify(props.show)]);
  const cuts = useMemo(() => Object.fromEntries(voices.map((v) => [v.id, phrases?.[v.id] ?? roughPhrases(v.notes)])), [voices, phrases]);
  const space = useMemo(() => {
    for (const v of voices) { const r = reach(v, ghost?.voice === v.id ? ghost.notes : []), k = wins.current[v.id]; if (!k || (!drag.current && (r[0] < k[0] || r[1] > k[1] || k[1] - k[0] > r[1] - r[0] + 5))) wins.current[v.id] = r; }
    return spaceOf({ ...size, len: ground.len, voices, focus, mode: layout, ground: show.ground && (ground.drums.length > 0 || !!ground.bass), keep: wins.current });
  }, [size, voices, focus, layout, ground, show.ground, ghost]);
  const inks = useMemo(() => Object.fromEntries(voices.map((v, i) => [v.id, props.ink?.[v.id] ?? INKS[i % INKS.length]])), [voices.map((v) => v.id).join(), props.ink]);
  const walk = useRef<{ from: Space; at: number } | null>(null), shown = useRef<Space>(space), kind = useRef('');
  const key = `${focus}|${layout}|${voices.map((v) => v.id).join()}|${size.w}x${size.h}`;
  if (kind.current !== key) { if (kind.current && !reduced && kind.current.split('|').pop() === key.split('|').pop()) walk.current = { from: shown.current, at: performance.now() }; kind.current = key; }
  const scene = useRef<{ sc: Scene; arcs: ReturnType<typeof arcsOf> } | null>(null);
  const build = (s: Space) => { shown.current = s; const b = ghost && s.band(ghost.voice), sc: Scene = { s, ground, voices, focus, look: props.look, ink: inks, players: props.players, phrases: cuts, links: links ?? [], turns: turns ?? [], ghost: ghost ?? null, range, selected: new Set(selected), show, strands: strandsOf(s, voices, cuts), ghostRuns: ghost && b ? runs(ghost.notes, b) : [], sx: m.current.sx }; scene.current = { sc, arcs: arcsOf(sc) }; m.current.dirty = true; };
  useLayoutEffect(() => { build(walk.current ? between(walk.current.from, space, 0) : space); }, [space, voices, focus, props.look, inks, props.players, cuts, links, turns, ghost, range, selected, show]);
  useLayoutEffect(() => { for (const c of [ink.current!, live.current!]) { const d = Math.min(3, window.devicePixelRatio || 1); c.width = Math.round(size.w * d); c.height = Math.round(size.h * d); c.style.width = `${size.w}px`; c.style.height = `${size.h}px`; c.getContext('2d')!.setTransform(d, 0, 0, d, 0, 0); } m.current.dirty = true; }, [size]);

  // the end-to-end checks click on real notes, so they ask where a note is
  useLayoutEffect(() => { Object.assign(scroll.current!, { space }); }, [space]);

  // ── the clock belongs to the audio; frames only look at it ──
  useEffect(() => {
    let id = 0; const spaceNow = space;
    const f = (now: number) => {
      id = requestAnimationFrame(f); const st = m.current, el = scroll.current, cur = scene.current; if (!el || !cur || !size.w) return; const p = P.current, dt = Math.min(60, now - st.last || 16); st.last = now;
      if (walk.current) { const k = (now - walk.current.at) / 300; if (k >= 1) { walk.current = null; build(spaceNow); } else build(between(walk.current.from, spaceNow, ease(k))); }
      const { sc, arcs } = scene.current!, pos = p.getPos(), playing = pos !== null;
      if (playing && !drag.current && now - st.touched > 2200 && sc.s.width > sc.s.w + 4) { const x = sc.s.x(pos), l = el.scrollLeft; if (x < l + sc.s.gutter + 8 || x > l + sc.s.w * 0.8) { const to = clamp(x - sc.s.gutter - (sc.s.w - sc.s.gutter) * 0.12, 0, sc.s.width - sc.s.w); el.scrollLeft = p.reduced || Math.abs(to - l) > sc.s.w * 1.5 ? to : l + (to - l) * Math.min(1, dt / 110); } }
      if (el.scrollLeft !== st.sx) { st.sx = el.scrollLeft; st.dirty = true; } sc.sx = st.sx;
      if (st.dirty) drawRoom(ink.current!.getContext('2d')!, sc, arcs);
      const lit = playing ? p.getLit?.() ?? litAt(p.voices, pos) : new Set<string>(), moving = pose(sc, p, st.acts, pos, lit, dt, now), nk = st.no ? (now - st.no.at) / 420 : 1; if (nk >= 1 && st.no) { st.no = null; st.dirty = true; }
      st.idle += dt; if (!(st.dirty || playing || moving || st.no || drag.current || st.idle > 90)) return; st.idle = 0; st.dirty = false;
      const g = drag.current; drawLive(live.current!.getContext('2d')!, sc, arcs, { pos, lit, acts: st.acts, reduced: !!p.reduced, no: st.no ? { voice: st.no.voice, k: nk } : null, hand: g?.kind === 'draw' ? g.hand : null, box: g?.kind === 'box' && g.moved ? [g.x, g.y, g.x1, g.y1] : null, label: st.label });
    };
    id = requestAnimationFrame(f); return () => cancelAnimationFrame(id);
  }, [space, size, voices, focus, props.look, inks, props.players, cuts, links, turns, ghost, range, selected, show]);

  // an idea that comes from outside the view is brought into it, with a little of what it answers
  useEffect(() => { const el = scroll.current!, a = ghost?.notes[0]?.t, s = shown.current; if (a === undefined || drag.current) return; const x = s.x(a); if (x < el.scrollLeft + s.gutter || x > el.scrollLeft + s.w * 0.8) { el.scrollLeft = clamp(x - s.w * 0.5, 0, s.width - s.w); m.current.dirty = true; } }, [ghost]);

  // ── hands ──
  const now = () => shown.current, fv = () => P.current.voices.find((v) => v.id === P.current.focus), at = (e: { clientX: number; clientY: number }): [number, number] => { const r = scroll.current!.getBoundingClientRect(); return [e.clientX - r.left + scroll.current!.scrollLeft, e.clientY - r.top]; };
  const snap = (x: Parameters<Snap>[0]) => (P.current.snap ?? plainSnap)(x), hear = (v: string, p: number, q = 0.7) => P.current.onHear?.(v, p, q);
  const refuse = (v: string) => { m.current.no = { voice: v, at: performance.now() }; P.current.onKept?.(v); setSay('這裡鎖住了，不會改變'); };
  const tell = (v: Voice | undefined, ids: string[]) => { if (!v) return; const ns = v.notes.filter((n) => ids.includes(n.id)); if (ns.length === 1) { const n = ns[0]; setSay(`${noteName(Math.round(n.p))}，第 ${Math.floor(n.t / BAR) + 1} 小節第 ${beatOf(n.t)} 拍，長 ${+(n.d / BEAT).toFixed(2)} 拍`); } else if (ns.length) setSay(`選了 ${ns.length} 個音，第 ${Math.floor(ns[0].t / BAR) + 1} 到 ${Math.floor((ns[ns.length - 1].t) / BAR) + 1} 小節`); };
  const select = (v: Voice, ids: string[]) => { P.current.onSelect(ids); tell(v, ids); };
  const name = (s: Space, v: string, n: Note, p = n.p) => { const b = s.band(v)!; m.current.label = { x: s.x(n.t) + 12, y: b.y(p) - b.size - 30, text: noteName(Math.round(p)) }; };
  /** The place between two phrases of the focused voice, if the pointer is on it. */
  const cutUnder = (x: number, y: number, finger: boolean): { left: Phrase; right: Phrase } | null => { const v = fv(), b = v && now().band(v.id); if (!v || !b || !show.phrases || !P.current.onCut || Math.abs(y - braceY(b)) > (finger ? 22 : 12)) return null; const ps = cuts[v.id] ?? []; for (let i = 1; i < ps.length; i++) { const a = now().x(ps[i - 1].b), z = now().x(ps[i].a), pad = finger ? 18 : 9; if (x > Math.min(a, z) - pad && x < Math.max(a, z) + pad) return { left: ps[i - 1], right: ps[i] }; } return null; };
  const cancel = () => { const g = drag.current; drag.current = null; m.current.label = null; m.current.dirty = true; if (g && (g.kind === 'carry' || g.kind === 'stretch') && g.moved) P.current.onEdit(g.voice.id, g.voice.notes, 'cancel', ''); if (g && (g.kind === 'draw' && g.moved || g.kind === 'rub')) P.current.onEdit(g.voice.id, g.voice.notes, 'cancel', ''); if (g?.kind === 'range') P.current.onRange?.(g.from); };

  /** true = this touch is ours, the page must not scroll with it. */
  const wants = (x: number, y: number): boolean => { const s = now(), p = P.current, v = fv(); if (y < s.ruler || p.tool !== 'select' && p.tool !== 'phrase') return true; return !!cutUnder(x, y, true) || !!(v && touch(s, [v], x, y, true, v.id, new Set(p.selected))); };
  const down = (e: PointerEvent) => {
    const el = scroll.current!, finger = e.pointerType !== 'mouse'; if (e.button > 0) return; fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); m.current.touched = performance.now();
    if (fingers.current.size === 2) { cancel(); drag.current = { kind: 'pan', x: mean(fingers.current), sx: el.scrollLeft }; return; } if (fingers.current.size > 2 || drag.current) return;
    const [x, y] = at(e), s = now(), p = P.current, v = fv(), t = s.t(x); if (x - el.scrollLeft < s.gutter - 8) return; try { el.setPointerCapture(e.pointerId); } catch { /* a cancelled finger cannot be captured */ } byHand.current = true; el.focus({ preventScroll: true }); byHand.current = false; delete el.dataset.keys;
    if (y < s.ruler) { const r = p.range ?? null, ga = r && Math.abs(s.x(r.a) - x) < 22 ? r.b : r && Math.abs(s.x(r.b) - x) < 22 ? r.a : null; drag.current = { kind: 'range', a: ga ?? clamp(Math.round(t / BEAT) * BEAT, 0, p.ground.len), moved: ga !== null, x, from: r }; return; }
    const cut = cutUnder(x, y, finger); if (cut && v) { drag.current = { kind: 'cut', voice: v, ...cut, at: cut.right.a }; return; }
    const picked = new Set(p.selected), b = v && s.band(v.id);
    if (p.tool === 'erase') { if (v) { const h = touch(s, [v], x, y, finger, v.id); drag.current = { kind: 'rub', voice: v, gone: new Set(), x, y }; p.onEdit(v.id, v.notes, 'start', '擦掉'); if (h) rub(x, y, finger); else { const o = voiceAt(s, y, layout, p.focus); if (o !== p.focus) { cancel(); p.onFocus(o); } } } return; }
    if (v && b && show.phrases && Math.abs(y - braceY(b)) < (finger ? 16 : 9)) { const ph = (cuts[v.id] ?? []).find((q) => t >= q.a && t <= q.b); if (ph) { select(v, ph.notes); return; } }
    const own = v && touch(s, [v], x, y, finger, v.id, picked), other = own ? null : touch(s, p.voices.filter((q) => q.id !== p.focus), x, y, finger);
    if (other && (layout === 'stacked' || p.tool !== 'write')) { const o = p.voices.find((q) => q.id === other.voice)!; p.onFocus(o.id); select(o, [o.notes[other.i].id]); hear(o.id, o.notes[other.i].p, o.notes[other.i].v); return; }
    if (own && v) {
      const n = v.notes[own.i], ph = phraseOf(cuts[v.id] ?? [], n.id), tapped = performance.now() - m.current.tap.t < 340 && m.current.tap.id === n.id; m.current.tap = { t: performance.now(), id: n.id };
      let ids = picked.has(n.id) ? [...picked] : [n.id]; if (e.shiftKey || e.metaKey || e.ctrlKey) ids = picked.has(n.id) ? [...picked].filter((q) => q !== n.id) : [...picked, n.id]; else if ((p.tool === 'phrase' || tapped) && ph) ids = ph.notes;
      select(v, ids); hear(v.id, n.p, n.v); drag.current = { kind: own.edge && ids.length === 1 ? 'stretch' : 'carry', voice: v, ids: ids.includes(n.id) ? ids : [n.id], lead: n, x, y, moved: false, no: false, last: n.p }; return;
    }
    const to = voiceAt(s, y, layout, p.focus); if (to !== p.focus) { p.onFocus(to); if (picked.size) p.onSelect([]); return; } if (!v || !b) return;
    if (p.tool === 'write') { if (v.lock) { refuse(v.id); return; } drag.current = { kind: 'draw', voice: v, dots: [{ t: clamp(t, 0, p.ground.len - 1), p: pitchAt(b, y) }], hand: [[x, y]], x, y, moved: false, last: NaN }; return; }
    drag.current = { kind: 'box', voice: v, x, y, x1: x, y1: y, moved: false, keep: e.shiftKey ? [...picked] : [], slow: !finger }; if (finger) { const g = drag.current; m.current.press = window.setTimeout(() => { if (drag.current === g) { g.slow = true; g.moved = true; m.current.dirty = true; } }, 380); }
  };
  const rub = (x: number, y: number, finger: boolean) => { const g = drag.current; if (g?.kind !== 'rub') return; const left = { ...g.voice, notes: g.voice.notes.filter((n) => !g.gone.has(n.id)) }, h = touch(now(), [left], x, y, finger, left.id); if (!h) return; const n = left.notes[h.i]; if (fixed(g.voice, n)) { if (!m.current.no) refuse(g.voice.id); return; } g.gone.add(n.id); P.current.onEdit(g.voice.id, erase(g.voice, g.gone), 'move', '擦掉'); };
  const drawn = (g: Extract<Drag, { kind: 'draw' }>) => { const p = P.current; return p.sketch ? p.sketch(g.voice.id, g.dots) : rough(g.dots, g.voice.id, snap, (i) => `sk${Math.round(g.dots[0].t)}-${i}`); };
  const move = (e: PointerEvent) => {
    if (fingers.current.has(e.pointerId)) fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = drag.current, [x, y] = at(e), s = now(), p = P.current; if (!g) { if (e.pointerType === 'mouse') hover(x, y); return; } m.current.touched = performance.now();
    if (g.kind === 'pan') { scroll.current!.scrollLeft = g.sx - (mean(fingers.current) - g.x); return; }
    if (g.kind === 'range') { if (!g.moved && Math.abs(x - g.x) < 7) return; g.moved = true; const t = clamp(Math.round(s.t(x) / BEAT) * BEAT, 0, p.ground.len); if (t !== g.a) p.onRange?.({ a: Math.min(t, g.a), b: Math.max(t, g.a) }); return; }
    if (g.kind === 'cut') { const t = cutAt(g.voice.notes, g.left, g.right, s.t(x)); if (t !== g.at) { g.at = t; p.onCut?.(g.voice.id, g.left.id, g.right.id, t); } return; }
    if (g.kind === 'rub') { const d = Math.hypot(x - g.x, y - g.y), k = Math.max(1, Math.ceil(d / 8)); for (let i = 1; i <= k; i++) rub(mix(g.x, x, i / k), mix(g.y, y, i / k), e.pointerType !== 'mouse'); g.x = x; g.y = y; return; }
    if (g.kind === 'box') { if (!g.slow) { if (Math.hypot(x - g.x, y - g.y) > 9) { clearTimeout(m.current.press); drag.current = null; } return; } g.x1 = x; g.y1 = y; if (!g.moved && Math.hypot(x - g.x, y - g.y) < 5) return; g.moved = true; p.onSelect([...new Set([...g.keep, ...boxed(s, g.voice, g.x, g.y, x, y)])]); m.current.dirty = true; return; }
    const b = s.band(g.voice.id)!, dx = x - g.x, dy = y - g.y; if (!g.moved && Math.hypot(dx, dy) < 5) return;
    if (g.kind === 'draw') { if (!g.moved) p.onEdit(g.voice.id, g.voice.notes, 'start', '畫一段'); g.moved = true; g.hand.push([x, y]); g.dots.push({ t: clamp(s.t(x), 0, p.ground.len - 1), p: clamp(pitchAt(b, y), 0, 127) }); const ns = drawn(g), z = ns[ns.length - 1]; p.onEdit(g.voice.id, lay(g.voice, ns), 'move', '畫一段'); if (z && z.p !== g.last) { g.last = z.p; hear(g.voice.id, z.p); } return; }
    if (g.no) return; if (!g.moved) { if (g.voice.notes.some((n) => g.ids.includes(n.id) && fixed(g.voice, n))) { g.no = true; refuse(g.voice.id); return; } p.onEdit(g.voice.id, g.voice.notes, 'start', g.kind === 'stretch' ? '改長短' : '移動'); } g.moved = true;
    // mostly sideways = time, mostly up and down = pitch; a clear diagonal is both
    const side = Math.abs(dx) > Math.max(6, Math.abs(dy) * 0.45), up = Math.abs(dy) > Math.max(4, Math.abs(dx) * 0.3), next = g.kind === 'stretch' ? stretch(g.voice, g.lead.id, g.lead.t + g.lead.d + (dx / s.bar) * BAR, p.ground.len, snap) : carry(g.voice, g.ids, g.lead.id, side ? (dx / s.bar) * BAR : 0, up ? -dy / b.row : 0, p.ground.len, snap);
    if (!next) return; const l = next.find((n) => n.id === g.lead.id)!; name(s, g.voice.id, l); p.onEdit(g.voice.id, next, 'move', g.kind === 'stretch' ? '改長短' : '移動'); if (l.p !== g.last) { g.last = l.p; hear(g.voice.id, l.p, l.v); }
  };
  const up = (e: PointerEvent) => {
    fingers.current.delete(e.pointerId); clearTimeout(m.current.press); const g = drag.current, p = P.current; if (e.type === 'pointercancel') { cancel(); return; } if (!g) return; if (g.kind === 'pan') { if (!fingers.current.size) drag.current = null; return; }
    drag.current = null; m.current.label = null; m.current.dirty = true; const cur = fv();
    if (g.kind === 'range') { if (!g.moved) { if (p.range) p.onRange?.(null); p.onSeek?.(g.a); } else if (p.range) setSay(`範圍：第 ${Math.floor(p.range.a / BAR) + 1} 小節第 ${beatOf(p.range.a)} 拍到第 ${Math.floor((p.range.b - 1) / BAR) + 1} 小節`); }
    else if (g.kind === 'rub') p.onEdit(g.voice.id, erase(g.voice, g.gone), g.gone.size ? 'end' : 'cancel', '擦掉');
    else if (g.kind === 'box') { if (!g.moved) { if (p.selected?.length) p.onSelect([]); } else tell(g.voice, p.selected ?? []); }
    else if (g.kind === 'draw') { if (g.moved) { p.onEdit(g.voice.id, lay(g.voice, drawn(g)), 'end', '畫一段'); return; } if (p.selected?.length) { p.onSelect([]); return; } const q = snap({ voice: g.voice.id, t: g.dots[0].t - BEAT / 8, p: g.dots[0].p, what: 'start' }), id = noteId(), next = put(g.voice, clamp(q.t, 0, p.ground.len - 60), q.p, p.ground.len, id); if (!next) { refuse(g.voice.id); return; } p.onEdit(g.voice.id, g.voice.notes, 'start', '加一個音'); p.onEdit(g.voice.id, next, 'end', '加一個音'); select({ ...g.voice, notes: next }, [id]); hear(g.voice.id, q.p); }
    else if ((g.kind === 'carry' || g.kind === 'stretch') && g.moved && !g.no && cur) { p.onEdit(g.voice.id, cur.notes, 'end', g.kind === 'stretch' ? '改長短' : '移動'); tell(cur, g.ids); }
  };
  const hover = (x: number, y: number) => { const el = scroll.current!, v = fv(), s = now(); if (!v) return; const h = touch(s, [v], x, y, false, v.id, new Set(P.current.selected)), o = y < s.ruler ? 'edge' : cutUnder(x, y, false) ? 'cut' : h ? (fixed(v, v.notes[h.i]) ? 'fixed' : h.edge ? 'edge' : 'note') : ''; if (el.dataset.over !== o) el.dataset.over = o; };
  // the page scrolls sideways under one finger unless the finger is on something that can be moved
  useEffect(() => {
    const el = scroll.current!, ts = (e: TouchEvent) => { const t = e.touches[0]; if (e.touches.length > 1 || wants(...at(t))) if (e.cancelable) e.preventDefault(); }, tm = (e: TouchEvent) => { const g = drag.current; if (g && !(g.kind === 'box' && !g.slow) && e.cancelable) e.preventDefault(); };
    const wh = (e: WheelEvent) => { m.current.touched = performance.now(); if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && el.scrollWidth > el.clientWidth + 2 && !e.ctrlKey) { el.scrollLeft += e.deltaY; e.preventDefault(); } };
    el.addEventListener('touchstart', ts, { passive: false }); el.addEventListener('touchmove', tm, { passive: false }); el.addEventListener('wheel', wh, { passive: false }); return () => { el.removeEventListener('touchstart', ts); el.removeEventListener('touchmove', tm); el.removeEventListener('wheel', wh); clearTimeout(m.current.press); };
  }, [cuts, show, layout]);

  // ── the same things without a pointer ──
  const keys = (e: KeyboardEvent) => {
    const p = P.current, v = fv(); if (!v) return; if (e.key === 'Escape') { if (drag.current) cancel(); else if (p.selected?.length) p.onSelect([]); else return; e.preventDefault(); return; }
    const ns = [...v.notes].sort((a, b) => a.t - b.t), ids = (p.selected ?? []).filter((i) => ns.some((n) => n.id === i)), i = ns.findIndex((n) => n.id === ids[0]), n = ns[i], g = 240, bring = (q: Note) => { const el = scroll.current!, x = now().x(q.t); if (x < el.scrollLeft + now().gutter + 20 || x > el.scrollLeft + now().w - 60) el.scrollLeft = x - now().w * 0.4; };
    const act = (next: Note[] | null, what: string) => { if (!next) { refuse(v.id); return; } p.onEdit(v.id, v.notes, 'start', what); p.onEdit(v.id, next, 'end', what); const q = next.find((z) => z.id === ids[0]); if (q) { hear(v.id, q.p, q.v); tell({ ...v, notes: next }, ids); } };
    const pitch = (d: number) => { for (let k = 1; k <= 12; k++) { const next = carry(v, ids, n.id, 0, d * k, p.ground.len, snap); if (!next) return act(null, ''); if (next.find((z) => z.id === n.id)!.p !== n.p) return act(next, d > 0 ? '高一點' : '低一點'); } };
    const time = (d: number) => { for (let k = 1; k <= 8; k++) { const next = carry(v, ids, n.id, d * g * k, 0, p.ground.len, snap); if (!next) return act(null, ''); if (next.find((z) => z.id === n.id)!.t !== n.t) return act(next, d > 0 ? '晚一點' : '早一點'); } };
    const other = (d: number) => { const o = now().bands.map((b) => b.id), k = o[clamp(o.indexOf(p.focus) + d, 0, o.length - 1)], z = p.voices.find((q) => q.id === k); if (z && k !== p.focus) { p.onFocus(k); p.onSelect([]); setSay(`${z.name}，${z.notes.length} 個音`); } };
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'a') select(v, ns.map((q) => q.id)); else if (e.metaKey || e.ctrlKey) return;
    else if (e.key === 'PageUp') other(-1); else if (e.key === 'PageDown') other(1);
    else if (e.key === 'Home' && ns[0]) { select(v, [ns[0].id]); bring(ns[0]); } else if (e.key === 'End' && ns.length) { select(v, [ns[ns.length - 1].id]); bring(ns[ns.length - 1]); }
    else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !e.shiftKey && !e.altKey) { const q = ns[i < 0 ? 0 : clamp(i + (e.key === 'ArrowRight' ? 1 : -1), 0, ns.length - 1)]; if (!q) return; select(v, [q.id]); bring(q); hear(v.id, q.p, q.v); }
    else if (!n) return; else if (e.key === 'ArrowUp') pitch(e.shiftKey ? 12 : 1); else if (e.key === 'ArrowDown') pitch(e.shiftKey ? -12 : -1);
    else if (e.altKey && e.key === 'ArrowRight') time(1); else if (e.altKey && e.key === 'ArrowLeft') time(-1);
    else if (e.shiftKey && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) act(stretch(v, n.id, n.t + n.d + (e.key === 'ArrowRight' ? g : -g), p.ground.len, snap), e.key === 'ArrowRight' ? '長一點' : '短一點');
    else if (e.key === 'Delete' || e.key === 'Backspace') { const next = erase(v, ids); if (next.length === v.notes.length) refuse(v.id); else { const stay = ns.find((q) => q.t > n.t && !ids.includes(q.id)); act(next, '拿掉'); p.onSelect(stay ? [stay.id] : []); } }
    else if (e.key === 'p' || e.key === 'P') { const ph = phraseOf(cuts[v.id] ?? [], n.id); if (ph) select(v, ph.notes); } else if (e.key === 'Enter') hear(v.id, n.p, n.v); else return;
    e.preventDefault(); e.stopPropagation();
  };
  return <div class="rm">
    <div ref={scroll} class="rm-scroll" data-tool={tool} tabIndex={0} role="application" aria-label={props.label ?? '排練室。左右鍵選音，上下鍵改音高，Shift 加左右改長短，Alt 加左右改時間，Page Up 和 Page Down 換聲部，P 選整句。'}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={keys} onFocus={(e) => { if (!byHand.current && e.target === e.currentTarget) e.currentTarget.dataset.keys = ''; }} onBlur={(e) => { delete e.currentTarget.dataset.keys; }} onContextMenu={(e) => e.preventDefault()}>
      <div class="rm-wide" style={{ width: `${space.width}px` }}><div class="rm-stick" style={{ width: `${size.w}px` }}><canvas ref={ink} aria-hidden="true" /><canvas ref={live} aria-hidden="true" /></div></div>
    </div>
    {size.w > 0 && space.bands.map((b) => { const v = voices.find((q) => q.id === b.id)!, h = Math.max(44, b.seat.s); return <button key={b.id} type="button" class="rm-seat" style={{ top: `${b.seat.foot - h}px`, height: `${h}px`, width: `${space.gutter - 8}px` }} aria-pressed={b.id === focus} aria-label={`${v.name}${v.lock ? '，已鎖定' : ''}${v.muted ? '，靜音' : ''}`} onClick={() => { if (b.id !== focus) { props.onFocus(b.id); if (selected?.length) props.onSelect([]); } setSay(`${v.name}，${v.notes.length} 個音`); }} />; })}
    <div class="rm-say" role="status" aria-live="polite">{say}</div>
  </div>;
}
const beatOf = (t: number) => +(((t % BAR) / BEAT) + 1).toFixed(2), mean = (f: Map<number, { x: number }>) => [...f.values()].reduce((a, q) => a + q.x, 0) / Math.max(1, f.size);
export const litAt = (vs: Voice[], t: number): Set<string> => new Set(vs.filter((v) => !v.muted).flatMap((v) => v.notes.filter((n) => n.t <= t && n.t + n.d > t).map((n) => n.id)));

/** What each musician's body is doing: from their real notes, and from who else is speaking. Returns whether anybody is still moving. */
function pose(sc: Scene, p: RoomProps, acts: Record<string, Act>, pos: number | null, lit: Set<string>, dt: number, now: number): boolean {
  let moving = false; const s = sc.s, sounding = p.voices.filter((v) => v.notes.some((n) => lit.has(n.id))), t = pos ?? 0, lead = turnAt(sc.turns, t)?.lead, talker = pos === null ? p.focus : p.voices.find((v) => v.id === lead && sounding.includes(v))?.id ?? sounding[0]?.id;
  p.voices.forEach((v, i) => {
    const b = s.band(v.id); if (!b) return; const a = (acts[v.id] ??= still('listen')), last = pos === null ? -1 : v.notes.reduce((k, n, j) => (n.t <= t && (k < 0 || n.t > v.notes[k].t) ? j : k), -1), n = v.notes[last], next = pos === null ? undefined : v.notes.find((q) => q.t > t), given = p.players[v.id]?.state;
    let mood: Mood; if (given) mood = given; else if (p.ghost?.voice === v.id) mood = 'offer'; else if (v.muted || (!v.notes.length && (v.id !== p.focus || pos !== null))) mood = 'silent'; else if (pos === null) mood = v.id === p.focus ? 'play' : 'listen'; else mood = (n && t < n.t + n.d + BEAT * 0.35) || (next && next.t - t < BEAT * 0.8) ? 'play' : sounding.some((q) => q.id !== v.id) ? 'listen' : 'silent';
    const tb = talker && talker !== v.id ? s.band(talker) : null, k = p.reduced ? 1 : 1 - Math.exp(-dt / 120), toward = tb ? clamp((tb.top + tb.h / 2 - b.top - b.h / 2 || tb.seat.foot - b.seat.foot) / (s.h * 0.4), -1, 1) : 0, breath = p.reduced ? 0 : Math.sin(now / 1700 + i * 1.7) * 0.1;
    for (const q of MOODS) { const to = q === mood ? 1 : 0, d = to - a.w[q]; if (Math.abs(d) > 0.004) { a.w[q] += d * k; moving = true; } else a.w[q] = to; } const all = MOODS.reduce((x, q) => x + a.w[q], 0); for (const q of MOODS) a.w[q] /= all;
    a.toward += (toward + breath - a.toward) * k; a.hit = n && t < n.t + n.d + BEAT ? Math.exp(-(t - n.t) / (BEAT * 0.42)) * (0.45 + n.v * 0.55) * (p.reduced ? 0 : 1) : 0; a.turn = last < 0 ? 0 : last; const to = n ? clamp((n.p - b.lo) / Math.max(1, b.hi - b.lo), 0, 1) : 0.5; a.pitch += (to - a.pitch) * (p.reduced ? 1 : 1 - Math.exp(-dt / 70));
  });
  return moving;
}
