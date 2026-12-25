/**
 * Twelve original eight-bar pieces, written by hand: tune, bass, chord voicings and how they are struck. Data only.
 * Tunes and basses use the notation of kit/line.ts. Voicings: one stack per chord ("," inside a bar, "|" between bars).
 */
import type { SoundId } from '@sound/library/ids';
import type { SongDef } from '../ground';
import { DORIAN, MAJOR, MINOR, MIXO } from '../theory';

export interface Song extends SongDef { about: string; melodySound: SoundId; backSound: SoundId; bassSound: SoundId }
/**
 * One accompanying player. `hit` strikes the stack, `pick` plays its voices one by one (0 = lowest); a bar's characters
 * share it evenly (8 = eighths, 12 = triplets, 16 = sixteenths), bars repeat. "." silence, "-" keep ringing.
 * hit: 1–9 = loudness, a–i = the same but already the next chord (an anticipation).
 */
export interface Comp { name: string; sound?: SoundId; gain: number; pan?: number; role?: 'harmony' | 'pad' | 'rhythm'; hit?: string; pick?: string; vel?: number; /** Only the highest n voices. */ top?: number; /** Ticks between the strings of a strum. */ strum?: number; /** Longest note in beats. */ short?: number }
export interface Score {
  song: Song; tune: string; bass: string; voicing: string; comps: Comp[];
  gain: { melody: number; bass: number }; drums: number;
  /** Notes are written on the triplet grid already (line() must not swing them again). */
  triplets?: boolean;
  /** How late the groove plays every second sixteenth (its own swing), so the players land with the hats. */
  lilt?: number;
}
const LYDIAN = [0, 2, 4, 6, 7, 9, 11];

