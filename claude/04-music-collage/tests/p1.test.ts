import { describe, expect, it } from 'vitest';
import { referenceProject } from '../src/model/reference';
import { blockFromProject } from '../src/model/blocks';
import { addSection, newSong, placeBlock, resizeSection, setTransition, validateSong, layout } from '../src/model/song';
import { materialize } from '../src/model/materialize';
import { chordRoot, withBridge, BRIDGE_STYLES } from '../src/model/bridge';
import { BAR, BEAT } from '../src/model/types';

const ref = (w: 'A' | 'A1' | 'A2') => blockFromProject(referenceProject(w), { tool: 'reference', title: w });

function twoSections() {
  let s = newSong('t', 100);
  const a = ref('A');
  const r1 = addSection(s, { lengthTicks: a.lengthTicks }); s = r1.song;
  s = placeBlock(s, a, r1.sectionId, 0).song;
  const r2 = addSection(s, { lengthTicks: a.lengthTicks, afterId: r1.sectionId }); s = r2.song;
  s = placeBlock(s, ref('A1'), r2.sectionId, 0).song;
  return { s, first: r1.sectionId, second: r2.sectionId };
}

describe('P1 harmony bridge', () => {
  it('finds chord roots', () => {
    expect(chordRoot([48, 52, 55])).toBe(0);
    expect(chordRoot([45, 57, 60, 64])).toBe(9);
    expect(chordRoot([43, 59, 62, 65])).toBe(7);
  });
  it('does not offer the dominant when the section already ends on it', () => {
    const { s, first } = twoSections();
    expect(withBridge(s, first, 2, 'dominant')).toBeNull();
    expect(withBridge(s, first, 2, 'chromatic')?.plan.chord).toBe('Db7');
    expect(withBridge(s, first, 2, 'sus')?.plan.chord).toBe('G7sus4');
  });
  it('leans into the next chord without touching either section', () => {
    const t0 = twoSections();
    const s = resizeSection(t0.s, t0.first, 3 * BAR); // now ends on Fmaj7
    const first = t0.first;
    const names: string[] = [];
    for (const style of BRIDGE_STYLES) {
      const r = withBridge(s, first, 2, style);
      expect(r, style).not.toBeNull();
      names.push(r!.plan.chord);
      const t = r!.song.transitions.find((x) => x.afterSectionId === first)!;
      expect(t.kind).toBe('bridge');
      expect(validateSong(r!.song)).toEqual([]);
      // the original clips are unchanged
      for (const c of s.clips) expect(r!.song.clips.find((x) => x.id === c.id)).toEqual(c);
      const sp = layout(r!.song)[0];
      const plan = materialize(r!.song);
      const before = materialize(s);
      // outside the bridge window everything sounds the same
      // (held harmony is released where the bridge starts; nothing else moves)
      const outside = (p: typeof plan) => p.notes.filter((n) => n.start < sp.end - 2 * BEAT || n.start >= sp.end).map((n) => `${n.start}:${n.pitch}`).sort();
      expect(outside(plan)).toEqual(outside(before));
      const held = plan.notes.filter((n) => n.start < sp.end - 2 * BEAT && n.start + n.dur > sp.end - 2 * BEAT);
      expect(held.every((n) => ['melody'].includes(r!.song.lanes.find((l) => l.id === n.laneId)!.role))).toBe(true);
      // inside: the bridge chord sounds, the old harmony does not start there
      const inside = plan.notes.filter((n) => n.start >= sp.end - 2 * BEAT && n.start < sp.end);
      expect(inside.some((n) => t.addedClipIds!.includes(n.clipId))).toBe(true);
      // removing the bridge returns the exact song music
      const back = setTransition(r!.song, first, 'direct', 0);
      expect(materialize(back).notes.map((n) => `${n.start}:${n.pitch}:${n.dur}`)).toEqual(before.notes.map((n) => `${n.start}:${n.pitch}:${n.dur}`));
    }
    expect(names).toEqual(['G7', 'Db7', 'G7sus4']);
  });
  it('is not offered without harmony at the seam', () => {
    let s = newSong('t', 100);
    const a = ref('A');
    const r1 = addSection(s, { lengthTicks: BAR * 4 }); s = r1.song;
    s = placeBlock(s, a, r1.sectionId, 0, { parts: ['melody'] }).song;
    const r2 = addSection(s, { lengthTicks: BAR * 4, afterId: r1.sectionId }); s = r2.song;
    s = placeBlock(s, a, r2.sectionId, 0).song;
    expect(withBridge(s, r1.sectionId, 2, 'dominant')).toBeNull();
  });
});

