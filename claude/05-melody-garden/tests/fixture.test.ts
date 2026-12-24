import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { exportWild, parseWild, semanticEqual } from '@core/storage/wmf';
import { parseWrf, serializeWrf, sameWrf } from '@core/storage/wrf';
import { curveAt } from '@core/domain/music';
import { invert, reverse, sayAgain, setLeaf, slice, stretch, transpose, type Result } from '../src/music/transform';
import { cutProject, leadFromTrack, lookAt, melodyFrom, revToWmf, seedFromRhythm, withWorld, worldFrom, worldToWrf } from '../src/music/exchange';
import { editByHand, leadOf, newGarden, plant, readBackup, setWorld, stripPhrase, clipOf, writeBackup, plantSeed, selOf, lineage, childrenOf } from '../src/music/garden';
import { evolve } from '../src/music/evolve';
import { grow, journeyParts } from '../src/music/grow';
import { cross } from '../src/music/cross';
import { backingFor, groundOf, grooveOf, leanOf, WORLDS } from '../src/music/worlds';
import { SEEDS, seedPhrase } from '../src/music/seeds';
import { problems, type Phrase } from '../src/music/model';
import { harmonyOf } from '@core/harmony/model';

const kit = (n: string) => readFileSync(new URL(`../../../docs/wild-composer-kit/fixtures/${n}`, import.meta.url), 'utf8');
const refText = readFileSync(new URL('../fixtures/garden-seed-reference.wild.json', import.meta.url), 'utf8');
const wrfText = readFileSync(new URL('../../03-rhythm-stamp/fixtures/rhythm-reference.wild-rhythm.json', import.meta.url), 'utf8');
const load = (t: string) => { const r = parseWild(t); if (!r.project) throw new Error(r.errors.join()); return r.project; };
const val = (r: Result): Phrase => { if (!r.ok) throw new Error(r.why); return r.phrase; };
const ref = load(refText);
const seed = melodyFrom(ref, 'garden-lead');
const home = { id: 'greenhouse', turn: 0 };
const g = groundOf(home), lean = leanOf(home);
const imported = () => plant(newGarden(), { name: 'ref', parents: [], op: { kind: 'import', name: '匯入', engine: 'x' }, phrase: seed, bpm: ref.tempoBpm, world: 'home', lead: leadFromTrack(ref, 'garden-lead'), src: ref });

describe('§18.1 fixture', () => {
  it('+12', () => { const o = val(transpose(seed, 12)); expect(o.len).toBe(7680); expect(o.notes).toEqual(seed.notes.map((n) => ({ ...n, p: n.p + 12 }))); });
  it('×2', () => { const o = val(stretch(seed, 2)); expect(o.len).toBe(15360); expect(o.notes.map((n) => [n.s, n.d, n.p, n.v])).toEqual(seed.notes.map((n) => [n.s * 2, n.d * 2, n.p, n.v])); expect((o.len / 960) * 60 / 100).toBeCloseTo(9.6); });
  it('pivot 64', () => { const o = val(invert(seed, 64)); expect(o.notes.map((n) => n.p)).toEqual([68, 64, 61, 63, 64, 66, 68]); expect(o.notes.map((n) => [n.s, n.d, n.v])).toEqual(seed.notes.map((n) => [n.s, n.d, n.v])); });
  it('ending only', () => { const o = setLeaf(seed, 'g7', { p: 67 }); expect(o.notes.slice(0, 6)).toEqual(seed.notes.slice(0, 6)); expect(o.notes[6]).toEqual({ ...seed.notes[6], p: 67 }); expect(o.len).toBe(7680); });
  it('say it again', () => { const o = val(sayAgain(seed)); expect(o.len).toBe(15360); expect(o.notes.slice(0, 7)).toEqual(seed.notes); expect(o.notes.slice(7).map((n) => [n.s - 7680, n.d, n.p, n.v])).toEqual(seed.notes.map((n) => [n.s, n.d, n.p, n.v])); expect(new Set(o.notes.map((n) => n.id)).size).toBe(14); });
  it('rhythm locked, pitch free', () => {
    const b = evolve(seed, g, lean, { size: 2, seed: 7, count: 6, locks: { time: true, hold: true, touch: true } });
    expect(b.shoots.length).toBeGreaterThanOrEqual(4);
    for (const s of b.shoots) { expect(s.phrase.len).toBe(7680); expect(s.phrase.notes.map((n) => [n.s, n.d, n.v])).toEqual(seed.notes.map((n) => [n.s, n.d, n.v])); expect(s.phrase.notes.map((n) => n.p)).not.toEqual(seed.notes.map((n) => n.p)); }
  });
  it('everything locked: says so, grows nothing', () => { const b = evolve(seed, g, lean, { size: 3, seed: 1, locks: { pitch: true, time: true, hold: true, touch: true } }); expect(b.shoots).toEqual([]); expect(b.note).toMatch(/鎖/); });
  it('unedited export is the same work; an edit keeps the source alone', () => {
    const { g: a, id } = imported();
    expect(semanticEqual(JSON.parse(exportWild(revToWmf(a, a.revs[id], { world: false }))), JSON.parse(refText))).toBe(true);
    const b = editByHand(a, setLeaf(seed, 'g7', { p: 67 }), 'x');
    expect(b.revs[id]).toBe(a.revs[id]);
    const out = revToWmf(b, selOf(b)!, { world: false });
    expect(parseWild(exportWild(out)).errors).toEqual([]);
    expect(out.notes[6].pitch).toBe(67); expect(out.tempoBpm).toBe(100); expect(out.patches).toEqual(ref.patches);
  });
});

