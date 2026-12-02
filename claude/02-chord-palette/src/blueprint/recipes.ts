/**
 * The progression library (pure data). Forty starting recipes from the Phase
 * 2.1 brief. Each one is a skeleton: chords as structured intervals with real
 * time, a suggested tempo, register, playing style and timbre. Nothing here is a
 * recording; `realize` turns a recipe into notes, and the result can be
 * transposed, re-voiced, recoloured and cut without changing the recipe.
 *
 * Notation (engineering only): chords separated by spaces; `X*2` lasts two
 * bars; `(X Y)` shares one bar equally. Every cell defaults to one 4/4 bar.
 * The shared benchmark recipes P01 / P03 / P08 / P11 / P12 / P19 keep exactly
 * the brief's skeleton and time.
 *
 * Names and moods are invitations, not claims. Style is a direction to explore,
 * not the recipe's only identity.
 */
import { TICKS_PER_BAR } from '@core/domain/types';
import type { PerfId } from '@core/harmony/performance';
import { parseChord, type ParsedChord } from './chords';
import { LIB01_DEFS } from './recipes-lib01';

export type Style =
  | 'pop' | 'jpop' | 'citypop' | 'rnb' | 'neosoul' | 'jazz' | 'blues' | 'funk'
  | 'classical' | 'cinematic' | 'ambient' | 'artpop' | 'experimental'
  // LIBRARY EXPANSION VOL. 01
  | 'gospel' | 'bossa' | 'latin' | 'rock' | 'impressionism' | 'minimalism' | 'game' | 'folk' | 'chamber' | 'electronic';

export const STYLE_NAMES: Record<Style, string> = {
  pop: '流行', jpop: '日系', citypop: '城市流行', rnb: 'R&B', neosoul: 'Neo Soul', jazz: '爵士', blues: '藍調爵士',
  funk: '放克', classical: '古典感', cinematic: '電影感', ambient: '氛圍', artpop: '藝術流行', experimental: '實驗',
  gospel: '福音', bossa: '巴薩諾瓦', latin: '拉丁', rock: '搖滾', impressionism: '印象派', minimalism: '極簡',
  game: '遊戲音樂', folk: '民謠', chamber: '室內樂', electronic: '電子',
};

export type Mood = 'lonely' | 'danger' | 'summer' | 'city' | 'tears' | 'dream' | 'room' | 'move'
  // LIBRARY EXPANSION VOL. 01
  | 'morning' | 'tale' | 'play';

/** Images to look for (several per recipe, allowed to contradict). One image is never one formula. */
export const MOOD_NAMES: Record<Mood, string> = {
  lonely: '明亮卻孤獨',
  danger: '優雅又危險',
  summer: '令人懷念的夏天',
  city: '深夜城市',
  tears: '快要哭出來',
  dream: '無法預測的夢',
  room: '安靜的房間',
  move: '想動起來',
  morning: '清晨出發',
  tale: '很久以前的故事',
  play: '一起玩耍',
};

export type Ending = 'loop' | 'cadence' | 'open';
/** Base recipes P01–P40 are DEFS; Library Expansion Vol. 01 adds LIB01_DEFS (recipes-lib01.ts). */

export interface RecipeChord extends ParsedChord {
  /** Offset and length inside the recipe (ticks). */
  start: number;
  dur: number;
}

export interface Recipe {
  id: string;
  version: number;
  name: string;
  style: Style;
  moods: Mood[];
  /** Musical centre, as written in the brief (engineering note). */
  center: string;
  /** Pitch class the recipe is written around (used when fitting it to a melody). */
  centerPc: number;
  tempo: number;
  chords: RecipeChord[];
  lengthTicks: number;
  ending: Ending;
  perf: PerfId;
  timbre: { harmony: string; bass: string };
  /** Register centre for the upper voices (MIDI). */
  register: number;
  /** 1 calm … 3 tense (used for filtering only). */
  tension: 1 | 2 | 3;
  /** What to listen for (engineering note, shown in the advanced view). */
  focus: string;
  /** Raw notation as written. */
  notation: string;
}

