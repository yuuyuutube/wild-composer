import { describe, expect, it } from 'vitest';
import { referenceProject } from '../src/model/reference';
import { blockFromProject, TURN_EXT, turnsOf } from '../src/model/blocks';
import { layout, setTransition, validateSong, coverage } from '../src/model/song';
import { materialize } from '../src/model/materialize';
import { buildLayout, LAYOUTS } from '../src/model/templates';
import { applyBlueprint, blueprintBars, fromMarks, fromSong, newBlueprint, newBpSection, readBlueprint, writeBlueprint, BP_FORMAT, type BpMark, type MarkKind } from '../src/model/blueprint';
import { BAR, type Song, type TransitionKind } from '../src/model/types';

const ref = (w: 'A' | 'A1' | 'A2') => blockFromProject(referenceProject(w), { tool: 'reference', title: w });
const seeds = () => [ref('A'), ref('A1'), ref('A2')];
let n = 0;
const mk = (at: number, kind: MarkKind): BpMark => ({ id: `m${n++}`, at, kind });
const seam = (s: Song, id: string, k: TransitionKind, beats: number) => (k === 'bridge' ? null : setTransition(s, id, k, beats));

describe('P2 blueprint from taps', () => {
  // 120 BPM: one bar = 2 s
  const marks = [
    mk(0.3, 'melody-in'),
    mk(8, 'section'), mk(8.2, 'drums-in'),
    mk(16, 'section'), mk(23, 'quiet'),
    mk(24, 'section'), mk(24.1, 'theme'),
    mk(32, 'section'), mk(33, 'climax'), mk(36, 'melody-out'), mk(38, 'drums-out'),
  ];
  const bp = fromMarks(marks, 40, 120, '觀察');
  it('turns section taps into cards with bars at the given tempo', () => {
    expect(bp.sections.map((x) => x.bars)).toEqual([4, 4, 4, 4, 4]);
    expect(bp.origin).toBe('observed');
    expect(bp.tempoBpm).toBe(120);
  });
  it('reads who comes and goes, the theme and the climax', () => {
    const [a, b, c, d, e] = bp.sections;
    expect(a.who.melody).toBe('on');
    expect(a.who.drums).toBe('off');
    expect(b.who.drums).toBe('on');
    expect(c.energy).toBe(1);
    expect(c.seam).toBe('hush');
    expect(d.letter).toBe(0);
    expect(e.letter).toBe(2);
    expect(e.energy).toBe(4);
    expect(e.who.melody).toBe('early');
    expect(e.who.drums).toBe('early');
  });
  it('is pure and ignores taps glued together or outside the observation', () => {
    const again = fromMarks([...marks, mk(8.4, 'section'), mk(99, 'section'), mk(-1, 'climax')], 40, 120);
    expect(again.sections.map((x) => [x.bars, x.letter, x.who])).toEqual(bp.sections.map((x) => [x.bars, x.letter, x.who]));
  });
  it('keeps the raw taps so the cards can be re-made', () => {
    expect(bp.marks.length).toBe(marks.length);
  });
});

describe('P2 blueprint from a song and back', () => {
  it('reads the structure of a layout song', () => {
    const def = LAYOUTS.find((l) => l.id === 'theme-return') ?? LAYOUTS[0];
    const s = buildLayout(def, seeds());
    const bp = fromSong(s);
    expect(bp.sections.length).toBe(s.sections.length);
    expect(bp.sections[0].letter).toBe(0);
    expect(blueprintBars(bp)).toBe(s.sections.reduce((n2, x) => n2 + Math.ceil(x.lengthTicks / BAR), 0));
  });
  it('builds a playable song with the same card lengths and players', () => {
    const bp = newBlueprint('手做');
    bp.sections = [
      newBpSection({ name: '一', bars: 4, letter: 0 }),
      newBpSection({ name: '二', bars: 8, letter: 1, who: { melody: 'late', harmony: 'on', bass: 'off', drums: 'on', response: 'off' }, energy: 3, seam: 'breath' }),
      newBpSection({ name: '空', bars: 1, letter: null }),
      newBpSection({ name: '三', bars: 4, letter: 0, energy: 0 }),
    ];
    const { song, notes } = applyBlueprint(bp, seeds(), {}, seam);
    expect(validateSong(song)).toEqual([]);
    const lay = layout(song);
    expect(song.sections.map((x) => x.lengthTicks / BAR)).toEqual([4, 8, 1, 4]);
    expect(song.clips.filter((c) => c.sectionId === song.sections[2].id)).toEqual([]);
    expect(song.transitions.find((t) => t.afterSectionId === song.sections[1].id)?.kind).toBe('breath');
    expect(song.sections[1].gain).toBeGreaterThan(1);
    expect(song.sections[3].gain).toBeLessThan(1);
    // bass rests in card two, melody only in its second half
    const bass = song.lanes.find((l) => l.role === 'bass');
    if (bass) expect(coverage(song, bass.id, lay[1].start, lay[1].end).erased).toBeGreaterThan(0.95);
    const mel = song.lanes.find((l) => l.role === 'melody')!;
    const half = lay[1].start + 4 * BAR;
    expect(coverage(song, mel.id, lay[1].start, half).erased).toBeGreaterThan(0.95);
    expect(coverage(song, mel.id, half, lay[1].end).erased).toBe(0);
    // the reference seeds have no drums: a shared groove is added and said
    expect(notes.some((x) => x.includes('共用鼓點'))).toBe(true);
    const drums = song.lanes.find((l) => l.role === 'drums')!;
    expect(song.clips.filter((c) => c.laneId === drums.id).every((c) => c.sectionId === song.sections[1].id)).toBe(true);
    const plan = materialize(song);
    expect(plan.notes.length).toBeGreaterThan(0);
    expect(plan.drums.length).toBeGreaterThan(0);
    expect(plan.drums.every((d) => d.at >= lay[1].start && d.at < lay[1].end)).toBe(true);
  });
  it('never cuts a seed shorter than the card, and says so', () => {
    const bp = newBlueprint('短');
    bp.sections = [newBpSection({ bars: 1, letter: 0 })];
    const a = ref('A');
    const { song, notes } = applyBlueprint(bp, [a], {}, seam);
    expect(song.sections[0].lengthTicks).toBe(a.lengthTicks);
    expect(notes.some((x) => x.includes('不裁切'))).toBe(true);
  });
  it('falls back to the last seed when the card names one that is missing', () => {
    const bp = newBlueprint('少');
    bp.sections = [newBpSection({ letter: 2 })];
    const { song, notes } = applyBlueprint(bp, [ref('A')], {}, seam);
    expect(song.clips.length).toBeGreaterThan(0);
    expect(notes.some((x) => x.includes('只有 1 段素材'))).toBe(true);
  });
  it('round-trips a song through its own blueprint with the same lengths', () => {
    const s = buildLayout(LAYOUTS[0], seeds());
    const back = applyBlueprint(fromSong(s), seeds(), {}, seam).song;
    expect(back.sections.map((x) => x.lengthTicks)).toEqual(s.sections.map((x) => Math.ceil(x.lengthTicks / BAR) * BAR));
  });
});

