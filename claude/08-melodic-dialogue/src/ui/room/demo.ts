/** Four small pieces written for looking at the room: question and answer, a canon, a tune over long notes, taking turns. Used by the pictures and the tests, not by the app. */
import { line } from '@kit/line';
import { grooveHits, timbre } from '@kit/ground';
import { BAR, BEAT, MAJOR, MINOR, progression, type Key } from '@kit/theory';
import type { Ground, Lane } from '@kit/types';
import type { Turn, Voice } from '../../model/types';
import type { PersonId } from './people';
import { seatOf, type Link } from './layout';
import { looksFor, type LookId } from './looks';
import type { Seat } from '@kit/profile';

export interface Demo { id: string; ground: Ground; voices: Voice[]; look: Record<string, LookId>; players: Record<string, { id: PersonId; seat: Seat }>; links: Link[]; turns: Turn[] }
type V = [id: string, name: string, role: Lane['role'], who: PersonId, text: string, seat?: Seat];
function piece(id: string, bpm: number, key: Key, chords: string, groove: string, vs: V[], links: Array<[string, number, number, string, number, number]>, turns: Array<[number, number, string, string[]?]>, bass?: string): Demo {
  const cs = progression(chords), len = cs.length ? cs[cs.length - 1].start + cs[cs.length - 1].dur : 8 * BAR, lane = (i: string, name: string, role: Lane['role'], text: string): Lane => ({ id: i, name, role, inst: timbre('amber'), notes: line(text, { id: i }), gain: 0.8, pan: 0 });
  const looks = looksFor(vs.map((v) => v[3]));
  return { id, ground: { id, title: id, bpm, len, feel: 'straight', key, chords: cs, chordsFrom: 'written', drums: groove ? grooveHits(groove, len) : [], melody: null, backing: [], bass: bass ? lane('gb', '低音', 'bass', bass) : null, from: { kind: 'none' } }, voices: vs.map(([i, n, r, w, t]) => ({ ...lane(i, n, r, t), player: w === 'you' ? null : w, lock: false, held: [], muted: false, solo: false })), look: Object.fromEntries(vs.map((v, i) => [v[0], looks[i]])), players: Object.fromEntries(vs.map((v) => [v[0], { id: v[3], seat: v[5] ?? seatOf(v[2]) }])), links: links.map(([a, t, l, b, u, m]) => ({ from: { voice: a, a: t * BEAT, b: (t + l) * BEAT }, to: { voice: b, a: u * BEAT, b: (u + m) * BEAT } })), turns: turns.map(([a, b, lead, quiet]) => ({ a: (a - 1) * BAR, b: b * BAR, lead, quiet: quiet ?? [] })) };
}
const AM: Key = { root: 9, scale: MINOR }, DM: Key = { root: 2, scale: MINOR }, G: Key = { root: 7, scale: MAJOR }, F: Key = { root: 5, scale: MAJOR };
const twice = (s: string, n: number) => Array(n).fill(s).join(' | ');

