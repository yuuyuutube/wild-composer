import { describe, expect, it } from 'vitest';
import { parseWild, semanticEqual, exportWild } from '@core/storage/wmf';
import { parseMidi } from '@core/storage/midi';
import { referenceProject, REF_LEN } from '../src/model/reference';
import { blockFromGroove, blockFromProject, detectRoles } from '../src/model/blocks';
import { addSection, clipSpan, copyClipsTo, coverage, deleteClips, deleteSection, duplicateSection, layout, moveClips, moveSection, newSong, placeBlock, repeatClips, resizeSection, setErased, setTransition, sliceClips, songLength, splitSection, swapBlock, trimClip, validateSong } from '../src/model/song';
import { buildLayout, LAYOUTS } from '../src/model/templates';
import { materialize, windowPlan } from '../src/model/materialize';
import { applySculpt, SCULPTS } from '../src/model/sculpt';
import { canGrow, growCandidates, GROWS, windowNotes } from '../src/model/grow';
import { exportCollageMidi, exportWmf, makeBackup, readBackup } from '../src/model/io';
import { BAR, BEAT, GROOVE_PART } from '../src/model/types';

const ref = (w: 'A' | 'A1' | 'A2') => blockFromProject(referenceProject(w), { tool: 'reference', title: w });
const seeds = () => [ref('A'), ref('A1'), ref('A2')];

describe('reference material (spec §17.1)', () => {
  it('is legal WMF with the exact notes', () => {
    for (const w of ['A', 'A1', 'A2'] as const) {
      const p = referenceProject(w);
      const r = parseWild(JSON.parse(exportWild(p)));
      expect(r.ok, r.errors.join()).toBe(true);
      expect(p.lengthTicks).toBe(15360);
      expect(p.tempoBpm).toBe(100);
      expect(p.notes.filter((n) => n.trackId === 'melody').map((n) => n.pitch)).toEqual(
        w === 'A' ? [64, 67, 64, 64, 60, 57, 60, 57, 65, 62, 59, 55] : w === 'A1' ? [64, 67, 64, 64, 60, 57, 60, 57, 65, 62, 67, 71] : [64, 67, 64, 64, 60, 57, 60, 56, 65, 62, 59, 55],
      );
    }
    expect(referenceProject('A2').notes.filter((n) => n.trackId === 'harmony' && n.startTick === 7680).map((n) => n.pitch)).toEqual([53, 56, 60, 62]);
    expect(referenceProject('A').notes.filter((n) => n.trackId === 'bass').map((n) => n.pitch)).toEqual([36, 45, 41, 43]);
  });
  it('roles come from track names; unknown stays unknown', () => {
    const b = ref('A');
    expect(b.parts.map((p) => p.role)).toEqual(['melody', 'harmony', 'bass']);
    const p = referenceProject('A');
    const anon = { ...p, tracks: p.tracks.map((t, i) => ({ ...t, name: `軌 ${i}` })) };
    expect(Object.values(detectRoles(anon, 'file'))).toEqual(['unknown', 'unknown', 'unknown']);
  });
});

describe('layouts (C06)', () => {
  it('six P0 layouts, each a playable 16-bar piece from three 4-bar seeds', () => {
    const p0 = LAYOUTS.filter((l) => l.tier === 'p0');
    expect(p0.length).toBeGreaterThanOrEqual(6);
    const sigs = new Set<string>();
    for (const def of p0) {
      const s = buildLayout(def, seeds());
      expect(validateSong(s)).toEqual([]);
      expect(songLength(s)).toBe(16 * BAR + layout(s).reduce((n, x) => n + x.restAfter, 0));
      const plan = materialize(s, { forExport: true });
      expect(plan.notes.length).toBeGreaterThan(20);
      sigs.add(plan.notes.map((n) => `${n.start}:${n.pitch}`).join(','));
    }
    expect(sigs.size).toBe(p0.length); // they really sound different
  });
  it('one seed is enough (C03) and the seeds are never changed', () => {
    const a = ref('A');
    const before = JSON.stringify(a.snapshot);
    const s = buildLayout(LAYOUTS[0], [a]);
    expect(s.sections.length).toBe(4);
    expect(JSON.stringify(s.blocks[0].snapshot)).toBe(before);
  });
  it('seeds of different length are not cut (C07)', () => {
    const p = referenceProject('A');
    const long = blockFromProject({ ...p, lengthTicks: REF_LEN + 2 * BEAT }, { tool: 'file', title: 'long' });
    const s = buildLayout(LAYOUTS[0], [ref('A'), long]);
    expect(s.sections[1].lengthTicks).toBe(REF_LEN + 2 * BEAT);
  });
});

