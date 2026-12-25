/** Small words for writing pieces down, so the music stays readable in the source. */
import { DORIAN, MAJOR, MINOR, MIXO, pitchOfName, mod } from '@kit/theory';
import type { Key } from '@kit/theory';
import type { As, Link, Piece } from './check';

const at = (r: string, scale: number[]): Key => ({ root: mod(pitchOfName(`${r}4`)), scale });
export const major = (r: string) => at(r, MAJOR), minor = (r: string) => at(r, MINOR), dorian = (r: string) => at(r, DORIAN), mixo = (r: string) => at(r, MIXO);
export const v = (id: string, name: string, role: Piece['voices'][number]['role'], sound: string, bars: string[], gain = 1): Piece['voices'][number] => ({ id, name, role, sound, text: bars.join(' | '), gain });
const place = (s: string) => { const m = /^(\w+)@([\d.]+)\+([\d.]+)$/.exec(s); if (!m) throw new Error(`not a place: ${s}`); return { voice: m[1], at: Number(m[2]), len: Number(m[3]) }; };
/** link('same', 'ask@0+4', 'back@4+4', …): voice @ beat from the start + length in beats. */
export const link = (as: As, from: string, to: string, how: string): Link => ({ as, from: place(from), to: place(to), how });
export const piece = (x: Omit<Piece, 'license' | 'chords'> & { chords: string }): Piece => ({ ...x, license: 'original (this project)' });
