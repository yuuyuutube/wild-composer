import { describe, expect, it } from 'vitest';
import { parseWild, exportWild, semanticErrors } from '@core/storage/wmf';
import { validateWrf } from '@core/storage/wrf';
import { addEnvironment, addRevision, ancestors, dagErrors, keepCandidate, makeRevision, newGarden, removeRevision, spaceFor, updateRevision, useEnvironment } from '../src/engine/garden';
import { vary } from '../src/engine/evolve';
import { crossbreed } from '../src/engine/cross';
import { addClip, clipOf, draftShape, journeyLength, materialize, moveClip, newJourney, restClip, setClip, updateJourney } from '../src/engine/journey';
import { growPlant, motifs } from '../src/engine/plant';
import { journeyProject, parseGarden, revisionProject, serializeGarden, importFromProject, guessMelodyTrack, tracksOf } from '../src/engine/io';
import { presetEnv } from '../src/engine/envs';
import { SEEDS, seedMel } from '../src/engine/seeds';
import { rhythmOfMel } from '../src/engine/rhythmSeed';
import { breakPoints, nextRound, compareNext, threeNotes, outsideUniverse, makeGap, seedGap, chainAnswers, oneChange, rhythmKeepPitchesNew, pitchesKeepRhythmNew, GAMES } from '../src/engine/gym';
import { PATHS, startWizard, goNext, goBack, skip, ready, decide, downstream, workingId, canSkip } from '../src/engine/wizard';
import { transpose, melErrors } from '../src/engine/mel';
import { BAR, NO_LOCKS, type Garden } from '../src/engine/types';
import { prefs, seedRef, snapshot, space, wmf } from './helpers';

function seeded(): { g: Garden; root: string } {
  let g = newGarden('測試花園');
  const r = makeRevision(g, { mel: seedRef(), op: { kind: 'seed', label: '種子' }, origin: 'seed', name: '參考種子' });
  g = addRevision(g, r).garden;
  return { g, root: r.id };
}

describe('family tree', () => {
  it('keeps several children, branches from an ancestor, crossbreeds with two parents; no cycles', () => {
    let { g, root } = seeded();
    const b = vary({ parent: seedRef(), parentId: root, directions: [], amp: 'cousin', locks: NO_LOCKS, space: space(), prefs, seed: 1 });
    const k1 = keepCandidate(g, b.candidates[0], 'rule'); g = k1.garden;
    const k2 = keepCandidate(g, b.candidates[1], 'rule'); g = k2.garden;
    // branch again from the root after going deeper
    const b2 = vary({ parent: k1.rev.mel, parentId: k1.rev.id, directions: [], amp: 'sister', locks: NO_LOCKS, space: space(), prefs, seed: 2 });
    const k3 = keepCandidate(g, b2.candidates[0], 'rule'); g = k3.garden;
    const b3 = vary({ parent: seedRef(), parentId: root, directions: ['ending'], amp: 'cousin', locks: NO_LOCKS, space: space(), prefs, seed: 3 });
    const k4 = keepCandidate(g, b3.candidates[0], 'rule'); g = k4.garden;
    const x = crossbreed({ a: { id: k3.rev.id, mel: k3.rev.mel, name: 'a' }, b: { id: k4.rev.id, mel: k4.rev.mel, name: 'b' }, method: 'rhythm', space: space(), seed: 4 });
    const k5 = keepCandidate(g, x.candidates[0], 'cross'); g = k5.garden;
    expect(k5.rev.parentIds).toEqual([k3.rev.id, k4.rev.id]);
    expect(ancestors(g, k5.rev.id).map((r) => r.id).sort()).toEqual([root, k1.rev.id, k3.rev.id, k4.rev.id].sort());
    expect(dagErrors(g.revisions)).toEqual([]);
    expect(g.revisions.find((r) => r.id === root)!.mel).toEqual(seedRef());
    // a cycle and a dangling parent are caught
    const bad = g.revisions.map((r) => (r.id === root ? { ...r, parentIds: [k5.rev.id] } : r));
    expect(dagErrors(bad).join()).toMatch(/循環/);
    expect(addRevision(g, makeRevision(g, { mel: seedRef(), parentIds: ['nope'], op: { kind: 'x', label: 'x' }, origin: 'human' })).error).toBeTruthy();
  });

  it('an unadopted candidate changes nothing; hand edits are marked as human with no algorithm version', () => {
    const { g, root } = seeded();
    const before = snapshot(g);
    vary({ parent: g.revisions[0].mel, parentId: root, directions: [], amp: 'alien', locks: NO_LOCKS, space: space(), prefs, seed: 9 });
    expect(snapshot(g)).toBe(before);
    const t = transpose(g.revisions[0].mel, 2);
    if (!t.ok) throw new Error();
    const h = makeRevision(g, { mel: t.mel, parentIds: [root], op: { kind: 'edit', label: '親手改' }, origin: 'human' });
    expect(h.algorithmVersion).toBeUndefined();
    expect(h.origin).toBe('human');
  });

  it('used revisions cannot be deleted (archive instead); leaves can', () => {
    let { g, root } = seeded();
    const c = makeRevision(g, { mel: seedRef(), parentIds: [root], op: { kind: 'edit', label: '親手改' }, origin: 'human' });
    g = addRevision(g, c).garden;
    expect(removeRevision(g, root).error).toMatch(/後代/);
    g = updateRevision(g, root, { archived: true, collected: true, name: '我的第一顆' });
    expect(g.revisions.find((r) => r.id === root)!.archived).toBe(true);
    expect(removeRevision(g, c.id).error).toBeUndefined();
  });

  it('a world sets the tempo (beats unchanged) and the pitch space; changing worlds never edits notes', () => {
    let { g } = seeded();
    const before = snapshot(g.revisions);
    g = addEnvironment(g, presetEnv('sea', 'sea')!);
    g = useEnvironment(g, 'sea');
    expect(g.tempoBpm).toBe(72);
    const s = spaceFor(g, g.revisions[0].mel);
    expect(s.guide).not.toBeNull();
    g = useEnvironment(g, null);
    expect(snapshot(g.revisions)).toBe(before);
  });
});

