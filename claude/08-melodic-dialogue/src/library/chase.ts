/** The same words, later: delays (an echo of what was just said) and canons (a whole line that fits its own past). */
import type { Piece } from './check';
import { dorian, link, major, minor, piece, v } from './write';

const OFF = (a: string, b = a) => `-:.5 ${a}.:.5@80 -:.5 ${a}.:.5@72 -:.5 ${a}.:.5@80 -:.5 ${b}.:.5@72`;
/** The round's four bars; each singer enters one bar after the one before. */
const ROUND = ['C4:.5@68 F4:.5@74 A4:1@80 G4:.5@74 F4:.5@68 E4:1@72', 'A4:1@78 C5:1@82 Bb4:.5@76 A4:.5 G4:1@72', 'C5:1@82 F5:1@90 E5:1@84 C5:1@76', 'F4:2@74 C4:1@68 E4:1@72'];
const LOW = ['C3:.5@66 F3:.5@72 A3:1@78 G3:.5@72 F3:.5@66 E3:1@70', 'A3:1@74 C4:1@78 Bb3:.5@72 A3:.5 G3:1@70', 'C4:1@78 F4:1@86 E4:1@80 C4:1@72', 'F3:2@74 C3:1@68 E3:1@72'];

export const CHASE: Piece[] = [
  // ── delays ──
  piece({
    id: 'delay-valley', name: '山谷回我', kind: 'delay', bpm: 70, feel: 'straight', key: minor('A'), comp: 'hold', chords: 'Am9 | Am9 | Fmaj7 | Fmaj7 | Dm7 | Dm7 | Esus4 E | Am',
    voices: [
      v('call', '口哨', 'melody', 'snd-whistle', ['E5:1@80 D5:.5@72 C5:2.5@76', 'A4:1@70 C5:.5@72 B4:2.5@74', 'E5:1@82 F5:.5@80 E5:2.5@80', 'C5:1@74 B4:.5@68 A4:2.5@72', 'F5:1@88 E5:.5@78 D5:2.5@80', 'A4:1@70 D5:.5@76 C5:2.5@76', 'B4:1@72 A4:.5@66 B4:2.5@72', 'A4:4@68']),
      v('valley', '玻璃上的呼吸', 'answer', 'snd-glass-breath', ['-:2 E4:1@52 D4:.5@46 C4:.5@50', '-:2 A3:1@48 C4:.5 B3:.5', '-:2 E4:1@54 F4:.5@52 E4:.5', '-:2 C4:1@50 B3:.5@46 A3:.5', '-:2 F4:1@56 E4:.5@50 D4:.5', '-:2 A3:1@48 D4:.5@50 C4:.5', '-:2 B3:1@48 A3:.5@44 B3:.5@46', '-:2 A3:2@44'], 0.75),
    ],
    links: [link('same', 'call@0+16', 'valley@2+16', '晚兩拍、低八度、小聲很多，一個音都沒少'), link('same', 'call@16+16', 'valley@18+14.5', '回聲一直跟到最後一個音')],
    listen: '口哨每次說三個音就停在長音上，山谷才把同樣三個音還回來。', use: '回聲要漂亮，原句得先留空。把你的旋律每小節只留前兩拍試試。',
  }),
  piece({
    id: 'delay-dotted', name: '慢四分之三拍', kind: 'delay', bpm: 124, feel: 'straight', key: dorian('C'), groove: 'minimal', comp: 'none', chords: 'Cm7 | Cm7 | F | F | Ebmaj7 | F | Gm7 | Cm7',
    voices: [
      v('dry', '合成撥奏', 'melody', 'snd-pluck', ['C5:1@80 Eb5:1@74 G5:1@84 F5:1@74', 'Eb5:1@78 D5:1@70 Bb4:2@74', 'C5:1@78 F5:1@80 A5:1@90 G5:1@78', 'F5:1@80 Eb5:1@72 C5:2@74', 'G5:1@86 F5:1@76 Eb5:1@78 D5:1@70', 'C5:1@74 D5:1@72 A4:2@74', 'Bb4:1@74 D5:1@76 G5:1@88 F5:1@78', 'Eb5:1@78 D5:1@70 C5:2@76']),
      v('wet', '水滴', 'answer', 'snd-liquid-drop', ['-:.75 C5:.5@56 -:.5 Eb5:.5 -:.5 G5:.5 -:.5 F5:.25', '-:.75 Eb5:.5@56 -:.5 D5:.5 -:.5 Bb4:1.25', '-:.75 C5:.5@56 -:.5 F5:.5 -:.5 A5:.5 -:.5 G5:.25', '-:.75 F5:.5@56 -:.5 Eb5:.5 -:.5 C5:1.25', '-:.75 G5:.5@58 -:.5 F5:.5 -:.5 Eb5:.5 -:.5 D5:.25', '-:.75 C5:.5@56 -:.5 D5:.5 -:.5 A4:1.25', '-:.75 Bb4:.5@56 -:.5 D5:.5 -:.5 G5:.5 -:.5 F5:.25', '-:.75 Eb5:.5@56 -:.5 D5:.5 -:.5 C5:1.25'], 0.7),
      v('bass', '低音', 'bass', 'snd-sub', [OFF('C2'), OFF('C2', 'Bb1'), OFF('F1'), OFF('F1', 'C2'), OFF('Eb2'), OFF('F1', 'F2'), OFF('G1'), '-:.5 C2.:.5@80 -:.5 C2.:.5@72 -:.5 C2:1.5@78']),
    ],
    links: [link('same', 'dry@0+32', 'wet@0.75+31.25', '同樣的音，永遠晚四分之三拍'), link('weave', 'dry@0+32', 'wet@0+32', '兩邊從不同時敲下，拼起來像跑步')],
    listen: '主句都踩在正拍上，很規矩。加上晚四分之三拍的影子，就變成一路往前跑的節奏。', use: '讓你的旋律只踩在正拍上，剩下的縫交給延遲。',
  }),
  piece({
    id: 'delay-backing', name: '慢半句的和聲', kind: 'delay', bpm: 76, feel: 'straight', key: major('E'), groove: 'dream', comp: 'hold', chords: 'E | B/D# | C#m7 | A | E/G# | A | F#m7 B7 | E',
    voices: [
      v('front', '毛氈鋼琴', 'melody', 'snd-felt-piano', ['E4:.5@70 G#4:.5@72 B4:.5@76 C#5:.5@80 B4:2@78', 'B4:1@74 A4:.5@68 G#4:.5 F#4:2@72', 'E4:.5@70 G#4:.5@74 B4:.5@78 C#5:.5@82 E5:2@88', 'C#5:1.5@82 B4:.5@72 A4:2@74', 'G#4:.5@72 B4:.5@76 C#5:.5@80 D#5:.5@84 E5:2@90', '-:.5 E5:.5@84 C#5:1@80 B4:.5@74 A4:1.5@74', 'A4:1@76 C#5:.5@80 B4:.5@74 A4:1@72 F#4:1@68', 'G#4:4@72']),
      v('behind', '絨布低鳴', 'answer', 'snd-velvet-hum', ['-:2.5 G#3:.5@56 B3:.5 C#4:.5@60', 'B3:2@58 -:1 B3:.5@56 A3:.5', 'G#3:2@58 -:.5 G#3:.5@56 B3:.5@60 C#4:.5@64', 'E4:2@68 B3:1.5@60 A3:.5@56', 'G#3:2@58 -:.5 B3:.5@58 C#4:.5@62 D#4:.5@66', 'E4:3@68 -:1', 'C#4:2@64 D#4:2@66', 'E4:4@64'], 0.85),
      v('bass', '低音', 'bass', 'snd-finger-bass', ['E2:3@76 E2:1@62', 'D#2:3@76 D#2:1@62', 'C#2:3@76 B1:1@64', 'A1:3@76 A1:1@62', 'G#1:3@76 G#1:1@62', 'A1:3@76 A1:1@62', 'F#1:2@76 B1:2@76', 'E2:4@74']),
    ],
    links: [link('same', 'front@0.5+3.5', 'behind@2.5+3.5', '晚兩拍，只學句子的後半'), link('moved', 'front@5+3', 'behind@7+3', '和弦換了，整組高一階才站得住'), link('same', 'front@16.5+3.5', 'behind@18.5+3.5', '最高的那次也照樣跟上')],
    listen: '後面的聲音不學整句，只在兩拍後重複句尾，而且常常跨進下一小節才說完。', use: '挑你一句歌的最後三個音，晚兩拍、低八度再唱一次。',
  }),
  // ── canons ──
  piece({
    id: 'canon-market', name: '市場輪唱', kind: 'canon', bpm: 112, feel: 'straight', key: major('F'), comp: 'none', chords: 'F C7 | F C7 | F C7 | F C7 | F C7 | F C7 | F C7 | F',
    voices: [
      v('first', '第一個', 'melody', 'snd-kalimba', [...ROUND, ROUND[0], ROUND[1], ROUND[2], 'C5:4@74']),
      v('second', '第二個', 'answer', 'snd-paper-reed', ['-:4', ...ROUND, ROUND[0], ROUND[1], 'A4:4@70'], 1.1),
      v('third', '第三個', 'answer', 'snd-marimba', ['-:4', '-:4', ...LOW, LOW[0], 'F3:4@74'], 0.8),
    ],
    links: [link('same', 'first@0+24', 'second@4+24', '晚一小節，唱一模一樣的旋律'), link('same', 'first@0+20', 'third@8+20', '晚兩小節，低八度')],
    listen: '三個人唱同一首四小節的歌，只是進來的時間不同。第三小節起就變成三部和聲。', use: '自己寫四小節，每小節都用同樣的兩個和弦，就能這樣輪唱。',
  }),
  piece({
    id: 'canon-snow', name: '雪上的腳印', kind: 'canon', bpm: 72, feel: 'straight', key: minor('D'), comp: 'none', chords: 'Dm | Gm A7 | Dm | Gm A7 | Dm | Gm A7 | Bb A7 | Dm',
    voices: [
      v('ahead', '走前面的', 'melody', 'snd-harp', ['D5:1@74 E5:.5@70 F5:.5 A5:2@84', 'G5:.5@78 F5:.5@74 D5:1@74 C#5:2@76', '-:1 A4:1@66 D5:1@74 A4:1@68', 'Bb4:2@74 A4:1@70 G4:1@68', 'F5:1.5@84 E5:.5@74 D5:1@76 C5:1@72', 'Bb4:1@72 D5:1@76 E5:1@80 C#5:1@74', 'D5:1@78 F5:1@84 E5:2@80', 'D5:4@72']),
      v('behind', '踩著腳印的', 'answer', 'snd-felt-piano', ['-:4', '-:4', 'D4:1@66 E4:.5@62 F4:.5 A4:2@74', 'G4:.5@70 F4:.5@66 D4:1@66 C#4:2@68', '-:1 A3:1@60 D4:1@66 A3:1@62', 'Bb3:2@66 A3:1@64 G3:1@62', 'D4:1@66 Bb3:1@62 C#4:2@70', 'D4:4@66']),
    ],
    links: [link('same', 'ahead@0+16', 'behind@8+16', '隔兩小節、低八度，照著腳印走'), link('apart', 'ahead@24+8', 'behind@24+8', '最後兩小節不再跟隨，從兩邊靠攏到同一個音名')],
    listen: '前面的人說到哪，後面的人就說他們兩小節前的話。疊在一起，每小節的重拍都還站在同一個和弦裡。', use: '把第五、六小節換成你的旋律，留意它要能和兩小節前的自己相處。',
  }),
  piece({
    id: 'canon-fifth', name: '低五度的影子', kind: 'canon', bpm: 116, feel: 'swing', key: minor('E'), groove: 'jazz', comp: 'off', chords: 'Am7 | D7 | Gmaj7 | Cmaj7 | F#m7b5 | B7 | Em | Em',
    voices: [
      v('body', '單簧木管', 'melody', 'snd-clarinet', ['C5:.5@74 D5:.5 E5:1@78 G5:1@86 E5:1@76', 'F#5:1.5@84 E5:.5@72 D5:2@76', '-:1 D5:.5@72 E5:.5 F#5:1@82 D5:1@74', 'G5:1.5@88 F#5:.5@76 E5:2@78', '-:1 E5:.5@74 D5:.5 C5:1@74 E5:1@78', 'F#5:1@84 D#5:1@78 B4:2@74', 'E5:2@78 G5:2@84', 'E5:4@72'], 1.05),
      v('shadow', '鐵琴', 'answer', 'snd-vibes', ['-:4', 'F#4:.5@66 G4:.5 A4:1@70 C5:1@78 A4:1@68', 'B4:1.5@76 A4:.5@66 G4:2@68', '-:1 G4:.5@64 A4:.5 B4:1@74 G4:1@66', 'C5:1.5@78 B4:.5@68 A4:2@70', '-:1 A4:.5@66 G4:.5 F#4:1@68 A4:1@70', 'B4:1@76 G4:1@70 E4:2@66', 'G4:4@64'], 0.8),
      v('bass', '低音', 'bass', 'snd-upright', ['A1:2@78 E2:2@68', 'D2:2@78 A2:2@68', 'G2:2@78 D2:2@68', 'C2:2@78 G2:2@68', 'F#2:2@78 C2:2@68', 'B1:2@78 F#2:2@68', 'E2:2@78 B1:2@68', 'E2:4@74']),
    ],
    links: [link('moved', 'body@0+24', 'shadow@4+24', '晚一小節、低五度，形狀完全一樣'), link('settle', 'body@28+4', 'shadow@28+4', '影子在最後追上本人')],
    listen: '和弦的根音也是每小節往下五度，所以影子照原形狀搬下來，剛好落在新的和弦裡。', use: '在五度循環的和弦上寫一小節，往下五度搬到下一小節試試。',
  }),
];
