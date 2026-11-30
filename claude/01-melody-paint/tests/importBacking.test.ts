import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import { newProject } from '../src/domain/project';
import type { Note, Project } from '../src/domain/types';
import { exportWild, parseWild } from '../src/storage/wmf';
import { applyBacking, backingById, backingOf, isLockedTrack } from '../src/harmony/backings';
import { asNewWork, fitInfo, mergeIntoWork, suggestRoles } from '../src/harmony/importBacking';
import { buildGuide } from '../src/harmony/guide';
import { harmonyOf } from '../src/harmony/model';

const KIT = resolve(__dirname, '../../../docs/wild-composer-kit');
const validate = new Ajv2020({ strict: false }).compile(JSON.parse(readFileSync(`${KIT}/contracts/wmf-melody-v0.1.schema.json`, 'utf8')));
const fixture = (n: string) => parseWild(readFileSync(`${KIT}/fixtures/${n}`, 'utf8')).project!;

/** What 02 exports: a harmony-only work (02 strips + notes on harmony/bass voices). */
function harmonyOnlyFrom02(bars = 4, tempo = 84): Project {
  const p = applyBacking({ ...newProject('02 和聲'), tempoBpm: tempo, lengthTicks: bars * 3840, tracks: [] as never, notes: [] }, backingById('royal')!);
  // as 02 exports it: no backing record, just the harmony voices
  const ext = { ...(p.extensions?.['claude.wild-composer'] as Record<string, unknown>) };
  delete ext.backing;
  return { ...p, extensions: { 'claude.wild-composer': ext } };
}
/** What 02 exports as 旋律＋和聲: the melody fixture plus harmony voices. */
function mergedFrom02(): Project {
  const ref = fixture('melody-reference.wild.json');
  const p = applyBacking(ref, backingById('pop-loop')!);
  const ext = { ...(p.extensions?.['claude.wild-composer'] as Record<string, unknown>) };
  delete ext.backing;
  return { ...p, extensions: { ...(p.extensions ?? {}), 'claude.wild-composer': ext } };
}
const myWork = (bars = 4): Project => ({ ...newProject('我的'), lengthTicks: bars * 3840, notes: [{ id: 'mine', trackId: 'lead', startTick: 480, durationTicks: 900, pitch: 64.25, velocity: 0.7 } as Note] });

describe('02 harmony-only WMF as a backing (G03)', () => {
  it('suggested roles: only the 02 harmony voices are backing, nothing is assumed for other voices', () => {
    const src = harmonyOnlyFrom02();
    const r = suggestRoles(src);
    const h = harmonyOf(src)!;
    expect(r.backing.sort()).toEqual([h.harmonyTrackId, h.bassTrackId].sort());
    const plain = fixture('melody-reference.wild.json');
    expect(suggestRoles(plain).backing).toEqual([]);
    expect(suggestRoles(plain).melody).toEqual(plain.tracks.map((t) => t.id));
  });
  it('as a new work: notes unchanged, locked backing, a known guide', () => {
    const src = harmonyOnlyFrom02();
    const p = asNewWork(src, suggestRoles(src));
    expect(p.notes).toEqual(src.notes);
    expect(p.tempoBpm).toBe(src.tempoBpm);
    for (const id of backingOf(p)!.trackIds) expect(isLockedTrack(p, id)).toBe(true);
    expect(buildGuide(p)!.regions.every((r) => r.confidence === 'known')).toBe(true);
    expect(validate(JSON.parse(exportWild(p)))).toBe(true);
  });
  it('into my work: my melody is untouched; the backing notes are copies with fresh ids; same-length = as is', () => {
    const cur = myWork();
    const src = harmonyOnlyFrom02();
    const r = mergeIntoWork(cur, src, suggestRoles(src), 'asis');
    if ('error' in r) throw new Error(r.error);
    const p = r.project;
    expect(p.notes.find((n) => n.id === 'mine')).toEqual(cur.notes[0]);
    expect(p.notes.filter((n) => n.id !== 'mine').map((n) => [n.startTick, n.durationTicks, n.pitch, n.velocity])).toEqual(src.notes.map((n) => [n.startTick, n.durationTicks, n.pitch, n.velocity]));
    expect(new Set(p.notes.map((n) => n.id)).size).toBe(p.notes.length);
    expect(harmonyOf(p)!.regions.length).toBe(4);
    expect(buildGuide(p)!.regions.length).toBe(4);
    expect(validate(JSON.parse(exportWild(p)))).toBe(true);
  });
});

