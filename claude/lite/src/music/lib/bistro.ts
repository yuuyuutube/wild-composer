/** 餐酒館 — soft jazz. Swing and straight feels are kept apart; every part of a song shares one feel. */
import { DORIAN, MAJOR, MINOR, MIXO } from '../theory';
import type { CompDef, MelodyDef, RhythmDef } from '../types';

const up = (play: string, soft?: string, gain = 0.62) => ({ patch: 'l1-upright-bass', gain, play, soft });

export const COMPS: CompDef[] = [
  {
    id: 'bs-c-two', name: '兩拍低音', desc: '低音一小節兩下，鋼琴短短地回應', why: '二拍感：低音走 1、3 拍，第 4 拍用鄰音帶到下一個根音；鋼琴用 Charleston（第 1 拍＋第 2 拍反拍）。',
    bpm: 112, key: 5, scale: MAJOR, feel: 'swing', a: 'Fmaj9 | D7b9 | Gm9 | C13', b: 'Cm9 | F13 | Bbmaj9 | Gm9 C13', z: 'Gm9 | C13 | F69 | F69',
    layers: [{ patch: 'felt', gain: 0.42, play: '1:1.2:b:6 2.5:.7:b:7 | 1:1.2:b:6 2.5:1.3:b:7', soft: '1:3.7:b:5', voicing: { center: 60, rootless: true } }],
    bass: up('1:1.9:R:8 3:1.8:5:7 | 1:1.9:R:8 3:.95:5:7 4:.9:a:6', '1:3.7:R:7'),
  },
  {
    id: 'bs-c-walk', name: '逐拍低音', desc: '低音每拍都走，和弦落在反拍', why: '逐拍低音：每次換和弦第 1 拍落根音，其餘用音階、分解與半音連到下一個根音（Dyas 三種連接輪替）；和弦照 Red Garland 的反拍位置。',
    bpm: 132, key: 10, scale: MAJOR, feel: 'swing', a: 'Cm9 | F13 | Bbmaj9 | G7b9', b: 'Ebmaj9 | Dm7 G7b9 | Cm9 | F13', z: 'Cm9 | F13 | Bb69 | Bb69',
    layers: [{ patch: 'l1-tine-ep', gain: 0.55, play: '2.5:.5:b:7 4.5:.5:b>:7', soft: '2.5:1.4:b:5', voicing: { center: 61, rootless: true } }],
    bass: up('1:.95:w:8 2:.95:w:7 3:.95:w:8 4:.95:w:7', '1:1.9:R:8 3:1.8:5:7'),
  },
  {
    id: 'bs-c-bossa', name: '直拍 Bossa', desc: '八分音符平均，吉他兩小節一個花樣', why: '直拍 Bossa：低音附點四分＋八分，弦樂器以兩小節切分型彈奏；不套用搖擺。',
    bpm: 128, key: 7, scale: MAJOR, feel: 'straight', a: 'Am9 | D13 | Gmaj9 | E7b9', b: 'Cmaj9 | F13 | Bm7 E7b9 | Am9 D13', z: 'Am9 | D13 | Gmaj9 | G69',
    layers: [{ patch: 'l1-nylon', gain: 0.43, play: '1:.9:u:7 2.5:.45:u:6 4:.9:u:7 | 2:.9:u:7 3.5:.9:u:7', soft: '1:3.7:r:5', voicing: { center: 60, rootless: true } }],
    bass: up('1:1.4:R:8 2.5:.45:5:6 3:1.4:5:7 4.5:.45:R:6', '1:1.9:R:7 3:1.8:5:6'),
  },
  {
    id: 'bs-c-shuffle', name: '藍調 Shuffle', desc: '和弦一長一短連續敲，走藍調和弦', why: 'Shuffle：每個搖擺八分都有聲音，和弦在五音與六音間來回；I–IV–V 屬七和弦的藍調語彙。',
    bpm: 116, key: 7, scale: MIXO, feel: 'swing', a: 'G7 | C9 | G7 | D9 C9', b: 'C9 | C9 | G7 E7 | A9 D9', z: 'D9 | C9 | G7 | G7',
    layers: [{ patch: 'l1-honky', gain: 0.27, play: '1:.6:u:7 1.5:.3:u:4 2:.6:u:8 2.5:.3:u:4 3:.6:u:7 3.5:.3:u:4 4:.6:u:8 4.5:.3:u:4', soft: '2:.5:b:6 4:.5:b:6', voicing: { center: 62, rootless: true } }],
    bass: up('1:.9:R:8 2:.9:3:7 3:.9:5:8 4:.9:6:7', '1:1.9:R:8 3:1.8:5:7'),
  },
  {
    id: 'bs-c-ballad', name: '慢速長和弦', desc: '速度慢，和弦散開後延續整小節', why: '抒情曲第一遍常用二拍感；和弦以琶音方式落在小節頭，留出旋律空間，用小下屬和弦轉色。',
    bpm: 80, key: 3, scale: MAJOR, feel: 'swing', a: 'Ebmaj9 | Cm9 | Fm9 | Bb13', b: 'Abmaj9 | Abm6 | Gm7 C7b9 | Fm9 Bb13', z: 'Fm9 | Bb13 | Ebmaj9 | Eb69',
    layers: [{ patch: 'l1-tine-ep', gain: 0.53, play: '1:3.6:r:6 4.5:.45:2:4 | 1:2.8:r:6 4:.9:u:4', soft: '1:3.8:r:5', voicing: { center: 65, rootless: true, spread: 'open' } }],
    bass: up('1:2.9:R:7 4:.9:5:5 | 1:2.4:R:7 3.5:.45:5:4 4:.9:a:6', '1:3.8:R:6'),
  },
  {
    id: 'bs-c-clave', name: '3–2 Clave', desc: '直拍，低音提早一拍換和弦', why: '3–2 Clave 兩小節一組；低音用 tumbao，避開第 1 拍、在第 4 拍先到下一個和弦的根音；鋼琴用八度分解的 montuno。',
    bpm: 120, key: 0, scale: MINOR, feel: 'straight', a: 'Cm9 | Fm9 | G7b9 | Cm9', b: 'Fm9 | Bb13 | Ebmaj9 | G7b9', z: 'Fm9 | G7b9 | Cm9 | Cm9',
    layers: [{ patch: 'l1-bright-piano', gain: 0.42, play: '1:.45:b:7 2:.45:0:5 2.5:.45:u:7 3.5:.45:0:5 4:.45:u:6 4.5:.45:0:5 | 1.5:.45:u:7 2:.45:0:5 2.5:.45:u:6 3.5:.45:u:7 4:.45:0:5 4.5:.45:u:6', soft: '1:1.4:b:6 2.5:1.4:b:6', voicing: { center: 62, rootless: true } }],
    bass: up('1:1.4:R:7 2.5:1.4:5:8 4:.95:n:8', '1:2.4:R:7 4:.95:n:7'),
  },
  {
    id: 'bs-c-four', name: '四拍刷奏', desc: '吉他每拍刷一下，二四拍較短', why: '吉他每拍擊弦（搖擺年代節奏吉他）；二、四拍收短，低音根音與五音對走。',
    bpm: 138, key: 2, scale: MINOR, feel: 'swing', a: 'Dm6 | Dm6 | E7b9 | A7b9', b: 'Gm6 | Dm6 | E7 | A7', z: 'Gm6 | A7b9 | Dm6 | Dm6',
    layers: [{ patch: 'l1-nylon', gain: 0.35, play: '1:.7:b:6 2:.28:b:8 3:.7:b:6 4:.28:b:8', soft: '2:.3:b:6 4:.3:b:6', voicing: { center: 59 } }],
    bass: up('1:.95:R:8 3:.95:5:7 | 1:.95:R:8 3:.95:5:7 4:.9:a:6', '1:1.9:R:7'),
  },
  {
    id: 'bs-c-descend', name: '下行低音', desc: '低音逐步往下，鐵琴把和弦拆開彈', why: '轉位和弦讓低音逐級下行；和弦拆成分解音，長音留給低音。',
    bpm: 96, key: 9, scale: MINOR, feel: 'swing', a: 'Am9 | E7/G# | Gm7 C7 | Fmaj9 E7b9', b: 'Dm9 | G13 | Cmaj9 | Bm7b5 E7b9', z: 'Bm7b5 | E7b9 | Am9 | Am9',
    layers: [{ patch: 'l1-vibes', gain: 0.51, play: '1:1.9:0:6 1.5:1.4:1:5 2:1.9:2:6 3:1.9:3:7 3.5:1.4:2:5 4:.9:1:5', soft: '1:1.9:b:5 3:1.8:b:5', voicing: { center: 62, rootless: true } }],
    bass: up('1:1.9:R:8 3:1.4:R:6 4.5:.45:5:5', '1:3.8:R:7'),
  },
  {
    id: 'bs-c-modal', name: '兩和弦來回', desc: '低音重複同一句，和弦很少', why: '調式爵士：和弦變化少，低音固定音型撐住，和弦用四度堆疊、只在反拍點兩下。',
    bpm: 124, key: 2, scale: DORIAN, feel: 'swing', a: 'Dm11 | Em7 | Dm11 | G13', b: 'Fmaj9 | Em7 | Dm11 | Am9', z: 'Em7 | G13 | Dm11 | Dm9',
    layers: [{ patch: 'l1-tine-ep', gain: 0.47, play: '| 2.5:.45:b:7 3:1.6:b:6', soft: '1:3.6:b:4', voicing: { center: 62, rootless: true, spread: 'open' } }],
    bass: up('1:1.4:R:9 2.5:.45:5:7 3:.9:8:8 4:.45:7:6 4.5:.4:5:6', '1:1.9:R:8 3:1.6:5:6'),
  },
  {
    id: 'bs-c-samba', name: '輕快切分', desc: '電琴多半落在拍子之間，低音重心在第三拍', why: 'Samba 律動：低音第 1 拍輕、第 3 拍重；和弦兩小節一輪，多半落在反拍，第二小節開頭才踩回第 1 拍。',
    bpm: 132, key: 8, scale: MAJOR, feel: 'straight', a: 'Abmaj9 | Dbmaj9 | Cm7 F7b9 | Bbm9 Eb13', b: 'Dbmaj9 | Gb13 | Abmaj9 | Bbm9 Eb13', z: 'Bbm9 | Eb13 | Ab69 | Ab69',
    layers: [{ patch: 'l1-reed-ep', gain: 0.4, play: '1.5:.45:b:7 2.5:.45:u:6 4:.9:b:7 | 1:.45:b:7 2.5:.45:u:6 3.5:.45:b:7 4.5:.45:b>:6', soft: '1.5:1.4:b:5 4:.9:b:5', voicing: { center: 61, rootless: true } }],
    bass: up('1:.9:R:6 3:1.4:5:9 4.5:.45:n:6', '1:1.9:R:6 3:1.8:5:8'),
  },
  {
    id: 'bs-c-bolero', name: '慢速分解', desc: '速度慢，吉他從第二個八分開始一音一音彈', why: 'Bolero 的分工：低音走二分＋兩個四分，吉他空出第 1 拍，用八分分解和弦填滿其餘位置。',
    bpm: 84, key: 9, scale: MINOR, feel: 'straight', a: 'Am9 | Dm9 | Bm7b5 E7b9 | Am9', b: 'Fmaj9 | Cmaj9 | Dm9 | E7b9', z: 'Dm9 | E7b9 | Am9 | Am9',
    layers: [{ patch: 'l1-nylon', gain: 0.62, play: '1.5:.9:0:6 2:.9:1:5 2.5:.9:2:6 3:.9:3:7 3.5:.9:2:5 4:.9:1:5 4.5:.45:2:5', soft: '1:3.7:r:5', voicing: { center: 61, rootless: true } }],
    bass: up('1:1.9:R:8 3:.9:5:6 4:.9:8:6', '1:3.7:R:7'),
  },
  {
    id: 'bs-c-organ', name: '風琴短和弦', desc: '低音一句彈到底，風琴短短插話', why: '靈魂爵士的直拍律動：低音兩小節一句、走根音五音七音；風琴只在第 2 拍與反拍出聲，和弦停在屬七。',
    bpm: 116, key: 5, scale: MIXO, feel: 'straight', a: 'F9 | Bb9 | F9 | C9sus4', b: 'Bb9 | F9 | Gm7 | C9sus4', z: 'Gm7 | C9sus4 | F9 | F9',
    layers: [{ patch: 'l1-drawbar', gain: 0.42, play: '2:.3:b:8 3.5:.45:b:6 | 2:.3:b:8 2.5:.3:b:5 4.5:.45:b>:7', soft: '2:.3:b:6 4:.3:b:5', voicing: { center: 62, rootless: true } }],
    bass: up('1:.9:R:9 2.5:.45:R:6 3:.45:5:7 3.5:.45:7:7 4.5:.45:5:6 | 1:.9:R:9 2.5:.45:8:7 3.5:.45:7:6 4:.45:5:7 4.5:.45:d:6', '1:1.9:R:8 3:1.6:5:6'),
  },
  {
    id: 'bs-c-even', name: '三三二分解', desc: '毛氈琴一直流動，重音三、三、二', why: '平均八分的現代爵士：八個八分用 3＋3＋2 分組落重音，和弦聲部拉開；屬和弦用掛留，不急著解決。',
    bpm: 98, key: 2, scale: MAJOR, feel: 'straight', a: 'Dmaj9 | Bm7 | Gmaj9 | A9sus4', b: 'Gmaj9 | F#m7 | Em9 | A9sus4', z: 'Em9 | A9sus4 | Dmaj9 | D69',
    layers: [{ patch: 'felt', gain: 0.5, play: '1:1.4:0:8 1.5:.9:2:5 2:.9:3:5 2.5:1.4:1:8 3:.9:2:5 3.5:.9:3:5 4:.9:0:7 4.5:.45:2:5', soft: '1:2.4:b:5 3.5:1.4:u:4', voicing: { center: 64, rootless: true, spread: 'open' } }],
    bass: up('1:1.4:R:8 2.5:1.4:5:6 4:.9:R:6', '1:3.8:R:7'),
  },
  {
    id: 'bs-c-chacha', name: '成對短和弦', desc: '和弦兩下兩下出現在二四拍，兩小節才換', why: 'Cha-cha 的位置：和弦成對落在第 2、4 拍與它們的反拍，低音補在中間；前四小節只有兩個和弦。',
    bpm: 120, key: 7, scale: DORIAN, feel: 'straight', a: 'Gm9 | Gm9 | C13 | C13', b: 'Cm9 | F13 | Bbmaj9 | D7b9', z: 'Cm9 | D7b9 | Gm9 | Gm9',
    layers: [{ patch: 'l1-vibes', gain: 0.5, play: '2:.35:b:8 2.5:.35:u:5 4:.35:b:8 4.5:.35:u:5', soft: '2:.9:b:5 4:.9:b:5', voicing: { center: 63, rootless: true } }],
    bass: up('1:.9:R:9 3:.45:5:7 3.5:.45:7:6 4:.9:8:7', '1:1.9:R:8 3:1.8:5:6'),
  },
];

