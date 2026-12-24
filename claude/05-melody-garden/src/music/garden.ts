/**
 * The garden: every melody that was ever kept, who it grew from, and how.
 * Revisions are snapshots (never recomputed); the family is a DAG, because a crossbreed has two parents.
 * All functions return a new garden and leave the old one alone, so undo is just the previous object.
 */
import { patchFromTimbre, timbreById } from '@core/audio/patches';
import { newId } from '@core/domain/ids';
import type { Extensions, Patch, Project } from '@core/domain/types';
import { BAR, ENGINE, problems, withFreshIds, type Phrase } from './model';
import type { Locks } from './locks';
import { bpmOf, HOME, WORLDS, type World } from './worlds';
import { seedPhrase, type Seed } from './seeds';

export const GARDEN_FORMAT = 'claude.wild-composer/vine-garden';
export const GARDEN_VERSION = 1;

export type OpKind = 'seed' | 'hand' | 'evolve' | 'cross' | 'grow' | 'tool' | 'import' | 'gym' | 'strip';
export interface Op { kind: OpKind; name: string; engine: string; seed?: number; aim?: string; said?: string; params?: Record<string, unknown> }
export interface Lead { patch: Patch; gain: number; name: string; timbre: string | null; x?: Extensions }
export interface Rev {
  id: string;
  name: string;
  parents: string[];
  at: number;
  op: Op;
  phrase: Phrase;
  bpm: number;
  /** The world it was grown in (key into garden.worlds). */
  world: string;
  lead: Lead;
  locks?: Locks;
  /** The file it came from, byte-for-byte meaning, given back as it was while the notes are untouched. */
  src?: Project;
  /** Where the file came from and where it can go back (01, or a bar range in 04). */
  origin?: { tool: string; title: string; back?: Record<string, unknown> };
  tags: string[];
  note: string;
  fav: number | null;
  /** 封存: folded away in the family view, never deleted. */
  rest?: boolean;
}
export interface Clip { id: string; name: string; rev: string | null; phrase: Phrase }
export interface Strip { id: string; name: string; clips: Clip[]; at: number }
export interface Garden {
  format: typeof GARDEN_FORMAT;
  version: 1;
  id: string;
  title: string;
  created: number;
  updated: number;
  revs: Record<string, Rev>;
  /** Oldest first. */
  order: string[];
  sel: string | null;
  worlds: Record<string, World>;
  world: string;
  strip: Strip;
  strips: Strip[];
  /** The guided path and the playground, so a reload comes back to the same place. */
  guide?: { path: string; step: number; [k: string]: unknown } | null;
  gym?: Record<string, unknown> | null;
  mode: 'garden' | 'guide' | 'gym';
}

export const emptyStrip = (): Strip => ({ id: newId('strip'), name: '樂句帶', clips: [], at: Date.now() });
export function newGarden(title = '新的花園'): Garden {
  const now = Date.now();
  return { format: GARDEN_FORMAT, version: 1, id: newId('garden'), title, created: now, updated: now, revs: {}, order: [], sel: null, worlds: { home: HOME }, world: 'home', strip: emptyStrip(), strips: [], mode: 'garden' };
}
export const leadOf = (timbre: string, gain = 0.8): Lead => ({ patch: patchFromTimbre(timbreById(timbre) ?? timbreById('amber')!, `cw-${timbre}`), gain, name: '主旋律', timbre });

export const revOf = (g: Garden, id: string | null | undefined): Rev | null => (id ? g.revs[id] ?? null : null);
export const selOf = (g: Garden) => revOf(g, g.sel);
export const worldOf = (g: Garden, id = g.world): World => g.worlds[id] ?? HOME;
const touch = (g: Garden): Garden => ({ ...g, updated: Date.now() });