describe('time and length differences (G22, G23)', () => {
  it('a 4-bar backing on an 8-bar work: loop (twice) or once — explicit, all events inside, ids unique', () => {
    const cur = myWork(8);
    const src = harmonyOnlyFrom02(4, 84);
    const info = fitInfo(cur, src);
    expect(info.sameTempo).toBe(false);
    expect(info.options).toEqual(['loop', 'asis']);
    const loop = mergeIntoWork(cur, src, suggestRoles(src), 'loop');
    if ('error' in loop) throw new Error(loop.error);
    expect(harmonyOf(loop.project)!.regions.length).toBe(8);
    expect(loop.note).toContain('重複 2 次');
    expect(loop.note).toContain('84 BPM');
    expect(loop.project.tempoBpm).toBe(cur.tempoBpm);
    const once = mergeIntoWork(cur, src, suggestRoles(src), 'asis');
    if ('error' in once) throw new Error(once.error);
    expect(harmonyOf(once.project)!.regions.length).toBe(4);
    for (const q of [loop.project, once.project]) {
      for (const n of q.notes) expect(n.startTick + n.durationTicks).toBeLessThanOrEqual(q.lengthTicks);
      expect(new Set(q.notes.map((n) => n.id)).size).toBe(q.notes.length);
      expect(q.notes.find((n) => n.id === 'mine')).toEqual(cur.notes[0]);
    }
    expect(mergeIntoWork(cur, src, suggestRoles(src), 'extend')).toHaveProperty('error');
  });
  it('an 8-bar backing on a 4-bar work: extend the canvas or cut the backing — never the melody', () => {
    const cur = myWork(4);
    const src = harmonyOnlyFrom02(8);
    const ext = mergeIntoWork(cur, src, suggestRoles(src), 'extend');
    const cut = mergeIntoWork(cur, src, suggestRoles(src), 'cut');
    if ('error' in ext || 'error' in cut) throw new Error('fit');
    expect(ext.project.lengthTicks).toBe(8 * 3840);
    expect(cut.project.lengthTicks).toBe(4 * 3840);
    expect(harmonyOf(cut.project)!.regions.length).toBe(4);
    for (const q of [ext.project, cut.project]) expect(q.notes.find((n) => n.id === 'mine')).toEqual(cur.notes[0]);
  });
  it('a non-whole-bar source is safe', () => {
    const cur = myWork(4);
    const src = { ...harmonyOnlyFrom02(4), lengthTicks: 4 * 3840 - 600 };
    src.notes = src.notes.filter((n) => n.startTick < src.lengthTicks).map((n) => ({ ...n, durationTicks: Math.min(n.durationTicks, src.lengthTicks - n.startTick) }));
    const r = mergeIntoWork(cur, src, suggestRoles(src), 'loop');
    if ('error' in r) throw new Error(r.error);
    for (const n of r.project.notes) expect(n.startTick + n.durationTicks).toBeLessThanOrEqual(r.project.lengthTicks);
  });
});

describe('02 melody + harmony WMF (G04)', () => {
  it('the user decides the roles; the melody voices come in as editable melody, never as a chord', () => {
    const src = mergedFrom02();
    const roles = suggestRoles(src);
    expect(roles.melody).toEqual(['lead', 'reply']);
    const p = asNewWork(src, roles);
    expect(isLockedTrack(p, 'lead')).toBe(false);
    expect(isLockedTrack(p, 'reply')).toBe(false);
    const ref = fixture('melody-reference.wild.json');
    for (const n of ref.notes) expect(p.notes.find((x) => x.id === n.id)).toEqual(n);
    // the guide only listens to the backing voices
    expect(buildGuide(p)!.regions.every((r) => r.sourceTrackIds.every((id) => !['lead', 'reply'].includes(id)))).toBe(true);
  });
  it('a plain multi-voice file chosen as backing gets an ESTIMATED guide (not invented)', () => {
    const ref = fixture('melody-reference.wild.json');
    const p = asNewWork(ref, { backing: ['reply'], melody: ['lead'] });
    const g = buildGuide(p)!;
    expect(g.regions.length).toBeGreaterThan(0);
    expect(g.regions.every((r) => r.confidence !== 'known')).toBe(true);
  });
});

describe('round trip with 02 (G26)', () => {
  it('01 work with a backing exports a valid WMF that 02 reads back with the same strips', () => {
    const cur = myWork();
    const src = harmonyOnlyFrom02();
    const r = mergeIntoWork(cur, src, suggestRoles(src), 'asis');
    if ('error' in r) throw new Error(r.error);
    const text = exportWild(r.project);
    expect(validate(JSON.parse(text))).toBe(true);
    const back = parseWild(text);
    expect(back.ok).toBe(true);
    expect(harmonyOf(back.project!)!.regions.map((x) => x.upper)).toEqual(harmonyOf(src)!.regions.map((x) => x.upper));
  });
});
