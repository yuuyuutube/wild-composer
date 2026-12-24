/**
 * Thirty-two seeds, written by hand for this garden (2026-12-25) — not generated, not taken from songs,
 * and not one tune moved around. Each was written over the chords of the world it is planted in.
 *
 * Notation: `C5:1.5` = note, beats · `r:1` = silence · `!` accent · `?` soft · `~` slides into the next pitch (`C5~G5:2`).
 */
import { BEAT, BAR, leafId, phrase, type Leaf, type Phrase } from './model';
import { weight } from './harmony';

export type Kind = 'sing' | 'groove' | 'ask' | 'answer' | 'bass' | 'ornament' | 'minimal' | 'odd';
export const KINDS: Array<{ id: Kind; name: string }> = [
  { id: 'sing', name: '歌唱' }, { id: 'groove', name: '律動' }, { id: 'ask', name: '問句' }, { id: 'answer', name: '回答' },
  { id: 'bass', name: '低音' }, { id: 'ornament', name: '裝飾' }, { id: 'minimal', name: '極簡' }, { id: 'odd', name: '意外' },
];
export interface Seed { id: string; name: string; kind: Kind; world: string; turn?: number; bars: number; src: string }

const S = (id: string, name: string, kind: Kind, world: string, bars: number, src: string, turn = 0): Seed => ({ id: `vine-${id}`, name, kind, world, bars, src, turn });

export const SEEDS: Seed[] = [
  S('laundry', '晾衣繩', 'sing', 'greenhouse', 2, 'E4:1.5 G4:.5 C5:1 B4:.5 A4:.5 | G4:2 D4:1 r:1'),
  S('growing', '慢慢長高', 'sing', 'greenhouse', 4, 'r:.5 G4:.5 C5:1 D5:.5 E5:1.5 | D5:1 B4:.5 G4:1.5 r:1 | r:.5 C5:.5 E5:1 G5:.5 E5:1.5 | D5:.5 C5:1 A4:.5 C5:1.5 r:.5'),
  S('window', '傍晚的窗', 'sing', 'city', 2, 'r:.5 C5:.5 C5:.5 B4:.5 A4:1 E5!:1 | D5:1.5 B4:.5 G4:1 r:1'),
  S('seabed', '海面', 'sing', 'sea', 4, 'A4:3 C5:1 | B4:2.5 G4:.5 E4:1 | F4:3 A4:1 | G4:2 E4?:1 r:1'),

  S('pebble', '踢石頭', 'groove', 'city', 1, 'A4!:.5 A4?:.25 C5:.5 A4?:.25 r:.5 G4:.5 A4:.5 C5!:.5 r:.5'),
  S('twohalf', '兩步半', 'groove', 'storm', 2, 'A4!:.75 E4:.75 A4:.5 C5!:.75 B4:.75 A4:.5 | A4!:.75 F4:.75 A4:.5 C5!:1 r:1'),
  S('coins', '口袋裡的銅板', 'groove', 'jazz', 2, 'r:.5 F4:.5 A4:.5 C5!:1 A4:.5 F4:.5 E4:.5 | D5!:1 B4:.5 G4:.5 F4:1 r:1'),
  S('stairs', '階梯上的貓', 'groove', 'city', 2, 'C5!:.25 r:.25 C5:.25 r:.25 D5:.5 C5:.5 A4:1 r:.5 G4:.5 | B4!:.25 r:.25 B4:.25 r:.25 C5:.5 B4:.5 G4:1 r:1'),

  S('whereru', '你在哪裡', 'ask', 'greenhouse', 1, 'E4:.5 E4:.5 G4:1 A4:.5 B4:1.5'),
  S('door', '門沒關', 'ask', 'storm', 2, 'E4:.5 A4:.5 B4:.5 C5!:1.5 B4:.5 A4:.5 | C5:1 A4:.5 C5:.5 E5!:1.5 r:.5'),
  S('again', '再一次好嗎', 'ask', 'jazz', 2, 'D5:1 C5:.5 A4:.5 F4:1 A4:1 | B4:1.5 D5:.5 E5!:1.5 r:.5'),
  S('if', '如果', 'ask', 'sea', 2, 'E5?:.5 C5:1.5 r:1 A4:1 | B4:.5 D5:2.5 r:1'),

  S('here', '我在這裡', 'answer', 'greenhouse', 2, 'A4:.5 C5:.5 D5:.5 C5:.5 A4:1 G4:.5 F4:.5 | E4:1 D4:1 C4!:1.5 r:.5', 3),
  S('mmgood', '嗯，好', 'answer', 'jazz', 2, 'D5:.5 B4:.5 G4:.5 A4:.5 B4:1.5 D5:.5 | C5!:2.5 r:1.5', 1),
  S('keys', '回家的鑰匙', 'answer', 'jazz', 4, 'E5:1 C#5:.5 E5:.5 G5!:1 E5:1 | F5:1.5 E5:.5 D5:1 A4:1 | B4:1 D5:.5 F5:.5 E5:.5 D5:.5 B4:1 | C5!:2.5 r:1.5', 3),
  S('nod', '點點頭', 'answer', 'storm', 2, 'G#4:.5 B4:.5 E5!:1 D5:.5 C5:.5 B4:1 | A4!:2 r:2', 3),

  S('furniture', '搬家具', 'bass', 'city', 2, 'F2!:1.5 F2:.5 A2:.5 C3:.5 E3:1 | G2!:1.5 G2:.5 B2:.5 D3:.5 G2:1'),
  S('subway', '地下鐵', 'bass', 'storm', 2, 'A2!:.5 A2:.5 r:.5 A2:.5 C3!:.5 D3:.5 E3:.5 G2:.5 | F2!:.5 F2:.5 r:.5 F2:.5 A2!:.5 C3:.5 F3:.5 E3:.5'),
  S('stroll', '散步的低音', 'bass', 'jazz', 4, 'D3:1 F3:1 A3:1 Ab3:1 | G3:1 F3:1 D3:1 B2:1 | C3:1 E3:1 G3:1 Bb3:1 | A3:1 G3:1 E3:1 C#3:1'),
  S('sink', '沉下去', 'bass', 'sea', 2, 'F2:2.5 C3:.5 A2:1 | E2:3 r:1'),

  S('circle', '繞一圈', 'ornament', 'greenhouse', 1, 'G4:.25 A4:.25 G4:.25 F#4:.25 G4:1 r:.5 C5:.25 B4:.25 C5!:1'),
  S('butterfly', '蝴蝶', 'ornament', 'sea', 1, 'E5:.25 F5:.25 E5:.25 C5:.25 A4:1.5 r:.5 G4?:.25 A4:.25 C5:.5'),
  S('chime', '風鈴', 'ornament', 'desert', 1, 'E5!:.5 F5:.25 E5:.25 C5:1 r:.5 Bb4:.25 C5:.25 A4:1'),
  S('tiptoe', '踮腳', 'ornament', 'jazz', 1, 'G#4?:.25 A4:.75 C5:.5 E5!:.5 D5:.5 C5:.25 D5:.25 A4:1'),

  S('drops', '三滴水', 'minimal', 'sea', 2, 'E5:1 r:3 | B4:1 r:1 G4:1.5 r:.5'),
  S('twopeople', '兩個人', 'minimal', 'greenhouse', 2, 'G4:1.5 r:.5 E4:2 | D4:3 r:1'),
  S('stay', '一直在', 'minimal', 'city', 2, 'E5:1 r:.5 E5?:.5 E5:2 | E5:1 r:.5 E5?:.5 D5:1.5 r:.5'),
  S('blank', '空白的中間', 'minimal', 'desert', 2, 'A4!:1 r:2 E4:1 | r:2 Bb4:.5 A4:1.5'),

  S('fence', '翻過圍牆', 'odd', 'planet', 2, 'C5:.75 G5!:.75 F#5:.5 B4:1.5 r:.5 | Eb5:.75 C5:.75 G5!:.5 D5:1.5 r:.5'),
  S('password', '忘記密碼', 'odd', 'storm', 2, 'A4:.5 D#5!:1 E5:.5 C5:.5 F4!:1 E4:.5 | F5!:.75 E5:.25 B4:1 r:.5 A4:1.5'),
  S('elevator', '夢裡的電梯', 'odd', 'zero', 2, 'C5~G5:2 r:.5 F#5~D5:1.5 | r:.5 70.5~74.25:2 r:1.5'),
  S('fivesteps', '五步一跳', 'odd', 'planet', 2, 'G4:.5 A4:.5 B4:.5 E5!:1 G4:.5 A4:.5 B4:.5 | Eb5!:1 Ab4:.5 Bb4:.5 C5:.5 G5!:1 r:.5'),
];
export const seedById = (id: string) => SEEDS.find((s) => s.id === id);

const PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export function readPitch(t: string): number {
  if (/^[\d.]+$/.test(t)) return Number(t);
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(t);
  if (!m) throw new Error(`bad pitch ${t}`);
  return PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (Number(m[3]) + 1) * 12;
}

/** Notation → leaves. Dynamics follow the metre and the shape a little, so a seed is never flat; accents are written. */
export function read(src: string, ids: (i: number) => string = () => leafId()): Phrase {
  const notes: Leaf[] = [];
  let t = 0, i = 0;
  for (const tok of src.split(/\s+/)) {
    if (tok === '|' || !tok) continue;
    const [a, b] = tok.split(':');
    const d = Math.round(Number(b) * BEAT);
    if (!(d > 0)) throw new Error(`bad token ${tok}`);
    if (a !== 'r') {
      const mark = a.endsWith('!') ? 0.14 : a.endsWith('?') ? -0.16 : 0;
      const [from, to] = a.replace(/[!?]$/, '').split('~');
      const p = readPitch(from);
      const v = Math.round(Math.max(0.35, Math.min(0.97, 0.62 + weight(t) * 0.12 + mark)) * 100) / 100;
      const hold = d >= BEAT ? d - 60 : Math.round(d * 0.94);
      notes.push({ id: ids(i++), s: t, d: hold, p, v, ...(to ? { c: [{ tickOffset: 0, semitones: 0 }, { tickOffset: Math.round(hold * 0.35), semitones: 0 }, { tickOffset: Math.round(hold * 0.8), semitones: readPitch(to) - p }] } : {}) });
    }
    t += d;
  }
  return phrase(Math.ceil(t / BAR - 1e-9) * BAR, notes);
}
export const seedPhrase = (s: Seed): Phrase => read(s.src, (i) => `s${i + 1}`);
