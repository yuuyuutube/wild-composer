/** Note names in the spelling of the song: G♯ in A major, D♭ in A♭ major. The engine speaks with one fixed table; this puts its words into the key. */
import { MAJOR, mod, noteName, type Key } from '@kit/theory';

const FIFTHS = [0, -5, 2, -3, 4, -1, 6, 1, -4, 3, -2, 5];
/** Sharps (plus) or flats (minus) at the clef of the major scale that fits this key best. */
export function clef(k: Key): number {
  const has = new Set(k.scale.map((x) => mod(k.root + x))), fit = (r: number) => MAJOR.filter((x) => has.has(mod(r + x))).length * 100 - Math.abs(FIFTHS[r]);
  return FIFTHS[[...FIFTHS.keys()].reduce((a, b) => (fit(b) > fit(a) ? b : a))];
}
/** Notes just outside the scale lean the same way: the third of F♯7 is A♯, not B♭. */
export function inKey(text: string, k: Key): string {
  const n = clef(k), to: Record<string, string> = { ...(n >= 1 ? { 'A♭': 'G♯', 'E♭': 'D♯' } : {}), ...(n >= 2 ? { 'B♭': 'A♯' } : {}), ...(n <= -4 ? { 'C♯': 'D♭' } : {}), ...(n <= -5 ? { 'F♯': 'G♭' } : {}) };
  // D up to G♯ is a raised fourth; only when it is written A♭ is it a lowered fifth
  return text.replace(/([A-G]♭) 是減五度/g, (x, n: string) => (to[n] ? `${to[n]} 是增四度` : x)).replace(/[A-G][♭♯]/g, (x) => to[x] ?? x);
}
export const nameIn = (p: number, k: Key) => inKey(noteName(Math.round(p)), k);
/** The degree that goes with that spelling. */
export const degreeIn = (name: string, p: number, k: Key) => (name === '♭5' && /♯/.test(nameIn(p, k)) && /♭/.test(noteName(Math.round(p))) ? '♯4' : name);
export const spoken = <T extends { name: string; why: string }>(xs: T[], k: Key): T[] => xs.map((x) => ({ ...x, name: inKey(x.name, k), why: inKey(x.why, k) }));