describe('P2 blueprint files', () => {
  it('writes and reads back', () => {
    const bp = fromMarks([mk(0, 'melody-in'), mk(10, 'section')], 20, 96, '檔案');
    const r = readBlueprint(writeBlueprint(bp));
    expect(r.errors).toEqual([]);
    expect(r.bp!.sections.map((x) => [x.bars, x.letter, x.who, x.energy, x.seam])).toEqual(bp.sections.map((x) => [x.bars, x.letter, x.who, x.energy, x.seam]));
    expect(r.bp!.id).not.toBe(bp.id);
  });
  it('rejects other files and limits sizes', () => {
    expect(readBlueprint('nope').errors[0]).toContain('JSON');
    expect(readBlueprint(JSON.stringify({ format: 'wild-music' })).errors[0]).toContain('構圖檔');
    expect(readBlueprint(JSON.stringify({ format: BP_FORMAT, version: 9, sections: [{}] })).errors[0]).toContain('版本');
    const big = { format: BP_FORMAT, version: 1, sections: Array.from({ length: 10 }, () => ({ bars: 64, letter: 0 })) };
    expect(readBlueprint(JSON.stringify(big)).errors[0]).toContain('太長');
    const bad = { format: BP_FORMAT, version: 1, sections: [{ bars: 4, letter: 7 }] };
    expect(readBlueprint(JSON.stringify(bad)).errors[0]).toContain('素材代號');
  });
  it('cleans unknown fields and strange values', () => {
    const odd = { format: BP_FORMAT, version: 1, name: 'x'.repeat(500), extra: '<script>', sections: [{ name: 5, bars: 0.2, letter: null, energy: 99, seam: 'explode', who: { melody: 'loud' } }], marks: [{ at: 'x', kind: 'section' }, { at: 3, kind: 'boom' }, { at: 2, kind: 'theme' }] };
    const r = readBlueprint(JSON.stringify(odd));
    expect(r.errors).toEqual([]);
    const x = r.bp!.sections[0];
    expect([x.bars, x.letter, x.energy, x.seam, x.who.melody]).toEqual([1, null, 4, 'direct', 'off']);
    expect(r.bp!.name.length).toBe(60);
    expect(r.bp!.marks.map((m) => m.kind)).toEqual(['theme']);
    expect('extra' in r.bp!).toBe(false);
  });
});

describe('a work from 08 with turns', () => {
  const b = ref('A'), at = (sections: unknown) => ({ ...b, snapshot: { ...b.snapshot, extensions: { ...b.snapshot.extensions, [TURN_EXT]: { v: 1, sections } } } });
  it('can be split where the lead changes, covering the whole block', () => {
    const t = turnsOf(at([{ title: '你帶頭', at: 0 }, { title: '說書人帶頭', at: BAR * 2 }, { title: '一起', at: BAR * 3 }]))!;
    expect(t.map((x) => x.title)).toEqual(['你帶頭', '說書人帶頭', '一起']);
    expect(t.reduce((s, x) => s + x.lengthTicks, 0)).toBe(b.lengthTicks);
  });
  it('is left whole when the timeline is missing, short or broken', () => {
    expect(turnsOf(b)).toBeNull(); expect(turnsOf(at('x'))).toBeNull(); expect(turnsOf(at([{ title: 'a', at: 0 }]))).toBeNull();
    expect(turnsOf(at([null, { at: 'x' }, { title: 1, at: -5 }, { at: 1e12 }]))).toBeNull();
  });
});
