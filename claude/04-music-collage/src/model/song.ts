/**
 * Pure song operations. Every function returns a NEW song (inputs are never
 * mutated), so the store keeps whole snapshots for Undo and a candidate is just
 * "the song as it would be".
 *
 * Section starts are derived from order + lengths + rests (留一口氣), so moving,
 * deleting or resizing one section never silently shifts clips inside another:
 * clips live INSIDE their section (`at` is relative).
 */
import { newId } from '@core/domain/ids';
import { BAR, BEAT, GROOVE_PART, SECTION_COLORS, SONG_FORMAT, SONG_SCHEMA, ROLE_NAMES, type Block, type Clip, type Lane, type Role, type Section, type Song, type Transition, type TransitionKind } from './types';

export function newSong(title = '未命名作品', tempoBpm = 100): Song {
  const now = Date.now();
  return {
    format: SONG_FORMAT, schema: SONG_SCHEMA, id: newId('song'), title, tempoBpm, ppq: 960, meter: [4, 4],
    sections: [], lanes: [], clips: [], transitions: [], blocks: [], master: 0.8, tail: 'natural', themeId: null, seedIds: [],
    createdAt: now, updatedAt: now,
  };
}

// ── layout ────────────────────────────────────────────────────────────────

export interface SectionSpan { id: string; index: number; start: number; end: number; restAfter: number }

export function restAfter(s: Song, sectionId: string): number {
  const t = s.transitions.find((x) => x.afterSectionId === sectionId);
  if (!t) return 0;
  if (t.kind === 'breath' || t.kind === 'falseend') return Math.max(0, Math.round(t.beats * BEAT));
  return 0;
}

export function layout(s: Song): SectionSpan[] {
  const out: SectionSpan[] = [];
  let t = 0;
  s.sections.forEach((sec, index) => {
    const rest = index < s.sections.length - 1 ? restAfter(s, sec.id) : 0;
    out.push({ id: sec.id, index, start: t, end: t + sec.lengthTicks, restAfter: rest });
    t += sec.lengthTicks + rest;
  });
  return out;
}

export function songLength(s: Song): number {
  const l = layout(s);
  return l.length ? l[l.length - 1].end : 0;
}

export const spanOf = (s: Song, sectionId: string) => layout(s).find((x) => x.id === sectionId) ?? null;
export const sectionAt = (s: Song, tick: number) => layout(s).find((x) => tick >= x.start && tick < x.end + x.restAfter) ?? null;
export const blockOf = (s: Song, id: string) => s.blocks.find((b) => b.id === id) ?? null;

/** Song-time span of a clip. */
export function clipSpan(s: Song, c: Clip, lay = layout(s)): { start: number; end: number } {
  const sp = lay.find((x) => x.id === c.sectionId);
  const start = (sp?.start ?? 0) + c.at;
  return { start, end: start + Math.round(c.length * c.scale) };
}

/** Clips that sound past their own section end (always shown, never hidden). */
export function spills(s: Song): Array<{ clip: Clip; over: number }> {
  const lay = layout(s);
  const out: Array<{ clip: Clip; over: number }> = [];
  for (const c of s.clips) {
    const sp = lay.find((x) => x.id === c.sectionId);
    if (!sp) continue;
    const over = c.at + Math.round(c.length * c.scale) - (sp.end - sp.start);
    if (over > 0) out.push({ clip: c, over });
  }
  return out;
}

const touch = (s: Song, patch: Partial<Song>): Song => ({ ...s, ...patch, updatedAt: Date.now() });

// ── lanes ─────────────────────────────────────────────────────────────────

export function makeLane(role: Role, name?: string): Lane {
  return { id: newId('lane'), role, name: name ?? ROLE_NAMES[role], gain: role === 'drums' ? 0.9 : 1, mute: false, solo: false, pan: 0, locked: false, timbre: null };
}

const ROLE_ORDER: Role[] = ['melody', 'response', 'harmony', 'bass', 'drums', 'other', 'unknown'];

