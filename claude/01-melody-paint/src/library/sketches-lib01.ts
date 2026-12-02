/**
 * LIBRARY EXPANSION VOL. 01 — melody sketches (底稿 in 01).
 *
 * Each sketch is a time structure, not a grid: where the phrases sit, where
 * one answers another, what repeats, where the silence is and how it ends.
 * Sections are fractions of the clip (see domain/sketch.ts); the demo uses a
 * personality (existing wiring). `SKETCH_STRATEGY` additionally suggests a
 * lib-01 dice strategy per section (optional wiring; null = keep the demo).
 */
import type { Sketch } from '../domain/sketch';
import type { MaterialMeta, Mood, Style, Use, Character } from './meta';
import { LIB_VOLUME } from './meta';

export const LIB01_SKETCHES: Sketch[] = [
  { id: 'l1-sentence', name: '一句完整的話', hint: '一個想法、再說一次，接著拆開加快，最後收尾', sections: [
    { from: 0, to: 0.25, label: '想法', kind: 'lead', demo: { personality: 'hop', density: 0.5 } },
    { from: 0.25, to: 0.5, label: '再說一次', kind: 'lead', demo: { personality: 'hop', density: 0.5 } },
    { from: 0.5, to: 0.8, label: '拆開加快', kind: 'lead', demo: { personality: 'run', density: 0.7 } },
    { from: 0.8, to: 1, label: '句尾', kind: 'lead', demo: { personality: 'sigh', density: 0.3 } },
  ] },
  { id: 'l1-period', name: '前句與後句', hint: '前句停在半空，換口氣，後句用同樣的開頭走回家', sections: [
    { from: 0, to: 0.4, label: '前句', kind: 'lead', demo: { personality: 'unfinished', density: 0.5 } },
    { from: 0.4, to: 0.5, label: '換氣', kind: 'rest' },
    { from: 0.5, to: 0.875, label: '後句', kind: 'lead', demo: { personality: 'sigh', density: 0.45 } },
    { from: 0.875, to: 1, label: '餘韻', kind: 'rest' },
  ] },
  { id: 'l1-aaba', name: '三段歌', hint: '同一段唱兩次，中間換個風景，最後再回到熟悉的那段', sections: [
    { from: 0, to: 0.25, label: 'A', kind: 'lead', demo: { personality: 'wander', density: 0.5 } },
    { from: 0.25, to: 0.5, label: 'A 再一次', kind: 'lead', demo: { personality: 'wander', density: 0.5 } },
    { from: 0.5, to: 0.75, label: 'B 換風景', kind: 'lead', demo: { personality: 'gaze', density: 0.6 } },
    { from: 0.75, to: 1, label: 'A 回來', kind: 'lead', demo: { personality: 'wander', density: 0.4 } },
  ] },
  { id: 'l1-call-response', name: '領唱與大家', hint: '一個人先唱一句，大家短短回一句，越來越熱鬧', sections: [
    { from: 0, to: 0.2, label: '領', kind: 'lead', demo: { personality: 'hop', density: 0.5 } },
    { from: 0.2, to: 0.33, label: '大家', kind: 'answer', demo: { personality: 'hop', density: 0.4, role: 'answer' } },
    { from: 0.33, to: 0.53, label: '領', kind: 'lead', demo: { personality: 'wander', density: 0.6 } },
    { from: 0.53, to: 0.66, label: '大家', kind: 'answer', demo: { personality: 'hop', density: 0.5, role: 'answer' } },
    { from: 0.66, to: 0.86, label: '領', kind: 'lead', demo: { personality: 'run', density: 0.7 } },
    { from: 0.86, to: 1, label: '大家一起收', kind: 'answer', demo: { personality: 'sigh', density: 0.4, role: 'answer' } },
  ] },
  { id: 'l1-build-release', name: '推到高點再放下', hint: '從安靜慢慢推上去，短短的高點，然後放鬆落地', sections: [
    { from: 0, to: 0.2, label: '安靜', kind: 'lead', demo: { personality: 'breathe', density: 0.2 } },
    { from: 0.2, to: 0.45, label: '多一點', kind: 'lead', demo: { personality: 'hesitate', density: 0.45 } },
    { from: 0.45, to: 0.7, label: '推上去', kind: 'lead', demo: { personality: 'run', density: 0.75 } },
    { from: 0.7, to: 0.8, label: '高點', kind: 'lead', demo: { personality: 'gaze', density: 0.85 } },
    { from: 0.8, to: 1, label: '放下', kind: 'lead', demo: { personality: 'sigh', density: 0.3 } },
  ] },
  { id: 'l1-coda', name: '尾聲與留白', hint: '主句說完就收，留下一段安靜，最後遠遠回一聲', sections: [
    { from: 0, to: 0.45, label: '主句', kind: 'lead', demo: { personality: 'wave', density: 0.5 } },
    { from: 0.45, to: 0.65, label: '收尾', kind: 'lead', demo: { personality: 'sigh', density: 0.4 } },
    { from: 0.65, to: 0.85, label: '留白', kind: 'rest' },
    { from: 0.85, to: 1, label: '遠遠一聲', kind: 'answer', demo: { personality: 'breathe', density: 0.15, role: 'answer' } },
  ] },
  { id: 'l1-rondo', name: '迴旋', hint: '熟悉的段落一次次回來，中間夾著不同的小插曲', sections: [
    { from: 0, to: 0.2, label: 'A', kind: 'lead', demo: { personality: 'hop', density: 0.5 } },
    { from: 0.2, to: 0.4, label: '插曲一', kind: 'lead', demo: { personality: 'wave', density: 0.4 } },
    { from: 0.4, to: 0.6, label: 'A', kind: 'lead', demo: { personality: 'hop', density: 0.5 } },
    { from: 0.6, to: 0.8, label: '插曲二', kind: 'lead', demo: { personality: 'fall', density: 0.7 } },
    { from: 0.8, to: 1, label: 'A 收尾', kind: 'lead', demo: { personality: 'hop', density: 0.45 } },
  ] },
  { id: 'l1-arch', name: '拱橋', hint: '一路往上爬到橋頂，停一口氣，再慢慢走下來', sections: [
    { from: 0, to: 0.35, label: '上坡', kind: 'lead', demo: { personality: 'gaze', density: 0.5 } },
    { from: 0.35, to: 0.5, label: '橋頂', kind: 'lead', demo: { personality: 'run', density: 0.7 } },
    { from: 0.5, to: 0.5625, label: '換氣', kind: 'rest' },
    { from: 0.5625, to: 1, label: '下坡', kind: 'lead', demo: { personality: 'sigh', density: 0.4 } },
  ] },
];

