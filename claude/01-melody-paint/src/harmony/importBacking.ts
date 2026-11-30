/**
 * Bring a WMF from 02 (harmony-only or melody + harmony) — or any multi-voice
 * WMF — in as a backing. Pure. The user says which voices are backing and which
 * are melody; nothing is assumed. Time differences are resolved by an explicit
 * choice; the current work's notes are never stretched, cut or re-quantised.
 */
import { newId } from '../domain/ids';
import { TICKS_PER_BAR, EXT, type Note, type Patch, type Project, type Track } from '../domain/types';
import { harmonyOf, withHarmony, type HarmonyData, type HarmonyRegion } from './model';
import { backingOf, removeBacking, withBacking } from './backings';

export type Fit = 'asis' | 'loop' | 'extend' | 'cut';

export interface ImportRoles {
  /** Track ids of the source that become the (locked) backing. */
  backing: string[];
  /** Track ids of the source that come in as editable melody voices. */
  melody: string[];
}

export interface FitInfo {
  sameLength: boolean;
  sameTempo: boolean;
  srcBars: number;
  curBars: number;
  /** Choices that make sense for this pair. */
  options: Fit[];
}

export function fitInfo(cur: Project, src: Project): FitInfo {
  const options: Fit[] = [];
  if (src.lengthTicks === cur.lengthTicks) options.push('asis');
  else if (src.lengthTicks < cur.lengthTicks) options.push('loop', 'asis');
  else options.push('extend', 'cut');
  return { sameLength: src.lengthTicks === cur.lengthTicks, sameTempo: src.tempoBpm === cur.tempoBpm, srcBars: src.lengthTicks / TICKS_PER_BAR, curBars: cur.lengthTicks / TICKS_PER_BAR, options };
}

/** Which source voices look like 02's harmony (a suggestion the user can change, never applied silently). */
export function suggestRoles(src: Project): ImportRoles {
  const h = harmonyOf(src);
  const harm = h ? [h.harmonyTrackId, h.bassTrackId] : [];
  return { backing: harm, melody: src.tracks.map((t) => t.id).filter((id) => !harm.includes(id)) };
}

/** As a new work: the source's own tempo and length; chosen voices only. */
export function asNewWork(src: Project, roles: ImportRoles): Project {
  const keep = new Set([...roles.backing, ...roles.melody]);
  const tracks = src.tracks.filter((t) => keep.has(t.id));
  const patchIds = new Set(tracks.map((t) => t.patchId));
  const notes = src.notes.filter((n) => keep.has(n.trackId));
  const strokeIds = new Set(notes.map((n) => n.sourceStrokeId).filter(Boolean) as string[]);
  let p: Project = {
    ...structuredClone(src), tracks, patches: src.patches.filter((x) => patchIds.has(x.id)), notes,
    strokes: (src.strokes ?? []).filter((s) => keep.has(s.trackId) && strokeIds.has(s.id)),
  };
  const h = harmonyOf(src);
  if (h && !(roles.backing.includes(h.harmonyTrackId) && roles.backing.includes(h.bassTrackId))) p = withHarmony(p, null);
  return withBacking(p, { version: 1, trackIds: roles.backing, source: 'import', title: src.title, from: { id: src.id, title: src.title, tempoBpm: src.tempoBpm, lengthTicks: src.lengthTicks } });
}

/**
 * Add the chosen voices of `src` to `cur`. The current melody stays exactly as
 * it is; an existing backing is replaced (it was a backing, not the melody).
 */
