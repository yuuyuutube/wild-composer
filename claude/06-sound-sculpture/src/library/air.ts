/** Brass, woodwind, synth leads and pads. */
import { fm, harm, modes, noise, voice, wave, type Shelf } from './build';

export const AIR: Shelf = {
  'snd-soft-horn': {
    made: '加法合成：低、中、高三組泛音依序湧上（銅管越響越亮的順序），加吐音的氣聲與音高微微滑入',
    feel: '遠處有人吹號角，聲音從裡面慢慢亮起來，沒有尖角。', use: '副旋律、寬闊的長音、弦樂後面的一層暖光。',
    tags: ['圓', '湧出', '長音'], roles: ['harmony', 'lead', 'pad', 'answer'], knobs: ['soft', 'warm', 'bright', 'reverb'], demo: ['long', 58],
    play: { range: [36, 82], sweet: [45, 72], polyphony: 6, touch: 1, human: 0.25 },
    parts: [
      ['管身', voice([
        harm([0.8, 0.44, 0.2], 0.55, { shape: { a: 0.04 } }),
        harm([0, 0, 0, 0.36, 0.26, 0.18], 0.6, { shape: { a: 0.24, d: 1.4, s: 0.55 } }),
        harm([0, 0, 0, 0, 0, 0, 0.16, 0.12, 0.08, 0.05], 0.6, { shape: { a: 0.36, d: 1.1, s: 0.3 } }),
      ], [0.06, 0.6, 0.86, 0.2], { pitchEnv: { semis: -0.45, decay: 0.11 }, body: [{ hz: 340, q: 1.4, db: 4 }, { hz: 720, q: 1.6, db: 2 }], filter: { type: 'lowpass', base: 4, q: 0.4, env: -0.75, envDecay: 0.55, keytrack: 0.35 }, filterLfo: { rate: 0.8, depth: 360, delay: 0.5 }, velToBright: 0.9, vibrato: { rate: 4.7, depth: 5, delay: 0.6 }, tremolo: { rate: 4.7, depth: 0.08, delay: 0.6 }, gm: 60 })],
      ['氣', voice([noise('bandpass', 2, 1.4, 0.5, { decay: 0.1, floor: 0.12 })], [0.02, 0.2, 0.7, 0.12], { body: [{ hz: 340, q: 1.5, db: 4 }] }), { gain: 0.3 }],
      ['吹開', voice([harm([0, 0, 0.2, 0.3, 0.32, 0.3, 0.26, 0.2, 0.15, 0.1, 0.07], 0.45, { shape: { a: 0.12, d: 1, s: 0.6 } })], [0.05, 0.5, 0.8, 0.16], { body: [{ hz: 900, q: 1.2, db: 3 }] }), { gain: 0.45, velLo: 0.82 }],
    ],
    fx: [['reverb', 0.24, { size: 2.7, tone: 3800, pre: 0.028 }]],
  },
  'snd-brass-stab': {
    made: '減法合成：三支號各差幾音分與幾毫秒，濾波器先衝開再收回，音高從下面勾上來，固定的喇叭口共鳴',
    feel: '一群人同時吹一下就收，邊緣有銅的毛刺。', use: '強調拍點、回答主旋律、段落的驚嘆號。',
    tags: ['短', '有力', '齊奏'], roles: ['rhythm', 'answer', 'harmony'], knobs: ['bright', 'thick', 'long', 'reverb'], demo: ['hit', 60],
    play: { range: [43, 86], sweet: [52, 77], polyphony: 6, touch: 1, human: 0.3 },
    parts: [
      ['第一支', voice([wave('sawtooth', 0.4, { detune: -5 }), noise('bandpass', 3, 1, 0.35, { decay: 0.03 })], [0.012, 0.3, 0.34, 0.07], { filter: { type: 'lowpass', base: 4.5, q: 1.4, env: 3.6, envDecay: 0.45, keytrack: 0.5 }, velToBright: 0.95, pitchEnv: { semis: -1.1, decay: 0.06 }, body: [{ hz: 620, q: 1.3, db: 3 }, { hz: 1500, q: 1.2, db: 5 }], gm: 61 }), { pan: -0.35 }],
      ['第二支', voice([wave('sawtooth', 0.3, { detune: 9 })], [0.02, 0.26, 0.3, 0.08], { filter: { type: 'lowpass', base: 4, q: 1.3, env: 3.6, envDecay: 0.4, keytrack: 0.5 }, velToBright: 0.95, pitchEnv: { semis: -0.7, decay: 0.08 }, body: [{ hz: 520, q: 1.3, db: 3 }, { hz: 1900, q: 1.2, db: 4 }] }), { pan: 0.35, delay: 0.009 }],
      ['低八度長號', voice([wave('sawtooth', 0.5)], [0.018, 0.34, 0.34, 0.08], { filter: { type: 'lowpass', base: 5, q: 0.9, env: 1.6, envDecay: 0.3, keytrack: 0.4 }, velToBright: 0.9, pitchEnv: { semis: -0.5, decay: 0.07 }, body: [{ hz: 420, q: 1.3, db: 3 }] }), { semis: -12, gain: 0.45, delay: 0.004 }],
    ],
    fx: [['reverb', 0.12, { size: 1.3, tone: 5200, pre: 0.01 }]],
  },
  'snd-flute': {
    made: '加法合成少量泛音，加三段氣息雜訊；起音先碰到高八度再落回，抖音以音量為主、音高為輔',
    feel: '聽得見吹氣的木管感，長音像氣流一樣一波一波。', use: '清澈的旋律、鳥鳴般的裝飾、和尼龍弦對話。',
    tags: ['氣息', '清澈', '長音'], roles: ['lead', 'answer', 'deco'], knobs: ['pure', 'sway', 'soft', 'reverb'], demo: ['melody', 74],
    play: { range: [57, 98], sweet: [62, 89], polyphony: 4, touch: 0.95, human: 0.3 },
    parts: [
      ['管', voice([harm([0.85, 0.2, 0.09, 0.025], 0.62), modes([[2.01, 0.6, 0.07], [3.02, 0.25, 0.05]], 0.5)], [0.055, 0.25, 0.86, 0.13], { pitchEnv: { semis: -0.28, decay: 0.07 }, vibrato: { rate: 5, depth: 7, delay: 0.35 }, tremolo: { rate: 5, depth: 0.3, delay: 0.35 }, body: [{ hz: 800, q: 1.2, db: 2 }], gm: 73 })],
      ['氣息', voice([noise('bandpass', 1, 5, 0.75, { decay: 0.1, floor: 0.4 }), noise('bandpass', 2.4, 1.6, 0.32, { decay: 0.08, floor: 0.3 }), noise('highpass', 7, 0.6, 0.05, { decay: 0.05, floor: 0.4 })], [0.025, 0.2, 0.8, 0.12], { tremolo: { rate: 5, depth: 0.45, delay: 0.35 } }), { gain: 0.55 }],
      ['用力吹', voice([harm([0, 0.35, 0.3, 0.16, 0.08, 0.04], 0.5)], [0.05, 0.3, 0.8, 0.12], { vibrato: { rate: 5, depth: 7, delay: 0.35 } }), { gain: 0.45, velLo: 0.82 }],
    ],
    fx: [['reverb', 0.18, { size: 2.1, tone: 5400, pre: 0.018 }]],
  },
  'snd-clarinet': {
    made: '加法合成：一端封閉的管子只剩奇次泛音（1、3、5、7…），偶次極弱；幾乎沒有抖音，起音柔',
    feel: '空心、深色、很直的聲音，低音像在木管裡說話。', use: '安靜的主旋律、低音域的獨白、和弦樂疊出暗色。',
    tags: ['空心', '木頭', '平直'], roles: ['lead', 'answer', 'harmony'], knobs: ['warm', 'bright', 'soft', 'reverb'], demo: ['melody', 60],
    play: { range: [50, 91], sweet: [52, 79], polyphony: 4, touch: 1, human: 0.25 },
    parts: [
      ['管', voice([harm([0.9, 0.03, 0.62, 0.04, 0.38, 0.05, 0.2, 0.05, 0.12, 0.04, 0.07, 0.03, 0.04], 0.5)], [0.05, 0.3, 0.92, 0.1], { filter: { type: 'lowpass', base: 5.5, q: 0.7, env: -0.55, envDecay: 0.16, keytrack: 0.35 }, filterLfo: { rate: 0.85, depth: 420, delay: 0.25 }, tremolo: { rate: 0.6, depth: 0.2 }, velToBright: 0.9, vibrato: { rate: 4.2, depth: 5, delay: 0.6 }, body: [{ hz: 1500, q: 1.4, db: 3 }, { hz: 700, q: 1.2, db: -1.5 }], gm: 71 })],
      ['簧片與按鍵', voice([noise('bandpass', 5, 1.4, 0.4, { decay: 0.05, floor: 0.3 }), noise('bandpass', 2, 3, 0.4, { decay: 0.014 })], [0.006, 0.2, 0.6, 0.06]), { gain: 0.3 }],
    ],
    fx: [['reverb', 0.13, { size: 1.6, tone: 4400, pre: 0.012 }]],
  },
  'snd-reed': {
    made: '減法合成的鋸齒簧片，加一個低八度的顫動製造沙啞，喉嚨般的固定共鳴與大量氣聲；音從下面滑上來',
    feel: '沙沙的、靠在耳邊的簧片，聲帶好像有點受傷。', use: '深夜的獨奏、慢板的回答句、需要一點粗糙的旋律。',
    tags: ['沙啞', '氣聲', '滑入'], roles: ['lead', 'answer'], knobs: ['pure', 'sway', 'warm', 'reverb'], demo: ['long', 60],
    play: { range: [44, 86], sweet: [50, 74], polyphony: 3, touch: 1, human: 0.4 },
    parts: [
      ['簧片', voice([wave('sawtooth', 0.45), fm(1.5, 1, 0.9, 0.16, { hold: 0.7, decay: 0.8 })], [0.045, 0.4, 0.84, 0.12], { filter: { type: 'lowpass', base: 4.2, q: 0.9, env: 0.6, envDecay: 0.3, keytrack: 0.4 }, velToBright: 0.9, pitchEnv: { semis: -1.1, decay: 0.14 }, vibrato: { rate: 5.1, depth: 17, delay: 0.42 }, filterLfo: { rate: 1.1, depth: 380, delay: 0.3 }, tremolo: { rate: 5.1, depth: 0.2, delay: 0.42 }, body: [{ hz: 560, q: 2.2, db: 6 }, { hz: 1350, q: 2.4, db: 5 }, { hz: 2700, q: 2, db: 2 }], gm: 66 })],
      ['氣聲', voice([noise('bandpass', 5, 0.7, 0.55, { decay: 0.2, floor: 0.5 }), noise('bandpass', 1.5, 2, 0.4, { decay: 0.3, floor: 0.4 })], [0.02, 0.3, 0.8, 0.16], { tremolo: { rate: 17, depth: 0.45 }, body: [{ hz: 560, q: 2, db: 5 }, { hz: 1350, q: 2, db: 4 }] }), { gain: 0.42 }],
    ],
    fx: [['reverb', 0.16, { size: 1.8, tone: 3800, pre: 0.014 }]],
  },

  // ── synth leads ──
  'snd-square-lead': {
    made: '兩個錯開 9 音分的方波互相推移（寬度一直在變），起音有一下高八度的電子「嗶」',
    feel: '老遊戲機般的方方直直，但中間是活的，會輕輕扭動。', use: '跳躍的主旋律、快速的裝飾音、電子與遊戲感的曲子。',
    tags: ['電子', '復古', '直接'], roles: ['lead', 'deco', 'answer'], knobs: ['bright', 'move', 'sway', 'thick'], demo: ['melody', 72],
    play: { range: [45, 98], sweet: [57, 86], polyphony: 6, touch: 0.6, human: 0 },
    parts: [
      ['方波', voice([wave('square', 0.34, { detune: -4.5 }), wave('square', 0.3, { detune: 4.5 })], [0.003, 0.16, 0.72, 0.05], { filter: { type: 'lowpass', base: 7, q: 0.6, env: 0.5, envDecay: 0.1, keytrack: 0.6 }, velToBright: 0.6, vibrato: { rate: 6.2, depth: 13, delay: 0.28 }, gm: 80 })],
      ['嗶', voice([wave('square', 0.4, { shape: { d: 0.045, s: 0 } })], [0.002, 0.06, 0, 0.03], { filter: { type: 'lowpass', base: 5, q: 0.7, keytrack: 0.6 } }), { semis: 12, gain: 0.45 }],
    ],
  },
  'snd-glide-lead': {
    made: '減法合成：鋸齒波加低八度方波，共振濾波器跟著每個音推開，晚到的抖音與長滑行；單音',
    feel: '一條發亮的橡皮線，從一個音拉到下一個音。', use: '連成一線的主旋律、獨奏段、把兩個音之間變成重點。',
    tags: ['滑行', '電子', '歌唱'], roles: ['lead', 'answer'], knobs: ['sway', 'bright', 'thick', 'delay'], demo: ['melody', 69],
    play: { range: [40, 93], sweet: [52, 81], voices: 'mono', polyphony: 1, glide: 0.11, touch: 0.85, human: 0 },
    parts: [
      ['鋸齒', voice([wave('sawtooth', 0.34, { detune: 4 }), wave('sawtooth', 0.16, { detune: -8 })], [0.03, 0.5, 0.88, 0.14], { filter: { type: 'lowpass', base: 6, q: 9, env: -0.65, envDecay: 0.5, keytrack: 0.7 }, filterLfo: { rate: 0.8, depth: 420, delay: 0.4 }, velToBright: 0.7, vibrato: { rate: 5.6, depth: 20, delay: 0.38 }, gm: 81 })],
      ['低八度方波', voice([wave('square', 0.3)], [0.012, 0.4, 0.8, 0.12], { filter: { type: 'lowpass', base: 5, q: 0.7, keytrack: 0.6 }, vibrato: { rate: 5.6, depth: 14, delay: 0.38 } }), { semis: -12, gain: 0.3 }],
    ],
    fx: [['delay', 0.16, { beats: 0.75, back: 0.28, tone: 2600, cross: 0.4 }]],
  },
  'snd-whistle': {
    made: '一個幾乎純的正弦波，加緊貼著音高的窄氣流雜訊；從下面滑進音高，抖音略寬',
    feel: '有人邊走邊吹口哨，氣有點漏，音高彎彎的。', use: '輕鬆的主旋律、片頭、讓一段音樂突然有人在場。',
    tags: ['純', '氣流', '彎曲'], roles: ['lead', 'deco'], knobs: ['sway', 'pure', 'far', 'reverb'], demo: ['melody', 81],
    play: { range: [65, 100], sweet: [72, 93], polyphony: 2, touch: 0.7, human: 0.45 },
    parts: [
      ['哨音', voice([harm([1, 0.035, 0.012], 0.7)], [0.04, 0.2, 0.88, 0.09], { pitchEnv: { semis: -1.7, decay: 0.13 }, vibrato: { rate: 5.7, depth: 26, delay: 0.24 }, tremolo: { rate: 5.7, depth: 0.14, delay: 0.24 }, gm: 78 })],
      ['嘴邊的氣', voice([noise('bandpass', 1, 11, 1.6, { decay: 0.12, floor: 0.35 }), noise('highpass', 3.4, 0.6, 0.05)], [0.02, 0.2, 0.8, 0.1], { pitchEnv: { semis: -1.7, decay: 0.13 }, tremolo: { rate: 7.9, depth: 0.4 } }), { gain: 0.34 }],
    ],
    fx: [['reverb', 0.2, { size: 1.9, tone: 5000, pre: 0.016 }]],
  },

  // ── pads ──
  'snd-warm-pad': {
    made: '減法合成：左右兩組鋸齒波與三角波各自飄移，低的濾波器很慢地開合，加低八度',
    feel: '厚毯子一樣的和弦，邊緣一直輕輕起伏。', use: '填滿後面、讓旋律站在前面、整首歌的底色。',
    tags: ['厚', '暖', '長音'], roles: ['pad', 'harmony'], knobs: ['thick', 'warm', 'move', 'chorus'], demo: ['chords', 57],
    play: { range: [33, 88], sweet: [45, 74], polyphony: 8, touch: 0.6, human: 0.05 },
    parts: [
      ['左', voice([wave('sawtooth', 0.32, { detune: -9 }), wave('triangle', 0.5, { detune: 2 })], [0.42, 1.4, 0.82, 1], { filter: { type: 'lowpass', base: 2.2, q: 0.8, env: 0.5, envDecay: 1.6, keytrack: 0.45 }, filterLfo: { rate: 0.13, depth: 620 }, velToBright: 0.5, gm: 89 }), { pan: -0.45 }],
      ['右', voice([wave('sawtooth', 0.32, { detune: 9 }), wave('triangle', 0.4, { detune: -3 })], [0.55, 1.4, 0.85, 1.2], { filter: { type: 'lowpass', base: 2, q: 0.8, env: 0.6, envDecay: 2.2, keytrack: 0.45 }, filterLfo: { rate: 0.17, depth: 560 }, velToBright: 0.5 }), { pan: 0.45 }],
      ['低八度', voice([wave('triangle', 0.7), harm([0.3, 0.12])], [0.5, 1, 0.9, 1], { tremolo: { rate: 0.19, depth: 0.22 } }), { semis: -12, gain: 0.42 }],
    ],
    fx: [['chorus', 0.35, { rate: 0.45, depth: 0.5 }], ['reverb', 0.2, { size: 2.8, tone: 4200, pre: 0.015 }]],
  },
  'snd-choir': {
    made: '減法合成：三組聲帶般的波形經過不會隨音高移動的嘴型共鳴，嘴從「嗚」慢慢張成「啊」，加氣聲',
    feel: '一群人沒有歌詞地唱，一開始閉著嘴，慢慢張開。', use: '副歌後的長和弦、寬闊的畫面、停下來的瞬間。',
    tags: ['人聲感', '張開', '長音'], roles: ['pad', 'harmony', 'lead'], knobs: ['soft', 'sway', 'far', 'reverb'], demo: ['chords', 60],
    play: { range: [43, 86], sweet: [50, 77], polyphony: 8, touch: 0.7, human: 0.25 },
    parts: [
      // closed mouth first: two low formants, fading as the open mouth takes over
      ['嗚', voice([harm([0.8, 0.5, 0.3, 0.2, 0.14, 0.1, 0.07, 0.05], 0.6, { detune: -6, shape: { a: 0.12, d: 1.6, s: 0.35 } }), noise('bandpass', 4, 0.8, 0.07)], [0.2, 0.8, 0.9, 0.5], { filter: { type: 'lowpass', base: 2.4, q: 0.6, keytrack: 0.2 }, vibrato: { rate: 5, depth: 14, delay: 0.5 }, body: [{ hz: 330, q: 3, db: 9 }, { hz: 750, q: 4, db: 6 }], gm: 52 }), { pan: -0.3 }],
      ['啊', voice([wave('sawtooth', 0.3, { detune: 5, shape: { a: 0.7 } }), wave('sawtooth', 0.22, { detune: -9, shape: { a: 0.9 } })], [0.25, 1, 0.9, 0.55], { filter: { type: 'lowpass', base: 3.6, q: 0.5, keytrack: 0.1 }, vibrato: { rate: 5.6, depth: 17, delay: 0.7 }, body: [{ hz: 700, q: 4, db: 12 }, { hz: 1120, q: 5, db: 10 }, { hz: 2650, q: 5, db: 9 }, { hz: 380, q: 2, db: -5 }] }), { pan: 0.3, gain: 0.7 }],
      ['另一群人', voice([harm([0.6, 0.45, 0.4, 0.34, 0.26, 0.18, 0.14, 0.1, 0.08, 0.06], 0.45, { detune: 11, shape: { a: 0.5 } }), noise('bandpass', 6, 0.9, 0.08, { shape: { a: 0.5 } })], [0.35, 1, 0.9, 0.6], { vibrato: { rate: 4.5, depth: 15, delay: 0.9 }, tremolo: { rate: 0.37, depth: 0.2 }, body: [{ hz: 600, q: 4, db: 9 }, { hz: 1000, q: 5, db: 7 }, { hz: 2900, q: 5, db: 6 }] }), { gain: 0.55, delay: 0.03 }],
    ],
    fx: [['reverb', 0.3, { size: 3.2, tone: 4800, pre: 0.025 }]],
  },
  'snd-slow-sweep': {
    made: '減法合成：很尖的共振用大約 7 秒慢慢往上爬，同時另一層往下掉，1.4 秒後再加進高八度；相位效果',
    feel: '一扇很重的門慢慢打開，光從縫裡擠出來。', use: '開場、轉場、一個和弦撐八拍也不會停住。',
    tags: ['緩慢', '共振', '變化'], roles: ['pad', 'fx'], knobs: ['move', 'bright', 'long', 'phaser'], demo: ['long', 48],
    play: { range: [28, 79], sweet: [36, 64], polyphony: 6, touch: 0.6, human: 0.05 },
    parts: [
      ['往上開', voice([wave('sawtooth', 0.4, { detune: -7 }), wave('square', 0.24, { detune: 6 })], [0.5, 2, 0.85, 1.6], { filter: { type: 'lowpass', base: 13, q: 7, env: -0.93, envDecay: 7, keytrack: 0.4 }, filterLfo: { rate: 0.11, depth: 300, delay: 3 }, velToBright: 0.3, gm: 95 }), { pan: -0.3 }],
      ['往下關', voice([wave('sawtooth', 0.34, { ratio: 1.5, detune: 4 })], [0.3, 3, 0.5, 1.4], { filter: { type: 'bandpass', base: 1.6, q: 4, env: 8, envDecay: 5, keytrack: 0.4 } }), { pan: 0.35, gain: 0.6 }],
      ['晚來的高處', voice([wave('triangle', 0.4, { ratio: 2, detune: 8 }), harm([0, 0, 0.18, 0, 0.12], 0.6)], [2.2, 2, 0.8, 1.8], { tremolo: { rate: 0.31, depth: 0.5 } }), { delay: 1.4, gain: 0.5 }],
    ],
    fx: [['phaser', 0.4, { rate: 0.09, depth: 0.7, back: 0.35 }], ['reverb', 0.22, { size: 3.4, tone: 5200, pre: 0.02 }]],
  },
};