export function addLane(s: Song, role: Role, name?: string): { song: Song; laneId: string } {
  const lane = makeLane(role, name);
  const lanes = [...s.lanes, lane].sort((a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role));
  return { song: touch(s, { lanes }), laneId: lane.id };
}

export function setLane(s: Song, id: string, patch: Partial<Omit<Lane, 'id'>>): Song {
  return touch(s, { lanes: s.lanes.map((l) => (l.id === id ? { ...l, ...patch } : l)) });
}

/** Remove a lane only when nothing is on it (never deletes music by surprise). */
export function removeLane(s: Song, id: string): Song | { error: string } {
  if (s.clips.some((c) => c.laneId === id)) return { error: '這位樂手還有聲音片段，先把它們移走或刪掉' };
  return touch(s, { lanes: s.lanes.filter((l) => l.id !== id), transitions: s.transitions.map((t) => ({ ...t, laneIds: t.laneIds.filter((x) => x !== id) })) });
}

/** Lane audible after mute/solo. */
export function laneAudible(s: Song, l: Lane): boolean {
  if (l.mute) return false;
  const anySolo = s.lanes.some((x) => x.solo);
  return !anySolo || l.solo;
}

// ── blocks inside the song ────────────────────────────────────────────────

export function withBlock(s: Song, b: Block): Song {
  return s.blocks.some((x) => x.id === b.id) ? s : touch(s, { blocks: [...s.blocks, b] });
}

/** Drop embedded blocks nothing uses any more (seeds and the theme are kept). */
export function pruneBlocks(s: Song): Song {
  const keep = new Set([...s.clips.map((c) => c.blockId), ...s.seedIds, ...(s.themeId ? [s.themeId] : [])]);
  // keep ancestors of kept blocks too (the family stays traceable)
  let grew = true;
  while (grew) {
    grew = false;
    for (const b of s.blocks) if (keep.has(b.id)) for (const p of b.parentIds) if (!keep.has(p) && s.blocks.some((x) => x.id === p)) { keep.add(p); grew = true; }
  }
  const blocks = s.blocks.filter((b) => keep.has(b.id));
  return blocks.length === s.blocks.length ? s : { ...s, blocks };
}

// ── sections ──────────────────────────────────────────────────────────────

const STORY_NAMES = ['開場', '出發', '迷失', '綻放', '歸途', '回聲', '遠方', '尾聲'];

export function makeSection(title: string, lengthTicks: number, color = 0): Section {
  return { id: newId('sec'), title, lengthTicks: Math.max(BEAT, Math.round(lengthTicks)), gain: 1, color };
}

export function addSection(s: Song, init: { title?: string; lengthTicks?: number; afterId?: string | null } = {}): { song: Song; sectionId: string } {
  const sec = makeSection(init.title ?? STORY_NAMES[s.sections.length % STORY_NAMES.length], init.lengthTicks ?? 4 * BAR, s.sections.length % SECTION_COLORS.length);
  const idx = init.afterId ? s.sections.findIndex((x) => x.id === init.afterId) + 1 : s.sections.length;
  const sections = [...s.sections];
  sections.splice(idx < 0 ? sections.length : idx, 0, sec);
  return { song: touch(s, { sections }), sectionId: sec.id };
}

export function renameSection(s: Song, id: string, title: string): Song {
  return touch(s, { sections: s.sections.map((x) => (x.id === id ? { ...x, title: title.slice(0, 40) } : x)) });
}

export function setSectionGain(s: Song, id: string, gain: number): Song {
  return touch(s, { sections: s.sections.map((x) => (x.id === id ? { ...x, gain: Math.max(0, Math.min(2, gain)) } : x)) });
}

const cloneClip = (c: Clip, patch: Partial<Clip> = {}): Clip => ({ ...c, id: newId('clip'), erased: c.erased.map((r) => [r[0], r[1]] as [number, number]), ...patch });

