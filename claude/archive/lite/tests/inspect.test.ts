import { it } from 'vitest';
import { GENRES } from '../src/music/genres';
import { makeHarmony, makeMelodyA, makeMelodyB, melodyCtx } from '../src/music/song';
import { chordAt, chordSymbol, noteName } from '../src/music/theory';
import { melodyReport } from '../src/music/melody';
import type { GNote } from '../src/music/types';

const show = (ns: GNote[], chords: any, key: number) => ns.map((n) => `${(n.t / 960).toFixed(2)}:${noteName(n.p)}/${n.d / 240}[${chordSymbol(chordAt(chords, n.t), key)}]`).join(' ');

it.runIf(process.env.PRINT)('print melodies', () => {
  const only = process.env.PRINT!;
  for (const g of Object.values(GENRES)) {
    if (only !== '1' && only !== g.id) continue;
    const key = g.keys[0];
    const h = makeHarmony(g, g.harmony[Number(process.env.H ?? 0)], key, 11);
    console.log(`\n=== ${g.id} harmony ${h.materialId}: ${h.chords.map((c) => chordSymbol(c, key)).join(' ')}`);
    for (const m of g.melodyA) {
      const a = makeMelodyA(g, m, h, 7);
      const r = melodyReport(a.notes, melodyCtx(g, h));
      console.log(`A ${m.id} ${JSON.stringify(r)}\n  ${show(a.notes, h.chords, key)}`);
    }
    const a = makeMelodyA(g, g.melodyA[0], h, 7);
    for (const m of g.melodyB) {
      const b = makeMelodyB(g, m, h, a, 7);
      const r = melodyReport(b.notes, melodyCtx(g, h));
      console.log(`B ${m.id} ${JSON.stringify(r)}\n  ${show(b.notes, h.chords, key)}`);
    }
  }
});
