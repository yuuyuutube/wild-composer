/** The vessel you can touch: pull its side to change the life of the sound, tap it to hear it, push the wheel to turn it. */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Instrument } from '@kit/instrument';
import type { Skin } from '../model/types';
import { climb, drawThumb, drawVessel, handlesOf, heightOf, hits, lookOf, morphLook, place, pull, type Env, type HandleId, type Look, type NoteState } from './form';
import './vessel.css';

const HANDLES: Array<[HandleId, string]> = [['a', '起音'], ['d', '衰減'], ['s', '持續'], ['r', '放開']];
export const seconds = (t: number) => `${t < 0.1 ? t.toFixed(3) : t < 10 ? t.toFixed(2) : t.toFixed(1)} 秒`;
const loud = (s: number) => `${Math.round(s * 100)}%`;
/** The numbers a handle stands for. */
const reading = (id: HandleId, e: Env): Array<[string, string]> => (id === 'a' ? [['起音', seconds(e.a)]] : id === 'd' ? [['衰減', seconds(e.d)], ['持續', loud(e.s)]] : id === 's' ? [['持續', loud(e.s)]] : [['放開', seconds(e.r)]]);
const still = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

interface Hands { /** Where things are on screen, after every frame. */ after?: (l: Look, box: { w: number; h: number }) => void; active: HandleId | null; handles: boolean; press: number; hint: number[] }
interface Wheel { spin: number; push: number; hold: boolean; wake: () => void; size: { w: number; h: number } }
/** Keeps a canvas painted. Notes come from the audio clock; only the wheel and slow sway use the screen's. */
function useWheel(look: () => Look, o: { getNotes?: () => NoteState[]; getLevel?: () => number; reduced?: boolean; playing?: boolean }, hands: { current: Hands }) {
  const canvas = useRef<HTMLCanvasElement>(null), wheel = useRef<Wheel>({ spin: 0.5, push: 0, hold: false, wake: () => undefined, size: { w: 0, h: 0 } }), opt = useRef({ look, ...o }); opt.current = { look, ...o };
  useLayoutEffect(() => {
    const el = canvas.current!, c = el.getContext('2d')!, w = wheel.current; let raf = 0, last = 0, speed = 0.1, seen: Look | null = null, dirty = true, press = 0;
    const fit = () => { const r = el.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); w.size = { w: r.width, h: r.height }; el.width = Math.round(r.width * d); el.height = Math.round(r.height * d); dirty = true; };
    const frame = (now: number) => {
      const p = opt.current, q = p.reduced ?? still(), dt = Math.min(0.05, (now - last) / 1000 || 0), l = p.look(), notes = p.getNotes?.() ?? [], live = notes.some((n) => climb(l, n) !== null); last = now;
      const goal = q || w.hold ? 0 : live || p.playing ? 0.6 : 0.09; speed += (goal - speed) * Math.min(1, dt * 1.6); w.push *= Math.exp(-dt * 1.7);
      if (!w.hold) w.spin += (speed + (q ? 0 : w.push)) * dt; press += (hands.current.press - press) * Math.min(1, dt * 22);
      if (w.size.w > 0 && (!q || dirty || live || l !== seen || w.hold || Math.abs(press - hands.current.press) > 0.01)) {
        dirty = live; seen = l; const d = el.width / w.size.w; c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, w.size.w, w.size.h);
        drawVessel(c, { x: 0, y: 0, ...w.size }, l, { spin: w.spin, notes, wobbleT: now / 1000, level: p.getLevel?.() ?? 0, reduced: q, handles: hands.current.handles, active: hands.current.active, hint: hands.current.hint, press }); hands.current.after?.(l, w.size);
      }
      raf = requestAnimationFrame(frame);
    };
    w.wake = () => { dirty = true; }; fit(); const ro = new ResizeObserver(fit); ro.observe(el); raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, []);
  return { canvas, wheel };
}

