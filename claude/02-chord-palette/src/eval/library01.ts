/**
 * LIBRARY EXPANSION VOL. 01 — listening pack builders (pure; main.ts renders).
 *
 * Representative material per family, each in the same comparison context as
 * Curator Mode, plus complete short pieces assembled only from library
 * material (recipe + chained melody stamps guided by the harmony + groove +
 * timbre). Every render is loudness-normalised in main.ts.
 */
import type { Project } from '@core/domain/types';
import { STAMPS, realizeStamp } from '@core/domain/stamps';
import { GROOVES, DEFAULT_GROOVE, type GrooveSettings } from '@core/domain/grooves';
import { TIMBRES, HARMONY_TIMBRES } from '@core/audio/patches';
import { PERFORMANCES } from '@core/harmony/performance';
import { buildGuide, guideEvents } from '@core/harmony/guide';
import { harmonyOf } from '@core/harmony/model';
import type { PhraseEvent } from '@core/domain/phrase';
import { coreShelves, curatorBase, curatorPhrase, type CuratorItem } from '@core/ui/curator/shelves';
import type { MaterialMeta } from '@core/library/meta';
import { STAMP_META } from '@core/library/stamps-lib01';
import { GROOVE_META } from '@core/library/grooves-lib01';
import { TIMBRE_META } from '@core/library/timbres-lib01';
import { PERF_META } from '@core/harmony/patterns-lib01';
import { RECIPES, recipeById } from '../blueprint/recipes';
import { RECIPE_META } from '../blueprint/recipes-lib01';
import { WORLDS, enterWorld } from '../blueprint/worlds';
import { applyBlueprint, blueprintWork, realize } from '../blueprint/blueprint';

export interface PackItem { name: string; kind: string; id: string; title: string; project: Project; groove: { settings: GrooveSettings; volume: number } | null; what: string; meta?: MaterialMeta }

/** One item per family (lib-01 ones first), up to `max`. */
function perFamily<T extends { id: string }>(items: T[], meta: Record<string, MaterialMeta | undefined>, max: number): T[] {
  const out: T[] = [];
  const fams = new Set<string>();
  const sorted = [...items].sort((a, b) => (meta[b.id]?.added === 'lib-01' ? 1 : 0) - (meta[a.id]?.added === 'lib-01' ? 1 : 0));
  for (const it of sorted) { const f = meta[it.id]?.family ?? '?'; if (fams.has(f)) continue; fams.add(f); out.push(it); if (out.length >= max) break; }
  return out;
}

const fromShelf = (kind: 'stamp' | 'groove' | 'timbre' | 'perf' | 'swatch', ids: string[], mode: string): PackItem[] => {
  const sh = coreShelves([kind])[0];
  return ids.map((id) => sh.items.find((x) => x.id === id)).filter((x): x is CuratorItem => !!x).map((it) => {
    const spec = it.build(mode);
    return { name: '', kind, id: it.id, title: it.name, project: spec.project, groove: spec.groove ?? null, what: `${it.hint ?? ''}（${sh.modes.find((m) => m.id === mode)?.name ?? mode}）`, meta: it.meta };
  });
};

export function packMaterials(): PackItem[] {
  const out: PackItem[] = [];
  out.push(...fromShelf('stamp', perFamily(STAMPS.filter((s) => !s.relative), STAMP_META, 22).map((s) => s.id), 'context'));
  out.push(...fromShelf('groove', perFamily(GROOVES, GROOVE_META, 12).map((g) => g.id), 'music'));
  out.push(...fromShelf('timbre', perFamily([...TIMBRES, ...HARMONY_TIMBRES], TIMBRE_META, 15).map((t) => t.id), 'phrase'));
  out.push(...fromShelf('perf', perFamily(PERFORMANCES, PERF_META, 9).map((p) => p.id), 'same'));
  for (const r of perFamily(RECIPES, RECIPE_META, 7).concat(RECIPES.filter((r) => RECIPE_META[r.id]?.added === 'lib-01').filter((_, i) => i % 9 === 0)).filter((r, i, a) => a.indexOf(r) === i)) {
    out.push({ name: '', kind: 'recipe', id: r.id, title: r.name, project: blueprintWork(realize(r)), groove: null, what: `${r.chords.map((c) => c.sym).join(' ')}（單獨，自己的速度和音色）`, meta: RECIPE_META[r.id] });
  }
  const stage = blueprintWork(realize(recipeById('P11')!, { tempo: 88 }));
  for (const w of WORLDS.filter((_, i) => i % 3 === 0)) {
    out.push({ name: '', kind: 'world', id: w.id, title: w.name, project: enterWorld(stage, w).project, groove: w.groove.on ? { settings: { ...DEFAULT_GROOVE, preset: w.groove.preset ?? 'velvet' }, volume: 0.5 } : null, what: `${w.hint}（同一組和聲 P11）` });
  }
  return out;
}

