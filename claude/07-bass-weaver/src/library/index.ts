/** The bass library: hand-written figures, kept as data. Ids are public (projects point at them): never rename or remove one. */
import type { Cell, CellRole, StyleId } from '../model/types';
import { GROOVE } from './groove';
import { MACHINE } from './machine';
import { POP } from './pop';
import { ROOTS } from './roots';
import { SPACE } from './space';

export const CELLS: Cell[] = [...POP, ...GROOVE, ...ROOTS, ...MACHINE, ...SPACE];
const byId = new Map(CELLS.map((c) => [c.id, c]));
export const cellById = (id: string): Cell | undefined => byId.get(id);

export const ROLES: { id: CellRole; name: string; about: string }[] = [
  { id: 'support', name: '基礎支撐', about: '音不多，先讓和弦站穩，其他聲部可以放心做事。' },
  { id: 'groove', name: '律動', about: '和鼓一起讓身體想動，長短和輕重跟音高一樣重要。' },
  { id: 'hook', name: '記憶點', about: '短到可以跟著哼的一句，適合重複出現。' },
  { id: 'ostinato', name: '固定音型', about: '同一個圖案一直轉，變化交給上面的聲部。' },
  { id: 'walking', name: '行走低音', about: '一步接一步往下一個和弦走，很少停下來。' },
  { id: 'pedal', name: '持續低音', about: '低音留在同一個音，和弦在上面換，張力會慢慢累積。' },
  { id: 'fill', name: '過門', about: '在段落接縫多說幾個音，用一次就好，不必每小節都來。' },
  { id: 'turn', name: '和聲轉場', about: '後半小節開始往下一個和弦靠近，讓轉換聽得出方向。' },
  { id: 'melodic', name: '旋律性低音', about: '有自己的弧線，單獨聽也像一段旋律。' },
  { id: 'answer', name: '問答', about: '先讓別人說完，再用空出來的位置回話。' },
  { id: 'sync', name: '切分', about: '重音放在正拍之間，聽起來往前拉或往後拖。' },
  { id: 'wild', name: '實驗', about: '故意不照習慣走，可能對不齊、站不穩，或幾乎沒有音高。' },
];
export const STYLES: { id: StyleId; name: string; about: string }[] = [
  { id: 'pop', name: '流行', about: '根音清楚，節奏跟著大鼓，把空間留給主唱。' },
  { id: 'jpop', name: 'J-pop', about: '走得快、動得多，常在副歌底下另外唱一條線。' },
  { id: 'citypop', name: 'City Pop', about: '八度、七度和十六分切分，乾淨又有彈性。' },
  { id: 'funk', name: '放克', about: '第一拍很重，後面靠死音和十六分音符撐住。' },
  { id: 'soul', name: '靈魂樂', about: '和弦音之間塞進經過音，一直往前傾。' },
  { id: 'rnb', name: 'R&B', about: '低而長，落點稍微提早或晚到，常用滑音。' },
  { id: 'neosoul', name: '新靈魂樂', about: '鬆鬆的重音，七度、死音和從上方靠近的半音。' },
  { id: 'jazz', name: '爵士', about: '一拍一步走向下一個和弦，搖擺的八分音符當裝飾。' },
  { id: 'gospel', name: '福音', about: '轉場前連走幾步往上推，也有慢慢搖的三連音。' },
  { id: 'disco', name: '迪斯可', about: '低音和高八度輪流跳，跟每拍的大鼓一起跑。' },
  { id: 'rock', name: '搖滾', about: '八分音符推著走，短句一起撞、一起停。' },
  { id: 'bossa', name: 'Bossa Nova', about: '附點四分加八分音符，根音和五度輕輕搖。' },
  { id: 'reggae', name: '雷鬼', about: '第一拍常常空著，低音又重又像主唱。' },
  { id: 'latin', name: '拉丁', about: '提早踩進下一個和弦，或把一小節分成三、三、二。' },
  { id: 'hiphop', name: '嘻哈', about: '重複的短句和很深的低音，留白讓人點頭。' },
  { id: 'house', name: 'House', about: '大鼓占正拍，低音住在反拍和十六分的縫裡。' },
  { id: 'electronic', name: '電子', about: '固定音型、滑音和很整齊的格子，變化靠音色和重音。' },
  { id: 'classical', name: '古典', about: '低音也是一個聲部，講究級進、換位和收尾。' },
  { id: 'ambient', name: '環境音樂', about: '長音和安靜一樣重要，不急著說明拍子。' },
  { id: 'experimental', name: '實驗音樂', about: '拿音高、節奏和聲音本身來試，沒有標準走法。' },
];
