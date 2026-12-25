/** Families are a way of walking through the library, not physics. */
import type { Family, Skin } from '../model/types';
const f = (id: string, name: string, kind: Family['kind'], skin: Skin, about: string): Family => ({ id, name, kind, skin, about });
const C = '這是依演奏方式分的類，聲音都是合成的，不是真實樂器的錄音。', M = '這是藝術上的分類，借用材質的脾氣，不是物理模擬。';
export const FAMILIES: Family[] = [
  f('piano', '鋼琴', 'classic', 'velvet', `敲弦之後讓它自己衰減。${C}`),
  f('ep', '電鋼琴', 'classic', 'metal', `敲金屬片或用數位方式算出來的鍵盤。${C}`),
  f('organ', '風琴', 'classic', 'machine', `按著就不會變小聲。${C}`),
  f('guitar', '吉他', 'classic', 'wire', `手指或撥片撥弦。${C}`),
  f('bass', '低音', 'classic', 'rubber', `編曲的地基，每一個的起音和長度都不同。${C}`),
  f('strings', '弦樂', 'classic', 'wood', `拉弓或撥奏的弦。${C}`),
  f('brass', '銅管', 'classic', 'metal', `越用力越亮，亮度比音量晚一點到。${C}`),
  f('woodwind', '木管', 'classic', 'wood', `氣息和音高一起走。${C}`),
  f('mallet', '鍵盤打擊', 'classic', 'wood', `敲木條、金屬條、鐵舌或小鐘。${C}`),
  f('percussion', '打擊', 'classic', 'ceramic', `短、有節奏，但聽得出音高。${C}`),
  f('lead', '合成主奏', 'classic', 'wire', `站在最前面唱旋律的合成器聲音。${C}`),
  f('pad', '合成鋪底', 'classic', 'mist', `慢慢進來、在後面撐著的聲音。${C}`),
  f('pluck', '撥奏', 'classic', 'glass', `一碰就亮，然後自己收掉。${C}`),
  f('glass', '玻璃', 'material', 'glass', `透明、清脆，尾音會慢慢明滅。${M}`),
  f('velvet', '絨布', 'material', 'velvet', `沒有稜角，亮的部分都被吸掉。${M}`),
  f('wood', '木', 'material', 'wood', `溫潤、乾燥，敲完很快就停。${M}`),
  f('metal', '金屬', 'material', 'metal', `堅硬、複雜，泛音彼此不整齊。${M}`),
  f('ceramic', '陶', 'material', 'ceramic', `脆，共鳴很短。${M}`),
  f('paper', '紙', 'material', 'paper', `輕薄，摩擦聲比音高多。${M}`),
  f('rubber', '橡皮', 'material', 'rubber', `有彈性，音高會跑再彈回來。${M}`),
  f('liquid', '液體', 'material', 'liquid', `一直在變形，沒有固定的樣子。${M}`),
  f('mist', '霧', 'material', 'mist', `找不到起點，邊緣是模糊的。${M}`),
  f('sand', '沙', 'material', 'sand', `由很多小顆粒組成，粗糙而流動。${M}`),
  f('tape', '磁帶', 'material', 'tape', `搖晃、磨損，像別人的回憶。${M}`),
  f('electric', '電', 'material', 'wire', `數位、通電、會咬人。${M}`),
  f('machine', '機械', 'material', 'machine', `有週期，重複得很準。${M}`),
  f('creature', '生物', 'material', 'creature', `會呼吸、會開口，每次都有點不一樣。${M}`),
  f('cosmic', '宇宙', 'material', 'cosmic', `寬、遠、陌生。${M}`),
];
