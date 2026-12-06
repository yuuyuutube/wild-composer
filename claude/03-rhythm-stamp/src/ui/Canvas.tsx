/**
 * RHYTHM CANVAS: one row per sound, time left → right. Every hit is drawn where it really is
 * (off-grid hits stay off-grid; changing the grid moves nothing). The grid only guides NEW hits
 * and moves.
 *
 *   畫筆   tap empty = add · tap a hit = remove · drag a hit = move it
 *   選取   drag empty = marquee · tap = select (Shift adds) · drag selection = move
 *   力度列 drag a stem up / down (a selected stem moves the whole selection)
 *
 * While a candidate is shown, B is drawn: new hits printed, removed ones as faint outlines.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { ROLE_INK, ROLE_SHAPE } from '../model/kits';
import { snapTick } from '../model/pattern';
import { BAR, BEAT, type Hit, type PadVoice } from '../model/types';
import { player } from '../audio/player';
import { rhythm, useRhythm } from '../app/store';
import { Mark, RoleMark } from './glyphs';

const ROW = 30;
const RULER = 24;
const VEL = 56;
const BAR_W = 300;

type Drag =
  | { kind: 'move'; ids: string[]; x0: number; y0: number; anchor: number; moved: boolean; tapRemove: string | null; added: boolean }
  | { kind: 'marquee'; x0: number; y0: number; x1: number; y1: number; add: boolean }
  | { kind: 'vel'; ids: string[]; y0: number; base: Map<string, number>; moved: boolean };

export function Canvas() {
  const s = useRhythm();
  const p = s.pattern;
  const c = s.candidate;
  const shown = c && c.listen === 'B' && c.options[c.index] ? c.options[c.index].pattern : p;
  const shownVoices = (c && c.options[c.index]?.voices) || s.work.voices;
  const rows = rowsFor(s.rows, shown, shownVoices);
  const scroller = useRef<HTMLDivElement>(null);
  const [avail, setAvail] = useState(0);
  useEffect(() => {
    const el = scroller.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setAvail(el.clientWidth));
    ro.observe(el);
    setAvail(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  // bars fill the space when there is room; zoom only ever widens them
  const barsN = Math.max(1, p.lengthTicks / BAR);
  const pxPerTick = (Math.max(BAR_W, avail > 0 ? Math.floor((avail - 4) / barsN) : 0) * s.zoom) / BAR;
  const W = Math.max(1, Math.round(p.lengthTicks * pxPerTick));
  const gridH = rows.length * ROW;
  const H = RULER + gridH + VEL + 6;
  const svg = useRef<SVGSVGElement>(null);
  const head = useRef<SVGLineElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [dx, setDx] = useState({ dt: 0, dr: 0, dv: 0 });
  const rowIndex = new Map(rows.map((v, i) => [v.id, i]));
  const sel = s.sel;
  const g = s.gridTicks;

  // playhead (no re-render): position from the audio clock
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const n = player.now();
      const el = head.current;
      if (el) {
        if (n && !n.inCountIn) {
          const x = ((((n.cycle % p.lengthTicks) + p.lengthTicks) % p.lengthTicks) * pxPerTick).toFixed(1);
          el.setAttribute('x1', x); el.setAttribute('x2', x); el.style.opacity = '1';
        } else el.style.opacity = '0';
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [p.lengthTicks, pxPerTick]);

  const pt = (e: PointerEvent) => {
    const r = svg.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const tickAt = (x: number) => Math.max(0, Math.min(p.lengthTicks - 1, x / pxPerTick));
  const rowAt = (y: number) => Math.floor((y - RULER) / ROW);
  const radius = (h: Hit) => 4 + h.velocity * 6;
  const hitAt = (x: number, y: number): Hit | null => {
    let best: Hit | null = null;
    let bd = Infinity;
    for (const h of p.hits) {
      const ri = rowIndex.get(h.voiceId);
      if (ri === undefined) continue;
      const hx = h.tick * pxPerTick, hy = RULER + ri * ROW + ROW / 2;
      const d = Math.hypot(hx - x, hy - y);
      if (d <= radius(h) + 5 && d < bd) { bd = d; best = h; }
    }
    return best;
  };
  const stemAt = (x: number): Hit | null => {
    let best: Hit | null = null;
    let bd = 7;
    const pool = sel.size ? p.hits.filter((h) => sel.has(h.id)) : p.hits;
    for (const h of pool) { const d = Math.abs(h.tick * pxPerTick - x); if (d < bd) { bd = d; best = h; } }
    return best;
  };

  const onDown = (e: PointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (c) { s.cancelCandidate(); }
    const { x, y } = pt(e);
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    if (y < RULER) { s.seekBar(Math.floor(tickAt(x) / BAR)); return; }
    if (y > RULER + gridH) {
      const h = stemAt(x);
      if (!h) return;
      const ids = sel.has(h.id) ? [...sel] : [h.id];
      setDrag({ kind: 'vel', ids, y0: y, base: new Map(p.hits.filter((x2) => ids.includes(x2.id)).map((x2) => [x2.id, x2.velocity])), moved: false });
      return;
    }
    const ri = rowAt(y);
    const hit = hitAt(x, y);
    if (s.tool === 'draw') {
      if (hit) {
        const ids = sel.has(hit.id) ? [...sel] : [hit.id];
        setDrag({ kind: 'move', ids, x0: x, y0: y, anchor: hit.tick, moved: false, tapRemove: sel.has(hit.id) ? null : hit.id, added: false });
      } else if (rows[ri]) {
        const before = new Set(p.hits.map((h) => h.id));
        s.addHitAt(rows[ri].id, tickAt(x));
        const added = rhythm.pattern.hits.find((h) => !before.has(h.id));
        if (added) setDrag({ kind: 'move', ids: [added.id], x0: x, y0: y, anchor: added.tick, moved: false, tapRemove: null, added: true });
      }
      return;
    }
    if (hit) {
      if (e.shiftKey) { s.select([hit.id], true); return; }
      if (!sel.has(hit.id)) s.select([hit.id]);
      const ids = sel.has(hit.id) ? [...rhythm.sel] : [hit.id];
      setDrag({ kind: 'move', ids, x0: x, y0: y, anchor: hit.tick, moved: false, tapRemove: null, added: false });
    } else setDrag({ kind: 'marquee', x0: x, y0: y, x1: x, y1: y, add: e.shiftKey });
  };

  const onMove = (e: PointerEvent) => {
    if (!drag) return;
    const { x, y } = pt(e);
    if (drag.kind === 'marquee') { setDrag({ ...drag, x1: x, y1: y }); return; }
    if (drag.kind === 'vel') {
      const dv = (drag.y0 - y) / VEL;
      if (Math.abs(drag.y0 - y) > 2) drag.moved = true;
      setDx({ dt: 0, dr: 0, dv });
      return;
    }
    if (Math.hypot(x - drag.x0, y - drag.y0) > 4) drag.moved = true;
    if (!drag.moved) return;
    const raw = drag.anchor + (x - drag.x0) / pxPerTick;
    const target = g ? snapTick(raw, g) : Math.round(raw);
    setDx({ dt: target - drag.anchor, dr: Math.round((y - drag.y0) / ROW), dv: 0 });
  };

  const onUp = () => {
    const d = drag;
    setDrag(null);
    const delta = dx;
    setDx({ dt: 0, dr: 0, dv: 0 });
    if (!d) return;
    if (d.kind === 'marquee') {
      const [xa, xb] = [Math.min(d.x0, d.x1), Math.max(d.x0, d.x1)];
      const [ya, yb] = [Math.min(d.y0, d.y1), Math.max(d.y0, d.y1)];
      if (xb - xa < 3 && yb - ya < 3) { if (!d.add) s.clearSel(); return; }
      const ids = p.hits.filter((h) => { const ri = rowIndex.get(h.voiceId); if (ri === undefined) return false; const hx = h.tick * pxPerTick, hy = RULER + ri * ROW + ROW / 2; return hx >= xa && hx <= xb && hy >= ya && hy <= yb; }).map((h) => h.id);
      s.select(ids, d.add);
      return;
    }
    if (d.kind === 'vel') {
      if (!d.moved) return;
      const next = { ...s.pattern, hits: s.pattern.hits.map((h) => (d.base.has(h.id) ? { ...h, velocity: clamp(d.base.get(h.id)! + delta.dv) } : h)) };
      s.setPattern(next, '力度');
      return;
    }
    if (!d.moved) {
      if (d.tapRemove) s.removeHitIds([d.tapRemove], '刪掉一下');
      return;
    }
    if (delta.dt || delta.dr) s.moveSel(delta.dt, delta.dr, d.ids);
  };

  const dragIds = drag && drag.kind !== 'marquee' ? new Set(drag.ids) : null;
  const baseIds = new Set(p.hits.map((h) => h.id));
  const shownIds = new Set(shown.hits.map((h) => h.id));
  const bars = p.lengthTicks / BAR;

  return (
    <div class="canvas-wrap">
      <div class="canvas-labels" style={{ paddingTop: `${RULER}px` }}>
        {rows.map((v) => (
          <div class={`rs-row-label${v.mute ? ' is-muted' : ''}${s.recReplace === v.id ? ' is-rerec' : ''}`} style={{ height: `${ROW}px` }} title={v.name}>
            <RoleMark role={v.role} size={16} /><span>{v.name}</span>
          </div>
        ))}
        <div class="rs-row-label row-vel" style={{ height: `${VEL}px` }}><span>力度</span></div>
      </div>
      <div class="rs-canvas-scroll" ref={scroller}>
        <svg ref={svg} class={`rcanvas tool-${s.tool}`} width={W} height={H} viewBox={`0 0 ${W} ${H}`}
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => { setDrag(null); setDx({ dt: 0, dr: 0, dv: 0 }); }}
          role="application" aria-label="節奏畫布" data-canvas>
          {/* rows */}
          {rows.map((_v, i) => <rect x={0} y={RULER + i * ROW} width={W} height={ROW} class={i % 2 ? 'row-b' : 'row-a'} />)}
          {/* cursor bar (where stamps / paste land) */}
          <rect x={s.cursorBar * BAR * pxPerTick} y={0} width={BAR * pxPerTick} height={RULER - 2} class="cursor-bar" />
          {/* grid */}
          {g > 0 && Array.from({ length: Math.floor(p.lengthTicks / g) }, (_, k) => k * g).filter((t) => t % BEAT !== 0).map((t) => <line x1={t * pxPerTick} x2={t * pxPerTick} y1={RULER} y2={RULER + gridH} class="grid-sub" />)}
          {Array.from({ length: p.lengthTicks / BEAT }, (_, k) => k * BEAT).map((t) => <line x1={t * pxPerTick} x2={t * pxPerTick} y1={RULER - 6} y2={RULER + gridH} class={t % BAR === 0 ? 'grid-bar' : 'grid-beat'} />)}
          <line x1={W - 0.5} x2={W - 0.5} y1={0} y2={RULER + gridH} class="grid-bar" />
          {Array.from({ length: bars }, (_, b) => <text x={b * BAR * pxPerTick + 6} y={16} class={`bar-num${b === s.cursorBar ? ' is-cursor' : ''}`}>{b + 1}</text>)}
          {/* removed by the candidate (faint) */}
          {c && c.listen === 'B' && p.hits.filter((h) => !shownIds.has(h.id)).map((h) => {
            const v = s.work.voices.find((x) => x.id === h.voiceId);
            const ri = rowIndex.get(h.voiceId);
            if (!v || ri === undefined) return null;
            return <Mark shape={ROLE_SHAPE[v.role]} x={h.tick * pxPerTick} y={RULER + ri * ROW + ROW / 2} r={radius(h)} fill={ROLE_INK[v.role]} dashed opacity={0.45} />;
          })}
          {/* hits */}
          {shown.hits.map((h) => {
            const v = shownVoices.find((x) => x.id === h.voiceId);
            const ri0 = rowIndex.get(h.voiceId);
            if (!v || ri0 === undefined) return null;
            const moving = dragIds?.has(h.id) && drag?.kind === 'move';
            const t = moving ? Math.max(0, Math.min(p.lengthTicks - 1, h.tick + dx.dt)) : h.tick;
            const ri = moving ? Math.max(0, Math.min(rows.length - 1, ri0 + dx.dr)) : ri0;
            const vel = dragIds?.has(h.id) && drag?.kind === 'vel' ? clamp(h.velocity + dx.dv) : h.velocity;
            const x = t * pxPerTick, y = RULER + ri * ROW + ROW / 2;
            const isNew = !!c && !baseIds.has(h.id);
            const changed = !!c && !isNew && p.hits.some((b) => b.id === h.id && (b.tick !== h.tick || b.velocity !== h.velocity || !!b.muted !== !!h.muted));
            return (
              <g class={`hit${sel.has(h.id) && !c ? ' is-sel' : ''}${isNew ? ' is-new' : ''}${changed ? ' is-changed' : ''}`} data-hit={h.id}>
                {sel.has(h.id) && !c && <circle cx={x} cy={y} r={4 + vel * 6 + 3.5} class="sel-ring" />}
                {isNew && <circle cx={x} cy={y} r={4 + vel * 6 + 3} class="new-ring" />}
                <Mark shape={ROLE_SHAPE[v.role]} x={x} y={y} r={4 + vel * 6} fill={ROLE_INK[v.role]} dashed={h.muted} />
                {h.locked && <rect x={x + 5} y={y - 11} width={5} height={5} rx={1} class="lock-dot" />}
              </g>
            );
          })}
          {/* velocity lane */}
          <line x1={0} x2={W} y1={RULER + gridH + VEL} y2={RULER + gridH + VEL} class="vel-base" />
          {shown.hits.map((h) => {
            const v = shownVoices.find((x) => x.id === h.voiceId);
            if (!v || !rowIndex.has(h.voiceId)) return null;
            const vel = dragIds?.has(h.id) && drag?.kind === 'vel' ? clamp(h.velocity + dx.dv) : h.velocity;
            const t = dragIds?.has(h.id) && drag?.kind === 'move' ? h.tick + dx.dt : h.tick;
            const x = t * pxPerTick, y1 = RULER + gridH + VEL, y0 = y1 - vel * (VEL - 6);
            const faded = sel.size > 0 && !sel.has(h.id);
            return <g class={`vel${faded ? ' is-faded' : ''}`}><line x1={x} x2={x} y1={y1} y2={y0} stroke={ROLE_INK[v.role]} /><circle cx={x} cy={y0} r={2.6} fill={h.muted ? 'none' : ROLE_INK[v.role]} stroke={ROLE_INK[v.role]} /></g>;
          })}
          {drag?.kind === 'marquee' && <rect x={Math.min(drag.x0, drag.x1)} y={Math.min(drag.y0, drag.y1)} width={Math.abs(drag.x1 - drag.x0)} height={Math.abs(drag.y1 - drag.y0)} class="marquee" />}
          <line ref={head} x1={0} x2={0} y1={0} y2={RULER + gridH} class="playhead" style={{ opacity: 0 }} />
        </svg>
      </div>
    </div>
  );
}

const clamp = (v: number) => Math.max(0.05, Math.min(1, Math.round(v * 1000) / 1000));

/** Rows: the chosen rows, plus any voice the shown pattern uses (so no hit is ever hidden). */
function rowsFor(rows: PadVoice[], shown: { hits: Hit[] }, voices: PadVoice[]): PadVoice[] {
  const have = new Set(rows.map((v) => v.id));
  const extra = [...new Set(shown.hits.map((h) => h.voiceId))].filter((id) => !have.has(id)).map((id) => voices.find((v) => v.id === id)).filter((v): v is PadVoice => !!v);
  return [...rows, ...extra];
}