/** Copy a section with all its clips (new ids) right after it. */
export function duplicateSection(s: Song, id: string): { song: Song; sectionId: string } | { error: string } {
  const src = s.sections.find((x) => x.id === id);
  if (!src) return { error: '找不到段落' };
  const sec: Section = { ...src, id: newId('sec'), title: `${src.title}（再一次）`.slice(0, 40) };
  const idx = s.sections.findIndex((x) => x.id === id);
  const sections = [...s.sections];
  sections.splice(idx + 1, 0, sec);
  const groupMap = new Map<string, string>();
  const copies = s.clips.filter((c) => c.sectionId === id).map((c) => {
    if (!groupMap.has(c.groupId)) groupMap.set(c.groupId, newId('grp'));
    return cloneClip(c, { sectionId: sec.id, groupId: groupMap.get(c.groupId)! });
  });
  return { song: touch(s, { sections, clips: [...s.clips, ...copies] }), sectionId: sec.id };
}

/**
 * Delete a section. 'close' = the later sections move up to close the gap (ripple);
 * 'keep' = an empty section of the same length stays (nothing after it moves).
 */
export function deleteSection(s: Song, id: string, mode: 'close' | 'keep'): Song {
  const sec = s.sections.find((x) => x.id === id);
  if (!sec) return s;
  const removedClips = new Set(s.clips.filter((c) => c.sectionId === id).map((c) => c.id));
  const clips = s.clips.filter((c) => !removedClips.has(c.id));
  if (mode === 'keep') {
    const blank: Section = { ...sec, id: newId('sec'), title: '留白', gain: 1 };
    return touch(s, {
      sections: s.sections.map((x) => (x.id === id ? blank : x)),
      clips,
      transitions: s.transitions.map((t) => (t.afterSectionId === id ? { ...t, afterSectionId: blank.id } : t)).filter((t) => !(t.addedClipIds ?? []).some((c) => removedClips.has(c))),
    });
  }
  return touch(s, {
    sections: s.sections.filter((x) => x.id !== id),
    clips,
    transitions: s.transitions.filter((t) => t.afterSectionId !== id && !(t.addedClipIds ?? []).some((c) => removedClips.has(c))),
  });
}

export function moveSection(s: Song, id: string, toIndex: number): Song {
  const from = s.sections.findIndex((x) => x.id === id);
  if (from < 0) return s;
  const to = Math.max(0, Math.min(s.sections.length - 1, toIndex));
  if (to === from) return s;
  const sections = [...s.sections];
  const [sec] = sections.splice(from, 1);
  sections.splice(to, 0, sec);
  // a seam effect belongs to the seam: after a reorder the seams are different, so effects that
  // referred to the old neighbour are dropped (except the very last one, which has no seam)
  return touch(s, { sections, transitions: s.transitions.filter((t) => sections.findIndex((x) => x.id === t.afterSectionId) < sections.length - 1) });
}

/** Split a section at `at` ticks; clips crossing the cut are split too (no music lost). */
export function splitSection(s: Song, id: string, at: number): { song: Song; sectionId: string } | { error: string } {
  const src = s.sections.find((x) => x.id === id);
  if (!src) return { error: '找不到段落' };
  const cut = Math.round(at / BEAT) * BEAT;
  if (cut <= 0 || cut >= src.lengthTicks) return { error: '切點要在段落中間' };
  const second: Section = { ...src, id: newId('sec'), title: `${src.title}・後半`.slice(0, 40), lengthTicks: src.lengthTicks - cut };
  const first: Section = { ...src, lengthTicks: cut };
  const idx = s.sections.findIndex((x) => x.id === id);
  const sections = [...s.sections];
  sections.splice(idx, 1, first, second);
  const clips: Clip[] = [];
  for (const c of s.clips) {
    if (c.sectionId !== id) { clips.push(c); continue; }
    const dur = Math.round(c.length * c.scale);
    if (c.at >= cut) { clips.push({ ...c, sectionId: second.id, at: c.at - cut }); continue; }
    if (c.at + dur <= cut) { clips.push(c); continue; }
    const parts = splitClipAt(c, cut - c.at);
    if (!parts) { clips.push(c); continue; }
    clips.push(parts[0], { ...parts[1], sectionId: second.id, at: 0 });
  }
  const transitions = s.transitions.map((t) => (t.afterSectionId === id ? { ...t, afterSectionId: second.id } : t));
  return { song: touch(s, { sections, clips, transitions }), sectionId: second.id };
}