describe('arranging (C08, C11, C12)', () => {
  const base = () => {
    let s = newSong('t', 100);
    const r = addSection(s, { lengthTicks: 4 * BAR });
    s = placeBlock(r.song, ref('A'), r.sectionId, 0).song;
    return s;
  };
  it('copies get unique ids; editing one leaves the others and the block alone', () => {
    let s = base();
    const c0 = s.clips[0];
    const r = repeatClips(s, [c0.id], 3);
    s = r.song;
    const ids = s.clips.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    const blockBefore = JSON.stringify(s.blocks[0].snapshot);
    s = setErased(s, [c0.laneId], 0, BAR, true);
    const copy = s.clips.find((c) => c.id === r.clipIds[0])!;
    expect(copy.erased).toEqual([]);
    expect(JSON.stringify(s.blocks[0].snapshot)).toBe(blockBefore);
  });
  it('deleting a section asks: close the gap or keep it', () => {
    let s = base();
    s = addSection(s, { lengthTicks: 2 * BAR }).song;
    s = placeBlock(s, ref('A1'), s.sections[1].id, 0).song;
    const startOf2 = (x: typeof s) => layout(x)[x.sections.length - 1].start;
    const added = addSection(s, { lengthTicks: 4 * BAR });
    s = placeBlock(added.song, ref('A2'), added.sectionId, 0).song;
    const lastBefore = startOf2(s);
    const keep = deleteSection(s, s.sections[1].id, 'keep');
    expect(startOf2(keep)).toBe(lastBefore); // nothing after it moved
    const close = deleteSection(s, s.sections[1].id, 'close');
    expect(startOf2(close)).toBe(lastBefore - 2 * BAR);
    // the clips of the last section kept their place inside it
    const last = close.sections[close.sections.length - 1].id;
    expect(close.clips.filter((c) => c.sectionId === last).every((c) => c.at === 0)).toBe(true);
  });
  it('move / duplicate / split / resize keep music intact', () => {
    let s = base();
    const dup = duplicateSection(s, s.sections[0].id);
    if ('error' in dup) throw new Error(dup.error);
    s = dup.song;
    expect(s.clips.length).toBe(6);
    s = moveSection(s, s.sections[1].id, 0);
    const sp = splitSection(s, s.sections[0].id, 2 * BAR);
    if ('error' in sp) throw new Error(sp.error);
    s = sp.song;
    expect(validateSong(s)).toEqual([]);
    // splitting does not change what is heard
    const notesBefore = materialize(base()).notes.length;
    expect(materialize(s).notes.length).toBe(notesBefore * 2);
    const longer = resizeSection(s, s.sections[0].id, 4 * BAR, 'repeat');
    expect(layout(longer)[0].end).toBe(4 * BAR);
    const rest = resizeSection(s, s.sections[0].id, 3 * BAR, 'rest');
    expect(rest.clips.length).toBe(s.clips.length);
    const shorter = resizeSection(s, s.sections[0].id, BAR, 'rest');
    for (const c of shorter.clips.filter((c) => c.sectionId === s.sections[0].id)) expect(c.at + c.length * c.scale).toBeLessThanOrEqual(BAR);
  });
  it('slice and trim never change the block', () => {
    let s = base();
    const id = s.clips[0].id;
    s = sliceClips(s, [id], 2 * BAR);
    expect(s.clips.length).toBe(4);
    const t = trimClip(s, id, 0, BAR);
    if ('error' in t) throw new Error(t.error);
    expect(t.clips.find((c) => c.id === id)!.length).toBe(BAR);
    expect(validateSong(t)).toEqual([]);
    const moved = moveClips(t, [id], { dAt: BEAT });
    expect(moved.clips.find((c) => c.id === id)!.at).toBe(BEAT);
    const gone = deleteClips(moved, [id]);
    expect(gone.clips.some((c) => c.id === id)).toBe(false);
    const cp = copyClipsTo(gone, [gone.clips[0].id], gone.sections[0].id, 3 * BAR);
    expect(cp.clipIds.length).toBe(1);
  });
});