describe('phrase journey', () => {
  it('repeats, reorders, trims, leaves silence and keeps an ending; revisions untouched', () => {
    let { g, root } = seeded();
    const b = vary({ parent: seedRef(), parentId: root, directions: ['ending'], amp: 'cousin', locks: NO_LOCKS, space: space(), prefs, seed: 2 });
    const k = keepCandidate(g, b.candidates[0], 'rule'); g = k.garden;
    let j = newJourney();
    j = addClip(j, clipOf(g, root)!);
    j = addClip(j, clipOf(g, root)!);
    j = addClip(j, restClip(960));
    j = addClip(j, clipOf(g, k.rev.id, '結尾')!);
    expect(journeyLength(g, j)).toBe(3 * 7680 + 960);
    j = moveClip(j, j.clips[3].id, -1);
    expect(j.clips[2].label).toBe('結尾');
    j = setClip(g, j, j.clips[0].id, { a: 0, b: BAR, gapAfter: 480 });
    const m = materialize(g, j);
    expect(melErrors(m.mel)).toEqual([]);
    expect(new Set(m.mel.notes.map((n) => n.id)).size).toBe(m.mel.notes.length);
    g = updateJourney(g, j);
    expect(g.journeys.length).toBe(1);
    const out = journeyProject(g, j, { env: null });
    expect(semanticErrors(out.project)).toEqual([]);
    expect(g.revisions.find((r) => r.id === root)!.mel).toEqual(seedRef());
  });

  it('an 8 / 16-bar draft is built from the person’s own revisions only', () => {
    const { g, root } = seeded();
    const j8 = draftShape(g, { statement: root }, 8);
    expect(journeyLength(g, j8)).toBe(8 * BAR);
    expect(j8.clips.every((c) => c.revId === root)).toBe(true);
    expect(journeyLength(g, draftShape(g, { statement: root }, 16))).toBe(16 * BAR);
  });
});

describe('plant (§13.1)', () => {
  it('is reproducible and follows the notes: one leaf per note, flower = last note, higher pitch leans right', () => {
    const m = seedRef();
    const a = growPlant(m, { seedKey: 'rev-1' }), b = growPlant(m, { seedKey: 'rev-1' });
    expect(JSON.stringify({ ...a, yAt: 0 })).toBe(JSON.stringify({ ...b, yAt: 0 }));
    expect(a.leaves.length).toBe(7);
    expect(a.flower?.noteId).toBe('g7');
    const g3 = a.leaves.find((l) => l.noteId === 'g3')!, g1 = a.leaves.find((l) => l.noteId === 'g1')!;
    expect(g3.x).toBeGreaterThan(g1.x);
    expect(g3.y).toBeLessThan(g1.y); // later = higher up the stem
    // rests are bare internodes
    expect(a.stem.some((s) => s.rest)).toBe(true);
    // the jitter seed never moves anything more than ~2 px
    const c = growPlant(m, { seedKey: 'other' });
    a.leaves.forEach((l, i) => expect(Math.abs(l.x - c.leaves[i].x)).toBeLessThanOrEqual(2.01));
    // empty seedling and repeated motifs
    expect(growPlant({ notes: [], lengthTicks: BAR }).leaves).toEqual([]);
    const rep = repeatMotif();
    expect(new Set(motifs(rep).values()).size).toBeGreaterThan(0);
  });
});
function repeatMotif() {
  const s = seedMel(SEEDS.find((x) => x.id === 's-tiptoe')!);
  return { ...s, notes: [...s.notes].sort((a, b) => a.startTick - b.startTick) }.notes;
}

