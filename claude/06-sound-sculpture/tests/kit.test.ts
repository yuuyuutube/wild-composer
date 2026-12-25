import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { recipeOf, TIMBRES } from '@core/audio/patches';
import { parseWild, exportWild } from '@core/storage/wmf';
import { fromPatch, fromTimbre, instrument, makeFx, readInstrument, safeInstrument, toPatch, writeInstrument } from '@kit/instrument';
import { groundOf, note, toProject } from '@kit/ground';
import { ready, speak } from '@kit/play';
import { History } from '@kit/history';
import { degreeOf, chord, pitchOfName, weight } from '@kit/theory';

const two = () => { const a = fromTimbre('amber')!, b = fromTimbre('roundbass')!; return instrument({ id: 'i', name: '兩層', layers: [{ ...a.layers[0], id: 'a' }, { ...b.layers[0], id: 'b', semis: -12, hi: 72, gain: 0.5 }], fx: [makeFx('reverb'), makeFx('chorus')], play: { voices: 'mono', glide: 0.1 } }); };

describe('instrument contract', () => {
  it('every house timbre reads as an instrument and is inside the safe limits unchanged', () => { for (const t of TIMBRES) { const i = fromTimbre(t.id)!; expect(safeInstrument(i).layers).toEqual(i.layers); } });
  it('writes and reads back the same instrument', () => { const i = two(), r = readInstrument(writeInstrument(i)); expect(r.ok && r.inst).toEqual(safeInstrument(i)); });
  it('refuses broken files with a reason and clamps dangerous values', () => {
    for (const x of ['{', '{}', '{"format":"wild-instrument","version":"2.0.0"}', '{"format":"wild-instrument","version":"0.1.0","layers":[]}']) expect(readInstrument(x).ok).toBe(false);
    const i = two(); i.layers[0].recipe.gain = 99; i.layers[0].recipe.filter = { type: 'lowpass', base: 4, q: 900 }; i.fx = [makeFx('delay', { back: 5 })]; const r = readInstrument(writeInstrument(i)); if (!r.ok) throw new Error(r.error);
    expect(r.inst.layers[0].recipe.gain).toBe(4); expect(r.inst.layers[0].recipe.filter!.q).toBe(18); expect(r.inst.fx[0].p.back).toBe(0.75);
  });
  it('keeps unknown keys from a newer 0.x file', () => { const r = readInstrument({ ...two(), version: '0.3.0', extensions: { later: 1 }, brandNew: { a: 1 } }); expect(r.ok && (r.inst as unknown as { brandNew: unknown }).brandNew).toEqual({ a: 1 }); expect(r.ok && r.warnings.length).toBe(1); });
  it('travels through a WMF patch: full instrument back, playable stack for 01–05, honest losses', () => {
    const i = safeInstrument(two()), { patch, lost } = toPatch(i), r = recipeOf(patch)!; expect(fromPatch(patch)).toEqual(i); expect(r.stack).toHaveLength(1); expect(r.stack![0].semis).toBe(-12); expect(r.space).toBeGreaterThan(0); expect(lost.join()).toMatch(/合唱/); expect(lost.join()).toMatch(/滑行/);
  });
  it('a transposed first layer is transposed in the patch too', () => { const i = two(); i.layers[0].semis = 7; const r = recipeOf(toPatch(i).patch)!; expect(r.gain).toBe(0); expect(r.stack!.map((s) => s.semis)).toEqual([7, -12]); });
});
describe('works', () => {
  const read = (f: string) => parseWild(readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8')).project!;
  it('a work from 01 + 02 becomes surroundings with its real chords, and goes back unchanged', () => {
    const p = read('evaluation/step6/flow-01-melody-over-02.wild.json'), g = groundOf(p); expect(g.melody).not.toBeNull(); expect(g.chordsFrom).toBe('work'); expect(g.chords[0].start).toBe(0); expect(g.chords.reduce((s, c) => s + c.dur, 0)).toBe(g.len);
    const lanes = [...(g.melody ? [g.melody] : []), ...g.backing, ...(g.bass ? [g.bass] : [])], out = toProject(g, lanes).project; expect(parseWild(exportWild(out)).errors).toEqual([]);
    const key = (q: typeof p) => q.notes.map((n) => [n.startTick, n.durationTicks, n.pitch, n.velocity, JSON.stringify(n.pitchCurve ?? null)].join()).sort(); expect(key(out)).toEqual(key(p)); expect(out.patches.map((x) => JSON.stringify(x)).sort()).toEqual(p.patches.filter((x) => p.tracks.some((t) => t.patchId === x.id)).map((x) => JSON.stringify(x)).sort());
  });
  it('microtonal notes and curves survive', () => { const p = parseWild(readFileSync(new URL('../../../docs/wild-composer-kit/fixtures/free-pitch.wild.json', import.meta.url), 'utf8')).project!, g = groundOf(p), out = toProject(g, [...(g.melody ? [g.melody] : []), ...g.backing, ...(g.bass ? [g.bass] : [])]).project; const k = (ns: typeof p.notes) => ns.map((n) => JSON.stringify([n.startTick, n.durationTicks, n.pitch, n.pitchCurve?.map((c) => [c.tickOffset, c.semitones]) ?? 0])).sort(); expect(k(out.notes)).toEqual(k(p.notes)); });
});
describe('playing', () => {
  const i = two();
  it('one-voice instruments never overlap themselves and know where they slide from', () => { const r = ready({ id: 'x', name: '', role: 'bass', inst: i, gain: 1, pan: 0, notes: [note(0, 960, 40), note(480, 480, 43), note(1920, 480, 45)] }); expect(r.map((x) => x.d)).toEqual([480, 480, 480]); expect(r.map((x) => x.from)).toEqual([undefined, 40, undefined]); });
  it('articulations really change length, loudness, pitch or tone', () => { const base = speak(i, { d: 960, v: 0.7, p: 40 }, 120, 0); for (const a of ['staccato', 'legato', 'accent', 'ghost', 'mute', 'slap', 'slide', 'fall'] as const) expect(speak(i, { d: 960, v: 0.7, p: 40, art: a }, 120, 0), a).not.toEqual(base); });
  it('undo treats a drag as one step', () => { const h = new History(0); h.hold('拖'); h.set(1, 'x'); h.set(2, 'x'); h.drop(); expect(h.undo()).toBe('拖'); expect(h.now).toBe(0); h.redo(); expect(h.now).toBe(2); });
  it('theory helpers', () => { expect(pitchOfName('C4')).toBe(60); expect(pitchOfName('Bb2')).toBe(46); expect(degreeOf(chord('Dm7'), 41)).toBe('♭3'); expect([0, 960, 1920, 480].map(weight)).toEqual([3, 1, 2, 0]); });
});
