/** Second melodies, arrangements and endings, per scene. Ids are permanent; the order on screen is free to change. */
import type { BassUse, ChordUse, DrumUse, EndingDef, FormDef, LeadUse, SceneId, SecDef, SecondDef } from '../types';

const S = (id: string, dev: string, name: string, desc: string, why: string): SecondDef => ({ id, dev, name, desc, why });
const W: Record<string, [string, string, string]> = {
  higher: ['從高一點接', '開頭節奏相同，音高往上移', '模進：同一動機移到較高音級，第三小節再高一次'],
  mirror: ['方向相反', '原本往上的改成往下', '反行：保留節奏，把每個音程方向翻轉'],
  broad: ['放慢一倍', '同樣的音，每個都長一倍', '增值：前兩小節素材拉長成四小節'],
  tight: ['短句連發', '開頭三個音反覆出現，一次比一次低', '截短動機後每兩拍模進一次'],
  late: ['延後開始', '每句空一拍半才進來', '節奏移位：同動機改起拍位置'],
  split: ['三音加停頓', '每次只說三個音，中間空著', '截短＋留白，空位讓給伴奏'],
  rise: ['逐小節升高', '每小節高兩階，最後衝到最高', '上行模進，第四小節到頂點後回落'],
  fall: ['由高往低', '從最高處開始，每小節降一點', '下行模進，最後落在低處長音'],
  long: ['改成長音', '音很少，每個都拉長', '密度反轉：短句對長音'],
  tail: ['接著句尾說', '先重複第一段的結尾，再回到開頭', '頭尾對調：以前句尾巴當新句開頭'],
  pedal: ['同音反覆', '同一個音不斷回來，中間往上跳', '持續音型：固定音與移動音交替，跳幅逐次加大'],
  gaps: ['補在空隙', '第一段停的地方才出聲', '節奏互補：只用前句休止的位置'],
  run: ['音符變密', '八分音符接連不斷，用級進連起來', '加花：在骨幹音之間填入經過音'],
  call: ['先喊一聲', '高音長喊，再接原本的節奏', '長音呼喚＋動機回答，兩次一高一低'],
};
const pick = (pre: string, ways: string[]): SecondDef[] => ways.map((w) => S(`${pre}-s-${w}`, w, ...W[w]));
export const SECONDS: Record<SceneId, SecondDef[]> = {
  bistro: pick('bs', ['higher', 'late', 'mirror', 'split', 'fall', 'broad', 'gaps', 'tail', 'run']),
  fest: pick('fs', ['rise', 'long', 'pedal', 'split', 'call', 'tight', 'mirror', 'broad', 'run']),
  isekai: pick('is', ['higher', 'call', 'rise', 'late', 'broad', 'tight', 'fall', 'gaps', 'tail']),
};

/** "name on lead chords bass drums [fN] [other] [@second] [oN] [gX]" */
const sec = (t: string): SecDef => {
  const [name, on, lead, chords, bass, drums, ...more] = t.split(/\s+/);
  const d: SecDef = { name, on: on as 'A' | 'B', lead: lead as LeadUse, chords: chords as ChordUse, bass: bass as BassUse, drums: drums as DrumUse };
  for (const m of more) {
    if (/^f\d$/.test(m)) d.fill = Number(m[1]) as 1 | 2 | 4;
    else if (m[0] === '@') d.by = m.slice(1) as 'second';
    else if (/^o-?\d$/.test(m)) d.oct = Number(m.slice(1));
    else if (/^g\./.test(m)) d.gain = Number(m.slice(1));
    else d.other = m as SecDef['other'];
  }
  return d;
};
/** Seven sections; the eighth is the ending you pick next. */
const F = (id: string, name: string, desc: string, why: string, secs: string): FormDef => ({ id, name, desc, why, secs: secs.trim().split('\n').map((x) => sec(x.trim())) });

