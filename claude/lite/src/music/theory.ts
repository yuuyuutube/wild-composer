/** Chord symbols, the scale each chord asks for, and the swing clock. Pure. */
export const BEAT = 960;
export const BAR = 3840;
export type Feel = 'straight' | 'swing';
export const mod = (n: number, m = 12) => ((n % m) + m) % m;

const PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
export const noteName = (p: number) => `${NAMES[mod(p)]}${Math.floor(p / 12) - 1}`;

/** Semitones above the root. Values ≥ 12 are colours that stay on top. */
const QUALITY: Record<string, number[]> = {
  '': [0, 4, 7], '5': [0, 7], m: [0, 3, 7], '6': [0, 4, 7, 9], m6: [0, 3, 7, 9], '69': [0, 4, 7, 9, 14],
  '7': [0, 4, 7, 10], '9': [0, 4, 7, 10, 14], '13': [0, 4, 10, 14, 21], '7b9': [0, 4, 7, 10, 13],
  maj7: [0, 4, 7, 11], maj9: [0, 4, 7, 11, 14], add9: [0, 4, 7, 14], m7: [0, 3, 7, 10], m9: [0, 3, 7, 10, 14], m11: [0, 3, 10, 14, 17],
  m7b5: [0, 3, 6, 10], dim7: [0, 3, 6, 9], sus4: [0, 5, 7], sus2: [0, 2, 7], '9sus4': [0, 5, 7, 10, 14],
};

export interface Chord { sym: string; root: number; bass: number; ints: number[]; start: number; dur: number }

export function chord(sym: string, start = 0, dur = BAR, shift = 0): Chord {
  const m = /^([A-G])([#b]?)([^/]*)(?:\/([A-G])([#b]?))?$/.exec(sym);
  if (!m || !(m[3] in QUALITY)) throw new Error(`unknown chord ${sym}`);
  const pc = (l: string, a: string) => mod(PC[l] + (a === '#' ? 1 : a === 'b' ? -1 : 0) + shift);
  const root = pc(m[1], m[2]);
  return { sym: shift ? `${NAMES[root]}${m[3]}${m[4] ? `/${NAMES[pc(m[4], m[5])]}` : ''}` : sym, root, bass: m[4] ? pc(m[4], m[5]) : root, ints: QUALITY[m[3]], start, dur };
}

/** "Dm9 | G13 | Cmaj9 A7b9 | …": bars split evenly between their chords. */
export function progression(text: string, shift = 0): Chord[] {
  return text.split('|').flatMap((bar, i) => {
    const s = bar.trim().split(/\s+/);
    return s.map((x, k) => chord(x, i * BAR + (k * BAR) / s.length, BAR / s.length, shift));
  });
}

export const chordAt = (cs: Chord[], t: number) => cs.find((c) => t >= c.start && t < c.start + c.dur) ?? cs[cs.length - 1];
export const nextChord = (cs: Chord[], c: Chord) => cs[(cs.indexOf(c) + 1) % cs.length];
export const tones = (c: Chord) => c.ints.map((i) => mod(c.root + i));
/** Tones that sound settled: root, third, fifth, sixth/seventh (colours on top are allowed but not "home"). */
export const core = (c: Chord) => c.ints.filter((i) => i < 12).map((i) => mod(c.root + i));

export interface Key { root: number; scale: number[] }
export const MAJOR = [0, 2, 4, 5, 7, 9, 11], MINOR = [0, 2, 3, 5, 7, 8, 10], DORIAN = [0, 2, 3, 5, 7, 9, 10], MIXO = [0, 2, 4, 5, 7, 9, 10];

/**
 * The scale to pass through over this chord: the key, bent by the chord. A raised tone (a leading tone,
 * a ♯11) replaces the note below it, a lowered one (♭7, ♭9, ♭3) replaces the note above it, so E7 in A minor
 * sings G♯ and never G against it.
 */
export function scaleOver(k: Key, c: Chord): number[] {
  const s = new Set(k.scale.map((i) => mod(k.root + i)));
  const t = tones(c);
  for (const i of c.ints) {
    const pc = mod(c.root + i);
    if (s.has(pc)) continue;
    const gone = mod(pc + ([4, 11, 9].includes(mod(i)) ? -1 : 1));
    if (!t.includes(gone)) s.delete(gone);
    s.add(pc);
  }
  return [...s].sort((a, b) => a - b);
}

/** A scale tone one semitone above a chord tone: fine in passing, sour when held. */
export function sour(c: Chord, pc: number): boolean {
  const t = tones(c);
  return !t.includes(pc) && t.some((x) => mod(pc - x) === 1);
}

/** Long–short eighths at 2 : 1 (Jazz in America's definition). One clock for every part, so nothing flams. */
const LONG = 2 / 3;
export function swing(t: number, feel: Feel): number {
  if (feel === 'straight') return Math.round(t);
  const b = Math.floor(t / BEAT), f = t / BEAT - b;
  return Math.round((b + (f <= 0.5 ? f * 2 * LONG : LONG + (f - 0.5) * 2 * (1 - LONG))) * BEAT);
}
