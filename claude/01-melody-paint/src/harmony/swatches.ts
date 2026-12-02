/**
 * Harmony swatches (pure data). A swatch is a template: intervals in semitones
 * above a root (values ≥ 12 keep their octave — a 9th stays above, it is not
 * folded into a 2nd). The root, register, spacing, bass and playing style are
 * decided when a swatch is placed; the placed result is frozen as real notes.
 *
 * Names are invitations to listen, not claims about emotion. Chord symbols are
 * engineering notes only (`theory`), hidden in the default UI.
 */

import { LIB01_SWATCHES } from './swatches-lib01';

export type SwatchFamily = 'bright' | 'soft' | 'dream' | 'tension' | 'still';
export type SwatchKind = 'home' | 'rest' | 'pedal';

export interface SwatchDef {
  id: string;
  name: string;
  family: SwatchFamily;
  intervals: number[];
  /** Paint colour of the chip (organises; it is not a universal emotion). */
  color: string;
  hint: string;
  theory: string;
  kind?: SwatchKind;
  /** Featured on first open. */
  featured?: boolean;
}

export const FAMILY_NAMES: Record<SwatchFamily, string> = {
  bright: '明亮與開放',
  soft: '柔軟與回憶',
  dream: '夢境與曖昧',
  tension: '張力與異色',
  still: '安定與留白',
};

