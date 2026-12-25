/** The project file: everything needed to go on tomorrow. Reading repairs what it can, says what it did, and never throws. */
import { BAR, MAJOR, mod, type Chord } from '@kit/theory';
import { sortNotes, timbre } from '@kit/ground';
import { readInstrument, type Instrument } from '@kit/instrument';
import { readProfile, type Profile } from '@kit/profile';
import type { Art, Ground, Hit, Lane, LaneRole, Note } from '@kit/types';
import { clamp, commit, inRange, kept, LEVEL, MAGNET, mine, type Draft } from './core';
import { GRAVITIES } from './gravity';
import type { Ask, BassProject, Branch, Gravity, Magnet, Range, Take } from './types';

export const FORMAT = 'claude-bass-weaver', VERSION = '1.0.0', EXT = '.claude-bass.json';
/** The kit's own round bass; pass a 06 sound to start with another. */
export const plainBass = (): Instrument => timbre('roundbass');
/** An empty four-bar room for starting from nothing: a key, a pulse, no chords. */
export const emptyGround = (o: { bars?: number; bpm?: number; title?: string } = {}): Ground => ({ id: 'empty', title: o.title ?? '新的低音', bpm: o.bpm ?? 96, len: (o.bars ?? 4) * BAR, feel: 'straight', key: { root: 0, scale: [...MAJOR] }, chords: [], chordsFrom: 'none', drums: [], melody: null, backing: [], bass: null, from: { kind: 'none' } });
/** A new project. `id` and `at` come from the caller, so the same call gives the same file. A bass that came with the music is offered as the starting line. */
export const newProject = (ground: Ground, o: { id: string; at: number; title?: string; inst?: Instrument }): BassProject => ({ format: FORMAT, version: VERSION, id: o.id, title: o.title ?? (ground.title || '新的低音'), updatedAt: o.at, ground: structuredClone(ground), line: structuredClone(ground.bass?.notes ?? []), inst: structuredClone(o.inst ?? ground.bass?.inst ?? plainBass()), gain: ground.bass?.gain ?? 1, gravity: { ...LEVEL }, magnet: structuredClone(MAGNET), player: null, regions: [], branches: [], log: [] });
/** What the engine needs, taken from a project. */
export const askOf = (p: BassProject, range: Range = { a: 0, b: p.ground.len }, seed = 1): Ask => ({ ground: p.ground, line: p.line, range, gravity: p.gravity, magnet: p.magnet, seed });

/** Takes only a part of a candidate (or all of it). Locked notes and everything outside `part` stay as they are. */
export function adopt(line: Note[], t: Pick<Take, 'notes'>, ground: Ground, part: Range = { a: 0, b: ground.len }): Note[] {
  const a = { ground, line, range: part }, held = new Set(kept(a).map((n) => n.id)); return commit(a, t.notes.filter((n) => inRange(n, part) && !held.has(n.id) && !n.lock).map((n): Draft => ({ ...n, keep: true })), 'new');
}
const LOG = 400;
/** Remembers a choice. Only facts about this project: no score, no profile of the person. */
export const remember = (p: BassProject, x: BassProject['log'][number]): BassProject => ({ ...p, updatedAt: x.at, log: [...p.log, x].slice(-LOG) });
/** A phrase used before, moved to the start of time, for another song or tool to quote. */
export const quote = (p: Pick<BassProject, 'line'>, r: Range): Note[] => { const a = { ground: { len: r.b } as Ground, line: p.line, range: r }; return [...mine(a), ...kept(a).filter((n) => inRange(n, r))].sort((x, y) => x.t - y.t).map(({ lock: _, ...n }) => ({ ...n, t: n.t - r.a, d: Math.min(n.d, r.b - n.t) })); };

export const write = (p: BassProject): string => `${JSON.stringify(p, null, 1)}\n`;
export type ReadProject = { ok: true; project: BassProject; warnings: string[] } | { ok: false; error: string };
type Any = Record<string, unknown>;
const obj = (x: unknown): Any | null => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Any) : null), arr = (x: unknown): unknown[] => (Array.isArray(x) ? x : []), num = (x: unknown, d: number, lo = -Infinity, hi = Infinity) => (typeof x === 'number' && Number.isFinite(x) ? clamp(x, lo, hi) : d), str = (x: unknown, d: string, max = 200) => (typeof x === 'string' && x ? x.slice(0, max) : d), one = <T extends string>(x: unknown, xs: readonly T[], d: T): T => (xs.includes(x as T) ? (x as T) : d);
const ARTS: Art[] = ['legato', 'staccato', 'accent', 'ghost', 'mute', 'slap', 'slide', 'fall'], ROLES: LaneRole[] = ['melody', 'answer', 'harmony', 'bass', 'pad', 'rhythm', 'fx'];
const MAX_NOTES = 20000, MAX_LEN = 1024 * BAR;

