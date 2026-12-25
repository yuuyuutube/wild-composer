/** Chords, keys and note names shared by 06–08. The chord spelling and "scale over a chord" rules are CLAUDE LITE's (read-only). Pure. */
import { BAR, BEAT, chord, chordAt, core, DORIAN, MAJOR, MINOR, MIXO, mod, NAMES, nextChord, noteName, progression, scaleOver, sour, swing, tones, type Chord, type Feel, type Key } from '@lite/music/theory';
export { BAR, BEAT, chord, chordAt, core, DORIAN, MAJOR, MINOR, MIXO, mod, NAMES, nextChord, noteName, progression, scaleOver, sour, swing, tones };
export type { Chord, Feel, Key };

/** "D♭4", "F#3", "Bb2" → MIDI pitch. */
export function pitchOfName(n: string): number {
  const m = /^([A-G])([#b♯♭]?)(-?\d)$/.exec(n);
  if (!m) throw new Error(`not a note name: ${n}`);
  return { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1] as 'C']! + (/[#♯]/.test(m[2]) ? 1 : m[2] ? -1 : 0) + 12 * (Number(m[3]) + 1);
}
/** Is this pitch class in the chord? Colours (9, 11, 13) count only when the chord names them. */
export const inChord = (c: Chord, p: number) => tones(c).includes(mod(Math.round(p)));
export const inScale = (k: Key, c: Chord | null, p: number) => (c ? scaleOver(k, c) : k.scale.map((i) => mod(k.root + i))).includes(mod(Math.round(p)));
/** What a pitch is to a chord: "1", "♭3", "5"… (for reading and for the interval view of an editor). */
const DEG = ['1', '♭2', '2', '♭3', '3', '4', '♭5', '5', '♭6', '6', '♭7', '7'];
export const degreeOf = (c: Chord, p: number) => DEG[mod(Math.round(p) - c.root)];
/** The nearest pitch to `p` whose class is allowed. Ties go down unless `up`. */
export function nearestOf(p: number, pcs: number[], up = false): number {
  const r = Math.round(p);
  for (let k = 0; k < 12; k++) for (const d of up ? [k, -k] : [-k, k]) if (pcs.includes(mod(r + d))) return r + d;
  return r;
}
/** Metric weight of a tick in 4/4: 3 = downbeat, 2 = beat three, 1 = other beats, 0 = off the beat. */
export const weight = (t: number) => { const b = mod(Math.round(t), BAR); return b < 30 || b > BAR - 30 ? 3 : Math.abs(b - 2 * BEAT) < 30 ? 2 : Math.min(mod(b, BEAT), BEAT - mod(b, BEAT)) < 30 ? 1 : 0; };
