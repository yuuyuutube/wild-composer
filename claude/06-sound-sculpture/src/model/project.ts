/** The work itself: one sound in the hand, another to compare with, versions that are never overwritten, and a private shelf. */
import { newId } from '@core/domain/ids';
import { child, readInstrument, toPatch, type Instrument } from '@kit/instrument';
import { skinOf, withSkin } from '../library/skins';
import { GENE_IDS, keep, sameGene, takeGene } from './genes';
import { fresh } from './macros';
import { describe } from './params';
import type { Change, GeneId, SoundCard, SoundProject, Version } from './types';

export const FORMAT = 'claude-sound-sculpture', VERSION = '1.0.0', PROJECT_EXT = '.wild-sound.json';
const SEATS = ['melody', 'harmony', 'bass', 'answer'] as const;
export const newProject = (now: Instrument, title = '沒有名字的聲音', at = Date.now()): SoundProject => ({ format: FORMAT, version: VERSION, id: newId('snd'), title, updatedAt: at, now: structuredClone(now), other: null, locks: [], versions: [], cards: [], context: { song: null, seat: 'melody' } });
export const writeProject = (p: SoundProject): string => `${JSON.stringify(p, null, 1)}\n`;
export type ProjectResult = { ok: true; project: SoundProject; /** What had to be repaired, in plain words. Empty = read as written. */ warnings: string[] } | { ok: false; error: string };

const obj = (x: unknown): Record<string, unknown> | null => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : null), str = (x: unknown, d: string, n = 200) => (typeof x === 'string' ? x.slice(0, n) : d), num = (x: unknown, d: number) => (typeof x === 'number' && Number.isFinite(x) ? x : d);
/** Reads a project and repairs what it can. One broken sound never costs you the others. A plain instrument file opens as a new project. */
export function readProject(input: unknown): ProjectResult {
  let x = input; if (typeof x === 'string') { if (x.length > 30_000_000) return { ok: false, error: '檔案太大' }; try { x = JSON.parse(x); } catch { return { ok: false, error: '不是完整的檔案，可能已經損毀' }; } }
  const d = obj(x), w: string[] = []; if (!d) return { ok: false, error: '這不是聲音雕塑的檔案' };
  if (d.format === 'wild-instrument') { const r = readInstrument(d); return r.ok ? { ok: true, project: newProject(r.inst, r.inst.name, num(d.createdAt, 0)), warnings: r.warnings } : r; }
  if (d.format !== FORMAT) return { ok: false, error: '這不是聲音雕塑的檔案' }; const major = /^(\d+)\./.exec(String(d.version))?.[1]; if (major !== '1') return { ok: false, error: `這個檔案的版本是 ${String(d.version)}，這裡只讀得懂 1.x` };
  if (d.version !== VERSION) w.push('這個檔案來自比較新的版本，看不懂的部分會原樣保留');
  const inst = (y: unknown, what: string): Instrument | null => { const r = readInstrument(y); if (r.ok) { r.warnings.forEach((m) => w.push(`${what}：${m}`)); return r.inst; } w.push(`${what}讀不出來，已略過（${r.error}）`); return null; };
  const ids = new Set<string>(), uniq = (id: unknown, p: string) => { let k = str(id, '', 80) || `${p}-${ids.size + 1}`; while (ids.has(k)) k += '+'; ids.add(k); return k; };
  const versions = (y: unknown, what: string): Version[] => (Array.isArray(y) ? y : []).flatMap((v, k): Version[] => { const o = obj(v), i = o && inst(o.inst, `${what}的第 ${k + 1} 個版本`); return o && i ? [{ ...o, id: uniq(o.id, 'v'), name: str(o.name, i.name, 60), at: num(o.at, 0), inst: i }] : []; });
  const vs = versions(d.versions, '歷史'), cards = (Array.isArray(d.cards) ? d.cards : []).flatMap((c, k): SoundCard[] => { const o = obj(c), i = o && inst(o.inst, `收藏的第 ${k + 1} 個聲音`); return o && i ? [{ ...o, key: uniq(o.key, 'card'), inst: i, updatedAt: num(o.updatedAt, 0), fav: o.fav === true, folder: str(o.folder, '', 60), note: str(o.note, '', 4000), versions: versions(o.versions, `「${i.name}」`) }] : []; });
  let now = d.now ? inst(d.now, '手上的聲音') : null; if (!now) { now = structuredClone(vs.at(-1)?.inst ?? cards[0]?.inst ?? null); if (!now) return { ok: false, error: '檔案裡沒有任何讀得出來的聲音' }; w.push(`手上的聲音改用${vs.length ? '最後一個版本' : '收藏裡的第一個'}`); }
  const c = obj(d.context) ?? {}, seat = SEATS.find((s) => s === c.seat) ?? 'melody';
  return { ok: true, warnings: w, project: { ...d, format: FORMAT, version: VERSION, id: str(d.id, '', 80) || newId('snd'), title: str(d.title, now.name, 80), updatedAt: num(d.updatedAt, 0), now, other: d.other ? inst(d.other, '另一手的聲音') : null, locks: GENE_IDS.filter((g) => Array.isArray(d.locks) && d.locks.includes(g)), versions: vs, cards, context: { ...c, song: typeof c.song === 'string' ? c.song : null, seat } } };
}