// ── complete short pieces, assembled from library material only ──

interface PieceDef { title: string; recipe: string; stamps: string[]; groove: string | null; timbre: string; bpm: number }

/** Pick stamps by family and style so each piece's melody has a beginning, a question, an answer and an end. */
function chain(style: string, seed: number): string[] {
  const want = ['opening', 'question', 'answer', 'ending'];
  return want.map((fam, k) => {
    const pool = STAMPS.filter((s) => !s.relative && (s.role === 'lead' || s.role === 'form') && STAMP_META[s.id]?.family === fam && s.lengthTicks <= 2 * 3840);
    const styled = pool.filter((s) => STAMP_META[s.id]?.styles.includes(style as never));
    const list = styled.length ? styled : pool;
    return list.length ? list[(seed + k * 3) % list.length].id : '';
  }).filter(Boolean);
}

export function pieceDefs(): PieceDef[] {
  const byStyle = (style: string, fallback: string) => RECIPES.find((r) => RECIPE_META[r.id]?.added === 'lib-01' && RECIPE_META[r.id]?.styles.includes(style as never) && r.lengthTicks >= 4 * 3840 && r.lengthTicks <= 8 * 3840)?.id ?? fallback;
  const groove = (family: string, fallback: string | null) => GROOVES.find((g) => GROOVE_META[g.id]?.family === family && GROOVE_META[g.id]?.added === 'lib-01')?.id ?? fallback;
  const timbre = (family: string, fallback: string) => TIMBRES.find((t) => TIMBRE_META[t.id]?.family === family && TIMBRE_META[t.id]?.added === 'lib-01')?.id ?? fallback;
  return [
    { title: '城市夜色', recipe: byStyle('citypop', 'P11'), stamps: chain('citypop', 1), groove: groove('straight', 'velvet'), timbre: timbre('epiano', 'amber'), bpm: 92 },
    { title: '日系晴天', recipe: byStyle('jpop', 'P08'), stamps: chain('jpop', 2), groove: groove('dance', 'funk'), timbre: timbre('piano', 'felt'), bpm: 100 },
    { title: '巴薩午後', recipe: byStyle('bossa', 'P19'), stamps: chain('bossa', 3), groove: groove('latin', 'bossa'), timbre: timbre('guitar', 'wood'), bpm: 108 },
    { title: '室內的雨', recipe: byStyle('chamber', 'P20'), stamps: chain('chamber', 4), groove: null, timbre: timbre('woodwind', 'breath'), bpm: 76 },
    { title: '遠方的電影', recipe: byStyle('cinematic', 'P33'), stamps: chain('cinematic', 5), groove: groove('halftime', 'dream'), timbre: timbre('strings', 'velvet'), bpm: 72 },
    { title: '小小遊戲', recipe: byStyle('game', 'P01'), stamps: chain('game', 6), groove: groove('dance', 'arcade'), timbre: timbre('lead', 'gummy'), bpm: 120 },
  ];
}

export function buildPiece(d: PieceDef): PackItem {
  const r = recipeById(d.recipe)!;
  const bars = Math.max(4, Math.min(8, r.lengthTicks / 3840));
  let p = curatorBase(d.title, bars * 2, d.bpm);
  p = applyBlueprint(p, realize(r, { tempo: d.bpm }), { at: 0, fill: p.lengthTicks, timbres: true }).project;
  const guide = buildGuide(p);
  // the melody: the chained stamps one after another, two passes; the second pass ends the piece
  const evs: PhraseEvent[] = [];
  let t = 0;
  const total = p.lengthTicks;
  for (let pass = 0; pass < 2 && t < total; pass++) {
    for (const id of d.stamps) {
      const st = STAMPS.find((x) => x.id === id);
      if (!st || t >= total) continue;
      const len = Math.ceil(st.lengthTicks / 3840) * 3840;
      const real = realizeStamp(st, { anchorTick: t, anchorPitch: 67, stretch: 1, steps: pass, mirrorTime: false, mirrorPitch: false, variant: pass, assistance: p.assistance, lengthTicks: total });
      evs.push(...real.filter((e) => e.tick < total));
      t += len;
    }
  }
  const guided = guideEvents(evs, guide, 'flow');
  p = curatorPhrase(p, guided, d.timbre, 0.82, 'lead');
  const h = harmonyOf(p)!;
  void h;
  return {
    name: '', kind: 'piece', id: d.title, title: d.title, project: p,
    groove: d.groove ? { settings: { ...DEFAULT_GROOVE, preset: d.groove }, volume: 0.45 } : null,
    what: `配方 ${d.recipe}（${r.name}）· 旋律印章 ${d.stamps.join(' → ')} · 律動 ${d.groove ?? '無'} · 音色 ${d.timbre} · ${d.bpm} BPM（腳本組合，不是真人創作）`,
  };
}