export type ExtendMode = 'rest' | 'repeat' | 'stretch';

/**
 * Change a section's length.
 * Shorter: clips are trimmed at the new end (the blocks are untouched); clips that would start
 * after it are removed from this section.
 * Longer: 'rest' = silence at the end; 'repeat' = the section's content again; 'stretch' = everything
 * slower in proportion (time scale), pitches unchanged.
 */
export function resizeSection(s: Song, id: string, newLen: number, mode: ExtendMode = 'rest'): Song {
  const sec = s.sections.find((x) => x.id === id);
  if (!sec) return s;
  const len = Math.max(BEAT, Math.round(newLen / BEAT) * BEAT);
  if (len === sec.lengthTicks) return s;
  const sections = s.sections.map((x) => (x.id === id ? { ...x, lengthTicks: len } : x));
  let clips = s.clips;
  if (len < sec.lengthTicks) {
    clips = [];
    for (const c of s.clips) {
      if (c.sectionId !== id) { clips.push(c); continue; }
      if (c.at >= len) continue;
      const dur = Math.round(c.length * c.scale);
      if (c.at + dur > len) clips.push(trimClipEnd(c, Math.round((len - c.at) / c.scale)));
      else clips.push(c);
    }
  } else if (mode === 'repeat') {
    const old = sec.lengthTicks;
    const own = s.clips.filter((c) => c.sectionId === id);
    const extra: Clip[] = [];
    for (let k = 1; k * old < len; k++) {
      const groupMap = new Map<string, string>();
      for (const c of own) {
        const at = c.at + k * old;
        if (at >= len) continue;
        if (!groupMap.has(c.groupId)) groupMap.set(c.groupId, newId('grp'));
        const dur = Math.round(c.length * c.scale);
        const copy = cloneClip(c, { at, groupId: groupMap.get(c.groupId)! });
        extra.push(at + dur > len ? trimClipEnd(copy, Math.round((len - at) / c.scale)) : copy);
      }
    }
    clips = [...s.clips, ...extra];
  } else if (mode === 'stretch') {
    const f = len / sec.lengthTicks;
    clips = s.clips.map((c) => (c.sectionId === id ? { ...c, at: Math.round(c.at * f), scale: Math.round(c.scale * f * 1000) / 1000 } : c));
  }
  return touch(s, { sections, clips });
}

// ── clips ─────────────────────────────────────────────────────────────────

export interface PlaceOpts {
  /** Only these parts (default: all). */
  parts?: string[];
  /** Explicit part → lane mapping (missing parts get a lane by role). */
  laneMap?: Record<string, string>;
  gain?: number;
  /** Source window (default: whole block). */
  offset?: number;
  length?: number;
  /** Time scale (P1 時間縮放): 1.25 = sounds 1.25× as long. */
  scale?: number;
}

/** Find (or make) a lane for each part: same role, not already taken by another part of this placement. */
export function lanesForParts(s: Song, b: Block, partIds: string[], laneMap: Record<string, string> = {}): { song: Song; map: Record<string, string> } {
  let song = s;
  const map: Record<string, string> = {};
  const taken = new Set<string>();
  for (const pid of partIds) {
    if (laneMap[pid] && song.lanes.some((l) => l.id === laneMap[pid])) { map[pid] = laneMap[pid]; taken.add(laneMap[pid]); continue; }
    const part = b.parts.find((x) => x.id === pid);
    if (!part) continue;
    const role: Role = part.role;
    const lane = song.lanes.find((l) => l.role === role && !taken.has(l.id));
    if (lane) { map[pid] = lane.id; taken.add(lane.id); continue; }
    const r = addLane(song, role, role === 'unknown' ? part.name : undefined);
    song = r.song;
    map[pid] = r.laneId;
    taken.add(r.laneId);
  }
  return { song, map };
}