describe('files', () => {
  it('backup → restore keeps lineage, worlds, journeys and wizard; corrupt / unknown / cyclic files are refused', () => {
    let { g, root } = seeded();
    g = addEnvironment(g, presetEnv('forest', 'forest')!);
    const b = vary({ parent: seedRef(), parentId: root, directions: [], amp: 'cousin', locks: NO_LOCKS, space: space(), prefs, seed: 1 });
    g = keepCandidate(g, b.candidates[0], 'rule').garden;
    g = updateJourney(g, addClip(newJourney(), clipOf(g, root)!));
    g = { ...g, wizard: startWizard('blank') };
    const text = serializeGarden(g);
    const r = parseGarden(text);
    if (!r.ok) throw new Error(r.errors.join());
    expect(r.garden.revisions).toEqual(g.revisions);
    expect(r.garden.environments.length).toBe(1);
    expect(r.garden.journeys).toEqual(g.journeys);
    expect(r.garden.wizard?.path).toBe('blank');
    expect(parseGarden('{oops').ok).toBe(false);
    expect(parseGarden(JSON.stringify({ ...g, localSchemaVersion: 99 })).ok).toBe(false);
    expect(parseGarden(JSON.stringify({ ...g, format: 'x' })).ok).toBe(false);
    const cyc = { ...g, revisions: g.revisions.map((x) => (x.id === root ? { ...x, parentIds: [g.revisions[1].id] } : x)) };
    expect(parseGarden(JSON.stringify(cyc)).ok).toBe(false);
    const illegal = { ...g, revisions: g.revisions.map((x) => (x.id === root ? { ...x, mel: { ...x.mel, notes: [{ ...x.mel.notes[0], durationTicks: 0 }] } } : x)) };
    expect(parseGarden(JSON.stringify(illegal)).ok).toBe(false);
  });

  it('WMF export of a revision with its world is legal and carries the garden extension', () => {
    let { g } = seeded();
    g = useEnvironment(addEnvironment(g, presetEnv('bright', 'bright')!), 'bright');
    const p = revisionProject(g, g.revisions[0], { withWorld: true });
    expect(semanticErrors(p)).toEqual([]);
    expect(parseWild(exportWild(p)).ok).toBe(true);
    expect(p.tracks.length).toBeGreaterThan(1);
    expect(p.extensions?.['claude.wild-composer.melody-garden']).toBeTruthy();
    // the melody notes are the revision's own
    const lead = p.notes.filter((n) => n.trackId === 'lead');
    expect(lead.map((n) => [n.startTick, n.pitch])).toEqual(g.revisions[0].mel.notes.map((n) => [n.startTick, n.pitch]));
  });

  it('import picks the melody track; the rest becomes «我的世界»; a range cuts crossing notes and says so', () => {
    const p = wmf('melody-reference.wild.json');
    expect(tracksOf(p).length).toBe(p.tracks.length);
    const t = guessMelodyTrack(p)!;
    const im = importFromProject(p, { melodyTrack: t, range: { a: 0, b: BAR } });
    if ('error' in im) throw new Error(im.error);
    expect(im.mel.lengthTicks).toBe(BAR);
    expect(melErrors(im.mel)).toEqual([]);
    if (im.env) expect(semanticErrors(im.env.backing!)).toEqual([]);
  });

  it('a melody’s rhythm goes out as a legal WRF', () => {
    const r = rhythmOfMel(seedRef(), '花園的節奏', 100);
    expect(validateWrf(JSON.parse(JSON.stringify(r.doc))).ok).toBe(true);
    expect(r.doc.hits.map((h) => h.tick)).toEqual([240, 960, 1980, 2460, 3840, 4800, 5520]);
    expect(r.note).toBeNull();
  });
});

