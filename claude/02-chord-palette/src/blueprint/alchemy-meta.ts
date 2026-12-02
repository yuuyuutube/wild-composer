/**
 * LIBRARY EXPANSION VOL. 01 — metadata for the alchemy strategies. Each tool
 * offers several distinct strategies (variant ids); together they are the
 * 煉金策略 library (no new tools were needed to reach the brief's ~30).
 */
import type { MaterialMeta, Character, Use } from '@core/library/meta';

const m = (id: string, family: string, uses: Use[], character: Character, note: string): MaterialMeta => ({ id, version: 1, kind: 'alchemy', family, styles: [], moods: [], uses, character, added: 'base', source: 'claude-original', note });

export const ALCHEMY_META: Record<string, MaterialMeta> = Object.fromEntries([
  m('density:+1', 'color', ['color'], 'familiar', '每格加一個色彩音（七度；屬功能用屬七）'),
  m('density:+2', 'color', ['color'], 'refined', '再加一層延伸（九、十一、十三）'),
  m('density:-2', 'color', ['contrast'], 'familiar', '退回三和弦骨架'),
  m('clear:shell', 'color', ['background'], 'refined', '只留三度、七度與最高延伸音'),
  m('clear:air', 'color', ['background'], 'familiar', '拿掉五度並散開'),
  m('clear:two', 'color', ['experiment'], 'strange', '只剩兩個聲音'),
  m('smooth:least', 'motion', ['continue'], 'familiar', '最少移動的聲部連接（Viterbi）'),
  m('smooth:common', 'motion', ['continue'], 'refined', '共同音停在原地'),
  m('smooth:bass', 'motion', ['continue'], 'refined', '低音轉位成級進'),
  m('smooth:bold', 'motion', ['contrast'], 'bold', '大跳、寬排列'),
  m('foreign:parallel', 'color', ['contrast'], 'bold', '大小三度互換'),
  m('foreign:secondary', 'color', ['transition'], 'refined', '局部次屬'),
  m('foreign:borrowed', 'color', ['color'], 'refined', '平行調借用（iv、bVI、bVII、iiø…）'),
  m('foreign:colour', 'color', ['color'], 'strange', '#11、b9、mMaj7 等異色音'),
  m('gravity:third', 'gravity', ['color'], 'familiar', '第一轉位'),
  m('gravity:fifth', 'gravity', ['color'], 'refined', '第二轉位'),
  m('gravity:pedal', 'gravity', ['background'], 'refined', '持續低音'),
  m('detour:dom', 'time', ['transition'], 'familiar', '後半格加屬和弦'),
  m('detour:tritone', 'time', ['transition'], 'refined', '三全音替代滑入'),
  m('detour:dim', 'time', ['transition'], 'refined', '減七經過'),
  m('detour:sus', 'time', ['transition'], 'familiar', '屬七掛留'),
  m('suspense:sus', 'time', ['question'], 'familiar', '三度換四度'),
  m('suspense:resolve', 'time', ['question', 'answer'], 'refined', '掛留再解決'),
  m('suspense:avoid', 'time', ['ending'], 'bold', '假終止'),
  m('suspense:hold', 'time', ['ending'], 'familiar', '前一格延長'),
  m('reverse:goal', 'motion', ['contrast'], 'bold', '改變目標和弦（V→vi 類）'),
  m('reverse:swap', 'motion', ['experiment'], 'strange', '和弦順序倒置'),
  m('reverse:rotate', 'motion', ['loop'], 'familiar', '從第二格開始'),
  m('release:home', 'gravity', ['ending'], 'familiar', '回到主和弦'),
  m('release:calm', 'gravity', ['answer'], 'familiar', '移除屬七與摩擦'),
  m('release:plagal', 'gravity', ['ending'], 'refined', 'iv→I 變格終止'),
  m('wild:2:0', 'wild', ['experiment'], 'strange', '野生變異（中，seed 一）'),
  m('wild:2:1', 'wild', ['experiment'], 'strange', '野生變異（中，seed 二）'),
  m('wild:2:2', 'wild', ['experiment'], 'strange', '野生變異（中，seed 三）'),
].map((x) => [x.id, x]));
