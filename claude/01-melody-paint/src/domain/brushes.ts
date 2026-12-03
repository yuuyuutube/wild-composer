/**
 * Brush catalogue. A brush decides HOW a gesture becomes musical events;
 * the timbre (patch) decides what those events sound like. They are independent.
 */
export type BrushId = 'pencil' | 'ink' | 'spray' | 'wash' | 'stardust' | 'echo' | 'twin' | 'kaleido' | 'vine' | 'wild';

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
  /** P2 advanced brushes: the result is previewed (listen before / after) and only written on 套用. */
  advanced?: boolean;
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

/** 1.0 P2 advanced brushes. Kept out of BRUSHES so the rail's 1–7 shortcuts stay the same. */
export const KALEIDO_MIRRORS = ['往後倒放', '上下翻轉', '四面'];
export const KALEIDO_RANGES = [12, 24, 0]; // semitones the mirrored copies are folded into; 0 = the stroke's own range

export const ADVANCED_BRUSHES: BrushDef[] = [
  {
    id: 'kaleido', name: '萬花筒', random: false, advanced: true,
    hint: '畫一段，後面長出它的鏡像：倒著走、上下翻，或四面都來。鏡像會收進你選的音域裡。',
    params: [
      { key: 'mirror', label: '鏡像', min: 0, max: KALEIDO_MIRRORS.length - 1, step: 1, def: 2, choices: KALEIDO_MIRRORS },
      { key: 'range', label: '收進', min: 0, max: KALEIDO_RANGES.length - 1, step: 1, def: 0, choices: ['一個八度', '兩個八度', '原本的高低'] },
      force,
    ],
  },
  {
    id: 'vine', name: '藤蔓', random: true, advanced: true,
    hint: '沿著已經畫好的旋律走一筆，主旋律不動，在另一個聲部長出回應它的小分支。畫在主線上面往上長，畫在下面往下長。',
    params: [
      { key: 'density', label: '分支', min: 0, max: 2, step: 1, def: 1, choices: ['稀', '中', '密'] },
      { key: 'length', label: '長度', min: 0, max: 2, step: 1, def: 1, choices: ['短', '中', '長'] },
      { ...force, def: 0.6 },
    ],
  },
  {
    id: 'wild', name: '野生', random: true, advanced: true,
    hint: '照你的線條畫，但讓它自己長歪一點：音會跳開、節奏會偏移。不喜歡就換一個，或先聽原本的比一比。',
    params: [
      { key: 'amount', label: '變異', min: 0, max: 1, def: 0.5 },
      { key: 'reach', label: '音域', min: 0, max: 2, step: 1, def: 1, choices: ['近', '中', '遠'] },
      { key: 'shift', label: '節奏偏移', min: 0, max: 1, def: 0.3 },
      force,
    ],
  },
];

export const ALL_BRUSHES: BrushDef[] = [...BRUSHES, ...ADVANCED_BRUSHES];

export const brushById = (id: string): BrushDef => ALL_BRUSHES.find((b) => b.id === id) ?? BRUSHES[0];
export const isAdvanced = (id: string) => ADVANCED_BRUSHES.some((b) => b.id === id);

export function defaultParams(id: BrushId): Record<string, number> {
  const out: Record<string, number> = {};
  for (const p of brushById(id).params) out[p.key] = p.def;
  return out;
}