describe('free pitch', () => {
  const src = load(kit('free-pitch.wild.json')), tid = src.tracks.find((t) => src.notes.some((n) => n.trackId === t.id))!.id, p = melodyFrom(src, tid);
  const sound = (q: Phrase, i: number, o: number) => q.notes[i].p + curveAt(q.notes[i].c, o);
  it('transpose, mirror and stretch keep what the ear hears', () => {
    const t = val(transpose(p, 3)), inv = val(invert(p, 64)), x2 = val(stretch(p, 2)), rv = val(reverse(p));
    p.notes.forEach((n, i) => {
      expect(t.notes[i].c).toEqual(n.c);
      for (const f of [0, 0.3, 0.7, 1]) {
        const o = Math.round(n.d * f);
        expect(sound(inv, i, o)).toBeCloseTo(128 - sound(p, i, o), 5);
        expect(sound(x2, i, o * 2)).toBeCloseTo(sound(p, i, o), 5);
        const r = rv.notes.findIndex((m) => m.id === n.id);
        expect(sound(rv, r, n.d - o)).toBeCloseTo(sound(p, i, o), 3);
      }
    });
    for (const q of [t, inv, x2, rv]) expect(problems(q)).toEqual([]);
    expect(p).toEqual(melodyFrom(src, tid));
    expect(transpose(p, 100).ok).toBe(false);
  });
  it('a note across a cut keeps its real bend', () => { const n = p.notes.find((x) => x.c && x.c.length > 1); if (!n) return; const mid = n.s + Math.round(n.d / 2); const q = slice(p, mid, p.len); expect(problems(q)).toEqual([]); const m = q.notes.find((x) => x.id === n.id)!; expect(m.p + curveAt(m.c, 40)).toBeCloseTo(n.p + curveAt(n.c, mid - n.s + 40), 2); });
  it('pitch lock keeps micro pitch and slides', () => { for (const s of evolve(p, g, lean, { size: 2, seed: 4, locks: { pitch: true } }).shoots) expect(s.phrase.notes.map((n) => [n.p, n.d === p.notes.find((x) => x.id === n.id)!.d ? n.c : 0])).toEqual(p.notes.map((n) => [n.p, s.phrase.notes.find((x) => x.id === n.id)!.d === n.d ? n.c : 0])); });
  it('reference file roundtrips', () => { for (const f of ['melody-reference.wild.json', 'free-pitch.wild.json']) expect(semanticEqual(JSON.parse(exportWild(load(kit(f)))), JSON.parse(kit(f)))).toBe(true); });
});

describe('rhythm fixture', () => {
  const r = parseWrf(wrfText); if (!r.ok) throw new Error('fixture');
  it('one voice becomes a melody at the exact onsets; the WRF is not touched', () => {
    const before = serializeWrf(r.doc);
    for (const v of r.doc.voices) {
      const hits = r.doc.hits.filter((h) => h.voiceId === v.id && h.velocity > 0);
      const s = seedFromRhythm(r.doc, v.id, home, { path: 'three' });
      expect(s.phrase.len).toBe(r.doc.lengthTicks); expect(problems(s.phrase)).toEqual([]);
      expect(s.phrase.notes.map((n) => n.s).every((t) => hits.some((h) => h.tick === t))).toBe(true);
      expect(s.phrase.notes.length).toBe(new Set(hits.map((h) => h.tick)).size);
    }
    expect(serializeWrf(r.doc)).toBe(before);
    const w = { ...home, rhythm: undefined };
    expect(grooveOf(w)).not.toBeNull();
  });
  it('as accompaniment it comes back out the same', async () => { const { rhythmWorld } = await import('../src/music/exchange'); const w = rhythmWorld(home, r.doc); expect(sameWrf(worldToWrf(w, 100)!, r.doc).same).toBe(true); });
});

