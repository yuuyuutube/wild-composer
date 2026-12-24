import { describe, expect, it } from 'vitest';
import { GENRES } from '../src/music/genres';
import type { GenreId } from '../src/music/types';
import { createWork, ensureDeck, makeCandidate } from '../src/store/work';

/** Accompaniment chords: no semitone rubs and nothing muddy down low. */
describe('accompaniment voicings', () => {
  for (const gid of ['jazz', 'fest', 'isekai', 'citypop'] as GenreId[]) {
    it(gid, () => {
      const bad: string[] = [];
      for (const seed of [1, 7, 42, 99]) {
        for (const m of GENRES[gid].harmony) {
          const w = createWork(gid, seed, 'wizard', 'v');
          ensureDeck(w, 'harmony');
          const c = makeCandidate(w, 'harmony', m.id, 0);
          const h = c.pick as { comp: Array<{ t: number; d: number; p: number }> };
          const byT = new Map<number, number[]>();
          for (const n of h.comp) { const a = byT.get(n.t) ?? []; a.push(n.p); byT.set(n.t, a); }
          for (const [t, ps] of byT) {
            const s = [...new Set(ps)].sort((a, b) => a - b);
            for (let i = 1; i < s.length; i++) if (s[i] - s[i - 1] === 1) bad.push(`${m.id}/${seed} t${t} rub ${s.join(',')}`);
            // lower interval limits (common orchestration rule of thumb): the lowest note at which each
            // interval still sounds clear — m2 E3, M2 E♭3, m3 C3, M3 B♭2, P4 A2, tritone B♭2, P5 D2, wider B♭2
            const LIL: Record<number, number> = { 1: 52, 2: 51, 3: 48, 4: 46, 5: 45, 6: 46, 7: 38 };
            for (let i = 1; i < s.length; i++) { const iv = s[i] - s[i - 1]; const lim = LIL[iv] ?? (iv < 12 ? 46 : 0); if (s[i - 1] < lim) bad.push(`${m.id}/${seed} t${t} muddy ${s.join(',')}`); }
          }
        }
      }
      if (bad.length) console.log(bad.slice(0, 12).join('\n'), `\n… ${bad.length}`);
      expect(bad.length).toBe(0);
    });
  }
});
