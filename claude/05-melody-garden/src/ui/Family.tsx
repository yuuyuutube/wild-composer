/** Who grew from whom. Newest on top; only the rows in sight are drawn, so a garden of hundreds stays light. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Icon } from '@core/ui/icons';
import { IconButton } from '@core/ui/controls';
import { store, useStore } from '../app/store';
import { lineage, type Garden } from '../music/garden';
import { SEEDS } from '../music/seeds';
import { Sprig } from './Sprig';
import { ui } from './ui';

const ROW = 62, STEP = 13;
export function lanes(g: Garden, ids: string[]) {
  const lane = new Map<string, number>(), tip: string[] = [], show = new Set(ids);
  for (const id of g.order) {
    if (!show.has(id)) continue;
    const par = g.revs[id].parents.find((p) => show.has(p));
    let l = par !== undefined && tip[lane.get(par)!] === par ? lane.get(par)! : -1;
    if (l < 0) { l = tip.length; tip.push(id); }
    tip[l] = id; lane.set(id, l);
  }
  return { lane, count: tip.length };
}
export function Family() {
  const s = useStore(), g = s.g, box = useRef<HTMLDivElement>(null), [top, setTop] = useState(0), [h, setH] = useState(500), [all, setAll] = useState(false);
  useEffect(() => { const el = box.current; if (!el) return; const o = new ResizeObserver(() => setH(el.clientHeight)); o.observe(el); return () => o.disconnect(); }, []);
  const rested = g.order.some((id) => g.revs[id].rest);
  const ids = useMemo(() => g.order.filter((id) => all || !g.revs[id].rest).reverse(), [g.order, g.revs, all]);
  const { lane, count } = useMemo(() => lanes(g, ids), [ids, g.revs]);
  const mine = useMemo(() => new Set(g.sel ? lineage(g, g.sel) : []), [g.sel, g.order]);
  const at = useMemo(() => new Map(ids.map((id, i) => [id, i])), [ids]);
  useEffect(() => { const i = at.get(g.sel ?? ''); const el = box.current; if (i === undefined || !el) return; if (i * ROW < el.scrollTop || (i + 1) * ROW > el.scrollTop + el.clientHeight) el.scrollTop = Math.max(0, i * ROW - el.clientHeight / 2 + ROW / 2); }, [g.sel, ids.length]);
  const wide = Math.min(6, count) * STEP + 12, x = (id: string) => 10 + Math.min(5, lane.get(id) ?? 0) * STEP, y = (i: number) => i * ROW + ROW / 2;
  const a = Math.max(0, Math.floor(top / ROW) - 3), z = Math.min(ids.length, Math.ceil((top + h) / ROW) + 3);
  const lines = useMemo(() => ids.flatMap((id, i) => g.revs[id].parents.filter((p) => at.has(p)).map((p, k) => ({ id, p, i, j: at.get(p)!, k }))), [ids, g.revs]);
  return (
    <div class="vg-family" data-tour="family">
      <div class="vg-family-head"><button type="button" class="vg-add" onClick={() => { ui.close(); store.stop(); store.set({ home: true, batch: null }); }}><Icon name="plus" size={18} /><span>再種一顆</span></button>{rested && <IconButton icon="download" size="sm" label={all ? '收起封存的' : '顯示封存的'} pressed={all} active={all} onClick={() => setAll(!all)} />}</div>
      <div class="vg-family-list" ref={box} onScroll={(e) => setTop((e.currentTarget as HTMLElement).scrollTop)}>
        <div style={{ height: `${ids.length * ROW}px`, position: 'relative' }}>
          <svg width={wide} height={ids.length * ROW} aria-hidden="true">
            {lines.filter((l) => l.j >= a - 1 && l.i <= z).map((l) => { const x1 = x(l.id), y1 = y(l.i), x2 = x(l.p), y2 = y(l.j); return <path d={x1 === x2 ? `M${x1} ${y1}C${x1 + 2} ${y1 + 18} ${x1 - 2} ${y2 - 18} ${x2} ${y2}` : `M${x1} ${y1}C${x1} ${y1 + ROW * 0.7} ${x2} ${y2 - ROW * 0.8} ${x2} ${y2}`} class={`vg-kin${mine.has(l.id) && mine.has(l.p) ? ' is-mine' : ''}${l.k ? ' is-second' : ''}`} />; })}
            {ids.slice(a, z).map((id, i) => <circle cx={x(id)} cy={y(i + a)} r={id === g.sel ? 5.5 : 3.6} class={`vg-knot${id === g.sel ? ' is-sel' : ''}${mine.has(id) ? ' is-mine' : ''}`} />)}
          </svg>
          {ids.slice(a, z).map((id, i) => { const r = g.revs[id]; return (
            <button type="button" key={id} class={`vg-rev${id === g.sel ? ' is-on' : ''}${r.rest ? ' is-rest' : ''}`} style={{ top: `${(i + a) * ROW}px`, left: `${wide}px` }} aria-pressed={id === g.sel} onClick={() => { store.choose(id); if (ui.sheet === 'family') ui.close(); }}>
              <Sprig phrase={r.phrase} w={118} h={36} pot={false} />
              <span class="vg-rev-name">{r.fav && <Icon name="heart" size={12} />}{r.name}</span>
            </button>); })}
        </div>
      </div>
    </div>
  );
}
export const kindOfRev = (g: Garden, id: string) => { const r = g.revs[lineage(g, id).slice(-1)[0]]; return SEEDS.find((s) => s.id === r.op.params?.seed)?.kind ?? ('plain' as const); };
