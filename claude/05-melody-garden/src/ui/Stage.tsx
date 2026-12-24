/** The trellis: wires are pitches, posts are bars, and the vine on it is the melody itself — also the thing you pull with your hand. */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { curveAt } from '@core/domain/music';
import { Icon } from '@core/ui/icons';
import { coreAt, rungs, spanAt } from '../music/harmony';
import { BAR, BEAT, barsIn, clamp, end, nameOf, rangeOf, type Leaf, type Phrase } from '../music/model';
import { diff } from '../music/locks';
import { groundOf } from '../music/worlds';
import { drawInto, penNotes, snapPitch, snapTime, type Dot, type PenRules } from '../music/pen';
import { remove, reshape } from '../music/transform';
import { now, store, useStore, type View } from '../app/store';
import { drawVine, flower, hash } from './plant';

const RULER = 26, SOIL = 22, LEFT = 46, RIGHT = 18;
type Drag = { kind: 'move' | 'end'; id: string; from: Phrase; x: number; y: number; moved: boolean; last: number } | { kind: 'draw'; from: Phrase; dots: Dot[]; last: number };

export function Stage(props: { view: View; compact?: boolean }) {
  const s = useStore(), { view: v } = props, look = s.settings.look;
  const box = useRef<HTMLDivElement>(null), scroll = useRef<HTMLDivElement>(null), head = useRef<SVGGElement>(null), svg = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ w: 900, h: 360 });
  const [pick, setPick] = useState<string | null>(null);
  const [before, setBefore] = useState<{ p: Phrase; on: boolean } | null>(null);
  const drag = useRef<Drag | null>(null);
  const win = useRef<{ key: string; lo: number; hi: number }>({ key: '', lo: 55, hi: 79 });
  useLayoutEffect(() => { const el = box.current!; const f = () => setSize({ w: el.clientWidth, h: el.clientHeight }); f(); const o = new ResizeObserver(f); o.observe(el); return () => o.disconnect(); }, []);
  useEffect(() => { setPick(null); setBefore(null); }, [v.key]);
  // arriving here, the keyboard is already on the plant: Space plays, arrows walk the notes
  useEffect(() => { const a = document.activeElement; if (!a || a === document.body || a.matches('.vg-brand')) svg.current?.focus({ preventScroll: true }); }, []);

  const p = before?.on ? before.p : v.phrase, bars = barsIn(p.len), ground = groundOf(v.world);
  // the window of pitches follows the melody but never jumps under a moving hand
  const all = [...p.notes, ...(v.base?.notes ?? [])], only = v.only;
  const [rl, rh] = only && !all.length ? [Math.min(...only.filter((x) => x > 52)), Math.max(...only.filter((x) => x < 80))] : rangeOf(all);
  if (win.current.key !== v.key || (!drag.current && (rl < win.current.lo + 1 || rh > win.current.hi - 1))) {
    const mid = (rl + rh) / 2, half = Math.max(8, (rh - rl) / 2 + 3.5);
    win.current = { key: v.key, lo: Math.floor(mid - half), hi: Math.ceil(mid + half) };
  }
  const { lo, hi } = win.current;
  const narrow = size.w < 620, W = Math.max(size.w, LEFT + RIGHT + bars * (narrow ? 158 : bars > 8 ? 128 : 150)), H = size.h;
  const top = RULER + 12, row = (H - top - SOIL - 14) / (hi - lo);
  const x = (t: number) => LEFT + (t / (bars * BAR)) * (W - LEFT - RIGHT), y = (q: number) => H - SOIL - 14 - (q - lo) * row;
  const tOf = (px: number) => ((px - LEFT) / (W - LEFT - RIGHT)) * bars * BAR, pOf = (py: number) => lo + (H - SOIL - 14 - py) / row;

  const art = useMemo(() => drawVine(p, { x, y, row }, H - SOIL + 4, 20), [p, W, H, lo, hi]);
  const d = useMemo(() => (v.base ? diff(v.base, p) : null), [v.base, p]);
  const ghosts = useMemo(() => {
    if (!v.base || !d) return [];
    const gone = new Set(d.gone.map((n) => n.id));
    return drawVine({ len: v.base.len, notes: v.base.notes.filter((n) => gone.has(n.id) || d.moved.has(n.id) || d.timed.has(n.id)) }, { x, y, row }, H, 0).leaves;
  }, [v.base, d, W, H, lo, hi]);
  const wires = useMemo(() => <Wires bars={bars} x={x} y={y} lo={lo} hi={hi} H={H} world={v.world} only={only} />, [bars, W, H, lo, hi, v.world, only?.join()]);

  // the playhead and the leaves it passes: straight from the audio clock
  useEffect(() => {
    let id = 0, lit: string[] = [];
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const f = () => {
      id = requestAnimationFrame(f);
      const el = head.current; if (!el) return;
      const t = now(), on = store.playing;
      el.style.opacity = on || t > 0 ? '1' : '0';
      el.setAttribute('transform', `translate(${x(Math.min(t, bars * BAR))} 0)`);
      const cur = on ? p.notes.filter((n) => n.s <= t && end(n) > t && !(v.hide && n.s >= v.hide.a && n.s < v.hide.b)).map((n) => n.id) : [];
      if (cur.join() !== lit.join()) { for (const g of svg.current?.querySelectorAll<SVGGElement>('[data-n]') ?? []) g.classList.toggle('is-lit', cur.includes(g.dataset.n!)); lit = cur; }
      const sc = scroll.current;
      if (on && sc && sc.scrollWidth > sc.clientWidth + 4 && !drag.current) { const px = x(t); if (px < sc.scrollLeft + 30 || px > sc.scrollLeft + sc.clientWidth * 0.82) { const to = Math.max(0, px - sc.clientWidth * 0.2); if (still) sc.scrollLeft = to; else sc.scrollLeft += (to - sc.scrollLeft) * 0.14; } }
    };
    id = requestAnimationFrame(f);
    return () => cancelAnimationFrame(id);
  }, [p, W, bars, v.hide]);
  // growing melodies open at the new part
  useEffect(() => { const sc = scroll.current; if (sc && v.cue) sc.scrollLeft = Math.max(0, x(v.cue) - 40); }, [v.key, W]);

  const rules = (): PenRules => ({ ground, grid: s.settings.grid, magnet: s.settings.magnet, only, a: v.edit!.a, b: v.edit!.b });
  const inZone = (n: Leaf) => !!v.edit && n.s >= v.edit.a && n.s < v.edit.b;
  const hit = (px: number, py: number, touch: boolean): { n: Leaf; edge: boolean } | null => {
    let best: { n: Leaf; edge: boolean; k: number } | null = null;
    for (const n of p.notes) {
      if (!inZone(n)) continue;
      const a = x(n.s), b = x(end(n)), pad = touch ? 12 : 6;
      if (px < a - pad || px > b + (n.id === pick ? 24 : pad)) continue;
      const q = y(n.p + curveAt(n.c, clamp(tOf(px) - n.s, 0, n.d))), dy = Math.abs(py - q);
      if (dy > Math.max(touch ? 24 : 15, row * 1.3)) continue;
      const edge = px > (n.id === pick ? b - 4 : b - Math.min(12, (b - a) * 0.3)), k = dy + (px < a ? a - px : px > b ? px - b : 0) - (n.id === pick ? 8 : 0);
      if (!best || k < best.k) best = { n, edge, k };
    }
    return best;
  };
  const local = (e: PointerEvent) => { const r = svg.current!.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] as const; };
  const down = (e: PointerEvent) => {
    if (e.button > 0 || drag.current) return;
    const [px, py] = local(e);
    if (py < RULER) { startRuler(e); return; }
    if (!v.edit || before?.on || look === 'blind') { store.toggle(); return; }
    e.preventDefault();
    svg.current!.setPointerCapture(e.pointerId);
    const h = hit(px, py, e.pointerType !== 'mouse');
    if (h) { setPick(h.n.id); drag.current = { kind: h.edge ? 'end' : 'move', id: h.n.id, from: v.phrase, x: px, y: py, moved: false, last: h.n.p }; void store.ping(h.n.p + curveAt(h.n.c, 0), v.lead, 300, h.n.v); return; }
    const t = tOf(px);
    if (t < v.edit.a - BEAT / 2 || t > v.edit.b + BEAT / 2) { setPick(null); return; }
    setPick(null);
    drag.current = { kind: 'draw', from: v.phrase, dots: [{ t: clamp(t, v.edit.a, v.edit.b - 1), p: pOf(py) }], last: NaN };
    pen();
  };
  const pen = () => { const g = drag.current; if (g?.kind !== 'draw') return; const ns = penNotes(g.dots, rules()); store.feel(drawInto(g.from, ns)); const z = ns[ns.length - 1]; if (z && z.p !== g.last) { g.last = z.p; void store.ping(z.p, v.lead, 260); } };
  const move = (e: PointerEvent) => {
    const g = drag.current; if (!g) return;
    const [px, py] = local(e);
    if (g.kind === 'draw') { g.dots.push({ t: clamp(tOf(px), v.edit!.a, v.edit!.b - 1), p: clamp(pOf(py), 0, 127) }); pen(); return; }
    if (!g.moved && Math.hypot(px - g.x, py - g.y) < 5) return;
    g.moved = true;
    const o = g.from.notes.find((n) => n.id === g.id)!, r = rules();
    if (g.kind === 'end') { const e1 = clamp(snapTime(end(o) + tOf(px) - tOf(g.x), r.grid, true), o.s + 60, v.edit!.b); store.feel(reshape(g.from, g.id, { d: e1 - o.s - (r.grid && e1 % r.grid === 0 ? 24 : 0) })); return; }
    // mostly sideways = time, mostly up and down = pitch; a clear diagonal is both
    const dx = px - g.x, dy = py - g.y, sideways = Math.abs(dx) > Math.abs(dy) * 0.6, upright = Math.abs(dy) > row * 0.6;
    const q = upright ? snapPitch(o.p - dy / row, o.s, r) : o.p, st = sideways && Math.abs(dx) > 8 ? clamp(r.grid ? o.s + Math.round((tOf(px) - tOf(g.x)) / r.grid) * r.grid : Math.round(o.s + tOf(px) - tOf(g.x)), v.edit!.a, Math.max(v.edit!.a, v.edit!.b - o.d)) : o.s;
    store.feel(reshape(g.from, g.id, { p: q, s: st }));
    if (q !== g.last) { g.last = q; void store.ping(q, v.lead, 300, o.v); }
  };
  const up = () => {
    const g = drag.current; drag.current = null; if (!g) return;
    const out = store.live;
    if (g.kind === 'draw') { if (out) { store.hand(out, '畫了一段'); if (g.dots.length < 4) { const old = new Set(g.from.notes.map((n) => n.id)); setPick(out.notes.find((n) => !old.has(n.id))?.id ?? null); } } return; }
    if (g.moved && out && JSON.stringify(out) !== JSON.stringify(g.from)) { setBefore({ p: g.from, on: false }); store.hand(out, g.kind === 'end' ? '改了長短' : '移動了一個音'); } else if (store.live) { store.live = null; store.emit(); }
  };
  const startRuler = (e: PointerEvent) => {
    const sc = scroll.current!, x0 = e.clientX, s0 = sc.scrollLeft, [px] = local(e); let moved = false;
    const mv = (q: PointerEvent) => { if (Math.abs(q.clientX - x0) > 6) moved = true; if (moved) sc.scrollLeft = s0 - (q.clientX - x0); };
    const done = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', done); window.removeEventListener('pointercancel', done); if (!moved) { const t = clamp(Math.round(tOf(px) / BEAT) * BEAT, 0, bars * BAR - 1); store.cursor = t; if (store.playing) void store.play(t); else store.emit(); } };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', done); window.addEventListener('pointercancel', done);
  };

  const sel = pick ? p.notes.find((n) => n.id === pick) : null;
  const act = (to: Parameters<typeof reshape>[2], what: string) => { if (!sel) return; setBefore({ p: v.phrase, on: false }); const q = reshape(v.phrase, sel.id, to); store.hand(q, what); const m = q.notes.find((n) => n.id === sel.id); if (m) void store.ping(m.p, v.lead, Math.min(900, m.d), m.v); };
  const rung = (k: number) => { if (!sel) return sel; const r = rules(); if (only) { const l = [...only].sort((a, b) => a - b), i = l.findIndex((q) => q === sel.p); return l[clamp(i + k, 0, l.length - 1)]; } if (!r.magnet || ground.free) return sel.p + k; const l = rungs(ground, sel.s, sel.p - 14, sel.p + 14); return k > 0 ? l.find((q) => q > sel.p + 0.01) : [...l].reverse().find((q) => q < sel.p - 0.01); };
  const g2 = s.settings.grid || 240;
  const key = (e: KeyboardEvent) => {
    if (!v.edit || before?.on) return;
    const ns = p.notes.filter(inZone), i = ns.findIndex((n) => n.id === pick);
    const go = (k: number) => { const n = ns[clamp(i < 0 ? 0 : i + k, 0, ns.length - 1)]; if (n) { setPick(n.id); void store.ping(n.p, v.lead); } };
    if (e.key === 'ArrowRight' && !e.shiftKey && !e.altKey) go(1); else if (e.key === 'ArrowLeft' && !e.shiftKey && !e.altKey) go(-1);
    else if (!sel) return;
    else if (e.key === 'ArrowUp') act({ p: rung(1) as number }, '高一點'); else if (e.key === 'ArrowDown') act({ p: rung(-1) as number }, '低一點');
    else if (e.key === 'ArrowRight' && e.shiftKey) act({ d: Math.min(v.edit.b - sel.s, sel.d + g2) }, '長一點'); else if (e.key === 'ArrowLeft' && e.shiftKey) act({ d: Math.max(60, sel.d - g2) }, '短一點');
    else if (e.key === 'ArrowRight') act({ s: Math.min(v.edit.b - sel.d, sel.s + g2) }, '晚一點'); else if (e.key === 'ArrowLeft') act({ s: Math.max(v.edit.a, sel.s - g2) }, '早一點');
    else if (e.key === 'Delete' || e.key === 'Backspace') { store.hand(remove(v.phrase, new Set([sel.id])), '拿掉一個音'); setPick(null); } else return;
    e.preventDefault(); e.stopPropagation();
  };
  const tied = new Set(s.locks.keep ?? []);
  const zone = v.edit && (v.edit.a > 0 || v.edit.b < p.len) ? v.edit : null;
  const hand = !!v.edit && look !== 'blind';

  return (
    <div class={`vg-stage look-${look}${v.base ? ' has-base' : ''}`} ref={box}>
      <div class="vg-scroll" ref={scroll}>
        <svg ref={svg} width={W} height={H} class={`vg-svg${hand ? ' is-hand' : ''}`} {...{ tabindex: 0 }} role="application" aria-label={`旋律，${p.notes.length} 個音，${bars} 小節`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={key}>
          {wires}
          {zone && <rect class="vg-zone" x={x(zone.a)} y={RULER} width={x(zone.b) - x(zone.a)} height={H - RULER - SOIL} />}
          {look !== 'blind' && ghosts.map((l) => <path d={l.body} class="v-ghost" />)}
          {look === 'plant' && (
            <g>
              <path d={art.stem} class="v-stem" stroke-width={clamp(row * 0.42, 2.4, 5)} />
              {art.twigs.map((q) => <path d={q} class="v-stem" stroke-width="2" />)}
              {art.tendrils.map((q) => <path d={q} class="v-tendril" stroke-width="1.7" />)}
              {art.leaves.map((l) => {
                const cls = `v-leaf${l.root ? ' is-root' : ''}${l.id === pick ? ' is-pick' : ''}${d && !d.kept.has(l.id) ? ' is-new' : ''}${v.theirs?.some((q) => l.t >= q.a && l.t < q.b) ? ' is-theirs' : ''}${d?.kept.has(l.id) && d.touched.has(l.id) ? ' is-touch' : ''}`;
                return (
                  <g class={cls} data-n={l.id} key={l.id} style={{ transformOrigin: `${l.x}px ${l.y}px` }}>
                    <path d={l.body} class="v-under" transform="translate(2.6 2.8)" />
                    <path d={l.body} class="v-body" />
                    <path d={l.shade} class="v-shade" />
                    <path d={l.rib} class="v-rib" />
                    {l.veins && <path d={l.veins} class="v-rib v-vein" />}
                    {l.flower && <path d={flower(l.x + 1, l.y - 3, clamp(row * 0.95, 7, 13), hash(Math.round(l.x), l.y))} class="v-flower" />}
                    {tied.has(l.id) && <path d={`M${l.x + 6} ${l.y - l.w * 0.62}c5 ${l.w * 0.4} 5 ${l.w * 0.8} 0 ${l.w * 1.24}M${l.x + 10} ${l.y - l.w * 0.62}c5 ${l.w * 0.4} 5 ${l.w * 0.8} 0 ${l.w * 1.24}`} class="v-twine" />}
                  </g>
                );
              })}
            </g>
          )}
          {look === 'notes' && p.notes.map((n) => <NoteBar n={n} x={x} y={y} row={row} pick={n.id === pick} fresh={!!d && !d.kept.has(n.id)} />)}
          {look === 'blind' && <path class="vg-fog" d={fog(W, H)} />}
          {sel && hand && (() => { const ex = x(end(sel)), ey = y(sel.p + curveAt(sel.c, sel.d)); return <g class="vg-grip"><circle cx={ex + 9} cy={ey} r="8" /><path d={`M${ex + 6.5} ${ey - 3}v6M${ex + 11.5} ${ey - 3}v6`} /></g>; })()}
          <g ref={head} class="vg-head"><path d={`M0 ${RULER - 6}V${H - SOIL + 4}`} /><path d={`M-6 ${RULER - 15}h12l-1.5 7L0 ${RULER - 2}l-4.5 -6z`} class="vg-head-tip" /></g>
        </svg>
      </div>
      {hand && sel && (
        <div class="vg-selbar" role="toolbar" aria-label="改這個音">
          <B icon="up" label="高一點" go={() => act({ p: rung(1) as number }, '高一點')} /><B icon="down" label="低一點" go={() => act({ p: rung(-1) as number }, '低一點')} />
          <B icon="stretch" label="長一點" go={() => act({ d: Math.min(v.edit!.b - sel.s, sel.d + g2) }, '長一點')} /><B icon="squeeze" label="短一點" go={() => act({ d: Math.max(60, sel.d - g2) }, '短一點')} />
          <B icon="louder" label="重一點" go={() => act({ v: Math.min(1, sel.v + 0.12) }, '重一點')} /><B icon="soften" label="輕一點" go={() => act({ v: Math.max(0.15, sel.v - 0.12) }, '輕一點')} />
          {store.g.mode !== 'gym' && <B icon="pin" label={tied.has(sel.id) ? '鬆開' : '綁住'} on={tied.has(sel.id)} go={() => store.tie(sel.id)} />}
          <B icon="trash" label="拿掉" go={() => { setBefore({ p: v.phrase, on: false }); store.hand(remove(v.phrase, new Set([sel.id])), '拿掉一個音'); setPick(null); }} />
          {before && <B icon="ear" label={before.on ? '改後' : '改前'} on={before.on} go={() => { const on = !before.on; setBefore({ ...before, on }); store.live = on ? before.p : null; store.emit(); void store.play(Math.max(0, Math.floor(sel.s / BAR) * BAR)); }} />}
        </div>
      )}
      {before?.on && !sel && <div class="vg-selbar"><B icon="ear" label="改後" on go={() => { setBefore({ ...before, on: false }); store.live = null; store.emit(); }} /></div>}
    </div>
  );
}
const B = (q: { icon: string; label: string; go: () => void; on?: boolean }) => <button type="button" class={`vg-act${q.on ? ' is-on' : ''}`} onClick={q.go} aria-pressed={q.on}><Icon name={q.icon} size={20} /><span>{q.label}</span></button>;