export const RHYTHMS: RhythmDef[] = [
  { id: 'bs-r-ride', name: 'Ride 搖擺', desc: '鈸持續帶動，二四拍踩鈸', why: '搖擺基本型：ride 走「長、長短」，腳踏鈸落二四拍。', feel: 'swing', bars: 1, steps: { ride: '7...8.5.7...8.5.', hatSoft: '....7.......7...', kickSoft: '4.......4.......' } },
  { id: 'bs-r-brush', name: '鼓刷', desc: '刷子掃過鼓面，沒有硬的敲擊', why: '鼓刷在鼓皮上一拍畫一圈，二四拍加重；另一手在一、三拍的後半輕點，不踩鈸。', feel: 'swing', bars: 1, steps: { brush: '5...8...5...8...', snareSoft: '..3.......3.....', kickSoft: '5...............' } },
  { id: 'bs-r-two', name: '一三大鼓', desc: '鼓點較少，一三拍低、二四拍高', why: '二拍風格：大鼓一三、鈸二四，中間留空。', feel: 'swing', bars: 1, steps: { kickSoft: '8.......7.......', hatSoft: '....7.......7...', rim: '..............3.' } },
  { id: 'bs-r-shuffle', name: 'Shuffle 鼓', desc: '小鼓連續一長一短，二四拍加重', why: 'Shuffle：鬼音填滿長短八分，重音在二四拍。', feel: 'swing', bars: 1, steps: { snareSoft: '3.3.8.3.3.3.8.3.', ride: '7.5.7.5.7.5.7.5.', kickSoft: '7...5...7...5...' } },
  { id: 'bs-r-hat', name: '開合踩鈸', desc: '踩鈸一開一合，聲音較亮', why: '搖擺年代常見：踩鈸開在一三、合在二四。', feel: 'swing', bars: 1, steps: { hatO: '5.......5.......', hatC: '....7.5.....7.5.', kickSoft: '6...4...6...4...' } },
  { id: 'bs-r-rim4', name: '第四拍邊擊', desc: '每小節最後一拍敲鼓邊', why: '鼓邊固定落第 4 拍，鈸維持搖擺，句尾清楚。', feel: 'swing', bars: 2, steps: { ride: '7...7.4.7...7.4. 7...7.4.7...7.4.', rim: '............8... ..........4.8...', kickSoft: '5.........4..... 5...............', hatSoft: '....5.......5... ....5.......5...' } },
  { id: 'bs-r-sparse', name: '慢速鼓刷', desc: '兩小節只有幾下，留白最多', why: '抒情曲給獨奏更多空間：每小節一個長掃。', feel: 'swing', bars: 2, steps: { brush: '5.......6....... 5.......6.....3.', kickSoft: '4............... 4...............', triangle: '................ ............3...' } },
  { id: 'bs-r-tom', name: '軟槌筒鼓', desc: '用筒鼓代替鈸，聲音低而圓', why: '軟槌敲筒鼓做兩小節型，鈸只點二四拍。', feel: 'swing', bars: 2, steps: { tomLow: '6.....4.......4. 6.......4.......', tomMid: '....4.......5... ....4.......5.4.', hatSoft: '....5.......5... ....5.......5...', kickSoft: '6............... 6.........4.....' } },
  { id: 'bs-r-snap', name: '彈指', desc: '二四拍彈指，加一點木頭聲', why: '小編制做法：只留二四拍彈指與三連音木塊點綴。', feel: 'swing', bars: 2, steps: { snap: '....8.......8... ....8.......8...', woodLow: '..............4. ......4.........', kickSoft: '6.......5....... 6.......5.......' } },
  { id: 'bs-r-bossa', name: 'Bossa 邊擊', desc: '鼓邊兩小節一輪，踩鈸平均', why: 'Bossa 邊擊型：第一小節落 1、2 拍反拍、4，第二小節落 2、3 拍反拍；大鼓附點。', feel: 'straight', bars: 2, steps: { rim: '7.....7.....7... ....7.....7.....', hatSoft: '5.4.5.4.5.4.5.4. 5.4.5.4.5.4.5.4.', kickSoft: '6.....4.6.....4. 6.....4.6.....4.' } },
  { id: 'bs-r-clave', name: 'Clave 木棒', desc: '木棒三下加兩下，搭沙鈴', why: '3–2 Son Clave 加沙鈴八分與手鼓。', feel: 'straight', bars: 2, steps: { clave: '7.....7.....7... ....7...7.......', shaker: '6.4.5.4.6.4.5.4. 6.4.5.4.6.4.5.4.', conga: '......4.....6.6. ......4.....6.6.', kickSoft: '......5.....5... ......5.....5...' } },
  { id: 'bs-r-wood', name: '木塊切分', desc: '木塊帶主要節奏，切分較多', why: 'Cáscara 型的簡化：木塊走切分，低鼓只在反拍支撐。', feel: 'straight', bars: 2, steps: { woodHigh: '6...6.6...6.6... 6.6...6.6...6.6.', woodLow: '................ ....3.......3...', shaker: '4...4...4...4... 4...4...4...4...', kickSoft: '......6......... ......6.....4...' } },
  { id: 'bs-r-bolero', name: '邦哥鼓', desc: '小手鼓連續輕敲，每拍一亮', why: '慢拉丁的 martillo：邦哥八分音符，第 4 拍落低音。', feel: 'straight', bars: 1, steps: { bongo: '7.3.5.3.7.3.4.3.', conga: '............6...', shaker: '..4...4...4...4.', kickSoft: '6...............' } },
  { id: 'bs-r-straightbrush', name: '直拍鼓刷', desc: '刷子平均掃八分，聲音輕', why: '直拍八分爵士：鼓刷均分，二四拍略重。', feel: 'straight', bars: 1, steps: { brush: '4.3.7.3.4.3.7.3.', kickSoft: '6.........4.....', rim: '..............3.' } },
  { id: 'bs-r-samba', name: '輕 Samba', desc: '沙鈴十六分，大鼓成對輕點', why: 'Samba 大鼓「1、2 反拍－3」成對；沙鈴十六分，重音在反拍。', feel: 'straight', bars: 1, steps: { shaker: '5353535353535353', kickSoft: '6.....4.6.....4.', rim: '....5..5....5...', hatSoft: '....4.......4...' } },
  { id: 'bs-r-conga', name: '康加鼓', desc: '手鼓當主角，沒有鈸', why: '康加 tumbao：第 2 拍悶、第 4 拍兩下開音。', feel: 'straight', bars: 2, steps: { conga: '3.3.6.3.3.3.8.8. 3.3.6.3.3.3.8.8.', bongo: '................ ..........4..4..', kickSoft: '6............... 6...............' } },
  { id: 'bs-r-triangle', name: '三角鐵', desc: '三角鐵持續，低鼓有切分', why: 'Baião 型的簡化：低鼓落 1、2 拍反拍、3，三角鐵帶八分。', feel: 'straight', bars: 1, steps: { triangle: '3.2.5.2.3.2.5.2.', kickSoft: '7.....6.5.......', woodLow: '............4...', shaker: '..3...3...3...3.' } },
  { id: 'bs-r-quiet', name: '彈指與沙鈴', desc: '鼓點最少，只有彈指和沙鈴', why: '直拍小編制：二四拍彈指，沙鈴補反拍。', feel: 'straight', bars: 1, steps: { snap: '....7.......7...', shaker: '..4...4...4...4.', kickSoft: '6.......4.......' } },
];

