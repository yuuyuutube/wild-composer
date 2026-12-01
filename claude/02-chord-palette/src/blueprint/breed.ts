/**
 * Progression breeding (P1, pure). A tree of playable snapshots: every node is
 * a blueprint with its exact events, its parents, the operation, seed,
 * generator version and the locks it was bred with. Re-playing a node never
 * runs the generator again. Parents are never rewritten; deleting a node keeps
 * its children (they show that the source is gone).
 *
 * Mutation strength is how far it explores, not a score:
 *   0 the parent itself (baseline)
 *   1 a few notes / voicing
 *   2 local replacements, bass, extensions
 *   3 several strips, borrowed colours, new clusters
 */
import { makeRng } from '@core/domain/rng';
import { newId } from '@core/domain/ids';
import { EXT, TICKS_PER_BAR, type Project } from '@core/domain/types';
import { harmonyOf, putRegion } from '@core/harmony/model';
import { alchemy, type ToolId } from './alchemy';
import { blueprintSignature, blueprintWork, captureBlueprint, type Blueprint, type BpHarmonyRegion, type BpRegion } from './blueprint';
import { m12 } from './chords';
import { lead } from './lead';

export const GENERATOR = 'claude-breed-1';
export const NODE_WARN = 100;

export interface BreedLocks { first: boolean; last: boolean; bass: boolean; cells: number[] }
export const NO_LOCKS: BreedLocks = { first: false, last: false, bass: false, cells: [] };

export interface BreedNode {
  id: string;
  parents: string[];
  op: 'start' | 'mutate' | 'fuse';
  strength: number;
  seed: number;
  generatorVersion: string;
  locks: BreedLocks;
  blueprint: Blueprint;
  name: string;
  createdAt: number;
  starred?: boolean;
  /** Plain words about what changed. */
  hint?: string;
}

export interface BreedTree { version: 1; nodes: BreedNode[]; current: string | null }

const extOf = (p: Project) => (p.extensions?.[EXT] as Record<string, unknown> | undefined) ?? {};
export function treeOf(p: Project): BreedTree {
  const t = extOf(p).breeding as BreedTree | undefined;
  return t && t.version === 1 && Array.isArray(t.nodes) ? t : { version: 1, nodes: [], current: null };
}
export function withTree(p: Project, t: BreedTree): Project {
  return { ...p, extensions: { ...(p.extensions ?? {}), [EXT]: { ...extOf(p), breeding: t } } };
}

export function startNode(bp: Blueprint, name: string): BreedNode {
  return { id: newId('bn'), parents: [], op: 'start', strength: 0, seed: 0, generatorVersion: GENERATOR, locks: NO_LOCKS, blueprint: bp, name, createdAt: Date.now() };
}

const TOOLS_BY_STRENGTH: Record<number, Array<[ToolId, number]>> = {
  1: [['smooth', 3], ['clear', 0], ['density', 0], ['gravity', 0], ['smooth', 1]],
  2: [['foreign', 1], ['detour', 0], ['gravity', 2], ['suspense', 0], ['density', 1], ['foreign', 3]],
  3: [['wild', 0], ['foreign', 2], ['reverse', 1], ['wild', 1], ['reverse', 2]],
};

/** Mark locks on a working copy: locked strips stay, a locked bass line keeps every bass pitch. */
function lockedWork(bp: Blueprint, locks: BreedLocks): Project {
  let w = blueprintWork(bp);
  const h = harmonyOf(w)!;
  const rs = [...h.regions].sort((a, b) => a.start - b.start);
  rs.forEach((r, i) => {
    const lockCell = (locks.first && i === 0) || (locks.last && i === rs.length - 1) || locks.cells.includes(i) || bp.regions[i]?.locked;
    if (lockCell || locks.bass) w = putRegion(w, harmonyOf(w)!, { ...r, locked: lockCell || undefined, bassLock: locks.bass || undefined } as BpHarmonyRegion, false);
  });
  return w;
}

/** Three children of one parent, clearly different from it and from each other. */
export function breed(parent: BreedNode, strength: 1 | 2 | 3, seed: number, locks: BreedLocks, home: number): { children: BreedNode[]; note?: string } {
  const work = lockedWork(parent.blueprint, locks);
  const rng = makeRng(seed ^ 0xb7ee);
  const seen = new Set([blueprintSignature(parent.blueprint)]);
  const out: BreedNode[] = [];
  const tools = [...TOOLS_BY_STRENGTH[strength]].sort(() => rng.next() - 0.5);
  for (let k = 0; k < tools.length * 2 && out.length < 3; k++) {
    const [tool, vi] = tools[k % tools.length];
    const res = alchemy(work, { start: 0, end: work.lengthTicks }, tool, { seed: seed + k * 101, home, minor: false, strength: strength === 3 ? 3 : 2 });
    const v = res.variants[(vi + Math.floor(k / tools.length)) % Math.max(1, res.variants.length)];
    if (!v) continue;
    const bp = captureBlueprint(v.project, { start: 0, end: v.project.lengthTicks }, parent.blueprint.name, { kind: 'breed', id: parent.id });
    if (!bp) continue;
    const sig = blueprintSignature(bp);
    if (seen.has(sig)) continue;
    seen.add(sig);
    out.push({ id: newId('bn'), parents: [parent.id], op: 'mutate', strength, seed: seed + k * 101, generatorVersion: GENERATOR, locks, blueprint: unlock(bp), name: `${parent.name}${parent.op === 'start' ? ' · ' : '.'}${out.length + 1}`, createdAt: Date.now(), hint: v.name });
  }
  return { children: out, note: out.length < 3 ? (out.length ? '只找到幾個不同的孩子：鎖住的地方太多，或這個強度變不出更多' : '全部都鎖住了，沒有可以變的地方') : undefined };
}

