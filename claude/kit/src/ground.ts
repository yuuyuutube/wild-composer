/** Ground = the music around a new line. Built from a song written here, from any WMF work, or from a WRF rhythm; and back to WMF without touching the source. Pure. */
import { EXT, type Note as WNote, type Patch, type Project } from '@core/domain/types';
import { expandGroove, grooveById, hitsInRange, isCustomRhythm, expandSettings, type CustomRhythm, type GrooveSettings } from '@core/domain/grooves';
import { harmonyOf } from '@core/harmony/model';
import { backingOf, withBacking } from '@core/harmony/backings';
import { inferRegions } from '@core/harmony/guide';
import { suggestRoles } from '@core/harmony/importBacking';
import { parseWild } from '@core/storage/wmf';
import { rhythmFromWrf, wrfFromGroove } from '@core/storage/wrfBridge';
import type { WrfDoc } from '@core/storage/wrf';
import { fromPatch, fromTimbre, toPatch, type Instrument } from './instrument';
import { BAR, mod, NAMES, type Chord, type Feel, type Key } from './theory';
import type { Ground, Hit, Lane, LaneRole, Note } from './types';

/** Written chords and roles, kept in the WMF so 06–08 read back exactly what was known. */
export const GROUND_EXT = 'claude.wild-composer.ground';
interface GroundExt { v: 1; key: Key; feel: Feel; chords: Chord[]; from: Ground['chordsFrom']; roles: Record<string, LaneRole> }

let nid = 0;
export const noteId = () => `n${Date.now().toString(36)}${(nid++).toString(36)}`;
export const note = (t: number, d: number, p: number, v = 0.75, x: Partial<Note> = {}): Note => ({ id: noteId(), t: Math.round(t), d: Math.max(1, Math.round(d)), p, v, ...x });
export const sortNotes = (ns: Note[]) => [...ns].sort((a, b) => a.t - b.t || a.p - b.p);
/** The part of a line inside [a,b), moved to start at 0. */
export const sliceNotes = (ns: Note[], a: number, b: number): Note[] => ns.flatMap((n) => { const s = Math.max(a, n.t), e = Math.min(b, n.t + n.d); return e - s < 15 ? [] : [{ ...n, t: s - a, d: e - s, ...(n.c && s > n.t ? { c: undefined } : {}) }]; });

// ── WMF ⇄ notes ──
const NOTE_KEY = 'art';
export const fromWNotes = (ns: WNote[]): Note[] => sortNotes(ns.map((n) => { const own = n.extensions?.[EXT] as { art?: Note['art'] } | undefined; return { id: n.id, t: n.startTick, d: n.durationTicks, p: n.pitch, v: n.velocity, ...(n.pitchCurve?.length ? { c: n.pitchCurve.map((c): [number, number] => [c.tickOffset, c.semitones]) } : {}), ...(own?.art ? { art: own.art } : {}), ...(n.extensions ? { x: n.extensions } : {}) }; }));
export const toWNotes = (ns: Note[], trackId: string): WNote[] => sortNotes(ns).map((n) => { const x = { ...(n.x ?? {}) } as Record<string, unknown>; if (n.art) x[EXT] = { ...((x[EXT] as object) ?? {}), [NOTE_KEY]: n.art }; return { id: n.id, trackId, startTick: Math.round(n.t), durationTicks: Math.max(1, Math.round(n.d)), pitch: n.p, velocity: Math.min(1, Math.max(0, n.v)), ...(n.c?.length ? { pitchCurve: curveOk(n.c, n.d) } : {}), ...(Object.keys(x).length ? { extensions: x } : {}) }; });
/** WMF wants curve points inside the note, in order, starting at 0. */
const curveOk = (c: Array<[number, number]>, d: number) => { const out: Array<{ tickOffset: number; semitones: number }> = []; for (const [t, s] of [...c].sort((a, b) => a[0] - b[0])) { const o = Math.min(Math.round(d), Math.max(0, Math.round(t))); if (!out.length && o > 0) out.push({ tickOffset: 0, semitones: s }); if (out.at(-1)?.tickOffset !== o) out.push({ tickOffset: o, semitones: s }); } return out; };

