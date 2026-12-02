/**
 * Choosing a few candidates from a big library (§12). Not "most similar":
 * every round mixes a comfortable pick with an exploratory one, sometimes a
 * favourite, never something the user hid or disliked. Deterministic for a
 * seed (換一批 = new seed).
 *
 *   familiar → 熟悉而舒服     refined → 精緻有層次
 *   bold     → 強烈個性       strange → 陌生值得探索
 */
import { makeRng } from '../domain/rng';
import type { Character, MaterialMeta } from './meta';
import { prefs } from './prefs';

export interface Pick<T> { item: T; why: 'favourite' | Character | 'any' }

export interface ExploreOpts<T> {
  count?: number;
  /** Only these (e.g. a family, or compatible with the work). */
  filter?: (t: T, m: MaterialMeta | undefined) => boolean;
  /** Leave these out (e.g. what was offered last round). */
  exclude?: string[];
}

const BUCKETS: Character[][] = [['familiar'], ['refined', 'bold'], ['strange', 'bold']];

/** Pick `count` items: a familiar one, a refined/bold one, a strange/bold one (then any), with a chance of a favourite. */
export function explore<T extends { id: string }>(items: T[], metaOf: (id: string) => MaterialMeta | undefined, kind: string, seed: number, o: ExploreOpts<T> = {}): Array<Pick<T>> {
  const rng = makeRng(seed ^ 0xe7);
  const p = prefs();
  const key = (t: T) => `${kind}:${t.id}`;
  const pool = items.filter((t) => !p.hidden.includes(key(t)) && p.rating[key(t)] !== 'dislike' && !(o.exclude ?? []).includes(t.id) && (!o.filter || o.filter(t, metaOf(t.id))));
  const count = o.count ?? 3;
  const out: Array<Pick<T>> = [];
  const taken = new Set<string>();
  const shuffle = (a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rng.next() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
  // a favourite now and then (about one round in three), never filling the whole round
  const favs = shuffle(pool.filter((t) => p.rating[key(t)] === 'love' || p.rating[key(t)] === 'like'));
  if (favs.length && rng.next() < 0.34) { out.push({ item: favs[0], why: 'favourite' }); taken.add(favs[0].id); }
  for (const want of BUCKETS) {
    if (out.length >= count) break;
    const c = shuffle(pool.filter((t) => !taken.has(t.id) && want.includes(metaOf(t.id)?.character ?? 'familiar')))[0];
    if (c) { out.push({ item: c, why: metaOf(c.id)?.character ?? 'any' }); taken.add(c.id); }
  }
  for (const t of shuffle(pool)) { if (out.length >= count) break; if (!taken.has(t.id)) { out.push({ item: t, why: 'any' }); taken.add(t.id); } }
  return out;
}

export const WHY_NAMES: Record<Pick<unknown>['why'], string> = {
  favourite: '你喜歡過的', familiar: '熟悉而舒服', refined: '精緻有層次', bold: '強烈個性', strange: '陌生值得探索', any: '',
};