/** Place a block (all or some of its parts) in a section. Returns the new clip ids. */
export function placeBlock(s: Song, b: Block, sectionId: string, at: number, opts: PlaceOpts = {}): { song: Song; clipIds: string[] } {
  if (!s.sections.some((x) => x.id === sectionId)) return { song: s, clipIds: [] };
  let song = withBlock(s, b);
  const partIds = (opts.parts ?? b.parts.map((p) => p.id)).filter((id) => b.parts.some((p) => p.id === id));
  const lanes = lanesForParts(song, b, partIds, opts.laneMap);
  song = lanes.song;
  const groupId = newId('grp');
  const offset = Math.max(0, Math.min(b.lengthTicks - 1, Math.round(opts.offset ?? 0)));
  const length = Math.max(1, Math.min(b.lengthTicks - offset, Math.round(opts.length ?? b.lengthTicks - offset)));
  const clips: Clip[] = partIds.filter((pid) => lanes.map[pid]).map((pid) => ({
    id: newId('clip'), groupId, blockId: b.id, partId: pid, laneId: lanes.map[pid], sectionId, at: Math.max(0, Math.round(at)),
    offset, length, scale: clampScale(opts.scale ?? 1), gain: opts.gain ?? 1, erased: [],
  }));
  return { song: touch(song, { clips: [...song.clips, ...clips] }), clipIds: clips.map((c) => c.id) };
}

export const clipById = (s: Song, id: string) => s.clips.find((c) => c.id === id) ?? null;
export const groupClips = (s: Song, groupId: string) => s.clips.filter((c) => c.groupId === groupId);

/** Time scales are kept to 4 decimals, 1/8 … 8 (one rounding rule everywhere: each event is
 *  placed at round(sourceOffset × scale) from the clip start, so nothing drifts bar by bar). */
export const clampScale = (k: number) => Math.round(Math.max(0.125, Math.min(8, k)) * 10000) / 10000;

/** Change how fast clips play (pitch unchanged). Erased ranges stretch with them. */
export function setClipScale(s: Song, ids: string[], scale: number): Song {
  const k = clampScale(scale);
  return updateClips(s, new Set(ids), (c) => {
    const f = k / c.scale;
    return { ...c, scale: k, erased: mergeRanges(c.erased.map(([a, b]) => [Math.round(a * f), Math.round(b * f)] as [number, number])) };
  });
}

/** The ratio that keeps a block's original seconds in a song at another tempo. */
export const secondsScale = (blockBpm: number, songBpm: number) => clampScale(songBpm / blockBpm);

function updateClips(s: Song, ids: Set<string>, fn: (c: Clip) => Clip | null): Song {
  const clips: Clip[] = [];
  for (const c of s.clips) {
    if (!ids.has(c.id)) { clips.push(c); continue; }
    const n = fn(c);
    if (n) clips.push(n);
  }
  return touch(s, { clips });
}

/** Move clips (by id) to a section / position / lane. `dAt` is relative. */
export function moveClips(s: Song, ids: string[], target: { sectionId?: string; at?: number; dAt?: number; laneId?: string }): Song {
  const set = new Set(ids);
  return updateClips(s, set, (c) => ({
    ...c,
    sectionId: target.sectionId ?? c.sectionId,
    at: Math.max(0, Math.round(target.at ?? c.at + (target.dAt ?? 0))),
    laneId: target.laneId && s.lanes.some((l) => l.id === target.laneId) ? target.laneId : c.laneId,
  }));
}

export function deleteClips(s: Song, ids: string[]): Song {
  const set = new Set(ids);
  return touch(s, {
    clips: s.clips.filter((c) => !set.has(c.id)),
    transitions: s.transitions.map((t) => (t.addedClipIds ? { ...t, addedClipIds: t.addedClipIds.filter((x) => !set.has(x)) } : t)),
  });
}

export function setClipGain(s: Song, ids: string[], gain: number): Song {
  const g = Math.max(0, Math.min(2, gain));
  return updateClips(s, new Set(ids), (c) => ({ ...c, gain: g }));
}

