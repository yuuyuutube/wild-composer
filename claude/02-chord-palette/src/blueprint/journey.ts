/**
 * Harmonic journey (P1, pure). Sections in order, each a playable snapshot
 * (from the library, the collection or the work) with a repeat count, an image
 * name and a mute switch. The journey is materialised onto ONE timeline of
 * ordinary 02 strips and notes (absolute ticks, fresh ids per copy), so 01's
 * guide reads it by real time like any other backing.
 *
 * Junctions are explicit candidates, never automatic:
 *   direct – turn straight into the next section
 *   smooth – the last half bar becomes a chord leaning into the next section
 *   space  – the last half bar of the section is real silence
 * Section ids are stable; reordering, copying and deleting are undoable edits of
 * the work. Same tempo and 4/4 for the whole journey (shared baseline).
 */
import { newId } from '@core/domain/ids';
import { EXT, TICKS_PER_BAR, type Project } from '@core/domain/types';
import { harmonyOf, putRegion, removeRegion, type RegionSource } from '@core/harmony/model';
import { swatchById } from '@core/harmony/swatches';
import { applyBlueprint, type Blueprint } from './blueprint';
import { cellsIn, build } from './alchemy';
import { m12 } from './chords';

export type Junction = 'direct' | 'smooth' | 'space';
export const JUNCTION_NAMES: Record<Junction, string> = { direct: '直接轉身', smooth: '平滑銜接', space: '留白' };
export type Ending = 'keep' | 'home' | 'space' | 'hang';
export const ENDING_NAMES: Record<Ending, string> = { keep: '照原樣', home: '收束', space: '留白', hang: '懸念' };

export interface Section {
  id: string;
  name: string;
  /** null = an empty placeholder (silence of `bars`). */
  bp: Blueprint | null;
  bars?: number;
  repeats: number;
  mute: boolean;
  /** How this section hands over to the next one. */
  junction: Junction;
}

export interface Journey { version: 1; sections: Section[]; ending: Ending }

export const IMAGES = ['序幕', '出發', '迷失', '綻放', '歸途', '回聲', '夜晚', '醒來'];

/** Starting shapes (§6.2): the user fills each section with music of their choice. */
export const DRAFTS: Array<{ id: string; name: string; hint: string; sections: string[] }> = [
  { id: 'trip', name: '小小旅程', hint: '平靜的開場 → 發展 → 回到最初', sections: ['開場', '發展', '回到最初'] },
  { id: 'shadow', name: '日光下的陰影', hint: '明亮 → 曖昧 → 明亮中帶異色', sections: ['明亮', '曖昧', '異色的明亮'] },
  { id: 'unfinished', name: '不說完的故事', hint: '簡短開始 → 懸念 → 提早停下', sections: ['開始', '懸念', '停下'] },
  { id: 'bloom', name: '漸漸綻放', hint: '少少的聲音 → 加入色彩 → 高潮 → 留白', sections: ['少少的', '加入色彩', '開闊', '留白'] },
  { id: 'worlds', name: '兩個世界', hint: 'A → B → A′', sections: ['A', 'B', 'A′'] },
  { id: 'corridor', name: '無限迴廊', hint: '重複的段落慢慢改變，結尾接回開頭', sections: ['迴廊一', '迴廊二', '迴廊三'] },
];

const extOf = (p: Project) => (p.extensions?.[EXT] as Record<string, unknown> | undefined) ?? {};
export function journeyOf(p: Project): Journey | null {
  const j = extOf(p).journey as Journey | undefined;
  return j && j.version === 1 && Array.isArray(j.sections) ? j : null;
}
export function withJourney(p: Project, j: Journey | null): Project {
  const e = { ...extOf(p) };
  if (j) e.journey = j; else delete e.journey;
  return { ...p, extensions: { ...(p.extensions ?? {}), [EXT]: e } };
}

export function newSection(name: string, bp: Blueprint | null, bars = 4): Section {
  return { id: newId('sec'), name, bp, bars: bp ? undefined : bars, repeats: 1, mute: false, junction: 'direct' };
}

export const sectionLength = (s: Section) => (s.bp ? s.bp.lengthTicks : (s.bars ?? 4) * TICKS_PER_BAR) * Math.max(1, s.repeats);
export const journeyLength = (j: Journey) => j.sections.reduce((t, s) => t + sectionLength(s), 0);

/** Where each section starts on the timeline. */
export function offsets(j: Journey): number[] {
  const out: number[] = [];
  let t = 0;
  for (const s of j.sections) { out.push(t); t += sectionLength(s); }
  return out;
}

/**
 * Write the journey into the work: every harmony strip is rebuilt from the
 * sections (the melody and other voices stay), the work becomes at least as long
 * as the journey. Returns the new work.
 */