import { enforceLocks, growCandidates, windowNotes } from '../src/model/grow';
import { clampScale, secondsScale, setClipScale, swapBlock, clipSpan } from '../src/model/song';

function oneClip() {
  let s = newSong('t', 100);
  const a = ref('A');
  const r = addSection(s, { lengthTicks: a.lengthTicks }); s = r.song;
  const p = placeBlock(s, a, r.sectionId, 0, { parts: ['melody'] });
  return { s: p.song, a, c: p.song.clips.find((x) => x.id === p.clipIds[0])! };
}
const sig = (ns: { startTick: number; durationTicks: number; pitch: number }[]) => ns.map((n) => `${n.startTick}/${n.durationTicks}/${n.pitch}`);

describe('P1 grow locks', () => {
  it('rhythm lock keeps every onset and length; pitch lock every pitch', () => {
    const { a, c } = oneClip();
    const orig = windowNotes(a, c);
    for (const op of ['ending', 'mirror', 'stranger', 'octave'] as const) {
      for (const g of growCandidates(a, c, op, 3, ['rhythm'])) {
        const ns = windowNotes(g.block!, c);
        expect(ns.map((n) => `${n.startTick}/${n.durationTicks}`), `${op} ${g.id}`).toEqual(orig.map((n) => `${n.startTick}/${n.durationTicks}`));
        expect(sig(ns)).not.toEqual(sig(orig));
      }
    }
    for (const g of growCandidates(a, c, 'rhythm', 1, ['pitch'])) {
      const ns = windowNotes(g.block!, c);
      expect(ns.map((n) => n.pitch)).toEqual(orig.map((n) => n.pitch));
    }
  });
  it('a variation that cannot keep the lock is left out', () => {
    const { a, c } = oneClip();
    expect(growCandidates(a, c, 'slower', 1, ['rhythm'])).toEqual([]);
    expect(growCandidates(a, c, 'octave', 1, ['pitch'])).toEqual([]);
  });
  it('head / tail locks keep the opening and the last notes', () => {
    const { a, c } = oneClip();
    const orig = windowNotes(a, c);
    for (const g of growCandidates(a, c, 'mirror', 1, ['head'])) expect(sig(windowNotes(g.block!, c)).slice(0, 3)).toEqual(sig(orig).slice(0, 3));
    for (const g of growCandidates(a, c, 'octave', 1, ['tail'])) expect(sig(windowNotes(g.block!, c)).slice(-1)).toEqual(sig(orig).slice(-1));
    expect(enforceLocks(orig, orig.map((n) => ({ ...n })), ['rhythm'])).toBeNull();
  });
});

