/**
 * The garden: a family tree of revisions (a DAG — crossbreeds have two parents),
 * the worlds it can grow in, and the phrase journeys made from it.
 * Pure functions returning new gardens (immutable, so Undo is a reference).
 */
import { patchFromTimbre, timbreById } from '@core/audio/patches';
import { newId } from '@core/domain/ids';
import type { Mode, Patch } from '@core/domain/types';
import { guideFor, keyOf } from './compose';
import { makeSpace, type PitchSpace } from './space';
import { describe, melErrors } from './mel';
import { NEUTRAL } from './envs';
import type { Candidate } from './evolve';
import { ENGINE_VERSION, GARDEN_FORMAT, GARDEN_SCHEMA, NO_LOCKS, type EnvPrefs, type Environment, type Garden, type Mel, type Op, type Origin, type Revision, type Source } from './types';

export const DEFAULT_TIMBRE = 'amber';
export const DEFAULT_TEMPO = 96;

export function leadPatch(timbreId = DEFAULT_TIMBRE): Patch {
  const t = timbreById(timbreId) ?? timbreById(DEFAULT_TIMBRE)!;
  return patchFromTimbre(t);
}

export function newGarden(title = '未命名花園', o: { timbre?: string; tempoBpm?: number; freedom?: Mode } = {}): Garden {
  const now = Date.now();
  return {
    format: GARDEN_FORMAT, localSchemaVersion: GARDEN_SCHEMA, id: newId('garden'), title, createdAt: now, updatedAt: now,
    tempoBpm: o.tempoBpm ?? DEFAULT_TEMPO, selectedId: null, revisions: [], environments: [], envId: null,
    journeys: [], journeyId: null, wizard: null, mode: 'studio', freedom: o.freedom ?? 'greenhouse', guide: 'flow', journal: [], timbre: o.timbre ?? DEFAULT_TIMBRE,
  };
}

export const revById = (g: Garden, id: string | null | undefined) => (id ? g.revisions.find((r) => r.id === id) ?? null : null);
export const envById = (g: Garden, id: string | null | undefined) => (id ? g.environments.find((e) => e.id === id) ?? null : null);
export const currentEnv = (g: Garden) => envById(g, g.envId);
export const selected = (g: Garden) => revById(g, g.selectedId);

export interface NewRev {
  mel: Mel;
  parentIds?: string[];
  op: Op;
  origin: Origin;
  name?: string;
  patch?: Patch;
  source?: Source;
  category?: string;
  summary?: Revision['summary'];
  lockSpec?: Revision['lockSpec'];
  randomSeed?: number;
  algorithmVersion?: string;
  envId?: string | null;
  id?: string;
}

/** Make a revision (not yet in a garden). Hand edits never get an algorithm version. */
export function makeRevision(g: Garden, r: NewRev): Revision {
  const parents = r.parentIds ?? [];
  const firstParent = revById(g, parents[0]);
  return {
    id: r.id ?? newId('rev'), parentIds: parents, createdAt: Date.now(), mel: r.mel,
    patch: r.patch ?? firstParent?.patch ?? leadPatch(g.timbre), op: r.op, origin: r.origin,
    algorithmVersion: r.origin === 'human' || r.origin === 'seed' || r.origin === 'import' ? undefined : r.algorithmVersion ?? ENGINE_VERSION,
    randomSeed: r.randomSeed, lockSpec: r.lockSpec, envId: r.envId === undefined ? g.envId : r.envId,
    summary: r.summary, source: r.source, name: r.name ?? autoName(g, r), tags: [], userNotes: '', collected: false, archived: false, category: r.category,
  };
}

function autoName(g: Garden, r: NewRev): string {
  const p = revById(g, r.parentIds?.[0]);
  const base = p?.name ?? '新芽';
  const n = g.revisions.filter((x) => x.parentIds[0] === r.parentIds?.[0]).length + 1;
  return r.parentIds?.length ? `${base}・${r.op.label}${n > 1 ? ' ' + n : ''}` : base;
}

/** Add a revision. Refused (garden unchanged, reason given) when it is not legal or would break the tree. */
export function addRevision(g: Garden, rev: Revision, select = true): { garden: Garden; error?: string } {
  if (g.revisions.some((r) => r.id === rev.id)) return { garden: g, error: '這個版本已經在花園裡' };
  for (const p of rev.parentIds) if (!g.revisions.some((r) => r.id === p)) return { garden: g, error: '找不到它的親代' };
  if (new Set(rev.parentIds).size !== rev.parentIds.length) return { garden: g, error: '同一個親代出現兩次' };
  const e = melErrors(rev.mel);
  if (e.length) return { garden: g, error: e[0] };
  return { garden: { ...g, revisions: [...g.revisions, rev], selectedId: select ? rev.id : g.selectedId, updatedAt: Date.now() } };
}

/** A candidate the person kept → a revision with its op, seed, locks and summary. */
export function keepCandidate(g: Garden, c: Candidate, origin: Origin, name?: string): { garden: Garden; rev: Revision; error?: string } {
  const rev = makeRevision(g, { mel: c.mel, parentIds: c.parentIds.filter((p) => g.revisions.some((r) => r.id === p)), op: c.op, origin, name, summary: c.summary, lockSpec: c.lockSpec, randomSeed: c.seed, algorithmVersion: c.algorithmVersion });
  const r = addRevision(g, rev);
  return { ...r, rev };
}

