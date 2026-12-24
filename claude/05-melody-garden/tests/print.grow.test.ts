import { it } from 'vitest';
import { seedById, seedPhrase } from '../src/music/seeds';
import { groundOf, leanOf } from '../src/music/worlds';
import { printed } from '../src/music/print';
import { grow, DIRS, journeyParts, shifted } from '../src/music/grow';
import { slice } from '../src/music/transform';
it.runIf(!!process.env.PRINT)('print', () => {
  const id = process.env.SEED ?? 'vine-laundry', s = seedById(id)!, p = seedPhrase(s), w = { id: s.world, turn: s.turn ?? 0 }, g = groundOf(w);
  console.log(`== ${s.name}\n${printed(p, g)}`);
  for (const d of DIRS) for (const sh of grow(p, g, leanOf(w), { dir: d.id, bars: p.len / 3840, seed: 5, count: 4 }).shoots) console.log(`-- ${d.name}/${sh.idea}: ${sh.said}\n${printed(slice(sh.phrase, p.len, sh.phrase.len), shifted(g, p.len))}`);
  let off = 0; for (const x of journeyParts(p, g, leanOf(w), 'aaba', 3)) { console.log(`## ${x.name} ${x.how}\n${printed(x.phrase, shifted(g, off))}`); off += p.len; }
});