describe('WILD GYM Lite', () => {
  it('lists five P0 games', () => { expect(GAMES.filter((g) => g.p0).length).toBe(5); });

  it('禁止下一個音: hides the continuation, compares without a verdict', () => {
    const m = seedRef();
    const at = breakPoints(m)[1];
    const r = nextRound(m, at);
    expect(r.prefix.notes.every((n) => n.startTick + n.durationTicks <= at)).toBe(true);
    expect(r.hidden.notes.length).toBeGreaterThan(0);
    const same = compareNext(r, m);
    expect(same.sameAsOriginal).toBe(true);
    expect(same.message).toMatch(/可以就這樣留著/);
  });

  it('三個音的宇宙: three pitches, octave option stated, A/B toys keep rhythm or pitch order', () => {
    const ps = threeNotes(space(), 5);
    expect(ps.length).toBe(3);
    const m = { lengthTicks: BAR, notes: ps.map((p, i) => ({ id: `t${i}`, trackId: 'lead', startTick: i * 960, durationTicks: 900, pitch: p, velocity: 0.7 })) };
    expect(outsideUniverse(ps, m)).toEqual([]);
    const up = { ...m, notes: m.notes.map((n) => ({ ...n, pitch: n.pitch + 12 })) };
    expect(outsideUniverse(ps, up).length).toBe(3);
    expect(outsideUniverse(ps, up, true)).toEqual([]);
    const a = rhythmKeepPitchesNew(m, ps, 3);
    expect(a.notes.map((n) => n.startTick)).toEqual(m.notes.map((n) => n.startTick));
    const b = pitchesKeepRhythmNew(m, 'dotted');
    expect(b.notes.map((n) => n.pitch)).toEqual(m.notes.map((n) => n.pitch));
    expect(melErrors(b)).toEqual([]);
  });

  it('半成品花園: a gap with context on both sides, crossing notes handled explicitly', () => {
    const m = seedRef();
    const cut = makeGap(m, 1200, 4000, 'cut');
    expect(cut.given.lengthTicks).toBe(m.lengthTicks);
    expect(cut.given.notes.some((n) => n.startTick >= 4000)).toBe(true);
    expect(cut.given.notes.every((n) => n.startTick + n.durationTicks <= 1200 || n.startTick >= 4000)).toBe(true);
    expect(cut.cut).toBeGreaterThan(0);
    const whole = makeGap(m, 1200, 4000, 'whole');
    expect(whole.cut).toBe(0);
    expect(melErrors(whole.given)).toEqual([]);
    for (const s of SEEDS) expect(melErrors(seedGap(s, 1).given), s.id).toEqual([]);
  });

  it('旋律接龍 and 手工突變 use the real engine and describe changes plainly', () => {
    const m = seedRef();
    const ans = chainAnswers(m, space(), 4, { bars: 1 });
    expect(ans.length).toBeGreaterThanOrEqual(2);
    for (const a of ans) { expect(a.lengthTicks).toBe(m.lengthTicks + BAR); for (const n of m.notes) expect(a.notes.find((x) => x.id === n.id)).toEqual(n); }
    const one = { ...m, notes: m.notes.map((n) => (n.id === 'g3' ? { ...n, pitch: 69 } : n)) };
    expect(oneChange(m, one)).toMatchObject({ ok: true, kind: 'pitch', noteId: 'g3' });
    const two = { ...one, notes: one.notes.map((n) => (n.id === 'g5' ? { ...n, velocity: 0.3 } : n)) };
    expect(oneChange(m, two).ok).toBe(false);
    expect(oneChange(m, { ...m, notes: m.notes.filter((n) => n.id !== 'g4') })).toMatchObject({ ok: true, kind: 'rest' });
  });
});

describe('Wizard', () => {
  it('four P0 paths, each with back, skip (where sensible) and readiness', () => {
    expect(PATHS.length).toBe(4);
    for (const p of PATHS) {
      let s = startWizard(p.id);
      expect(s.step).toBe(p.steps[0]);
      expect(ready(s).ok).toBe(s.step === 'world' && p.id !== 'backing');
      s = decide(s, { seedId: 'r1', envId: 'e1' });
      let guard = 0;
      while (s.step !== 'home' && guard++ < 20) s = canSkip(s) ? skip(s) : goNext(s);
      expect(s.step).toBe('home');
      s = goBack(s);
      expect(s.step).toBe(p.steps[p.steps.length - 2]);
    }
  });

  it('changing an earlier decision reports what later steps already adopted', () => {
    let s = startWizard('blank');
    s = decide(s, { seedId: 'seed' });
    s = goNext(goNext(s));
    s = decide(s, { keptIds: ['c1'] });
    s = goNext(goNext(s));
    s = decide(s, { touchedId: 't1' });
    expect(workingId(goNext(s))).toBe('t1');
    const back = { ...s, step: 'seed' as const };
    expect(downstream(back, 'seed')).toEqual(['evolve', 'touch']);
    const cleared = decide(back, { seedId: 'seed2' }, true);
    expect(cleared.keptIds).toEqual([]);
    expect(cleared.touchedId).toBeNull();
  });
});