export type NewRev = Omit<Rev, 'id' | 'at' | 'tags' | 'note' | 'fav'> & Partial<Pick<Rev, 'tags' | 'note' | 'fav'>>;
export function plant(g: Garden, r: NewRev, select = true): { g: Garden; id: string } {
  const bad = problems(r.phrase);
  if (bad.length) throw new Error(bad[0]);
  for (const p of r.parents) if (!g.revs[p]) throw new Error('找不到親代');
  const id = newId('rev');
  const rev: Rev = { tags: [], note: '', fav: null, ...r, id, at: Date.now() };
  return { id, g: touch({ ...g, revs: { ...g.revs, [id]: rev }, order: [...g.order, id], sel: select ? id : g.sel }) };
}
export const patchRev = (g: Garden, id: string, p: Partial<Rev>): Garden => (g.revs[id] ? touch({ ...g, revs: { ...g.revs, [id]: { ...g.revs[id], ...p } } }) : g);
export const select = (g: Garden, id: string | null): Garden => (g.sel === id ? g : { ...g, sel: id });

/** World snapshots are kept per garden; the same place is stored once. */
export function setWorld(g: Garden, w: World): Garden {
  const key = Object.keys(g.worlds).find((k) => { const o = g.worlds[k]; return o === w || (!w.mine && !o.mine && o.id === w.id && o.turn === w.turn && !!o.noDrums === !!w.noDrums && o.rhythm === w.rhythm); });
  if (key) return touch({ ...g, world: key });
  const id = newId('world');
  return touch({ ...g, worlds: { ...g.worlds, [id]: w }, world: id });
}

/** You chose a world (or brought a backing) before planting anything: nothing may replace it. */
export const worldKept = (g: Garden) => !g.order.length && g.world !== 'home';

export function plantSeed(g: Garden, s: Seed): { g: Garden; id: string } {
  const def = WORLDS.find((w) => w.id === s.world)!;
  const empty = !g.order.length, kept = worldKept(g);
  // a first seed brings its own world, unless you already picked one or brought a backing; later seeds are planted in the world that is there
  let h = empty && !kept ? setWorld(g, { id: s.world, turn: s.turn ?? 0 }) : g;
  if (empty) h = { ...h, title: g.title === '新的花園' ? s.name : g.title };
  const p = seedPhrase(s);
  return plant(h, { name: s.name, parents: [], op: { kind: 'seed', name: '種子', engine: ENGINE, params: { seed: s.id } }, phrase: { len: p.len, notes: withFreshIds(p.notes) }, bpm: kept ? bpmOf(worldOf(g)) : def.bpm, world: h.world, lead: leadOf(def.timbre.lead) });
}

const used = (g: Garden, id: string) => g.order.some((x) => g.revs[x].parents.includes(id)) || [g.strip, ...g.strips].some((s) => s.clips.some((c) => c.rev === id));
/**
 * Editing by hand. The first touch makes a new branch (the parent never changes); further touches keep
 * working on that same branch until it is kept, used, or grown from.
 */
export function editByHand(g: Garden, phrase: Phrase, what: string): Garden {
  const cur = selOf(g);
  if (!cur) return g;
  if (cur.op.kind === 'hand' && !cur.fav && !used(g, cur.id)) return patchRev(g, cur.id, { phrase, op: { ...cur.op, said: what, params: { ...cur.op.params, edits: Number(cur.op.params?.edits ?? 0) + 1 } } });
  return plant(g, { name: `${baseName(cur.name)}・手改`, parents: [cur.id], op: { kind: 'hand', name: '親手修改', engine: 'hand', said: what, params: { edits: 1 } }, phrase, bpm: cur.bpm, world: g.world, lead: cur.lead, origin: cur.origin }).g;
}
export const baseName = (s: string) => s.replace(/・[^・]*$/, '') || s;

export function lineage(g: Garden, id: string): string[] {
  const out: string[] = [], seen = new Set<string>(), q = [id];
  while (q.length) { const x = q.shift()!; if (seen.has(x) || !g.revs[x]) continue; seen.add(x); out.push(x); q.push(...g.revs[x].parents); }
  return out;
}
export const childrenOf = (g: Garden, id: string) => g.order.filter((x) => g.revs[x].parents.includes(id));
export function rootOf(g: Garden, id: string): string { const l = lineage(g, id); return l[l.length - 1]; }
/** Longest way back to a seed. */
export function depths(g: Garden): Map<string, number> { const d = new Map<string, number>(); for (const id of g.order) d.set(id, Math.max(-1, ...g.revs[id].parents.map((p) => d.get(p) ?? 0)) + 1); return d; }

