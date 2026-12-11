/**
 * SEED NURSERY — curated seeds (spec §3). 26 original seeds written for this garden,
 * in eight categories, from 3-note motifs to 4-bar themes. Each has its own rhythm and
 * contour (no seed is a transposition or a timbre swap of another; a test checks it),
 * different beginnings / endings and amounts of silence. None quotes a known song.
 *
 * Notation: [start, length] in sixteenths (240 ticks), MIDI pitch (fractions allowed),
 * velocity; an optional glide [[sixteenth offset, semitones], …].
 */
import { mkNote } from './mel';
import type { CurvePoint, Mel } from './types';

export type SeedCategory = 'sing' | 'groove' | 'question' | 'answer' | 'bass' | 'ornament' | 'minimal' | 'leap';
export const CATEGORIES: Array<{ id: SeedCategory; name: string; hint: string }> = [
  { id: 'sing', name: '歌唱性', hint: '可以跟著哼的線條' },
  { id: 'groove', name: '律動', hint: '腳會想跟著動' },
  { id: 'question', name: '問句', hint: '停在還沒說完的地方' },
  { id: 'answer', name: '回答', hint: '落地、回家' },
  { id: 'bass', name: '低音', hint: '低低地撐著' },
  { id: 'ornament', name: '裝飾', hint: '繞一圈、閃一下、滑過去' },
  { id: 'minimal', name: '極簡', hint: '很少的音，很多空間' },
  { id: 'leap', name: '意外音程', hint: '少見的跳躍與音群' },
];

type Ev = [number, number, number, number, Array<[number, number]>?];

export interface SeedDef {
  id: string;
  name: string;
  category: SeedCategory;
  hint: string;
  bars: number;
  /** Shape notes for the person (begin / end / space), shown on demand. */
  shape: string;
  /** Suggested environment (never forced). */
  world?: string;
  timbre?: string;
  events: Ev[];
}

const S = 240;

