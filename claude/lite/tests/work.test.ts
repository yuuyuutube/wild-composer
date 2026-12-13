import { describe, expect, it } from 'vitest';
import { choose, createWork, ensureDeck, firstOpenStep, goto, newVersion, quickWork, redraw, toggleKeep, complete } from '../src/store/work';
import { PUBLIC_ORDER } from '../src/music/genres';
import { STEPS } from '../src/music/types';

describe('decks', () => {
  for (const gid of PUBLIC_ORDER) {
    it(`${gid}: 3 cards, first round + 2 redraws show all 9, never the same 3 twice`, () => {
      const w = createWork(gid, 1234);
      for (const s of STEPS) {
        const d = ensureDeck(w, s)!;
        expect(d.shown.length).toBe(3);
        const seen = new Set(d.shown.map((c) => c.materialId));
        let prev = d.shown.map((c) => c.materialId).sort().join();
        for (let r = 0; r < 2; r++) { redraw(w, s); d.shown.forEach((c) => seen.add(c.materialId)); }
        expect(seen.size, s).toBe(9);
        for (let r = 0; r < 12; r++) {
          redraw(w, s);
          const now = d.shown.map((c) => c.materialId).sort().join();
          expect(now).not.toBe(prev);
          expect(new Set(d.shown.map((c) => c.materialId)).size).toBe(3);
          prev = now;
        }
        choose(w, s, d.shown[0].id);
      }
      expect(complete(w)).toBe(true);
      expect(w.score!.notes.length).toBeGreaterThan(100);
    });
  }
  it('keep then redraw keeps the kept cards with their exact music; max 2 kept', () => {
    const w = createWork('fest', 9);
    const d = ensureDeck(w, 'harmony')!;
    const [a, b, c] = d.shown;
    expect(toggleKeep(w, 'harmony', a.id)).toBe(true);
    expect(toggleKeep(w, 'harmony', b.id)).toBe(true);
    expect(toggleKeep(w, 'harmony', c.id)).toBe(false);
    const snapA = JSON.stringify(a.pick);
    redraw(w, 'harmony');
    expect(d.shown.find((x) => x.id === a.id)).toBeTruthy();
    expect(JSON.stringify(d.shown.find((x) => x.id === a.id)!.pick)).toBe(snapA);
    expect(d.shown.find((x) => x.id === b.id)).toBeTruthy();
    expect(d.shown.length).toBe(3);
    choose(w, 'harmony', a.id);
    expect(JSON.stringify(w.picks.harmony)).toBe(snapA);
  });
});

describe('dependencies', () => {
  it('changing the accompaniment re-writes the melodies on the new chords; re-confirming changes nothing', () => {
    const w = createWork('jazz', 77);
    for (const s of STEPS) { const d = ensureDeck(w, s)!; choose(w, s, d.shown[1].id); }
    const melA = JSON.stringify(w.picks.melodyA);
    const melAid = w.picks.melodyA!.materialId;
    const scoreBefore = JSON.stringify(w.score);
    // re-confirm the same accompaniment: nothing changes
    goto(w, 0);
    expect(choose(w, 'harmony', w.chosen.harmony!)).toEqual([]);
    expect(JSON.stringify(w.score)).toBe(scoreBefore);
    expect(firstOpenStep(w)).toBe(6);
    // pick another accompaniment
    goto(w, 0);
    const d = w.decks.harmony!;
    const other = d.shown.find((c) => c.id !== w.chosen.harmony)!;
    const changed = choose(w, 'harmony', other.id);
    expect(changed).toEqual(['melodyA', 'melodyB']);
    expect(w.picks.melodyA!.materialId).toBe(melAid);
    expect(JSON.stringify(w.picks.melodyA)).not.toBe(melA);
    expect(w.decks.melodyA!.basis).toBe(other.id);
    expect(w.decks.melodyA!.shown.every((c) => c.basis === other.id)).toBe(true);
    expect(w.decks.melodyB!.shown.every((c) => c.basis === `${other.id}|${w.chosen.melodyA}`)).toBe(true);
    expect(JSON.stringify(w.score)).not.toBe(scoreBefore);
  });
  it('modifying a finished work makes a new version and leaves the original', () => {
    const w = quickWork('isekai', 5);
    expect(w.status).toBe('done');
    const before = JSON.stringify(w);
    const v = newVersion(w, [w]);
    expect(v.id).not.toBe(w.id);
    expect(v.version).toBe(2);
    expect(v.rootId).toBe(w.rootId);
    expect(JSON.stringify(w)).toBe(before);
  });
  it('quick mode makes a complete work from the same decks', () => {
    for (const g of PUBLIC_ORDER) {
      const w = quickWork(g, 99);
      expect(complete(w)).toBe(true);
      for (const s of STEPS) expect(w.decks[s]!.shown.some((c) => c.id === w.chosen[s])).toBe(true);
    }
  });
});
