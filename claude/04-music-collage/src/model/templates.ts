/**
 * Layouts: real arrangements built from the user's seeds, not labels. Every layout
 * places whole blocks in sections (A, A′, A″ … mapped to the seeds the user has) and
 * then ERASES some players per section — the same reversible erase the user has, so
 * anything a layout decided can be restored.
 *
 * Seeds of different lengths are never cut: each section takes its block's length.
 * With fewer seeds than the layout names, A′ / A″ fall back to the seeds there are.
 */
import { BAR, type Block, type Role, type Song } from './types';
import { addSection, layout, newSong, placeBlock, setErased, setTransition, type SectionSpan } from './song';
import type { TransitionKind } from './types';

/** Which players sound in a section: a role list, 'all', or a role list with 'fragment' = only the first half. */
type Who = Role[] | 'all';

interface Step {
  /** Index into the seeds (0 = A, 1 = A′, 2 = A″). */
  seed: number;
  title: string;
  who: Who;
  /** Players that only come in halfway (低音晚點來 etc.). */
  late?: Role[];
  /** Players that leave halfway (逐漸退場). */
  early?: Role[];
  gain?: number;
}

export interface LayoutDef {
  id: string;
  name: string;
  /** What it feels like, in plain words. */
  feel: string;
  steps: Step[];
  /** Seam effects: [after step index, kind, beats]. */
  seams?: Array<[number, TransitionKind, number]>;
  tier: 'p0' | 'p1';
}

const H: Role[] = ['harmony'];
const HM: Role[] = ['harmony', 'melody'];
const HMB: Role[] = ['harmony', 'melody', 'bass'];
const NO_DRUMS: Role[] = ['harmony', 'melody', 'bass', 'response', 'other', 'unknown'];

export const LAYOUTS: LayoutDef[] = [
  {
    id: 'journey', name: '小小旅程', feel: '變化之後回到最初', tier: 'p0',
    steps: [
      { seed: 0, title: '出發', who: HM },
      { seed: 1, title: '走遠', who: NO_DRUMS },
      { seed: 2, title: '轉彎', who: 'all' },
      { seed: 0, title: '回家', who: HMB, early: ['bass'] },
    ],
    seams: [[2, 'fadeout', 2]],
  },
  {
    id: 'awakening', name: '逐漸甦醒', feel: '同一段重複，一層一層醒過來', tier: 'p0',
    steps: [
      { seed: 0, title: '還在睡', who: H },
      { seed: 0, title: '睜開眼', who: HM, late: ['bass'] },
      { seed: 1, title: '起身', who: NO_DRUMS, late: ['drums'] },
      { seed: 2, title: '醒了', who: 'all' },
    ],
    seams: [[0, 'fadein', 4]],
  },
  {
    id: 'lingering', name: '捨不得結束', feel: '回憶與餘韻', tier: 'p0',
    steps: [
      { seed: 1, title: '想起', who: HM },
      { seed: 0, title: '那時候', who: NO_DRUMS },
      { seed: 2, title: '最亮的地方', who: 'all' },
      { seed: 1, title: '慢慢放下', who: HM, early: ['melody'] },
    ],
    seams: [[2, 'breath', 2]],
  },
  {
    id: 'dialogue', name: '一問一答', feel: '同一個問題，兩種不同的回答', tier: 'p0',
    steps: [
      { seed: 0, title: '問', who: HM },
      { seed: 1, title: '答', who: 'all' },
      { seed: 0, title: '再問', who: HM },
      { seed: 2, title: '另一個答案', who: 'all' },
    ],
  },
  {
    id: 'spiral', name: '螺旋', feel: '主題回來時，每次都更豐富一點', tier: 'p0',
    steps: [
      { seed: 0, title: '主題', who: HM },
      { seed: 1, title: '繞出去', who: HMB },
      { seed: 0, title: '主題・更多人', who: 'all' },
      { seed: 2, title: '更高的一圈', who: 'all', gain: 1.1 },
    ],
    seams: [[1, 'fill', 2]],
  },
  {
    id: 'monologue', name: '獨白', feel: '同一個主題，靠樂手進出發展', tier: 'p0',
    steps: [
      { seed: 0, title: '一個人', who: ['melody'] },
      { seed: 0, title: '有人陪', who: HM },
      { seed: 0, title: '大家都來了', who: 'all' },
      { seed: 0, title: '又剩下自己', who: HM, early: ['harmony'] },
    ],
    seams: [[2, 'hush', 2]],
  },
  // ── P1: longer stories ──
  {
    id: 'pop', name: '經典流行', feel: '前奏、主歌、副歌、再一次、尾奏', tier: 'p1',
    steps: [
      { seed: 0, title: '前奏', who: H },
      { seed: 0, title: '主歌', who: HMB },
      { seed: 1, title: '副歌', who: 'all' },
      { seed: 0, title: '第二段主歌', who: NO_DRUMS, late: ['drums'] },
      { seed: 1, title: '副歌', who: 'all' },
      { seed: 2, title: '橋段', who: HM },
      { seed: 1, title: '最後的副歌', who: 'all', gain: 1.08 },
      { seed: 0, title: '尾奏', who: H },
    ],
    seams: [[1, 'fill', 2], [5, 'breath', 2], [6, 'fadeout', 4]],
  },
  {
    id: 'theme-wander', name: '主題、即興、回歸', feel: '先說清楚，再走開去玩，最後回來', tier: 'p1',
    steps: [
      { seed: 0, title: '主題', who: HMB },
      { seed: 1, title: '走開', who: ['harmony', 'bass', 'drums'] },
      { seed: 2, title: '玩得更遠', who: 'all' },
      { seed: 1, title: '想回來', who: NO_DRUMS },
      { seed: 0, title: '主題回來', who: HMB },
    ],
    seams: [[3, 'breath', 1]],
  },
  {
    id: 'waves', name: '海浪', feel: '一波起、一波落，再起一次', tier: 'p1',
    steps: [
      { seed: 0, title: '平靜', who: H },
      { seed: 1, title: '湧起', who: 'all' },
      { seed: 0, title: '退去', who: HM },
      { seed: 2, title: '更大的浪', who: 'all', gain: 1.1 },
      { seed: 0, title: '沙灘', who: H },
    ],
    seams: [[0, 'fadein', 4], [1, 'fadeout', 4], [3, 'fadeout', 4]],
  },
  {
    id: 'film', name: '電影旅程', feel: '遠景、出發、危機、高潮、片尾', tier: 'p1',
    steps: [
      { seed: 0, title: '遠景', who: H, gain: 0.85 },
      { seed: 0, title: '出發', who: HMB },
      { seed: 2, title: '危機', who: ['harmony', 'bass', 'drums'] },
      { seed: 1, title: '高潮', who: 'all', gain: 1.1 },
      { seed: 0, title: '片尾', who: HM, early: ['melody'] },
    ],
    seams: [[0, 'fadein', 4], [2, 'hush', 1], [3, 'fadeout', 4]],
  },
  {
    id: 'dream', name: '夢境', feel: '輕、慢、不確定，像要醒又沒醒', tier: 'p1',
    steps: [
      { seed: 1, title: '入夢', who: H, gain: 0.8 },
      { seed: 2, title: '漂浮', who: HM, gain: 0.85 },
      { seed: 0, title: '快醒了', who: ['melody'], gain: 0.8 },
      { seed: 2, title: '又睡著', who: H, gain: 0.75 },
    ],
    seams: [[0, 'fadein', 4], [1, 'breath', 2], [2, 'fadeout', 4]],
  },
  {
    id: 'unfinished', name: '未完成的故事', feel: '最後停在問句上', tier: 'p1',
    steps: [
      { seed: 0, title: '開始說', who: HM },
      { seed: 1, title: '說得更多', who: 'all' },
      { seed: 2, title: '說到一半', who: HMB, early: ['bass', 'harmony'] },
    ],
  },
  {
    id: 'vanishing', name: '逐漸消失', feel: '一開始就很滿，然後一個一個離開', tier: 'p1',
    steps: [
      { seed: 0, title: '全部', who: 'all' },
      { seed: 1, title: '鼓先走', who: NO_DRUMS },
      { seed: 2, title: '低音也走了', who: HM },
      { seed: 0, title: '最後一個聲音', who: ['melody'], early: ['melody'] },
    ],
    seams: [[2, 'fadeout', 4]],
  },
];