export interface Def {
  id: string; name: string; style: Style; moods: Mood[]; center: string; centerPc: number; notation: string;
  tempo: number; ending?: Ending; perf: PerfId; tension: 1 | 2 | 3; focus: string; register?: number;
  timbre?: { harmony: string; bass: string };
}

const TIMBRE: Record<Style, { harmony: string; bass: string }> = {
  pop: { harmony: 'felt', bass: 'roundbass' },
  jpop: { harmony: 'felt', bass: 'roundbass' },
  citypop: { harmony: 'amber', bass: 'roundbass' },
  rnb: { harmony: 'amber', bass: 'roundbass' },
  neosoul: { harmony: 'amber', bass: 'deep' },
  jazz: { harmony: 'amber', bass: 'roundbass' },
  blues: { harmony: 'amber', bass: 'roundbass' },
  funk: { harmony: 'amber', bass: 'roundbass' },
  classical: { harmony: 'felt', bass: 'roundbass' },
  cinematic: { harmony: 'velvet', bass: 'deep' },
  ambient: { harmony: 'mist', bass: 'deep' },
  artpop: { harmony: 'glass', bass: 'roundbass' },
  experimental: { harmony: 'lantern', bass: 'deep' },
  // LIBRARY EXPANSION VOL. 01 (base timbres only)
  gospel: { harmony: 'lantern', bass: 'roundbass' },
  bossa: { harmony: 'wood', bass: 'roundbass' },
  latin: { harmony: 'wood', bass: 'roundbass' },
  rock: { harmony: 'amber', bass: 'deep' },
  impressionism: { harmony: 'glass', bass: 'roundbass' },
  minimalism: { harmony: 'wood', bass: 'deep' },
  game: { harmony: 'gummy', bass: 'roundbass' },
  folk: { harmony: 'felt', bass: 'roundbass' },
  chamber: { harmony: 'velvet', bass: 'roundbass' },
  electronic: { harmony: 'mist', bass: 'deep' },
};