export const SCORES: Score[] = [
  {
    song: { id: 'song-overpass', title: '十一點的高架橋', style: '城市流行', bpm: 108, feel: 'straight', key: { root: 9, scale: MAJOR }, chords: 'Dmaj9 | C#m7 F#7 | Bm9 | E9sus4 E13 | Dmaj9 | C#m7 F#7b9 | Bm9 E13 | A69', groove: { preset: 'l1-city-lights' }, about: '句子從空拍後面起跑，長音落在拍子之間。', melodySound: 'snd-square-lead', backSound: 'snd-fm-ep', bassSound: 'snd-finger-bass' },
    tune: `-:.5@68 A4:.5 C#5:.5@74 E5:1.5@80 D5:.5@72 C#5:.5@68 | B4:1@74 -:.5 G#4:.5@66 A#4:1@76 C#5:1@70 | -:.5 D5:.5@70 C#5:.5 F#5:1.5@84 E5:.5@74 D5:.5@70 | E5:.5@78 D5:.5@70 -:.5 B4:.5@68 G#4:1@74 -:.5 C#5:.25@66 E5:.25@72
      | F#5:.75@84 E5:.75@76 C#5:.5@72 A4:1@74 -:.5 C#5:.5@68 | E5:.75@80 D5:.25@68 C#5:.5@72 B4:.5@68 A#4:.5@74 C#5:.5@74 E5:.5@80 G5:.5@84 | F#5:1@86 -:.5 A5:.5@88 G#5:1@84 F#5:.5@76 E5:.5@72 | C#5:1.5@76 B4:.5@68 A4:1@74 -:1`,
    bass: `D2:1@78 -:.5 D3:.5@66 -:.5 D2:.5@76 E2:.5@66 D2:.5@64 | C#2:1@78 -:.5 C#2:.5@68 F#2:1@76 C#2:.5@66 A#1:.5@68 | B1:1@78 -:.5 B2:.5@66 -:.5 B1:.5@76 C#2:.5@66 D2:.5@68 | E2:1@78 -:.5 E2:.5@68 E2:1@76 F#2:.5@66 E2:.5@64
      | D2:1@78 -:.5 D3:.5@66 -:.5 D2:.5@76 A1:.5@66 B1:.5@68 | C#2:1@78 -:.5 G#1:.5@66 F#1:1@78 A#1:.5@68 C#2:.5@68 | B1:1@78 -:.5 F#2:.5@66 E2:1@78 B1:.5@66 G#1:.5@66 | A1:1@80 -:.5 A2:.5@66 -:.5 E2:.5@70 C#2:1@66`,
    voicing: 'F#3 A3 C#4 E4 | E3 G#3 B3 E4 , E3 A#3 C#4 F#4 | D3 A3 C#4 F#4 | D3 A3 B3 F#4 , D3 G#3 C#4 F#4 | F#3 A3 C#4 E4 | E3 G#3 B3 E4 , E3 A#3 C#4 G4 | D3 A3 C#4 F#4 , D3 G#3 C#4 F#4 | C#3 F#3 B3 E4',
    comps: [
      { name: '電鋼琴', gain: 0.28, pan: -0.15, hit: '7-.6-.5- | 7-..6-.5 | 7-.6-.5- | 7-..6-.. | 7-.6-.5- | 7-..6-.5 | 7-..6-.5 | 7-.6--..' },
      { name: '悶音吉他', sound: 'snd-muted-gtr', gain: 0.34, pan: 0.4, role: 'rhythm', vel: 0.5, short: 0.2, pick: '..3...2...3..2.. | ..3...2...3...2.' },
    ],
    gain: { melody: 0.84, bass: 0.66 }, drums: 0.68,
  },
  {
    song: { id: 'song-balcony', title: '陽台曬到一半', style: '巴薩諾瓦', bpm: 124, feel: 'straight', key: { root: 5, scale: MAJOR }, chords: 'Fmaj9 | F#dim7 | Gm9 | C13 | Am7 | Abdim7 | Gm9 C13 | F69', groove: { preset: 'l1-bossa-night' }, about: '同一個句型往下挪三次，低音一路半音往上接。', melodySound: 'snd-flute', backSound: 'snd-nylon', bassSound: 'snd-upright' },
    tune: `E5:1.5@76 C5:.5@66 -:.5 G4:.5@62 A4:1@70 | Eb5:1.5@76 C5:.5@66 -:.5 F#4:.5@62 A4:1@70 | D5:1.5@74 Bb4:.5@66 -:.5 F4:.5@62 G4:.5@66 Bb4:.5@68 | A4:1@72 Bb4:.5@66 A4:.5@64 E4:1.5@68 -:.5
      | -:.5 E4:.5@62 G4:.5@66 C5:.5@70 E5:1.5@80 D5:.5@72 | F5:1.5@82 D5:.5@72 -:.5 B4:.5@66 D5:1@72 | -:.5 D5:.5@70 F5:.5@76 A5:1@86 G5:.5@76 E5:.5@74 D5:.5@68 | C5:1.5@74 G4:.5@64 A4:1.5@70 -:.5`,
    bass: `F2:1.5@76 C3:.5@60 C3:1.5@70 F2:.5@60 | F#2:1.5@76 C3:.5@60 C3:1.5@70 F#2:.5@62 | G2:1.5@76 D2:.5@60 D2:1.5@70 G2:.5@60 | C2:1.5@76 G2:.5@60 G2:1@70 C2:.5@62 Bb1:.5@62
      | A1:1.5@76 E2:.5@60 E2:1.5@70 A1:.5@62 | Ab1:1.5@76 D2:.5@60 D2:1.5@70 Ab1:.5@62 | G1:1.5@76 D2:.5@60 C2:1.5@74 E2:.5@62 | F2:1.5@76 C2:.5@60 F1:1.5@72 C2:.5@60`,
    voicing: 'E3 G3 A3 C4 | Eb3 F#3 A3 C4 | F3 A3 Bb3 D4 | E3 A3 Bb3 D4 | E3 G3 A3 C4 | D3 F3 Ab3 B3 | D3 F3 A3 Bb3 , Bb2 E3 A3 D4 | A2 D3 G3 C4',
    comps: [{ name: '尼龍弦', gain: 0.28, pan: -0.2, strum: 14, hit: '7-6..5-. | 6..6-.5b | 7-6..5-. | 6..6-.5b | 7-6..5-. | 6..6-.5b | 7-6.7-5. | 6..6--..' }],
    gain: { melody: 0.96, bass: 0.64 }, drums: 0.82,
  },
  {
    song: { id: 'song-second-cup', title: '第二杯沒加糖', style: '慵懶節拍', bpm: 82, feel: 'straight', key: { root: 5, scale: MINOR }, chords: 'Dbmaj9 | C7b9 | Fm9 | Ebm9 Ab13 | Bbm9 | Eb13 | Abmaj9 C7b9 | Fm9', groove: { preset: 'velvet' }, about: '每句先停半拍才開口，中間借道明亮的大調再回來。', melodySound: 'snd-felt-piano', backSound: 'snd-tine-ep', bassSound: 'snd-muted-bass' }, lilt: 0.16,
    tune: `-:.5@66 C5:.25 Eb5:.75@76 C5:.5@68 Ab4:1@70 -:1 | -:.5 Bb4:.25@64 Db5:.75@76 Bb4:.5@68 G4:.5@66 E4:.5@68 -:1 | -:.5 Ab4:.25@64 C5:.75@72 Eb5:.5@74 G5:1.5@84 -:.5 | Gb5:.5@78 F5:.25@72 Db5:.75@72 Bb4:.5@66 C5:1@74 -:1
      | F5:1.5@80 Eb5:.25@70 Db5:.25@68 C5:1.5@74 -:.5 | Eb5:1.5@78 Db5:.25@68 C5:.25@66 G4:1.5@70 -:.5 | -:.5 C5:.25@66 Eb5:.75@76 Ab5:.5@86 G5:.5@82 E5:.5@76 Db5:.5@72 Bb4:.5@68 | Ab4:.75@72 G4:.25@62 F4:1.5@70 -:1.5`,
    bass: `Db2:1.5@76 -:.25 Ab1:.25@58 Db2:.5@72 -:.5 Eb2:.5@62 Db2:.5@62 | C2:1.5@76 -:.25 G1:.25@58 C2:.5@72 -:.5 E2:.5@64 G2:.5@62 | F2:1.5@76 -:.25 C2:.25@58 F2:.5@72 -:.5 C2:.5@62 D2:.5@62 | Eb2:1.5@76 -:.25 Bb1:.25@58 Ab1:1@74 -:.5 C2:.5@64
      | Bb1:1.5@76 -:.25 F2:.25@58 Bb1:1@72 -:.5 D2:.5@62 | Eb2:1.5@76 -:.25 Bb1:.25@58 Eb2:1@72 -:.5 G1:.5@64 | Ab1:1.5@76 Eb2:.5@62 C2:1.5@74 E2:.5@64 | F2:1.5@76 -:.25 C2:.25@58 F1:1@74 -:.5 C2:.5@60`,
    voicing: 'F3 Ab3 C4 Eb4 | E3 G3 Bb3 Db4 | Eb3 G3 Ab3 C4 | Db3 F3 Gb3 Bb3 , C3 F3 Gb3 Bb3 | Db3 F3 Ab3 C4 | Db3 F3 G3 C4 | C3 G3 Bb3 Eb4 , Db3 G3 Bb3 E4 | C3 G3 Ab3 Eb4',
    comps: [{ name: '電鋼琴', gain: 0.37, pan: -0.1, strum: 10, hit: '7------.....5--. | 6-----..5---....' }],
    gain: { melody: 0.91, bass: 0.76 }, drums: 0.81,
  },
  {
    song: { id: 'song-one-lamp', title: '燈留一盞', style: '搖籃曲', bpm: 76, feel: 'straight', key: { root: 7, scale: MAJOR }, chords: 'G D/F# | Em7 | C G/B | Am7 D7 | G D/F# | Em7 C | G/D D7 | G', groove: { preset: 'l1-lullaby-tick' }, about: '像哼給人聽的調子，低音一階一階往下走。', melodySound: 'snd-kalimba', backSound: 'snd-felt-piano', bassSound: 'snd-upright' },
    tune: `D5:1@72 B4:.5@64 C5:.5@64 A4:1.5@70 -:.5 | B4:1@70 G4:.5@62 A4:.5@62 E4:1.5@68 -:.5 | E4:.5@62 G4:.5@66 C5:1@74 B4:1@70 D5:1@74 | C5:1@72 B4:.5@64 A4:.5@62 F#4:1.5@68 -:.5
      | D5:1@74 B4:.5@66 C5:.5@66 A4:1@70 D5:1@76 | G5:1.5@84 F#5:.5@74 E5:1@76 C5:1@70 | B4:1@72 D5:1@74 C5:.5@68 B4:.5@64 A4:1@66 | G4:2.5@68 -:1.5`,
    bass: 'G2:2@68 F#2:2@64 | E2:3@68 D2:1@58 | C2:2@66 B1:2@64 | A1:2@66 D2:2@64 | G2:2@68 F#2:2@64 | E2:2@68 C2:2@66 | D2:2@68 D2:1@60 F#1:1@60 | G1:3@68 -:1',
    voicing: 'G3 B3 D4 , F#3 A3 D4 | E3 G3 B3 D4 | E3 G3 C4 , D3 G3 B3 | E3 G3 A3 C4 , F#3 A3 C4 D4 | G3 B3 D4 , F#3 A3 D4 | E3 G3 B3 D4 , E3 G3 C4 | D3 G3 B3 , F#3 A3 C4 | G3 B3 D4',
    comps: [{ name: '毛氈鋼琴', gain: 0.59, pan: -0.1, vel: 0.52, pick: '02120212 | 02131213 | 02120212 | 02130213 | 02120212 | 02130212 | 02120212 | 0212----' }],
    gain: { melody: 0.94, bass: 0.81 }, drums: 1,
  },
  {
    song: { id: 'song-stairs', title: '樓梯跑上跑下', style: '放克', bpm: 102, feel: 'straight', key: { root: 4, scale: DORIAN }, chords: 'Em9 | A13 | Em9 | A13 | Gmaj7 | F#m7 | Em9 A13 | Em9', groove: { preset: 'funk' }, about: '短句丟出去就停，空格和音一樣重要。', melodySound: 'snd-drawbar', backSound: 'snd-clean-gtr', bassSound: 'snd-slap-bass' },
    tune: `E5:.25@82!staccato -:.5 D5:.25@70 E5:.5@82 -:.5 B4:.5@74 D5:.25@72 B4:.25@66 G4:.5@72!staccato -:.5 | A4:.5@76!staccato B4:.25@68 C#5:.75@82 -:.5 B4:.25@70 A4:.25@66 F#4:.5@74!staccato -:1 | E5:.25@82!staccato -:.5 D5:.25@70 E5:.5@82 -:.5 F#5:.5@82 E5:.25@74 D5:.25@70 B4:.5@74!staccato -:.5 | A4:.25@70 B4:.25@70 C#5:.25@74 E5:.75@84 -:.5 C#5:.5@74 B4:.5@72!staccato -:1
      | F#5:1.5@84 G5:.25@76 F#5:.25@72 D5:1@76 -:1 | E5:1.5@82 F#5:.25@74 E5:.25@70 C#5:1@76 -:.5 C#5:.25@68 D5:.25@70 | E5:.25@76 F#5:.25@78 G5:.5@82 B5:1@92!accent A5:.5@82 G5:.25@74 F#5:.25@72 E5:.5@76 C#5:.5@72 | E5:.25@82!staccato -:.5 D5:.25@70 B4:.5@74 -:.25 D5:.25@72 E5:1@84 -:1`,
    bass: `E2:.5@82 -:.25 E2:.25@60!ghost -:.5 B1:.25@68 D2:.25@70 E2:.5@80 -:.25 E2:.25@60!ghost -:.5 G2:.25@70 G#2:.25@70 | A2:.5@82 -:.25 A2:.25@60!ghost -:.5 E2:.25@68 G2:.25@70 A2:.5@80 -:.25 A2:.25@60!ghost -:.5 G2:.25@70 F#2:.25@68 | E2:.5@82 -:.25 E2:.25@60!ghost -:.5 B1:.25@68 D2:.25@70 E2:.5@80 -:.25 E2:.25@60!ghost -:.5 G2:.25@70 G#2:.25@70 | A2:.5@82 -:.25 A2:.25@60!ghost -:.5 E2:.25@68 G2:.25@70 A2:1@80 -:.5 F#2:.5@70
      | G2:.5@82 -:.25 G2:.25@60!ghost -:.5 D2:.25@68 F#2:.25@70 G2:1@80 -:.5 G2:.5@68 | F#2:.5@82 -:.25 F#2:.25@60!ghost -:.5 C#2:.25@68 E2:.25@70 F#2:1@80 -:.5 F2:.5@68 | E2:.5@82 -:.25 E2:.25@60!ghost -:.5 G2:.25@70 G#2:.25@70 A2:.5@82 -:.5 G2:.5@70 F#2:.5@70 | E2:.5@84 -:.25 B1:.25@68 -:.5 D2:.25@70 D#2:.25@70 E2:1@82 -:1`,
    voicing: 'D3 F#3 G3 B3 | C#3 F#3 G3 B3 | D3 F#3 G3 B3 | C#3 F#3 G3 B3 | D3 F#3 B3 D4 | C#3 E3 A3 C#4 | D3 F#3 G3 B3 , C#3 F#3 G3 B3 | D3 F#3 G3 B3',
    comps: [{ name: '清音吉他', gain: 0.34, pan: 0.3, role: 'rhythm', strum: 8, short: 0.24, hit: '..5..6.4..5..6.. | ..5..6.4..6...5.' }],
    gain: { melody: 0.87, bass: 0.65 }, drums: 0.76,
  },
  {
    song: { id: 'song-before-dawn', title: '天亮前的地板', style: '浩室', bpm: 122, feel: 'straight', key: { root: 0, scale: MINOR }, chords: 'Cm9 | Cm9/Bb | Abmaj9 | Gm7 | Cm9 | Cm9/Bb | Abmaj9 G7b9 | Cm9', groove: { preset: 'l1-warehouse' }, about: '三、三、二的節奏一直繞，低音踩在大鼓的縫裡。', melodySound: 'snd-pluck', backSound: 'snd-fm-ep', bassSound: 'snd-synth-bass' },
    tune: `G4:.75@74 C5:.75@76 D5:.5@72 Eb5:1@82 -:1 | D5:.75@78 C5:.75@74 G4:.5@68 Bb4:1@74 -:1 | G4:.75@74 C5:.75@76 D5:.5@74 Eb5:.75@80 G5:.75@84 -:.5 | F5:.75@80 D5:.75@76 Bb4:.5@70 D5:1@76 -:1
      | Eb5:1.5@82 D5:.5@72 C5:1@76 -:.5 D5:.5@72 | Eb5:1.5@82 F5:.5@76 G5:1@84 -:.5 Ab5:.5@80 | Bb5:.75@90 G5:.75@82 Eb5:.5@76 F5:.75@82 D5:.75@76 B4:.5@74 | C5:1.5@80 G4:.5@68 C5:1@74 -:1`,
    bass: `C2:.25@76 -:.25 C2:.5@72 -:.5 C3:.5@74 -:.5 C2:.5@74 -:.25 G2:.25@64 C2:.5@72 | Bb1:.25@76 -:.25 Bb1:.5@72 -:.5 Bb2:.5@74 -:.5 Bb1:.5@74 -:.25 G2:.25@64 Bb1:.5@72 | Ab1:.25@76 -:.25 Ab1:.5@72 -:.5 Ab2:.5@74 -:.5 Ab1:.5@74 -:.25 Eb2:.25@64 Ab1:.5@72 | G1:.25@76 -:.25 G1:.5@72 -:.5 G2:.5@74 -:.5 G1:.5@74 -:.25 D2:.25@64 Bb1:.5@72
      | C2:.25@76 -:.25 C2:.5@72 -:.5 C3:.5@74 -:.5 C2:.5@74 -:.25 G2:.25@64 C2:.5@72 | Bb1:.25@76 -:.25 Bb1:.5@72 -:.5 Bb2:.5@74 -:.5 Bb1:.5@74 -:.25 G2:.25@64 Bb1:.5@72 | Ab1:.25@76 -:.25 Ab1:.5@72 -:.5 Ab2:.5@74 G1:.5@76 G2:.5@70 -:.25 D2:.25@64 B1:.5@72 | C2:.25@76 -:.25 C2:.5@72 -:.5 C3:.5@74 -:.5 C2:.5@74 G1:.5@66 -:.5`,
    voicing: 'D3 G3 Bb3 Eb4 | D3 G3 C4 Eb4 | Eb3 G3 Bb3 C4 | D3 F3 G3 Bb3 | D3 G3 Bb3 Eb4 | D3 G3 C4 Eb4 | Eb3 G3 Bb3 C4 , D3 F3 Ab3 B3 | D3 G3 Bb3 Eb4',
    comps: [
      { name: '切分和弦', gain: 0.35, pan: 0.2, role: 'rhythm', short: 0.4, hit: '..7..5....6..5.. | ..7..5....7...4.' },
      { name: '鋪底', sound: 'snd-warm-pad', gain: 0.16, pan: -0.2, role: 'pad', hit: '5---------------' },
    ],
    gain: { melody: 0.69, bass: 0.66 }, drums: 0.71,
  },
  {
    song: { id: 'song-unsent', title: '沒寄出的那張', style: '慢板抒情', bpm: 70, feel: 'straight', key: { root: 3, scale: MAJOR }, chords: 'Abmaj9 | Bb/Ab | Gm7 Cm9 | Fm9 Bb13 | Ebmaj9/G Abmaj9 | Abm6 | Eb/Bb Bb7 | Ebadd9', groove: { preset: 'dream' }, about: '開頭不從家裡出發，第五小節往上跳一個八度，再慢慢走下來。', melodySound: 'snd-clarinet', backSound: 'snd-bright-piano', bassSound: 'snd-fretless' },
    tune: `C5:1.5@70 Bb4:.5@62 Eb5:2@76 | D5:1.5@72 C5:.5@64 F5:1.5@80 -:.5 | F5:.5@76 D5:.5@70 Bb4:1@68 Eb5:1@74 D5:1@70 | C5:1.5@72 Ab4:.5@62 G4:1@66 -:.5 Bb4:.5@68
      | Bb5:1@90 Ab5:.5@82 G5:.5@80 Eb5:1@76 C5:1@70 | Eb5:1@74 F5:.5@74 Eb5:.5@70 B4:1.5@72 -:.5 | Bb4:.5@66 Eb5:.5@72 G5:1@82 F5:1@78 D5:1@72 | Eb5:3@74 -:1`,
    bass: `Ab1:2.5@72 Eb2:.5@58 Ab1:1@64 | Ab1:3@72 Ab1:1@60 | G1:2@72 C2:2@70 | F2:1.5@72 C2:.5@58 Bb1:2@70 | G1:2@74 Ab1:2@72 | Ab1:2.5@72 Eb2:.5@58 Ab1:1@64 | Bb1:2@74 Bb1:1@66 D2:1@64 | Eb2:2.5@72 Bb1:.5@58 -:1`,
    voicing: 'Eb3 G3 Bb3 C4 | D3 F3 Bb3 D4 | D3 F3 G3 Bb3 , D3 G3 Bb3 Eb4 | Eb3 G3 Ab3 C4 , D3 G3 Ab3 C4 | D3 F3 G3 Bb3 , Eb3 G3 Bb3 C4 | Eb3 F3 Ab3 B3 | Eb3 G3 Bb3 , D3 F3 Ab3 Bb3 | F3 G3 Bb3 Eb4',
    comps: [
      { name: '鋼琴', gain: 0.52, pan: -0.15, vel: 0.5, pick: '02132312 | 02132312 | 02130213 | 02130213 | 02130213 | 02132312 | 02120213 | 0213----' },
      { name: '弦樂', sound: 'snd-ensemble', gain: 0.18, pan: 0.2, role: 'pad', hit: '5-------' },
    ],
    gain: { melody: 0.92, bass: 0.83 }, drums: 0.76,
  },
  {
    song: { id: 'song-two-corners', title: '巷口轉兩次彎', style: '搖擺爵士', bpm: 138, feel: 'swing', key: { root: 10, scale: MAJOR }, chords: 'Cm9 | F13 | Bbmaj9 | G7b9 | Cm9 F13 | Dm7 Db9 | Cm9 F7b9 | Bb6', groove: { preset: 'jazz' }, about: '前半一小節換一次和弦，後半快一倍，句子跟著轉彎。', melodySound: 'snd-vibes', backSound: 'snd-clean-gtr', bassSound: 'snd-upright' },
    tune: `-:.5 G4:.5@66 Bb4:.5@72 D5:.5@72 Eb5:1@82 D5:.5@70 C5:.5@72 | A4:1@76 -:.5 D5:1.5@80 -:1 | -:.5 F4:.5@64 A4:.5@70 C5:.5@70 D5:1@80 C5:.5@68 Bb4:.5@70 | B4:1@76 -:.5 D5:.5@74 F5:.5@80 Ab5:.5@88 G5:.5@80 F5:.5@74
      | Eb5:1@78 -:.5 Eb5:.5@72 D5:.5@76 C5:.5@70 A4:1@74 | -:.5 A4:.5@68 C5:.5@72 F5:.5@78 Eb5:1@80 B4:.5@72 Ab4:.5@68 | G4:.5@72 Bb4:.5@70 D5:.5@74 Eb5:.5@76 Gb5:.5@84 Eb5:.5@74 C5:.5@74 A4:.5@68 | Bb4:1.5@80 G4:.5@66 F4:1@70 -:1`,
    bass: 'C2:1@74 D2:1@68 Eb2:1@72 E2:1@68 | F2:1@74 Eb2:1@68 D2:1@72 C2:1@68 | Bb1:1@74 C2:1@68 D2:1@72 F#2:1@68 | G2:1@74 F2:1@68 D2:1@72 B1:1@68 | C2:1@74 Eb2:1@68 F2:1@74 Eb2:1@68 | D2:1@74 F2:1@68 Db2:1@74 B1:1@68 | C2:1@74 Eb2:1@68 F2:1@74 A1:1@68 | Bb1:1@74 F2:1@68 D2:1@72 B1:1@68',
    voicing: 'Eb3 G3 Bb3 D4 | Eb3 G3 A3 D4 | D3 F3 A3 C4 | F3 Ab3 B3 D4 | Eb3 G3 Bb3 D4 , Eb3 G3 A3 D4 | F3 A3 C4 D4 , F3 Ab3 B3 Eb4 | Eb3 G3 Bb3 D4 , Eb3 Gb3 A3 C4 | D3 F3 G3 Bb3',
    comps: [{ name: '清音吉他', gain: 0.3, pan: 0.2, strum: 10, hit: '7-.6.... | ..6-...e | -...6-.. | 6-.7.... | 6...7-.. | 6-..7-.. | .6..7-.. | 6-.5....' }],
    gain: { melody: 0.59, bass: 0.61 }, drums: 0.78,
  },
  {
    song: { id: 'song-corridor', title: '沒有人的長廊', style: '電影感', bpm: 84, feel: 'straight', key: { root: 2, scale: MINOR }, chords: 'Dm | Bb/D | Gm/D | A7b9/C# | Dm | F/C | Bbmaj7 A7b9 | Dm', groove: { preset: 'l1-earth-drum' }, about: '低音站著不動三小節，旋律從半音的擺動往上長。', melodySound: 'snd-solo-string', backSound: 'snd-harp', bassSound: 'snd-sub' },
    tune: `A4:3@66!legato Bb4:.5@66 A4:.5@62 | F5:2.5@78 E5:.5@68 D5:.5@68 -:.5 | Bb4:3@70!legato C5:.5@68 Bb4:.5@64 | G5:2.5@82 F5:.5@72 E5:.5@72 -:.5
      | F5:1@76 A5:1.5@84 G5:.5@76 F5:1@74 | A5:1@84 C6:1.5@92 Bb5:.5@84 A5:.5@80 -:.5 | A5:.5@82 G5:.5@76 F5:1@78 E5:1@76 C#5:1@72 | D5:3@74 -:1`,
    bass: 'D2:3.5@74 D2:.5@58 | D2:3.5@72 D2:.5@58 | D2:3.5@72 D2:.5@60 | C#2:3.5@74 C#2:.5@60 | D2:3@76 D2:1@64 | C2:3@76 C2:1@64 | Bb1:2@76 A1:2@76 | D2:3@74 -:1',
    voicing: 'F3 A3 D4 | F3 Bb3 D4 | G3 Bb3 D4 | E3 G3 Bb3 C#4 | F3 A3 D4 | F3 A3 C4 | F3 A3 Bb3 D4 , E3 G3 Bb3 C#4 | F3 A3 D4',
    comps: [
      { name: '豎琴', gain: 0.33, pan: 0.2, vel: 0.5, pick: '0212021202120212 | 0212021202120212 | 0212021202120212 | 0213021302130213 | 0212021202120212 | 0212021202120212 | 0213021302130213 | 02120212--------' },
      { name: '弦樂群', sound: 'snd-ensemble', gain: 0.24, pan: -0.2, role: 'pad', hit: '5-------' },
    ],
    gain: { melody: 0.87, bass: 0.62 }, drums: 0.6,
  },
  {
    song: { id: 'song-clothesline', title: '下午三點的曬衣繩', style: '雷鬼', bpm: 140, feel: 'straight', key: { root: 7, scale: MIXO }, chords: 'G | F | C | G | Dm7 | F | C | G', groove: { preset: 'dream' }, about: '和弦只切在第二、四拍，旋律晚一拍才進來。', melodySound: 'snd-whistle', backSound: 'snd-clean-gtr', bassSound: 'snd-finger-bass' },
    tune: `-:1 B4:.5@70 D5:1@78 E5:.5@72 D5:1@74 | C5:1.5@76 A4:.5@68 C5:1@72 -:1 | -:1 G4:.5@68 C5:1@76 D5:.5@72 E5:1@78 | D5:1.5@76 B4:.5@68 G4:1@70 -:1
      | F5:1.5@82 E5:.5@72 D5:.5@72 F5:.5@78 A5:1@88 | G5:.5@82 F5:1@80 D5:.5@72 C5:1@74 -:1 | E5:1@78 G5:.5@80 E5:1@76 D5:.5@70 C5:1@72 | B4:1@74 A4:.5@68 G4:1.5@72 -:1`,
    bass: `G1:1@80 -:.5 G1:.5@70 B1:.5@72 D2:1@76 -:.5 | F1:1@80 -:.5 F1:.5@70 A1:.5@72 C2:1@76 -:.5 | C2:1@80 -:.5 C2:.5@70 E2:.5@72 G2:1@76 -:.5 | G2:1@80 -:.5 F2:.5@70 D2:.5@72 B1:1@74 -:.5
      | D2:1@80 -:.5 D2:.5@70 F2:.5@72 A2:1@76 -:.5 | F2:1@80 -:.5 C2:.5@70 A1:.5@72 F1:1@76 -:.5 | C2:1@80 -:.5 C2:.5@70 E2:.5@72 C2:.5@72 B1:.5@70 A1:.5@70 | G1:1@80 -:.5 D2:.5@70 G1:1@76 -:1`,
    voicing: 'G3 B3 D4 | F3 A3 C4 | E3 G3 C4 | D3 G3 B3 | F3 A3 C4 D4 | F3 A3 C4 | E3 G3 C4 | D3 G3 B3',
    comps: [
      { name: '反拍吉他', gain: 0.32, pan: 0.2, role: 'rhythm', strum: 8, short: 0.35, hit: '..7...7.' },
      { name: '風琴', sound: 'snd-drawbar', gain: 0.19, pan: -0.3, role: 'rhythm', short: 0.4, hit: '.4.4.4.4' },
    ],
    gain: { melody: 0.86, bass: 0.65 }, drums: 0.95,
  },
  {
    song: { id: 'song-stay-a-while', title: '再坐一下', style: '靈魂樂', bpm: 64, feel: 'swing', key: { root: 8, scale: MAJOR }, chords: 'Abadd9 | C7 | Fm7 | Ebm7 Ab7 | Dbmaj7 | Ddim7 | Ab/Eb Eb7 | Ab6', groove: { preset: 'l1-slow-twelve' }, about: '一拍分三份慢慢搖，後半低音半音半音往上推。', melodySound: 'snd-clean-gtr', backSound: 'snd-drawbar', bassSound: 'snd-finger-bass' }, triplets: true,
    tune: `C5:1@74 Bb4:1/3@64 C5:1/3@68 F5:1/3@74 Eb5:1@80 -:1 | E5:1@80 F5:1/3@72 E5:1/3@70 C5:1/3@68 Bb4:1@74 -:1 | Ab4:1@72 G4:1/3@62 Ab4:1/3@66 Eb5:1/3@76 C5:1@76 -:1 | Db5:1@76 Bb4:1/3@66 Db5:1/3@70 Eb5:1/3@74 Gb5:2/3@84 Eb5:1/3@74 C5:1@76
      | F5:1@80 Eb5:1/3@70 F5:1/3@74 Ab5:1/3@82 C6:1@92 Ab5:1@80 | B5:1@90 Ab5:2/3@80 F5:1/3@74 Ab5:1@80 -:1 | Eb5:1@76 F5:1/3@74 Eb5:1/3@70 C5:1/3@68 Db5:1@76 Bb4:2/3@68 G4:1/3@64 | C5:1/3@72 Bb4:1/3@66 Ab4:7/3@72 -:1`,
    bass: `Ab1:5/3@76 Eb2:1/3@60 Ab1:1@72 Ab1:1/3@66 Bb1:1/3@64 B1:1/3@66 | C2:5/3@76 G2:1/3@60 C2:1@72 C2:1/3@66 D2:1/3@64 E2:1/3@66 | F2:5/3@76 C2:1/3@60 F2:1@72 F2:2/3@66 E2:1/3@64 | Eb2:5/3@76 Bb1:1/3@60 Ab1:1@74 Ab1:1/3@66 Bb1:1/3@64 C2:1/3@66
      | Db2:5/3@76 Ab1:1/3@60 Db2:1@72 Ab1:2/3@64 Db2:1/3@64 | D2:5/3@76 Ab1:1/3@60 D2:1@72 F2:2/3@64 D2:1/3@64 | Eb2:5/3@78 C2:1/3@60 Eb2:1@74 G1:1@68 | Ab1:5/3@76 Eb2:1/3@60 Ab1:1@72 -:1`,
    voicing: 'Eb3 Ab3 Bb3 C4 | E3 G3 Bb3 C4 | Eb3 F3 Ab3 C4 | Eb3 Gb3 Bb3 Db4 , Eb3 Gb3 Ab3 C4 | F3 Ab3 C4 Db4 | F3 Ab3 B3 D4 | Eb3 Ab3 C4 , Eb3 G3 Bb3 Db4 | Eb3 F3 Ab3 C4',
    comps: [
      { name: '風琴', gain: 0.16, pan: -0.2, hit: '5-----------' },
      { name: '鋼琴三連音', sound: 'snd-bright-piano', gain: 0.26, pan: 0.15, top: 3, short: 0.3, hit: '644644644644' },
    ],
    gain: { melody: 0.74, bass: 0.69 }, drums: 0.94,
  },
  {
    song: { id: 'song-under-moon', title: '水面下的月亮', style: '環境音樂', bpm: 66, feel: 'straight', key: { root: 5, scale: LYDIAN }, chords: 'Fmaj9 | G/F | Fmaj9 | Em7 | Am9 | Em7/G | G/F | Fmaj9', groove: { preset: 'floating' }, about: '音很少，尾音很長，多了一個懸著的升四度。', melodySound: 'snd-glass-breath', backSound: 'snd-slow-sweep', bassSound: 'snd-sub' },
    tune: `-:1 E5:3@68!legato | D5:1@66 B4:2.5@68 -:.5 | -:1 C5:1@64 G5:2@76!legato | D5:1@68 E5:2@70 -:1
      | -:1 G5:1@72 B5:2@84!legato | A5:1@76 G5:1@72 D5:1.5@68 -:.5 | -:1 D5:1@66 B4:2@66!legato | C5:1@66 A4:2@64 -:1`,
    bass: 'F2:3@66 C2:1@54 | F2:4@64 | F2:3@66 C2:1@54 | E2:4@66 | A2:3@68 E2:1@54 | G2:4@66 | F2:4@66 | F1:3@66 -:1',
    voicing: 'E3 A3 C4 G4 | D3 G3 B3 D4 | E3 A3 C4 G4 | E3 G3 B3 D4 | E3 B3 C4 G4 | E3 B3 D4 G4 | D3 G3 B3 D4 | E3 A3 C4 G4',
    comps: [
      { name: '緩慢展開', gain: 0.26, pan: 0, role: 'pad', hit: '5-------' },
      { name: '遠處的亮點', sound: 'snd-harp', gain: 0.63, pan: 0.45, vel: 0.42, pick: '1.....3...2..... | ....2.......3...' },
    ],
    gain: { melody: 0.89, bass: 0.58 }, drums: 0.9,
  },
];
