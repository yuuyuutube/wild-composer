/** Garden ⇄ the shared files: WMF (melody, with or without its world), WRF (drums), and what comes in from the other tools. */
import { backingOf, withBacking } from '@core/harmony/backings';
import { harmonyOf } from '@core/harmony/model';
import { suggestRoles } from '@core/harmony/importBacking';
import { EXT, type Note, type Project } from '@core/domain/types';
import { returnInfoOf, RETURN_EXT, withReturnInfo } from '@core/storage/collageReturn';
import { rhythmFromWrf, wrfFromGroove, wrfOfRhythm } from '@core/storage/wrfBridge';
import type { WrfDoc } from '@core/storage/wrf';
import { DEFAULT_RF, onsetsOf, rhythmToMelody, type RfConfig } from '@rhythm/model/melody';
import type { Pattern } from '@rhythm/model/types';
import type { Garden, Lead, Rev } from './garden';
import { lineage } from './garden';
import { leafId, phrase, sortLeaves, type Leaf, type Phrase } from './model';
import { slice } from './transform';
import { backingFor, grooveOf, groundOf, worldById, type World } from './worlds';

export const GARDEN_EXT = 'claude.wild-composer.garden';

export function toNotes(p: Phrase, trackId: string): Note[] {
  return p.notes.map((n) => ({ id: n.id, trackId, startTick: n.s, durationTicks: n.d, pitch: n.p, velocity: n.v, ...(n.c?.length ? { pitchCurve: n.c } : {}), ...(n.x ? { extensions: n.x } : {}) }));
}
export function fromNotes(ns: Note[], len: number): Phrase {
  return { len, notes: sortLeaves(ns.map((n): Leaf => ({ id: n.id, s: n.startTick, d: n.durationTicks, p: n.pitch, v: n.velocity, ...(n.pitchCurve ? { c: n.pitchCurve } : {}), ...(n.extensions ? { x: n.extensions } : {}) }))) };
}
export const assistanceOf = (w: World): Project['assistance'] => {
  if (w.mine) return w.mine.project.assistance;
  const d = worldById(w.id), g = groundOf(w);
  return { mode: d.free ? 'zero-gravity' : 'greenhouse', pitchSnap: d.free ? 'off' : 'scale', timeSnapTicks: 240, rootPitchClass: g.tonic, scaleIntervals: [...new Set(d.scale.map((x) => (x - d.tonic + 12) % 12))].sort((a, b) => a - b) };
};

/** A melody as an ordinary WMF project. */
export function leadProject(ph: Phrase, lead: Lead, bpm: number, w: World, title: string, id: string): Project {
  return {
    format: 'wild-music', version: '0.1.0', kind: 'melody', id, title: title.slice(0, 200) || '旋律', ppq: 960, tempoBpm: bpm, meter: [4, 4], lengthTicks: ph.len,
    tracks: [{ id: 'lead', name: lead.name || '主旋律', patchId: lead.patch.id, gain: lead.gain }],
    patches: [lead.patch], notes: toNotes(ph, 'lead'), strokes: [], assistance: assistanceOf(w),
  };
}
/** Melody + the world's voices (02 chords stay editable; the backing is marked so 01 locks it). */
export function withWorld(p: Project, w: World): Project {
  const b = backingFor(w, p.lengthTicks, p.tempoBpm);
  if (!b.tracks.length) return p;
  const tid = new Map(b.tracks.map((t) => [t.id, t.id === 'lead' || p.tracks.some((x) => x.id === t.id) ? `world-${t.id}` : t.id]));
  const pid = new Map(b.patches.map((x) => { const same = p.patches.find((q) => q.id === x.id); return [x.id, !same || JSON.stringify(same) === JSON.stringify(x) ? x.id : `world-${x.id}`]; }));
  const have = new Set(p.notes.map((n) => n.id));
  const merged: Project = {
    ...p,
    tracks: [...p.tracks, ...b.tracks.map((t) => ({ ...t, id: tid.get(t.id)!, patchId: pid.get(t.patchId)! }))],
    patches: [...p.patches, ...b.patches.map((x) => ({ ...x, id: pid.get(x.id)! })).filter((x) => !p.patches.some((q) => q.id === x.id))],
    notes: [...p.notes, ...b.notes.map((n) => ({ ...n, id: have.has(n.id) ? `world-${n.id}` : n.id, trackId: tid.get(n.trackId)! }))],
    // the harmony structure only survives when its ids did
    extensions: { ...(p.extensions ?? {}), ...(harmonyOf(b) && [...tid].every(([a, z]) => a === z) && !b.notes.some((n) => have.has(n.id)) ? { [EXT]: { ...((b.extensions?.[EXT] as object) ?? {}), ...((p.extensions?.[EXT] as object) ?? {}) } } : {}) },
  };
  return withBacking(merged, { version: 1, trackIds: [...tid.values()], source: 'import', title: w.mine?.title ?? worldById(w.id).name });
}