const unlock = (bp: Blueprint): Blueprint => ({ ...bp, regions: bp.regions.map((r) => ({ ...r, locked: undefined, bassLock: undefined })) });

/**
 * Two parents → children on A's timeline (B is laid along A by bars: looped or
 * cut, which is said). Never stacks every tone into a cluster by default; the
 * bold blend is a separate, explicit option. Neither parent is changed.
 */
export function fuse(a: BreedNode, b: BreedNode, seed: number): { children: BreedNode[]; note?: string } {
  const A = a.blueprint;
  const B = b.blueprint;
  const len = A.lengthTicks;
  const at = (t: number): BpRegion => { const x = t % B.lengthTicks; return B.regions.find((r) => x >= r.start && x < r.start + r.dur) ?? B.regions[0]; };
  const note = A.lengthTicks !== B.lengthTicks ? `兩個長度不同：照「${a.name}」的 ${len / TICKS_PER_BAR} 小節，另一個${B.lengthTicks < len ? '重複' : '只用前面'}` : undefined;
  const mk = (regions: Array<Pick<BpRegion, 'start' | 'dur' | 'root' | 'intervals' | 'bassPc' | 'sym' | 'perf' | 'velocity' | 'seed' | 'swatch' | 'center'>>, name: string, hint: string, k: number): BreedNode => {
    const vs = lead(regions.map((r) => ({ root: r.root, intervals: r.intervals, bassPc: r.bassPc })), { center: regions[0]?.center ?? 62, loop: A.ending !== 'cadence' });
    const bp: Blueprint = { ...A, name, regions: regions.map((r, i) => ({ ...(r as BpRegion), upper: vs[i].upper, bass: vs[i].bass, events: undefined, locked: undefined, bassLock: undefined })), source: { kind: 'breed', id: `${a.id}+${b.id}` } };
    return { id: newId('bn'), parents: [a.id, b.id], op: 'fuse', strength: 2, seed: seed + k, generatorVersion: GENERATOR, locks: NO_LOCKS, blueprint: bp, name, createdAt: Date.now(), hint };
  };
  const half = Math.round(len / 2 / TICKS_PER_BAR) * TICKS_PER_BAR || len / 2;
  const fromB = (s: number, e: number) => { const out: BpRegion[] = []; for (let t = s; t < e;) { const r = at(t); const x = t % B.lengthTicks; const d = Math.min(r.start + r.dur - x, e - t); out.push({ ...r, start: t, dur: d }); t += d; } return out; };
  const swap = [...A.regions.filter((r) => r.start < half).map((r) => ({ ...r, dur: Math.min(r.dur, half - r.start) })), ...fromB(half, len)];
  const bassB = A.regions.map((r) => { const o = at(r.start); return { ...r, bassPc: m12(o.bassPc ?? o.root) === m12(r.root) ? null : m12(o.bassPc ?? o.root) }; });
  const colourB = A.regions.map((r) => { const o = at(r.start); return { ...r, intervals: [...o.intervals], swatch: { ...o.swatch, intervals: [...o.intervals] } }; });
  const bold = A.regions.map((r) => {
    const o = at(r.start);
    const pcs = [...new Set([...r.intervals.map((i) => m12(r.root + i)), ...o.intervals.map((i) => m12(o.root + i))])].slice(0, 6);
    return { ...r, intervals: pcs.map((pc) => m12(pc - r.root)).sort((x, y) => x - y) };
  });
  const children = [
    mk(swap, `${a.name}＋${b.name}`, `前半是「${a.name}」，後半是「${b.name}」`, 1),
    mk(bassB, `${a.name}＋${b.name} · 低音`, `「${a.name}」的和聲，「${b.name}」的低音`, 2),
    mk(colourB, `${a.name}＋${b.name} · 顏色`, `「${a.name}」的根音和時間，「${b.name}」的和弦顏色`, 3),
    mk(bold, `${a.name}＋${b.name} · 大膽`, '兩邊的聲音疊在一起（很濃）', 4),
  ];
  const seen = new Set([blueprintSignature(A), blueprintSignature(B)]);
  return { children: children.filter((c) => { const s = blueprintSignature(c.blueprint); if (seen.has(s)) return false; seen.add(s); return true; }), note };
}

/** Path from the root to a node (ancestors first); a missing parent ends the path. */
export function lineage(t: BreedTree, id: string | null): BreedNode[] {
  const out: BreedNode[] = [];
  let n = t.nodes.find((x) => x.id === id);
  const guard = new Set<string>();
  while (n && !guard.has(n.id)) { guard.add(n.id); out.unshift(n); const pid = n.parents[0]; n = pid ? t.nodes.find((x) => x.id === pid) : undefined; }
  return out;
}

/** Remove a node; its children stay (their parent is shown as gone). */
export function removeNode(t: BreedTree, id: string): BreedTree {
  const n = t.nodes.find((x) => x.id === id);
  if (!n) return t;
  const nodes = t.nodes.filter((x) => x.id !== id);
  return { ...t, nodes, current: t.current === id ? n.parents.find((p) => nodes.some((x) => x.id === p)) ?? nodes[0]?.id ?? null : t.current };
}

/** Keep the current lineage, starred nodes and their direct children; drop the rest. */
export function prune(t: BreedTree): BreedTree {
  const keep = new Set(lineage(t, t.current).map((n) => n.id));
  for (const n of t.nodes) if (n.starred) keep.add(n.id);
  for (const n of t.nodes) if (n.parents.some((p) => p === t.current)) keep.add(n.id);
  return { ...t, nodes: t.nodes.filter((n) => keep.has(n.id)) };
}