export const FORMS: Record<SceneId, FormDef[]> = {
  bistro: [
    F('bs-f-aaba', '主題、中段、主題', '第一次輕、第二次滿，中段換樂器', 'AABA 爵士曲式：第一遍二拍感，後面改逐拍；中段由第二樂手主奏。', `
      開場 A - full two top
      主題 A A soft two light
      主題再一次 A A2 full full full f1
      中段 B B full full light @second
      中段延伸 B C soft two top f2
      主題回來 A A full full full third
      最後一次 A A2 full full full answer`),
    F('bs-f-bassfirst', '低音先走', '低音獨自開始，樂器一個一個加入', '疊加式編制：低音→鼓→和弦→旋律。', `
      低音 A - - full - 
      加鼓 A - soft full top
      主題 A A full full light f1
      主題 A A2 full full full answer
      第二段 B B full full full @second f1
      減少 B C hold root -
      回來 A A2 full full full third`),
    F('bs-f-duet', '兩把樂器輪流', '兩段旋律一人一段，最後一起', '交換樂句（trading）：每段換人主奏，最後三度疊奏。', `
      開場 B - soft two light
      第一人 A A full two light
      第二人 B B full two light @second f1
      第一人 A A2 full full full
      第二人 B B2 full full full @second f2
      留白 A C hold two top
      一起 A A full full full third`),
    F('bs-f-quietmid', '中段變安靜', '中段鼓和低音停下，最後恢復', '減法編曲：第五段只留和弦與旋律，回來時全員。', `
      開場 A head soft two top
      主題 A A full full full f1
      第二段 B B full full full @second
      主題 A A2 full full full f2 answer
      只剩和弦 B C hold - -
      慢慢加 A head soft two brushless
      全員 A A full full full third`.replace('brushless', 'top')),
    F('bs-f-theme0', '旋律先出來', '一開始就是旋律，沒有前奏', '主題獨奏開場，第二段起才有節奏。', `
      旋律獨奏 A A soft - -
      加入 A A2 full two light f1
      第二段 B B full full full @second
      主題 A A full full full answer
      空一段 A - full full full f2
      第二段 B B2 full full full third
      主題 A A2 soft two light`),
    F('bs-f-solo', '中間留給伴奏', '中間兩段沒有旋律，聽節奏組', '獨奏段概念：旋律讓開，低音與鼓成為前景。', `
      開場 A - soft two light
      主題 A A full full full
      第二段 B B full full full @second f1
      節奏組 A - full full full
      低音與鼓 B - - full full f2
      主題回來 A A2 full full full answer
      第二段 B B2 full full full @second`),
    F('bs-f-stairs', '一路變滿', '從最少開始，每段多一樣', '單一長漸強：每段只加一個元素。', `
      和弦 A - hold - -
      旋律 A C hold root -
      低音 A A soft two -
      輕鼓 B B soft two light @second
      滿編制 A A full full light f1
      第二段 B B2 full full full @second answer
      最滿 A A2 full full full third f2`),
    F('bs-f-lateB', '第二段晚點來', '主題說三次才換第二段', 'AAAB：主題多次變化，把新旋律留到後半。', `
      開場 A - full two light
      主題 A A full two light
      變化 A A2 full full full f1
      低八度 A A soft full light o-1 long
      第二段 B B full full full @second f1
      第二段 B B2 full full full third
      主題 A A full two light`),
    F('bs-f-stop', '和弦只點一下', '某段伴奏只在第一拍出聲', 'Stop-time：伴奏每小節只敲一下，旋律浮出來。', `
      開場 A - full full full
      主題 A A full full full f1
      停頓段 A A2 one root -
      第二段 B B full full full @second
      停頓段 B B2 one root top @second f2
      主題 A A full full full answer
      主題 A A2 full full full third`),
  ],
  fest: [
    F('fs-f-build', '安靜到全開', '第一段很輕，第二段全部進來', '主歌輕、副歌滿的強弱對比，過門帶到每次全開。', `
      前奏 A - soft - -
      第一段 A A soft full light f2
      全開 B B full full full f1
      第一段 A A2 full full light f2
      全開 B B2 full full full third f1
      安靜 A C hold - -
      回到主題 A A full full full octave f4`),
    F('fs-f-hookfirst', '直接全開', '第一秒就全員進來', '副歌先行：開頭即主題全編制，之後才退。', `
      主題 A A full full full f1
      主題 A A2 full full full f1
      退下 B C soft two light
      第二段 B B full full full @second f2
      只剩鼓 A - - - full
      主題 A A full full full answer f2
      第二段 B B2 full full full third`),
    F('fs-f-drop', '倒數第二段抽空', '最後高潮前，伴奏突然消失', '落差：第六段只留旋律與大鼓，第七段全開。', `
      前奏 A - full full light
      主題 A A full full full f1
      第二段 B B full full full f1
      主題 A A2 full full full answer
      第二段 B B2 full full full f2
      抽空 A C - - kick f4
      全開 A A full full full third`),
    F('fs-f-drumintro', '鼓先開場', '鼓、低音、吉他依序進', '樂團逐一入場，每四小節加一位。', `
      鼓 A - - - full
      低音 A - - full full
      吉他 A - full full full f1
      主題 A A full full full f1
      第二段 B B full full full @second
      退下 B C hold root top f2
      主題 A A2 full full full octave`),
    F('fs-f-twice', '主題四次', '主題反覆出現，每次編制不同', '重複主題、換編制：輕／滿／低八度／三度疊奏。', `
      前奏 A - soft two light f1
      主題 A A soft full light f1
      主題 A A2 full full full
      第二段 B B full full full f2
      低八度 A A soft full kick o-1
      主題 A A full full full third f1
      第二段 B B2 full full full answer`),
    F('fs-f-breakdown', '中段拍鼓', '中段只有鼓和旋律', '觀眾拍手段：鼓不停，和弦低音全停。', `
      前奏 A head full full full f1
      主題 A A full full full
      第二段 B B full full full f1
      主題 A A2 full full full answer
      只剩鼓 A A - - full
      第二段 B B soft full full @second f4
      主題 A A2 full full full third`),
    F('fs-f-riffbreak', '純伴奏間奏', '旋律唱完，讓吉他和低音接手', '間奏回到 riff，兩次間奏一輕一重。', `
      吉他 A - full - -
      主題 A A full full full f1
      間奏 A - full full full
      第二段 B B full full full f1
      間奏 A - soft full light
      主題 A A2 full full full third f2
      第二段 B B2 full full full octave`),
    F('fs-f-longbuild', '越來越滿', '整首只往上加，沒有回頭', '長漸強：每段鼓或和弦多一級。', `
      清音 A C hold - -
      低音 A A soft two -
      輕鼓 A A2 soft full light f1
      第二段 B B full full light f1
      全鼓 A A full full full answer f1
      第二段 B B2 full full full third f2
      最滿 A A2 full full full octave f1`),
    F('fs-f-duel', '兩把主奏對答', '一人一句，後半一起', '兩聲部輪奏後合奏；輪奏時伴奏減半。', `
      前奏 A - full full full f1
      第一把 A A full full light
      第二把 B B full full light @second f1
      第一把 A A2 full full full answer
      第二把 B B2 full full full @second f2
      停 A C hold root -
      一起 A A full full full third`),
  ],
  isekai: [
    F('is-f-classic', '前段、第二段、再來', '兩段輪流兩次，中間有空檔', '主歌／副歌各兩次，第二次編制較滿，間隔一段減法。', `
      前奏 A head soft - -
      第一段 A A soft two light f1
      第二段 B B full full full f1
      第一段 A A2 full full light answer f1
      第二段 B B2 full full full third
      空檔 A C hold - -
      回到主題 A A full full full octave f2`),
    F('is-f-chorus', '第二段先出現', '一開始就是第二段旋律', '副歌開場（サビ入り）：先給第二段，再從頭說。', `
      第二段 B B full full full f1
      間奏 A - full full light
      第一段 A A soft two light
      第一段 A A2 full full light answer f2
      第二段 B B full full full third
      安靜 B C hold root -
      第一段 A A full full full octave f2`),
    F('is-f-fallback', '高潮前只剩一把', '第六段只有旋律和長和弦', '落ちサビ：高潮前只留主旋律與墊音，再全員回來。', `
      前奏 A - full full light f1
      第一段 A A full full light
      第二段 B B full full full f1
      間奏 A - soft two top
      第一段 A A2 full full full answer f1
      只剩旋律 B B hold - -
      全員 B B2 full full full third f2`),
    F('is-f-parade', '隊伍慢慢集合', '鼓先走，樂器依序加入', '疊加：鼓→低音→和弦→旋律→對句。', `
      鼓 A - - - light
      低音 A - - full light
      和弦 A - full full full f1
      第一段 A A full full full
      第二段 B B full full full @second f1
      第一段 A A2 full full full answer
      第二段 B B2 full full full third f2`),
    F('is-f-story', '安靜開頭安靜回來', '頭尾都很輕，中間最滿', '拱形：強弱對稱，主題以長音版本首尾呼應。', `
      長音 A C hold - -
      第一段 A A soft two top
      第二段 B B full full light f1
      最滿 A A2 full full full third
      最滿 B B2 full full full answer f1
      退下 A A soft two top
      長音 A C hold root -`),
    F('is-f-swap', '兩位主奏交換', '第二次換另一種樂器吹主題', '主題換聲部：同一旋律由不同樂手呈現。', `
      前奏 B - soft two light
      第一位 A A full full light
      第二位 A A2 full full full @second f1
      第一位 B B full full full
      第二位 B B2 soft full light @second f1
      長音 A C hold two top answer
      一起 A A full full full third f1`),
    F('is-f-three', '每段都不同', '主題、變化、第二段、長音各一次', '貫通式：盡量不重複，最後才回主題。', `
      前奏 A head full full light
      主題 A A full full full f1
      第二段 B B full full full
      低八度 A A2 soft full light o-1 @second
      長音 B C hold root top f2
      第二段 B B2 full full full answer f1
      主題回來 A A full full full third`),
    F('is-f-breath', '每次高潮後停一段', '滿、空、滿、空，對比清楚', '交替：滿編制與減法一段隔一段。', `
      開場 A A full full full f1
      空 A - hold root -
      第二段 B B full full full f1
      空 B C hold - top
      主題 A A2 full full full answer f1
      空 A head hold root -
      第二段 B B2 full full full third f2`),
    F('is-f-pulse', '低音和鼓帶路', '中段只有鼓、低音和旋律', '節奏段：抽掉和弦，旋律直接站在低音上。', `
      前奏 A - soft full kick
      第一段 A A full full light f1
      鼓與低音 A A2 - full full
      第二段 B B full full full third f1
      鼓與低音 A - - full full
      第一段 A A full full full answer f2
      第二段 B B2 full full full octave`),
  ],
};