const DEFS: Def[] = [
  { id: 'P01', name: '開窗', style: 'pop', moods: ['lonely', 'summer'], center: 'C', centerPc: 0, notation: 'C G Am F', tempo: 92, perf: 'ripple', tension: 1, focus: 'I–V–vi–IV，循環核心基準' },
  { id: 'P02', name: '舊照片', style: 'pop', moods: ['summer', 'tears'], center: 'C', centerPc: 0, notation: 'C Am F G', tempo: 80, perf: 'rain', tension: 1, focus: 'I–vi–IV–V，經典抒情' },
  { id: 'P03', name: '獨行', style: 'pop', moods: ['lonely', 'tears'], center: 'A minor / C', centerPc: 9, notation: 'Am F C G', tempo: 88, perf: 'ripple', tension: 1, focus: '同 P01 旋轉起點，感受重心' },
  { id: 'P04', name: '歸途', style: 'pop', moods: ['room', 'summer'], center: 'C', centerPc: 0, notation: 'C F G C', tempo: 84, ending: 'cadence', perf: 'held', tension: 1, focus: 'I–IV–V–I，收束基準' },
  { id: 'P05', name: '小小旅程', style: 'pop', moods: ['summer', 'room'], center: 'C', centerPc: 0, notation: 'C G/B Am Em/G F C/E Dm G', tempo: 76, perf: 'rain', tension: 1, focus: '卡農變體，下行低音 C B A G F E D G' },
  { id: 'P06', name: '無聲的告白', style: 'pop', moods: ['tears', 'lonely'], center: 'C', centerPc: 0, notation: 'Cadd9 G/B Am7 Fmaj7', tempo: 78, perf: 'rain', tension: 1, focus: '延伸音與低音連接，不只是三和弦' },
  { id: 'P07', name: '相反的季節', style: 'pop', moods: ['tears', 'summer'], center: 'C', centerPc: 0, notation: 'C Em F Fm', tempo: 80, perf: 'held', tension: 2, focus: '借用小四級；循環回 C' },
  { id: 'P08', name: '青春的陰影', style: 'jpop', moods: ['tears', 'lonely'], center: 'C', centerPc: 0, notation: 'F G Em Am', tempo: 96, perf: 'ripple', tension: 1, focus: '王道 IV–V–iii–vi' },
  { id: 'P09', name: '燃燒的天空', style: 'jpop', moods: ['summer', 'tears'], center: 'C', centerPc: 0, notation: 'Fmaj7 G7 Em7 Am7 Dm7 G7 Cmaj7*2', tempo: 92, ending: 'cadence', perf: 'ripple', tension: 2, focus: '4536251 的延伸版，收束' },
  { id: 'P10', name: '未寄出的信', style: 'jpop', moods: ['tears', 'move'], center: 'A minor / C', centerPc: 9, notation: 'Am F G C', tempo: 100, perf: 'cut', tension: 1, focus: 'vi–IV–V–I，常見小室型' },
  { id: 'P11', name: '深夜散步', style: 'citypop', moods: ['city', 'danger'], center: 'C / A minor', centerPc: 0, notation: 'Fmaj7 E7 Am7 C7', tempo: 90, perf: 'swing', tension: 2, focus: '丸之內類四格簡化，C7 循環指向 F' },
  { id: 'P12', name: '都會迴廊', style: 'citypop', moods: ['city', 'lonely'], center: 'C / A minor', centerPc: 0, notation: 'Fmaj7 E7 Am7*2 (Gm7 C7)', tempo: 90, perf: 'swing', tension: 2, focus: '五和弦事件版本，Gm7–C7 回 F' },
  { id: 'P13', name: '星光未眠', style: 'jpop', moods: ['tears', 'city'], center: 'C', centerPc: 0, notation: 'Fmaj7 G7 E7 Am7', tempo: 94, perf: 'ripple', tension: 2, focus: 'E7 的 G# 推向 A，與 P08 比較' },
  { id: 'P14', name: '路燈之下', style: 'rnb', moods: ['city', 'room'], center: 'C', centerPc: 0, notation: 'Dm9 G13 Cmaj9 Am9', tempo: 78, perf: 'swing', tension: 2, focus: '延伸和聲與圓滑聲部' },
  { id: 'P15', name: '絲絨', style: 'neosoul', moods: ['danger', 'city'], center: 'A minor', centerPc: 9, notation: 'Am9 Dm9 Fmaj7 E7(b9)', tempo: 76, perf: 'swing', tension: 3, focus: '小調張力與 G#、F 共存' },
  { id: 'P16', name: '慢舞', style: 'neosoul', moods: ['tears', 'room'], center: 'C', centerPc: 0, notation: 'Cmaj9 Em7 Fmaj9 Fm9', tempo: 72, perf: 'breath', tension: 2, focus: '小四級色彩、共同音保留' },
  { id: 'P17', name: '微醺', style: 'neosoul', moods: ['danger', 'city'], center: 'D minor', centerPc: 2, notation: 'Dm9 G13 Cm9 F13', tempo: 80, perf: 'swing', tension: 2, focus: '非單一音階的局部 ii–V 色彩，循環接縫需調校' },
  { id: 'P18', name: '柔軟的稜角', style: 'rnb', moods: ['summer', 'city'], center: 'C', centerPc: 0, notation: 'Cmaj7 A7 Dm7 G7', tempo: 84, perf: 'swing', tension: 2, focus: '次屬 A7，重回 C' },
  { id: 'P19', name: '溫柔的歸途', style: 'jazz', moods: ['room', 'city'], center: 'C', centerPc: 0, notation: 'Dm7 G7 Cmaj7*2', tempo: 88, ending: 'cadence', perf: 'swing', tension: 1, focus: '大調 ii–V–I' },
  { id: 'P20', name: '雨夜回家', style: 'jazz', moods: ['danger', 'tears'], center: 'A minor', centerPc: 9, notation: 'Bm7b5 E7(b9) Am6*2', tempo: 80, ending: 'cadence', perf: 'rain', tension: 3, focus: '小調 iiø–V–i，Am6 的 F# 是色彩選擇' },
  { id: 'P21', name: '轉個彎', style: 'jazz', moods: ['city', 'summer'], center: 'C', centerPc: 0, notation: 'Cmaj7 Am7 Dm7 G7', tempo: 96, perf: 'swing', tension: 1, focus: 'I–vi–ii–V turnaround' },
  { id: 'P22', name: '穿過巷口', style: 'jazz', moods: ['city', 'danger'], center: 'C', centerPc: 0, notation: 'Em7 A7 Dm7 G7', tempo: 100, perf: 'swing', tension: 2, focus: 'iii–VI7–ii–V，循環或另加 Cmaj7 收束' },
  { id: 'P23', name: '玻璃門', style: 'jazz', moods: ['danger', 'room'], center: 'C', centerPc: 0, notation: 'Dm7 Db7 Cmaj7*2', tempo: 84, ending: 'cadence', perf: 'held', tension: 2, focus: 'G7 的三全音替代，Db7 至 C' },
  { id: 'P24', name: '週末散步', style: 'blues', moods: ['move', 'summer'], center: 'C', centerPc: 0, notation: 'C7 F7 C7 C7 F7 F7 C7 A7 Dm7 G7 C7 (Dm7 G7)', tempo: 108, perf: 'swing', tension: 2, focus: '12 小節 jazz-blues 變體，末小節兩和弦' },
  { id: 'P25', name: '海岸公路', style: 'citypop', moods: ['summer', 'city'], center: 'C', centerPc: 0, notation: 'Cmaj7 Bm7b5 E7 Am7 Dm7 G7 Cmaj7 G7', tempo: 104, perf: 'cut', tension: 2, focus: '相對小調 ii–V、回歸' },
  { id: 'P26', name: '霓虹雨', style: 'citypop', moods: ['city', 'tears'], center: 'A minor', centerPc: 9, notation: 'Am7 D7 Gmaj7 Cmaj7 Fmaj7 Bm7b5 E7 Am7', tempo: 98, perf: 'ripple', tension: 2, focus: '跨中心色彩與五度關係，不全屬 A 自然小調' },
  { id: 'P27', name: '跳躍的影子', style: 'funk', moods: ['move'], center: 'D Dorian', centerPc: 2, notation: 'Dm7 G7 Dm7 G7', tempo: 104, perf: 'cut', tension: 1, focus: 'Dorian vamp，B 自然音；律動比換和弦重要' },
  { id: 'P28', name: '同一條街', style: 'funk', moods: ['move', 'city'], center: 'C dominant', centerPc: 0, notation: 'C9 C9 F9 C9', tempo: 100, perf: 'cut', tension: 2, focus: '藍調/放克屬七色彩，不硬套 C 大調' },
  { id: 'P29', name: '慢慢降落', style: 'classical', moods: ['room', 'summer'], center: 'C', centerPc: 0, notation: 'C G/B Am C/G F C/E Dm G', tempo: 72, perf: 'rain', tension: 1, focus: '低音階梯 C B A G F E D G' },
  { id: 'P30', name: '古老的房間', style: 'classical', moods: ['danger', 'tears'], center: 'A minor', centerPc: 9, notation: 'Am G F E', tempo: 84, perf: 'held', tension: 2, focus: 'Andalusian-type i–bVII–bVI–V，G# 來自 E' },
  { id: 'P31', name: '再見之前', style: 'classical', moods: ['room'], center: 'C', centerPc: 0, notation: 'C Dm/F G7 C', tempo: 76, ending: 'cadence', perf: 'held', tension: 1, focus: '前屬、屬、主的收束，低音轉位' },
  { id: 'P32', name: '第一束光', style: 'cinematic', moods: ['dream', 'lonely'], center: 'C', centerPc: 0, notation: 'C Ab Eb Bb', tempo: 72, perf: 'breath', tension: 2, focus: '混合調式色彩，非固定 C 大調' },
  { id: 'P33', name: '巨大的海', style: 'cinematic', moods: ['tears', 'danger'], center: 'A minor', centerPc: 9, notation: 'Am F Dm E7', tempo: 70, perf: 'ripple', tension: 2, focus: '較明確的小調張力與收束循環' },
  { id: 'P34', name: '空中花園', style: 'cinematic', moods: ['dream', 'lonely'], center: 'C', centerPc: 0, notation: 'Cadd9 Em/B Fmaj7/A Gsus4', tempo: 74, ending: 'open', perf: 'rain', tension: 2, focus: '低音 C B A G，停在懸念' },
  { id: 'P35', name: '長長的呼吸', style: 'ambient', moods: ['room', 'dream'], center: 'C', centerPc: 0, notation: 'Cmaj9*2 Fmaj7(#11)*2', tempo: 66, perf: 'breath', tension: 1, focus: '緩慢音群，避免過密低頻', register: 66 },
  { id: 'P36', name: '無重力', style: 'ambient', moods: ['dream', 'room'], center: 'D Dorian', centerPc: 2, notation: 'Dm11*2 Em7/D*2', tempo: 66, perf: 'breath', tension: 1, focus: 'D 持續低音、B 自然音，探索漂浮感', register: 66 },
  { id: 'P37', name: '門沒有打開', style: 'artpop', moods: ['dream', 'danger'], center: 'C', centerPc: 0, notation: 'Cmaj7 Fm6 C/E Abmaj7', tempo: 80, ending: 'open', perf: 'sparse', tension: 2, focus: '借用和聲、色彩轉折；不強制收束' },
  { id: 'P38', name: '奇怪的舞會', style: 'artpop', moods: ['dream', 'move'], center: 'C / A minor', centerPc: 9, notation: 'Am Bbmaj7 E7 Fmaj7', tempo: 96, perf: 'cut', tension: 3, focus: '半音鄰接、意外收束' },
  { id: 'P39', name: '迷宮', style: 'experimental', moods: ['danger', 'dream'], center: 'E Phrygian', centerPc: 4, notation: 'Em F/E Dm/E Em', tempo: 84, perf: 'sparse', tension: 3, focus: 'E pedal，半音摩擦可保留' },
  { id: 'P40', name: '平行的玻璃', style: 'experimental', moods: ['dream'], center: 'C anchor', centerPc: 0, notation: 'Cq Dq Ebq Cq', tempo: 76, perf: 'held', tension: 3, focus: '四度疊置音群，不假裝功能和聲' },
];

