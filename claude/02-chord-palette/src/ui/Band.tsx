/**
 * The colour band: time runs left to right. Top: the melody you brought (ink),
 * bottom: the harmony as painted strips. Tap a strip to select it, tap an empty
 * spot to select that slot; drag a strip to move it, drag its right edge to
 * change its length (or use the buttons under it).
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { TICKS_PER_BAR } from '@core/domain/types';
import { harmonyOf, refTrackIds, type HarmonyRegion } from '@core/harmony/model';
import { pigment } from '@core/ui/theme';
import { palette, usePalette } from '../app/palette';
import { isLight } from './Library';

const RULER = 22;
const MEL = 70;
const BAND = 92;
const H = RULER + MEL + BAND + 6;
const SNAP = 960;

export function Band() {
  const s = usePalette();
  const wrap = useRef<HTMLDivElement>(null);
  const head = useRef<SVGLineElement>(null);
  const [w, setW] = useState(800);
  const drag = useRef<{ id: string; kind: 'move' | 'size'; x0: number; start: number; dur: number; moved: boolean; pointer: number } | null>(null);
  const [ghost, setGhost] = useState<{ id: string; start: number; dur: number } | null>(null);

  useEffect(() => {
    const el = wrap.current!;
    const ro = new ResizeObserver(() => setW(Math.max(280, el.clientWidth)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // playhead follows the audio clock (no re-render)
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const x = (palette.position() / palette.project.lengthTicks) * w;
      head.current?.setAttribute('x1', String(x));
      head.current?.setAttribute('x2', String(x));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [w]);

  const p = s.project;
  const len = p.lengthTicks;
  const xOf = (t: number) => (t / len) * w;
  const tOf = (x: number) => Math.max(0, Math.min(len - 1, (x / w) * len));
  const shownP = s.candidate && !s.stale ? s.candidate.project : p;
  const regions = harmonyOf(p)?.regions ?? [];
  const candRegions = s.candidate && !s.stale ? (harmonyOf(s.candidate.project)?.regions ?? []).filter((r) => s.candidate!.regionIds.includes(r.id)) : [];

  // melody lane
  const ref = new Set(refTrackIds(p));
  const mel = p.notes.filter((n) => ref.has(n.trackId));
  const lo = mel.length ? Math.min(...mel.map((n) => n.pitch)) - 2 : 55;
  const hi = mel.length ? Math.max(...mel.map((n) => n.pitch)) + 2 : 79;
  const yMel = (pitch: number) => RULER + 6 + (1 - (pitch - lo) / Math.max(6, hi - lo)) * (MEL - 12);
  const trackIdx = new Map(p.tracks.map((t, i) => [t.id, i]));

  const bandY = RULER + MEL;
  const local = (e: PointerEvent) => {
    const r = (e.currentTarget as SVGElement).closest('svg')!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const onDownRegion = (e: PointerEvent, r: HarmonyRegion) => {
    if (e.button > 0) return;
    e.stopPropagation();
    const { x } = local(e);
    const edge = xOf(r.start + r.dur) - x < 12;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    drag.current = { id: r.id, kind: edge ? 'size' : 'move', x0: x, start: r.start, dur: r.dur, moved: false, pointer: e.pointerId };
    if (s.sel !== r.id) s.selectRegion(r.id);
  };
  const onMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const { x } = local(e);
    if (!d.moved && Math.abs(x - d.x0) < 6) return;
    d.moved = true;
    const dt = Math.round(((x - d.x0) / w) * len / SNAP) * SNAP;
    if (d.kind === 'move') setGhost({ id: d.id, start: Math.max(0, Math.min(len - d.dur, d.start + dt)), dur: d.dur });
    else setGhost({ id: d.id, start: d.start, dur: Math.max(SNAP / 4, Math.min(len - d.start, d.dur + dt)) });
  };
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    const g = ghost;
    setGhost(null);
    if (!d || !d.moved || !g) {
      if (d && !d.moved) void s.audition('solo', 'work');
      return;
    }
    if (d.kind === 'move' && g.start !== d.start) { if (!s.moveSelTo(g.start)) s.say('那裡已經有顏色了', 'info'); }
    if (d.kind === 'size' && g.dur !== d.dur) s.resizeSel(g.dur - d.dur);
  };
  const onDownEmpty = (e: PointerEvent) => {
    if (e.button > 0) return;
    const { x, y } = local(e);
    if (y < RULER) { s.seek(tOf(x)); return; }
    s.selectSlotAt(tOf(x));
  };

  const onKey = (e: KeyboardEvent) => {
    const rs = regions;
    const i = rs.findIndex((r) => r.id === s.sel);
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      if (e.altKey && s.selected) { s.moveSel(e.key === 'ArrowRight' ? SNAP : -SNAP); return; }
      const cur = s.target?.start ?? -1;
      // walk bar by bar through regions and empty slots
      const stops = new Set<number>([...rs.map((r) => r.start)]);
      for (let t = 0; t < len; t += TICKS_PER_BAR) stops.add(t);
      const sorted = [...stops].sort((a, b) => a - b);
      const k = sorted.findIndex((t) => t === cur);
      const nk = e.key === 'ArrowRight' ? Math.min(sorted.length - 1, k + 1) : Math.max(0, k <= 0 ? 0 : k - 1);
      const t = sorted[nk] ?? 0;
      const r = rs.find((x) => t >= x.start && t < x.start + x.dur);
      if (r) s.selectRegion(r.id); else s.selectSlotAt(t);
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && i >= 0) { e.preventDefault(); s.deleteSel(); }
    else if (e.key === 'Enter' && s.target) { e.preventDefault(); void s.audition('span', 'work'); }
  };

  const bars = Math.ceil(len / TICKS_PER_BAR);
  const slot = s.slot;
  const label = s.selected ? `${s.selected.swatch.name}，第 ${Math.floor(s.selected.start / TICKS_PER_BAR) + 1} 小節` : slot ? `第 ${Math.floor(slot.start / TICKS_PER_BAR) + 1} 小節的空格` : '沒有選取';

  return (
    <div class="band-wrap" ref={wrap}>
      <svg class="band" width={w} height={H} role="application" aria-label={`和聲色帶。左右鍵選格，Delete 刪除，Enter 試聽。目前：${label}`} tabIndex={0} onKeyDown={onKey} onPointerDown={onDownEmpty} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
        {/* ruler */}
        <rect x="0" y="0" width={w} height={RULER} class="band-ruler" />
        {Array.from({ length: bars * 4 + 1 }, (_, i) => {
          const t = i * 960;
          if (t > len) return null;
          const x = xOf(t);
          const bar = i % 4 === 0;
          return <g>
            <line x1={x} x2={x} y1={bar ? 4 : 14} y2={H} class={bar ? 'band-bar' : 'band-beat'} />
            {bar && i / 4 < bars && <text x={x + 5} y="15" class="band-num">{i / 4 + 1}</text>}
          </g>;
        })}
        {len % TICKS_PER_BAR !== 0 && <line x1={w - 1} x2={w - 1} y1="0" y2={H} class="band-bar" />}
        {/* loop range when looping one spot */}
        {s.loopSel && s.target && <rect x={xOf(s.target.start)} y="0" width={xOf(s.target.end) - xOf(s.target.start)} height={RULER} class="band-loop" />}
        {/* melody */}
        <rect x="0" y={RULER} width={w} height={MEL} class="band-mel-bg" />
        {!mel.length && <text x={w / 2} y={RULER + MEL / 2 + 4} class="band-hint" text-anchor="middle">{s.hasMelody ? '' : '旋律'}</text>}
        {mel.map((n) => {
          const y = yMel(n.pitch);
          const x1 = xOf(n.startTick);
          const x2 = xOf(n.startTick + n.durationTicks);
          const col = pigment(trackIdx.get(n.trackId) ?? 0);
          if (n.pitchCurve && n.pitchCurve.length > 1) {
            const pts = n.pitchCurve.map((c) => `${xOf(n.startTick + c.tickOffset)},${yMel(n.pitch + c.semitones)}`).join(' ');
            return <polyline points={pts} fill="none" stroke={col} stroke-width="3" stroke-linecap="round" opacity={s.hear === 'harmony' ? 0.25 : 0.9} />;
          }
          return <rect x={x1} y={y - 2} width={Math.max(2, x2 - x1 - 1)} height="4" rx="2" fill={col} opacity={s.hear === 'harmony' ? 0.25 : 0.9} />;
        })}
        {/* harmony band */}
        <rect x="0" y={bandY} width={w} height={BAND} class="band-bg" />
        {Array.from({ length: bars }, (_, b) => {
          const t0 = b * TICKS_PER_BAR;
          const t1 = Math.min(len, t0 + TICKS_PER_BAR);
          if (regions.some((r) => r.start <= t0 && r.start + r.dur >= t1)) return null;
          return <g class="band-empty" aria-hidden="true">
            <rect x={xOf(t0) + 3} y={bandY + 8} width={xOf(t1) - xOf(t0) - 6} height={BAND - 16} rx="10" />
            <path d={`M${(xOf(t0) + xOf(t1)) / 2 - 6} ${bandY + BAND / 2}h12M${(xOf(t0) + xOf(t1)) / 2} ${bandY + BAND / 2 - 6}v12`} />
          </g>;
        })}
        {slot && <rect x={xOf(slot.start) + 2} y={bandY + 6} width={xOf(slot.end) - xOf(slot.start) - 4} height={BAND - 12} rx="11" class="band-slot" />}
        {regions.map((r) => {
          const g = ghost && ghost.id === r.id ? ghost : null;
          return <RegionStrip r={g ? { ...r, start: g.start, dur: g.dur } : r} xOf={xOf} y={bandY} selected={s.sel === r.id} dim={!!candRegions.length && candRegions.some((c) => c.start < r.start + r.dur && c.start + c.dur > r.start)} onDown={onDownRegion} />;
        })}
        {candRegions.map((r) => <RegionStrip r={r} xOf={xOf} y={bandY} candidate onDown={() => undefined} />)}
        <line ref={head} x1="0" x2="0" y1="0" y2={H} class="band-head" />
      </svg>
      {shownP !== p && <span class="sr-only" aria-live="polite">正在預覽：{s.candidate?.label}</span>}
    </div>
  );
}