export function materialize(p: Project, j: Journey): Project {
  const total = journeyLength(j);
  let q: Project = { ...p, lengthTicks: Math.max(p.lengthTicks, Math.ceil(total / TICKS_PER_BAR) * TICKS_PER_BAR) };
  // clear the harmony (all strips; the journey owns the harmony layer)
  let h = harmonyOf(q);
  if (h) for (const r of [...h.regions]) { q = removeRegion(q, h, r.id); h = harmonyOf(q)!; }
  const offs = offsets(j);
  j.sections.forEach((s, i) => {
    if (!s.bp || s.mute) return;
    const res = applyBlueprint(q, { ...s.bp, source: { kind: 'journey', id: s.id, title: s.name } }, { at: offs[i], fill: sectionLength(s), timbres: i === 0 && !harmonyOf(q) });
    if (!res.error) q = res.project;
  });
  // junctions, then the ending
  j.sections.forEach((s, i) => {
    const next = j.sections[i + 1];
    if (!next || s.junction === 'direct') return;
    const end = offs[i] + sectionLength(s);
    q = junction(q, end, s.junction, next.bp && !next.mute ? next.bp : null, offs[i]);
  });
  q = ending(q, total, j.ending);
  return withJourney(q, j);
}

const restSnap = () => { const b = swatchById('breath')!; return { id: b.id, name: b.name, color: b.color, intervals: [], kind: 'rest' as const }; };

/** Change the last half bar before `end`. */
function junction(p: Project, end: number, kind: Junction, next: Blueprint | null, sectionStart: number): Project {
  const h = harmonyOf(p);
  if (!h) return p;
  const last = h.regions.filter((r) => r.start < end && r.start + r.dur >= end && r.start >= sectionStart).sort((a, b) => b.start - a.start)[0];
  if (!last || last.dur < 1920) return p;
  const cut = end - 1920;
  if (kind === 'space') {
    let q = putRegion(p, h, { ...last, dur: cut - last.start });
    q = putRegion(q, harmonyOf(q)!, { ...last, id: newId('hr'), start: cut, dur: end - cut, upper: [], bass: null, noteIds: [], swatch: restSnap(), source: { kind: 'journey' as RegionSource['kind'], sketch: 'space' } });
    return q;
  }
  // smooth: the last half bar leans into the next section's first chord
  const target = next?.regions[0];
  if (!target) return p;
  const cells = cellsIn(p, { start: last.start, end });
  const c = cells.find((x) => x.r.id === last.id);
  if (!c || c.locked) return p;
  // the section already leans into the next one: nothing to add
  if (c.root === m12(target.root + 7) && c.intervals.join() === [0, 4, 7, 10].join()) return p;
  const r = build(p, { start: last.start, end }, cells, new Map([[last.id, { split: { at: cut, root: m12(target.root + 7), intervals: [0, 4, 7, 10], bassPc: null, label: undefined } }]]), { label: 'journey' });
  return r ? r.project : p;
}

function ending(p: Project, total: number, e: Ending): Project {
  if (e === 'keep') return p;
  const h = harmonyOf(p);
  if (!h) return p;
  const last = h.regions.filter((r) => r.upper.length && r.start < total).sort((a, b) => b.start - a.start)[0];
  if (!last) return p;
  if (e === 'space') {
    if (last.dur < 1920) return removeRegion(p, h, last.id);
    const cut = last.start + last.dur - 1920;
    let q = putRegion(p, h, { ...last, dur: cut - last.start });
    q = putRegion(q, harmonyOf(q)!, { ...last, id: newId('hr'), start: cut, dur: 1920, upper: [], bass: null, noteIds: [], swatch: restSnap(), source: { kind: 'journey' as RegionSource['kind'], sketch: 'space' } });
    return q;
  }
  const cells = cellsIn(p, { start: last.start, end: last.start + last.dur });
  const home = m12(p.assistance.rootPitchClass);
  const minor = p.assistance.scaleIntervals.includes(3) && !p.assistance.scaleIntervals.includes(4);
  const change = e === 'home' ? { root: home, intervals: minor ? [0, 3, 7] : [0, 4, 7], bassPc: null } : { root: m12(home + 7), intervals: [0, 5, 7, 10], bassPc: null };
  const r = build(p, { start: last.start, end: last.start + last.dur }, cells, new Map([[last.id, change]]), { label: 'journey' });
  return r ? r.project : p;
}

/** Copy a section (stable new id, same snapshot). */
export const copySection = (s: Section): Section => ({ ...structuredClone(s), id: newId('sec'), name: `${s.name}′` });