export function mergeIntoWork(cur: Project, src: Project, roles: ImportRoles, fit: Fit): { project: Project; note: string } | { error: string } {
  if (!roles.backing.length && !roles.melody.length) return { error: '沒有選任何聲部' };
  const info = fitInfo(cur, src);
  if (!info.options.includes(fit)) return { error: '這個對齊方式不適用' };
  let base = backingOf(cur) ? removeBacking(cur) : cur;
  const length = fit === 'extend' ? src.lengthTicks : base.lengthTicks;
  if (fit === 'extend') base = { ...base, lengthTicks: length };
  const copies = fit === 'loop' ? Math.ceil(length / src.lengthTicks) : 1;

  // fresh ids for everything that comes in
  const trackMap = new Map<string, string>();
  const patchMap = new Map<string, string>();
  const tracks: Track[] = [];
  const patches: Patch[] = [];
  for (const id of [...roles.backing, ...roles.melody]) {
    const t = src.tracks.find((x) => x.id === id);
    if (!t) return { error: '找不到選取的聲部' };
    let pid = patchMap.get(t.patchId);
    if (!pid) {
      const patch = src.patches.find((x) => x.id === t.patchId)!;
      pid = base.patches.some((x) => x.id === patch.id) ? newId('patch') : patch.id;
      patchMap.set(t.patchId, pid);
      if (!base.patches.some((x) => x.id === pid && JSON.stringify(x) === JSON.stringify({ ...patch, id: pid }))) patches.push({ ...structuredClone(patch), id: pid });
    }
    const tid = base.tracks.some((x) => x.id === t.id) || tracks.some((x) => x.id === t.id) ? newId('voice') : t.id;
    trackMap.set(t.id, tid);
    tracks.push({ ...structuredClone(t), id: tid, patchId: pid, name: roles.backing.includes(id) ? `伴奏・${t.name}` : t.name });
  }
  const noteMap = new Map<string, string>();
  const notes: Note[] = [];
  for (let k = 0; k < copies; k++) {
    const off = k * src.lengthTicks;
    for (const n of src.notes) {
      if (!trackMap.has(n.trackId)) continue;
      const start = n.startTick + off;
      if (start >= length) continue;
      const end = Math.min(length, start + n.durationTicks);
      const id = newId('n');
      if (k === 0) noteMap.set(n.id, id);
      const { sourceStrokeId: _s, ...rest } = n;
      const nn: Note = { ...structuredClone(rest), id, trackId: trackMap.get(n.trackId)!, startTick: start, durationTicks: end - start };
      if (nn.pitchCurve) nn.pitchCurve = nn.pitchCurve.filter((c) => c.tickOffset <= nn.durationTicks);
      notes.push(nn);
      if (k > 0) noteMap.set(`${k}:${n.id}`, id);
    }
  }
  let p: Project = { ...base, tracks: [...base.tracks, ...tracks], patches: [...base.patches, ...patches], notes: [...base.notes, ...notes] };
  // 02 strips come along when both harmony voices are the backing
  const h = harmonyOf(src);
  if (h && roles.backing.includes(h.harmonyTrackId) && roles.backing.includes(h.bassTrackId)) {
    const regions: HarmonyRegion[] = [];
    for (let k = 0; k < copies; k++) {
      for (const r of h.regions) {
        const start = r.start + k * src.lengthTicks;
        if (start >= length) continue;
        const dur = Math.min(r.dur, length - start);
        const ids = r.noteIds.map((id) => noteMap.get(k === 0 ? id : `${k}:${id}`)).filter(Boolean) as string[];
        regions.push({ ...structuredClone(r), id: newId('hr'), start, dur, noteIds: ids, edited: dur < r.dur || r.edited ? true : undefined });
      }
    }
    const hd: HarmonyData = { version: 1, harmonyTrackId: trackMap.get(h.harmonyTrackId)!, bassTrackId: trackMap.get(h.bassTrackId)!, regions };
    p = withHarmony(p, hd);
  }
  p = withBacking(p, {
    version: 1, trackIds: roles.backing.map((id) => trackMap.get(id)!), source: 'import', title: src.title, repeats: copies,
    from: { id: src.id, title: src.title, tempoBpm: src.tempoBpm, lengthTicks: src.lengthTicks },
  });
  const notes2: string[] = [];
  if (!info.sameTempo) notes2.push(`原檔是 ${src.tempoBpm} BPM，這裡用目前的 ${cur.tempoBpm} BPM 播放（拍點一樣，聽起來${src.tempoBpm < cur.tempoBpm ? '快' : '慢'}一點）`);
  if (fit === 'loop') notes2.push(`伴奏重複 ${copies} 次${length % src.lengthTicks ? '，最後一次在結尾切斷' : ''}`);
  if (fit === 'extend') notes2.push(`畫布延長到 ${length / TICKS_PER_BAR} 小節，旋律沒有改`);
  if (fit === 'cut') notes2.push(`伴奏只放進前 ${length / TICKS_PER_BAR} 小節，後面的沒有放進來（原檔不變）`);
  void EXT;
  return { project: p, note: notes2.join('；') };
}
