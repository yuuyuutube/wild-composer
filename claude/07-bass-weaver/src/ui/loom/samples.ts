/** Five very different bass lines, written here to look at and test the loom with. Not part of the library. */
import { grooveHits, note } from '@kit/ground';
import { line } from '@kit/line';
import { BAR, DORIAN, MAJOR, MINOR, progression, type Feel } from '@kit/theory';
import type { Ground, Lane, Note } from '@kit/types';

interface Src { id: string; bpm: number; feel?: Feel; root: number; scale: number[]; chords: string; groove: string; bass: string; song?: string }
const SRC: Src[] = [
  { id: 'funk', bpm: 102, root: 4, scale: DORIAN, chords: 'Em7 | Em7 | A7 | B7', groove: 'funk',
    bass: 'E2:.75@88!slap E2:.25@40!ghost -:.25 D3:.25@70 E3:.5@84!accent -:.25 B2:.25@62 D3:.25@45!ghost D3:.5@72 B2:.25@60 G2:.25@66 A2:.25@68 | E2:.75@86!slap E2:.25@38!ghost G2:.5@74!staccato -:.5 A2:.25@70 Bb2:.25@58 B2:.5@80 -:.5 D3:.25@42!ghost B2:.25@62 | A2:.75@86!slap A2:.25@40!ghost -:.25 G2:.25@66 A2:.5@78!accent -:.5 C#3:.25@66 A2:.25@40!ghost E3:.5@78 C#3:.25@60 D3:.25@64 | B2:.5@84!slap D#3:.25@66 F#3:.25@70 A3:.5@82!fall -:.75 B2:.25@40!ghost A2:.25@60 F#2:.25@66 F#2:.5@74!staccato D#2:.5@80',
    song: 'B4:1 D5:.5 E5:1.5 -:1 | -:1 G5:.5 F#5:.5 E5:1 D5:1 | C#5:1.5 E5:.5 A4:2 | -:1 F#5:.5 E5:.5 D#5:1.5 -:.5' },
  { id: 'walk', bpm: 138, feel: 'swing', root: 0, scale: MAJOR, chords: 'Dm7 | G7 | Cmaj7 | A7 | Dm7 | G7 | C6 | C6', groove: 'jazz',
    bass: 'D2:1@74 F2:1@68 A2:1@74 Ab2:1@66 | G2:1@76 A2:1@66 B2:1@72 D3:1@70 | C3:1@76 B2:1@66 G2:1@72 G#2:1@66 | A2:1@78 C#3:1@70 E3:1@74 Eb3:1@66 | D3:1@78 C3:1@66 A2:1@72 F2:1@68 | G2:1@74 F2:1@66 D2:1@72 Db2:1@68 | C2:1@80 E2:1@70 G2:1@74 A2:.5@66 E2:.5@50!ghost | G2:1@72 E2:1@66 C2:2@78',
    song: '-:1 F5:.5 E5:.5 D5:1 A4:1 | B4:1.5 D5:.5 F5:2 | E5:1 D5:.5 B4:.5 G4:2 | -:2 C#5:1 E5:1 | F5:2 E5:.5 D5:.5 C5:1 | B4:1 A4:.5 B4:.5 D5:2 | E5:3 -:1 | -:4' },
  { id: 'pedal', bpm: 72, root: 0, scale: MAJOR, chords: 'Cadd9 | Fmaj7/C | G/C | Cadd9 | Am7 | Fmaj7 | Gsus4 G | Cadd9', groove: 'floating',
    bass: 'C2:4@60~ | C2:4 | C2:3@62 D2:1@52!legato | C2:4@64 | A1:3@66 G1:1@54!legato | F1:4@70 | G1:2@66 B1:2@60 | C2:4@72*',
    song: 'E5:2 D5:1 C5:1 | A4:3 -:1 | B4:2 D5:2 | C5:3 -:1 | E5:2 G5:1 E5:1 | C5:2 A4:2 | D5:3 B4:1 | C5:4' },
  { id: 'reggae', bpm: 76, root: 9, scale: MINOR, chords: 'Am | Dm | G | C E7', groove: 'lazy',
    bass: 'A1:.75@88 -:.25 C2:.5@74 E2:.5@80 -:2 | D2:.75@86 -:.25 F2:.5@72 A2:.5@78 -:1 A2:.5@62!staccato F2:.5@66!staccato | G1:1@88 -:1 B1:.5@72 D2:.5@78 -:1 | C2:.75@84 -:.25 G1:.5@72 -:.5 E2:.5@76 D2:.5@66 B1:.5@70 G#1:.5@74' },
  { id: 'sing', bpm: 96, root: 0, scale: MAJOR, chords: 'Fmaj7 | G7 | Em7 | Am7 | Dm7 | G9sus4 G7 | Cmaj7 | C/E', groove: 'velvet',
    bass: 'F2:1.5@82 C3:.5@70!slide A2:1@74 G2:.5@62 A2:.5@66 | G2:1.5@80 D3:.5@70!slide B2:1@74!legato A2:.5@62!legato F2:.5@64 | E2:1@78 B2:.5@66 D3:1@76!legato B2:.5@64!legato G2:.5@62 G#2:.5@66 | A2:1.5@82 E3:.5@72!slide C3:1@76 B2:.5@62 G2:.5@64 | F2:1@80 A2:.5@66 D3:1.5@80 C3:.5@66 A2:.5@62 | G2:1@78 -:.5 D3:.5@66 F3:1@82!slide D3:.5@66 B2:.5@64 | C3:2@84* B2:.5@62 G2:.5@60 E2:1@70 | E2:2.5@76!fall -:.5 G2:.5@66 A2:.5@72',
    song: 'A4:1 C5:1 E5:1.5 D5:.5 | B4:2 -:1 D5:1 | G5:1.5 F#5:.5 E5:1 D5:1 | C5:3 -:1 | F5:1 E5:.5 D5:.5 A4:2 | C5:1 D5:1 F5:1 D5:1 | E5:3 -:1 | -:4' },
];
const lane = (id: string, role: Lane['role'], notes: Note[]): Lane => ({ id, name: id, role, inst: {} as Lane['inst'], notes, gain: 1, pan: 0 });
export const samples: Array<{ id: string; ground: Ground; line: Note[] }> = SRC.map((s) => {
  const chords = progression(s.chords), len = chords.length ? s.chords.split('|').length * BAR : BAR;
  const pad = lane('pad', 'pad', chords.flatMap((c) => c.ints.slice(0, 4).map((i, k) => note(c.start, c.dur * 0.97, 48 + ((c.root + i) % 12) + (i >= 12 ? 12 : 0), 0.5, { id: `p${c.start}-${k}` }))));
  return { id: s.id, line: line(s.bass, { feel: s.feel }), ground: { id: s.id, title: s.id, bpm: s.bpm, len, feel: s.feel ?? 'straight', key: { root: s.root, scale: s.scale }, chords, chordsFrom: 'written', drums: grooveHits(s.groove, len), melody: s.song ? lane('song', 'melody', line(s.song, { feel: s.feel, id: 'm' })) : null, backing: [pad], bass: null, from: { kind: 'none' } } };
});