/** What other tools will not play the same way. Empty = everything travels. */
export function listOfLosses(i: Instrument): string[] { const l = [...toPatch(i).lost]; if (i.play.human > 0.01) l.push('每個音的細小差異'); if (i.layers.filter((x) => x.on).length > 1) l.push('01 到 05 可以播放分層，但不能個別調整每一層'); return l; }

const nextName = (vs: Version[], base: string) => { const used = new Set(vs.map((v) => v.name)); if (!used.has(base)) return base; for (let n = 2; ; n++) if (!used.has(`${base} ${n}`)) return `${base} ${n}`; };
/** Keep the sound in the hand as a new version. Nothing is overwritten; an equal name gets a number. */
export function saveVersion(p: SoundProject, name = p.now.name, at = Date.now()): SoundProject { const used = new Set(p.versions.map((v) => v.id)); let n = p.versions.length + 1; while (used.has(`v-${n}`)) n++; return { ...p, updatedAt: at, versions: [...p.versions, { id: `v-${n}`, name: nextName(p.versions, name.slice(0, 60) || '版本'), at, inst: structuredClone(p.now) }] }; }
/** Take an old version in the hand. If the current sound was never saved it is kept as a version first. */
export function restoreVersion(p: SoundProject, id: string, at = Date.now()): SoundProject { const v = p.versions.find((x) => x.id === id); if (!v) return p; const kept = p.versions.some((x) => describe(x.inst, p.now).length === 0 && x.inst.name === p.now.name), q = kept ? p : saveVersion(p, `${p.now.name}（回去之前）`, at); return { ...q, now: structuredClone(v.inst), updatedAt: at }; }
/** Put the sound on the shelf as its own sound with its own id. The one it came from stays as it is. */
export function saveAs(p: SoundProject, name: string, o: { folder?: string; note?: string; at?: number } = {}): SoundProject {
  const at = o.at ?? Date.now(), inst = withSkin(child(fresh(p.now), '另存', { name: name.slice(0, 60) || p.now.name }), skinOf(p.now)); inst.createdAt = at; if (inst.lineage) inst.lineage = { ...(p.now.lineage ?? inst.lineage), at };
  return { ...p, updatedAt: at, cards: [...p.cards, { key: inst.id, inst, updatedAt: at, fav: false, folder: o.folder ?? '', note: o.note ?? '', versions: [] }] };
}
/** Update a card; what it was goes into that card's own history. */
export const updateCard = (p: SoundProject, key: string, inst: Instrument, at = Date.now()): SoundProject => ({ ...p, updatedAt: at, cards: p.cards.map((c) => (c.key !== key ? c : { ...c, inst: { ...structuredClone(inst), id: c.inst.id }, updatedAt: at, versions: [...c.versions, { id: `v-${c.versions.length + 1}`, name: nextName(c.versions, c.inst.name), at, inst: c.inst }] })) });

export interface Reset { inst: Instrument; changes: Change[] }
/** One gene back to how it was in `origin`; the others stay. A different number of layers is paired up as in `takeGene`. */
export function resetGene(now: Instrument, origin: Instrument, g: GeneId): Reset { if (sameGene(now, origin, g)) return { inst: now, changes: [] }; const same = now.layers.length === origin.layers.length, inst = same ? keep([g], { ...origin, layers: origin.layers.map((l, k) => ({ ...l, id: now.layers[k].id })) }, now) : takeGene(origin, now, g); return { inst, changes: describe(now, inst) }; }
/** Everything back. The name and your notes are yours, so they stay. */
export function resetAll(now: Instrument, origin: Instrument): Reset { const inst: Instrument = { ...structuredClone(origin), id: now.id, name: now.name, lineage: now.lineage, createdAt: now.createdAt, ...(now.note !== undefined ? { note: now.note } : {}) }; return { inst, changes: describe(now, inst) }; }
/** Which genes no longer match the starting point: where a reset would do something. */
export const movedGenes = (now: Instrument, origin: Instrument): GeneId[] => GENE_IDS.filter((g) => !sameGene(now, origin, g));
