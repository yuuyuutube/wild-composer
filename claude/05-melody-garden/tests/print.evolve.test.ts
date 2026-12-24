import { it } from 'vitest';
import { seedById, seedPhrase } from '../src/music/seeds';
import { groundOf, leanOf } from '../src/music/worlds';
import { printed } from '../src/music/print';
import { evolve, WAYS } from '../src/music/evolve';
const run = !!process.env.PRINT;
it.runIf(run)('print', () => {
  const id = process.env.SEED ?? 'vine-laundry', s = seedById(id)!, p = seedPhrase(s), w = { id: s.world, turn: s.turn ?? 0 }, g = groundOf(w);
  console.log(`== ${s.name}\n${printed(p, g)}`);
  for (const way of WAYS) for (const sh of evolve(p, g, leanOf(w), { way: way.id, size: Number(process.env.SIZE ?? 2) as 1 | 2 | 3, seed: 5, count: 4 }).shoots) console.log(`-- ${way.name}/${sh.idea}: ${sh.said}\n${printed(sh.phrase, g)}`);
});