export const demos = (): Demo[] => [
  piece('answer', 92, AM, 'Am7 | Dm7 | G7 | Cmaj7 | Fmaj7 | Bm7b5 | E7 | Am', 'velvet', [
    ['me', '你', 'melody', 'you', 'E4:.5@62 A4:.5@72 C5:1.5@90 B4:.5@66 A4:1@74 | F4:1@80 A4:.5@66 G4:.5@60 F4:1@56 -:1 | -:4 | -:4 | A4:.5@66 C5:.5@78 E5:1.5@96 D5:.5@72 C5:1@78 | D5:1@84 F5:.5@74 E5:.5@66 D5:1@60 -:1 | -:4 | -:1 E4:1@50 A4:2@62'],
    ['echo', '回聲', 'answer', 'echo', '-:4 | -:4 | D4:.5@58 G4:.5@66 B4:1.5@82 A4:.5@60 G4:1@66 | E4:1@72 G4:.5@60 F4:.5@55 E4:1@50 -:1 | -:4 | -:4 | G#4:.5@60 B4:.5@70 D5:1.5@86 C5:.5@64 B4:1@66 | C5:1@72 B4:.5@60 A4:2.5@56'],
    ['low', '低音', 'bass', 'guardian', 'A2:3@80 E2:1@60 | D3:3@76 A2:1@60 | G2:3@80 D3:1@60 | C3:3@76 G2:1@60 | F2:3@80 C3:1@60 | B2:2@76 D3:2@64 | E2:3@84 G#2:1@66 | A2:4@80'],
  ], [['me', 0, 7, 'echo', 8, 7], ['me', 16, 7, 'echo', 24, 7]], [[1, 2, 'me'], [3, 4, 'echo'], [5, 6, 'me'], [7, 8, 'echo']]),
  piece('canon', 76, DM, twice('Dm', 8), '', [
    ['one', '說書人', 'melody', 'storyteller', 'D5:1@80 E5:.5@66 F5:.5@74 A5:1@92 G5:.5@72 F5:.5@66 | F5:1.5@84 E5:.5@64 D5:1@70 A4:1@62 | D5:.5@74 C5:.5@64 A4:1@76 G4:.5@60 A4:1.5@72 | A4:2@66 -:2 | F4:1@66 G4:.5@62 A4:.5@72 C5:1.5@88 A4:.5@64 | D5:3@78 -:1 | -:4 | -:4'],
    ['two', '舞者', 'answer', 'dancer', '-:4 | D4:1@74 E4:.5@62 F4:.5@70 A4:1@86 G4:.5@68 F4:.5@62 | F4:1.5@78 E4:.5@60 D4:1@66 A3:1@58 | D4:.5@70 C4:.5@60 A3:1@72 G3:.5@56 A3:1.5@68 | A3:2@62 -:2 | F3:1@62 G3:.5@58 A3:.5@68 C4:1.5@82 A3:.5@60 | D4:3@74 -:1 | -:4'],
    ['three', '守護者', 'bass', 'guardian', '-:4 | -:4 | D3:1@80 E3:.5@66 F3:.5@72 A3:1@88 G3:.5@70 F3:.5@66 | F3:1.5@80 E3:.5@62 D3:1@70 A2:1@62 | D3:.5@72 C3:.5@62 A2:1@74 G2:.5@58 A2:1.5@70 | A2:2@64 -:2 | F2:1@64 G2:.5@60 A2:.5@70 C3:1.5@84 A2:.5@62 | D3:4@78', 'keys'],
  ], [['one', 0, 8, 'two', 4, 8], ['two', 4, 8, 'three', 8, 8]], []),
  piece('tune', 84, G, 'G | Em7 | Cmaj7 | D7 | G | Bm7 | Am7 D7 | G', 'bossa', [
    ['tune', '浪漫派', 'melody', 'romantic', 'D5:1.5@84!legato B4:.5@64 G4:1@72 A4:.5@62 B4:.5@70 | B4:2.5@82 -:1.5 | E5:1.5@88!legato D5:.5@66 B4:1@74 C5:.5@64 D5:.5@70 | A4:2.5@78!fall -:1.5 | D5:1@86 G5:1.5@98!slide F#5:.5@72 D5:1@74 | F#5:1@80 D5:.5@66 C#5:.5@60 D5:1@72 -:1 | C5:.5@74 E5:1@86 C5:.5@64 F#4:.5@66 A4:.5@72 C5:1@78 | B4:4@70'],
    ['long', '傾聽者', 'harmony', 'listener', '-:2 D4:2@50 | G4:4@58 | -:1 E4:3@54 | F#4:4@60 | -:2 B4:2@52 | A4:4@56 | G4:2@54 F#4:2@50 | G4:4@52', 'answer'],
    ['low', '建築師', 'bass', 'architect', 'G2:1.5@86 D3:.5@60 G2.:1@72 -:1 | E2:1.5@84 B2:.5@60 E2.:1@70 -:1 | C3:1.5@84 G2:.5@60 C3.:1@70 -:1 | D3:1.5@86 A2:.5@60 D3.:.5@74 C3.:.5@60 A2.:.5@60 F#2.:.5@66 | G2:1.5@86 D3:.5@60 G2.:1@72 -:1 | B2:1.5@84 F#2:.5@60 B2.:1@70 -:1 | A2:2@84 D2:2@80 | G2:3@82 -:1'],
  ], [], [[1, 8, 'tune']]),
  piece('turns', 104, F, 'Fmaj7 | Gm7 | C7 | Fmaj7 | Bbmaj7 | Am7 | Gm7 C7 | F', 'funk', [
    ['trick', '搗蛋鬼', 'melody', 'trickster', '-:.5 C5:.5@88!accent A4:.5@60!staccato C5:.5@70 E5:1@94 -:.5 D5:.5@66 | Bb4:.5@80!staccato D5:.5@70!staccato F5:1@96!slide D5:.5@64 C5:.5@60 Bb4:1@70 | -:4 | -:4 | -:4 | -:4 | -:4 | A4:1@80 C5:3@74'],
    ['walk', '探險家', 'answer', 'explorer', '-:4 | -:4 | E4:1@74 G4:.5@62 Bb4:.5@72 D5:1@86 C5:1@70 | A4:.5@76 C5:.5@66 E5:2@88 C5:1@60 | -:4 | -:4 | -:4 | F4:1@76 G4:3@70'],
    ['low', '守護者', 'bass', 'guardian', 'F2:4@52 | G2:4@52 | C3:4@52 | F2:4@52 | Bb2:1@92 D3:.5@70 F3:.5@76 A3:1@90 F3:.5@66 D3:.5@60 | A2:1@90 C3:.5@66 E3:.5@74 G3:1.5@88 E3:.5@60 | G2:2@60 C3:2@60 | F2:4@80'],
    ['less', '極簡者', 'harmony', 'minimalist', '-:4 | -:4 | -:4 | -:4 | -:4 | -:4 | D5:2@72 Bb4:2@66 | A4:4@64', 'melody'],
  ], [['trick', 4, 3.5, 'walk', 8, 3.5], ['walk', 8, 4, 'low', 16, 4]], [[1, 2, 'trick'], [3, 4, 'walk'], [5, 6, 'low'], [7, 7, 'less'], [8, 8, 'all']]),
];