function NoteBar({ n, x, y, row, pick, fresh }: { n: Leaf; x: (t: number) => number; y: (p: number) => number; row: number; pick: boolean; fresh: boolean }) {
  const a = x(n.s), w = Math.max(4, x(end(n)) - a), h = clamp(row * 0.9, 5, 14);
  return <g class={`v-note${pick ? ' is-pick' : ''}${fresh ? ' is-new' : ''}`} data-n={n.id}>{n.c?.length ? <path d={`M${Array.from({ length: 17 }, (_, i) => `${(a + (w * i) / 16).toFixed(1)} ${y(n.p + curveAt(n.c, (n.d * i) / 16)).toFixed(1)}`).join('L')}`} class="v-slide" stroke-width={h} /> : <rect x={a} y={y(n.p) - h / 2} width={w} height={h} rx="2" style={{ opacity: 0.45 + n.v * 0.55 }} />}<text x={a} y={y(n.p) - h / 2 - 4}>{nameOf(n.p)}</text></g>;
}

/** Wires where a voice can stand: strong where the chord is, thin for the scale, broken where we only guess, none where nothing is known. */
function Wires(q: { bars: number; x: (t: number) => number; y: (p: number) => number; lo: number; hi: number; H: number; world: View['world']; only?: number[] }) {
  const g = groundOf(q.world), out = [], posts = [], base = q.H - SOIL;
  for (let b = 0; b < q.bars; b++) {
    const a = q.x(b * BAR), z = q.x((b + 1) * BAR), t = b * BAR, core = coreAt(g, t), sp = spanAt(g, t);
    if (!g.free || q.only) for (const p of q.only ? q.only.filter((k) => k >= q.lo && k <= q.hi) : rungs(g, t, q.lo, q.hi)) {
      const strong = q.only ? true : core.includes(((p % 12) + 12) % 12), sag = 1.6 + hash(b, p) * 1.8, yy = q.y(p);
      out.push(<path d={`M${a.toFixed(1)} ${yy.toFixed(1)}Q${((a + z) / 2).toFixed(1)} ${(yy + sag).toFixed(1)} ${z.toFixed(1)} ${yy.toFixed(1)}`} class={`vg-wire${strong ? ' is-core' : ''}${sp && sp.sure !== 'known' ? ' is-guess' : ''}`} />);
    }
    for (let k = 1; k < 4; k++) posts.push(<path d={`M${q.x(t + k * BEAT).toFixed(1)} ${RULER + 4}V${base}`} class="vg-string" />);
    const j = hash(b, 3) * 1.6;
    posts.push(<path d={`M${a - 2.2} ${RULER + 2 + j}l4.6 ${-j} .6 ${base - RULER + 6} -5.4 0z`} class="vg-post" />, <text x={a + 7} y={RULER - 9} class="vg-bar">{b + 1}</text>);
    if (sp?.label) posts.push(<text x={a + 24} y={RULER - 9} class={`vg-chord${sp.sure !== 'known' ? ' is-guess' : ''}`}>{sp.sure === 'estimated' ? `約 ${sp.label}` : sp.label}</text>);
  }
  const z = q.x(q.bars * BAR);
  posts.push(<path d={`M${z - 2.2} ${RULER + 3}l4.6 -1 .6 ${base - RULER + 5} -5.4 0z`} class="vg-post" />);
  let soil = `M0 ${base + 5}`;
  for (let i = 0; i * 46 < z + 60; i++) soil += `Q${i * 46 + 23} ${(base + 1 + hash(i, 1) * 7).toFixed(1)} ${i * 46 + 46} ${(base + 3 + hash(i, 2) * 5).toFixed(1)}`;
  return <g>{out}{posts}<path d={`${soil}V${q.H}H0Z`} class="vg-soil" /></g>;
}
function fog(w: number, h: number) { let d = `M0 ${RULER + 6}`; for (let i = 0; i * 60 < w + 60; i++) d += `q30 ${hash(i, 4) * 10 - 5} 60 0`; return `${d}V${h}H0Z`; }