export const MELODIES: MelodyDef[] = [
  { id: 'bs-m-ask', name: '一問一答', desc: '兩小節問、兩小節答，中間停頓', why: '前後句：第一句停在不穩定的音，第二句同樣開頭、落到穩定音。', idea: '1:.5:2 1.5:.5:3 2:1.5:c4 4:.5:4 4.5:.5:5 | 1:2:c1 | 1:.5:2 1.5:.5:3 2:1.5:c4 4:.5:5 4.5:.5:3 | 1:2.5:c2' },
  { id: 'bs-m-late', name: '晚半拍進來', desc: '每句都從反拍開始，語氣鬆', why: '樂句起點放在拍點之後（Stolpe 的起句位置對比），長音落正拍。', idea: '1.5:.5:c4 2:.5:3 2.5:1.5:c2 | 1.5:.5:4 2:.5:3 2.5:2:c1 | 1.5:.5:c5 2:.5:4 2.5:.5:3 3:1.5:c2 | 2.5:.5:1 3:1.5:c0' },
  { id: 'bs-m-long', name: '長音開頭', desc: '先拉長音，再用幾個短音帶到下一個', why: '長音放和弦的三、七音，句尾短音級進連到下一個和弦（導音連接）。', idea: '1:3:c4 4:.5:3 4.5:.5:2 | 1:3:c3 4:.5:2 4.5:.5:1 | 1:3:c2 4:.5:3 4.5:.5:4 | 1:3:c4' },
  { id: 'bs-m-fall', name: '一路往下', desc: '從高音開始，逐步降下來', why: '下行音階線條，每小節第 1 拍落和弦音，最後反向一步收住。', idea: '1:1:c9 2:.5:8 2.5:.5:7 3:1.5:c6 4.5:.5:5 | 1:1.5:c5 2.5:.5:4 3:1.5:c3 | 1:1:c4 2:.5:3 2.5:.5:2 3:1.5:c1 4.5:.5:0 | 1:.5:-1 1.5:2.5:c0' },
  { id: 'bs-m-riff', name: '重複短句', desc: '同一短句重複三次，第四次換結尾', why: 'Riff：四音動機直接重複，隨和弦微調，第四次改結尾。', idea: '1:.5:c2 1.5:.5:3 2.5:.5:c4 3:.5:2 | 1:.5:c2 1.5:.5:3 2.5:.5:c4 3:.5:2 | 1:.5:c2 1.5:.5:3 2.5:.5:c4 3:.5:2 | 1:.5:c2 1.5:.5:4 2:.5:5 2.5:2:c4' },
  { id: 'bs-m-leap', name: '往上跳再回來', desc: '開頭一個大跳，之後慢慢回落', why: '六度跳進後反向級進補回，兩次跳進一次比一次高。', idea: '1:1:c0 2:2:c5 4:.5:4 4.5:.5:3 | 1:1.5:c4 2.5:.5:3 3:1.5:c2 | 1:1:c1 2:2:c6 4:.5:5 4.5:.5:4 | 1:1.5:c3 2.5:.5:2 3:1.5:c2' },
  { id: 'bs-m-trip', name: '三連音', desc: '一拍三個音往上推，接長音', why: '三連音分解和弦作弱起，推到第 1 拍長音；三連音不受長短拍影響。', idea: '1:1.5:c4 4:.33:t1 4.333:.33:t2 4.667:.33:t3 | 1:2:c5 4:.33:t2 4.333:.33:t3 4.667:.33:t4 | 1:2:c6 3:.33:t5 3.333:.33:t4 3.667:.33:t3 4:.9:2 | 1:2.5:c2' },
  { id: 'bs-m-chrom', name: '半音靠近', desc: '重要的音前面先擦過一個鄰音', why: '從下方半音靠近和弦音（爵士裝飾），裝飾音放弱位並立刻解決。', idea: '1:.5:x3 1.5:1:c4 2.5:.5:3 3:1.5:c2 | 1.5:.5:x1 2:2:c2 | 1:.5:x4 1.5:1:c5 2.5:.5:4 3:1:c3 4:.5:2 4.5:.5:x1 | 1:2.5:c2' },
  { id: 'bs-m-space', name: '留白', desc: '音很少，句子之間空很多', why: '每兩小節只有一個短句，空位讓伴奏聽得見。', idea: '2:.5:c4 2.5:.5:3 3:2:c4 | - | 2:.5:c5 2.5:.5:4 3:2:c5 | 3:2:c2' },
  { id: 'bs-m-three', name: '三拍一句', desc: '三拍長的短句，每次落在不同拍', why: '三拍的動機放進四拍小節：起點依序落在第 1、4、3、2 拍，最後一小節才回到正拍收住。', idea: '1:.5:c2 1.5:.5:3 2:1.5:c4 4:.5:c3 4.5:.5:4 | 1:1.5:c5 3:.5:c4 3.5:.5:5 4:1.5:c6 | 2:.5:c5 2.5:.5:4 3:1.5:c2 | 1:2.5:c0' },
  { id: 'bs-m-rise', name: '慢慢往上', desc: '從低處開始，每次高一點，停在最高', why: '上行引導音：每小節用反拍的兩三個音往上推一階，最高音留到第四小節。', idea: '1.5:1:c0 2.5:1.5:c1 | 1.5:1:c2 2.5:1.5:c3 | 1:.5:3 1.5:1:c4 2.5:.5:5 3:1.5:c6 | 1:3:c7' },
  { id: 'bs-m-breath', name: '一口氣說完', desc: '一整小節八分音符，接一個長音', why: '跑動與長音交替：八分音符級進繞行，半小節落一次和弦音，下一小節用長音換氣。', idea: '1:.5:c4 1.5:.5:3 2:.5:2 2.5:.5:3 3:.5:c4 3.5:.5:5 4:.5:c6 4.5:.5:5 | 1:3:c4 | 1:.5:c5 1.5:.5:4 2:.5:3 2.5:.5:4 3:.5:c5 3.5:.5:6 4:.5:c7 4.5:.5:6 | 1:1:c5 2:2.5:c4' },
];