describe('sculpt (C13, C14)', () => {
  it('erasing silences only the chosen lane and range; restoring gives back the same notes', () => {
    const s = buildLayout(LAYOUTS.find((l) => l.id === 'dialogue')!, seeds());
    const everyone = applySculpt(s, 'everyone', s.sections.map((x) => x.id));
    const full = materialize(everyone, { forExport: true });
    const mel = everyone.lanes.find((l) => l.role === 'melody')!;
    const erased = setErased(everyone, [mel.id], 0, 4 * BAR, true);
    const pe = materialize(erased, { forExport: true });
    expect(pe.notes.filter((n) => n.laneId === mel.id && n.start < 4 * BAR).length).toBe(0);
    expect(pe.notes.filter((n) => n.laneId !== mel.id).length).toBe(full.notes.filter((n) => n.laneId !== mel.id).length);
    const back = setErased(erased, [mel.id], 0, 4 * BAR, false);
    expect(materialize(back, { forExport: true }).notes.map((n) => [n.key, n.start, n.dur, n.pitch, n.velocity])).toEqual(full.notes.map((n) => [n.key, n.start, n.dur, n.pitch, n.velocity]));
  });
  it('locked lanes are never touched by suggestions', () => {
    let s = buildLayout(LAYOUTS[0], seeds());
    s = applySculpt(s, 'everyone', s.sections.map((x) => x.id));
    const h = s.lanes.find((l) => l.role === 'harmony')!;
    s = { ...s, lanes: s.lanes.map((l) => (l.id === h.id ? { ...l, locked: true } : l)) };
    const before = s.clips.filter((c) => c.laneId === h.id).map((c) => JSON.stringify(c.erased));
    for (const def of SCULPTS) {
      const out = applySculpt(s, def.id, s.sections.map((x) => x.id));
      expect(out.clips.filter((c) => c.laneId === h.id).map((c) => JSON.stringify(c.erased))).toEqual(before);
    }
  });
  it('a long note crossing into an erased range is cut there, never left hanging (C19)', () => {
    let s = newSong();
    const r = addSection(s);
    s = placeBlock(r.song, ref('A'), r.sectionId, 0).song;
    const h = s.lanes.find((l) => l.role === 'harmony')!;
    s = setErased(s, [h.id], BAR + BAR / 2, 2 * BAR, true);
    const notes = materialize(s).notes.filter((n) => n.laneId === h.id && n.start === BAR);
    expect(notes.length).toBe(3);
    for (const n of notes) expect(n.start + n.dur).toBe(BAR + BAR / 2);
    expect(coverage(s, h.id, BAR, 2 * BAR).erased).toBeCloseTo(0.5);
  });
});