export function updateRevision(g: Garden, id: string, patch: Partial<Pick<Revision, 'name' | 'tags' | 'userNotes' | 'collected' | 'archived' | 'patch' | 'category'>>): Garden {
  return { ...g, revisions: g.revisions.map((r) => (r.id === id ? { ...r, ...patch } : r)), updatedAt: Date.now() };
}

export const parentsOf = (g: Garden, id: string) => (revById(g, id)?.parentIds ?? []).map((p) => revById(g, p)).filter(Boolean) as Revision[];
export const childrenOf = (g: Garden, id: string) => g.revisions.filter((r) => r.parentIds.includes(id));

/** Every ancestor (nearest first, each once). */
export function ancestors(g: Garden, id: string): Revision[] {
  const out: Revision[] = [];
  const seen = new Set<string>([id]);
  let frontier = [id];
  while (frontier.length) {
    const next: string[] = [];
    for (const f of frontier) for (const p of revById(g, f)?.parentIds ?? []) {
      if (seen.has(p)) continue;
      seen.add(p);
      const r = revById(g, p);
      if (r) { out.push(r); next.push(p); }
    }
    frontier = next;
  }
  return out;
}

/** True when the parent links have no cycle and point at revisions that exist. */
export function dagErrors(revs: Revision[]): string[] {
  const ids = new Map(revs.map((r) => [r.id, r]));
  const errs: string[] = [];
  if (ids.size !== revs.length) errs.push('有重複的版本編號');
  for (const r of revs) for (const p of r.parentIds) if (!ids.has(p)) errs.push(`版本 ${r.name} 指向不存在的親代`);
  const state = new Map<string, 1 | 2>();
  const visit = (id: string): boolean => {
    const s = state.get(id);
    if (s === 1) return false;
    if (s === 2) return true;
    state.set(id, 1);
    for (const p of ids.get(id)?.parentIds ?? []) if (ids.has(p) && !visit(p)) return false;
    state.set(id, 2);
    return true;
  };
  for (const r of revs) if (!visit(r.id)) { errs.push('家族樹裡有循環'); break; }
  return errs;
}

/** Where a revision is used (children, journeys, environments) — those are never deleted under it. */
export function usesOf(g: Garden, id: string): string[] {
  const u: string[] = [];
  const kids = childrenOf(g, id).length;
  if (kids) u.push(`${kids} 個後代從它長出來`);
  const js = g.journeys.filter((j) => j.clips.some((c) => c.revId === id));
  if (js.length) u.push(`在 ${js.length} 段樂句旅程裡`);
  return u;
}

/** Delete only a leaf nobody uses (otherwise archive). */
export function removeRevision(g: Garden, id: string): { garden: Garden; error?: string } {
  const u = usesOf(g, id);
  if (u.length) return { garden: g, error: `不能刪除：${u.join('、')}。可以改成「收起來」。` };
  return { garden: { ...g, revisions: g.revisions.filter((r) => r.id !== id), selectedId: g.selectedId === id ? null : g.selectedId, updatedAt: Date.now() } };
}

// ── worlds ──────────────────────────────────────────────────────────────

export function addEnvironment(g: Garden, env: Environment, use = true): Garden {
  const others = g.environments.filter((e) => e.id !== env.id);
  return { ...g, environments: [...others, env], envId: use ? env.id : g.envId, updatedAt: Date.now() };
}

/** Use a world. Its tempo becomes the garden's tempo (beats never move; stated in the UI). */
export function useEnvironment(g: Garden, envId: string | null, takeTempo = true): Garden {
  const env = envById(g, envId);
  return { ...g, envId: env ? env.id : null, tempoBpm: env && takeTempo ? env.tempoBpm : g.tempoBpm, updatedAt: Date.now() };
}

export const prefsOf = (g: Garden): EnvPrefs => currentEnv(g)?.prefs ?? NEUTRAL;

/**
 * The pitch space for making candidates in this garden now: the world's key and pitch
 * world, its harmony guide over `lengthTicks`, the freedom mode, and a register centred
 * on the melody (leaning the way the world asks).
 */
export function spaceFor(g: Garden, mel: Mel | null, lengthTicks = mel?.lengthTicks ?? 3840, env: Environment | null = currentEnv(g)): PitchSpace {
  const k = keyOf(env);
  const prefs = env?.prefs ?? NEUTRAL;
  const d = mel && mel.notes.length ? describe(mel) : null;
  const center = (d ? d.center : 67) + prefs.register;
  const low = Math.max(24, Math.round(Math.min(center - 10, d ? d.low - 3 : 60)));
  const high = Math.min(108, Math.round(Math.max(center + 10, d ? d.high + 3 : 76)));
  return makeSpace({ freedom: g.freedom, root: k.rootPitchClass, intervals: k.scaleIntervals, world: prefs.world, guide: guideFor(env, lengthTicks, g.tempoBpm), low, high });
}

export { NO_LOCKS };