function RegionStrip({ r, xOf, y, selected, candidate, dim, onDown }: { r: HarmonyRegion; xOf: (t: number) => number; y: number; selected?: boolean; candidate?: boolean; dim?: boolean; onDown: (e: PointerEvent, r: HarmonyRegion) => void }) {
  const x = xOf(r.start) + 2;
  const wd = Math.max(6, xOf(r.start + r.dur) - xOf(r.start) - 4);
  const rest = !r.upper.length && r.bass === null;
  const ink = rest ? '#6E665C' : isLight(r.swatch.color) ? '#2B2722' : '#FBF8F2';
  const all = [...r.upper, ...(r.bass === null ? [] : [r.bass])];
  const lo = Math.min(...all, 40);
  const hi = Math.max(...all, 80);
  const yy = (p: number) => y + BAND - 12 - ((p - lo) / (hi - lo)) * (BAND - 40);
  return (
    <g class={`strip${selected ? ' is-selected' : ''}${candidate ? ' is-candidate' : ''}${dim ? ' is-dim' : ''}${r.edited ? ' is-edited' : ''}`} onPointerDown={(e) => onDown(e as unknown as PointerEvent, r)} data-region={r.id}>
      <rect x={x} y={y + 6} width={wd} height={BAND - 12} rx="11" fill={rest ? '#F6F2EA' : r.swatch.color} class="strip-body" />
      {rest && <path d={`M${x + 10} ${y + BAND / 2}h${Math.max(0, wd - 20)}`} stroke="#8F877C" stroke-width="1.5" stroke-dasharray="3 5" />}
      {wd > 40 && <text x={x + 10} y={y + 24} class="strip-name" fill={ink}>{r.swatch.name}</text>}
      {!rest && wd > 30 && r.upper.map((p) => <rect x={x + 10} y={yy(p) - 1.5} width={Math.max(4, wd - 20)} height="3" rx="1.5" fill={ink} opacity=".38" />)}
      {r.bass !== null && wd > 30 && <rect x={x + 10} y={yy(r.bass) - 2} width={Math.max(4, wd - 20)} height="4" rx="2" fill={ink} opacity=".6" />}
      {selected && <rect x={x + wd - 8} y={y + BAND / 2 - 12} width="5" height="24" rx="2.5" class="strip-handle" />}
      {r.locked && <path d={`M${x + wd - 14} ${y + BAND - 22}h8v7h-8z M${x + wd - 12.5} ${y + BAND - 22}v-2.5a2.5 2.5 0 0 1 5 0v2.5`} fill="none" stroke={ink} stroke-width="1.4" opacity=".8"><title>鎖住</title></path>}
      {r.edited && <circle cx={x + wd - 10} cy={y + 16} r="3.5" fill={ink} opacity=".7"><title>這一格的音在別處改過，會照原樣保留</title></circle>}
    </g>
  );
}
