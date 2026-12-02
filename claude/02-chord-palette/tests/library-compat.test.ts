/**
 * LIBRARY EXPANSION guard (§15) for 02's own materials: recipes (data and the
 * concrete chords they realise to), worlds, surprise cards and alchemy output.
 * Written once before the expansion; new materials are not checked here.
 */
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { newProject } from '@core/domain/project';
import type { Project } from '@core/domain/types';
import { RECIPES } from '../src/blueprint/recipes';
import { realize, applyBlueprint } from '../src/blueprint/blueprint';
import { WORLDS, enterWorld } from '../src/blueprint/worlds';
import { CARDS, playCard } from '../src/blueprint/surprise';
import { alchemy, TOOLS, sigOf } from '../src/blueprint/alchemy';
import { QUALITIES } from '../src/blueprint/chords';

const FILE = new URL('./fixtures/library-v0.json', import.meta.url);
const h = (v: unknown) => { const s = JSON.stringify(v); let x = 2166136261; for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619) >>> 0; } return x.toString(16); };
const work = (id: string): Project => { const p = { ...newProject('t'), lengthTicks: 4 * 3840 }; return applyBlueprint(p, realize(RECIPES.find((r) => r.id === id)!), { at: 0, fill: p.lengthTicks }).project; };

function fingerprints(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const r of RECIPES) { out[`recipe:${r.id}`] = h(r); out[`recipe-real:${r.id}`] = h(realize(r).regions.map((x) => [x.start, x.dur, x.upper, x.bass])); }
  for (const q of QUALITIES) out[`quality:${q.suffix}`] = h(q);
  const p = work('P11');
  for (const w of WORLDS) out[`world:${w.id}`] = h(enterWorld(p, w).project.notes.map((n) => [n.startTick, n.durationTicks, n.pitch, n.velocity]));
  const p8 = work('P08');
  for (const c of CARDS) { const r = playCard(p8, c.id, 3, 0); out[`card:${c.id}`] = h(r.project ? sigOf(r.project) : r.note); }
  for (const t of TOOLS) out[`alchemy:${t.id}`] = h(alchemy(p8, { start: 0, end: p8.lengthTicks }, t.id, { seed: 7, home: 0, minor: false }).variants.map((v) => [v.id, sigOf(v.project)]));
  return out;
}

describe('library compatibility (02 materials unchanged)', () => {
  it('every pre-expansion 02 material keeps its exact data and output', () => {
    const now = fingerprints();
    if (process.env.UPDATE_LIBRARY_FIXTURE === '1' || !existsSync(FILE)) writeFileSync(FILE, JSON.stringify(now, null, 1));
    const before = JSON.parse(readFileSync(FILE, 'utf8')) as Record<string, string>;
    expect(Object.keys(before).filter((k) => now[k] !== before[k])).toEqual([]);
    expect(Object.keys(before).length).toBeGreaterThan(100);
  });
});
