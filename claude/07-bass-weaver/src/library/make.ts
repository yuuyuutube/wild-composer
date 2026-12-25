/** Shared shorthand for the hand-written cells. */
import type { Cell } from '../model/types';
export const LICENSE = 'original (this project)';
/** Fills in what every figure shares. `near` and `range` are chosen so the root can land six semitones either side without folding the shape (checked in tests/library.test.ts). */
export const cell = (c: Omit<Cell, 'license' | 'feel'> & { feel?: Cell['feel'] }): Cell => ({ feel: 'straight', ...c, license: LICENSE });