describe('P1 breeding and backtracking', () => {
  it('children have two parents, keep the window, and the parents are untouched', () => {
    const { s, a, c } = oneClip();
    const mate = ref('A1');
    const before = JSON.stringify(a.snapshot);
    const kids = growCandidates(a, c, 'breed', 1, [], { block: mate, partId: 'melody', offset: 0, length: mate.lengthTicks });
    expect(kids.map((k) => k.id)).toEqual(['breed-rhythm-a', 'breed-rhythm-b', 'breed-halves']);
    for (const k of kids) {
      expect(k.block!.parentIds).toEqual([a.id, mate.id]);
      expect(k.block!.familyId).toBe(a.familyId);
      const ns = windowNotes(k.block!, c);
      expect(ns.every((n) => n.startTick >= c.offset && n.startTick < c.offset + c.length)).toBe(true);
    }
    // this line's rhythm, the mate's pitches (moved by octaves only)
    const ra = windowNotes(kids[0].block!, c);
    expect(ra.map((n) => n.startTick)).toEqual(windowNotes(a, c).map((n) => n.startTick));
    expect(ra.map((n) => n.pitch % 12)).toEqual(windowNotes(mate, { ...c, offset: 0, length: mate.lengthTicks }).map((n) => n.pitch % 12));
    expect(JSON.stringify(a.snapshot)).toBe(before);
    // locks apply to breeding too
    const locked = growCandidates(a, c, 'breed', 1, ['pitch'], { block: mate, partId: 'melody', offset: 0, length: mate.lengthTicks });
    for (const k of locked) expect(windowNotes(k.block!, c).map((n) => n.pitch)).toEqual(windowNotes(a, c).map((n) => n.pitch));
    // back to the first version: the clip plays the parent again, exactly
    const s2 = swapBlock(s, [c.id], kids[0].block!);
    const s3 = swapBlock(s2, [c.id], a);
    expect(s3.clips).toEqual(s.clips);
  });
});

describe('P1 time scaling', () => {
  it('keeps the original seconds at another tempo, one rounding rule, no drift', () => {
    expect(secondsScale(80, 100)).toBe(1.25);
    expect(clampScale(20)).toBe(8);
    const { s, c } = oneClip();
    const s2 = setClipScale(s, [c.id], 1.25);
    const k = s2.clips[0];
    expect(clipSpan(s2, k).end - clipSpan(s2, k).start).toBe(Math.round(c.length * 1.25));
    const p1 = materialize(s);
    const p2 = materialize({ ...s2, sections: s2.sections.map((x) => ({ ...x, lengthTicks: Math.ceil((x.lengthTicks * 1.25) / BEAT) * BEAT })) });
    expect(p2.notes.length).toBe(p1.notes.length);
    p2.notes.forEach((n, i) => {
      expect(n.start).toBe(Math.round(p1.notes[i].start * 1.25));
      expect(n.pitch).toBe(p1.notes[i].pitch);
    });
    // seconds are the same as the block at 80 BPM
    const secs = (ticks: number, bpm: number) => (ticks / 960) * (60 / bpm);
    expect(secs(p2.notes[p2.notes.length - 1].start, 100)).toBeCloseTo(secs(p1.notes[p1.notes.length - 1].start, 80), 6);
    // erased ranges stretch with the clip
    const e = setClipScale({ ...s, clips: s.clips.map((x) => ({ ...x, erased: [[3840, 7680]] as Array<[number, number]> })) }, [c.id], 2);
    expect(e.clips[0].erased).toEqual([[7680, 15360]]);
    expect(validateSong(e)).toEqual([]);
  });
});

describe('regression: variations stay inside the phrase', () => {
  it('every candidate keeps its notes in the clip window (「長短長短」 once threw them far away)', () => {
    const { a, c } = oneClip();
    for (const op of ['ending', 'fewer', 'octave', 'rhythm', 'stranger', 'mirror'] as const) {
      for (const g of growCandidates(a, c, op, 2)) {
        const all = g.block!.snapshot.notes.filter((n) => n.trackId === c.partId);
        expect(all.every((n) => n.startTick < c.offset + c.length + 3840), `${op} ${g.id}`).toBe(true);
        expect(g.block!.lengthTicks, `${op} ${g.id}`).toBeLessThanOrEqual(a.lengthTicks + 3840);
        if (op === 'rhythm' || op === 'mirror' || op === 'octave') expect(windowNotes(g.block!, c).length, `${op} ${g.id}`).toBe(windowNotes(a, c).length);
      }
    }
  });
});
