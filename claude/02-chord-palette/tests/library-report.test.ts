/** Writes ../evaluation/library-01/counts.json when LIBRARY_REPORT=1 (counts and distributions from the real data). */
import { it, expect } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { STAMPS } from '@core/domain/stamps';
import { STAMP_META } from '@core/library/stamps-lib01';
import { GROOVES } from '@core/domain/grooves';
import { GROOVE_META } from '@core/library/grooves-lib01';
import { TIMBRES, HARMONY_TIMBRES } from '@core/audio/patches';
import { TIMBRE_META } from '@core/library/timbres-lib01';
import { SWATCHES } from '@core/harmony/swatches';
import { SWATCH_META } from '@core/harmony/swatches-lib01';
import { PERFORMANCES } from '@core/harmony/performance';
import { PERF_META } from '@core/harmony/patterns-lib01';
import { SKETCHES } from '@core/domain/sketch';
import { SKETCH_META } from '@core/library/sketches-lib01';
import { SKETCHES as HSK } from '@core/harmony/sketches';
import { HSKETCH_META } from '@core/harmony/sketches-lib01';
import { STRATEGIES } from '@core/domain/strategies';
import { DICE_META } from '@core/library/dice-meta';
import { PERSONALITIES, DICE_USES } from '@core/domain/phrase';
import type { MaterialMeta } from '@core/library/meta';
import { RECIPES } from '../src/blueprint/recipes';
import { RECIPE_META } from '../src/blueprint/recipes-lib01';
import { WORLDS } from '../src/blueprint/worlds';
import { WORLD_META } from '../src/blueprint/worlds-lib01';
import { ALCHEMY_META } from '../src/blueprint/alchemy-meta';

const count = (metas: Array<MaterialMeta | undefined>) => {
  const by = (f: (m: MaterialMeta) => string[]) => { const o: Record<string, number> = {}; for (const m of metas) if (m) for (const k of f(m)) o[k] = (o[k] ?? 0) + 1; return o; };
  return {
    total: metas.length, base: metas.filter((m) => m?.added === 'base').length, new: metas.filter((m) => m?.added === 'lib-01').length,
    variants: metas.filter((m) => m?.parent).length,
    family: by((m) => [m.family]), style: by((m) => m.styles), use: by((m) => m.uses), mood: by((m) => m.moods), character: by((m) => [m.character]),
  };
};

it('library report', () => {
  const r = {
    stamp: count(STAMPS.map((x) => STAMP_META[x.id])),
    dice: count([...STRATEGIES.map((x) => DICE_META[x.id]), ...PERSONALITIES.map((x) => DICE_META[`p-${x.id}`]), ...DICE_USES.map((x) => DICE_META[`u-${x.id}`])]),
    sketch: count([...SKETCHES.map((x) => SKETCH_META[x.id]), ...HSK.map((x) => HSKETCH_META[x.id])]),
    groove: count(GROOVES.map((x) => GROOVE_META[x.id])),
    timbre: count([...TIMBRES, ...HARMONY_TIMBRES].map((x) => TIMBRE_META[x.id])),
    swatch: count(SWATCHES.map((x) => SWATCH_META[x.id])),
    recipe: count(RECIPES.map((x) => RECIPE_META[x.id])),
    perf: count(PERFORMANCES.map((x) => PERF_META[x.id])),
    world: count(WORLDS.map((x) => WORLD_META[x.id])),
    alchemy: count(Object.values(ALCHEMY_META)),
  };
  for (const v of Object.values(r)) expect(v.total).toBeGreaterThan(0);
  if (process.env.LIBRARY_REPORT === '1') {
    const dir = new URL('../../evaluation/library-01/', import.meta.url);
    mkdirSync(dir, { recursive: true });
    writeFileSync(new URL('counts.json', dir), JSON.stringify(r, null, 1));
  }
});
