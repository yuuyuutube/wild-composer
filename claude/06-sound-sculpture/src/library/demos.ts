/** Short original phrases, one per playing style, so each sound introduces itself with something that suits it. */
import type { Art, Note } from '@kit/types';
import type { Specimen } from '../model/types';
export type Phrase = Specimen['demo']['phrase'];
/** [start beat, beats, semitones from the demo pitch, velocity, articulation] */
type Row = [at: number, len: number, p: number, v: number, art?: Art];
export interface Demo { name: string; bpm: number; /** Ticks: two bars. */ len: number; /** What the harmony is, counted from the demo pitch. */ over: string; rows: Row[] }
const chord = (at: number, len: number, v: number, ps: number[]): Row[] => ps.map((p, i) => [at, len, p, v - (i % 3) * 0.04]);
export const DEMOS: Record<Phrase, Demo> = {
  // one breath: tonic, a step, the major third held
  long: { name: '長音', bpm: 72, len: 7680, over: 'I', rows: [[0, 3.5, 0, 0.72], [3.5, 0.5, 2, 0.6], [4, 3.6, 4, 0.78]] },
  // rises to the fifth over I, leans through the seventh and the leading note of V, comes home
  melody: { name: '旋律', bpm: 92, len: 7680, over: 'I｜V7 I', rows: [[0, 1, 4, 0.72], [1, 0.5, 2, 0.6], [1.5, 0.5, 4, 0.66], [2, 1.5, 7, 0.85], [3.5, 0.5, 9, 0.7], [4, 0.5, 7, 0.78], [4.5, 0.5, 5, 0.66], [5, 0.5, 2, 0.7], [5.5, 0.5, -1, 0.62], [6, 1.9, 0, 0.76]] },
  // minor seventh → the bright fourth chord (only two voices move, by step) → home
  chords: { name: '和弦', bpm: 80, len: 7680, over: 'Im7｜IV7/5 Im', rows: [...chord(0, 2.4, 0.7, [0, 7, 10, 15]), ...chord(2.5, 1.4, 0.54, [0, 7, 10, 15]), ...chord(4, 1.9, 0.74, [0, 5, 9, 15]), ...chord(6, 1.9, 0.64, [0, 7, 12, 15])] },
  bass: { name: '低音', bpm: 92, len: 7680, over: 'Im｜IV Im', rows: [[0, 1, 0, 0.86], [1.5, 0.25, 0, 0.5, 'ghost'], [2, 0.5, 7, 0.72], [2.5, 0.5, 10, 0.66], [3, 1, 12, 0.9], [4, 0.75, 5, 0.82], [4.75, 0.25, 5, 0.55], [5, 0.5, 9, 0.74], [5.5, 0.5, 7, 0.62], [6, 0.5, 3, 0.76], [6.5, 0.5, 2, 0.62], [7, 0.95, 0, 0.84]] },
  pulse: { name: '脈搏', bpm: 108, len: 7680, over: 'Im7｜IV Im', rows: [[0, 0.5, 0, 0.88], [0.5, 0.5, 7, 0.58], [1, 0.5, 10, 0.68], [1.5, 0.5, 15, 0.6], [2, 0.5, 12, 0.82], [2.5, 0.5, 10, 0.56], [3, 0.5, 7, 0.68], [3.5, 0.5, 3, 0.6], [4, 0.5, 5, 0.86], [4.5, 0.5, 9, 0.6], [5, 0.5, 12, 0.7], [5.5, 0.5, 14, 0.62], [6, 0.5, 15, 0.84], [6.5, 0.5, 14, 0.6], [7, 0.95, 12, 0.76]] },
  hit: { name: '敲打', bpm: 100, len: 7680, over: 'Im', rows: [[0, 0.5, 0, 0.92], [1, 0.25, 0, 0.42], [1.25, 0.25, 0, 0.56], [1.5, 0.5, 7, 0.86], [2.5, 0.5, 5, 0.62], [3, 0.5, 3, 0.72], [4, 0.9, 0, 0.98]] },
};
/** The phrase as notes, transposed so that its home note is `pitch`. Same input, same notes. */
export const demoNotes = (phrase: Phrase, pitch: number): Note[] => DEMOS[phrase].rows.map(([at, len, p, v, art], k) => ({ id: `d${k + 1}`, t: Math.round(at * 960), d: Math.round(len * 960) - 24, p: pitch + p, v, ...(art ? { art } : {}) }));