/** Times are pulled in even steps for the ear: the same distance always doubles or halves, wherever the body has grown to. The width (how loud it stays) follows the hand exactly. */
const DOUBLE = 22, MOST = { a: 10, d: 20, r: 12 }, LEAST = { a: 0, d: 0.005, r: 0.005 };
const geared = (n: Env, start: Env, id: HandleId, up: number): Env => {
  if (id === 's') return n; const v = Math.min(MOST[id], Math.max(LEAST[id], (start[id] + 0.01) * 2 ** (up / DOUBLE) - 0.01));
  return { ...start, s: n.s, [id]: v < 0.1 ? Math.round(v * 1000) / 1000 : Math.round(v * 100) / 100 };
};

export interface VesselProps {
  inst: Instrument; skin: Skin;
  /** Which layer is in front and can be shaped. Default: the first that sounds. */
  layerId?: string;
  /** Sounding notes, in seconds of the audio clock. Asked once per frame. */
  getNotes?: () => NoteState[]; /** 0…1. */ getLevel?: () => number;
  /** While pulling: 'drag'. Let go, or one key press: 'done' (the moment to write history). */
  onEnv?: (env: Env, phase: 'drag' | 'done') => void;
  onTap?: () => void;
  /** Default: what the system asks for. */ reduced?: boolean; playing?: boolean;
  /** false = look only. */ handles?: boolean; class?: string;
}
export function Vessel(p: VesselProps) {
  const layer = p.inst.layers.find((l) => l.id === p.layerId) ?? p.inst.layers.find((l) => l.on) ?? p.inst.layers[0], shape = p.handles !== false && !!p.onEnv;
  const [draft, setDraft] = useState<Env | null>(null), [active, setActive] = useState<HandleId | null>(null), env = draft ?? layer.recipe.env;
  const look = useMemo(() => lookOf(draft ? { ...p.inst, layers: p.inst.layers.map((l) => (l === layer ? { ...l, recipe: { ...l.recipe, env: draft } } : l)) } : p.inst, p.skin, layer.id), [p.inst, p.skin, layer.id, draft]);
  // another sound: the new skin climbs down over the old one while the body changes shape
  const shown = useRef({ look, id: p.inst.id + layer.id, from: null as Look | null, t0: 0, mid: null as Look | null }), s = shown.current;
  if (s.id !== p.inst.id + layer.id) { Object.assign(s, { id: p.inst.id + layer.id, from: (p.reduced ?? still()) ? null : { ...s.look, graft: undefined }, t0: performance.now() }); }
  s.look = look;
  const now = () => { if (!s.from) return s.look; const x = (performance.now() - s.t0) / 460; if (x >= 1) { s.from = null; return s.look; } return morphLook(s.from, s.look, x < 0.5 ? 4 * x ** 3 : 1 - (2 - 2 * x) ** 3 / 2); };
  const hands = useRef<Hands>({ active: null, handles: shape, press: 0, hint: [0, 0, 0, 0] }), box = useRef<HTMLDivElement>(null), grips = useRef<Array<HTMLDivElement | null>>([]), note = useRef<HTMLDivElement>(null), touched = useRef(false);
  hands.current.active = active; hands.current.handles = shape;
  hands.current.after = (l, size) => {
    if (!shape) return; const pl = place({ x: 0, y: 0, ...size }, l), hs = handlesOf(l, pl);
    // a hand never has to aim: every lug owns at least a finger's height, more where there is room
    hs.forEach((h, i) => { const g = grips.current[i]; if (!g) return; const up = hs[i + 1] ? (h.ly - hs[i + 1].ly) / 2 : 36, dn = hs[i - 1] ? (hs[i - 1].ly - h.ly) / 2 : 36, a = Math.max(0, Math.min(h.ly - Math.max(22, Math.min(36, up)), size.h - 44)), z = Math.min(size.h, Math.max(a + 44, h.ly + Math.max(22, Math.min(36, dn)))); g.style.transform = `translate(${Math.round(Math.min(h.lx - 14, size.w - 64))}px, ${a.toFixed(1)}px)`; g.style.height = `${(z - a).toFixed(1)}px`; });
    const b = note.current, k = hs.find((h) => h.id === hands.current.active); if (b && k) {
      // beside the lug; when there is no room, above it, so a finger never hides the number
      const w = b.offsetWidth, h = b.offsetHeight, room = k.lx + 36 + w < size.w - 4, y = room ? k.ly - h / 2 : k.ly - h - 24; b.style.transform = `translate(${Math.round(room ? k.lx + 36 : size.w - w - 4)}px, ${Math.round(Math.max(4, Math.min(size.h - h - 4, y < 4 && !room ? k.ly + 24 : y)))}px)`;
    }
  };
  const { canvas, wheel } = useWheel(now, p, hands);
  useEffect(() => { wheel.current.wake(); });
  // once, on arrival: the four lugs stretch out one after another, as if asking to be pinched
  useEffect(() => {
    if (!shape || (p.reduced ?? still())) return; const t0 = performance.now() + 700; let id = 0;
    const go = () => { const t = (performance.now() - t0) / 1000; hands.current.hint = [0, 1, 2, 3].map((i) => { const x = (t - i * 0.16) / 0.5; return x > 0 && x < 1 && !touched.current ? Math.sin(x * Math.PI) * 1.1 : 0; }); if (t < 1.2 && !touched.current) id = requestAnimationFrame(go); }; id = requestAnimationFrame(go); return () => cancelAnimationFrame(id);
  }, []);

  // ── pulling a lug ──
  const pullRef = useRef<{ id: HandleId; dx: number; dy: number; y0: number; start: Env; env: Env; moved: boolean } | null>(null), clear = useRef(0), byKey = useRef(true), leave = useRef(0);
  const local = (e: PointerEvent) => { const r = box.current!.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] as const; };
  const placed = (l: Look) => place({ x: 0, y: 0, ...wheel.current.size }, l);
  // the owner writes the new shape into the instrument; until that comes back, keep showing what the hand left
  const settle = () => { clearTimeout(clear.current); clear.current = window.setTimeout(() => setDraft(null), 60); };
  useEffect(() => () => { clearTimeout(clear.current); clearTimeout(leave.current); }, []);
  const down = (id: HandleId, i: number) => (e: PointerEvent) => { if (e.button) return; e.preventDefault(); touched.current = true; byKey.current = false; clearTimeout(clear.current); clearTimeout(leave.current); const [x, y] = local(e), h = handlesOf(s.look, placed(s.look))[i]; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); (e.currentTarget as HTMLElement).focus({ preventScroll: true }); pullRef.current = { id, dx: x - h.x, dy: y - h.y, y0: y, start: env, env, moved: false }; setActive(id); };
  const move = (e: PointerEvent) => { const g = pullRef.current; if (!g) return; const [x, y] = local(e), l = s.look, h = handlesOf(l, placed(l)).find((q) => q.id === g.id)!; if (!g.moved && Math.hypot(x - g.dx - h.x, y - g.dy - h.y) < 3) return; g.moved = true; const n = geared(pull(l, placed(l), g.id, x - g.dx, y - g.dy), g.start, g.id, g.y0 - y); g.env = n; setDraft(n); p.onEnv?.(n, 'drag'); };
  const up = (keep: boolean) => (e?: PointerEvent) => { const g = pullRef.current; if (!g) return; pullRef.current = null; if (e && e.pointerType !== 'mouse') leave.current = window.setTimeout(() => setActive(null), 1100); if (g.moved) { const e = keep ? g.env : g.start; setDraft(e); p.onEnv?.(e, 'done'); settle(); } };
  const key = (id: HandleId) => (e: KeyboardEvent) => {
    if (e.key === 'Escape' && pullRef.current) { up(false)(); return; }
    const dir = { ArrowUp: 1, ArrowRight: 1, PageUp: 4, ArrowDown: -1, ArrowLeft: -1, PageDown: -4 }[e.key]; if (!dir || pullRef.current) return; e.preventDefault(); touched.current = true; byKey.current = true; setActive(id);
    const n = { ...env }, side = e.key === 'ArrowLeft' || e.key === 'ArrowRight', max = { a: 10, d: 20, r: 12 }, min = { a: 0, d: 0.005, r: 0.005 };
    if (id === 's' || (id === 'd' && side)) n.s = Math.min(1, Math.max(0, Math.round((env.s + dir * 0.02) * 100) / 100));
    else { const v = Math.max(min[id], env[id] + Math.sign(dir) * Math.max(0.002, env[id] * (Math.abs(dir) > 1 ? 0.4 : 0.08))); n[id] = Math.min(max[id], v < 0.1 ? Math.round(v * 1000) / 1000 : Math.round(v * 100) / 100); }
    setDraft(n); p.onEnv?.(n, 'done'); settle();
  };

  // ── the body and the wheel ──
  const turn = useRef<{ x: number; x0: number; y0: number; t: number; on: boolean; moved: boolean } | null>(null);
  const bodyDown = (e: PointerEvent) => { if (e.button) return; const [x, y] = local(e), on = hits(s.look, placed(s.look), x, y); (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); turn.current = { x, x0: x, y0: y, t: performance.now(), on, moved: false }; if (on) hands.current.press = 1; wheel.current.push = 0; wheel.current.hold = true; };
  const bodyMove = (e: PointerEvent) => { const [x, y] = local(e), t = turn.current, el = e.currentTarget as HTMLElement; if (!t) { el.style.cursor = p.onTap && hits(s.look, placed(s.look), x, y) ? 'pointer' : 'grab'; return; } if (!t.moved && Math.hypot(x - t.x0, y - t.y0) < 7) return; if (!t.moved) { t.moved = true; hands.current.press = 0; el.style.cursor = 'grabbing'; } const w = wheel.current, d = -(x - t.x) / Math.max(60, placed(s.look).R), n = performance.now(); w.spin += d; w.push = 0.6 * w.push + 0.4 * Math.max(-9, Math.min(9, d / Math.max(0.008, (n - t.t) / 1000))); t.x = x; t.t = n; };
  const bodyUp = (e: PointerEvent) => { const t = turn.current; turn.current = null; hands.current.press = 0; const w = wheel.current; w.hold = false; if (!t) return; (e.currentTarget as HTMLElement).style.cursor = 'grab'; if (performance.now() - t.t > 90) w.push = 0; if (!t.moved && t.on && e.type === 'pointerup') p.onTap?.(); };
  const bodyKey = (e: KeyboardEvent) => { if ((e.key === 'Enter' || e.key === ' ') && p.onTap) { e.preventDefault(); if (!e.repeat) p.onTap(); } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); wheel.current.spin += e.key === 'ArrowLeft' ? 0.2 : -0.2; wheel.current.wake(); } };
  const top = { a: heightOf('a', 10), d: heightOf('d', 20), r: heightOf('r', 12) }, base = { a: heightOf('a', 0), d: heightOf('d', 0), r: heightOf('r', 0) }, level = (id: HandleId) => Math.round((id === 's' ? env.s : (heightOf(id, env[id]) - base[id]) / (top[id] - base[id])) * 100);
  return (
    <div class={`vs ${p.class ?? ''}`} ref={box}>
      <canvas ref={canvas} class="vs-canvas" role={p.onTap ? 'button' : 'img'} tabIndex={0} aria-label={p.onTap ? `聽一下「${p.inst.name}」` : p.inst.name} onPointerDown={bodyDown} onPointerMove={bodyMove} onPointerUp={bodyUp} onPointerCancel={bodyUp} onKeyDown={bodyKey} />
      {shape && HANDLES.map(([id, name], i) => (
        <div key={id} ref={(el) => { grips.current[i] = el; }} class={`vs-grip is-${id}`} role="slider" tabIndex={0} aria-label={name} aria-valuemin={0} aria-valuemax={100} aria-valuenow={level(id)} aria-valuetext={reading(id, env).map((q) => q.join(' ')).join('，')} aria-orientation={id === 's' ? 'horizontal' : 'vertical'}
          onPointerDown={down(id, i)} onPointerMove={move} onPointerUp={up(true)} onPointerCancel={up(false)} onLostPointerCapture={up(true)} onKeyDown={key(id)}
          onPointerEnter={(e) => { if (e.pointerType === 'mouse' && !pullRef.current) setActive(id); }} onPointerLeave={(e) => { if (e.pointerType === 'mouse' && !pullRef.current && !(byKey.current && document.activeElement === e.currentTarget)) setActive(null); }}
          onFocus={() => setActive(id)} onBlur={() => { byKey.current = true; if (!pullRef.current) setActive(null); }} />
      ))}
      {shape && active && <div class="vs-note" ref={note} aria-hidden="true">{reading(active, env).map(([n, v]) => <span key={n}><i>{n}</i>{v}</span>)}</div>}
    </div>
  );
}

