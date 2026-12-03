/**
 * WIZARD 我的第一首作品: the flow as data (separate from the UI and the audio), so the
 * steps can be reused later. The wizard edits the SAME song as the Studio; its own state
 * is only "where am I" and is kept with the song (namespaced extension) for 續玩.
 */
export type Entry = 'grow' | 'pieces' | 'loop' | 'story';
export const WIZ_EXT = 'claude.wild-composer.collage-wizard';

export interface WizState { step: number; entry: Entry; seeds: string[]; done: number[] }

export const ENTRIES: Array<{ id: Entry; title: string; hint: string }> = [
  { id: 'grow', title: '我有一段喜歡的音樂，想讓它長大', hint: '最常見：一段四小節，長成一首有開始、變化、結束的小曲' },
  { id: 'pieces', title: '我有好幾個片段，不知道怎麼拼在一起', hint: '兩三段素材，排出順序和接法' },
  { id: 'loop', title: '我有一個完整 loop，想讓它有起伏', hint: '同一段鋪開，再擦掉一些樂手' },
  { id: 'story', title: '我想從一個音樂故事開始', hint: '先選故事的形狀，再放進素材' },
];

export const STEPS: Array<{ q: string; hint: string; skippable: boolean }> = [
  { q: '哪段最讓你心動？', hint: '一段一段聽，挑一到三段。第一段是主角。', skippable: false },
  { q: '想讓它怎麼長大？', hint: '三種排法，每種都可以先聽。', skippable: false },
  { q: '哪裡想再聽一次？', hint: '複製一段、讓旋律變一點、或讓開頭的主題回來。', skippable: true },
  { q: '哪些樂手要出場？', hint: '一段一段決定誰出聲、誰休息。也可以請鼓手加入。', skippable: true },
  { q: '想加入自己的旋律嗎？', hint: '帶去 01 畫一段旋律，畫好再帶回來。原本的作品不會變。', skippable: true },
  { q: '這兩段接得舒服嗎？', hint: '聽聽接縫，選一種接法，或維持原樣。', skippable: true },
  { q: '想在哪裡結束？', hint: '從頭到尾聽一次，修一修結尾。', skippable: true },
  { q: '給它一個名字', hint: '存起來、備份、輸出聲音。之後還可以回 Studio 繼續。', skippable: false },
];

/** Three layouts to offer first, by entry; 「重抽」 shows the next three. */
export const LAYOUT_PICKS: Record<Entry, string[][]> = {
  grow: [['journey', 'awakening', 'lingering'], ['dialogue', 'spiral', 'monologue']],
  pieces: [['journey', 'dialogue', 'spiral'], ['awakening', 'lingering', 'monologue']],
  loop: [['awakening', 'monologue', 'lingering'], ['journey', 'spiral', 'dialogue']],
  story: [['journey', 'lingering', 'awakening'], ['film', 'dream', 'unfinished']],
};

export function wizOf(ext: Record<string, unknown> | undefined): WizState | null {
  const w = ext?.[WIZ_EXT] as Partial<WizState> | undefined;
  if (!w || typeof w.step !== 'number' || !w.entry) return null;
  return { step: Math.max(0, Math.min(STEPS.length - 1, w.step)), entry: w.entry, seeds: Array.isArray(w.seeds) ? w.seeds : [], done: Array.isArray(w.done) ? w.done : [] };
}