/** Copies right after the originals (same lane, same section), `times` in a row. */
export function repeatClips(s: Song, ids: string[], times = 1): { song: Song; clipIds: string[] } {
  const src = s.clips.filter((c) => ids.includes(c.id));
  if (!src.length) return { song: s, clipIds: [] };
  const lo = Math.min(...src.map((c) => c.at));
  const hi = Math.max(...src.map((c) => c.at + Math.round(c.length * c.scale)));
  const span = hi - lo;
  const out: Clip[] = [];
  for (let k = 1; k <= times; k++) {
    const groupMap = new Map<string, string>();
    for (const c of src) {
      if (!groupMap.has(c.groupId)) groupMap.set(c.groupId, newId('grp'));
      out.push(cloneClip(c, { at: c.at + span * k, groupId: groupMap.get(c.groupId)! }));
    }
  }
  return { song: touch(s, { clips: [...s.clips, ...out] }), clipIds: out.map((c) => c.id) };
}

/** Duplicate to an explicit place. */
export function copyClipsTo(s: Song, ids: string[], sectionId: string, at: number): { song: Song; clipIds: string[] } {
  const src = s.clips.filter((c) => ids.includes(c.id));
  if (!src.length) return { song: s, clipIds: [] };
  const lo = Math.min(...src.map((c) => c.at));
  const groupMap = new Map<string, string>();
  const out = src.map((c) => {
    if (!groupMap.has(c.groupId)) groupMap.set(c.groupId, newId('grp'));
    return cloneClip(c, { sectionId, at: Math.max(0, at + (c.at - lo)), groupId: groupMap.get(c.groupId)! });
  });
  return { song: touch(s, { clips: [...s.clips, ...out] }), clipIds: out.map((c) => c.id) };
}

function shiftRanges(r: Array<[number, number]>, d: number, lo: number, hi: number): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (const [a, b] of r) {
    const x = Math.max(lo, a + d);
    const y = Math.min(hi, b + d);
    if (y > x) out.push([x, y]);
  }
  return out;
}

/** Two clips from one at clip-time `cut` (sounding ticks from the clip start). */
export function splitClipAt(c: Clip, cut: number): [Clip, Clip] | null {
  const dur = Math.round(c.length * c.scale);
  if (cut <= 0 || cut >= dur) return null;
  const srcCut = Math.round(cut / c.scale);
  const a: Clip = { ...c, length: srcCut, erased: shiftRanges(c.erased, 0, 0, cut) };
  const b: Clip = { ...c, id: newId('clip'), at: c.at + cut, offset: c.offset + srcCut, length: c.length - srcCut, erased: shiftRanges(c.erased, -cut, 0, dur - cut) };
  return [a, b];
}

/** Slice every clip of `ids` at section-time `at`. */
export function sliceClips(s: Song, ids: string[], at: number): Song {
  const set = new Set(ids);
  const clips: Clip[] = [];
  for (const c of s.clips) {
    if (!set.has(c.id)) { clips.push(c); continue; }
    const parts = splitClipAt(c, at - c.at);
    if (parts) clips.push(parts[0], { ...parts[1], groupId: newId('grp') });
    else clips.push(c);
  }
  return touch(s, { clips });
}

function trimClipEnd(c: Clip, newLength: number): Clip {
  const length = Math.max(1, Math.min(c.length, newLength));
  const dur = Math.round(length * c.scale);
  return { ...c, length, erased: shiftRanges(c.erased, 0, 0, dur) };
}

/** Trim a clip: new source window [offset, offset+length) inside the block. The block is never changed. */
export function trimClip(s: Song, id: string, offset: number, length: number): Song | { error: string } {
  const c = clipById(s, id);
  const b = c && blockOf(s, c.blockId);
  if (!c || !b) return { error: '找不到片段' };
  const o = Math.max(0, Math.min(b.lengthTicks - 1, Math.round(offset)));
  const l = Math.max(1, Math.min(b.lengthTicks - o, Math.round(length)));
  const dFront = Math.round((o - c.offset) * c.scale);
  const dur = Math.round(l * c.scale);
  return updateClips(s, new Set([id]), (x) => ({ ...x, at: Math.max(0, x.at + dFront), offset: o, length: l, erased: shiftRanges(x.erased, -dFront, 0, dur) }));
}