/** Two sounds on their way into each other. x = 0 is all `a`, 1 is all `b`. */
export function MorphVessel(p: { a: { inst: Instrument; skin: Skin }; b: { inst: Instrument; skin: Skin }; x: number; getNotes?: () => NoteState[]; getLevel?: () => number; onTap?: () => void; reduced?: boolean; playing?: boolean; label?: string; class?: string }) {
  const a = useMemo(() => lookOf(p.a.inst, p.a.skin), [p.a.inst, p.a.skin]), b = useMemo(() => lookOf(p.b.inst, p.b.skin), [p.b.inst, p.b.skin]), look = useMemo(() => morphLook(a, b, p.x), [a, b, p.x]);
  const hands = useRef<Hands>({ active: null, handles: false, press: 0, hint: [] }), { canvas, wheel } = useWheel(() => look, p, hands); useEffect(() => { wheel.current.wake(); });
  const press = (v: number) => () => { hands.current.press = v; };
  return <div class={`vs ${p.class ?? ''}`}><canvas ref={canvas} class="vs-canvas" role={p.onTap ? 'button' : 'img'} tabIndex={p.onTap ? 0 : -1} aria-label={p.label ?? `${p.a.inst.name}和${p.b.inst.name}之間`} onPointerDown={press(1)} onPointerUp={press(0)} onPointerCancel={press(0)} onPointerLeave={press(0)} onClick={p.onTap} onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && p.onTap) { e.preventDefault(); p.onTap(); } }} /></div>;
}

