/**
 * Chord symbols → structured intervals (pure). The symbol is an engineering
 * note; what is stored and played is the interval set, the root pitch class and
 * (for slash chords) an explicit bass pitch class. Nothing is ever played from a
 * string.
 *
 * Intervals ≥ 12 keep their octave (a 9th stays above the chord). Where a real
 * voicing leaves a tone out, the omission is written in `omit` and shown in the
 * advanced view.
 */
import { SWATCHES, type SwatchDef } from '@core/harmony/swatches';
import type { SwatchSnap } from '@core/harmony/model';

export interface Quality {
  /** Suffix as written after the root (e.g. 'maj7', '7(b9)'). */
  suffix: string;
  intervals: number[];
  /** Tones deliberately left out of the voicing. */
  omit?: string;
  /** Swatch used for the strip colour and name (a colour, not a claim about the chord). */
  swatch: string;
}

/** Every quality the library uses. 7 / maj7 / m7 are three different chords and stay three entries. */
export const QUALITIES: Quality[] = [
  { suffix: '', intervals: [0, 4, 7], swatch: 'dawn' },
  { suffix: 'm', intervals: [0, 3, 7], swatch: 'rain' },
  { suffix: 'dim', intervals: [0, 3, 6], swatch: 'crack' },
  { suffix: 'aug', intervals: [0, 4, 8], swatch: 'otherworld' },
  { suffix: 'sus4', intervals: [0, 5, 7], swatch: 'thinice' },
  { suffix: 'sus2', intervals: [0, 2, 7], swatch: 'water' },
  { suffix: '6', intervals: [0, 4, 7, 9], swatch: 'breeze' },
  { suffix: 'm6', intervals: [0, 3, 7, 9], swatch: 'dusk' },
  { suffix: 'maj7', intervals: [0, 4, 7, 11], swatch: 'photo' },
  { suffix: 'm7', intervals: [0, 3, 7, 10], swatch: 'letter' },
  { suffix: '7', intervals: [0, 4, 7, 10], swatch: 'question' },
  { suffix: 'm7b5', intervals: [0, 3, 6, 10], swatch: 'darkdoor' },
  { suffix: 'add9', intervals: [0, 4, 7, 14], swatch: 'window' },
  { suffix: 'madd9', intervals: [0, 3, 7, 14], swatch: 'dusk' },
  { suffix: 'maj9', intervals: [0, 4, 7, 11, 14], swatch: 'float' },
  { suffix: 'm9', intervals: [0, 3, 7, 10, 14], swatch: 'amber' },
  { suffix: '9', intervals: [0, 4, 7, 10, 14], swatch: 'question' },
  { suffix: 'm11', intervals: [0, 3, 10, 14, 17], omit: '5', swatch: 'frosted' },
  { suffix: '13', intervals: [0, 4, 10, 14, 21], omit: '5, 11', swatch: 'question' },
  { suffix: '7(b9)', intervals: [0, 4, 7, 10, 13], swatch: 'bluepane' },
  { suffix: 'maj7(#11)', intervals: [0, 4, 7, 11, 18], swatch: 'moonedge' },
  { suffix: '7sus4', intervals: [0, 5, 7, 10], swatch: 'unsaid' },
  /** Fourths stacked on the root; not named as a functional chord. */
  { suffix: 'q', intervals: [0, 5, 10], swatch: 'astral' },
  // ── LIBRARY EXPANSION VOL. 01 (appended; earlier entries unchanged). Interval sets that NAME_ONLY
  // already knew keep its swatch. '69' is written without a slash so it never reads as a slash bass.
  { suffix: 'dim7', intervals: [0, 3, 6, 9], swatch: 'crack' },
  { suffix: '69', intervals: [0, 4, 7, 9, 14], swatch: 'afternoon' },
  { suffix: 'm69', intervals: [0, 3, 7, 9, 14], swatch: 'dusk' },
  { suffix: 'm(maj7)', intervals: [0, 3, 7, 11], swatch: 'darkdoor' },
  { suffix: '7(#11)', intervals: [0, 4, 7, 10, 18], swatch: 'moonedge' },
  { suffix: '7(#9)', intervals: [0, 4, 7, 10, 15], swatch: 'shards' },
  { suffix: '7(b13)', intervals: [0, 4, 7, 10, 20], swatch: 'bluepane' },
  { suffix: '7(#5)', intervals: [0, 4, 8, 10], swatch: 'otherworld' },
  { suffix: 'maj7(#5)', intervals: [0, 4, 8, 11], swatch: 'otherworld' },
  /** Root and fifth only (no third): the open "power" sound. */
  { suffix: '5', intervals: [0, 7], swatch: 'clear' },
];

const BY_SUFFIX = new Map(QUALITIES.map((q) => [q.suffix, q]));

