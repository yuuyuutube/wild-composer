/** GRAVITY as weights on strings: pull one down for more of it. Half way is the line as written. They swing because the hand moved them, and for no other reason. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { JSX } from 'preact';
import type { Gravity, GravityDef, GravityId } from '../model/types';
import './loom.css';

export interface BobsProps {
  defs: GravityDef[]; value: Gravity;
  /** What the line measures now: a small mark beside each string. */
  now?: Gravity | null;
  /** While pulling / when let go. */
  onInput(v: Gravity, id: GravityId): void; onDone(v: Gravity, id: GravityId): void;
  reduced?: boolean;
}
const INK = '#1e1c1a', WOOD = '#d3b78c', DARK = '#b89566', YARN = '#262b3d', PLY = '#a9a693', WOOL = '#ece1cb', IRON = '#3a3936', STEEL = '#c9c8c1', line = { stroke: INK, 'stroke-width': 1.4, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' } as const, thin = { ...line, 'stroke-width': 1.1, fill: 'none' } as const;
/** Each hangs from (0,0). `v` turns the wheel as its string pays out and opens the spring. */
const SHAPE: Record<GravityId, (v: number) => JSX.Element> = {
  // an iron shop weight
  heavy: () => <g><path d="M-4.6 9C-6 3.4-3 .4.2.3 3.6.2 5.8 3.6 4.4 9" {...thin} stroke-width="2.6" /><path d="M-7.4 8.6 7 8.2l2.6 5.2 6.8 22.2c.8 2.9-.7 4.6-3.6 4.7l-25.4.3c-3 0-4.4-1.8-3.6-4.7l6.3-22z" fill={IRON} {...line} /><path d="M-8.6 19-12 32.4M-5.4 14.2 5.8 14" stroke={STEEL} stroke-width="1.3" stroke-linecap="round" fill="none" /></g>,
  // a cart wheel
  moving: (v) => <g transform="translate(0 19)"><path d="M0-19v3" {...thin} /><g transform={`rotate(${v * 330})`}><path d="M.6-16.4C9.8-16 16.6-9 16.4.4 16.2 9.6 9.2 16.6-.4 16.3-9.7 16-16.5 8.9-16.3-.5-16-9.8-8.8-16.8.6-16.4Z" fill={WOOD} {...line} /><path d="M.4-11.3C6.8-11 11.4-6 11.2.4 11 6.6 6.2 11.4-.4 11.2-6.8 11-11.3 6-11.1-.5-10.9-6.9-6-11.6.4-11.3Z" fill="#f8f5ef" {...line} stroke-width="1.1" /><path d="M.2-11 .5-3M10.4-3.6 3-.8M6.6 9 1.8 2.6M-6.3 9.2-1.8 2.5M-10.6-3.2-3-.9" {...line} stroke-width="2" /><path d="M.2-3.6C2.4-3.5 3.7-1.9 3.6.2 3.5 2.4 1.9 3.7-.2 3.6-2.4 3.5-3.7 1.9-3.6-.2-3.5-2.4-1.9-3.7.2-3.6Z" fill={DARK} {...line} stroke-width="1.1" /></g></g>,
  // a wooden arrow with a notched tail
  pushing: () => <g><path d="M0 0v12" {...thin} /><path d="M-17.4 12.4 1.6 11.2l-.4-6.6L19 19.4 2.2 34.8l-.3-7.4-19 .5 5.7-7.6z" fill={WOOD} {...line} /><path d="M-7 16.2 9 15.6M-9.4 23.6 5 23.2" stroke={DARK} stroke-width="1.2" stroke-linecap="round" /></g>,
  // a screw clamp: the jaw climbs and the roll of cloth gives way
  tight: (v) => { const j = 29 - v * 9, w = 6.4 + v * 3; return <g><path d="M0 0v5" {...thin} /><path d={`M2.6 11.4C${2.6 - w} 11.6 ${2.4 - w} ${j - 0.4} 2.4 ${j}C${2.8 + w} ${j + 0.2} ${2.8 + w} 11.6 2.6 11.4Z`} fill={WOOL} {...line} stroke-width="1.2" /><path d={`M.4 14.4C-1 ${(j + 12) / 2} .2 ${j - 2} 1 ${j - 1.6}M4.8 14C6 ${(j + 12) / 2} 5 ${j - 2} 4.4 ${j - 1.8}`} {...thin} stroke={DARK} /><path d={`M2.4 ${j + 2}L2.6 47`} stroke={INK} stroke-width="3.4" /><path d="M-15.4 5.2 13.2 4.6l.4 6.4-20.8.6-.2 19.6 20.6-.4.3 6.6-28.8.5z" fill={IRON} {...line} /><path d="M-11.8 9.4-12 33" stroke={STEEL} stroke-width="1.2" stroke-linecap="round" /><path d={`M-4 ${j}L8.8 ${j - 0.4}`} stroke={INK} stroke-width="3" stroke-linecap="round" /><path d="M-6 47.4 11 46.6" stroke={INK} stroke-width="2.6" stroke-linecap="round" /></g>; },
  // a spool wound full
  dense: () => <g><path d="M0 0v6" {...thin} /><path d="M-13 6.2 13.2 5.6l.4 4.8-27 .5z" fill={WOOD} {...line} /><path d="M-10.4 11C-13.2 18-13.4 27-10.8 34.2l21.4-.4C13.4 26.6 13 17.6 10.3 10.6Z" fill={YARN} {...line} /><path d="M-11.6 15.4 11 12.6M-12.4 19.4 12 16.4M-12.6 23.4 12.4 20.4M-12.4 27.4 12.3 24.4M-11.6 31.4 11.8 28.6M-7 33.6 11 32" stroke={PLY} stroke-width="1.1" stroke-linecap="round" /><path d="M-13.6 34.4 13.4 33.8l.3 4.9-27 .6z" fill={WOOD} {...line} /></g>,
  // a hand bell
  singing: () => <g><path d="M-3.4 6.4C-4.4 2.4-2.2.3.2.3 2.8.3 4.6 2.6 3.4 6.4" {...thin} stroke-width="1.8" /><path d="M-3.4 33.4C-3.6 37.6-1.6 39.6.4 39.5 2.8 39.4 4.2 37.2 3.4 33.2Z" fill={IRON} {...line} /><path d="M-5.6 6.4C-1.8 4.8 2.4 4.8 5.8 6.2 9.4 12.4 8 21.6 15 31.2L14.4 34.4C5 35.6-5.4 35.7-14.6 34.8L-15 31.4C-8.2 22-9.4 12.6-5.6 6.4Z" fill={WOOD} {...line} /><path d="M-11.6 29.4C-4 30.7 4.4 30.6 11.6 29.2" {...thin} /><path d="M-3.6 11.4C-5 16-4.8 20.4-6.6 25" stroke="#f8f5ef" stroke-width="1.7" stroke-linecap="round" fill="none" /></g>,
  // a ball on a spring
  bouncing: (v) => { const k = 2.6 + v * 1.7, p = ['M0 0v3']; for (let i = 0; i < 5; i++) p.push(`C8 ${3 + i * k} 8.4 ${3 + (i + 0.5) * k} 0 ${3 + (i + 0.6) * k}S-8 ${3 + (i + 0.9) * k} 0 ${3 + (i + 1) * k}`); return <g><path d={p.join('')} {...thin} stroke-width="1.7" /><g transform={`translate(0 ${3 + 5 * k})`}><path d="M.6 0C7.6.2 11.6 5 11.4 11.4 11.2 17.8 6.4 22.4-.4 22.2-7.2 22-11.5 17-11.3 10.8-11.1 4.4-6.4-.2.6 0Z" fill={WOOL} {...line} /><path d="M-10.6 8C-4.4 11.4 4.6 11.6 10.8 8.4M-10.4 14.4C-4 17.6 4.4 17.7 10.4 14.8" {...thin} /></g></g>; },
  // a plumb bob drawn to a needle
  tense: () => <g><path d="M0 0v4" {...thin} /><path d="M-3.6 3.8 3.4 3.6 4 9l-8 .2z" fill={DARK} {...line} /><path d="M-9.8 9.4 9.6 8.9C10.6 15 6.4 21.4 3.4 28L.4 44-2.8 28.2C-6 21.6-10.6 15.6-9.8 9.4Z" fill={STEEL} {...line} /><path d="M-9.2 13.4 9.3 12.9" {...thin} /><path d="M-4.6 17.4C-3.6 21-2 23.6-1.2 27.4" stroke="#f8f5ef" stroke-width="1.8" stroke-linecap="round" fill="none" /></g>,
};
const TOP = 14, clamp = (n: number) => Math.min(1, Math.max(0, n));

export function Bobs({ defs, value, now, onInput, onDone, reduced }: BobsProps) {
  const cells = useRef(new Map<GravityId, (push: number) => void>()).current;
  /** They hang from one bar, so letting go of one is felt a little by the ones beside it. */
  const nudge = (id: GravityId, push: number) => { const i = defs.findIndex((d) => d.id === id); defs.forEach((d, k) => { const far = Math.abs(k - i); if (far && far < 3) cells.get(d.id)?.((push * 0.16) / far); }); };
  return <div class="bobs" role="group" aria-label="重力">{defs.map((d) => <Bob key={d.id} def={d} v={value[d.id]} now={now?.[d.id]} still={!!reduced} hook={(f) => { if (f) cells.set(d.id, f); else cells.delete(d.id); }} onNudge={(x) => nudge(d.id, x)} onInput={(v) => onInput({ ...value, [d.id]: v }, d.id)} onDone={(v) => onDone({ ...value, [d.id]: v }, d.id)} />)}</div>;
}
function Bob({ def, v, now, still, hook, onNudge, onInput, onDone }: { def: GravityDef; v: number; now?: number; still: boolean; hook(f: ((push: number) => void) | null): void; onNudge(push: number): void; onInput(v: number): void; onDone(v: number): void }) {
  const box = useRef<HTMLDivElement>(null), swing = useRef<SVGGElement>(null), cord = useRef<SVGPathElement>(null), [h, setH] = useState(150), [held, setHeld] = useState(false), at = useRef({ v, shown: v, a: 0, va: 0, raf: 0, last: 0, id: -1, y: 0, x: 0, from: v, moved: false, px: 0, pt: 0, keyed: false }).current;
  const travel = Math.max(30, h - TOP - 64), Y = (k: number) => TOP + 14 + k * travel;
  const put = () => { const y = Y(at.shown), g = swing.current, c = cord.current; if (!g || !c) return; const l = y - TOP, sx = Math.sin(at.a) * l, cy = TOP + Math.cos(at.a) * l; g.setAttribute('transform', `translate(${sx.toFixed(2)} ${cy.toFixed(2)}) rotate(${((-at.a * 180) / Math.PI).toFixed(2)})`); c.setAttribute('d', `M0 ${TOP}Q${(sx * 0.42).toFixed(2)} ${(TOP + l * 0.55).toFixed(2)} ${sx.toFixed(2)} ${cy.toFixed(2)}`); };
  const tick = (t: number) => {
    const dt = Math.min(0.032, Math.max(0.001, (t - at.last) / 1000)); at.last = t; const l = (Y(at.shown) - TOP + 18) / 150;
    // a pendulum: long strings swing slowly. The hand holding it is the only other force.
    if (at.id < 0) { at.va += (-(16 / Math.max(0.2, l)) * Math.sin(at.a) * 2.2 - 1.9 * at.va) * dt; at.a += at.va * dt; } at.shown += (at.v - at.shown) * (at.id >= 0 ? 1 : Math.min(1, dt * 14)); put();
    if (at.id >= 0 || Math.abs(at.a) > 0.002 || Math.abs(at.va) > 0.01 || Math.abs(at.v - at.shown) > 0.002) at.raf = requestAnimationFrame(tick); else { at.a = at.va = 0; at.shown = at.v; at.raf = 0; put(); }
  };
  const wake = () => { if (still) { at.a = at.va = 0; at.shown = at.v; put(); return; } if (!at.raf) { at.last = performance.now(); at.raf = requestAnimationFrame(tick); } };
  useEffect(() => { const el = box.current!, ro = new ResizeObserver(() => setH(el.querySelector('svg')!.getBoundingClientRect().height || 150)); ro.observe(el); return () => { ro.disconnect(); cancelAnimationFrame(at.raf); }; }, []);
  useEffect(() => { hook((push) => { if (still) return; at.va += push; wake(); }); return () => hook(null); });
  useEffect(() => { if (at.id < 0) { at.v = v; wake(); } }, [v, still]); useEffect(put, [h, v, held]);
  const set = (n: number, done: boolean) => { const x = Math.round(clamp(n) * 100) / 100, k = Math.abs(x - 0.5) < 0.025 ? 0.5 : x; if (k !== at.v || done) { at.v = k; if (done) onDone(k); else onInput(k); } if (still) { at.shown = k; put(); } };
  const down = (e: PointerEvent) => { if (at.id >= 0 || (e.pointerType === 'mouse' && e.button)) return; box.current!.setPointerCapture(e.pointerId); at.id = e.pointerId; at.y = e.clientY; at.x = at.px = e.clientX; at.pt = e.timeStamp; at.from = at.v; at.moved = false; at.va = 0; setHeld(true); wake(); };
  const move = (e: PointerEvent) => { if (e.pointerId !== at.id) return; const dy = e.clientY - at.y, dx = e.clientX - at.x; if (!at.moved && Math.hypot(dx, dy) < 3) return; at.moved = true; if (!still) { const a = Math.max(-0.42, Math.min(0.42, Math.atan2(dx, Y(at.v) - TOP + 30))), dt = Math.max(8, e.timeStamp - at.pt); at.va = at.va * 0.6 + Math.max(-7, Math.min(7, ((a - at.a) / dt) * 1000)) * 0.4; at.a = a; at.pt = e.timeStamp; } set(at.from + dy / travel, false); };
  const up = (e: PointerEvent) => { if (e.pointerId !== at.id) return; at.id = -1; setHeld(false); const by = at.v - at.from; if (e.type === 'pointercancel') { at.v = at.from; onInput(at.from); } else if (at.moved) { set(at.v, true); if (!still) { at.va += by * 1.2; onNudge(by * 3 + at.va * 0.5); } } wake(); };
  const key = (e: KeyboardEvent) => { const s = e.shiftKey ? 0.1 : 0.05, to = { ArrowDown: at.v + s, ArrowRight: at.v + s, ArrowUp: at.v - s, ArrowLeft: at.v - s, PageDown: at.v + 0.2, PageUp: at.v - 0.2, End: 1, Home: 0, Backspace: 0.5, Delete: 0.5 }[e.key]; if (to === undefined) return; e.preventDefault(); e.stopPropagation(); const x = clamp(to); at.keyed = true; if (Math.abs(x - at.v) > 1e-6) { at.v = Math.round(x * 100) / 100; onInput(at.v); } wake(); };
  const settle = () => { if (at.keyed) { at.keyed = false; onDone(at.v); } }, word = v < 0.42 ? def.lo : v > 0.58 ? def.hi : '原本的樣子';
  return <div class={`bob${held ? ' held' : ''}`} ref={box} role="slider" tabIndex={0} aria-label={def.name} aria-orientation="vertical" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v * 100)} aria-valuetext={`${word} ${Math.round(v * 100)}`} aria-description={def.how} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up} onDblClick={() => { at.v = 0.5; onDone(0.5); wake(); }} onKeyDown={key} onKeyUp={settle} onBlur={settle} onDragStart={(e) => e.preventDefault()}>
    <span class="bob-lo">{def.lo}</span>
    <svg viewBox={`-5 0 10 ${h}`} preserveAspectRatio="xMidYMin meet" aria-hidden="true">
      <path d={`M-400 4.6C-200 4-20 5.2 400 4.4V13.4C200 14.2 20 12.8-400 13.6Z`} fill={WOOD} {...line} />
      <path d={`M-28 ${Y(0.5)}h6M22 ${Y(0.5) + 0.4}h6`} {...thin} stroke="#8f877c" stroke-width="1.6" />
      {now !== undefined && <path d={`M-28.6 ${Y(clamp(now)) - 3.6}l6.6 3.4-6.4 3.8z`} fill="#5e5850" />}
      <path ref={cord} class="bob-cord" /><g ref={swing}>{SHAPE[def.id](v)}</g>
      <path d="M-2.6 3.6C-3.2 7-3 11-2.2 14.4M2.4 3.4C3 7 2.8 11 2.4 14.4M-.2 3.8C-.8 7-.4 11 0 14.6" {...thin} />
    </svg>
    <span class="bob-hi">{def.hi}</span>
  </div>;
}