/** Swap the block a clip plays (variations: only this instance). */
export function swapBlock(s: Song, clipIds: string[], b: Block, partMap?: Record<string, string>): Song {
  const song = withBlock(s, b);
  return updateClips(song, new Set(clipIds), (c) => {
    const partId = partMap?.[c.partId] ?? c.partId;
    if (!b.parts.some((p) => p.id === partId)) return c;
    const old = blockOf(s, c.blockId);
    // a clip that used its whole block uses the whole new block (a variation may be longer or shorter);
    // a trimmed clip keeps its window, clamped to the new block
    const whole = !!old && c.offset === 0 && c.length === old.lengthTicks;
    const offset = Math.min(c.offset, b.lengthTicks - 1);
    const length = whole ? b.lengthTicks : Math.max(1, Math.min(c.length, b.lengthTicks - offset));
    const dur = Math.round(length * c.scale);
    return { ...c, blockId: b.id, partId, offset, length, erased: shiftRanges(c.erased, 0, 0, dur) };
  });
}

// ── sculpt (erase / restore, never deletes notes) ─────────────────────────

export function mergeRanges(r: Array<[number, number]>): Array<[number, number]> {
  const sorted = r.filter(([a, b]) => b > a).map(([a, b]) => [a, b] as [number, number]).sort((x, y) => x[0] - y[0]);
  const out: Array<[number, number]> = [];
  for (const x of sorted) {
    const last = out[out.length - 1];
    if (last && x[0] <= last[1]) last[1] = Math.max(last[1], x[1]);
    else out.push(x);
  }
  return out;
}

function subtractRange(r: Array<[number, number]>, a: number, b: number): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (const [x, y] of r) {
    if (y <= a || x >= b) { out.push([x, y]); continue; }
    if (x < a) out.push([x, a]);
    if (y > b) out.push([b, y]);
  }
  return out;
}

/** Erase (or restore) song-time [a, b) on the given lanes. Locked lanes are left alone. */
export function setErased(s: Song, laneIds: string[], a: number, b: number, erased: boolean): Song {
  const lanes = new Set(laneIds.filter((id) => !s.lanes.find((l) => l.id === id)?.locked));
  const lay = layout(s);
  const touched = new Set<string>();
  const clips = s.clips.map((c) => {
    if (!lanes.has(c.laneId)) return c;
    const sp = clipSpan(s, c, lay);
    const x = Math.max(a, sp.start) - sp.start;
    const y = Math.min(b, sp.end) - sp.start;
    if (y <= x) return c;
    touched.add(c.id);
    return { ...c, erased: erased ? mergeRanges([...c.erased, [x, y]]) : subtractRange(c.erased, x, y) };
  });
  return touched.size ? touch(s, { clips }) : s;
}

/** How much of song-time [a, b) on a lane is sounding material: 0 none … 1 all; null = nothing there. */
export function coverage(s: Song, laneId: string, a: number, b: number, lay = layout(s)): { present: number; erased: number } {
  let present = 0;
  let erased = 0;
  for (const c of s.clips) {
    if (c.laneId !== laneId) continue;
    const sp = clipSpan(s, c, lay);
    const x = Math.max(a, sp.start);
    const y = Math.min(b, sp.end);
    if (y <= x) continue;
    present += y - x;
    for (const [ea, eb] of c.erased) {
      const ex = Math.max(x, sp.start + ea);
      const ey = Math.min(y, sp.start + eb);
      if (ey > ex) erased += ey - ex;
    }
  }
  const span = b - a;
  return { present: Math.min(1, present / span), erased: Math.min(1, erased / span) };
}

// ── transitions ───────────────────────────────────────────────────────────