/** Extra interval sets that only need a name (results of alchemy, never parsed from the library). */
const NAME_ONLY: Quality[] = [
  { suffix: 'm11', intervals: [0, 3, 7, 10, 14, 17], swatch: 'frosted' },
  { suffix: '13', intervals: [0, 4, 7, 10, 14, 21], swatch: 'question' },
  { suffix: '13', intervals: [0, 4, 10, 21], swatch: 'question' },
  { suffix: 'maj9(#11)', intervals: [0, 4, 7, 11, 14, 18], swatch: 'moonedge' },
  { suffix: '6/9', intervals: [0, 4, 7, 9, 14], swatch: 'afternoon' },
  { suffix: 'm(maj7)', intervals: [0, 3, 7, 11], swatch: 'darkdoor' },
  { suffix: '7(b9,13)', intervals: [0, 4, 7, 10, 13, 21], swatch: 'bluepane' },
  { suffix: '7(#11)', intervals: [0, 4, 7, 10, 18], swatch: 'moonedge' },
  { suffix: 'm9(b5)', intervals: [0, 3, 6, 10, 14], swatch: 'darkdoor' },
  { suffix: 'dim7', intervals: [0, 3, 6, 9], swatch: 'crack' },
  { suffix: 'add9(#11)', intervals: [0, 4, 7, 14, 18], swatch: 'moonedge' },
  { suffix: 'm11', intervals: [0, 3, 7, 10, 17], swatch: 'frosted' },
  { suffix: '7sus4', intervals: [0, 5, 7, 10, 14], swatch: 'unsaid' },
  { suffix: '5', intervals: [0, 7], swatch: 'clear' },
];
const NAMED = [...QUALITIES, ...NAME_ONLY];

const LETTER: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const PC_NAME = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

export const m12 = (v: number) => ((Math.round(v) % 12) + 12) % 12;

export interface ParsedChord {
  sym: string;
  root: number;
  quality: Quality;
  intervals: number[];
  /** Slash bass pitch class (null = the root). */
  bassPc: number | null;
}

function parseNote(s: string): { pc: number; rest: string } | null {
  const m = /^([A-G])([b#]?)(.*)$/.exec(s);
  if (!m) return null;
  const pc = m12(LETTER[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0));
  return { pc, rest: m[3] };
}

/** Parse one symbol ('G/B', 'E7(b9)', 'Fmaj7(#11)', 'Dq'). Throws on anything it does not know. */
export function parseChord(sym: string): ParsedChord {
  const [head, slash] = sym.split('/');
  const n = parseNote(head);
  if (!n) throw new Error(`unknown chord root: ${sym}`);
  const quality = BY_SUFFIX.get(n.rest);
  if (!quality) throw new Error(`unknown chord quality: ${sym}`);
  let bassPc: number | null = null;
  if (slash !== undefined) {
    const b = parseNote(slash);
    if (!b || b.rest) throw new Error(`bad slash bass: ${sym}`);
    bassPc = b.pc;
  }
  return { sym, root: n.pc, quality, intervals: [...quality.intervals], bassPc };
}

/** Pitch classes that really sound in this chord (bass included). */
export function chordPcs(root: number, intervals: number[], bassPc: number | null = null): number[] {
  const s = new Set(intervals.map((i) => m12(root + i)));
  if (bassPc !== null) s.add(m12(bassPc));
  return [...s].sort((a, b) => a - b);
}

/** Name a chord again from its numbers (for edited chords). Unknown sets get no name. */
export function nameChord(root: number, intervals: number[], bassPc: number | null): string | null {
  const key = [...new Set(intervals)].sort((a, b) => a - b).join(',');
  const q = NAMED.find((x) => [...x.intervals].sort((a, b) => a - b).join(',') === key);
  if (!q) return null;
  const r = m12(root);
  const base = q.suffix === 'q' ? `${PC_NAME[r]} quartal` : `${PC_NAME[r]}${q.suffix}`;
  return bassPc !== null && m12(bassPc) !== r ? `${base}/${PC_NAME[m12(bassPc)]}` : base;
}

/** The quality whose interval set matches (for colouring an edited chord). */
export function qualityOf(intervals: number[]): Quality | null {
  const key = [...new Set(intervals)].sort((a, b) => a - b).join(',');
  return NAMED.find((x) => [...x.intervals].sort((a, b) => a - b).join(',') === key) ?? null;
}

const swatchDef = (id: string): SwatchDef => SWATCHES.find((s) => s.id === id) ?? SWATCHES[0];

/** Strip swatch for a chord: colour and name of the matching swatch, the chord's own intervals. */
export function snapFor(intervals: number[]): SwatchSnap {
  const q = qualityOf(intervals);
  const d = swatchDef(q?.swatch ?? fallbackSwatch(intervals));
  return { id: d.id, name: d.name, color: d.color, intervals: [...intervals], family: d.family };
}

function fallbackSwatch(intervals: number[]): string {
  const pcs = new Set(intervals.map((i) => i % 12));
  if (pcs.has(1) || pcs.has(6) && pcs.has(7)) return 'shards';
  if (pcs.has(4) && pcs.has(10)) return 'question';
  if (pcs.has(3) && pcs.has(6)) return 'darkdoor';
  if (pcs.has(3)) return pcs.has(10) ? 'letter' : 'rain';
  if (pcs.has(4)) return pcs.has(11) ? 'photo' : 'dawn';
  return 'astral';
}

/** Rough quality facts the alchemy tools reason with. */
export function facts(intervals: number[]) {
  const pcs = new Set(intervals.map((i) => ((i % 12) + 12) % 12));
  const third = pcs.has(4) ? 4 : pcs.has(3) ? 3 : null;
  return {
    third,
    major: third === 4,
    minor: third === 3,
    fifth: pcs.has(7) ? 7 : pcs.has(6) ? 6 : pcs.has(8) ? 8 : null,
    seventh: pcs.has(10) ? 10 : pcs.has(11) ? 11 : null,
    dominant: third === 4 && pcs.has(10),
    halfDim: third === 3 && pcs.has(6) && pcs.has(10),
    sus: !third && (pcs.has(5) || pcs.has(2)),
    ext: intervals.filter((i) => i >= 12),
    quartal: !third && pcs.has(5) && pcs.has(10) && !pcs.has(7),
  };
}
