/** Mallets and tuned percussion. */
import { harm, modes, noise, voice, type Shelf } from './build';

export const STRUCK: Shelf = {
  'snd-vibes': {
    made: '模態合成：調過音的金屬棒（1：4：約 10），馬達葉片只讓基音一開一合，高泛音不受影響',
    feel: '涼涼的金屬長音，自己緩緩開合，像慢慢轉的風扇。', use: '夜晚的旋律、和弦之間的點綴、留很多空白的句子。',
    tags: ['金屬', '長尾音', '起伏'], roles: ['lead', 'harmony', 'deco'], knobs: ['sway', 'long', 'soft', 'reverb'], demo: ['melody', 65],
    play: { range: [48, 96], sweet: [60, 84], polyphony: 10, touch: 0.95, human: 0.15 },
    parts: [
      ['棒與共鳴管', voice([modes([[1, 0.95, 5.2], [1.0012, 0.12, 3.5]])], [0.003, 7, 0, 1.1], { tremolo: { rate: 4.9, depth: 0.55 }, keyDecay: 0.4, gm: 11 })],
      ['棒的高處', voice([modes([[3.99, 0.24, 1.5], [9.9, 0.07, 0.35], [16.1, 0.02, 0.12]]), noise('bandpass', 4, 1, 0.22, { decay: 0.012 })], [0.002, 2.2, 0, 0.7], { keyDecay: 0.5 })],
      ['硬槌', voice([modes([[3.99, 0.4, 0.8], [9.9, 0.3, 0.3], [16.1, 0.12, 0.12]])], [0.002, 1, 0, 0.4], { keyDecay: 0.5 }), { gain: 0.5, velLo: 0.82 }],
    ],
    fx: [['reverb', 0.16, { size: 2.2, tone: 5200, pre: 0.015 }]],
  },
  'snd-marimba': {
    made: '模態合成：木條的 1：3.93：9.2 泛音、快速衰減，加軟槌的低頻一碰',
    feel: '暖而短的木頭聲，低音像在箱子裡跳，高音乾脆。', use: '跳動的分解和弦、重複的節奏型、不想要尾音糊在一起的旋律。',
    tags: ['木頭', '短', '跳動'], roles: ['lead', 'rhythm', 'harmony'], knobs: ['warm', 'long', 'soft', 'weight'], demo: ['pulse', 60],
    play: { range: [40, 96], sweet: [48, 79], polyphony: 12, touch: 1, human: 0.25 },
    parts: [
      ['木條', voice([modes([[1, 1, 0.95], [3.93, 0.2, 0.2], [9.24, 0.055, 0.06]]), noise('lowpass', 1.6, 0.9, 0.55, { decay: 0.022 })], [0.002, 1.5, 0, 0.45], { keyDecay: 0.52, body: [{ hz: 170, q: 1, db: 2 }], gm: 12 })],
      ['硬槌', voice([modes([[3.93, 0.4, 0.14], [9.24, 0.26, 0.05], [15.8, 0.1, 0.03]]), noise('bandpass', 9, 1, 0.2, { decay: 0.008 })], [0.002, 0.3, 0, 0.1], { keyDecay: 0.6 }), { gain: 0.5, velLo: 0.8 }],
    ],
    fx: [['reverb', 0.12, { size: 1.3, tone: 4600, pre: 0.01 }]],
  },
  'snd-kalimba': {
    made: '模態合成：固定在木盒上的金屬舌（1：5.4：14.9），加鬆動鐵環的沙沙聲與木盒共鳴',
    feel: '拇指撥一片小鐵舌，聲音小小圓圓的，後面跟著一點沙沙的震動。', use: '簡單的重複句、睡前的旋律、手作感的小品。',
    tags: ['小巧', '沙沙尾音', '木盒'], roles: ['lead', 'deco', 'rhythm'], knobs: ['pure', 'long', 'bright', 'reverb'], demo: ['pulse', 69],
    play: { range: [48, 91], sweet: [60, 81], polyphony: 12, touch: 0.95, human: 0.35 },
    parts: [
      ['鐵舌', voice([modes([[1, 1, 1.7], [2.02, 0.06, 0.8], [5.42, 0.16, 0.13], [14.9, 0.05, 0.04]])], [0.002, 2.4, 0, 0.7], { pitchEnv: { semis: 0.18, decay: 0.05 }, body: [{ hz: 340, q: 2.2, db: 5 }, { hz: 1250, q: 2, db: 2 }], keyDecay: 0.5, gm: 108 })],
      // loose rings on the tine: they rattle only while it swings widely, so their sound dies faster
      ['鬆掉的鐵環', voice([modes([[3, 0.12, 0.6], [4, 0.1, 0.5], [6, 0.09, 0.4], [7, 0.07, 0.35]]), noise('bandpass', 8.5, 3.5, 0.55, { decay: 0.4 })], [0.012, 0.9, 0, 0.3], { tremolo: { rate: 19, depth: 0.7 }, keyDecay: 0.4 }), { gain: 0.42 }],
      ['拇指與木盒', voice([noise('bandpass', 1.7, 1.2, 0.8, { decay: 0.018 })], [0.002, 0.08, 0, 0.05], { body: [{ hz: 260, q: 2, db: 6 }] }), { gain: 0.5 }],
    ],
    fx: [['reverb', 0.1, { size: 1, tone: 4500, pre: 0.006 }]],
  },
  'snd-bells': {
    made: '模態合成：手鐘的基音與十二度（1：3），每個泛音都是兩個很近的頻率，所以會慢慢明滅',
    feel: '小手鐘般的亮光，敲完之後在空氣裡一明一滅。', use: '句尾的點綴、冬天的旋律、疊在別的聲音上方。',
    tags: ['清亮', '很長的尾音', '明滅'], roles: ['deco', 'lead', 'answer'], knobs: ['bright', 'long', 'far', 'reverb'], demo: ['melody', 76],
    play: { range: [60, 103], sweet: [69, 91], polyphony: 10, touch: 0.95, human: 0.1 },
    parts: [
      ['鐘身', voice([modes([[1, 0.7, 6], [1.0024, 0.3, 5], [2.995, 0.36, 2.8], [3.005, 0.22, 2.3], [5.02, 0.06, 0.9], [6.8, 0.09, 0.5], [6.84, 0.05, 0.45], [11.2, 0.03, 0.16]])], [0.002, 7, 0, 2.2], { keyDecay: 0.35, gm: 14 })],
      ['鐘舌', voice([noise('bandpass', 5, 1.5, 0.35, { decay: 0.01 }), harm([0, 0.3], 0.5, { shape: { d: 0.06, s: 0 } })], [0.002, 0.1, 0, 0.06]), { gain: 0.45 }],
    ],
    fx: [['reverb', 0.2, { size: 2.8, tone: 6500, pre: 0.02 }]],
  },
  'snd-skin': {
    made: '模態合成：圓形鼓皮的非整數泛音（1：1.59：2.14：2.30：2.65：2.92），敲下時音高先繃高再落回',
    feel: '手掌拍在繃緊的皮上，先高一點再沉下去，聽得出音高。', use: '低音聲部的節奏、一來一往的敲打句、段落之間的推進。',
    tags: ['鼓皮', '音高下墜', '短'], roles: ['rhythm', 'bass', 'fx'], knobs: ['weight', 'long', 'soft', 'drive'], demo: ['hit', 48],
    play: { range: [33, 74], sweet: [40, 62], polyphony: 8, touch: 1, human: 0.4 },
    parts: [
      ['鼓皮', voice([modes([[1, 1, 0.75], [1.594, 0.5, 0.34], [2.136, 0.3, 0.24], [2.296, 0.2, 0.2], [2.653, 0.16, 0.16], [2.918, 0.12, 0.13], [3.6, 0.07, 0.1]])], [0.002, 1.1, 0, 0.35], { pitchEnv: { semis: 2.6, decay: 0.12 }, keyDecay: 0.4, body: [{ hz: 95, q: 1.4, db: 3 }], gm: 116 })],
      ['手掌', voice([noise('lowpass', 7, 0.7, 0.7, { decay: 0.03 }), noise('bandpass', 13, 1.4, 0.5, { decay: 0.014 })], [0.002, 0.12, 0, 0.05]), { gain: 0.5 }],
      ['拍邊', voice([modes([[3.6, 0.5, 0.12], [4.15, 0.45, 0.1], [5.4, 0.36, 0.08], [6.8, 0.25, 0.06]]), noise('highpass', 14, 0.7, 0.35, { decay: 0.02 })], [0.002, 0.2, 0, 0.08], { pitchEnv: { semis: 1.5, decay: 0.05 } }), { gain: 0.5, velLo: 0.82 }],
    ],
    fx: [['reverb', 0.1, { size: 0.9, tone: 3800, pre: 0.004 }]],
  },
  'snd-woodblock': {
    made: '以極短的雜訊激發兩個高共振的空腔，加兩個非諧泛音；整顆聲音不到 0.2 秒',
    feel: '「叩」一聲就結束，中間是空的，乾得沒有尾巴。', use: '數拍子、句子之間的標點、很疏的節奏。',
    tags: ['極短', '中空', '乾'], roles: ['rhythm', 'deco', 'fx'], knobs: ['pure', 'long', 'soft', 'reverb'], demo: ['hit', 72],
    play: { range: [48, 91], sweet: [60, 81], polyphony: 6, touch: 1, human: 0.35 },
    parts: [
      ['空腔', voice([modes([[1, 1, 0.16], [1.47, 0.36, 0.09], [2.71, 0.16, 0.05]]), noise('bandpass', 1, 14, 3.2, { decay: 0.1 })], [0.002, 0.3, 0, 0.12], { pitchEnv: { semis: 1.6, decay: 0.03 }, body: [{ hz: 620, q: 2.4, db: 5 }], gm: 115 })],
      ['槌頭', voice([noise('bandpass', 4.4, 2, 0.9, { decay: 0.009 })], [0.002, 0.04, 0, 0.03]), { gain: 0.5 }],
    ],
    fx: [['reverb', 0.08, { size: 0.7, tone: 4000, pre: 0.004 }]],
  },
};