const E: Record<string, [string, string, string]> = {
  land: ['和弦落定', '回到主和弦，一起拉長', '屬和弦解決到主和弦，全員長音收束'],
  fade: ['逐漸淡出', '繼續演奏，音量慢慢降到沒有', '不解決，循環主題同時四小節淡出'],
  stop: ['一起停', '最後一下全員同時停住', '第四小節第 1 拍短促齊奏後靜音'],
  echo: ['重複句尾', '最後一句說三次，一次比一次小聲', '句尾動機三次重複並遞減，再落主音'],
  hold: ['旋律拉長', '鼓先停，旋律一個長音到最後', '下屬到主和弦（變格終止），旋律長音'],
  solo: ['只剩旋律', '伴奏退掉，旋律獨自說完', '伴奏第一小節後停止，旋律無伴奏收尾，末尾輕和弦'],
  again: ['開頭再來一次', '重複最開頭的旋律再結束', '主題開頭再現兩小節，兩位樂手齊奏主音'],
  pause: ['停一下再結束', '突然安靜一小節，再補最後一個和弦', '全體休止一小節後終止和弦'],
  coda: ['短尾奏', '全員齊奏一小段下行，乾脆結束', '齊奏音階下行到主音'],
  tag: ['繞三次才停', '最後兩小節的和弦重複繞，再落下', 'Tag：ii–V 重複延遲終止'],
  bass: ['低音收尾', '其他人先停，低音走回主音', '低音獨自級進回主音，和弦輕點'],
  bang: ['鼓一陣後重拍', '鼓連續滾動，最後全員重重一下', '終止和弦延長、滾奏、最後齊擊'],
  climb: ['往上飛走', '分解和弦一路往上，停在高處', '主和弦琶音上行兩個八度，高音長留'],
};
const ends = (pre: string, how: string[]): EndingDef[] => how.map((h) => ({ id: `${pre}-e-${h}`, how: h, name: E[h][0], desc: E[h][1], why: E[h][2] }));
export const ENDINGS: Record<SceneId, EndingDef[]> = {
  bistro: ends('bs', ['land', 'tag', 'bass', 'solo', 'fade', 'echo', 'hold', 'pause', 'climb']),
  fest: ends('fs', ['stop', 'bang', 'land', 'solo', 'fade', 'pause', 'coda', 'again', 'echo']),
  isekai: ends('is', ['again', 'climb', 'stop', 'hold', 'echo', 'coda', 'fade', 'land', 'solo']),
};