/** Parse the notation into timed chords. Throws on a symbol it does not know. */
export function parseNotation(notation: string): { chords: RecipeChord[]; lengthTicks: number } {
  // a shared bar may hold chords with their own brackets: (E7(#9) A7)
  const tokens = notation.match(/\((?:[^()]|\([^()]*\))*\)|\S+/g) ?? [];
  const chords: RecipeChord[] = [];
  let t = 0;
  for (const tok of tokens) {
    if (tok.startsWith('(')) {
      const inner = tok.slice(1, -1).trim().split(/\s+/);
      const each = TICKS_PER_BAR / inner.length;
      inner.forEach((sym, i) => chords.push({ ...parseChord(sym), start: t + i * each, dur: each }));
      t += TICKS_PER_BAR;
      continue;
    }
    const [sym, mul] = tok.split('*');
    const bars = mul ? Number(mul) : 1;
    chords.push({ ...parseChord(sym), start: t, dur: bars * TICKS_PER_BAR });
    t += bars * TICKS_PER_BAR;
  }
  return { chords, lengthTicks: t };
}

export const RECIPES: Recipe[] = [...DEFS, ...LIB01_DEFS].map((d) => {
  const { chords, lengthTicks } = parseNotation(d.notation);
  return {
    id: d.id, version: 1, name: d.name, style: d.style, moods: d.moods, center: d.center, centerPc: d.centerPc, tempo: d.tempo,
    chords, lengthTicks, ending: d.ending ?? 'loop', perf: d.perf, timbre: d.timbre ?? TIMBRE[d.style], register: d.register ?? 62,
    tension: d.tension, focus: d.focus, notation: d.notation,
  };
});

export const recipeById = (id: string): Recipe | undefined => RECIPES.find((r) => r.id === id);
export const barsOf = (r: { lengthTicks: number }) => r.lengthTicks / TICKS_PER_BAR;

/** Shared A/B benchmark recipes: their skeleton and time are never changed by this track. */
export const BENCHMARK = ['P01', 'P03', 'P08', 'P11', 'P12', 'P19'];
