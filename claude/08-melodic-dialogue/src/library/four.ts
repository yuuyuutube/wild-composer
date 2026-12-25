/** Four notes that grow because others listen: the material of the opening tour (§24). Each stage keeps everything before it. */
import type { Piece } from './check';
import { link, major, piece, v } from './write';

const SAY = 'C5:.5@76 D5:.5@74 E5:1@82 G4:2@74', TWINKLE = '-:2 C6:.25@52 D6:.25@54 E6:.5@60 G5:1@54';
const PIECE: Piece = piece({
  id: 'four-notes', name: '四個音', kind: 'answer', bpm: 84, feel: 'straight', key: major('C'), comp: 'none', chords: 'C | G7 | Am7 | Em7 | Fmaj9 | Dm7 | C/G G7 | C',
  voices: [
    v('say', '四個音', 'melody', 'snd-felt-piano', [SAY, '-:4', SAY, '-:4', 'C5:.5@80 D5:.5@78 E5:1@88 G4:2@78', '-:4', SAY, 'C5:4@74'], 1.15),
    v('reply', '回答', 'answer', 'snd-nylon', ['-:4', 'B4:.5@70 C5:.5 D5:1@76 F4:2@68', '-:4', 'B4:.5@70 A4:.5 G4:1@68 E5:2@74', '-:4', 'D5:.5@74 E5:.5 F5:1@82 A4:2@72', '-:4', 'G4:4@66'], 0.85),
    v('company', '陪伴', 'harmony', 'snd-solo-string', ['E4:4@50!legato', 'D4:4!legato', 'C4:4!legato', 'B3:4!legato', 'A3:4@52!legato~', 'A3:4', 'G3:4@50!legato~', 'G3:4']),
    v('ground', '低音', 'bass', 'snd-finger-bass', ['C2:3@74 G1:1@62', 'G1:3@74 B1:1@62', 'A1:3@74 G1:1@62', 'E2:3@72 E2:1@60', 'F2:3@76 E2:1@64', 'D2:3@76 A1:1@62', 'G1:2@74 G1:1@66 B1:1@70', 'C2:4@74']),
    v('spark', '第三個聲部', 'answer', 'snd-bells', [TWINKLE, '-:4', TWINKLE, '-:4', TWINKLE, '-:4', '-:2 B5:.25@54 C6:.25@56 D6:.5@60 F5:1@54', 'E5:4@50'], 0.7),
  ],
  links: [
    link('gap', 'say@0+28', 'reply@4+24', '等你停下來才開口'), link('moved', 'say@0+4', 'reply@4+4', '同一個形狀，低一階說回來'), link('turned', 'say@8+4', 'reply@12+4', '這次方向全部倒過來'), link('moved', 'say@16+4', 'reply@20+4', '高一階，把話推到最高'),
    link('under', 'say@0+28', 'company@0+28', '一小節只動一步，把每句話接在一起'), link('under', 'say@0+28', 'ground@16+8', '同樣四個音，踩在不同的低音上意思就變了'),
    link('short', 'say@0+4', 'spark@2+2', '同一個動機快一倍，在長音上閃一下'), link('settle', 'say@28+4', 'reply@28+4', '一起停'), link('settle', 'say@28+4', 'spark@28+4', '補上和弦裡缺的那個音'),
  ],
  listen: '說話的人從頭到尾只用四個音高，沒有改過一個。變的是旁邊的人怎麼回、怎麼陪。', use: '把四個音換成你的，其他人的位置先不要動，聽聽哪裡需要重新商量。',
});
export interface Stage { id: string; name: string; /** The voice that joins now. */ adds: string; /** Everyone sounding now. */ voices: string[]; say: string }
export interface FourNotes { piece: Piece; motif: { voice: string; at: number; len: number }; stages: Stage[] }
const grow = (xs: Array<[string, string, string]>): Stage[] => xs.map(([adds, name, say], i) => ({ id: `four-${i + 1}`, name, adds, voices: xs.slice(0, i + 1).map((x) => x[0]), say }));
export const FOUR_NOTES: FourNotes = {
  piece: PIECE, motif: { voice: 'say', at: 0, len: 4 },
  stages: grow([
    ['say', '四個音', '四個音，說完就停。同一句說了四次，中間都是空的。'],
    ['reply', '有人回答', '空的地方有人接話。第一次學你的形狀，第二次倒過來，第三次把它推高。'],
    ['company', '有人陪著', '一條長音慢慢往下走，把一句一句的話接在一起。'],
    ['ground', '有了地面', '低音每小節換位置。你的四個音沒變，聽起來的意思卻變了。'],
    ['spark', '第三個聲部', '最後一位拿走同樣的形狀，用快一倍的速度，只在你停住的時候說。'],
  ]),
};