describe('growing', () => {
  const worlds = WORLDS.map((w) => ({ id: w.id, turn: 0 }));
  it('every seed in every world: legal, different, the original kept, nothing off the scale by accident', () => {
    let made = 0;
    for (const s of SEEDS) for (const w of worlds) {
      const p = seedPhrase(s), gg = groundOf(w), ll = leanOf(w), snap = JSON.stringify(p);
      const e = evolve(p, gg, ll, { size: 2, seed: 11 });
      const k = grow(p, gg, ll, { bars: 2, seed: 11 });
      expect(e.shoots.length + k.shoots.length, `${s.name}/${w.id}`).toBeGreaterThanOrEqual(6);
      for (const x of [...e.shoots, ...k.shoots]) { expect(problems(x.phrase), `${s.name} ${x.idea}`).toEqual([]); made++; }
      for (const x of k.shoots) { expect(x.phrase.notes.slice(0, p.notes.length)).toEqual(p.notes); expect(x.phrase.len).toBe(p.len + 7680); }
      expect(JSON.stringify(p)).toBe(snap);
    }
    expect(made).toBeGreaterThan(2500);
  });
  it('locks hold for every idea', () => {
    for (const s of SEEDS.slice(0, 16)) {
      const p = seedPhrase(s), k = p.notes[1].id;
      for (const locks of [{ pitch: true }, { time: true }, { hold: true }, { touch: true }, { tail: 2 }, { keep: [k] }, { range: { lo: 60, hi: 72 } }, { time: true, touch: true }]) for (const size of [1, 2, 3] as const) for (const x of evolve(p, g, lean, { size, seed: 3, locks }).shoots) {
        const o = x.phrase.notes;
        if (locks.pitch) expect(o.map((n) => n.p)).toEqual(p.notes.map((n) => n.p));
        if (locks.time) expect(o.map((n) => n.s)).toEqual(p.notes.map((n) => n.s));
        if (locks.hold) expect(o.map((n) => [n.s, n.d])).toEqual(p.notes.map((n) => [n.s, n.d]));
        if (locks.tail) expect(o.slice(-2)).toEqual(p.notes.slice(-2));
        if (locks.keep) expect(o.find((n) => n.id === k)).toEqual(p.notes[1]);
        if (locks.range) for (const n of o) if (!p.notes.some((q) => q.id === n.id && q.p === n.p)) { expect(n.p).toBeGreaterThanOrEqual(60); expect(n.p).toBeLessThanOrEqual(72); }
      }
    }
  });
  it('same seed, same shoots', () => { const a = evolve(seed, g, lean, { size: 2, seed: 42 }), b = evolve(seed, g, lean, { size: 2, seed: 42 }); expect(a.shoots.map((s) => s.phrase.notes.map((n) => [n.s, n.d, n.p, n.v]))).toEqual(b.shoots.map((s) => s.phrase.notes.map((n) => [n.s, n.d, n.p, n.v]))); });
  it('2 → 4 → 8 → 16 bars', () => { let p = seed; for (const bars of [2, 4, 8]) { const s = grow(p, g, lean, { bars, seed: 2, dir: 'on' }).shoots[0]; expect(s.phrase.notes.slice(0, p.notes.length)).toEqual(p.notes); p = s.phrase; } expect(p.len).toBe(3840 * 16); expect(problems(p)).toEqual([]); });
  it('three journeys, first part untouched', () => { for (const f of ['aaba', 'aba', 'story'] as const) { const x = journeyParts(seed, g, lean, f, 4); expect(x.length).toBe(4); expect(x[0].phrase).toBe(seed); expect(x.every((q) => q.phrase.len === seed.len && !problems(q.phrase).length)).toBe(true); } });
  it('empty and single notes', () => { const e = { len: 3840, notes: [] }; expect(evolve(e, g, lean, { size: 2, seed: 1 }).note).toBeTruthy(); expect(grow(e, g, lean, { bars: 1, seed: 1 }).shoots).toEqual([]); const one = { len: 3840, notes: [seed.notes[0]] }; for (const x of [...evolve(one, g, lean, { size: 2, seed: 1 }).shoots, ...grow(one, g, lean, { bars: 1, seed: 1 }).shoots]) expect(problems(x.phrase)).toEqual([]); });
});