/** Which voice is what, as a suggestion: the person can change it. */
export interface Voices { melody: string | null; bass: string | null; backing: string[] }
export function suggestVoices(p: Project): Voices {
  const own = (p.extensions?.[GROUND_EXT] as GroundExt | undefined)?.roles ?? {}, h = harmonyOf(p), back = new Set([...(backingOf(p)?.trackIds ?? []), ...suggestRoles(p).backing]), has = p.tracks.filter((t) => p.notes.some((n) => n.trackId === t.id));
  const mean = (id: string) => { const ps = p.notes.filter((n) => n.trackId === id).map((n) => n.pitch); return ps.reduce((a, b) => a + b, 0) / Math.max(1, ps.length); };
  const chordal = (id: string) => { const ns = p.notes.filter((n) => n.trackId === id), at = new Set(ns.map((n) => n.startTick)); return ns.length / Math.max(1, at.size) > 1.5; };
  const bass = has.find((t) => own[t.id] === 'bass') ?? has.find((t) => t.id === h?.bassTrackId) ?? has.find((t) => /低音|bass|貝斯/i.test(t.name) && mean(t.id) < 58) ?? has.filter((t) => mean(t.id) < 50 && !chordal(t.id)).sort((a, b) => mean(a.id) - mean(b.id))[0] ?? null;
  const melody = has.find((t) => own[t.id] === 'melody') ?? has.filter((t) => t !== bass && !back.has(t.id) && !chordal(t.id)).sort((a, b) => mean(b.id) - mean(a.id))[0] ?? null;
  return { melody: melody?.id ?? null, bass: bass?.id ?? null, backing: has.filter((t) => t !== melody && t !== bass).map((t) => t.id) };
}
/** Chords by looking at 02's own data first, then at what sounds. */
export function chordsOf(p: Project, ids: string[]): { chords: Chord[]; from: Ground['chordsFrom'] } {
  const own = p.extensions?.[GROUND_EXT] as GroundExt | undefined;
  if (own?.v === 1 && Array.isArray(own.chords) && own.chords.length && own.chords.every((c) => Number.isFinite(c.root) && Array.isArray(c.ints))) return { chords: own.chords, from: own.from };
  const h = harmonyOf(p);
  if (h?.regions.length) return { chords: fill(h.regions.map((r): Chord => { const root = mod(Math.round(r.root)), ints = [...new Set(r.swatch.intervals.map((i) => Math.round(i)))].sort((a, b) => a - b); return { sym: symOf(root, ints), root, bass: r.bass !== null ? mod(Math.round(r.bass)) : root, ints, start: r.start, dur: r.dur }; }), p.lengthTicks), from: 'work' };
  const ns = p.notes.filter((n) => ids.includes(n.trackId)); if (!ns.length) return { chords: [], from: 'none' };
  const rs = inferRegions(ns, p.lengthTicks, ids, BAR / 2), low = (a: number, b: number) => ns.filter((n) => n.startTick < b && n.startTick + n.durationTicks > a).sort((x, y) => x.pitch - y.pitch)[0];
  const cs = rs.flatMap((r): Chord[] => { const pcs = [...new Set(r.core.map((x) => mod(Math.round(x))))]; if (pcs.length < 2) return []; const b = mod(Math.round(low(r.startTick, r.endTick)?.pitch ?? pcs[0])), best = guess(pcs, b); return [{ ...best, bass: b, start: r.startTick, dur: r.endTick - r.startTick }]; });
  const merged: Chord[] = []; for (const c of cs) { const l = merged.at(-1); if (l && l.sym === c.sym && l.start + l.dur === c.start) l.dur += c.dur; else merged.push({ ...c }); }
  return merged.length ? { chords: fill(merged, p.lengthTicks), from: 'guess' } : { chords: [], from: 'none' };
}
const SHAPES: Array<[string, number[]]> = [['', [0, 4, 7]], ['m', [0, 3, 7]], ['7', [0, 4, 7, 10]], ['maj7', [0, 4, 7, 11]], ['m7', [0, 3, 7, 10]], ['6', [0, 4, 7, 9]], ['m6', [0, 3, 7, 9]], ['sus4', [0, 5, 7]], ['sus2', [0, 2, 7]], ['m7b5', [0, 3, 6, 10]], ['dim7', [0, 3, 6, 9]], ['maj9', [0, 4, 7, 11, 14]], ['m9', [0, 3, 7, 10, 14]], ['9', [0, 4, 7, 10, 14]], ['add9', [0, 4, 7, 14]], ['5', [0, 7]]];
function guess(pcs: number[], bass: number): Pick<Chord, 'sym' | 'root' | 'ints'> {
  let best = { s: -99, root: bass, q: SHAPES[15] };
  for (let r = 0; r < 12; r++) for (const q of SHAPES) { const t = q[1].map((i) => mod(r + i)), hit = pcs.filter((x) => t.includes(x)).length, s = hit * 2 - (pcs.length - hit) * 2 - (t.length - hit) * 1.4 + (r === bass ? 1.1 : 0) - (q[1].length - 3) * 0.1; if (s > best.s) best = { s, root: r, q }; }
  return { sym: `${NAMES[best.root]}${best.q[0]}`, root: best.root, ints: best.q[1] };
}
export const symOf = (root: number, ints: number[]) => { const k = [...new Set(ints.map((i) => mod(i)))].sort((a, b) => a - b).join(); const q = SHAPES.find((s) => [...new Set(s[1].map((i) => mod(i)))].sort((a, b) => a - b).join() === k); return `${NAMES[mod(root)]}${q ? q[0] : ''}`; };
/** No gaps: a chord lasts until the next one; the first one also covers what comes before it. */
function fill(cs: Chord[], len: number): Chord[] { const s = [...cs].sort((a, b) => a.start - b.start); return s.map((c, i) => { const a = i ? c.start : 0, b = s[i + 1]?.start ?? len; return { ...c, start: a, dur: Math.max(1, b - a) }; }); }