describe('transitions (C18)', () => {
  const two = () => {
    let s = newSong();
    const a = addSection(s);
    s = placeBlock(a.song, ref('A'), a.sectionId, 0).song;
    const b = addSection(s);
    s = placeBlock(b.song, ref('A1'), b.sectionId, 0).song;
    return s;
  };
  it('a breath inserts exactly the chosen rest', () => {
    const base = two();
    const s2 = setTransition(base, base.sections[0].id, 'breath', 2);
    expect(songLength(s2)).toBe(8 * BAR + 2 * BEAT);
    expect(layout(s2)[1].start).toBe(4 * BAR + 2 * BEAT);
    // a seam that is not in this song: nothing is set
    expect(setTransition(base, two().sections[0].id, 'breath', 2).transitions.length).toBe(0);
    // the last section has no seam
    expect(setTransition(base, base.sections[1].id, 'breath', 2).transitions.length).toBe(0);
  });
  it('fade in / out shape the gain, hush silences, direct changes nothing', () => {
    const s = two();
    const first = s.sections[0].id;
    const direct = materialize(setTransition(s, first, 'direct', 2));
    expect(direct.notes.length).toBe(materialize(s).notes.length);
    const fin = materialize(setTransition(s, first, 'fadein', 4));
    const lane = fin.lanes[0];
    const at = (x: number) => { let v = 1; for (let i = 1; i < lane.auto.length; i++) if (x <= lane.auto[i][0]) { const [a, va] = lane.auto[i - 1]; const [b, vb] = lane.auto[i]; v = b === a ? vb : va + ((vb - va) * (x - a)) / (b - a); break; } return v; };
    expect(at(4 * BAR + 10)).toBeLessThan(0.1);
    expect(at(5 * BAR + 10)).toBeCloseTo(1, 2);
    const fout = materialize(setTransition(s, first, 'fadeout', 4)).lanes[0];
    expect(fout.auto.some(([x, v]) => x > 3 * BAR && x < 4 * BAR && v < 0.5)).toBe(true);
    const hush = materialize(setTransition(s, first, 'hush', 2));
    expect(hush.notes.filter((n) => n.start >= 4 * BAR - 2 * BEAT && n.start < 4 * BAR).length).toBe(0);
    expect(hush.notes.filter((n) => n.start < 4 * BAR - 2 * BEAT).every((n) => n.start + n.dur <= 4 * BAR - 2 * BEAT)).toBe(true);
  });
});

describe('grow (C16, C17)', () => {
  const setup = () => {
    let s = newSong();
    const r = addSection(s);
    s = placeBlock(r.song, ref('A'), r.sectionId, 0).song;
    const mel = s.clips.find((c) => s.lanes.find((l) => l.id === c.laneId)!.role === 'melody')!;
    return { s, mel, b: s.blocks[0] };
  };
  it('chords are refused as a melody; drums too', () => {
    const { s, b } = setup();
    const harm = s.clips.find((c) => c.partId === 'harmony')!;
    expect(canGrow(b, harm)).toMatch(/和弦/);
    const g = blockFromGroove('velvet', 2, 100)!;
    expect(canGrow(g, { ...harm, partId: GROOVE_PART })).toMatch(/鼓/);
  });
  it('every P0 variation (≥ 6) gives candidates; each only changes the chosen part', () => {
    const { mel, b } = setup();
    const ops = GROWS.filter((g) => g.tier === 'p0');
    expect(ops.length).toBeGreaterThanOrEqual(6);
    for (const g of GROWS.filter((x) => x.id !== 'breed')) { // 育種 needs a second line (tests/p1.test.ts)
      const cands = growCandidates(b, mel, g.id, 3);
      expect(cands.length, g.id).toBeGreaterThanOrEqual(1);
      for (const c of cands) {
        if (!c.block) continue;
        expect(c.block.parentIds).toEqual([b.id]);
        expect(c.block.familyId).toBe(b.familyId);
        expect(parseWild(c.block.snapshot).ok).toBe(true);
        const other = (p: typeof b.snapshot) => p.notes.filter((n) => n.trackId !== 'melody' && !n.trackId.startsWith('resp-')).map((n) => JSON.stringify(n));
        expect(other(c.block.snapshot)).toEqual(other(b.snapshot));
        if (g.id !== 'response') expect(windowNotes(c.block, mel).map((n) => `${n.startTick}:${n.pitch}:${n.durationTicks}`).join()).not.toBe(windowNotes(b, mel).map((n) => `${n.startTick}:${n.pitch}:${n.durationTicks}`).join());
      }
    }
    expect(growCandidates(b, mel, 'ending').length).toBeGreaterThanOrEqual(2);
  });
  it('a new ending keeps the first half; free pitch stays free', () => {
    const { mel, b } = setup();
    const p = b.snapshot;
    const bent = blockFromProject({ ...p, notes: p.notes.map((n) => (n.id === 'm0a' ? { ...n, pitch: 64.37, pitchCurve: [{ tickOffset: 0, semitones: 0 }, { tickOffset: 480, semitones: 0.5 }] } : n)) }, { tool: 'file', title: 'bent' });
    const c = { ...mel, blockId: bent.id };
    for (const cand of growCandidates(bent, c, 'ending')) {
      const ns = windowNotes(cand.block!, c);
      expect(ns[0].pitch).toBe(64.37);
      expect(ns[0].pitchCurve).toEqual([{ tickOffset: 0, semitones: 0 }, { tickOffset: 480, semitones: 0.5 }]);
      expect(ns.slice(0, 6).map((n) => n.pitch)).toEqual(windowNotes(bent, c).slice(0, 6).map((n) => n.pitch));
    }
    for (const cand of growCandidates(bent, c, 'octave')) expect(windowNotes(cand.block!, c)[0].pitch % 1).toBeCloseTo(0.37, 5);
  });
  it('swapping in a variation changes only that clip', () => {
    let { s, mel, b } = setup();
    s = repeatClips(s, [mel.id], 1).song;
    const v = growCandidates(b, mel, 'rhythm')[0].block!;
    const out = swapBlock(s, [mel.id], v);
    expect(out.clips.find((c) => c.id === mel.id)!.blockId).toBe(v.id);
    expect(out.clips.filter((c) => c.id !== mel.id).every((c) => c.blockId === b.id)).toBe(true);
    expect(validateSong(out)).toEqual([]);
  });
});