export function transitionAfter(s: Song, sectionId: string): Transition | null {
  return s.transitions.find((t) => t.afterSectionId === sectionId) ?? null;
}

export function setTransition(s: Song, afterSectionId: string, kind: TransitionKind, beats: number, laneIds: string[] = [], addedClipIds?: string[]): Song {
  const idx = s.sections.findIndex((x) => x.id === afterSectionId);
  if (idx < 0 || idx >= s.sections.length - 1) return s;
  const old = transitionAfter(s, afterSectionId);
  let song = s;
  if (old?.addedClipIds?.length) song = deleteClips(song, old.addedClipIds);
  const rest = song.transitions.filter((t) => t.afterSectionId !== afterSectionId);
  if (kind === 'direct') return touch(song, { transitions: rest });
  const t: Transition = { id: newId('trn'), afterSectionId, kind, beats: Math.max(0.5, Math.min(16, beats)), laneIds, ...(addedClipIds ? { addedClipIds } : {}) };
  return touch(song, { transitions: [...rest, t] });
}

// ── song-level ────────────────────────────────────────────────────────────

export function setTempo(s: Song, bpm: number): Song {
  return touch(s, { tempoBpm: Math.max(20, Math.min(400, Math.round(bpm))) });
}

/** Every id unique, every reference valid, every range sane. */
export function validateSong(s: Song): string[] {
  const errs: string[] = [];
  const uniq = (kind: string, ids: string[]) => {
    const seen = new Set<string>();
    for (const id of ids) { if (seen.has(id)) errs.push(`${kind} id 重複：${id}`); seen.add(id); }
    return seen;
  };
  const secIds = uniq('section', s.sections.map((x) => x.id));
  const laneIds = uniq('lane', s.lanes.map((x) => x.id));
  const blockIds = uniq('block', s.blocks.map((x) => x.id));
  uniq('clip', s.clips.map((x) => x.id));
  uniq('transition', s.transitions.map((x) => x.id));
  if (!(s.tempoBpm >= 20 && s.tempoBpm <= 400)) errs.push('速度超出 20–400');
  for (const sec of s.sections) if (!(sec.lengthTicks > 0)) errs.push(`段落長度不合法：${sec.id}`);
  for (const c of s.clips) {
    if (!secIds.has(c.sectionId)) errs.push(`片段 ${c.id} 指向不存在的段落`);
    if (!laneIds.has(c.laneId)) errs.push(`片段 ${c.id} 指向不存在的樂手`);
    if (!blockIds.has(c.blockId)) { errs.push(`片段 ${c.id} 指向不存在的素材`); continue; }
    const b = s.blocks.find((x) => x.id === c.blockId)!;
    if (!b.parts.some((p) => p.id === c.partId)) errs.push(`片段 ${c.id} 指向素材裡不存在的聲部`);
    if (c.offset < 0 || c.length <= 0 || c.offset + c.length > b.lengthTicks) errs.push(`片段 ${c.id} 的範圍超出素材`);
    if (!(c.scale > 0 && c.scale <= 8)) errs.push(`片段 ${c.id} 的時間比例不合法`);
    if (c.at < 0) errs.push(`片段 ${c.id} 的位置不合法`);
    for (const [a, b2] of c.erased) if (!(b2 > a)) { errs.push(`片段 ${c.id} 的擦除範圍不合法`); break; }
  }
  for (const t of s.transitions) {
    if (!secIds.has(t.afterSectionId)) errs.push(`轉場 ${t.id} 指向不存在的段落`);
    for (const l of t.laneIds) if (!laneIds.has(l)) errs.push(`轉場 ${t.id} 指向不存在的樂手`);
  }
  for (const b of s.blocks) for (const p of b.parentIds) if (!blockIds.has(p)) { /* ancestors may live only in the library: fine */ }
  return errs;
}

export const partOf = (b: Block, partId: string) => b.parts.find((p) => p.id === partId) ?? null;
export const isDrumClip = (c: Clip) => c.partId === GROOVE_PART;