// one drawing per sound and size, however many times it is shown
const prints = new WeakMap<Instrument, Map<string, HTMLCanvasElement>>();
function print(inst: Instrument, skin: Skin, w: number, h: number): HTMLCanvasElement {
  let m = prints.get(inst); if (!m) prints.set(inst, (m = new Map())); const d = Math.min(3, devicePixelRatio || 1), k = `${skin} ${w} ${h} ${d}`, old = m.get(k); if (old) return old;
  const c = document.createElement('canvas'); c.width = Math.round(w * d); c.height = Math.round(h * d); const x = c.getContext('2d')!; x.scale(d, d); drawThumb(x, w, h, lookOf(inst, skin)); m.set(k, c); return c;
}
/** A specimen for the shelf. Instruments are never edited in place, so the object itself is the cache key. */
export function Thumb(p: { inst: Instrument; skin: Skin; w?: number; h?: number; class?: string }) {
  const { w = 84, h = 84 } = p, ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => { const c = ref.current!, src = print(p.inst, p.skin, w, h); c.width = src.width; c.height = src.height; c.getContext('2d')!.drawImage(src, 0, 0); }, [p.inst, p.skin, w, h]);
  return <canvas ref={ref} class={`vs-thumb ${p.class ?? ''}`} style={{ width: `${w}px`, height: `${h}px` }} aria-hidden="true" />;
}