const lanesOf = (p: Project, ids: string[], role: LaneRole): Lane[] => ids.flatMap((id) => { const t = p.tracks.find((x) => x.id === id), pa = t && p.patches.find((x) => x.id === t.patchId); return t && pa ? [{ id: t.id, name: t.name, role, inst: fromPatch(pa), notes: fromWNotes(p.notes.filter((n) => n.trackId === id)), gain: t.gain, pan: 0 }] : []; });
/** Drums of a WMF work (its groove companion), as plain hits over the whole length. */
export function drumsOf(p: Project): Hit[] { const g = (p.extensions?.[EXT] as { groove?: Partial<GrooveSettings> & { on?: boolean } } | undefined)?.groove; if (!g?.on) return []; const e = expandSettings({ preset: 'velvet', variant: 0, swing: null, density: 1, dynamics: 0.5, ...g }); return e ? loopHits(e, p.lengthTicks) : []; }
const loopHits = (e: { lengthTicks: number; hits: Array<{ tick: number; voice: Hit['s']; vel: number }> }, len: number): Hit[] => hitsInRange(e, 0, len).map((h) => ({ t: h.at, s: h.voice, v: h.vel }));
export const grooveHits = (preset: string, len: number, variant = 0): Hit[] => { const g = grooveById(preset); return g ? loopHits(expandGroove(g, { variant, swing: null, density: 1, dynamics: 0.5 }), len) : []; };
export const wrfHits = (d: WrfDoc, len: number): Hit[] => loopHits(rhythmFromWrf(d), len);