export const SEEDS: SeedDef[] = [
  // 歌唱性
  { id: 's-morning-mist', name: '晨霧', category: 'sing', bars: 2, hint: '慢慢升起，停在高處', shape: '從中音開始、句尾在高處、最後一拍留白',
    events: [[0, 6, 64, 0.7], [6, 2, 62, 0.58], [8, 4, 64, 0.66], [12, 4, 67, 0.72], [16, 8, 69, 0.78], [24, 4, 67, 0.62]] },
  { id: 's-letter', name: '遠方的信', category: 'sing', bars: 2, hint: '帶一點暗的長線條', shape: '小調色彩、中間有一口氣、回到開頭的音',
    events: [[0, 4, 69, 0.7], [4, 2, 72, 0.64], [6, 2, 71, 0.58], [8, 8, 69, 0.72], [18, 2, 64, 0.58], [20, 4, 67, 0.64], [24, 6, 69, 0.72]] },
  { id: 's-long-breath', name: '長長的呼吸', category: 'sing', bars: 4, hint: '四小節的主題，一個大弧線', shape: '四小節、高點在第二小節、最後長音收在低處',
    events: [[0, 8, 72, 0.68], [8, 4, 74, 0.64], [12, 4, 76, 0.7], [16, 12, 79, 0.78], [28, 4, 76, 0.62], [32, 4, 74, 0.66], [36, 4, 72, 0.62], [40, 8, 69, 0.68], [48, 12, 67, 0.66]] },
  { id: 's-lantern-walk', name: '提燈散步', category: 'sing', bars: 2, hint: '附點的步伐，像邊走邊唱', shape: '附點節奏、句中有小休止、停在第五級',
    events: [[0, 3, 67, 0.7], [3, 1, 69, 0.55], [4, 4, 71, 0.68], [8, 2, 72, 0.62], [10, 2, 71, 0.58], [12, 4, 69, 0.66], [18, 3, 67, 0.64], [21, 1, 64, 0.52], [22, 6, 62, 0.7]] },

  // 律動
  { id: 's-hopscotch', name: '跳房子', category: 'groove', bars: 1, hint: '一小節的切分短句', shape: '切分、同音重複、一小節',
    events: [[0, 1, 67, 0.8], [2, 1, 67, 0.6], [3, 2, 69, 0.76], [6, 1, 67, 0.64], [8, 2, 64, 0.7], [11, 2, 62, 0.72], [14, 2, 64, 0.6]] },
  { id: 's-tiptoe', name: '腳尖', category: 'groove', bars: 2, hint: '短短的、輕輕跳', shape: '斷奏、兩小節同節奏不同結尾',
    events: [[0, 1, 72, 0.8], [1, 1, 72, 0.52], [2, 1, 71, 0.6], [4, 1, 69, 0.74], [6, 1, 67, 0.6], [7, 2, 69, 0.7], [10, 1, 72, 0.62], [12, 2, 74, 0.8], [16, 1, 72, 0.78], [17, 1, 72, 0.52], [18, 1, 71, 0.6], [20, 1, 69, 0.72], [22, 2, 64, 0.7], [26, 3, 67, 0.6]] },
  { id: 's-street-corner', name: '反拍街角', category: 'groove', bars: 2, hint: '藍調色彩、搶在拍子前面', shape: '藍調音、搶拍、句尾長音', world: 'city',
    events: [[0, 2, 60, 0.7], [3, 3, 63, 0.76], [6, 2, 65, 0.7], [10, 2, 66, 0.64], [12, 3, 67, 0.8], [16, 1, 70, 0.6], [18, 2, 67, 0.7], [21, 3, 65, 0.72], [26, 5, 63, 0.66]] },

  // 問句
  { id: 's-why', name: '為什麼', category: 'question', bars: 1, hint: '四個音，往上問', shape: '四個音、停在導音（還沒到家）',
    events: [[0, 2, 64, 0.7], [2, 2, 65, 0.64], [4, 4, 67, 0.72], [10, 5, 71, 0.76]] },
  { id: 's-doorway', name: '門口的人', category: 'question', bars: 2, hint: '敲門、等一下、再問一次', shape: '句中休止、句尾停在第二級',
    events: [[0, 3, 60, 0.68], [4, 2, 64, 0.62], [6, 2, 67, 0.66], [8, 4, 69, 0.74], [14, 2, 67, 0.58], [16, 4, 72, 0.72], [20, 2, 74, 0.68], [24, 6, 74, 0.74]] },
  { id: 's-look-up', name: '抬頭', category: 'question', bars: 1, hint: '三步上樓，停在高處', shape: '很快的開頭、長長的懸著',
    events: [[0, 1, 62, 0.64], [1, 1, 64, 0.6], [2, 2, 67, 0.72], [4, 10, 74, 0.76]] },

  // 回答
  { id: 's-home', name: '回家', category: 'answer', bars: 2, hint: '一步一步走回主音', shape: '往下走、繞一下、穩穩落在主音',
    events: [[0, 2, 67, 0.72], [2, 2, 65, 0.64], [4, 4, 64, 0.7], [8, 2, 62, 0.64], [10, 2, 64, 0.6], [12, 4, 62, 0.66], [16, 10, 60, 0.74]] },
  { id: 's-nod', name: '點頭', category: 'answer', bars: 1, hint: '短短的回應', shape: '四個音、往下、落在主音',
    events: [[0, 3, 69, 0.68], [3, 1, 67, 0.58], [4, 4, 64, 0.7], [8, 6, 60, 0.72]] },
  { id: 's-at-ease', name: '安心', category: 'answer', bars: 4, hint: '四小節的回答主題', shape: '四小節、中間有長音、最後一小節整個停在主音',
    events: [[0, 4, 64, 0.66], [4, 4, 62, 0.6], [8, 4, 60, 0.64], [12, 4, 62, 0.6], [16, 6, 64, 0.7], [22, 2, 65, 0.58], [24, 8, 64, 0.66], [32, 4, 67, 0.7], [36, 2, 65, 0.6], [38, 2, 64, 0.58], [40, 4, 62, 0.64], [44, 4, 59, 0.6], [48, 12, 60, 0.7]] },

  // 低音
  { id: 's-underground-river', name: '地下河', category: 'bass', bars: 2, hint: '低音的流動', shape: '低音區、長短交錯', timbre: 'roundbass',
    events: [[0, 6, 36, 0.8], [6, 2, 43, 0.6], [8, 4, 45, 0.7], [12, 4, 43, 0.62], [16, 6, 41, 0.78], [22, 2, 40, 0.6], [24, 4, 38, 0.7], [28, 4, 43, 0.66]] },
  { id: 's-big-steps', name: '大步走', category: 'bass', bars: 1, hint: '每拍一步往上走', shape: '四分音符、穩定', timbre: 'roundbass',
    events: [[0, 4, 40, 0.76], [4, 4, 43, 0.64], [8, 4, 45, 0.7], [12, 4, 47, 0.64]] },
  { id: 's-heart-bass', name: '心臟低音', category: 'bass', bars: 1, hint: '怦怦，然後休息', shape: '低音、短促、後半很空', timbre: 'roundbass',
    events: [[0, 3, 33, 0.85], [3, 1, 33, 0.55], [8, 2, 40, 0.7], [12, 2, 38, 0.64]] },

  // 裝飾
  { id: 's-quill', name: '顫羽', category: 'ornament', bars: 1, hint: '繞著一個音轉', shape: '快速環繞、回到中心',
    events: [[0, 1, 76, 0.6], [1, 1, 77, 0.5], [2, 1, 76, 0.55], [3, 1, 74, 0.5], [4, 4, 76, 0.68], [10, 1, 79, 0.5], [11, 1, 77, 0.45], [12, 4, 76, 0.6]] },
  { id: 's-glide', name: '滑翔', category: 'ornament', bars: 1, hint: '兩個會滑的音', shape: '音高曲線、無重力的感覺', world: 'zerog',
    events: [[0, 6, 67, 0.7, [[0, 0], [4, 5], [6, 5]]], [8, 6, 72, 0.68, [[0, 0], [2, 0], [6, -3]]], [14, 2, 69, 0.52]] },
  { id: 's-stardust', name: '星屑', category: 'ornament', bars: 2, hint: '高處零星的閃光', shape: '高音、倚音、大片留白',
    events: [[2, 1, 84, 0.45], [3, 3, 83, 0.56], [9, 1, 88, 0.4], [10, 2, 86, 0.5], [20, 1, 79, 0.42], [21, 5, 81, 0.56]] },

  // 極簡
  { id: 's-three-stones', name: '三顆石頭', category: 'minimal', bars: 2, hint: '三個音', shape: '三個音、第二小節幾乎只有一個長音',
    events: [[0, 4, 64, 0.7], [6, 2, 67, 0.64], [16, 12, 62, 0.7]] },
  { id: 's-one-far', name: '一個音的遠方', category: 'minimal', bars: 1, hint: '同一個音的節奏', shape: '只有一個音高，靠節奏說話',
    events: [[0, 2, 67, 0.8], [4, 2, 67, 0.55], [6, 6, 67, 0.7]] },
  { id: 's-empty-room', name: '空房間', category: 'minimal', bars: 2, hint: '四個音，很多空間', shape: '四個音、每個之間都有長休止',
    events: [[0, 2, 72, 0.6], [12, 2, 71, 0.5], [16, 2, 67, 0.6], [26, 4, 64, 0.55]] },

  // 意外音程
  { id: 's-slope-cat', name: '斜坡上的貓', category: 'leap', bars: 1, hint: '三全音的小跳', shape: '三全音與半音，最後站在高處', world: 'planet',
    events: [[0, 2, 60, 0.7], [2, 2, 66, 0.7], [4, 4, 65, 0.66], [8, 2, 71, 0.72], [10, 5, 72, 0.7]] },
  { id: 's-mirror-maze', name: '鏡子迷宮', category: 'leap', bars: 2, hint: '全音音階，沒有家', shape: '全音音階、上去再繞回來', world: 'planet',
    events: [[0, 2, 60, 0.64], [2, 2, 62, 0.6], [4, 2, 64, 0.62], [6, 2, 66, 0.66], [8, 4, 68, 0.72], [12, 2, 70, 0.6], [16, 6, 66, 0.68], [24, 6, 62, 0.64]] },
  { id: 's-origami', name: '折紙', category: 'leap', bars: 1, hint: '大跳來回折', shape: '七度與六度的大跳、停在中間',
    events: [[0, 3, 60, 0.72], [3, 1, 71, 0.6], [6, 2, 64, 0.7], [8, 3, 74, 0.66], [11, 1, 62, 0.55], [12, 4, 65, 0.7]] },
  { id: 's-quarter-moon', name: '四分之一的月亮', category: 'leap', bars: 2, hint: '夾在琴鍵縫隙裡的音', shape: '微分音（四分之一音）、無重力', world: 'zerog',
    events: [[0, 4, 64, 0.66], [4, 4, 64.5, 0.62], [8, 8, 66, 0.7, [[0, 0], [6, -0.5], [8, -0.5]]], [20, 4, 63.5, 0.6], [24, 6, 62, 0.64]] },
];

export const seedById = (id: string) => SEEDS.find((s) => s.id === id);

/** A seed as a concrete melody line (stable note ids, so the same seed reads the same everywhere). */
export function seedMel(def: SeedDef): Mel {
  const notes = def.events.map(([s, l, p, v, curve], i) => {
    const dur = l * S;
    const c: CurvePoint[] | undefined = curve?.map(([o, st]) => ({ tickOffset: Math.min(dur, o * S), semitones: st }));
    return mkNote(s * S, dur, p, v, `${def.id}-${i + 1}`, c);
  });
  return { notes, lengthTicks: def.bars * 3840 };
}