describe('crossing', () => {
  it('rhythm from A, order from B, any count', () => {
    for (const [i, a] of SEEDS.entries()) { const A = seedPhrase(a), B = seedPhrase(SEEDS[(i * 7 + 3) % SEEDS.length]), sa = JSON.stringify(A), sb = JSON.stringify(B);
      for (const m of ['rhythm', 'splice', 'talk', 'shape', 'weave', 'touch'] as const) { const r = cross(A, B, m, g, lean, { seed: 1, bpmA: 90, bpmB: 120 }); if (!r.shoots.length) expect(r.note).toBeTruthy(); for (const x of r.shoots) { expect(problems(x.phrase), `${m} ${x.idea}`).toEqual([]); expect(x.said).toMatch(/以拍子對齊/); if (m === 'rhythm') expect(x.phrase.notes.map((n) => [n.s, n.d])).toEqual(A.notes.map((n) => [n.s, n.d])); if (m === 'talk') expect(x.phrase.notes.slice(0, A.notes.length)).toEqual(A.notes); } }
      expect(JSON.stringify(A)).toBe(sa); expect(JSON.stringify(B)).toBe(sb); }
  });
});

describe('worlds and files', () => {
  it('each world makes its own music and a legal WMF with editable chords', () => {
    const seen = new Set<string>();
    for (const w of WORLDS) {
      const b = backingFor({ id: w.id, turn: 0 }, 3840 * 4, w.bpm);
      seen.add(JSON.stringify(b.notes.map((n) => [n.startTick, n.pitch])));
      const s = SEEDS.find((x) => x.world === w.id) ?? SEEDS[0];
      const { g: gg, id } = plantSeed(newGarden(), s);
      const p = revToWmf(gg, gg.revs[id], { world: true });
      const r = parseWild(exportWild(p));
      expect(r.errors, w.name).toEqual([]);
      if (w.chords.length) expect(harmonyOf(p)).not.toBeNull();
    }
    expect(seen.size).toBe(WORLDS.length);
  });
  it('a world of your own keeps bar and chord together when you take a piece', () => {
    const w = { id: 'jazz', turn: 0 }, back = backingFor(w, 3840 * 4, 116);
    const full = withWorld({ ...ref, lengthTicks: 3840 * 4 }, w);
    const look = lookAt(full); expect(look.melody).toBe('garden-lead'); expect(look.backing.length).toBe(back.tracks.length);
    const mine = worldFrom(full, look.backing, 'x', { a: 3840, b: 3840 * 3 });
    const gg = groundOf(mine); expect(gg.spans[0].sure).toBe('known'); expect(gg.spans[0].core.every((x) => groundOf(w).spans[1].core.includes(x))).toBe(true); expect(gg.spans[0].bass).toBe(7);
    expect(parseWild(exportWild(cutProject(full, 3840, 7680))).errors).toEqual([]);
  });
  it('nothing sure stays unknown', () => { const lone = groundOf({ id: 'mine', turn: 0, mine: { project: ref, trackIds: [], title: 'x' } }); expect(lone.spans.every((s) => s.sure === 'unknown')).toBe(true); });
});

describe('garden', () => {
  it('branches, lineage, backup', () => {
    let { g: a, id } = plantSeed(newGarden(), SEEDS[0]);
    a = editByHand(a, setLeaf(a.revs[id].phrase, a.revs[id].phrase.notes[0].id, { p: 65 }), '1'); const h = a.sel!;
    a = editByHand(a, setLeaf(a.revs[h].phrase, a.revs[h].phrase.notes[1].id, { p: 65 }), '2'); expect(a.sel).toBe(h); expect(childrenOf(a, id)).toEqual([h]);
    const two = plant(a, { name: 'x', parents: [id, h], op: { kind: 'cross', name: 'x', engine: 'x' }, phrase: a.revs[h].phrase, bpm: 90, world: a.world, lead: leadOf('amber') }); a = two.g;
    expect(lineage(a, two.id)).toEqual([two.id, id, h]);
    a = { ...setWorld(a, { id: 'sea', turn: 0 }) }; expect(a.revs[id].world).not.toBe(a.world);
    a = { ...a, strip: { ...a.strip, clips: [clipOf(a.revs[id]), clipOf(a.revs[h])] } };
    expect(problems(stripPhrase(a.strip))).toEqual([]);
    const back = readBackup(writeBackup(a)); expect(back.ok && back.garden).toEqual(a);
  });
  it('refuses broken backups', () => {
    const { g: a, id } = plantSeed(newGarden(), SEEDS[0]); const t = () => JSON.parse(writeBackup(a));
    const bad = [(x: any) => { x.version = 9; }, (x: any) => { x.revs[id].parents = [id]; }, (x: any) => { x.revs[id].phrase.notes[0].d = -1; }, (x: any) => { x.order = []; }, (x: any) => { x.sel = 'nope'; }, (x: any) => { delete x.worlds; }];
    for (const f of bad) { const x = t(); f(x); expect(readBackup(JSON.stringify(x)).ok).toBe(false); }
    expect(readBackup('{').ok).toBe(false); expect(readBackup('[]').ok).toBe(false);
  });
});
