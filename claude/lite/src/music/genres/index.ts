/** Genres by STABLE id; the public scene order is a separate list (UI only). */
import type { GenreDef, MatBase } from '../catalog';
import type { GenreId, StepId } from '../types';
import { JAZZ } from './jazz';
import { FEST } from './fest';
import { ISEKAI } from './isekai';
import { CITYPOP } from './citypop';

export const GENRES: Record<GenreId, GenreDef> = { jazz: JAZZ, fest: FEST, isekai: ISEKAI, citypop: CITYPOP };
/** Public order of scenes (餐酒館 → 音樂祭 → 異世界). City pop is hidden but kept for old works. */
export const PUBLIC_ORDER: GenreId[] = ['jazz', 'fest', 'isekai'];

export const genre = (id: GenreId): GenreDef => GENRES[id];

export function materials(g: GenreDef, step: StepId): MatBase[] {
  switch (step) {
    case 'harmony': return g.harmony;
    case 'rhythm': return g.rhythm;
    case 'melodyA': return g.melodyA;
    case 'melodyB': return g.melodyB;
    case 'arrange': return g.arrange;
    case 'ending': return g.ending;
  }
}

export function findMaterial(g: GenreDef, step: StepId, id: string): MatBase | undefined {
  return materials(g, step).find((m) => m.id === id);
}
