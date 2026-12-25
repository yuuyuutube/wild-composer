/** Pianos, electric pianos, organs. */
import { fm, harm, modes, noise, string, voice, type Shelf } from './build';

export const KEYS: Shelf = {
  'snd-felt-piano': {
    made: '模態合成：每個泛音各自衰減（先快後慢的兩段尾音），加低沉的氈墊雜訊；彈重時多一層短的高泛音',
    feel: '隔著一層氈的鋼琴感，起音是悶悶的一下，聽得到機件輕輕動。', use: '獨白般的旋律、稀疏的和弦、靠近耳邊的段落。',
    tags: ['柔軟', '近', '衰減'], roles: ['lead', 'harmony', 'answer'], knobs: ['soft', 'warm', 'long', 'reverb'], demo: ['melody', 64],
    play: { range: [33, 96], sweet: [48, 76], polyphony: 12, touch: 1, human: 0.3 },
    parts: [
      ['弦', voice([
        // prompt sound and after-sound of the same string pair: fast fall first, slow fall later
        modes([[1, 0.5, 1.3], [1.0007, 0.36, 6.5], [2.001, 0.24, 1.5], [2.0026, 0.08, 4.2], [3.004, 0.085, 0.9], [4.009, 0.036, 0.55], [5.018, 0.014, 0.3]]),
      ], [0.007, 7, 0, 0.55], { filter: { type: 'lowpass', base: 5, q: 0.4, env: 0.9, envDecay: 0.16, keytrack: 0.55 }, body: [{ hz: 190, q: 1.1, db: 2.5 }, { hz: 420, q: 1.4, db: 1.5 }], keyDecay: 0.42, velToBright: 0.85, gm: 0 })],
      ['氈與木頭', voice([noise('lowpass', 1.5, 0.8, 0.9, { decay: 0.05 }), noise('bandpass', 7, 0.7, 0.07, { decay: 0.16, shape: { a: 0.012 } })], [0.004, 0.25, 0, 0.1], { body: [{ hz: 130, q: 1.6, db: 5 }] }), { gain: 0.55 }],
      ['重觸的弦', voice([modes([[3.004, 0.4, 0.7], [4.009, 0.34, 0.5], [6.03, 0.2, 0.3], [7.05, 0.12, 0.2]])], [0.003, 1.2, 0, 0.3], { keyDecay: 0.55 }), { gain: 0.35, velLo: 0.82 }],
    ],
    fx: [['reverb', 0.17, { size: 1.5, tone: 3600, pre: 0.01 }]],
  },
  'snd-bright-piano': {
    made: '模態合成：依擊弦點與琴弦硬度算出 11 個略為拉寬的泛音，加第二條弦的拍頻與短促的擊槌雜訊',
    feel: '硬一點的鋼琴感，每個音的邊緣清楚，彈越重越有金屬光。', use: '要穿過整個編曲的主旋律、節奏感強的和弦。',
    tags: ['明亮', '顆粒清楚', '衰減'], roles: ['lead', 'harmony', 'rhythm'], knobs: ['bright', 'long', 'soft', 'reverb'], demo: ['melody', 67],
    play: { range: [28, 100], sweet: [52, 84], polyphony: 12, touch: 1, human: 0.2 },
    parts: [
      ['弦', voice([
        modes(string({ n: 11, at: 0.122, tilt: 0.85, B: 0.00042, t: 4.2, loss: 0.055 })),
        modes([[1.0011, 0.5, 6], [2.004, 0.3, 3.4]], 0.6),
      ], [0.002, 6, 0, 0.32], { filter: { type: 'lowpass', base: 9, q: 0.4, env: 1.6, envDecay: 0.3, keytrack: 0.6 }, body: [{ hz: 105, q: 1, db: 2.5 }, { hz: 260, q: 1.2, db: 2 }, { hz: 1100, q: 1.5, db: 1.5 }], keyDecay: 0.45, velToBright: 0.8, gm: 1, gain: 0.12 })],
      ['擊槌', voice([noise('bandpass', 6, 0.7, 0.9, { decay: 0.016 }), noise('lowpass', 1.2, 0.7, 0.6, { decay: 0.03 })], [0.002, 0.1, 0, 0.05], { body: [{ hz: 900, q: 1, db: 4 }], gain: 0.12 }), { gain: 0.42 }],
      ['重擊的光', voice([modes([[9.15, 0.3, 0.5], [11.27, 0.2, 0.35], [13.4, 0.13, 0.25]])], [0.002, 0.7, 0, 0.2], { keyDecay: 0.4, gain: 0.12 }), { gain: 0.3, velLo: 0.82 }],
    ],
    fx: [['reverb', 0.13, { size: 1.9, tone: 6000, pre: 0.018 }]],
  },
  'snd-tine-ep': {
    made: '模態合成：一端固定的金屬棒（泛音比例約 1：6.27：17.5），加隨力度出現的偶次泛音與輕微飽和',
    feel: '敲到一根小音叉，圓潤的長音慢慢淡掉，開頭有一點鈴。', use: '七和弦與九和弦、慵懶的伴奏、柔軟的主旋律。',
    tags: ['圓潤', '鈴聲起音', '左右搖'], roles: ['harmony', 'lead', 'answer'], knobs: ['soft', 'warm', 'sway', 'tremolo'], demo: ['chords', 57],
    play: { range: [36, 91], sweet: [48, 76], polyphony: 10, touch: 1, human: 0.2 },
    parts: [
      ['音叉', voice([
        modes([[1, 1, 4.6], [2, 0.26, 1.7], [3, 0.07, 0.9], [6.267, 0.3, 0.3], [17.55, 0.09, 0.09]]),
        noise('lowpass', 2, 0.6, 0.3, { decay: 0.02 }),
      ], [0.003, 5.4, 0, 0.28], { drive: 0.05, keyDecay: 0.4, body: [{ hz: 300, q: 0.8, db: 1.5 }], gm: 4 })],
      ['用力的吠聲', voice([modes([[2, 0.6, 0.8], [3, 0.5, 0.55], [4, 0.3, 0.4], [5, 0.16, 0.3]])], [0.003, 1.3, 0, 0.2], { drive: 0.14, keyDecay: 0.4 }), { gain: 0.45, velLo: 0.8 }],
    ],
    fx: [['tremolo', 0.32, { rate: 4.1, spread: 1 }], ['reverb', 0.1, { size: 1.4, tone: 4200, pre: 0.01 }]],
  },
  'snd-fm-ep': {
    made: 'FM 合成：1：14 的玻璃光與 1：2 的本體各一組，兩組微微錯開音高，再加合唱效果',
    feel: '亮、薄、像玻璃做的鍵盤，按著的時候慢慢晃動。', use: '乾淨的分解和弦、抒情段落、和尼龍弦或長笛感的聲音疊在一起。',
    tags: ['玻璃感', '數位', '流動'], roles: ['harmony', 'lead', 'deco'], knobs: ['bright', 'move', 'long', 'chorus'], demo: ['chords', 60],
    play: { range: [40, 96], sweet: [52, 80], polyphony: 10, touch: 0.95, human: 0.05 },
    parts: [
      ['本體', voice([fm(1, 2, 0.85, 0.5, { hold: 0.25, decay: 1.6 }), harm([0, 0.12, 0, 0.05], 0.6)], [0.004, 4.2, 0.12, 0.5], { keyDecay: 0.3, gm: 5 }), { cents: -4, pan: -0.25 }],
      ['玻璃光', voice([fm(1, 14, 0.8, 0.2, { hold: 0.12, decay: 0.9 }), fm(3, 7, 0.4, 0.09, { decay: 0.35, shape: { d: 1.4, s: 0 } })], [0.002, 3.4, 0.05, 0.5], { keyDecay: 0.5 }), { cents: 6, pan: 0.25 }],
    ],
    fx: [['chorus', 0.4, { rate: 0.55, depth: 0.4 }], ['reverb', 0.14, { size: 2, tone: 7000, pre: 0.012 }]],
  },
  'snd-drawbar': {
    made: '加法合成 9 支音栓；低音與高音分成兩顆不同轉速的喇叭（音高與音量一起晃），加敲擊聲與按鍵喀聲',
    feel: '按住就一直在的風琴感，聲音在箱子裡打轉，開頭有一聲喀。', use: '撐住長和弦、短促的切分伴奏、放聲的獨奏。',
    tags: ['持續', '旋轉', '有力'], roles: ['harmony', 'lead', 'rhythm'], knobs: ['thick', 'sway', 'bright', 'drive'], demo: ['chords', 57],
    play: { range: [36, 96], sweet: [48, 79], polyphony: 10, touch: 0.25, human: 0.05 },
    parts: [
      // written an octave down so that the 16' and 5⅓' stops are whole harmonics: one oscillator each
      ['低音喇叭', voice([harm([0.5, 0.9, 0.42], 0.6)], [0.005, 0.05, 1, 0.06], { drive: 0.07, tremolo: { rate: 5.7, depth: 0.16 }, vibrato: { rate: 5.7, depth: 3, delay: 0 }, gm: 16 }), { semis: -12, pan: -0.15 }],
      ['高音喇叭', voice([harm([0, 0, 0, 0.5, 0, 0.34, 0, 0.3, 0, 0.12, 0, 0.1, 0, 0, 0, 0.16], 0.6)], [0.004, 0.05, 1, 0.05], { drive: 0.06, tremolo: { rate: 6.7, depth: 0.42 }, vibrato: { rate: 6.7, depth: 11, delay: 0 } }), { semis: -12, pan: 0.15, gain: 1.25 }],
      ['敲擊與喀聲', voice([modes([[3, 0.8, 0.32]]), noise('highpass', 9, 0.6, 0.3, { decay: 0.007 }), noise('bandpass', 2.5, 1, 0.6, { decay: 0.012 })], [0.002, 0.5, 0, 0.05]), { gain: 0.5 }],
    ],
    fx: [['reverb', 0.12, { size: 1.2, tone: 5000, pre: 0.008 }]],
  },
  'snd-pipe': {
    made: '加法合成三排音管：開口管（完整泛音）、閉口管（奇次泛音）與高處的混合管，各自晚一點點開口，加吹氣的起音與風聲',
    feel: '小石室裡的管風琴感，每個音先「噓」一下才站穩，尾音留在空間裡。', use: '緩慢的和聲進行、莊重的長音、清晨或冬天的畫面。',
    tags: ['持續', '空間', '安靜'], roles: ['harmony', 'pad', 'lead'], knobs: ['far', 'bright', 'long', 'reverb'], demo: ['chords', 60],
    play: { range: [36, 96], sweet: [48, 84], polyphony: 10, touch: 0.15, human: 0.1 },
    parts: [
      ['開口管', voice([harm([0.66, 0.42, 0.26, 0.2, 0.1, 0.09, 0.05, 0.06, 0.03, 0.04, 0.02, 0.03]), modes([[2.01, 0.5, 0.12], [5.1, 0.12, 0.07]], 0.8), noise('bandpass', 3, 1.2, 0.5, { decay: 0.09, floor: 0.1 })], [0.045, 0.2, 0.92, 0.16], { vibrato: { rate: 0.31, depth: 2.2, delay: 0.2 }, pitchEnv: { semis: -0.25, decay: 0.09 }, gm: 19 }), { cents: -2, pan: -0.3 }],
      ['閉口管', voice([harm([0.34, 0, 0.22, 0, 0.07]), noise('bandpass', 1, 6, 0.35, { floor: 0.4, decay: 0.3 })], [0.085, 0.2, 1, 0.2], { tremolo: { rate: 0.43, depth: 0.1 } }), { cents: 2, pan: 0.3, gain: 0.85 }],
      ['高處的混合管', voice([harm([0.5, 0.22, 0.16, 0.12, 0, 0.08]), modes([[1.5, 0.34], [3, 0.12]])], [0.03, 0.15, 0.85, 0.12], { tremolo: { rate: 0.7, depth: 0.12 } }), { semis: 12, cents: 3, gain: 0.8 }],
    ],
    fx: [['reverb', 0.36, { size: 3.4, tone: 4600, pre: 0.03 }]],
  },
};
