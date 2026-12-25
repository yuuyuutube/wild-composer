/** One piece of work in 07 as plain data, and the pure things the store does with it. Nothing here touches the screen or the sound. */
import { newId } from '@core/domain/ids';
import { fromTimbre, type Instrument } from '@kit/instrument';
import type { Handoff } from '@core/storage/handoff';
import { grooveById } from '@core/domain/grooves';
import { grooveHits, sortNotes, toProject, groundWrf } from '@kit/ground';
import type { Profile } from '@kit/profile';
import { DRUMS, plan, type Plan } from '@kit/play';
import { soundById } from '@sound/library';
import { BAR, mod, tones, type Chord } from '@kit/theory';
import type { Ground, Hit, Lane, Note } from '@kit/types';
import { HIGHEST, LEVEL, LOWEST } from '../model/core';
import { byMethod } from '../model/methods';
import { adopt, emptyGround, FORMAT, readBass, readPlayer } from '../model/project';
import type { Ask, BassProject, Branch, Magnet, Range, Take } from '../model/types';

export { FORMAT };
export const OWN_EXT = '.bass.json', BASS = 'bass-07', ORIG = 'orig';
/** For a hand on the loom: keep to the scale, and move in steps of the grid so a note's own small lateness survives. */
export const HAND: Magnet = { harmony: 'scale', rhythm: 'keep', line: 'free', reach: 'octaves', range: [LOWEST, HIGHEST], target: null };
export interface Work extends BassProject {
  /** The line before the weights leaned it, and where they lean it. null = the weights hang at the middle. */
  lean: { base: Note[]; range: Range } | null;
  /** The member of the family the line came from. */
  head: string | null;
  /** Players who came as files. */
  guests: Profile[];
  /** Where the music came from and may go back to. */
  back?: Handoff['back'];
}
/** An idea to compare: a take, and sometimes new surroundings (bass first, chords later) or another sound. */
export interface Idea extends Take { ground?: Ground; inst?: Instrument }

export const sound = (id: string): Instrument => structuredClone(soundById(id) ?? fromTimbre('roundbass')!);
export const whole = (g: Ground): Range => ({ a: 0, b: g.len });
export const ask = (w: Pick<Work, 'ground' | 'line' | 'magnet' | 'regions'>, range: Range, seed: number, line = w.line): Ask => ({ ground: w.ground, line: pinned(line, w.regions), range, gravity: LEVEL, magnet: w.magnet, seed });

/** A new piece on some music: its own bass if it came with one, else the plainest bass there is. */
export function newWork(ground: Ground, o: { plain?: boolean; back?: Handoff['back'] } = {}): Work {
  const own = !o.plain && ground.bass?.notes.length ? ground.bass : null, g = ground, line = own ? structuredClone(own.notes) as Note[] : g.chords.length || g.melody ? byMethod(ask({ ground: g, line: [], magnet: HAND, regions: [] }, whole(g), 1), 'root')[0]?.notes ?? [] : [];
  const inst = structuredClone(ground.bass?.inst ?? sound('snd-finger-bass')) as Instrument, at = Date.now(), first: Branch = { id: newId('br'), name: own ? '原本的低音' : '最基本的低音', notes: line, inst, parents: [], how: own ? '跟著作品來的' : '一個和弦一個根音', at, fav: false };
  return { format: FORMAT, version: '1.0.0', id: newId('bass'), title: ground.title || '低音', updatedAt: at, ground, line, inst, gain: ground.bass?.gain ?? 0.85, gravity: LEVEL, magnet: HAND, player: null, regions: [], branches: line.length ? [first] : [], log: [], lean: null, head: line.length ? first.id : null, guests: [], ...(o.back ? { back: o.back } : {}) };
}

// ── things that must not move ──
export const within = (t: number, r: Range) => t >= r.a && t < r.b;
/** Notes inside a kept stretch count as locked for every generator. */
export const pinned = (line: Note[], keep: Range[]): Note[] => (keep.length ? line.map((n) => (!n.lock && keep.some((r) => within(n.t, r)) ? { ...n, lock: true } : n)) : line);
/** After a generator: kept stretches are exactly as before (rests too), and lock marks that only came from a stretch are taken off again. */
export function guard(before: Note[], made: Note[], keep: Range[]): Note[] {
  if (!keep.length) return made; const was = new Map(before.map((n) => [n.id, n]));
  const out = made.filter((n) => !keep.some((r) => within(n.t, r))).map((n) => { const wall = keep.filter((r) => r.a > n.t).map((r) => r.a), end = Math.min(Infinity, ...wall); return was.get(n.id) && sameNote(was.get(n.id)!, n) ? was.get(n.id)! : n.t + n.d > end ? { ...n, d: end - n.t } : n; });
  return sortNotes([...out, ...before.filter((n) => keep.some((r) => within(n.t, r)))]);
}
const sameNote = (a: Note, b: Note) => a.t === b.t && a.d === b.d && a.p === b.p;
/** Only this stretch of a candidate. Everything outside, and everything locked, stays to the tick. */
export const splice = (w: Pick<Work, 'line' | 'ground' | 'regions'>, cand: Note[], r: Range): Note[] => guard(w.line, adopt(pinned(w.line, w.regions), { notes: cand }, w.ground, r), w.regions);
export const barsText = (r: Range) => { const a = Math.floor(r.a / BAR) + 1, b = Math.ceil(r.b / BAR); return a === b ? `第 ${a} 小節` : `第 ${a}–${b} 小節`; };

