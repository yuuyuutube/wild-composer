/**
 * Brush catalogue. A brush decides HOW a gesture becomes musical events;
 * the timbre (patch) decides what those events sound like. They are independent.
 */
export type BrushId = 'pencil' | 'ink' | 'spray' | 'wash' | 'stardust' | 'echo' | 'twin';

export interface ParamSpec {
  key: string;
  label: string;
  min: number;
  max: number;
  step?: number;
  def: number;
  /** For stepped params: text for each step value. */
  choices?: string[];
}

export interface BrushDef {
  id: BrushId;
  name: string;
  /** One-line description of the musical behaviour (shown on demand). */
  hint: string;
  random: boolean;
  params: ParamSpec[];
}

const force: ParamSpec = { key: 'force', label: '力道', min: 0.1, max: 1, def: 0.72 };

export const TWIN_INTERVALS = [
  { label: '下三度', steps: -2, semis: -4 },
  { label: '下五度', steps: -4, semis: -7 },
  { label: '低八度', steps: 0, semis: -12 },
  { label: '上三度', steps: 2, semis: 4 },
  { label: '上六度', steps: 5, semis: 9 },
];

export const ECHO_DELAYS = [120, 240, 360, 480, 720, 960];

export const BRUSHES: BrushDef[] = [
  {
    id: 'pencil', name: '鉛筆', random: false,
    hint: '清楚的一顆顆音。水平線是長音，點一下是短音。',
    params: [force, { key: 'artic', label: '長短', min: 0.3, max: 1, def: 0.94 }, { key: 'smooth', label: '流動', min: 0, max: 1, def: 0.15 }],
  },
  {
    id: 'ink', name: '毛筆', random: false,
    hint: '一筆就是一個不斷的聲音，跟著線條滑上滑下。',
    params: [force, { key: 'glide', label: '流動', min: 0, max: 1, def: 0.45 }],
  },
  {
    id: 'spray', name: '噴槍', random: true,
    hint: '沿著線條灑出細碎的顆粒音。',
    params: [
      { key: 'density', label: '疏密', min: 0, max: 1, def: 0.4 },
      { key: 'scatter', label: '散布', min: 0, max: 1, def: 0.3 },
      { key: 'grain', label: '長短', min: 0, max: 1, def: 0.25 },
      force,
    ],
  },
  {
    id: 'wash', name: '水彩', random: false,
    hint: '音與音互相暈開、輕輕重疊，力度像呼吸一樣起伏。',
    params: [{ ...force, def: 0.62 }, { key: 'bleed', label: '暈染', min: 0, max: 1, def: 0.5 }],
  },
  {
    id: 'stardust', name: '星塵', random: true,
    hint: '主線之上撒下稀疏的高音光點。',
    params: [
      { key: 'density', label: '疏密', min: 0, max: 1, def: 0.4 },
      { key: 'height', label: '高度', min: 0, max: 1, def: 0.5 },
      { key: 'main', label: '主線', min: 0, max: 1, step: 1, def: 1, choices: ['隱藏', '保留'] },
      force,
    ],
  },
  {
    id: 'echo', name: '迴聲', random: false,
    hint: '旋律之後跟著一次次變弱的回音，每個回音都是可以編輯的音符。',
    params: [
      { key: 'delay', label: '間隔', min: 0, max: ECHO_DELAYS.length - 1, step: 1, def: 2, choices: ['極短', '短', '中', '長', '更長', '一拍'] },
      { key: 'repeats', label: '次數', min: 1, max: 4, step: 1, def: 2, choices: ['一次', '兩次', '三次', '四次'] },
      force,
    ],
  },
  {
    id: 'twin', name: '雙頭筆', random: false,
    hint: '同時畫出兩條平行的旋律，第二條放在另一個聲部。',
    params: [
      { key: 'interval', label: '間距', min: 0, max: TWIN_INTERVALS.length - 1, step: 1, def: 0, choices: TWIN_INTERVALS.map((t) => t.label) },
      force,
    ],
  },
];

export const brushById = (id: string): BrushDef => BRUSHES.find((b) => b.id === id) ?? BRUSHES[0];

export function defaultParams(id: BrushId): Record<string, number> {
  const out: Record<string, number> = {};
  for (const p of brushById(id).params) out[p.key] = p.def;
  return out;
}