function notes(x: unknown, mono: boolean, say: (s: string) => void, len = Infinity): Note[] {
  const ids = new Set<string>(); let lost = 0, k = 0; const all = arr(x), out = all.slice(0, MAX_NOTES).flatMap((v): Note[] => {
    const n = obj(v), t = num(n?.t, NaN), d = num(n?.d, NaN), p = num(n?.p, NaN); if (!n || !Number.isFinite(t) || !Number.isFinite(d) || !Number.isFinite(p) || t < 0 || t >= len || d <= 0 || p < 0 || p > 127) { lost++; return []; }
    let id = str(n.id, ''); while (!id || ids.has(id)) id = `r${(k++).toString(36)}`; ids.add(id); const c = arr(n.c).filter((q): q is [number, number] => Array.isArray(q) && Number.isFinite(q[0]) && Number.isFinite(q[1])).map((q): [number, number] => [q[0], clamp(q[1], -48, 48)]);
    return [{ id, t: Math.round(t), d: Math.max(1, Math.round(d)), p, v: num(n.v, 0.75, 0, 1), ...(c.length ? { c } : {}), ...(ARTS.includes(n.art as Art) ? { art: n.art as Art } : {}), ...(n.lock === true ? { lock: true } : {}), ...(obj(n.x) ? { x: n.x as Any } : {}) }];
  });
  lost += Math.max(0, all.length - MAX_NOTES); if (lost) say(`${lost} 個音讀不出來，已經略過。`); const s = sortNotes(out); if (!mono) return s;
  // one bass plays one note at a time; a damaged overlap is trimmed, never a locked note's start
  const r: Note[] = []; let cut = 0; for (const n of s) { const q = r.at(-1); if (q && q.t === n.t) { cut++; if (n.lock && !q.lock) r[r.length - 1] = n; continue; } if (q && q.t + q.d > n.t) { cut++; r[r.length - 1] = { ...q, d: n.t - q.t }; } r.push(n); } if (cut) say(`${cut} 個疊在一起的音已經分開。`); return r;
}
function inst(x: unknown, say: (s: string) => void, what: string): Instrument { const r = readInstrument(x); if (r.ok) { r.warnings.forEach((w) => say(`${what}：${w}`)); return r.inst; } say(`${what}的音色讀不出來，先換成內建的低音。`); return plainBass(); }
function lane(x: unknown, role: LaneRole, say: (s: string) => void, len: number): Lane | null { const l = obj(x); if (!l) return null; const name = str(l.name, role === 'melody' ? '主旋律' : role === 'bass' ? '低音' : '伴奏'); return { id: str(l.id, `lane-${role}`), name, role: one(l.role, ROLES, role), inst: inst(l.inst, say, `「${name}」`), notes: notes(l.notes, false, say, len), gain: num(l.gain, 1, 0, 4), pan: num(l.pan, 0, -1, 1) }; }
function ground(x: unknown, say: (s: string) => void): Ground | null {
  const g = obj(x); if (!g) return null; const len = num(g.len, 0, 0, MAX_LEN); if (len < 1) return null; const base = emptyGround(), k = obj(g.key), scale = arr(k?.scale).filter((s): s is number => Number.isInteger(s)).map((s) => mod(s));
  const L = Math.round(len), raw = arr(g.chords), fine = raw.flatMap((v): Chord[] => { const c = obj(v), ints = arr(c?.ints).filter((i): i is number => Number.isInteger(i)); if (!c || !ints.length || !Number.isFinite(c.root) || !Number.isFinite(c.start) || !(num(c.dur, 0) > 0)) return []; const root = mod(Math.round(c.root as number)); return [{ sym: str(c.sym, '?', 24), root, bass: Number.isFinite(c.bass) ? mod(Math.round(c.bass as number)) : root, ints, start: Math.round(c.start as number), dur: Math.round(c.dur as number) }]; }).filter((c) => c.start < L && c.start + c.dur > 0).sort((p, q) => p.start - q.start);
  // the engine expects chords to follow each other without holes
  const chords = fine.filter((c, i) => !i || c.start > fine[i - 1].start).map((c, i, l) => { const s = i ? c.start : 0; return { ...c, start: s, dur: (l[i + 1]?.start ?? L) - s }; }); if (fine.length < raw.length) say(`${raw.length - fine.length} 個和弦讀不出來，前一個和弦會延長補上。`);
  return { id: str(g.id, 'ground'), title: str(g.title, base.title), bpm: num(g.bpm, 96, 20, 400), len: L, feel: one(g.feel, ['straight', 'swing', 'soft'] as unknown as Array<Ground['feel']>, 'straight'), key: { root: mod(Math.round(num(k?.root, 0))), scale: scale.length >= 3 ? [...new Set(scale)].sort((p, q) => p - q) : [...MAJOR] }, chords, chordsFrom: chords.length ? one(g.chordsFrom, ['written', 'work', 'guess', 'none'] as const, 'guess') : 'none',
    drums: arr(g.drums).flatMap((v): Hit[] => { const h = obj(v); return h && Number.isFinite(h.t) && typeof h.s === 'string' && (h.t as number) >= 0 && (h.t as number) < L ? [{ t: h.t as number, s: h.s as Hit['s'], v: num(h.v, 0.7, 0, 1) }] : []; }), melody: lane(g.melody, 'melody', say, L), backing: arr(g.backing).map((l) => lane(l, 'harmony', say, L)).filter((l): l is Lane => !!l), bass: lane(g.bass, 'bass', say, L), from: ((f) => (f && ['song', 'file', 'tool', 'none'].includes(f.kind as string) ? { kind: f.kind as Ground['from']['kind'], ...(typeof f.tool === 'string' ? { tool: f.tool } : {}), ...(typeof f.key === 'string' ? { key: f.key } : {}), ...(typeof f.src === 'string' ? { src: f.src } : {}) } : { kind: 'none' }))(obj(g.from)) };
}
/** Reads text or parsed JSON. Damage outside the notes is replaced by defaults and reported; a file without music underneath is refused. */
export function readBass(input: unknown): ReadProject {
  let d: Any | null; try { d = obj(typeof input === 'string' ? JSON.parse(input) : input); } catch { return { ok: false, error: '檔案讀不出來，可能已經損毀。' }; }
  if (!d || d.format !== FORMAT) return { ok: false, error: '這不是低音編織的專案。' }; const major = Number(String(d.version ?? '').split('.')[0]); if (major > 1) return { ok: false, error: '這個檔案來自比較新的版本，這裡還讀不了。' };
  const said: string[] = [], say = (s: string) => { if (!said.includes(s)) said.push(s); }, g = ground(d.ground, say); if (!g) return { ok: false, error: '檔案裡沒有曲子的長度，沒辦法打開。' }; if (major !== 1) say('檔案沒有寫版本，當成第一版來讀。');
  const range = (x: unknown): Range[] => { const r = obj(x), a = num(r?.a, NaN, 0, g.len), b = num(r?.b, NaN, 0, g.len); return b > a ? [{ a, b }] : []; }, gv = obj(d.gravity), m = obj(d.magnet), seen = new Set<string>(), span = arr(m?.range);
  const branches = arr(d.branches).flatMap((x, i): Branch[] => { const b = obj(x); if (!b) return []; const id = str(b.id, `b${i}`); if (seen.has(id)) return []; seen.add(id); return [{ id, name: str(b.name, '分支'), notes: notes(b.notes, true, say, g.len), inst: inst(b.inst, say, `「${str(b.name, '分支')}」`), parents: arr(b.parents).filter((p): p is string => typeof p === 'string'), how: typeof b.how === 'string' ? b.how.slice(0, 200) : '', at: num(b.at, 0), fav: b.fav === true }]; });
  const project: BassProject = { format: FORMAT, version: VERSION, id: str(d.id, 'bass'), title: str(d.title, g.title), updatedAt: num(d.updatedAt, 0), ground: g, line: notes(d.line, true, say, g.len), inst: inst(d.inst, say, '低音'), gain: num(d.gain, 1, 0, 4),
    gravity: Object.fromEntries(GRAVITIES.map((x) => [x.id, num(gv?.[x.id], 0.5, 0, 1)])) as Gravity,
    magnet: { harmony: one(m?.harmony, ['root', 'chord', 'scale', 'chromatic', 'free'] as const, MAGNET.harmony), rhythm: one(m?.rhythm, ['beat', 'kick', 'answer', 'sync', 'keep', 'free'] as const, MAGNET.rhythm), line: one(m?.line, ['step', 'repeat', 'leap', 'direction', 'target', 'free'] as const, MAGNET.line), reach: one(m?.reach, ['low', 'range', 'octaves', 'high'] as const, MAGNET.reach), range: ((lo, hi): Magnet['range'] => (hi - lo >= 5 ? [lo, hi] : [...MAGNET.range]))(num(span[0], 28, 0, 127), num(span[1], 55, 0, 127)), target: typeof m?.target === 'number' && Number.isFinite(m.target) ? clamp(m.target, 0, 127) : null },
    player: typeof d.player === 'string' ? d.player : null, regions: arr(d.regions).flatMap(range), branches,
    log: arr(d.log).flatMap((x): BassProject['log'] => { const l = obj(x), r = range(l?.range)[0]; return l && r && ['took', 'passed', 'edited'].includes(l.what as string) ? [{ at: num(l.at, 0), what: l.what as 'took', name: str(l.name, ''), ...(typeof l.by === 'string' ? { by: l.by } : {}), range: r }] : []; }).slice(-LOG) };
  return { ok: true, project, warnings: said };
}
/** A player from a file, for `perform`. Same check as every other tool. */
export const readPlayer = (x: unknown): Profile | null => { const r = readProfile(x); return r.ok ? r.profile : null; };
