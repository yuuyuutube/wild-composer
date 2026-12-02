/** 01's Curator shelves: the shared ones, each item able to go into the open work. */
import { stampById } from '../../domain/stamps';
import type { Studio } from '../studio';
import { coreShelves, type Shelf } from './shelves';

export function curatorShelves01(s: Studio): Shelf[] {
  const shelves = coreShelves(['stamp', 'dice', 'groove', 'timbre', 'sketch']);
  for (const sh of shelves) {
    for (const it of sh.items) {
      if (sh.kind === 'stamp') it.use = () => { const st = stampById(it.id); if (st) void s.startStamp(st); };
      if (sh.kind === 'groove') it.use = () => { s.setGroove({ preset: it.id, on: true }); };
      if (sh.kind === 'timbre') it.use = () => { s.setTimbre(it.id); };
      if (sh.kind === 'sketch') it.use = () => { s.setSketch(it.id); };
      if (sh.kind === 'dice') it.use = () => { const pers = it.id.startsWith('p-') ? it.id.slice(2) : null; if (pers) { s.diceStrategy = null; s.diceOptions = { ...s.diceOptions, personality: pers as never }; void s.rollDice('inspire', null); } else { s.diceStrategy = it.id; void s.rollDice('inspire', it.id); } };
    }
  }
  return shelves;
}
