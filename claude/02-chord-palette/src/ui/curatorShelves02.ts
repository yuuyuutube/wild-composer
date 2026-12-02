/**
 * 02's Curator shelves: the shared ones (swatches, playing styles, grooves,
 * timbres, progression sketches) plus recipes, worlds and alchemy strategies.
 * Comparison contexts are fixed so items are judged side by side:
 *   recipe   單獨 · 同一段旋律 (the work's melody if it has one, else a fixed phrase; each recipe fitted to it)
 *   world    the same progression (P11) and the same phrase in every world
 *   alchemy  every strategy applied to the same progression (P08)
 */
import { coreShelves, curatorBase, curatorPhrase, REF_PHRASE, type CuratorItem, type Shelf } from '@core/ui/curator/shelves';
import type { Project } from '@core/domain/types';
import { harmonyOf, refTrackIds } from '@core/harmony/model';
import { RECIPES, recipeById } from '../blueprint/recipes';
import { RECIPE_META } from '../blueprint/recipes-lib01';
import { WORLDS, enterWorld } from '../blueprint/worlds';
import { WORLD_META } from '../blueprint/worlds-lib01';
import { applyBlueprint, blueprintWork, realize } from '../blueprint/blueprint';
import { alchemy, TOOLS } from '../blueprint/alchemy';
import { ALCHEMY_META } from '../blueprint/alchemy-meta';
import { fitScore, melodyFacts } from '../blueprint/draw';
import type { Palette } from '../app/palette';

const melodyStage = (pal: Palette): Project => {
  const w = pal.project;
  const ids = new Set(refTrackIds(w));
  const mel = w.notes.filter((n) => ids.has(n.trackId));
  if (mel.length) return { ...w, notes: mel, extensions: {} } as Project;
  const p = curatorBase('旋律', 4, 88);
  return curatorPhrase(p, [...REF_PHRASE, ...REF_PHRASE.map((e) => ({ ...e, tick: e.tick + 7680 }))], 'amber', 0.8, 'lead');
};

const progression = (id: string, bars = 4): Project => {
  const p = { ...curatorBase('配方', bars, 84) };
  return applyBlueprint(p, realize(recipeById(id)!, { tempo: 84 }), { at: 0, fill: bars * 3840, timbres: true }).project;
};

export function curatorShelves02(pal: Palette): Shelf[] {
  const recipes: Shelf = {
    kind: 'recipe', name: '和聲配方', modes: [{ id: 'alone', name: '單獨' }, { id: 'melody', name: '同一段旋律' }],
    items: RECIPES.map((r): CuratorItem => ({
      key: `recipe:${r.id}`, kind: 'recipe', id: r.id, name: r.name, hint: `${r.lengthTicks / 3840} 小節`, color: realize(r).regions[0]?.swatch.color, meta: RECIPE_META[r.id],
      detail: `${r.chords.map((c) => c.sym).join(' → ')} · ${r.focus}`,
      build: (mode) => {
        if (mode !== 'melody') return { project: blueprintWork(realize(r)) };
        const stage = melodyStage(pal);
        const facts = melodyFacts(stage);
        let best = 0; let bv = -1;
        for (let t = 0; t < 12; t++) { const s = fitScore(facts, r, t); if (s.fit - s.clash > bv) { bv = s.fit - s.clash; best = t; } }
        return { project: applyBlueprint(stage, realize(r, { transpose: best, tempo: stage.tempoBpm }), { at: 0, fill: stage.lengthTicks, timbres: true }).project };
      },
      use: () => { void pal.bp.useRecipe(r.id); },
    })),
  };
  const worldStage = (() => { const p = progression('P11'); return curatorPhrase(p, [...REF_PHRASE, ...REF_PHRASE.map((e) => ({ ...e, tick: e.tick + 7680 }))], 'amber', 0.7, 'lead'); })();
  const worlds: Shelf = {
    kind: 'world', name: '平行世界', modes: [{ id: 'same', name: '同一段音樂' }],
    items: WORLDS.map((w): CuratorItem => ({
      key: `world:${w.id}`, kind: 'world', id: w.id, name: w.name, hint: w.hint, meta: WORLD_META[w.id], detail: WORLD_META[w.id]?.note,
      build: () => ({ project: enterWorld(worldStage, w).project, groove: w.groove.on ? { settings: { preset: w.groove.preset ?? 'velvet', variant: 0, swing: null, density: 1, dynamics: 0.5 }, volume: 0.5 } : null }),
      use: () => { if (harmonyOf(pal.project)) void pal.ex.previewWorld(w.id); },
    })),
  };
  const p8 = progression('P08');
  const alch: Shelf = {
    kind: 'alchemy', name: '煉金', modes: [{ id: 'same', name: '同一組和聲' }],
    items: TOOLS.flatMap((t) => alchemy(p8, { start: 0, end: p8.lengthTicks }, t.id, { seed: 7, home: 0, minor: false }).variants.map((v): CuratorItem => ({
      key: `alchemy:${v.id}`, kind: 'alchemy', id: v.id, name: `${t.name}：${v.name}`, hint: v.hint, meta: ALCHEMY_META[v.id],
      build: () => ({ project: v.project }),
    }))),
  };
  const core = coreShelves(['swatch', 'perf', 'groove', 'timbre', 'sketch'], { sketches: 'harmony' });
  for (const sh of core) for (const it of sh.items) {
    if (sh.kind === 'swatch') it.use = () => { pal.chip = it.id; pal.bp.setLibTab('chips'); pal.emit(); };
    if (sh.kind === 'perf') it.use = () => { if (pal.selected) void pal.editSel({ perf: it.id as never }, '演奏'); else pal.setPerfDefault(it.id as never); };
    if (sh.kind === 'groove') it.use = () => { pal.setGroove({ preset: it.id, on: true }); };
    if (sh.kind === 'timbre') it.use = () => { pal.setVoice('harmony', it.id); };
    if (sh.kind === 'sketch') it.use = () => { void pal.previewSketch(it.id); };
  }
  return [recipes, ...core.slice(0, 2), worlds, alch, ...core.slice(2)];
}
