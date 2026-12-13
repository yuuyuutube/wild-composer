/**
 * Small, explicit harmony vocabulary for the Lite engine (pure).
 *
 * Every chord is written relative to the key (Roman numerals) so the same material works in
 * any key. A chord knows its own tones, the tensions a melody / comping may add, and builds its
 * own chord-scale from the key: an E7 in C brings its G♯ (harmonic-minor colour), a D7 its F♯.
 */

export const PPQ = 960;
export const BEAT = 960;
export const BAR = 3840;
export const S16 = 240;

export const m12 = (v: number): number => ((Math.round(v) % 12) + 12) % 12;

export type Quality =
  | 'maj' | 'min' | '5' | 'sus4' | 'sus2' | 'add9' | 'madd9' | '6' | 'm6' | '69'
  | 'maj7' | 'maj9' | '7' | '9' | '13' | '7sus4' | '7b9' | '7#9' | 'm7' | 'm9' | 'm11' | 'm7b5' | 'dim7' | 'aug' | 'mmaj7';

export interface QualityDef {
  /** Chord tones (semitones over the root, < 12). */
  tones: number[];
  /** Tensions that may colour a voicing or a long melody note (semitones, can be ≥ 12). */
  tensions: number[];
  /** Plain chord symbol suffix (engineering only, export hints). */
  sym: string;
}

export const QUALITIES: Record<Quality, QualityDef> = {
  maj: { tones: [0, 4, 7], tensions: [14], sym: '' },
  min: { tones: [0, 3, 7], tensions: [14, 17], sym: 'm' },
  '5': { tones: [0, 7], tensions: [], sym: '5' },
  sus4: { tones: [0, 5, 7], tensions: [14], sym: 'sus4' },
  sus2: { tones: [0, 2, 7], tensions: [], sym: 'sus2' },
  add9: { tones: [0, 4, 7], tensions: [14], sym: 'add9' },
  madd9: { tones: [0, 3, 7], tensions: [14], sym: 'm(add9)' },
  '6': { tones: [0, 4, 7, 9], tensions: [14], sym: '6' },
  m6: { tones: [0, 3, 7, 9], tensions: [14], sym: 'm6' },
  '69': { tones: [0, 4, 7, 9], tensions: [14], sym: '6/9' },
  maj7: { tones: [0, 4, 7, 11], tensions: [14, 18], sym: 'maj7' },
  maj9: { tones: [0, 4, 7, 11], tensions: [14], sym: 'maj9' },
  '7': { tones: [0, 4, 7, 10], tensions: [14, 21], sym: '7' },
  '9': { tones: [0, 4, 7, 10], tensions: [14, 21], sym: '9' },
  '13': { tones: [0, 4, 7, 10], tensions: [14, 21], sym: '13' },
  '7sus4': { tones: [0, 5, 7, 10], tensions: [14], sym: '7sus4' },
  '7b9': { tones: [0, 4, 7, 10], tensions: [13], sym: '7(b9)' },
  '7#9': { tones: [0, 4, 7, 10], tensions: [15], sym: '7(#9)' },
  m7: { tones: [0, 3, 7, 10], tensions: [14, 17], sym: 'm7' },
  m9: { tones: [0, 3, 7, 10], tensions: [14, 17], sym: 'm9' },
  m11: { tones: [0, 3, 7, 10], tensions: [14, 17], sym: 'm11' },
  m7b5: { tones: [0, 3, 6, 10], tensions: [17], sym: 'm7(b5)' },
  dim7: { tones: [0, 3, 6, 9], tensions: [], sym: 'dim7' },
  aug: { tones: [0, 4, 8], tensions: [], sym: 'aug' },
  mmaj7: { tones: [0, 3, 7, 11], tensions: [14], sym: 'm(maj7)' },
};

/** A chord placed in time, relative to the key. */
export interface Chord {
  /** Ticks from the start of the 4-bar loop. */
  at: number;
  dur: number;
  /** Root, semitones above the key tonic. */
  deg: number;
  q: Quality;
  /** Bass note (semitones above the key tonic) when it is not the root (slash chord). */
  bassDeg?: number;
  /** The Roman numeral it was written as. */
  rn: string;
}

const NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
const MAJOR_STEPS = [0, 2, 4, 5, 7, 9, 11];
export const MAJOR = MAJOR_STEPS;

/**
 * Parse one numeral token: `ii7`, `V7`, `Imaj7`, `bVII`, `iiø7`, `viio7`, `IV/5`(bass = 5th of the KEY? no: of the chord),
 * `I/3` (bass = chord third), `V7b9`, `IVadd9`, `vi9`. Lower case = minor family.
 */