const BASE_SWATCHES: SwatchDef[] = [
  // 明亮與開放
  { id: 'dawn', name: '晨光', family: 'bright', intervals: [0, 4, 7], color: '#F2C14E', hint: '清晰、開朗的起點', theory: 'major', featured: true },
  { id: 'window', name: '開窗', family: 'bright', intervals: [0, 4, 7, 14], color: '#F5D97A', hint: '有風、有空間', theory: 'add9', featured: true },
  { id: 'clear', name: '透明', family: 'bright', intervals: [0, 7, 12], color: '#D9E4E8', hint: '還沒決定明暗', theory: 'open fifth' },
  { id: 'water', name: '水面', family: 'bright', intervals: [0, 2, 7], color: '#9FD3D6', hint: '輕盈、尚未定形', theory: 'sus2' },
  { id: 'breeze', name: '春風', family: 'bright', intervals: [0, 4, 7, 9], color: '#B9D98B', hint: '溫暖、自然', theory: '6' },
  // 柔軟與回憶
  { id: 'photo', name: '舊照片', family: 'soft', intervals: [0, 4, 7, 11], color: '#D9A9A0', hint: '柔和、帶一點曖昧', theory: 'maj7', featured: true },
  { id: 'rain', name: '雨滴', family: 'soft', intervals: [0, 3, 7], color: '#7F9BB5', hint: '收斂、內向', theory: 'minor', featured: true },
  { id: 'letter', name: '未寄出的信', family: 'soft', intervals: [0, 3, 7, 10], color: '#A88FB0', hint: '柔軟而有故事感', theory: 'm7', featured: true },
  { id: 'amber', name: '琥珀', family: 'soft', intervals: [0, 3, 7, 10, 14], color: '#C98B4A', hint: '細膩的層次與深度', theory: 'm9' },
  { id: 'afternoon', name: '午後', family: 'soft', intervals: [0, 4, 7, 9, 14], color: '#E8B37A', hint: '舒展、溫潤', theory: '6/9' },
  // 夢境與曖昧
  { id: 'float', name: '漂浮', family: 'dream', intervals: [0, 4, 7, 11, 14], color: '#B7C4E8', hint: '開放而朦朧', theory: 'maj9', featured: true },
  { id: 'frosted', name: '霧玻璃', family: 'dream', intervals: [0, 3, 7, 10, 17], color: '#C3CBD2', hint: '淡淡的懸浮', theory: 'm11' },
  { id: 'astral', name: '星體', family: 'dream', intervals: [0, 5, 10], color: '#6C7FB8', hint: '不容易歸到明或暗', theory: 'quartal' },
  { id: 'moonedge', name: '月光邊緣', family: 'dream', intervals: [0, 4, 7, 11, 18], color: '#9C8FD6', hint: '光亮中帶一點異質', theory: 'maj7#11' },
  { id: 'thinice', name: '薄冰', family: 'dream', intervals: [0, 5, 7], color: '#BFE0EA', hint: '等著被解開，或就停在這裡', theory: 'sus4' },
  // 張力與異色
  { id: 'question', name: '問號', family: 'tension', intervals: [0, 4, 7, 10], color: '#E07A3F', hint: '好像要推向下一句', theory: 'dominant 7', featured: true },
  { id: 'unsaid', name: '未說完', family: 'tension', intervals: [0, 5, 7, 10], color: '#E89B6A', hint: '懸在半空', theory: '7sus4' },
  { id: 'darkdoor', name: '暗門', family: 'tension', intervals: [0, 3, 6, 10], color: '#6E5A7A', hint: '不穩定、往內縮', theory: 'm7b5' },
  { id: 'otherworld', name: '異世界', family: 'tension', intervals: [0, 4, 8], color: '#C46BA8', hint: '方向模糊、有點異常', theory: 'augmented' },
  { id: 'crack', name: '裂縫', family: 'tension', intervals: [0, 3, 6, 9], color: '#8A3B3B', hint: '聚在一起的張力', theory: 'diminished 7' },
  { id: 'shards', name: '玻璃碎片', family: 'tension', intervals: [0, 1, 7], color: '#5E8C8A', hint: '尖銳、實驗性', theory: 'cluster' },
  // 安定與留白
  { id: 'home', name: '回家', family: 'still', intervals: [0, 7, 12, 16], color: '#E9DCC3', hint: '相對安定的落腳處（依前後與色票決定）', theory: 'tonic (contextual)', kind: 'home', featured: true },
  { id: 'horizon', name: '地平線', family: 'still', intervals: [0, 12], color: '#8C8577', hint: '只留重心，保留空間', theory: 'pedal / octave', kind: 'pedal' },
  { id: 'breath', name: '呼吸', family: 'still', intervals: [], color: '#F6F2EA', hint: '真正的安靜', theory: 'rest', kind: 'rest', featured: true },
  // 本軌自創語彙
  { id: 'farhills', name: '遠山', family: 'dream', intervals: [0, 7, 14, 21], color: '#7FA38C', hint: '一層一層往遠處疊的五度', theory: 'stacked fifths' },
  { id: 'dusk', name: '暮色', family: 'soft', intervals: [0, 3, 7, 14], color: '#B3707A', hint: '暗色裡有一道光', theory: 'minor add9' },
  { id: 'bluepane', name: '藍窗', family: 'tension', intervals: [0, 4, 10, 15], color: '#3F6E9E', hint: '明與暗同時在場', theory: '7#9 (no 5)' },
  { id: 'glow', name: '微光', family: 'bright', intervals: [0, 2, 4, 7], color: '#F7E7B0', hint: '靠得很近的溫暖', theory: 'add2 (close)' },
];

/** Base swatches (unchanged) + Library Expansion Vol. 01 (see harmony/swatches-lib01.ts). */
export const SWATCHES: SwatchDef[] = [...BASE_SWATCHES, ...LIB01_SWATCHES];
export { BASE_SWATCHES };

export const swatchById = (id: string): SwatchDef | undefined => SWATCHES.find((s) => s.id === id);

/** "Home" adapts to the palette: a major-ish palette gets a bright tonic, a minor-ish one a darker one, in a soft open layout: root and fifth below, the third on top. */
export function homeIntervals(scaleIntervals: number[]): number[] {
  const minorish = scaleIntervals.includes(3) && !scaleIntervals.includes(4);
  return minorish ? [0, 7, 12, 15] : [0, 7, 12, 16];
}

/** Pitch classes of a swatch at a root. */
export const pcsOf = (intervals: number[], root: number): number[] => [...new Set(intervals.map((i) => (((Math.round(root) + i) % 12) + 12) % 12))];