export const stripPhrase = (s: Strip): Phrase => {
  let off = 0;
  const notes = s.clips.flatMap((c, i) => { const o = off; off += c.phrase.len; return c.phrase.notes.map((n) => ({ ...n, id: `${n.id}.${i}`, s: n.s + o })); });
  return { len: Math.max(off, 1), notes };
};
export const clipOf = (r: Rev, name = r.name): Clip => ({ id: newId('clip'), name, rev: r.id, phrase: r.phrase });
export const restClip = (bars = 1): Clip => ({ id: newId('clip'), name: '留白', rev: null, phrase: { len: bars * BAR, notes: [] } });

// ── backup ────────────────────────────────────────────────────────────

const MAX_BACKUP = 24 * 1024 * 1024, MAX_REVS = 4000, MAX_NOTES = 200_000;
export const writeBackup = (g: Garden) => JSON.stringify(g);
const obj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);

/** Read a backup or refuse it with a reason; nothing of the open garden is touched either way. */
export function readBackup(text: string): { ok: true; garden: Garden } | { ok: false; why: string } {
  const no = (why: string) => ({ ok: false as const, why });
  if (text.length > MAX_BACKUP) return no('備份檔太大，上限 24 MB。');
  let x: unknown;
  try { x = JSON.parse(text); } catch { return no('這份檔案讀不出來，可能已經損毀。'); }
  if (!obj(x) || x.format !== GARDEN_FORMAT) return no('這不是旋律花園的備份檔。');
  if (x.version !== GARDEN_VERSION) return no(`不支援的備份版本「${String(x.version).slice(0, 20)}」。檔案沒有被修改。`);
  const g = x as unknown as Garden;
  if (typeof g.id !== 'string' || typeof g.title !== 'string' || !obj(g.revs) || !Array.isArray(g.order) || !obj(g.worlds) || !obj(g.strip) || !Array.isArray(g.strip.clips) || !Array.isArray(g.strips)) return no('備份內容不完整。');
  if (g.order.length > MAX_REVS) return no('備份裡的旋律太多了。');
  if (g.order.length !== Object.keys(g.revs).length || new Set(g.order).size !== g.order.length) return no('家族資料對不起來。');
  let count = 0;
  const before = new Set<string>();
  for (const id of g.order) {
    const r = g.revs[id];
    if (!obj(r) || r.id !== id || !obj(r.phrase) || !Array.isArray(r.phrase.notes) || !Array.isArray(r.parents) || !obj(r.op) || !obj(r.lead) || !obj(r.lead.patch) || !Array.isArray(r.tags)) return no('有一條旋律的資料不完整。');
    // parents always come earlier, so the family can have no loop
    if (!r.parents.every((p) => before.has(p))) return no('家族關係有循環或找不到親代。');
    if (!(r.bpm >= 20 && r.bpm <= 400)) return no('有一條旋律的速度不合法。');
    count += r.phrase.notes.length;
    if (count > MAX_NOTES) return no('備份裡的音太多了。');
    if (!r.phrase.notes.every((n) => obj(n) && typeof n.id === 'string') || problems(r.phrase).length) return no(`「${String(r.name).slice(0, 30)}」裡有不合法的音。`);
    before.add(id);
  }
  for (const s of [g.strip, ...g.strips]) for (const c of s.clips) if (!obj(c?.phrase) || !Array.isArray(c.phrase.notes) || problems(c.phrase).length) return no('樂句帶裡有不合法的內容。');
  for (const w of Object.values(g.worlds)) if (!obj(w) || typeof w.id !== 'string' || typeof w.turn !== 'number') return no('環境資料不完整。');
  if (g.sel !== null && !g.revs[g.sel]) return no('找不到選取的旋律。');
  if (!g.worlds[g.world]) return no('找不到使用中的環境。');
  return { ok: true, garden: { ...g, mode: ['garden', 'guide', 'gym'].includes(g.mode) ? g.mode : 'garden' } };
}
