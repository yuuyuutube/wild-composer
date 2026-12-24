import { expect, it } from 'vitest';
import { SEEDS, seedPhrase, KINDS } from '../src/music/seeds';
import { groundOf } from '../src/music/worlds';
import { printed } from '../src/music/print';
import { problems } from '../src/music/model';
it('seeds are legal, distinct and cover every kind', () => {
  const sig = new Set<string>();
  for (const s of SEEDS) {
    const p = seedPhrase(s);
    expect(problems(p), s.name).toEqual([]);
    expect(p.len, s.name).toBe(s.bars * 3840);
    // relative intervals + rhythm: a transposed copy would collide
    sig.add(p.notes.map((n, i) => `${n.s}/${n.d}/${i ? n.p - p.notes[i - 1].p : 0}`).join());
    if (process.env.PRINT) console.log(`${s.name} [${s.world}+${s.turn}]\n${printed(p, groundOf({ id: s.world, turn: s.turn ?? 0 }))}`);
  }
  expect(sig.size).toBe(SEEDS.length);
  expect(SEEDS.length).toBeGreaterThanOrEqual(24);
  for (const k of KINDS) expect(SEEDS.filter((s) => s.kind === k.id).length).toBeGreaterThanOrEqual(3);
});