const provenance = (g: Garden, r: Rev) => ({ v: 1, garden: g.title, revision: r.id, name: r.name, parents: r.parents, operation: r.op.kind, idea: r.op.name, engine: r.op.engine, ...(r.op.seed !== undefined ? { seed: r.op.seed } : {}) });
/** The untouched source of this revision or of an ancestor: tells where a melody can go back to. */
export function sourceOf(g: Garden, id: string): Rev | null { return lineage(g, id).map((x) => g.revs[x]).find((r) => r.src) ?? null; }
/** Where in a 04 song this line belongs: from the untouched file, or remembered when only one of its voices was planted. */
export function returnOf(g: Garden, id: string): ReturnType<typeof returnInfoOf> { const s = sourceOf(g, id)?.src, a = s ? returnInfoOf(s) : null; return a ?? lineage(g, id).map((x) => g.revs[x].origin?.back?.collage as ReturnType<typeof returnInfoOf>).find(Boolean) ?? null; }

export function revToWmf(g: Garden, r: Rev, opt: { world: boolean; at?: { a: number; b: number } }): Project {
  // nothing was changed: the file it came from, exactly (all of its voices when they are still the world here)
  if (r.src && !opt.at) {
    const voices = r.src.tracks.filter((t) => r.src!.notes.some((n) => n.trackId === t.id)).map((t) => t.id), now = g.worlds[g.world]?.mine;
    if (voices.length === 1 ? !opt.world : opt.world && now?.project.id === r.src.id && now.project.lengthTicks === r.src.lengthTicks && r.bpm === r.src.tempoBpm && voices.length === now.trackIds.length + 1 && now.trackIds.every((t) => voices.includes(t))) return r.src;
  }
  const ph = opt.at ? slice(r.phrase, opt.at.a, opt.at.b) : r.phrase;
  // what you hear is what leaves: the world that is open now
  const w = g.worlds[g.world] ?? g.worlds[r.world];
  let p = leadProject(ph, r.lead, r.bpm, w, r.name, `garden-${r.id}`);
  p = { ...p, extensions: { ...(p.extensions ?? {}), [GARDEN_EXT]: provenance(g, r) } };
  if (opt.world) p = withWorld(p, w);
  const back = returnOf(g, r.id);
  return back ? withReturnInfo(p, back) : p;
}
export function worldToWrf(w: World, bpm: number): WrfDoc | null {
  const g = grooveOf(w);
  if (!g) return null;
  return wrfOfRhythm(g.settings.rhythm) ?? wrfFromGroove(g.settings, bpm, `world-${w.id}-drums`, `${worldById(w.id).name}的鼓`);
}

// ── coming in ─────────────────────────────────────────────────────────