export function parseNumeral(tok: string): Omit<Chord, 'at' | 'dur'> {
  const m = /^(b|#)?(VII|VI|IV|V|III|II|I|vii|vi|iv|v|iii|ii|i)(.*)$/.exec(tok);
  if (!m) throw new Error(`bad numeral ${tok}`);
  const acc = m[1] === 'b' ? -1 : m[1] === '#' ? 1 : 0;
  const upper = m[2] === m[2].toUpperCase();
  const idx = NUMERALS.indexOf(m[2].toUpperCase());
  let rest = m[3];
  let bassSpec: string | null = null;
  const slash = rest.indexOf('/');
  if (slash >= 0) { bassSpec = rest.slice(slash + 1); rest = rest.slice(0, slash); }
  const deg = (MAJOR_STEPS[idx] + acc + 12) % 12;
  const map: Record<string, Quality> = upper
    ? { '': 'maj', '5': '5', sus4: 'sus4', sus2: 'sus2', add9: 'add9', '6': '6', '69': '69', maj7: 'maj7', maj9: 'maj9', '7': '7', '9': '9', '13': '13', '7sus4': '7sus4', '7b9': '7b9', '7#9': '7#9', '+': 'aug' }
    : { '': 'min', '7': 'm7', '9': 'm9', '11': 'm11', '6': 'm6', add9: 'madd9', ø7: 'm7b5', o7: 'dim7', maj7: 'mmaj7', '5': '5' };
  const q = map[rest];
  if (!q) throw new Error(`bad quality ${tok}`);
  let bassDeg: number | undefined;
  if (bassSpec) {
    const tones = QUALITIES[q].tones;
    const which = bassSpec === '3' ? tones[1] : bassSpec === '5' ? tones[2] : bassSpec === '7' ? tones[3] : bassSpec === 'b7' ? 10 : Number.NaN;
    if (Number.isNaN(which) || which === undefined) throw new Error(`bad bass ${tok}`);
    bassDeg = (deg + which) % 12;
  }
  return { deg, q, rn: tok, ...(bassDeg !== undefined ? { bassDeg } : {}) };
}

/**
 * A 4-bar progression from text: bars separated by `|`, chords by spaces, `:beats` for length
 * (default: the bar divided evenly). Example: `ii7 V7 | Imaj7 | vi7 | ii7 V7`.
 */
export function prog(text: string): Chord[] {
  const bars = text.split('|').map((b) => b.trim());
  if (bars.length !== 4) throw new Error(`need 4 bars: ${text}`);
  const out: Chord[] = [];
  bars.forEach((bar, bi) => {
    const toks = bar.split(/\s+/).filter(Boolean);
    const explicit = toks.map((t) => (t.includes(':') ? Number(t.split(':')[1]) : 0));
    const free = toks.length - explicit.filter((x) => x > 0).length;
    const left = 4 - explicit.reduce((a, b) => a + b, 0);
    let at = bi * BAR;
    toks.forEach((t, i) => {
      const beats = explicit[i] || left / free;
      const c = parseNumeral(t.split(':')[0]);
      out.push({ ...c, at, dur: Math.round(beats * BEAT) });
      at += Math.round(beats * BEAT);
    });
    if (at !== (bi + 1) * BAR) throw new Error(`bar ${bi + 1} is not 4 beats: ${text}`);
  });
  return out;
}

export const chordAt = (chords: Chord[], tick: number): Chord => {
  const t = ((tick % (4 * BAR)) + 4 * BAR) % (4 * BAR);
  return chords.find((c) => t >= c.at && t < c.at + c.dur) ?? chords[chords.length - 1];
};

/** Pitch classes (absolute) of a chord's tones in a key. */
export const chordPcs = (c: Chord, key: number): number[] => QUALITIES[c.q].tones.map((i) => m12(key + c.deg + i));
export const tensionPcs = (c: Chord, key: number): number[] => QUALITIES[c.q].tensions.map((i) => m12(key + c.deg + i));
export const bassPc = (c: Chord, key: number): number => m12(key + (c.bassDeg ?? c.deg));

/**
 * The chord-scale: the key's major scale, with every chord tone that is not in it replacing
 * the scale tone a semitone away (E7 in C: G → G♯; D7: F → F♯; bVII: B → B♭; iv: A → A♭).
 */
export function chordScale(c: Chord, key: number): number[] {
  const scale = MAJOR_STEPS.map((s) => m12(key + s));
  for (const pc of chordPcs(c, key)) {
    if (scale.includes(pc)) continue;
    const i = scale.findIndex((s) => m12(s - pc) === 1 || m12(pc - s) === 1);
    if (i >= 0) scale[i] = pc;
  }
  return [...new Set(scale)].sort((a, b) => a - b);
}

/**
 * Avoid tones: scale tones a semitone ABOVE a chord tone (the classic "avoid note": F over C,
 * C over Bm7♭5's B… unless it is a written tension). Never held on a strong beat by a melody.
 */
export function avoidPcs(c: Chord, key: number): number[] {
  const tones = chordPcs(c, key);
  const tens = tensionPcs(c, key);
  return chordScale(c, key).filter((pc) => !tones.includes(pc) && !tens.includes(pc) && tones.some((t) => m12(pc - t) === 1));
}

export const NOTE = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
export const noteName = (p: number): string => `${NOTE[m12(p)]}${Math.floor(Math.round(p) / 12) - 1}`;
export const chordSymbol = (c: Chord, key: number): string => {
  const root = NOTE[m12(key + c.deg)];
  const bass = c.bassDeg !== undefined ? `/${NOTE[m12(key + c.bassDeg)]}` : '';
  return `${root}${QUALITIES[c.q].sym}${bass}`;
};

/** Nearest pitch with pitch class pc to `near` (ties go down). */
export function nearestPc(pc: number, near: number): number {
  const n = Math.round(near);
  const below = n - m12(n - pc);
  const above = below === n ? n : below + 12;
  return n - below <= above - n ? below : above;
}

/** All pitches in [lo, hi] whose pitch class is in pcs. */
export function ladder(pcs: number[], lo: number, hi: number): number[] {
  const out: number[] = [];
  for (let p = lo; p <= hi; p++) if (pcs.includes(m12(p))) out.push(p);
  return out;
}