export const layoutById = (id: string) => LAYOUTS.find((l) => l.id === id) ?? null;

const seedFor = (seeds: Block[], i: number) => seeds[Math.min(i, seeds.length - 1)];

/** Apply a step's "who sounds" to one section by erasing the others (reversible). */
function sculptStep(s: Song, sp: SectionSpan, step: Step): Song {
  let song = s;
  const len = sp.end - sp.start;
  const halfLen = Math.round(len / 2 / BAR) * BAR || Math.round(len / 2);
  const half = sp.start + halfLen;
  for (const lane of song.lanes) {
    const on = step.who === 'all' || step.who.includes(lane.role) || (lane.role === 'unknown' && step.who !== H && step.who.length > 2);
    if (!on && !step.late?.includes(lane.role)) song = setErased(song, [lane.id], sp.start, sp.end, true);
    else if (step.late?.includes(lane.role)) song = setErased(song, [lane.id], sp.start, half, true);
    if (step.early?.includes(lane.role)) song = setErased(song, [lane.id], half, sp.end, true);
  }
  return song;
}

/** Build a song from a layout and the seeds (A = seeds[0] …). */
export function buildLayout(def: LayoutDef, seeds: Block[], base?: Partial<Song>): Song {
  let s = { ...newSong(base?.title ?? def.name, base?.tempoBpm ?? seeds[0]?.tempoBpm ?? 100), ...(base ?? {}), sections: [], clips: [], transitions: [], lanes: base?.lanes ?? [] } as Song;
  if (!seeds.length) return s;
  s.seedIds = seeds.map((b) => b.id);
  s.themeId = seeds[0].id;
  for (const step of def.steps) {
    const b = seedFor(seeds, step.seed);
    const r = addSection(s, { title: step.title, lengthTicks: b.lengthTicks });
    s = r.song;
    s = placeBlock(s, b, r.sectionId, 0).song;
    if (step.gain) s = { ...s, sections: s.sections.map((x) => (x.id === r.sectionId ? { ...x, gain: step.gain! } : x)) };
  }
  const lay = layout(s);
  def.steps.forEach((step, i) => { s = sculptStep(s, lay[i], step); });
  for (const [after, kind, beats] of def.seams ?? []) {
    const sec = s.sections[after];
    if (!sec || after >= s.sections.length - 1) continue;
    if (kind === 'fill' && !s.lanes.some((l) => l.role === 'drums')) continue;
    s = setTransition(s, sec.id, kind, beats);
  }
  return s;
}

/** Seeds a layout uses, as letters for the card: "A → A′ → A″ → A". */
export function layoutLetters(def: LayoutDef, seedCount: number): string {
  const names = ['A', 'A′', 'A″', 'A‴'];
  return def.steps.map((st) => names[Math.min(st.seed, Math.max(0, seedCount - 1))]).join(' → ');
}

export function layoutBars(def: LayoutDef, seeds: Block[]): number {
  if (!seeds.length) return 0;
  return def.steps.reduce((n, st) => n + seedFor(seeds, st.seed).lengthTicks, 0) / BAR;
}