// ── what is heard ──
export type Who = 'mine' | 'orig' | 'none';
export type Part = 'drums' | 'harmony' | 'melody' | 'bass';
/** Backgrounds to try the bass against (§18). They are only for listening: nothing in the work changes. */
export type Scene = 'full' | 'drums' | 'harmony' | 'melody' | 'thin' | 'thick';
export const SCENES: Array<{ id: Scene; name: string; hint: string }> = [{ id: 'full', name: '完整', hint: '所有聲部一起。' }, { id: 'drums', name: '只有鼓', hint: '聽節奏站不站得住。' }, { id: 'harmony', name: '只有和聲', hint: '聽低音怎麼改變和弦。' }, { id: 'melody', name: '只有旋律', hint: '聽兩條線怎麼相處。' }, { id: 'thin', name: '稀疏', hint: '鼓只留大鼓和小鼓，伴奏退到後面。' }, { id: 'thick', name: '密集', hint: '伴奏多疊一層高八度，再加細碎的鼓。' }];
export interface Hearing { who: Who; scene: Scene; mute: Part[]; solo: Part[]; levels: Record<Part, number> }
const thinOut = (hs: Hit[]) => hs.filter((h) => /kick|taiko|snare|clap|brush|rim|snap/i.test(h.s) && h.v > 0.3);
function thicken(g: Ground): { lanes: Lane[]; drums: Hit[] } {
  const more: Lane[] = g.backing.filter((l) => l.notes.length).slice(0, 2).map((l) => ({ ...l, id: `${l.id}-up`, gain: l.gain * 0.55, pan: l.pan ? -l.pan : 0.35, notes: l.notes.map((n) => ({ ...n, id: `${n.id}-up`, p: n.p + 12, v: n.v * 0.8 })) })), has = new Set(g.drums.map((h) => Math.round(h.t / 240))), extra: Hit[] = []; for (let k = 0; k * 240 < g.len; k++) if (!has.has(k)) extra.push({ t: k * 240, s: 'shaker', v: k % 2 ? 0.22 : 0.34 });
  return { lanes: more, drums: [...g.drums, ...extra] };
}
export const bassLane = (notes: Note[], inst: Instrument, gain: number): Lane => ({ id: BASS, name: '低音', role: 'bass', inst, notes, gain, pan: 0 });
/** Everyone on stage. The bass is always the same lane, so switching between basses never restarts anything. */
export function planOf(g: Ground, line: Note[], inst: Instrument, gain: number, h: Hearing): Plan {
  const orig = h.who === 'orig' && g.bass ? g.bass : null, x = h.scene === 'thick' ? thicken(g) : { lanes: [], drums: h.scene === 'thin' ? thinOut(g.drums) : g.drums }, k = h.levels, thin = h.scene === 'thin' ? 0.55 : 1;
  const mel = g.melody ? [{ ...g.melody, gain: g.melody.gain * k.melody }] : [], back = [...g.backing, ...x.lanes].map((l) => ({ ...l, gain: l.gain * k.harmony * thin })), bass = orig ? bassLane(orig.notes, orig.inst, orig.gain * k.bass) : bassLane(line, inst, gain * k.bass);
  const ids: Record<Part, string[]> = { drums: [DRUMS], harmony: back.map((l) => l.id), melody: mel.map((l) => l.id), bass: [BASS] }, off = new Set<Part>([...h.mute, ...(h.who === 'none' ? ['bass' as const] : []), ...({ full: [], thin: [], thick: [], drums: ['harmony', 'melody'], harmony: ['drums', 'melody'], melody: ['drums', 'harmony'] } as Record<Scene, Part[]>)[h.scene]]), solo = h.solo.flatMap((p) => ids[p]);
  // a muted bass stays muted while others are soloed; that is the point of "with and without"
  return plan({ bpm: g.bpm, len: g.len, lanes: [...mel, ...back, bass], drums: x.drums, drumGain: 0.55 * k.drums, mute: [...off].flatMap((p) => ids[p]), solo: h.who === 'none' ? solo.filter((s) => s !== BASS) : solo });
}

