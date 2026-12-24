import { describe, expect, it } from 'vitest';
import { STEPS } from '../src/music/types';
import { GENRES, PUBLIC_ORDER, materials } from '../src/music/genres';
import { choose, createWork, ensureDeck, makeCandidate, refreshScore } from '../src/store/work';
import { SECTION } from '../src/music/song';

function build(gid: keyof typeof GENRES, arr: string) {
  const w = createWork(gid, 13, 'wizard', 'x');
  for (const s of STEPS) {
    ensureDeck(w, s);
    const id = s === 'arrange' ? arr : materials(GENRES[gid], s)[0].id;
    const c = makeCandidate(w, s, id, 0);
    w.decks[s]!.shown[0] = c;
    choose(w, s, c.id);
  }
  refreshScore(w);
  return w.score!;
}
/** Per section: which parts sound and how many notes/hits — the audible shape of an arrangement. */
function shape(s: ReturnType<typeof build>) {
  return s.sections.map((sec) => {
    const parts = new Map<string, number>();
    for (const n of s.notes) if (n.t >= sec.at && n.t < sec.at + SECTION) parts.set(n.part, (parts.get(n.part) ?? 0) + 1);
    const hits = s.hits.filter((h) => h.t >= sec.at && h.t < sec.at + SECTION).length;
    return [...parts.entries()].sort().map(([p, k]) => `${p}${k}`).join(' ') + ` d${hits}`;
  });
}

describe('arrangements are audibly different', () => {
  for (const gid of PUBLIC_ORDER) {
    it(gid, () => {
      const shapes = materials(GENRES[gid], 'arrange').map((m) => shape(build(gid, m.id)).join(' | '));
      if (process.env.PRINT) materials(GENRES[gid], 'arrange').forEach((m, i) => console.log(m.id, m.name, '\n  ', shapes[i].split(' | ').join('\n   ')));
      expect(new Set(shapes).size).toBe(9);
    });
  }
});