/** Optional per-section lib-01 dice strategy (same order as `sections`); null keeps the personality demo. */
export const SKETCH_STRATEGY: Record<string, Array<string | null>> = {
  'l1-sentence': ['l1-strong-motif', 'l1-same-rhythm', 'l1-expand', 'l1-cadence'],
  'l1-period': ['l1-tail-change', null, 'l1-cadence', null],
  'l1-aaba': ['l1-strong-motif', 'l1-tail-change', 'l1-expand', 'l1-cadence'],
  'l1-call-response': ['l1-speech', 'l1-call-echo', 'l1-speech', 'l1-call-echo', 'l1-accent-shift', 'l1-cadence'],
  'l1-build-release': ['l1-rests', 'l1-same-rhythm', 'l1-expand', 'l1-gap-fill', 'l1-contract'],
  'l1-coda': ['l1-passing', 'l1-cadence', null, 'l1-rests'],
  'l1-rondo': ['l1-strong-motif', 'l1-same-pitches', 'l1-strong-motif', 'l1-odd-groups', 'l1-cadence'],
  'l1-arch': ['l1-gap-fill', 'l1-tension', null, 'l1-contract'],
};

type Row = [styles: Style[], moods: Mood[], uses: Use[], character: Character, note: string];
const make = (id: string, added: MaterialMeta['added'], [styles, moods, uses, character, note]: Row): MaterialMeta => ({
  id, version: 1, kind: 'sketch', family: FAMILY[id], styles, moods, uses, character, added, source: 'claude-original', role: 'lead', harmony: 'any', note,
});