export function groundOf(p: Project, v: Voices = suggestVoices(p), from: Ground['from'] = { kind: 'file' }): Ground {
  const own = p.extensions?.[GROUND_EXT] as GroundExt | undefined, back = lanesOf(p, v.backing, 'harmony'), bass = v.bass ? lanesOf(p, [v.bass], 'bass')[0] ?? null : null, { chords, from: cf } = chordsOf(p, [...v.backing, ...(v.bass ? [v.bass] : [])]);
  const a = p.assistance, scale = a.scaleIntervals?.length ? a.scaleIntervals : [0, 2, 4, 5, 7, 9, 11];
  return { id: `ground-${p.id}`, title: p.title, bpm: p.tempoBpm, len: p.lengthTicks, feel: own?.feel ?? 'straight', key: own?.key ?? parentKey({ root: a.rootPitchClass, scale }, chords), chords, chordsFrom: cf, drums: drumsOf(p), melody: v.melody ? lanesOf(p, [v.melody], 'melody')[0] ?? null : null, backing: back, bass, from: { ...from, src: JSON.stringify(p) } };
}
/** 01 starts people on five notes; for writing lines use the seven-note scale it belongs to, choosing the one the chords agree with. */
export function parentKey(k: Key, chords: Chord[]): Key {
  if (k.scale.length >= 7 && k.scale.length < 12) return k; const minor = k.scale.includes(3) && !k.scale.includes(4);
  const tryer = minor ? [[0, 2, 3, 5, 7, 8, 10], [0, 2, 3, 5, 7, 9, 10]] : [[0, 2, 4, 5, 7, 9, 11], [0, 2, 4, 5, 7, 9, 10]], fit = (s: number[]) => chords.reduce((n, c) => n + c.ints.filter((i) => s.includes(mod(c.root + i - k.root))).length * c.dur, 0);
  return { root: k.root, scale: tryer.sort((a, b) => fit(b) - fit(a))[0] };
}
/** Only a rhythm: an empty ground to write on. */
export function groundFromRhythm(d: WrfDoc, bars = Math.max(4, d.lengthTicks / BAR)): Ground { const len = bars * BAR; return { id: `ground-${d.id}`, title: d.title || '節奏', bpm: d.tempoBpm, len, feel: 'straight', key: { root: 0, scale: [0, 2, 3, 5, 7, 9, 10] }, chords: [], chordsFrom: 'none', drums: wrfHits(d, len), melody: null, backing: [], bass: null, from: { kind: 'file' } }; }
/** [a,b) of the surroundings. */
export function sliceGround(g: Ground, a: number, b: number): Ground { const l = (x: Lane): Lane => ({ ...x, notes: sliceNotes(x.notes, a, b) }); return { ...g, id: `${g.id}@${a}-${b}`, len: b - a, chords: g.chords.flatMap((c) => { const s = Math.max(a, c.start), e = Math.min(b, c.start + c.dur); return e > s ? [{ ...c, start: s - a, dur: e - s }] : []; }), drums: g.drums.filter((h) => h.t >= a && h.t < b).map((h) => ({ ...h, t: h.t - a })), melody: g.melody && l(g.melody), backing: g.backing.map(l), bass: g.bass && l(g.bass), from: { kind: 'none' } }; }

// ── a song written in this repo ──
export interface SongDef {
  id: string; title: string; style: string; bpm: number; feel: Feel; key: Key;
  /** "Dm9 | G13 | …", one entry per bar. */
  chords: string; groove: { preset: string; variant?: number };
}

