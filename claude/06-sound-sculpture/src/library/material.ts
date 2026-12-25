/**
 * The fifteen material families. An artistic grouping: each sound borrows physical habits of its material
 * (how modes are spaced, how fast they die, what rubs or splashes), it does not simulate one.
 */
import { fm, harm, modes, noise, voice, wave, type Shelf } from './build';

export const MATERIAL: Shelf = {
  'snd-glass-bowl': {
    made: '模態合成：杯口彎曲振動的泛音（1：2.7：5.1：8.2），每個都拆成兩個很近的頻率；另一層摩擦聲慢慢長出來',
    feel: '輕敲玻璃碗，再用濕手指沿著碗口畫圈，尾音緩緩明滅。', use: '開場的一個音、呼吸之間的點、很慢的旋律。',
    tags: ['透明', '共鳴', '很長的尾音'], roles: ['deco', 'lead', 'pad'], knobs: ['pure', 'long', 'far', 'reverb'], demo: ['long', 72],
    play: { range: [55, 98], sweet: [62, 88], polyphony: 8, touch: 0.95, human: 0.15 },
    parts: [
      ['敲', voice([modes([[1, 0.6, 7], [1.0031, 0.2, 6.4], [2.71, 0.3, 2.8], [2.719, 0.18, 2.4], [5.13, 0.13, 1], [8.2, 0.07, 0.4], [11.9, 0.035, 0.16]])], [0.002, 8, 0, 2.4], { keyDecay: 0.3, gm: 98 })],
      ['畫圈', voice([modes([[1.0015, 0.5], [2.71, 0.05]]), noise('bandpass', 1, 22, 1.1), noise('bandpass', 5.1, 9, 0.12)], [1.1, 1.5, 0.7, 1.6], { tremolo: { rate: 2.3, depth: 0.4 }, vibrato: { rate: 0.7, depth: 3, delay: 0.6 } }), { gain: 0.5, delay: 0.12 }],
    ],
    fx: [['reverb', 0.24, { size: 3, tone: 6500, pre: 0.02 }]],
  },
  'snd-glass-breath': {
    made: '窄頻雜訊加正弦波：手指摩擦玻璃的黏與滑用不規則的音量顫動表現，非整數泛音晚一點浮上來',
    feel: '對著冷玻璃呵氣，聲音從霧裡顯出來，邊緣微微發抖。', use: '沒有起點的長音、安靜段落、疊在鋼琴後面。',
    tags: ['透明', '顫抖', '浮現'], roles: ['pad', 'lead', 'fx'], knobs: ['soft', 'pure', 'sway', 'far'], demo: ['long', 74],
    play: { range: [55, 93], sweet: [62, 84], polyphony: 6, touch: 0.8, human: 0.25 },
    parts: [
      ['摩擦', voice([harm([0.62, 0.05], 0.7), noise('bandpass', 1, 26, 2.6), noise('bandpass', 2.32, 18, 0.45, { shape: { a: 0.9 } })], [0.45, 0.8, 0.85, 0.8], { tremolo: { rate: 7.3, depth: 0.28 }, vibrato: { rate: 3.1, depth: 6, delay: 0.3 }, gm: 92 })],
      ['杯壁', voice([modes([[2.32, 0.5], [2.327, 0.4], [4.25, 0.26], [6.63, 0.1]], 0.5, { shape: { a: 1.4 } })], [0.7, 1, 0.8, 1.2], { tremolo: { rate: 0.6, depth: 0.7 } }), { gain: 0.3, pan: 0.3 }],
      ['呵氣', voice([noise('highpass', 4, 0.5, 0.28, { decay: 0.7, floor: 0.18 }), noise('bandpass', 1.4, 0.8, 0.3, { decay: 0.6, floor: 0.12 })], [0.18, 0.6, 0.6, 0.5]), { gain: 0.4, pan: -0.25 }],
    ],
    fx: [['reverb', 0.28, { size: 2.8, tone: 7000, pre: 0.015 }]],
  },
  'snd-velvet-hum': {
    made: '加法合成：閉著嘴哼的共鳴（只剩低泛音與鼻腔的 250 Hz），兩個聲部的抖動與呼吸速度不同',
    feel: '把臉埋在絨布裡哼歌，沒有稜角，只有胸口的震動。', use: '中低音域的旋律、搖籃曲、在人聲後面墊一層溫度。',
    tags: ['柔軟', '低', '貼近'], roles: ['pad', 'lead', 'harmony'], knobs: ['warm', 'soft', 'sway', 'thick'], demo: ['melody', 52],
    play: { range: [36, 76], sweet: [43, 64], polyphony: 6, touch: 0.75, human: 0.35 },
    parts: [
      ['哼', voice([harm([0.7, 0.42, 0.16, 0.07, 0.03], 0.7, { detune: -3 }), noise('lowpass', 2.2, 0.6, 0.14)], [0.13, 0.5, 0.9, 0.3], { filter: { type: 'lowpass', base: 2.4, q: 0.4, keytrack: 0.3 }, filterLfo: { rate: 0.27, depth: 380 }, velToBright: 0.5, vibrato: { rate: 4.4, depth: 12, delay: 0.5 }, pitchEnv: { semis: -0.5, decay: 0.16 }, body: [{ hz: 250, q: 2.2, db: 6 }, { hz: 1000, q: 1, db: -9 }], gm: 53 }), { pan: -0.2 }],
      ['絨', voice([harm([0.5, 0.3, 0.05], 0.7, { detune: 8 }), noise('bandpass', 1, 3, 0.4)], [0.3, 0.8, 0.85, 0.45], { tremolo: { rate: 0.52, depth: 0.4 }, vibrato: { rate: 3.3, depth: 9, delay: 0.7 }, body: [{ hz: 210, q: 2, db: 4 }] }), { pan: 0.25, gain: 0.6 }],
    ],
    fx: [['reverb', 0.14, { size: 1.6, tone: 2600, pre: 0.01 }]],
  },
  'snd-hollow-wood': {
    made: '模態合成的木條加上空腔：窄頻雜訊在音高上「呼」一聲，箱子固定共鳴 180／310 Hz，70 毫秒後輕輕彈第二下',
    feel: '敲一截中空的樹幹，聲音往裡面掉，還聽得到它再碰一下。', use: '森林感的節奏、低中音域的重複句、留白多的段落。',
    tags: ['中空', '乾燥', '回彈'], roles: ['rhythm', 'bass', 'deco'], knobs: ['warm', 'long', 'weight', 'reverb'], demo: ['pulse', 50],
    play: { range: [36, 81], sweet: [43, 67], polyphony: 8, touch: 1, human: 0.45 },
    parts: [
      ['木條與空腔', voice([modes([[1, 0.8, 0.5], [2.57, 0.3, 0.16], [4.95, 0.12, 0.07]]), noise('bandpass', 1, 9, 3, { decay: 0.3 }), noise('bandpass', 6, 1.2, 0.5, { decay: 0.012 })], [0.002, 0.9, 0, 0.35], { pitchEnv: { semis: 0.9, decay: 0.05 }, body: [{ hz: 180, q: 3, db: 7 }, { hz: 310, q: 3, db: 5 }], keyDecay: 0.4, gm: 115 })],
      ['再碰一下', voice([modes([[1, 0.5, 0.22], [2.63, 0.4, 0.09]]), noise('bandpass', 5, 1.5, 0.5, { decay: 0.01 })], [0.002, 0.35, 0, 0.12], { body: [{ hz: 310, q: 3, db: 5 }] }), { delay: 0.072, gain: 0.3, cents: 18, pan: 0.2 }],
    ],
    fx: [['reverb', 0.13, { size: 1.1, tone: 3000, pre: 0.008 }]],
  },
  'snd-bent-metal': {
    made: '模態合成：薄板的非整數泛音分兩組，一組往上彎、一組往下彎，再加快速晃動與金屬 FM 起音',
    feel: '把鐵片折彎再敲，音高在晃，像在笑又像在暈。', use: '讓人不安的長音、意外的裝飾、奇怪角色的主題。',
    tags: ['彎曲', '堅硬', '不穩定'], roles: ['fx', 'deco', 'lead'], knobs: ['pure', 'sway', 'long', 'flanger'], demo: ['long', 62],
    play: { range: [43, 88], sweet: [52, 76], polyphony: 5, touch: 1, human: 0.4 },
    parts: [
      ['往下彎的', voice([modes([[1, 0.8, 4], [2.32, 0.3, 1.8], [3.87, 0.2, 1]])], [0.003, 5, 0, 1.1], { pitchEnv: { semis: 1.6, decay: 0.5 }, vibrato: { rate: 5.7, depth: 42, delay: 0.05 }, tremolo: { rate: 5.7, depth: 0.3 }, keyDecay: 0.3, gm: 77 }), { pan: -0.2 }],
      ['往上彎的', voice([modes([[1.73, 0.4, 2.4], [5.25, 0.22, 1.1], [9.08, 0.12, 0.5]])], [0.004, 3.4, 0, 0.8], { pitchEnv: { semis: -2.6, decay: 0.7 }, vibrato: { rate: 4.3, depth: 55, delay: 0.1 }, keyDecay: 0.3 }), { pan: 0.35, gain: 0.7 }],
      ['鐵的起音', voice([fm(2.32, 1.41, 3.2, 0.4, { hold: 0.1, decay: 0.25, shape: { d: 0.45, s: 0 } }), noise('highpass', 8, 0.7, 0.2, { decay: 0.02 })], [0.002, 0.5, 0, 0.2], { drive: 0.08 }), { gain: 0.36 }],
    ],
    fx: [['reverb', 0.16, { size: 2.2, tone: 5500, pre: 0.012 }]],
  },
  'snd-ceramic-cup': {
    made: '模態合成：杯子因為有把手，每個泛音裂成兩個音高；0.05–0.35 秒就停，45 毫秒後碰到碟子',
    feel: '湯匙碰到陶杯，脆、短，接著杯子輕輕坐回碟子上。', use: '輕巧的節奏、早晨的小旋律、需要留空間的配器。',
    tags: ['脆', '短', '小'], roles: ['rhythm', 'deco', 'answer'], knobs: ['bright', 'long', 'pure', 'reverb'], demo: ['pulse', 76],
    play: { range: [57, 98], sweet: [65, 88], polyphony: 8, touch: 1, human: 0.4 },
    parts: [
      ['杯', voice([modes([[1, 0.8, 0.34], [1.043, 0.26, 0.26], [2.26, 0.5, 0.17], [2.34, 0.24, 0.15], [3.9, 0.3, 0.09], [5.63, 0.18, 0.05]]), noise('highpass', 6, 0.8, 0.5, { decay: 0.006 })], [0.002, 0.6, 0, 0.3], { keyDecay: 0.35, body: [{ hz: 2100, q: 2, db: 2 }], gm: 113 })],
      ['碟子', voice([modes([[1.68, 0.5, 0.1], [3.2, 0.4, 0.06], [4.7, 0.24, 0.04]]), noise('bandpass', 7, 2, 0.4, { decay: 0.007 })], [0.002, 0.16, 0, 0.08]), { delay: 0.046, gain: 0.36, pan: 0.3 }],
    ],
    fx: [['reverb', 0.1, { size: 0.8, tone: 5500, pre: 0.004 }]],
  },
  'snd-paper-reed': {
    made: '脈衝般的 FM 波形加跟著音高的摩擦雜訊，經過高通與兩個薄的共鳴，每秒約 13 次的拍打',
    feel: '把紙貼在梳子上吹，薄薄的、癢癢的，邊緣一直在拍。', use: '調皮的旋律、滑稽或手作感的段落、當第二個聲部。',
    tags: ['薄', '拍打', '鼻音'], roles: ['lead', 'answer', 'deco'], knobs: ['pure', 'thick', 'bright', 'sway'], demo: ['melody', 64],
    play: { range: [48, 84], sweet: [55, 77], polyphony: 3, touch: 0.85, human: 0.45 },
    parts: [
      ['紙膜', voice([fm(1, 2, 3.4, 0.3, { hold: 0.85, decay: 0.3 }), fm(4, 3, 1.4, 0.16, { hold: 0.8, decay: 0.3 })], [0.03, 0.2, 0.86, 0.06], { filter: { type: 'highpass', base: 1.5, q: 0.6, keytrack: 0.5 }, pitchEnv: { semis: -0.9, decay: 0.08 }, vibrato: { rate: 6.1, depth: 16, delay: 0.2 }, tremolo: { rate: 13, depth: 0.55 }, filterLfo: { rate: 2.3, depth: 500 }, body: [{ hz: 1050, q: 2.4, db: 8 }, { hz: 2300, q: 2, db: 3 }, { hz: 4200, q: 1, db: -5 }], gm: 109 })],
      ['紙的摩擦', voice([noise('bandpass', 5.5, 1.3, 0.7, { decay: 0.12, floor: 0.45 })], [0.015, 0.2, 0.8, 0.07], { tremolo: { rate: 19, depth: 0.9 } }), { gain: 0.34 }],
    ],
    fx: [['reverb', 0.06, { size: 0.6, tone: 5000, pre: 0.003 }]],
  },
  'snd-paper-flick': {
    made: '三段很短的雜訊依序出現（指甲、紙翻過、紙落下），中段的共振跟著音高往上掃，所以聽得出高低',
    feel: '拇指撥過一疊紙，「唰、啪」，最後有一點點音高。', use: '取代腳踏鈸、翻頁般的轉場、很輕的節奏層。',
    tags: ['摩擦', '輕', '細碎'], roles: ['rhythm', 'fx', 'deco'], knobs: ['pure', 'long', 'bright', 'pan'], demo: ['hit', 69],
    play: { range: [48, 88], sweet: [57, 81], polyphony: 6, touch: 1, human: 0.6 },
    parts: [
      ['指甲', voice([noise('highpass', 9, 0.8, 0.4, { decay: 0.02 }), noise('bandpass', 4, 3, 0.5, { decay: 0.03 })], [0.002, 0.05, 0, 0.04], { gm: 121, gain: 0.9 }), { gain: 0.7, pan: -0.3 }],
      ['翻過去', voice([noise('bandpass', 2, 7, 3, { shape: { a: 0.05, d: 0.09, s: 0 } }), noise('bandpass', 6.5, 1.2, 0.8, { shape: { a: 0.035, d: 0.12, s: 0 } })], [0.012, 0.26, 0, 0.1], { pitchEnv: { semis: -11, decay: 0.13 }, tremolo: { rate: 20, depth: 0.55 } }), { delay: 0.014, pan: 0.1, gain: 1.6 }],
      ['落下', voice([modes([[1, 0.5, 0.2], [1.71, 0.24, 0.1]]), noise('bandpass', 1, 5, 2, { decay: 0.09 }), noise('bandpass', 9, 1.5, 0.5, { decay: 0.02 })], [0.002, 0.2, 0, 0.12]), { delay: 0.095, gain: 0.62, pan: 0.3 }],
    ],
    fx: [['reverb', 0.07, { size: 0.6, tone: 5500, pre: 0.003 }]],
  },
  'snd-rubber': {
    made: '加法合成：拉緊後放開，音高先高 4 個半音再落回，同時每秒 11 次地晃；鼻音共鳴與彈指雜訊',
    feel: '撥一條拉緊的橡皮筋，「咚嗡」地晃幾下才停。', use: '逗趣的低中音、彈跳的節奏、和正經的旋律唱反調。',
    tags: ['彈性', '晃動', '下墜'], roles: ['bass', 'rhythm', 'fx'], knobs: ['sway', 'long', 'weight', 'thick'], demo: ['pulse', 45],
    play: { range: [31, 79], sweet: [36, 62], polyphony: 4, touch: 1, human: 0.4 },
    parts: [
      ['橡皮', voice([modes([[1, 0.9, 1], [2, 0.5, 0.55], [3, 0.44, 0.4], [4, 0.16, 0.26], [5, 0.24, 0.24], [7, 0.14, 0.16]])], [0.003, 1.4, 0, 0.16], { pitchEnv: { semis: 3.8, decay: 0.2 }, vibrato: { rate: 10.5, depth: 48, delay: 0 }, tremolo: { rate: 10.5, depth: 0.5 }, keyDecay: 0.25, body: [{ hz: 640, q: 2.6, db: 7 }], gm: 105 })],
      ['手指彈開', voice([noise('bandpass', 7, 1.6, 0.9, { decay: 0.012 }), noise('lowpass', 3, 0.8, 0.8, { decay: 0.03 })], [0.002, 0.08, 0, 0.04], { pitchEnv: { semis: 7, decay: 0.03 } }), { gain: 0.4 }],
      ['拉太緊', voice([fm(2, 3, 2.2, 0.4, { decay: 0.2, shape: { d: 0.3, s: 0 } })], [0.002, 0.4, 0, 0.1], { pitchEnv: { semis: 8, decay: 0.12 } }), { gain: 0.35, velLo: 0.82 }],
    ],
  },
  'snd-liquid-drop': {
    made: '氣泡的物理：一顆正弦波在音高往上竄的同時消失；第二顆小水滴晚 0.11 秒、高八度，再加細小的水花',
    feel: '一滴水掉進杯子，「嘀咚」，音高往上翹。', use: '疏疏落落的點、雨天的節奏、句子結尾的一點濕。',
    tags: ['上揚', '圓', '濕'], roles: ['deco', 'rhythm', 'fx'], knobs: ['long', 'far', 'move', 'delay'], demo: ['pulse', 76],
    play: { range: [55, 96], sweet: [62, 86], polyphony: 8, touch: 1, human: 0.55 },
    parts: [
      ['第一滴', voice([modes([[1, 1, 0.42], [2, 0.05, 0.12]])], [0.003, 0.6, 0, 0.24], { pitchEnv: { semis: -8, decay: 0.085 }, keyDecay: 0.3, gm: 96 }), { pan: -0.15 }],
      ['第二滴', voice([modes([[1, 1, 0.2]])], [0.003, 0.3, 0, 0.16], { pitchEnv: { semis: -11, decay: 0.05 } }), { semis: 12, delay: 0.112, gain: 0.34, pan: 0.35 }],
      ['水花', voice([noise('bandpass', 4.6, 2.5, 0.8, { decay: 0.03 }), noise('bandpass', 7.5, 6, 0.7, { shape: { a: 0.05, d: 0.09, s: 0 } })], [0.003, 0.2, 0, 0.08], { pitchEnv: { semis: -5, decay: 0.12 } }), { gain: 0.26 }],
    ],
    fx: [['delay', 0.14, { beats: 0.5, back: 0.22, tone: 2600, cross: 0.8 }], ['reverb', 0.18, { size: 1.8, tone: 4200, pre: 0.012 }]],
  },
  'snd-underwater': {
    made: '減法合成：很低的濾波器像水流一樣漲退，音高跟著慢慢浮沉，另一層高共振雜訊一顆一顆冒泡',
    feel: '耳朵沉到水面以下，外面的光變成一團一團。', use: '夢境、回憶、讓熟悉的和弦突然變遠。',
    tags: ['悶', '漲退', '氣泡'], roles: ['pad', 'fx', 'harmony'], knobs: ['move', 'warm', 'far', 'phaser'], demo: ['chords', 52],
    play: { range: [33, 81], sweet: [43, 69], polyphony: 6, touch: 0.6, human: 0.3 },
    parts: [
      ['水流', voice([wave('sawtooth', 0.4, { detune: -10 }), wave('triangle', 0.5, { detune: 7 })], [0.22, 1, 0.85, 0.7], { filter: { type: 'lowpass', base: 1.5, q: 4.5, env: 0.5, envDecay: 0.8, keytrack: 0.3 }, filterLfo: { rate: 0.38, depth: 1100 }, vibrato: { rate: 0.83, depth: 21, delay: 0.1 }, velToBright: 0.4, gm: 97 })],
      ['浮沉', voice([harm([0.7, 0.1], 0.7)], [0.4, 1, 0.9, 0.8], { vibrato: { rate: 0.61, depth: 26, delay: 0.2 }, tremolo: { rate: 0.53, depth: 0.6 } }), { gain: 0.55, pan: -0.3 }],
      ['氣泡', voice([noise('bandpass', 3, 30, 3, { shape: { a: 0.3 } }), noise('bandpass', 5, 36, 2.6, { shape: { a: 0.6 } })], [0.1, 0.5, 0.9, 0.5], { pitchEnv: { semis: -6, decay: 1.6 }, vibrato: { rate: 3.7, depth: 320, delay: 0 }, tremolo: { rate: 6.1, depth: 0.95 } }), { gain: 0.4, pan: 0.4 }],
    ],
    fx: [['phaser', 0.35, { rate: 0.16, depth: 0.5, back: 0.25 }], ['reverb', 0.24, { size: 2.6, tone: 1900, pre: 0.02 }]],
  },
  'snd-mist': {
    made: '幾乎只用雜訊：三個很窄的頻帶各自貼著基音、八度與十二度，音量本來就會隨機起伏，再加極弱的正弦波定音高',
    feel: '沒有邊緣的一團白，靠近才發現裡面有音高。', use: '最後面的背景、段落淡入、不想讓人注意到但拿掉會空的一層。',
    tags: ['朦朧', '氣', '沒有起音'], roles: ['pad', 'fx'], knobs: ['pure', 'soft', 'far', 'reverb'], demo: ['chords', 62],
    play: { range: [43, 88], sweet: [52, 79], polyphony: 6, touch: 0.5, human: 0.3 },
    parts: [
      ['近的霧', voice([noise('bandpass', 1, 17, 3), noise('bandpass', 2, 24, 1.8), harm([0.16, 0.03])], [0.9, 1, 0.92, 1.4], { vibrato: { rate: 0.23, depth: 9, delay: 0 }, tremolo: { rate: 0.29, depth: 0.25 }, gm: 91, gain: 0.9 }), { pan: -0.4 }],
      ['遠的霧', voice([noise('bandpass', 3, 20, 1.6), noise('bandpass', 1, 9, 1.2), noise('highpass', 9, 0.4, 0.025)], [1.5, 1, 0.95, 1.8], { tremolo: { rate: 0.41, depth: 0.55 } }), { pan: 0.45, gain: 0.8, delay: 0.1 }],
    ],
    fx: [['reverb', 0.42, { size: 4, tone: 4200, pre: 0.04 }]],
  },
  'snd-sand': {
    made: '雜訊切成顆粒：三個有音高的窄頻帶各以 17、11.3、7.1 Hz 斷續，亮度一路往下滑，底下一點點正弦波',
    feel: '一把沙從指縫流下來，顆粒越落越低。', use: '代替鈸的鋪底、轉場、讓節奏變粗糙的一層。',
    tags: ['顆粒', '粗糙', '流動'], roles: ['fx', 'rhythm', 'pad'], knobs: ['pure', 'move', 'bright', 'pan'], demo: ['long', 64],
    play: { range: [45, 79], sweet: [50, 72], polyphony: 5, touch: 0.9, human: 0.5 },
    parts: [
      ['粗的顆粒', voice([noise('bandpass', 2, 13, 2.6), noise('bandpass', 1, 10, 1.6)], [0.05, 0.8, 0.75, 0.3], { tremolo: { rate: 17, depth: 1 }, drive: 0.6, gm: 122 }), { pan: -0.35 }],
      ['細的顆粒', voice([noise('bandpass', 5, 6, 1.8), noise('highpass', 9, 0.6, 0.22)], [0.09, 1, 0.6, 0.4], { tremolo: { rate: 11.3, depth: 0.95 }, filter: { type: 'lowpass', base: 5, q: 0.8, env: 2.4, envDecay: 2.2, keytrack: 0.5 } }), { pan: 0.4, gain: 0.8 }],
      ['沙底下的音', voice([harm([0.5, 0.06]), noise('bandpass', 3, 24, 2.4)], [0.2, 1, 0.8, 0.5], { tremolo: { rate: 7.1, depth: 0.85 } }), { gain: 0.42 }],
    ],
    fx: [['reverb', 0.1, { size: 1.2, tone: 5000, pre: 0.006 }]],
  },
  'snd-tape-memory': {
    made: '加法合成的舊鍵盤與管樂混在一起，內建慢速走音、嘶聲與飽和；再經過磁帶效果磨掉高音',
    feel: '在抽屜裡找到的錄音帶，每個音都有點軟、有點歪。', use: '回憶段落、第二次出現的主題、讓乾淨的編曲變舊。',
    tags: ['搖晃', '懷舊', '嘶聲'], roles: ['harmony', 'lead', 'pad'], knobs: ['move', 'warm', 'pure', 'tape'], demo: ['chords', 57],
    play: { range: [41, 84], sweet: [48, 74], polyphony: 7, touch: 0.8, human: 0.5 },
    parts: [
      ['鍵盤', voice([modes([[1, 0.5, 3.4], [2, 0.22, 2], [3, 0.16, 1.3], [4, 0.07, 0.7], [5, 0.06, 0.5]])], [0.012, 4, 0.05, 0.35], { pitchEnv: { semis: -0.6, decay: 0.16 }, vibrato: { rate: 0.71, depth: 17, delay: 0 }, drive: 0.1, keyDecay: 0.2, body: [{ hz: 900, q: 0.9, db: 3 }], gm: 4 })],
      ['舊管樂', voice([harm([0.5, 0.3, 0.2, 0.1, 0.06], 0.55, { detune: 6 })], [0.14, 1, 0.75, 0.4], { vibrato: { rate: 1.13, depth: 13, delay: 0 }, tremolo: { rate: 6.4, depth: 0.16 }, body: [{ hz: 1300, q: 1.2, db: 3 }] }), { gain: 0.55, pan: 0.15 }],
      ['嘶聲', voice([noise('highpass', 10, 0.5, 0.1), noise('bandpass', 7, 0.6, 0.08)], [0.03, 0.4, 0.9, 0.3], { tremolo: { rate: 2.9, depth: 0.35 } }), { gain: 0.32 }],
    ],
    fx: [['tape', 1, { wow: 0.45, flutter: 0.4, dull: 4200 }], ['reverb', 0.12, { size: 1.4, tone: 2800, pre: 0.01 }]],
  },
  'snd-wire': {
    made: 'FM 合成的電流聲：高指數的 1：2 加不協和的高頻，起音像火花（每秒 20 次的雜訊），掃動的共振與位元粉碎',
    feel: '把手靠近通電的線，麻麻的，邊緣冒著小火花。', use: '粗暴的主奏、電子段落的裂口、短短一下的警告。',
    tags: ['通電', '粗糙', '亮'], roles: ['lead', 'fx', 'rhythm'], knobs: ['drive', 'bright', 'pure', 'crush'], demo: ['pulse', 57],
    play: { range: [36, 86], sweet: [45, 72], polyphony: 4, touch: 0.8, human: 0.1 },
    parts: [
      ['電流', voice([fm(1, 2, 4.6, 0.3, { hold: 0.7, decay: 0.5 }), harm([0.1, 0.16], 0.6)], [0.003, 0.5, 0.74, 0.06], { drive: 0.1, filter: { type: 'lowpass', base: 7, q: 6, env: 1.4, envDecay: 0.25, keytrack: 0.4 }, filterLfo: { rate: 8.3, depth: 1500 }, velToBright: 0.7, gm: 87 })],
      ['火花', voice([noise('bandpass', 9, 3, 1.2, { decay: 0.16, floor: 0.12 }), fm(5.3, 1.9, 2.6, 0.16, { hold: 0.3, decay: 0.12, shape: { d: 0.3, s: 0.12 } })], [0.002, 0.3, 0.5, 0.06], { tremolo: { rate: 20, depth: 1 }, drive: 0.1 }), { gain: 0.8 }],
    ],
    fx: [['crush', 0.3, { bits: 5 }]],
  },
  'snd-machine-heart': {
    made: '兩下低頻重擊（相隔 0.17 秒，像心跳）加上被切成每秒 6.7 下的鋸齒波引擎與活塞的氣聲',
    feel: '機房裡有顆心，「砰、砰」，然後按著鍵它就一直轉。', use: '低音聲部的脈搏、緊張感、讓一個長音自己有節奏。',
    tags: ['機械', '週期', '低'], roles: ['bass', 'rhythm', 'fx'], knobs: ['weight', 'move', 'drive', 'long'], demo: ['long', 38],
    play: { range: [28, 67], sweet: [31, 52], polyphony: 3, touch: 0.9, human: 0.05 },
    parts: [
      ['第一下', voice([modes([[1, 1, 0.5], [2, 0.4, 0.24], [3.1, 0.2, 0.12]]), noise('lowpass', 6, 0.8, 0.8, { decay: 0.03 })], [0.003, 0.6, 0, 0.12], { pitchEnv: { semis: 7, decay: 0.06 }, drive: 0.08, gm: 118 })],
      ['第二下', voice([modes([[1, 1, 0.34], [2, 0.5, 0.16]]), noise('lowpass', 9, 0.8, 0.5, { decay: 0.02 })], [0.003, 0.4, 0, 0.12], { pitchEnv: { semis: 5, decay: 0.05 }, drive: 0.06 }), { delay: 0.17, gain: 0.62 }],
      ['引擎', voice([wave('sawtooth', 0.4, { detune: -4 }), wave('square', 0.3, { ratio: 2, detune: 5 })], [0.35, 0.6, 0.9, 0.14], { tremolo: { rate: 6.7, depth: 1 }, filter: { type: 'lowpass', base: 4.5, q: 3, keytrack: 0.4 }, filterLfo: { rate: 0.42, depth: 900 }, drive: 0.05 }), { gain: 0.5 }],
      ['活塞的氣', voice([noise('bandpass', 22, 1.6, 0.7)], [0.4, 0.4, 0.9, 0.12], { tremolo: { rate: 3.35, depth: 1 } }), { gain: 0.24, pan: 0.35 }],
    ],
  },
  'snd-machine-bell': {
    made: '模態合成：鑄鐵鐘的低鳴、小三度與高泛音，鐘錘以每秒 14 下連打，約 0.7 秒內變弱，加 FM 的鐵鏽起音',
    feel: '下工鈴，鐵錘連敲同一個地方，鐵殼嗡嗡地不肯停。', use: '宣告開始或結束、粗獷的節奏、和小調一起用。',
    tags: ['鑄鐵', '連打', '嗡鳴'], roles: ['fx', 'rhythm', 'deco'], knobs: ['pure', 'long', 'drive', 'reverb'], demo: ['hit', 60],
    play: { range: [40, 86], sweet: [48, 74], polyphony: 5, touch: 1, human: 0.15 },
    parts: [
      ['鐘殼', voice([modes([[0.5, 0.42, 3.4], [1, 0.5, 2.2], [1.2, 0.26, 1.7], [2, 0.4, 1.4], [2.67, 0.2, 0.8], [3.01, 0.2, 0.7], [4.16, 0.16, 0.45], [5.43, 0.1, 0.3]])], [0.002, 4, 0, 1.3], { keyDecay: 0.35, drive: 0.05, gm: 14 })],
      ['鐘錘連打', voice([modes([[2, 0.5], [2.74, 0.34], [5.43, 0.3], [8.1, 0.16]], 0.8, { shape: { d: 0.75, s: 0 } }), noise('bandpass', 7, 1.4, 0.6, { decay: 0.6 })], [0.002, 0.8, 0, 0.2], { tremolo: { rate: 14, depth: 1 } }), { gain: 0.55, pan: 0.15 }],
      ['鐵鏽', voice([fm(1.2, 1.414, 4.5, 0.4, { hold: 0.1, decay: 0.2, shape: { d: 0.35, s: 0 } })], [0.002, 0.4, 0, 0.15], { drive: 0.1 }), { gain: 0.35 }],
    ],
    fx: [['reverb', 0.18, { size: 2.4, tone: 3800, pre: 0.02 }]],
  },
  'snd-creature-voice': {
    made: '聲帶般的鋸齒波穿過兩張會動的嘴（共振的帶通濾波器先「喔」再「啊」），音高往上問、第二聲再垂下來；加喉音顫動與濕濕的氣聲',
    feel: '不知道什麼動物在問你問題，嘴巴開了又合。', use: '角色出場、和旋律一問一答、讓人停下來聽的一個音。',
    tags: ['有機', '開合', '喉音'], roles: ['answer', 'fx', 'lead'], knobs: ['sway', 'move', 'pure', 'weight'], demo: ['melody', 50],
    play: { range: [36, 74], sweet: [43, 64], polyphony: 3, touch: 1, human: 0.7 },
    parts: [
      ['喔', voice([wave('sawtooth', 0.4, { shape: { d: 0.55, s: 0.12 } }), fm(1.5, 1, 1.2, 0.12, { hold: 0.8, decay: 0.6, shape: { d: 0.6, s: 0.3 } })], [0.04, 0.4, 0.85, 0.16], { pitchEnv: { semis: -5, decay: 0.3 }, vibrato: { rate: 6.8, depth: 34, delay: 0.3 }, filter: { type: 'bandpass', base: 1.15, q: 1.8, env: 0.9, envDecay: 0.35, keytrack: 0.15 }, body: [{ hz: 400, q: 3, db: 8 }, { hz: 820, q: 4, db: 6 }], gm: 84 })],
      ['啊', voice([wave('sawtooth', 0.65, { shape: { a: 0.16, d: 1, s: 0.45 } }), noise('bandpass', 7, 1, 0.5, { shape: { a: 0.14, d: 0.7, s: 0.4 } })], [0.05, 0.6, 0.85, 0.22], { pitchEnv: { semis: 2.4, decay: 0.9 }, vibrato: { rate: 5.3, depth: 46, delay: 0.2 }, filter: { type: 'bandpass', base: 3.3, q: 2.2, env: -0.75, envDecay: 0.6, keytrack: 0.12 }, filterLfo: { rate: 1.6, depth: 900, delay: 0.35 }, tremolo: { rate: 19, depth: 0.45 }, body: [{ hz: 860, q: 3, db: 7 }, { hz: 2500, q: 3, db: 7 }] }), { delay: 0.17, pan: 0.1, gain: 1.1 }],
    ],
    fx: [['reverb', 0.13, { size: 1.5, tone: 3600, pre: 0.012 }]],
  },
  'snd-cricket': {
    made: '摩擦翅膀的方法：高兩個八度的窄音被帶通濾波器每秒來回掃過 13.5 次，外面再包一層每秒 2.6 次的鳴叫；兩隻蟲不同速',
    feel: '夏天晚上的草叢，兩隻蟲各叫各的，偶爾對上。', use: '夜景、安靜段落的底、代替沙鈴的細小脈搏。',
    tags: ['夜', '細碎', '週期'], roles: ['fx', 'rhythm', 'deco'], knobs: ['move', 'soft', 'far', 'pan'], demo: ['long', 64],
    play: { range: [50, 76], sweet: [55, 71], polyphony: 4, touch: 0.7, human: 0.5 },
    parts: [
      ['近的那隻', voice([harm([0, 0, 0, 0.8, 0, 0, 0, 0.14], 0.6), noise('bandpass', 4, 16, 1.2)], [0.02, 0.3, 0.9, 0.12], { filter: { type: 'bandpass', base: 6.2, q: 6, keytrack: 1 }, filterLfo: { rate: 13.5, depth: 1500 }, tremolo: { rate: 2.6, depth: 1 }, vibrato: { rate: 2.6, depth: 14, delay: 0 }, gm: 123, gain: 0.9 }), { pan: -0.45 }],
      ['遠的那隻', voice([harm([0, 0, 0, 0.7], 0.6, { detune: 24 })], [0.25, 0.4, 0.9, 0.2], { filter: { type: 'bandpass', base: 6, q: 5, keytrack: 1 }, filterLfo: { rate: 11.2, depth: 1400 }, tremolo: { rate: 1.9, depth: 1 } }), { pan: 0.6, gain: 0.5, delay: 0.22 }],
      ['草叢', voice([noise('bandpass', 2, 3, 0.3), harm([0.12])], [0.3, 0.5, 0.9, 0.3], { tremolo: { rate: 0.7, depth: 0.5 } }), { gain: 0.4 }],
    ],
    fx: [['reverb', 0.14, { size: 2, tone: 5000, pre: 0.02 }]],
  },
  'snd-cosmic-dust': {
    made: 'FM 合成：四顆微小的鐘聲依序亮起（0、0.13、0.31、0.58 秒，本音、十二度、八度、十九度），散在左右',
    feel: '按下一個音，灰塵一顆一顆被照到，每次都散得很開。', use: '轉場的閃光、句尾、慢板裡的一點驚喜。',
    tags: ['閃爍', '散開', '寬'], roles: ['deco', 'fx', 'answer'], knobs: ['far', 'pure', 'long', 'delay'], demo: ['chords', 67],
    play: { range: [48, 88], sweet: [57, 79], polyphony: 6, touch: 0.9, human: 0.5 },
    parts: [
      ['第一粒', voice([fm(1, 3.51, 0.9, 0.5, { decay: 0.5 }), modes([[1.004, 0.24, 1.8]])], [0.003, 2.4, 0, 1.1], { keyDecay: 0.3, gm: 99 }), { pan: -0.2 }],
      ['第二粒', voice([fm(1, 2.76, 0.7, 0.4, { decay: 0.3 })], [0.004, 1.5, 0, 0.8], { vibrato: { rate: 3.3, depth: 8, delay: 0 } }), { semis: 19, delay: 0.13, gain: 0.42, pan: 0.7 }],
      ['第三粒', voice([fm(1, 5.4, 0.5, 0.4, { decay: 0.4 })], [0.004, 1.8, 0, 0.9], { tremolo: { rate: 8.7, depth: 0.7 } }), { semis: 12, cents: 5, delay: 0.31, gain: 0.5, pan: -0.75 }],
      ['第四粒', voice([modes([[1, 0.5, 1.6], [1.0028, 0.4, 1.4]]), noise('bandpass', 1, 30, 1.4, { decay: 1.2 })], [0.012, 2, 0, 1.1], { pitchEnv: { semis: 0.5, decay: 1.2 } }), { semis: 24, cents: -6, delay: 0.58, gain: 0.34, pan: 0.35 }],
    ],
    fx: [['delay', 0.24, { beats: 0.75, back: 0.4, tone: 5200, cross: 0.9 }], ['reverb', 0.26, { size: 3.6, tone: 6800, pre: 0.03 }]],
  },
  'snd-far-star': {
    made: '加法合成：兩個幾乎重疊的純音慢慢拍動，加上很淡的五度與低兩個八度的底；音高 4 秒內微微沉下，長延遲與大空間',
    feel: '很遠很遠的一個亮點，好像在動，又好像沒有。', use: '結尾的最後一個音、極慢的旋律、把畫面拉到最遠。',
    tags: ['遙遠', '極慢', '純'], roles: ['pad', 'lead', 'fx'], knobs: ['far', 'long', 'sway', 'reverb'], demo: ['long', 79],
    play: { range: [55, 96], sweet: [67, 88], polyphony: 5, touch: 0.6, human: 0.2 },
    parts: [
      ['星', voice([modes([[1, 0.55], [1.0017, 0.26], [3.003, 0.05]])], [0.7, 1.5, 0.75, 2], { pitchEnv: { semis: 0.35, decay: 4 }, tremolo: { rate: 3.7, depth: 0.22, delay: 0.8 }, gm: 100 })],
      ['光暈', voice([harm([0.4], 1, { detune: 6 }), modes([[1.5, 0.22], [1.5031, 0.2]])], [1.6, 1.5, 0.85, 2.4], { tremolo: { rate: 0.47, depth: 0.7 }, vibrato: { rate: 0.21, depth: 10, delay: 0 } }), { gain: 0.42, pan: 0.4, delay: 0.3 }],
      ['黑的地方', voice([harm([0.5, 0.2, 0.07]), noise('bandpass', 2, 8, 0.4)], [1.2, 1, 0.9, 2], { tremolo: { rate: 0.17, depth: 0.5 } }), { semis: -24, gain: 0.3, pan: -0.3 }],
    ],
    fx: [['delay', 0.26, { beats: 1.5, back: 0.45, tone: 2200, cross: 0.7 }], ['reverb', 0.4, { size: 4.6, tone: 3600, pre: 0.08 }]],
  },
};
