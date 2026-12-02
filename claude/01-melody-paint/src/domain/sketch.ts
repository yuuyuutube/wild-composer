/**
 * Music sketches (P1): a translucent composition guide, like an under-drawing.
 * Sections are fractions of the current clip; nothing here produces sound or
 * notes by itself. A section may offer a demo phrase (as a normal candidate).
 */
import type { Personality } from './phrase';
import { LIB01_SKETCHES } from '../library/sketches-lib01';

export interface SketchSection {
  from: number;
  to: number;
  label: string;
  /** 'rest' sections are deliberate silence. */
  kind: 'lead' | 'answer' | 'layer' | 'rest' | 'loop';
  demo?: { personality: Personality; density: number; role?: 'answer' };
}

export interface Sketch { id: string; name: string; hint: string; sections: SketchSection[] }

const BASE_SKETCHES: Sketch[] = [
  { id: 'qa', name: '一問一答', hint: '前面提一個問題，後面留位置回答', sections: [
    { from: 0, to: 0.5, label: '問', kind: 'lead', demo: { personality: 'unfinished', density: 0.5 } },
    { from: 0.5, to: 1, label: '答', kind: 'answer', demo: { personality: 'sigh', density: 0.4, role: 'answer' } },
  ] },
  { id: 'journey', name: '小小旅程', hint: '出發、走遠一點，再回到熟悉的動機', sections: [
    { from: 0, to: 0.25, label: '出發', kind: 'lead', demo: { personality: 'hop', density: 0.5 } },
    { from: 0.25, to: 0.75, label: '發展', kind: 'lead', demo: { personality: 'wave', density: 0.6 } },
    { from: 0.75, to: 1, label: '回來', kind: 'lead', demo: { personality: 'hop', density: 0.4 } },
  ] },
  { id: 'layers', name: '層層堆疊', hint: '先有一個聲音，再陸續加入其他聲部', sections: [
    { from: 0, to: 0.25, label: '一個聲音', kind: 'lead', demo: { personality: 'breathe', density: 0.3 } },
    { from: 0.25, to: 0.5, label: '加背景', kind: 'layer' },
    { from: 0.5, to: 0.75, label: '加點綴', kind: 'layer' },
    { from: 0.75, to: 1, label: '全部一起', kind: 'layer' },
  ] },
  { id: 'loop', name: '無限循環', hint: '結尾能自然接回開頭，適合一直重聽', sections: [
    { from: 0, to: 0.5, label: '動機', kind: 'loop', demo: { personality: 'wander', density: 0.5 } },
    { from: 0.5, to: 1, label: '接回開頭', kind: 'loop', demo: { personality: 'unfinished', density: 0.45 } },
  ] },
  { id: 'wake', name: '逐漸甦醒', hint: '從稀疏安靜慢慢變得活躍', sections: [
    { from: 0, to: 0.33, label: '很少', kind: 'lead', demo: { personality: 'breathe', density: 0.15 } },
    { from: 0.33, to: 0.66, label: '多一點', kind: 'lead', demo: { personality: 'hesitate', density: 0.5 } },
    { from: 0.66, to: 1, label: '醒來', kind: 'lead', demo: { personality: 'run', density: 0.85 } },
  ] },
  { id: 'storm', name: '暴風雨', hint: '平靜、混亂，然後重新平靜', sections: [
    { from: 0, to: 0.3, label: '平靜', kind: 'lead', demo: { personality: 'breathe', density: 0.25 } },
    { from: 0.3, to: 0.7, label: '混亂', kind: 'lead', demo: { personality: 'fall', density: 0.9 } },
    { from: 0.7, to: 1, label: '再平靜', kind: 'lead', demo: { personality: 'sigh', density: 0.3 } },
  ] },
  { id: 'hide', name: '捉迷藏', hint: '兩個聲部輪流出現', sections: [
    { from: 0, to: 0.25, label: '甲', kind: 'lead', demo: { personality: 'hop', density: 0.5 } },
    { from: 0.25, to: 0.5, label: '乙', kind: 'answer', demo: { personality: 'hop', density: 0.5, role: 'answer' } },
    { from: 0.5, to: 0.75, label: '甲', kind: 'lead', demo: { personality: 'wander', density: 0.5 } },
    { from: 0.75, to: 1, label: '乙', kind: 'answer', demo: { personality: 'wander', density: 0.5, role: 'answer' } },
  ] },
  { id: 'space', name: '留白練習', hint: '刻意留下大片安靜，少量聲音就能成立', sections: [
    { from: 0, to: 0.2, label: '一點聲音', kind: 'lead', demo: { personality: 'breathe', density: 0.2 } },
    { from: 0.2, to: 0.6, label: '留白', kind: 'rest' },
    { from: 0.6, to: 0.75, label: '一點聲音', kind: 'lead', demo: { personality: 'sigh', density: 0.2 } },
    { from: 0.75, to: 1, label: '留白', kind: 'rest' },
  ] },
];

/** Base sketches (unchanged) + Library Expansion Vol. 01 (see library/sketches-lib01.ts). */
export const SKETCHES: Sketch[] = [...BASE_SKETCHES, ...LIB01_SKETCHES];
export { BASE_SKETCHES };

export const sketchById = (id: string | null | undefined) => SKETCHES.find((s) => s.id === id);

/** Section bounds in ticks, aligned to beats, for a clip length. */
export function sectionTicks(sec: SketchSection, lengthTicks: number): [number, number] {
  const a = Math.round((sec.from * lengthTicks) / 960) * 960;
  const b = Math.round((sec.to * lengthTicks) / 960) * 960;
  return [a, Math.max(a + 960, Math.min(lengthTicks, b))];
}