/** Lanes → an ordinary WMF work. Sounds travel as patches that 01–05 can play; `lost` says what they cannot reproduce. */
export function toProject(g: Ground, lanes: Lane[], o: { title?: string; id?: string; drums?: boolean; lock?: string[] } = {}): { project: Project; lost: string[] } {
  const src = g.from.src ? parseWild(g.from.src).project ?? null : null, lost = new Set<string>(), patches: Patch[] = [], tid = new Set<string>();
  const uniq = (id: string) => { let x = id.replace(/[^\w.-]/g, '-') || 'track', k = 2; while (tid.has(x)) x = `${id}-${k++}`; tid.add(x); return x; };
  const seen = new Set<string>(), made = lanes.map((l) => {
    // a voice that came from the source keeps its own patch when the sound was not changed
    const st = src?.tracks.find((t) => t.id === l.id), sp = st && src!.patches.find((x) => x.id === st.patchId);
    let patch: Patch; if (sp && JSON.stringify(fromPatch(sp).layers.map((x) => ({ ...x, id: '' }))) === JSON.stringify(l.inst.layers.map((x) => ({ ...x, id: '' }))) && JSON.stringify(fromPatch(sp).fx) === JSON.stringify(l.inst.fx)) patch = sp; else { const r = toPatch(l.inst); patch = r.patch; r.lost.forEach((x) => lost.add(`${l.name}：${x}`)); }
    if (!patches.some((x) => x.id === patch.id)) patches.push(patch); const id = uniq(l.id);
    const notes = toWNotes(l.notes.filter((n) => n.t < g.len).map((n) => ({ ...n, d: Math.min(n.d, g.len - n.t) })), id).map((n) => { let k = n.id, i = 2; while (seen.has(k)) k = `${n.id}-${i++}`; seen.add(k); return { ...n, id: k }; });
    return { track: { id, name: l.name.slice(0, 80) || '聲部', patchId: patch.id, gain: Math.min(1, l.gain) }, notes, role: l.role };
  });
  if (lanes.some((l) => l.pan)) lost.add('聲部的左右位置');
  const drums = o.drums !== false && g.drums.length ? customRhythm(g) : null, own: GroundExt = { v: 1, key: g.key, feel: g.feel, chords: g.chords, from: g.chordsFrom, roles: Object.fromEntries(made.map((m) => [m.track.id, m.role])) };
  const ext = { ...((src?.extensions?.[EXT] as Record<string, unknown>) ?? {}) }; if (drums) ext.groove = { on: true, volume: 0.55, preset: 'velvet', variant: 0, swing: null, density: 1, dynamics: 0.5, rhythm: drums }; else if (o.drums === false) delete ext.groove;
  let p: Project = { format: 'wild-music', version: '0.1.0', kind: 'melody', id: o.id ?? `w-${g.id}`.slice(0, 80), title: (o.title ?? g.title).slice(0, 200) || '作品', ppq: 960, tempoBpm: g.bpm, meter: [4, 4], lengthTicks: g.len, tracks: made.map((m) => m.track), patches, notes: made.flatMap((m) => m.notes), strokes: [], assistance: src?.assistance ?? { mode: 'greenhouse', pitchSnap: 'scale', timeSnapTicks: 240, rootPitchClass: g.key.root, scaleIntervals: g.key.scale }, extensions: { ...(src?.extensions ?? {}), [EXT]: ext, [GROUND_EXT]: own } };
  const lock = (o.lock ?? []).filter((id) => p.tracks.some((t) => t.id === id)); if (lock.length) p = withBacking(p, { version: 1, trackIds: lock, source: 'import', title: g.title }); else if (backingOf(p) && !backingOf(p)!.trackIds.every((id) => p.tracks.some((t) => t.id === id))) p = withBacking(p, null);
  return { project: p, lost: [...lost] };
}
/** The drums as a rhythm every tool plays exactly (with its WRF document inside). */
export function customRhythm(g: Ground): CustomRhythm {
  const len = Math.ceil(g.len / BAR) * BAR, r: CustomRhythm = { title: `${g.title}的鼓`.slice(0, 60), lengthTicks: len, hits: g.drums.map((h) => ({ tick: Math.round(h.t), voice: h.s, vel: h.v })), source: g.title };
  const wrf = wrfFromGroove({ preset: 'velvet', variant: 0, swing: null, density: 1, dynamics: 0.5, rhythm: r }, g.bpm, `wrf-${g.id}`.slice(0, 80), r.title); return isCustomRhythm(r) && wrf ? { ...r, wrf } : r;
}
export const groundWrf = (g: Ground): WrfDoc | null => (g.drums.length ? (customRhythm(g).wrf as WrfDoc | undefined) ?? null : null);
export const allLanes = (g: Ground): Lane[] => [...(g.melody ? [g.melody] : []), ...g.backing, ...(g.bass ? [g.bass] : [])];
export const timbre = (id: string): Instrument => { const i = fromTimbre(id); if (!i) throw new Error(`no timbre ${id}`); return i; };
