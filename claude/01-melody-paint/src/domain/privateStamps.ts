/**
 * Private stamps (pure helpers). A private stamp is a real snapshot of notes —
 * exact pitches (fractional kept), curves, velocities, off-grid onsets and the
 * trailing rest — not a pointer to the project it came from.
 */
import { patchFromTimbre, timbreById, timbreIdOf } from '../audio/patches';
import { newId } from './ids';
import { noteEnd } from './music';
import { newProject } from './project';
import { scalePitches } from './scales';
import type { StampDef, StampRole } from './stamps';
import { EXT, type Note, type Project } from './types';
import type { PrivateStamp } from '../storage/db';

export const LIBRARY_FORMAT = 'claude.wild-composer/stamp-library';

export function stampFromSelection(p: Project, notes: Note[], name: string, role: StampRole): PrivateStamp {
  const sorted = [...notes].sort((a, b) => a.startTick - b.startTick);
  const t0 = sorted[0].startTick;
  const end = Math.max(...sorted.map(noteEnd));
  // keep the rest after the last note up to the next beat, so the stamp "breathes" the same way
  const lengthTicks = Math.max(240, Math.ceil((end - t0) / 960) * 960);
  const track = p.tracks.find((t) => t.id === sorted[0].trackId);
  const patch = track && p.patches.find((x) => x.id === track.patchId);
  return {
    id: newId('stamp'),
    name: name.slice(0, 40) || '我的印章',
    role,
    createdAt: Date.now(),
    lengthTicks,
    events: sorted.map((n) => ({ t: n.startTick - t0, d: n.durationTicks, p: n.pitch, v: n.velocity, ...(n.pitchCurve ? { curve: n.pitchCurve.map((c) => ({ ...c })) } : {}) })),
    rootPitchClass: p.assistance.rootPitchClass,
    scaleIntervals: [...p.assistance.scaleIntervals],
    timbre: (patch && timbreIdOf(patch)) || undefined,
    source: { title: p.title, noteIds: sorted.map((n) => n.id), at: Date.now() },
    version: 1,
  };
}

/** Degree contour of a private stamp in the palette it was made in (for the "follow the music" version). */
export function privateToDef(st: PrivateStamp): StampDef {
  const pool = scalePitches(st.rootPitchClass, st.scaleIntervals, 0, 127);
  const idx = (p: number) => { let b = 0; for (let i = 0; i < pool.length; i++) if (Math.abs(pool[i] - p) < Math.abs(pool[b] - p)) b = i; return b; };
  const d0 = idx(st.events[0]?.p ?? 60);
  return {
    id: `private:${st.id}`,
    name: st.name,
    role: st.role,
    hint: '我的印章',
    lengthTicks: st.lengthTicks,
    register: 'mid',
    timbre: st.timbre,
    events: st.events.map((e) => [e.t, e.d, { d: idx(e.p) - d0 }, e.v]),
  };
}

/** Share one stamp as an ordinary WMF melody (cross-track editable notes). */
export function stampToProject(st: PrivateStamp): Project {
  const base = newProject(st.name);
  const t = st.timbre && timbreById(st.timbre);
  const patch = t ? patchFromTimbre(t) : base.patches[0];
  const len = Math.max(3840, Math.ceil(st.lengthTicks / 3840) * 3840);
  return {
    ...base,
    title: st.name,
    lengthTicks: len,
    patches: [patch],
    tracks: [{ ...base.tracks[0], patchId: patch.id }],
    assistance: { ...base.assistance, rootPitchClass: st.rootPitchClass, scaleIntervals: [...st.scaleIntervals] },
    notes: st.events.map((e, i) => ({
      id: `${st.id}.${i}`, trackId: base.tracks[0].id, startTick: e.t, durationTicks: Math.min(e.d, len - e.t), pitch: e.p, velocity: e.v,
      ...(e.curve ? { pitchCurve: e.curve } : {}),
    })),
    strokes: [],
    extensions: { [EXT]: { sharedStamp: { name: st.name, role: st.role, version: st.version } } },
  };
}

export function exportLibrary(stamps: PrivateStamp[]): string {
  return JSON.stringify({ format: LIBRARY_FORMAT, version: 1, exportedAt: new Date().toISOString(), stamps }, null, 2) + '\n';
}

/** Parse a library backup; data only, validated field by field. */
export function importLibrary(text: string): { ok: true; stamps: PrivateStamp[] } | { ok: false; error: string } {
  let d: unknown;
  try { d = JSON.parse(text); } catch { return { ok: false, error: '不是有效的 JSON。' }; }
  const o = d as { format?: unknown; version?: unknown; stamps?: unknown };
  if (o?.format !== LIBRARY_FORMAT) return { ok: false, error: '這不是本軌的印章庫備份。' };
  if (o.version !== 1) return { ok: false, error: `不支援的印章庫版本：${String(o.version)}` };
  if (!Array.isArray(o.stamps) || o.stamps.length > 500) return { ok: false, error: '印章清單格式不對。' };
  const ok: PrivateStamp[] = [];
  const num = (x: unknown, lo: number, hi: number) => typeof x === 'number' && Number.isFinite(x) && x >= lo && x <= hi;
  for (const s of o.stamps as PrivateStamp[]) {
    if (!s || typeof s.name !== 'string' || !['lead', 'bg', 'deco', 'form'].includes(s.role) || !Array.isArray(s.events) || !s.events.length || s.events.length > 512) return { ok: false, error: '有印章的資料不完整。' };
    if (!s.events.every((e) => num(e.t, 0, 1e6) && num(e.d, 1, 1e6) && num(e.p, 0, 127) && num(e.v, 0, 1))) return { ok: false, error: `「${s.name}」的音符資料超出範圍。` };
    ok.push({ ...s, id: newId('stamp'), name: s.name.slice(0, 40), createdAt: Date.now(), version: 1 });
  }
  return { ok: true, stamps: ok };
}