const ROWS: Record<string, [MaterialMeta['added'], Row]> = {
  // base (unchanged data)
  qa: ['base', [['pop', 'folk'], ['warm', 'calm'], ['question', 'answer'], 'familiar', '兩段：問（停在未完）／答（回應聲部）。']],
  journey: ['base', [['pop', 'game'], ['hopeful', 'bright'], ['opening', 'return'], 'familiar', '出發—發展—回來，A–B–A′ 的縮影。']],
  layers: ['base', [['minimalism', 'ambient'], ['calm', 'dreamy'], ['background', 'climax'], 'refined', '每四分之一加一個聲部，逐步加厚。']],
  loop: ['base', [['electronic', 'game'], ['playful', 'calm'], ['loop'], 'familiar', '結尾停在未完，接回開頭；適合循環。']],
  wake: ['base', [['ambient', 'cinematic'], ['hopeful', 'calm'], ['opening', 'transition'], 'refined', '密度由稀到密（0.15 → 0.5 → 0.85）。']],
  storm: ['base', [['cinematic', 'rock'], ['tense', 'dark'], ['contrast', 'climax'], 'bold', '平靜—混亂—平靜，中段密度最高。']],
  hide: ['base', [['game', 'folk'], ['playful', 'bright'], ['answer'], 'familiar', '主角與回應聲部輪流，每段四分之一。']],
  space: ['base', [['ambient', 'jazz'], ['lonely', 'calm'], ['color'], 'refined', '少量聲音與大段刻意留白（共約 65% 安靜）。']],
  // lib-01
  'l1-sentence': [LIB_VOLUME, [['classical', 'game', 'pop'], ['hopeful', 'energetic'], ['main', 'opening'], 'refined', '古典「樂句（sentence）」1+1+2：基本動機、重述、展開（片段化、加速）、終止。比例 1/4 + 1/4 + 3/10 + 1/5。']],
  'l1-period': [LIB_VOLUME, [['classical', 'pop', 'folk'], ['warm', 'tender'], ['question', 'answer', 'ending'], 'familiar', '樂段（period）：前句（半終止感，40%）＋換氣（10%）＋後句（完全終止感，37.5%）＋句尾留白（12.5%）。前句＋換氣與後句＋留白各佔一半，對稱感由此而來。']],
  'l1-aaba': [LIB_VOLUME, [['jazz', 'jpop', 'pop'], ['nostalgic', 'warm'], ['main', 'return'], 'familiar', '32 小節曲式 AABA 的縮影：A 重複一次建立記憶，B（橋段）往上換風景，A 回來時以收尾版本結束。']],
  'l1-call-response': [LIB_VOLUME, [['gospel', 'folk', 'funk'], ['energetic', 'playful'], ['answer', 'climax'], 'bold', '領唱／應答三組，領唱段（1/5）長於應答（約 2/15），密度逐組增加，最後一組由應答聲部收尾。']],
  'l1-build-release': [LIB_VOLUME, [['cinematic', 'electronic', 'rock'], ['tense', 'hopeful'], ['climax', 'transition'], 'bold', '密度 0.2 → 0.45 → 0.75 → 0.85 的爬升，高點只佔 1/10，接著 1/5 的釋放（下行長音）。張力—釋放的不對稱比例。']],
  'l1-coda': [LIB_VOLUME, [['ambient', 'cinematic', 'impressionism'], ['calm', 'lonely'], ['ending'], 'refined', '尾聲：主句 → 終止 → 1/5 的刻意留白 → 回應聲部的一聲遠回音（密度 0.15）。結尾的空間本身是材料。']],
  'l1-rondo': [LIB_VOLUME, [['classical', 'game', 'latin'], ['playful', 'bright'], ['return', 'contrast'], 'familiar', '迴旋 A–B–A–C–A：主題三次回來，兩個插曲性格相反（水波／墜落），最後一次 A 收尾。']],
  'l1-arch': [LIB_VOLUME, [['cinematic', 'classical', 'jpop'], ['hopeful', 'melancholy'], ['main', 'climax', 'ending'], 'refined', '拱形：上坡 35%、橋頂 15%、換氣約 6%、下坡約 44%。下坡較長，讓釋放比累積更從容。']],
};

const FAMILY: Record<string, string> = {
  qa: 'dialogue', journey: 'story', layers: 'growth', loop: 'loop', wake: 'growth', storm: 'contrast', hide: 'dialogue', space: 'space',
  'l1-sentence': 'story', 'l1-period': 'dialogue', 'l1-aaba': 'story', 'l1-call-response': 'dialogue', 'l1-build-release': 'growth',
  'l1-coda': 'space', 'l1-rondo': 'contrast', 'l1-arch': 'growth',
};

/** Metadata for all 01 sketches: the 8 base ones (data unchanged) and the lib-01 ones. */
export const SKETCH_META: Record<string, MaterialMeta> = Object.fromEntries(
  Object.entries(ROWS).map(([id, [added, row]]) => [id, make(id, added, row)]),
);
