/**
 * Pattern chain (spec §10, P1): hear patterns one after another (A, A, B, 過門, C …) as one
 * temporary drum source. Each pattern keeps its own length; nothing is re-timed or merged across
 * the boundary, and no hit is doubled or dropped (each element's hits are shifted by the lengths
 * before it). 「只聽交界」 = the last bar of one element and the first bar of the next.
 * The chain is a LISTENING tool: song form stays in 04 (no second arranger here).
 */
import { BAR, type Hit, type Pattern } from './types';

export interface ChainPiece { pattern: Pattern; offset: number }

export function chainPieces(patterns: Pattern[]): ChainPiece[] {
  let off = 0;
  return patterns.map((pattern) => { const c = { pattern, offset: off }; off += pattern.lengthTicks; return c; });
}

/** One long pattern-shaped value (for the player / WAV): hits shifted, ids made unique per element. */
export function chainPattern(patterns: Pattern[], name = '連起來聽'): Pattern {
  const pieces = chainPieces(patterns);
  const hits: Hit[] = pieces.flatMap((c, i) => c.pattern.hits.map((h) => ({ ...h, id: `${h.id}~${i}`, tick: h.tick + c.offset })));
  const len = pieces.reduce((s, c) => s + c.pattern.lengthTicks, 0);
  const first = patterns[0];
  return { ...first, id: `chain-${first?.id ?? 'x'}`, name, lengthTicks: len, hits, takes: [], parentId: null, familyRole: 'variant', lineage: null };
}

/** The boundary between element i and i+1: [start, end) in chain ticks (last bar of i + first bar of i+1). */
export function boundary(patterns: Pattern[], i: number): [number, number] | null {
  if (i < 0 || i >= patterns.length - 1) return null;
  const pieces = chainPieces(patterns);
  const join = pieces[i + 1].offset;
  return [join - Math.min(BAR, patterns[i].lengthTicks), join + Math.min(BAR, patterns[i + 1].lengthTicks)];
}

/** Just that window, as its own short pattern. */
export function slice(p: Pattern, a: number, b: number): Pattern {
  return { ...p, id: `${p.id}@${a}`, lengthTicks: b - a, hits: p.hits.filter((h) => h.tick >= a && h.tick < b).map((h) => ({ ...h, tick: h.tick - a })) };
}