export interface Incoming { project: Project; melody: string | null; backing: string[]; choices: Array<{ id: string; name: string; notes: number; lo: number; hi: number }> }
/** A suggestion only: the dialog shows it and you decide which voice is the melody. */
export function lookAt(p: Project): Incoming {
  const own = backingOf(p)?.trackIds ?? [], roles = suggestRoles(p);
  // 06–08 write down what each voice is for; without that only the harmony marks are known
  const said = (p.extensions?.['claude.wild-composer.ground'] as { roles?: Record<string, unknown> } | undefined)?.roles ?? {};
  const back = new Set([...own, ...roles.backing, ...Object.keys(said).filter((id) => typeof said[id] === 'string' && said[id] !== 'melody' && said[id] !== 'answer')]);
  const choices = p.tracks.map((t) => { const ns = p.notes.filter((n) => n.trackId === t.id), ps = ns.map((n) => n.pitch); return { id: t.id, name: t.name, notes: ns.length, lo: ps.length ? Math.min(...ps) : 0, hi: ps.length ? Math.max(...ps) : 0 }; });
  const mel = choices.filter((c) => !back.has(c.id) && c.notes);
  return { project: p, melody: mel.length === 1 ? mel[0].id : null, backing: choices.filter((c) => back.has(c.id) && c.notes).map((c) => c.id), choices };
}
export function leadFromTrack(p: Project, trackId: string): Lead {
  const t = p.tracks.find((x) => x.id === trackId)!;
  const patch = p.patches.find((x) => x.id === t.patchId)!;
  return { patch, gain: t.gain, name: t.name, timbre: (patch.extensions?.[EXT] as { timbre?: string } | undefined)?.timbre ?? null, ...(t.extensions ? { x: t.extensions } : {}) };
}
export function melodyFrom(p: Project, trackId: string, at?: { a: number; b: number }): Phrase {
  const all = fromNotes(p.notes.filter((n) => n.trackId === trackId), p.lengthTicks);
  return at && (at.a > 0 || at.b < p.lengthTicks) ? slice(all, at.a, at.b) : all;
}
/** The rest of the file as 我的世界, from the same bar the melody was taken from. Its groove comes along when it has one. */
export function worldFrom(p: Project, trackIds: string[], title: string, at?: { a: number; b: number }): World {
  const own = p.extensions?.[EXT] as { groove?: { on?: boolean; rhythm?: World['rhythm'] } } | undefined;
  const cut = at && (at.a > 0 || at.b < p.lengthTicks) ? cutProject(p, at.a, at.b) : p;
  const ext = { ...(cut.extensions ?? {}) };
  delete ext[RETURN_EXT];
  return { id: 'mine', turn: 0, mine: { project: { ...cut, extensions: ext }, trackIds, title }, ...(own?.groove?.on && own.groove.rhythm ? { rhythm: own.groove.rhythm } : {}) };
}
/** [a,b) of a whole project; 02's regions are moved along so the chords stay the known ones. */
export function cutProject(p: Project, a: number, b: number): Project {
  const h = harmonyOf(p);
  const notes = p.tracks.flatMap((t) => toNotes(slice(fromNotes(p.notes.filter((n) => n.trackId === t.id), p.lengthTicks), a, b), t.id));
  const own = { ...((p.extensions?.[EXT] as Record<string, unknown>) ?? {}) };
  if (h) {
    const inside = h.regions.every((r) => r.start + r.dur <= a || r.start >= b || (r.start >= a && r.start + r.dur <= b));
    if (inside) own.harmony = { ...h, regions: h.regions.filter((r) => r.start >= a && r.start < b).map((r) => ({ ...r, start: r.start - a })) };
    else delete own.harmony;
  }
  return { ...p, lengthTicks: b - a, notes, strokes: [], extensions: { ...(p.extensions ?? {}), [EXT]: own } };
}

export const rhythmWorld = (base: World, doc: WrfDoc): World => ({ ...base, noDrums: false, rhythm: rhythmFromWrf(doc, '匯入的節奏') });

/** One drum voice → a melody draft, with 03's own converter and rules (onsets exact, nothing snapped). */
export function seedFromRhythm(doc: WrfDoc, voiceId: string | null, w: World, cfg: Partial<RfConfig> = {}): { phrase: Phrase; onsets: number } {
  const pattern = { id: doc.id, name: 'x', lengthTicks: doc.lengthTicks, hits: doc.hits.map((h) => ({ ...h, muted: false })) } as unknown as Pattern;
  const wmf = backingFor(w, doc.lengthTicks, doc.tempoBpm);
  const conf: RfConfig = { ...DEFAULT_RF, voiceIds: voiceId ? [voiceId] : null, ...cfg };
  const r = rhythmToMelody(pattern, { title: '', source: { tool: '05' }, wmf } as never, conf);
  return { onsets: onsetsOf(pattern, conf.voiceIds).length, phrase: phrase(doc.lengthTicks, r.notes.map((n) => ({ id: leafId(), s: n.tick, d: Math.max(1, Math.min(n.dur, doc.lengthTicks - n.tick)), p: n.pitch, v: n.vel }))) };
}