describe('export (C30, C31, C32, C28)', () => {
  it('WMF of the whole song and of a range are legal and complete', () => {
    const s = buildLayout(LAYOUTS[0], seeds());
    const w = exportWmf(s);
    expect(w.parts.length).toBe(1);
    const r = parseWild(JSON.parse(JSON.stringify(w.parts[0].project)));
    expect(r.ok, r.errors.join()).toBe(true);
    expect(w.parts[0].project.notes.length).toBe(materialize(s, { forExport: true }).notes.length);
    const part = exportWmf(s, { range: { a: 4 * BAR, b: 8 * BAR } });
    const p = part.parts[0].project;
    expect(p.lengthTicks).toBe(4 * BAR);
    expect(parseWild(p).ok).toBe(true);
    expect(p.notes.every((n) => n.startTick + n.durationTicks <= p.lengthTicks)).toBe(true);
  });
  it('MIDI has the tempo, the notes, the drums on channel 10 and the end silence', () => {
    let s = buildLayout(LAYOUTS[0], seeds());
    const g = blockFromGroove('velvet', 4, 100)!;
    s = placeBlock(s, g, s.sections[1].id, 0).song;
    const m = exportCollageMidi(s, { withDrums: true });
    const parsed = parseMidi(m.bytes);
    expect(parsed.division).toBe(960);
    expect(parsed.tracks[0].tempo).toBe(600000);
    const drums = parsed.tracks.flatMap((t) => t.notes).filter((n) => n.ch === 9);
    expect(drums.length).toBeGreaterThan(8);
    expect(parsed.tracks.every((t) => t.endTick === songLength(s))).toBe(true);
  });
  it('a full backup restores everything; corrupt or foreign files are refused', () => {
    let s = buildLayout(LAYOUTS[4], seeds());
    s = setTransition(s, s.sections[0].id, 'breath', 1);
    const text = makeBackup(s);
    const r = readBackup(text);
    expect(r.ok, r.errors.join()).toBe(true);
    expect(semanticEqual(r.song, s)).toBe(true);
    expect(materialize(r.song!).notes.length).toBe(materialize(s).notes.length);
    expect(readBackup('{oops').ok).toBe(false);
    expect(readBackup(JSON.stringify({ format: 'x' })).ok).toBe(false);
    const future = JSON.parse(text);
    future.version = 9;
    expect(readBackup(JSON.stringify(future)).errors[0]).toMatch(/第 9 版/);
    const broken = JSON.parse(text);
    broken.song.clips[0].laneId = 'nope';
    expect(readBackup(JSON.stringify(broken)).ok).toBe(false);
  });
  it('window plans are re-based and cut at the window end', () => {
    const s = buildLayout(LAYOUTS[0], seeds());
    const w = windowPlan(materialize(s), 2 * BAR, 6 * BAR);
    expect(w.lengthTicks).toBe(4 * BAR);
    expect(w.notes.every((n) => n.start >= 0 && n.start + n.dur <= 4 * BAR)).toBe(true);
    expect(clipSpan(s, s.clips[0]).start).toBe(0);
  });
});
