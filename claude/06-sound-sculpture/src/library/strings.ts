/** Plucked, bowed and slapped strings: guitars, basses, orchestral strings, harp. */
import { fm, harm, modes, noise, string, voice, wave, type Shelf } from './build';

export const STRINGS: Shelf = {
  'snd-nylon': {
    made: '模態合成：依撥弦點（弦長五分之一）算出每個泛音的大小與衰減，加指腹雜訊與三個木箱共鳴',
    feel: '指腹撥過軟弦，暖而有木箱味，高音先走、低音留下。', use: '分解和弦、親密的旋律、不插電感的段落。',
    tags: ['撥弦', '木箱', '溫暖'], roles: ['harmony', 'lead', 'answer'], knobs: ['warm', 'soft', 'long', 'reverb'], demo: ['melody', 62],
    play: { range: [40, 88], sweet: [47, 74], polyphony: 8, touch: 1, human: 0.35 },
    parts: [
      ['弦', voice([modes(string({ n: 10, at: 0.2, tilt: 1.15, B: 0.00008, t: 2.7, loss: 0.075 }))], [0.003, 3.2, 0, 0.22], { pitchEnv: { semis: 0.14, decay: 0.07 }, filter: { type: 'lowpass', base: 8, q: 0.4, env: 0.8, envDecay: 0.12, keytrack: 0.6 }, velToBright: 0.75, keyDecay: 0.45, body: [{ hz: 108, q: 3, db: 5 }, { hz: 216, q: 3, db: 4 }, { hz: 430, q: 2.5, db: 2.5 }], gm: 24 })],
      ['指腹', voice([noise('bandpass', 5, 0.8, 0.6, { decay: 0.02 }), noise('lowpass', 1.3, 0.8, 0.8, { decay: 0.035 })], [0.002, 0.1, 0, 0.05], { body: [{ hz: 220, q: 2, db: 6 }] }), { gain: 0.42 }],
      ['指甲', voice([modes(string({ n: 10, at: 0.09, tilt: 0.6, t: 0.7, loss: 0.03, from: 5 })), noise('highpass', 9, 0.7, 0.2, { decay: 0.01 })], [0.002, 0.8, 0, 0.12], { keyDecay: 0.4 }), { gain: 0.3, velLo: 0.82 }],
    ],
    fx: [['reverb', 0.1, { size: 1.2, tone: 4400, pre: 0.008 }]],
  },
  'snd-clean-gtr': {
    made: '模態合成：鋼弦的泛音乘上拾音器位置造成的缺口，兩條弦微微錯開，加撥片聲與拾音器共振',
    feel: '乾淨的電吉他感，有鋼弦的彈性和一點中高頻的亮。', use: '切分的和弦、有空間的單音句、疊在電鋼琴旁邊。',
    tags: ['鋼弦', '清楚', '有彈性'], roles: ['harmony', 'lead', 'rhythm'], knobs: ['bright', 'move', 'long', 'chorus'], demo: ['chords', 59],
    play: { range: [40, 90], sweet: [50, 77], polyphony: 8, touch: 0.95, human: 0.25 },
    parts: [
      ['鋼弦', voice([modes(string({ n: 11, at: 0.14, ear: 0.23, tilt: 0.62, B: 0.00012, t: 3.6, loss: 0.035 }), 0.6), modes([[1.0014, 0.36, 4.4], [2.003, 0.22, 3]], 0.5)], [0.002, 5.5, 0, 0.16], { pitchEnv: { semis: 0.22, decay: 0.06 }, body: [{ hz: 2700, q: 1.3, db: 4 }, { hz: 420, q: 1, db: -2 }], keyDecay: 0.4, gm: 27 })],
      ['撥片', voice([noise('bandpass', 8, 1.2, 0.8, { decay: 0.012 }), noise('highpass', 16, 0.7, 0.25, { decay: 0.02 })], [0.002, 0.06, 0, 0.04]), { gain: 0.35 }],
      ['用力撥', voice([modes([[5, 0.3, 0.6], [7, 0.34, 0.45], [9.01, 0.24, 0.32], [12.03, 0.16, 0.2]])], [0.002, 1, 0, 0.1], { drive: 0.1 }), { gain: 0.4, velLo: 0.82 }],
    ],
    fx: [['chorus', 0.26, { rate: 0.8, depth: 0.28 }], ['reverb', 0.13, { size: 1.6, tone: 5200, pre: 0.01 }]],
  },
  'snd-muted-gtr': {
    made: '模態合成：手掌壓住琴橋，泛音在 0.1–0.4 秒內消失，加低沉的掌聲與撥片聲',
    feel: '「嘟、嘟」的短音，有弦的高度但沒有尾巴，像用指節敲桌子。', use: '十六分音符的節奏型、旋律底下的脈搏、段落推進。',
    tags: ['短', '悶', '節奏'], roles: ['rhythm', 'harmony', 'answer'], knobs: ['long', 'thick', 'soft', 'delay'], demo: ['pulse', 52],
    play: { range: [38, 84], sweet: [43, 69], polyphony: 6, touch: 1, human: 0.3 },
    parts: [
      ['壓住的弦', voice([modes(string({ n: 9, at: 0.16, tilt: 0.9, B: 0.0002, t: 0.36, loss: 0.045 }))], [0.002, 0.6, 0, 0.09], { pitchEnv: { semis: 0.5, decay: 0.035 }, filter: { type: 'lowpass', base: 7, q: 1.1, env: 1.6, envDecay: 0.06, keytrack: 0.5 }, velToBright: 0.9, keyDecay: 0.25, body: [{ hz: 190, q: 1.6, db: 4 }, { hz: 820, q: 1.6, db: 3 }], gm: 28 })],
      ['手掌與撥片', voice([noise('lowpass', 2, 0.9, 1, { decay: 0.03 }), noise('bandpass', 11, 1.6, 0.45, { decay: 0.012 })], [0.002, 0.1, 0, 0.04]), { gain: 0.5 }],
    ],
  },
  'snd-harp': {
    made: '模態合成：靠近弦中央撥弦（偶次泛音變弱），長衰減，再由晚一點出現的鄰弦共振拉長',
    feel: '指腹離開弦的那一刻是圓的，之後整件樂器跟著輕輕響。', use: '琶音、上行下行的滑奏、開場與過場。',
    tags: ['圓', '長尾音', '共振'], roles: ['deco', 'harmony', 'answer'], knobs: ['long', 'soft', 'far', 'reverb'], demo: ['chords', 60],
    play: { range: [28, 100], sweet: [48, 84], polyphony: 14, touch: 1, human: 0.25 },
    parts: [
      ['弦', voice([modes(string({ n: 9, at: 0.42, tilt: 1.35, t: 4, loss: 0.12 }))], [0.004, 5, 0, 1.6], { filter: { type: 'lowpass', base: 8, q: 0.3, env: 0.6, envDecay: 0.2, keytrack: 0.5 }, velToBright: 0.8, keyDecay: 0.5, body: [{ hz: 190, q: 1.4, db: 2.5 }, { hz: 520, q: 1.6, db: 2 }], gm: 46 })],
      // the neighbours that share harmonics start to move only after the plucked string has fed them
      ['跟著響的鄰弦', voice([modes([[1.002, 0.24, 6], [2.003, 0.2, 5], [2.996, 0.1, 3.5], [4.004, 0.05, 2.5]], 1, { shape: { a: 0.35 } })], [0.05, 6, 0, 1.9], { keyDecay: 0.5, tremolo: { rate: 0.9, depth: 0.25 } }), { gain: 0.8 }],
      ['指腹', voice([noise('bandpass', 3, 0.9, 0.5, { decay: 0.018 })], [0.003, 0.06, 0, 0.04]), { gain: 0.3 }],
    ],
    fx: [['reverb', 0.2, { size: 2.6, tone: 5200, pre: 0.02 }]],
  },

  // ── bass ──
  'snd-finger-bass': {
    made: '模態合成：弦長四分之一處撥弦，乘上拾音器位置，加指尖的悶響與輕微飽和；彈重時多一層咬字',
    feel: '指尖撥粗弦，圓、紮實，尾音平平地留著。', use: '大多數編曲都坐得住的低音，跟大鼓一起走。',
    tags: ['紮實', '指彈', '中性'], roles: ['bass'], knobs: ['weight', 'warm', 'long', 'drive'], demo: ['bass', 33],
    play: { range: [28, 67], sweet: [28, 50], polyphony: 4, touch: 1, human: 0.25 },
    parts: [
      ['弦', voice([modes(string({ n: 8, at: 0.25, ear: 0.17, tilt: 0.8, B: 0.0001, t: 2.6, loss: 0.035 }), 0.5), harm([0, 0, 0, 0, 0, 0, 0, 0, 0.2, 0.22, 0.2, 0.16, 0.14, 0.14, 0.12, 0.1, 0.08, 0.07, 0.06, 0.05], 0.3, { shape: { d: 0.9, s: 0.06 } })], [0.004, 4, 0, 0.1], { filter: { type: 'lowpass', base: 9, q: 0.7, env: 0.7, envDecay: 0.15, keytrack: 0.4 }, velToBright: 0.8, keyDecay: 0.3, drive: 0.05, body: [{ hz: 720, q: 1.1, db: 3.5 }], gm: 33 })],
      ['指尖', voice([noise('lowpass', 4, 0.8, 0.9, { decay: 0.03 }), noise('bandpass', 22, 1.2, 0.3, { decay: 0.014 })], [0.002, 0.08, 0, 0.04]), { gain: 0.45 }],
      ['咬字', voice([modes(string({ n: 9, at: 0.11, tilt: 0.45, t: 0.7, loss: 0.02, from: 4 }))], [0.002, 0.8, 0, 0.08], { drive: 0.1, body: [{ hz: 1500, q: 1.4, db: 4 }] }), { gain: 0.45, velLo: 0.82 }],
    ],
  },
  'snd-upright': {
    made: '模態合成：短衰減的粗弦加上三個大木箱共鳴，起音音高略高再落下，指板有一點木頭聲',
    feel: '大木箱裡「嘣」一聲，圓而短，尾端有木頭的鼻音。', use: '走路般的四分音符低音、爵士與民謠感的伴奏。',
    tags: ['木箱', '短', '不插電感'], roles: ['bass'], knobs: ['warm', 'long', 'soft', 'reverb'], demo: ['bass', 36],
    play: { range: [28, 62], sweet: [28, 50], polyphony: 3, touch: 1, human: 0.45 },
    parts: [
      ['粗弦', voice([modes([[1, 0.8, 1.2], [2, 0.8, 0.85], [3.003, 0.55, 0.6], [4.01, 0.36, 0.42], [5.02, 0.26, 0.32], [6.04, 0.2, 0.24]]), harm([0, 0, 0, 0, 0, 0, 0.16, 0.16, 0.14, 0.12, 0.1, 0.1, 0.08, 0.07, 0.06, 0.05, 0.05, 0.04], 0.6, { shape: { d: 0.22, s: 0 } })], [0.008, 1.7, 0, 0.14], { pitchEnv: { semis: 0.55, decay: 0.1 }, keyDecay: 0.45, body: [{ hz: 98, q: 2.6, db: 5 }, { hz: 205, q: 2.4, db: 5 }, { hz: 560, q: 2, db: 4 }], gm: 32 })],
      // the string bends the bridge: the nasal colour comes up after the thump
      ['木頭的鼻音', voice([modes([[3, 0.4, 1.1], [4, 0.4, 0.95], [5.01, 0.34, 0.8], [7.03, 0.3, 0.6]], 1, { shape: { a: 0.05 } })], [0.01, 1, 0, 0.12], { body: [{ hz: 480, q: 3, db: 6 }], keyDecay: 0.4 }), { gain: 0.7 }],
      ['手指與指板', voice([noise('lowpass', 7, 0.8, 1.3, { decay: 0.035 }), noise('bandpass', 24, 1.6, 1.1, { decay: 0.022 })], [0.002, 0.1, 0, 0.05], { body: [{ hz: 180, q: 2, db: 6 }] }), { gain: 0.6 }],
    ],
    fx: [['reverb', 0.09, { size: 0.9, tone: 3400, pre: 0.006 }]],
  },
  'snd-slap-bass': {
    made: '模態合成：32 個泛音（撥弦點很靠近琴橋），金屬品格撞擊的高通雜訊，中頻挖空；重擊時多一層勾弦',
    feel: '拇指敲、手指勾，金屬邊很亮，中間是空的。', use: '切分的放克句、要在鼓的縫隙裡跳出來的低音。',
    tags: ['金屬', '彈跳', '亮'], roles: ['bass', 'rhythm'], knobs: ['bright', 'weight', 'long', 'drive'], demo: ['bass', 33],
    play: { range: [28, 67], sweet: [28, 52], polyphony: 3, touch: 1, human: 0.2 },
    parts: [
      ['敲下的弦', voice([modes(string({ n: 7, at: 0.075, tilt: 0.55, t: 2, loss: 0.012 }), 0.6), harm([0, 0, 0, 0, 0, 0, 0, 0.3, 0.3, 0.28, 0.26, 0.24, 0.16, 0.08, 0.14, 0.2, 0.22, 0.22, 0.2, 0.18, 0.16, 0.14, 0.1, 0.06, 0.1, 0.12, 0.13, 0.13, 0.12, 0.1, 0.09, 0.08], 0.42, { shape: { d: 0.7, s: 0.07 } })], [0.003, 2.4, 0, 0.07], { pitchEnv: { semis: 0.7, decay: 0.035 }, keyDecay: 0.3, body: [{ hz: 85, q: 1.2, db: 6 }, { hz: 480, q: 0.8, db: -9 }, { hz: 1500, q: 1.1, db: 4.5 }], gm: 36 })],
      ['撞到品格', voice([noise('highpass', 34, 0.8, 0.7, { decay: 0.02 }), noise('bandpass', 30, 3, 0.9, { decay: 0.045 })], [0.002, 0.12, 0, 0.04]), { gain: 0.5 }],
      ['勾弦', voice([modes([[6, 0.22, 0.5], [9, 0.26, 0.4], [13, 0.22, 0.28], [18, 0.16, 0.2]]), noise('bandpass', 40, 2, 0.6, { decay: 0.012 })], [0.002, 0.6, 0, 0.05], { pitchEnv: { semis: 1, decay: 0.025 }, drive: 0.08 }), { gain: 0.4, velLo: 0.82 }],
    ],
  },
  'snd-muted-bass': {
    made: '模態合成：平捲弦加海綿墊，只剩六個泛音、0.15–0.5 秒內收完；指尖低頻雜訊',
    feel: '墊了海綿的粗弦，「咚」一下就停，沒有金屬聲。', use: '老靈魂樂感的重複句、和悶音吉他一起當引擎。',
    tags: ['短', '圓', '乾'], roles: ['bass', 'rhythm'], knobs: ['long', 'weight', 'warm', 'drive'], demo: ['bass', 36],
    play: { range: [28, 64], sweet: [28, 50], polyphony: 3, touch: 0.95, human: 0.3 },
    parts: [
      ['墊住的弦', voice([modes([[1, 0.8, 0.52], [2, 0.8, 0.4], [3, 0.6, 0.34], [4, 0.42, 0.26], [5, 0.2, 0.2], [6, 0.12, 0.15]])], [0.004, 0.75, 0, 0.07], { keyDecay: 0.2, drive: 0.04, filter: { type: 'lowpass', base: 8, q: 0.6, keytrack: 0.3 }, velToBright: 0.6, body: [{ hz: 140, q: 1.2, db: 3 }], gm: 33 })],
      ['海綿', voice([noise('lowpass', 3, 0.7, 1.3, { decay: 0.045 })], [0.003, 0.1, 0, 0.05]), { gain: 0.6 }],
    ],
  },
  'snd-sub': {
    made: '加法合成：以正弦波為主，只留很少的低泛音讓小喇叭聽得到，起音有極短的音高下墜',
    feel: '感覺比聽到的多，一整塊平穩的低，邊緣很柔。', use: '長音鋪底、電子節奏、需要把空間讓給別人的編曲。',
    tags: ['深', '平穩', '長音'], roles: ['bass', 'pad'], knobs: ['weight', 'warm', 'drive', 'soft'], demo: ['bass', 33],
    play: { range: [24, 60], sweet: [28, 45], polyphony: 2, touch: 0.6, human: 0.05 },
    parts: [
      ['深處', voice([harm([0.6, 0.12, 0.05])], [0.012, 0.6, 0.86, 0.12], { pitchEnv: { semis: 5, decay: 0.045 }, drive: 0.08, tremolo: { rate: 0.4, depth: 0.12 }, gm: 38 })],
      // what a phone can play of it: quiet, slowly moving, tied to the same note
      ['小喇叭聽得到的邊', voice([wave('triangle', 0.5, { ratio: 2, detune: 3 }), wave('triangle', 0.4, { ratio: 4, detune: -4 })], [0.03, 1.2, 0.6, 0.12], { filter: { type: 'lowpass', base: 7, q: 0.8, keytrack: 0.3 }, filterLfo: { rate: 0.23, depth: 700 } }), { gain: 0.44 }],
    ],
  },
  'snd-acid': {
    made: '減法合成：一個鋸齒波，經過高共振、每個音都快速掃過的低通濾波器與飽和；單音滑行',
    feel: '又黏又酸，每個音都在「嗚哇」地張嘴，越用力越尖。', use: '十六分音符的重複低音、讓一個小節一直變形。',
    tags: ['共振', '咬', '滑行'], roles: ['bass', 'lead', 'fx'], knobs: ['bright', 'move', 'drive', 'weight'], demo: ['pulse', 36],
    play: { range: [28, 72], sweet: [33, 52], voices: 'mono', polyphony: 1, glide: 0.055, touch: 1, human: 0.05 },
    parts: [
      ['鋸齒', voice([wave('sawtooth', 0.3), harm([0.2], 0.6)], [0.003, 0.9, 0.42, 0.04], { filter: { type: 'lowpass', base: 2.2, q: 15, env: 9, envDecay: 0.6, keytrack: 0.45 }, filterLfo: { rate: 0.37, depth: 260 }, velToBright: 1, drive: 0.07, gm: 38 })],
      ['重音', voice([wave('square', 0.4)], [0.002, 0.25, 0, 0.04], { filter: { type: 'bandpass', base: 9, q: 5, env: 1.8, envDecay: 0.12, keytrack: 0.4 }, drive: 0.1 }), { gain: 0.6, velLo: 0.82 }],
    ],
  },
  'snd-synth-bass': {
    made: '減法合成：兩個錯開的方波加低八度三角波，濾波器輕輕點一下就回來；單音滑行',
    feel: '圓滾滾的合成低音，起音像嘴唇輕彈，後面厚厚一塊。', use: '流行與城市感的低音、和電鋼琴搭在一起。',
    tags: ['圓', '厚', '電子'], roles: ['bass'], knobs: ['thick', 'weight', 'move', 'warm'], demo: ['bass', 36],
    play: { range: [28, 67], sweet: [28, 50], voices: 'mono', polyphony: 1, glide: 0.04, touch: 0.85, human: 0.05 },
    parts: [
      ['兩個方波', voice([wave('square', 0.4, { detune: -6 }), wave('square', 0.4, { detune: 6 })], [0.005, 0.7, 0.66, 0.08], { filter: { type: 'lowpass', base: 3.6, q: 3, env: 3, envDecay: 0.28, keytrack: 0.5 }, velToBright: 0.7, drive: 0.05, gm: 39 })],
      ['底', voice([wave('triangle', 0.3, { ratio: 0.5 }), harm([0.4, 0.12], 0.8)], [0.006, 0.6, 0.8, 0.08])],
    ],
  },
  'snd-fretless': {
    made: '加法合成：基音先到，中段泛音晚 0.15 秒才湧上來（「嗚」的那一下），晚到的抖音與長滑行；單音',
    feel: '沒有格子的低音，會唱歌，每個長音中間慢慢張嘴。', use: '歌唱般的低音旋律、慢歌、音與音之間要連起來的句子。',
    tags: ['歌唱', '滑行', '長音'], roles: ['bass', 'lead', 'answer'], knobs: ['sway', 'long', 'warm', 'chorus'], demo: ['bass', 38],
    play: { range: [28, 70], sweet: [31, 55], voices: 'mono', polyphony: 1, glide: 0.095, touch: 0.95, human: 0.2 },
    parts: [
      ['弦', voice([harm([0.8, 0.3, 0.08]), noise('bandpass', 9, 1.2, 0.25, { decay: 0.03 })], [0.01, 4.5, 0.18, 0.16], { vibrato: { rate: 5.1, depth: 11, delay: 0.38 }, keyDecay: 0.2, gm: 35 })],
      ['張嘴的地方', voice([harm([0, 0.34, 0.5, 0.5, 0.44, 0.34, 0.26, 0.2, 0.16, 0.13, 0.1, 0.08, 0.06, 0.05, 0.04, 0.03], 0.7, { shape: { a: 0.17, d: 1.1, s: 0.3 } })], [0.03, 3.2, 0.1, 0.14], { vibrato: { rate: 5.1, depth: 11, delay: 0.38 }, filter: { type: 'lowpass', base: 6.5, q: 5, env: -0.8, envDecay: 0.8, keytrack: 0.5 }, velToBright: 0.5, filterLfo: { rate: 0.7, depth: 380, delay: 0.5 }, body: [{ hz: 420, q: 2, db: 4 }] }), { gain: 1.2 }],
    ],
    fx: [['chorus', 0.22, { rate: 0.4, depth: 0.25 }]],
  },

  // ── bowed and plucked orchestral strings ──
  'snd-ensemble': {
    made: '減法合成三組人：每組鋸齒波的音準、抖音速度、起音時間與左右位置都不同，加弓毛雜訊與木箱共鳴',
    feel: '很多把弓一起拉，邊緣是模糊的，裡面一直有人在動。', use: '寬的長和弦、副歌後面的牆、慢慢長大的段落。',
    tags: ['寬', '長音', '合奏'], roles: ['pad', 'harmony', 'lead'], knobs: ['thick', 'soft', 'move', 'reverb'], demo: ['chords', 57],
    play: { range: [36, 96], sweet: [48, 79], polyphony: 8, touch: 0.85, human: 0.2 },
    parts: [
      ['左邊的人', voice([wave('sawtooth', 0.36, { detune: -8 }), wave('sawtooth', 0.28, { detune: 3 }), noise('bandpass', 5, 0.9, 0.09)], [0.16, 0.8, 0.88, 0.34], { filter: { type: 'lowpass', base: 4.6, q: 0.5, keytrack: 0.55 }, filterLfo: { rate: 0.21, depth: 240 }, velToBright: 0.7, vibrato: { rate: 5.2, depth: 9, delay: 0.25 }, body: [{ hz: 290, q: 1.5, db: 2.5 }, { hz: 1150, q: 1.6, db: 2 }], gm: 48 }), { pan: -0.55 }],
      ['右邊的人', voice([wave('sawtooth', 0.34, { detune: 9 }), wave('sawtooth', 0.26, { detune: -2 })], [0.23, 0.8, 0.9, 0.42], { filter: { type: 'lowpass', base: 3.8, q: 0.5, keytrack: 0.55 }, filterLfo: { rate: 0.29, depth: 260 }, velToBright: 0.7, vibrato: { rate: 5.9, depth: 11, delay: 0.4 }, body: [{ hz: 230, q: 1.5, db: 2.5 }, { hz: 900, q: 1.6, db: 2 }] }), { pan: 0.55, delay: 0.018 }],
      ['中間低八度', voice([wave('sawtooth', 0.4, { detune: 1 })], [0.3, 1, 0.9, 0.4], { filter: { type: 'lowpass', base: 4, q: 0.4, keytrack: 0.5 }, vibrato: { rate: 4.6, depth: 8, delay: 0.5 }, body: [{ hz: 160, q: 1.4, db: 2 }] }), { semis: -12, gain: 0.32, pan: 0.05 }],
    ],
    fx: [['reverb', 0.22, { size: 2.6, tone: 5000, pre: 0.02 }]],
  },
  'snd-solo-string': {
    made: '加法合成 16 個泛音，經過固定不動的木箱共鳴，所以抖音時音色也跟著變；弓毛雜訊在起音最多，抖音晚到',
    feel: '一把弓慢慢咬住弦，站穩之後才開始抖，貼得很近。', use: '主旋律的長句、和鋼琴一來一往、情緒的高點。',
    tags: ['歌唱', '抖音', '長音'], roles: ['lead', 'answer'], knobs: ['sway', 'soft', 'bright', 'reverb'], demo: ['long', 67],
    play: { range: [48, 94], sweet: [55, 81], polyphony: 4, touch: 1, human: 0.3 },
    parts: [
      ['弦與琴身', voice([harm([0.8, 0.66, 0.5, 0.52, 0.3, 0.3, 0.2, 0.17, 0.15, 0.1, 0.09, 0.07, 0.05, 0.05, 0.03, 0.03], 0.42)], [0.11, 0.5, 0.86, 0.17], { pitchEnv: { semis: -0.32, decay: 0.12 }, filter: { type: 'lowpass', base: 7, q: 0.5, env: -0.6, envDecay: 0.3, keytrack: 0.45 }, velToBright: 0.85, vibrato: { rate: 5.5, depth: 19, delay: 0.32 }, tremolo: { rate: 5.5, depth: 0.16, delay: 0.42 }, body: [{ hz: 285, q: 4, db: 6 }, { hz: 480, q: 4, db: 5 }, { hz: 760, q: 3, db: -5 }, { hz: 1180, q: 3, db: 5 }, { hz: 2450, q: 2, db: 2.5 }], gm: 40 })],
      ['弓毛', voice([noise('bandpass', 4, 1.1, 0.5, { decay: 0.24, floor: 0.22 }), noise('highpass', 9, 0.6, 0.12, { decay: 0.12, floor: 0.35 })], [0.03, 0.3, 0.8, 0.12], { tremolo: { rate: 9.3, depth: 0.35 }, body: [{ hz: 480, q: 3, db: 5 }] }), { gain: 0.42 }],
      ['重壓的弓', voice([harm([0, 0, 0, 0.3, 0.3, 0.3, 0.28, 0.24, 0.22, 0.2, 0.16, 0.13, 0.1, 0.08], 0.4, { shape: { a: 0.07, d: 0.8, s: 0.5 } })], [0.05, 0.5, 0.8, 0.14], { vibrato: { rate: 5.5, depth: 19, delay: 0.32 } }), { gain: 0.4, velLo: 0.82 }],
    ],
    fx: [['reverb', 0.18, { size: 2, tone: 4800, pre: 0.016 }]],
  },
  'snd-pizz': {
    made: '模態合成：兩位演奏者相差 11 毫秒撥弦，弦在 0.1–0.6 秒內收掉，共用提琴木箱的共鳴',
    feel: '手指勾一下弓弦樂器，「蹦」地彈開，圓而俏皮。', use: '踮腳走路般的句子、輕快的和弦、旋律的影子。',
    tags: ['短', '彈跳', '木箱'], roles: ['rhythm', 'answer', 'harmony'], knobs: ['long', 'soft', 'thick', 'reverb'], demo: ['pulse', 60],
    play: { range: [36, 93], sweet: [48, 79], polyphony: 10, touch: 1, human: 0.4 },
    parts: [
      ['第一位', voice([modes(string({ n: 7, at: 0.3, tilt: 1.05, B: 0.0002, t: 0.62, loss: 0.13 })), noise('lowpass', 3, 0.8, 0.5, { decay: 0.022 })], [0.003, 0.9, 0, 0.2], { pitchEnv: { semis: 0.4, decay: 0.05 }, keyDecay: 0.42, body: [{ hz: 270, q: 3, db: 6 }, { hz: 530, q: 2.6, db: 4 }, { hz: 1150, q: 2, db: 3 }], gm: 45 }), { pan: -0.2 }],
      ['第二位', voice([modes(string({ n: 5, at: 0.24, tilt: 1.1, t: 0.5, loss: 0.15 })), noise('bandpass', 5, 1.4, 0.4, { decay: 0.014 })], [0.003, 0.8, 0, 0.2], { pitchEnv: { semis: 0.3, decay: 0.05 }, keyDecay: 0.42, body: [{ hz: 310, q: 3, db: 5 }, { hz: 620, q: 2.6, db: 4 }] }), { pan: 0.25, cents: 6, delay: 0.011, gain: 0.7 }],
    ],
    fx: [['reverb', 0.17, { size: 1.7, tone: 4600, pre: 0.014 }]],
  },
  'snd-pluck': {
    made: '減法合成：三個錯開的鋸齒波，濾波器在 0.15 秒內關上，加一下數位的叮聲與拍點延遲',
    feel: '亮亮的一點，馬上縮回去，留下一串影子。', use: '電子舞曲感的分解和弦、重複的短動機。',
    tags: ['電子', '短', '回聲'], roles: ['rhythm', 'harmony', 'lead'], knobs: ['bright', 'long', 'thick', 'delay'], demo: ['pulse', 64],
    play: { range: [40, 100], sweet: [55, 84], polyphony: 10, touch: 0.9, human: 0.05 },
    parts: [
      ['三個鋸齒', voice([wave('sawtooth', 0.3, { detune: -11 }), wave('sawtooth', 0.34), wave('sawtooth', 0.3, { detune: 12 })], [0.002, 0.75, 0, 0.24], { filter: { type: 'lowpass', base: 1.6, q: 3.6, env: 9, envDecay: 0.32, keytrack: 0.75 }, velToBright: 0.9, keyDecay: 0.2, gm: 81 })],
      ['叮', voice([fm(2, 5, 1.2, 0.3, { decay: 0.06, shape: { d: 0.18, s: 0 } })], [0.002, 0.3, 0, 0.1]), { gain: 0.45, semis: 12 }],
    ],
    fx: [['delay', 0.22, { beats: 0.75, back: 0.3, tone: 3000, cross: 0.6 }]],
  },
};
