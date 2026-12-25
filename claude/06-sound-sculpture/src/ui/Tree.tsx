/** Where a sound came from and what else came from there. Read from each sound's own lineage, so it can never disagree with it. */
import type { Instrument } from '@kit/instrument';
import type { Store } from '../app/store';
import { Art } from './bits';

export interface Node { inst: Instrument; gen: number; row: number; parents: string[]; how: string }
/** The family of the sound on the wheel: its ancestors, and everything that shares one with it. */
export function lineageOf(s: Pick<Store, 'now' | 'versions' | 'cards' | 'find'>): Node[] {
  const all = new Map<string, Instrument>(); const add = (i: Instrument | null) => { if (i && !all.has(i.id)) all.set(i.id, i); }; add(s.now); [...s.versions].reverse().forEach((v) => add(v.inst)); s.cards.forEach((c) => add(c.inst));
  for (const i of [...all.values()]) for (const p of i.lineage?.parents ?? []) add(s.find(p.id));
  const par = (i: Instrument) => (i.lineage?.parents ?? []).map((p) => p.id).filter((id) => id !== i.id && all.has(id)), near = new Set<string>([s.now.id]); for (let n = -1; n !== near.size; ) { n = near.size; for (const i of all.values()) { const ps = par(i); if (near.has(i.id)) ps.forEach((p) => near.add(p)); else if (ps.some((p) => near.has(p))) near.add(i.id); } }
  const list = [...all.values()].filter((i) => near.has(i.id)), gen = new Map<string, number>(), depth = (id: string, seen: string[] = []): number => { const had = gen.get(id); if (had !== undefined) return had; const i = all.get(id)!, ps = seen.includes(id) ? [] : par(i), d = ps.length ? Math.max(...ps.map((p) => depth(p, [...seen, id]))) + 1 : 0; gen.set(id, d); return d; }; list.forEach((i) => depth(i.id));
  // each child takes the row of its parent when free, otherwise the next one down
  const used = new Map<number, Set<number>>(), row = new Map<string, number>(); return list.sort((a, b) => gen.get(a.id)! - gen.get(b.id)! || a.createdAt - b.createdAt).map((i) => { const g = gen.get(i.id)!, u = used.get(g) ?? new Set<number>(); used.set(g, u); let r = row.get(par(i)[0]) ?? 0; while (u.has(r)) r++; u.add(r); row.set(i.id, r); return { inst: i, gen: g, row: r, parents: par(i), how: i.lineage?.how ?? '' }; });
}
const W = 92, H = 78;
export function Tree(p: { nodes: Node[]; now: string; onPick: (i: Instrument) => void }) {
  const at = new Map(p.nodes.map((n) => [n.inst.id, n])), w = (Math.max(...p.nodes.map((n) => n.gen)) + 1) * W, h = (Math.max(...p.nodes.map((n) => n.row)) + 1) * H;
  return <div class="tree" role="group" aria-label="家譜"><div style={{ width: `${w}px`, height: `${h}px` }}>
    <svg width={w} height={h} aria-hidden="true">{p.nodes.flatMap((n) => n.parents.map((id) => { const q = at.get(id); if (!q) return null; const x = q.gen * W + 66, y = q.row * H + 30, x2 = n.gen * W + 14, y2 = n.row * H + 30; return <path key={id + n.inst.id} d={`M${x} ${y}C${x + 20} ${y} ${x2 - 20} ${y2} ${x2} ${y2}`} />; }))}</svg>
    {p.nodes.map((n) => <button type="button" key={n.inst.id} data-node={n.inst.id} class={`node${n.inst.id === p.now ? ' is-now' : ''}`} style={{ left: `${n.gen * W}px`, top: `${n.row * H}px` }} aria-pressed={n.inst.id === p.now} title={`${n.inst.name}${n.how ? `（${n.how}）` : ''}`} onClick={() => p.onPick(n.inst)}><Art inst={n.inst} size={52} /><span>{n.inst.name}</span></button>)}
  </div></div>;
}