/** Chords found for a bass line, played plainly by an electric piano: close voicings that move as little as they can. */
export function withChords(g: Ground, chords: Chord[]): Ground {
  let last: number[] = [57, 62, 65]; const notes: Note[] = [];
  chords.forEach((c, k) => {
    const all = [...new Set(tones(c))], pcs = all.length > 3 ? all.filter((p) => p !== c.root).slice(0, 3) : all, ways = pcs.flatMap((_, i) => [48, 60].map((o) => { let q = o - 1; return [...pcs.slice(i), ...pcs.slice(0, i)].map((pc) => { do q++; while (mod(q) !== pc); return q; }); })).filter((v) => v[0] >= 52 && v[0] <= 64);
    const v = ways.sort((a, b) => a.reduce((s, x, i) => s + Math.abs(x - (last[i] ?? x)), 0) - b.reduce((s, x, i) => s + Math.abs(x - (last[i] ?? x)), 0))[0] ?? last; last = v;
    for (let t = c.start; t < c.start + c.dur; t += BAR) v.forEach((p, i) => notes.push({ id: `ch${k}-${t}-${i}`, t, d: Math.round(Math.min(BAR, c.start + c.dur - t) * 0.94), p, v: 0.52 }));
  });
  return { ...g, chords, chordsFrom: 'written', backing: [{ id: 'chords', name: '和弦', role: 'harmony', inst: sound('snd-tine-ep'), notes, gain: 0.55, pan: 0 }] };
}
/** An empty song with only drums, to start from the groove. */
export function drumRoom(preset: string, bars = 8): Ground { const p = grooveById(preset)!, len = bars * BAR; return { ...emptyGround({ bars, bpm: p.suggestedBpm, title: grooveName(p.id) }), id: `room-${preset}`, key: { root: 9, scale: [0, 2, 3, 5, 7, 9, 10] }, drums: grooveHits(preset, len) }; }
/** The first words of a groove's description: what it feels like, in Chinese. */
export const grooveName = (id: string) => grooveById(id)?.feel.split(/[：，。、]/)[0] ?? id;

// ── leaving ──
export type Cut = 'all' | 'bass' | 'rest';
/** An ordinary WMF work. Every voice that came with the music goes out as it came in; only the bass is new. */
export function projectOf(w: Work, cut: Cut = 'all', role: 'bass' | 'melody' = 'bass') {
  const g = w.ground, b: Lane = { ...bassLane(w.line, w.inst, Math.min(1, w.gain)), role, name: role === 'bass' ? '低音' : '低音旋律' }, others = [...(g.melody ? [g.melody] : []), ...g.backing], lanes = cut === 'bass' ? [b] : cut === 'rest' ? others : [...others, b];
  const r = toProject({ ...g, title: w.title, id: w.id }, lanes, { title: w.title, id: `wild-${w.id}`.slice(0, 80), ...(cut === 'bass' ? { drums: false } : {}) });
  if (g.bass && cut === 'all') r.lost.push('原本的低音（留在 07 的專案檔裡）'); if (w.branches.length > 1) r.lost.push('低音的家族樹（留在 07 的專案檔裡）'); return r;
}
/** The rhythm of the bass alone as a WRF, for stamping in 03. */
export const bassRhythm = (w: Work) => groundWrf({ ...w.ground, id: `${w.id}-r`, title: `${w.title} 低音的節奏`.slice(0, 50), drums: w.line.map((n) => ({ t: n.t, s: 'tomLow' as const, v: n.art === 'ghost' ? n.v * 0.4 : n.v })) });

// ── reading a project file ──
/** The engine checks and repairs the music; here only what the workshop itself adds is read. */
export function readWork(d: unknown): { ok: true; work: Work; warnings: string[] } | { ok: false; why: string } {
  const r = readBass(d); if (!r.ok) return { ok: false, why: r.error }; const x = d as Partial<Work>, p = r.project;
  // the base line goes through the same check by posing as the line of a copy
  const lb = x.lean && Array.isArray(x.lean.base) ? readBass({ ...(d as object), line: x.lean.base, branches: [], regions: [x.lean.range] }) : null, lean = lb?.ok && lb.project.regions[0] ? { base: lb.project.line, range: lb.project.regions[0] } : null;
  return { ok: true, warnings: r.warnings, work: { ...p, lean, gravity: lean ? p.gravity : { ...LEVEL }, head: typeof x.head === 'string' && p.branches.some((b) => b.id === x.head) ? x.head : p.branches.at(-1)?.id ?? null, guests: (Array.isArray(x.guests) ? x.guests : []).flatMap((q) => { const g = readPlayer(q); return g ? [g] : []; }), ...(x.back?.tool ? { back: x.back } : {}) } };
}
export const writeWork = (w: Work) => `${JSON.stringify(w, null, 1)}\n`;
