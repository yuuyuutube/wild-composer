/** Four small original songs (and one without known chords) that the engine tests write against, so they do not depend on the song library. */
import { describe, expect, it } from 'vitest';
import { BAR, DORIAN, MAJOR, MINOR, progression, type Feel, type Key } from '@kit/theory';
import { grooveHits } from '@kit/ground';
import { line } from '@kit/line';
import type { Ground, Lane, Note } from '@kit/types';
import { harms } from '../src/model/core';

const lane = (notes: Note[]): Lane => ({ id: 'mel', name: '旋律', role: 'melody', inst: null as unknown as Lane['inst'], notes, gain: 1, pan: 0 });
const song = (id: string, bpm: number, feel: Feel, key: Key, chords: string, groove: string, mel: string): Ground => { const cs = progression(chords), len = chords.split('|').length * BAR; return { id, title: id, bpm, len, feel, key, chords: cs, chordsFrom: 'written', drums: grooveHits(groove, len), melody: lane(line(mel, { feel, id: 'm' })), backing: [], bass: null, from: { kind: 'song' } }; };
export const SONGS: Ground[] = [
  // slow, sixteenths, minor ninths, a slash chord on the way
  song('soul', 86, 'straight', { root: 2, scale: DORIAN }, 'Dm9 | G13 | Cmaj9 C/E | Fmaj7 A7b9 | Dm9 | Bbmaj7 | Gm9 A7 | Dm9', 'velvet',
    '-:1 A4:.5 C5:.5 D5:1.5 C5:.5 | B4:2 -:1 A4:.5 B4:.5 | C5:1 E5:1 D5:.5 C5:.5 G4:1 | A4:1.5 G4:.5 A4:1 -:1 | -:1 D5:.5 E5:.5 F5:1.5 E5:.5 | D5:2 -:2 | D5:1 C5:.5 A#4:.5 A4:1 C#5:1 | D5:2.5 -:1.5'),
  // swing in G minor: ii–V pairs, half-diminished
  song('swing', 138, 'swing', { root: 7, scale: MINOR }, 'Cm7 F7 | Bbmaj7 | Ebmaj7 | Am7b5 D7b9 | Gm6 | Cm7 | Am7b5 D7b9 | Gm6', 'jazz',
    '-:.5 G4:.5 Bb4:.5 C5:.5 A4:1 Eb5:1 | D5:2.5 -:1.5 | -:.5 G4:.5 Bb4:.5 D5:.5 C5:1 Bb4:1 | A4:1 C5:.5 Eb5:.5 D5:.5 C5:.5 F#4:1 | G4:3 -:1 | -:1 Eb5:.5 D5:.5 C5:1 G4:1 | A4:1.5 C5:.5 Bb4:.5 A4:.5 F#4:1 | G4:2 -:2'),
  // bright pop with inversions and a suspension
  song('pop', 104, 'straight', { root: 0, scale: MAJOR }, 'C | G/B | Am7 | F | C/E | F G | Csus4 | C', 'dream',
    'E4:1 G4:1 C5:1.5 B4:.5 | B4:1 D5:1 G4:2 | A4:1 C5:1 E5:1.5 D5:.5 | C5:2 -:2 | E5:1 D5:.5 C5:.5 G4:2 | A4:1 C5:1 B4:1 D5:1 | C5:2 F4:1 G4:1 | E4:3 -:1'),
  // funk: two chords in every bar
  song('funk', 104, 'straight', { root: 9, scale: DORIAN }, 'Am7 D9 | Am7 D9 | Fmaj7 E7 | Am7 | Am7 D9 | Am7 D9 | Bm7b5 E7b9 | Am7', 'funk',
    'E5:.5 E5:.25 D5:.25 C5:.5 A4:.5 -:2 | E5:.5 E5:.25 D5:.25 C5:.5 D5:.5 F#5:1 -:1 | E5:1 C5:.5 A4:.5 B4:1 G#4:1 | A4:1 -:3 | -:2 A4:.5 C5:.5 D5:.5 F#5:.5 | E5:1.5 C5:.5 D5:1 -:1 | D5:1 F5:.5 D5:.5 E5:1 G#4:1 | A4:2 -:2'),
];
export const UNKNOWN: Ground = { ...SONGS[0], id: 'unknown', chords: [], chordsFrom: 'none', key: { root: 9, scale: MINOR }, melody: null };
describe('the test songs', () => { it('cover their whole length with chords', () => { for (const g of SONGS) { expect(g.chords.at(-1)!.start + g.chords.at(-1)!.dur).toBe(g.len); expect(harms(g).at(-1)!.end).toBe(g.len); expect(g.drums.length).toBeGreaterThan(10); } expect(harms(UNKNOWN)).toHaveLength(1); }); });
