/**
 * LIBRARY EXPANSION VOL. 01 — metadata for every INSPIRATION DICE generator:
 * the lib-01 strategies (`l1-…`, see domain/strategies.ts), the 10 personalities
 * (`p-<personality>`) and the 6 uses (`u-<use>`) of domain/phrase.ts (base,
 * unchanged). Theory lives in `note` and is shown only on request.
 */
import type { MaterialMeta, Mood, Style, Use, Character } from './meta';
import { LIB_VOLUME } from './meta';

type Row = [family: string, styles: Style[], moods: Mood[], uses: Use[], character: Character, note: string, extra?: Partial<MaterialMeta>];

const make = (id: string, added: MaterialMeta['added'], [family, styles, moods, uses, character, note, extra]: Row): MaterialMeta => ({
  id, version: 1, kind: 'dice', family, styles, moods, uses, character, added, source: 'claude-original', role: 'lead', harmony: 'diatonic', note, ...extra,
});

const NEW: Record<string, Row> = {
  'l1-strong-motif': ['motif', ['pop', 'classical', 'game'], ['bright', 'energetic'], ['main', 'opening'], 'familiar', '短動機（含一個三度以上的跳進、反向級進回填）作下行或上行模進，每半小節一次；最後一次只留動機頭，接長主音。'],
  'l1-tail-change': ['motif', ['jpop', 'pop', 'folk'], ['warm', 'nostalgic'], ['main', 'continue'], 'familiar', '半小節的想法在同一高度重複四次（兩小節時），頭完全相同，最後一兩個音每次走向不同目標音級，最後一次回主音。歌曲主歌常見的「同頭異尾」。'],
  'l1-same-rhythm': ['motif', ['pop', 'funk', 'citypop'], ['playful', 'bright'], ['main', 'continue'], 'refined', '節奏細胞固定（每小節同起音位置），每小節套上不同的音高輪廓：上行、下行、拱形、谷形、鋸齒。'],
  'l1-same-pitches': ['motif', ['minimalism', 'jazz', 'artpop'], ['playful', 'strange'], ['continue', 'experiment'], 'refined', '固定音列（同一串音級），每小節換一種節奏：平均、附點、前緊後鬆、前鬆後緊、晚進入。等於節奏變奏（rhythmic variation）。'],
  'l1-mirror': ['motif', ['classical', 'chamber', 'game'], ['mysterious', 'elegant'], ['continue', 'contrast'], 'refined', '半小節動機 → 倒影（以首音為軸的音程反向）→ 逆行 → 逆行倒影。局部鏡像，不是整段倒轉。'],
  'l1-ostinato': ['motif', ['minimalism', 'electronic', 'game'], ['energetic', 'tense'], ['background', 'loop', 'groove'], 'bold', '一拍（或兩拍）的四音細胞完全重複，斷奏、首音重音；每第二小節最後一個細胞改一個音，避免機械疲勞。'],
  'l1-question-answer': ['form', ['pop', 'classical', 'folk'], ['warm', 'hopeful'], ['question', 'answer', 'main'], 'familiar', '樂段（period）：前句尾音上揚到非主音並縮短（留一口氣），後句以相同的頭開始，尾巴改走回主音並延長。'],
  'l1-delayed-answer': ['form', ['jazz', 'ambient', 'cinematic'], ['lonely', 'mysterious'], ['question', 'answer'], 'refined', '短問句（約一拍到兩拍）後刻意留白至少一拍，回答從半拍或小節中間晚進，用同樣節奏、倒影輪廓、結束在主音。'],
  'l1-call-echo': ['form', ['folk', 'gospel', 'game'], ['playful', 'calm'], ['answer', 'color'], 'familiar', '每小節前半為呼喚、後半為同節奏的回聲（力度約 55%、斷奏、偶爾高八度＝遠方的回音）；最後一組回聲再更弱。'],
  'l1-contrast': ['reference', ['cinematic', 'artpop', 'rock'], ['tense', 'energetic'], ['contrast', 'continue'], 'bold', '分析選取樂句的密度與音域：密 → 長音、疏 → 十六分音流；音域往反方向移；但動機材料用原句前三個音程的反向，所以仍有血緣。', { harmony: 'any' }],
  'l1-return': ['form', ['classical', 'jpop', 'game'], ['nostalgic', 'warm'], ['return', 'ending'], 'familiar', 'A–B–B′–A：主題 → 不同節奏、升高三四度的岔題 → 岔題下移一級 → 主題原樣回來，最後一音改為主音。小型迴旋／三段體的縮影。'],
  'l1-cadence': ['form', ['classical', 'pop', 'chamber'], ['calm', 'tender'], ['ending'], 'familiar', '由高音級逐級下行回主音（必要時前面先繞一個轉音），音值由短漸長（節奏擴大）、力度漸弱，最後一音最長；有導音時偶爾由下方進入。'],
  'l1-sentence': ['form', ['classical', 'game', 'pop'], ['hopeful', 'energetic'], ['main', 'opening'], 'refined', '樂句（sentence, 1+1+2）：基本動機、移一級再說一次，接著把動機頭兩個音縮減（diminution）做模進、加速，最後三音走回主音。'],
  'l1-expand': ['range', ['cinematic', 'minimalism', 'classical'], ['hopeful', 'tense'], ['climax', 'transition'], 'bold', '楔形（wedge）展開：以主音為中心上下交替，振幅隨時間線性增加，同時漸強；結束在最外側的音。'],
  'l1-contract': ['range', ['cinematic', 'ambient', 'classical'], ['calm', 'tender'], ['ending', 'transition'], 'refined', '楔形收攏：一開始上下很遠，振幅逐步縮小，最後落在主音並延長，同時漸弱。'],
  'l1-gap-fill': ['range', ['classical', 'jpop', 'cinematic'], ['hopeful', 'melancholy'], ['main', 'climax'], 'refined', '跳進—填補（gap-fill）：先跳五到七個音級的大跳並延長，再以級進反向走回幾乎原點；下一組改向大跳。'],
  'l1-accent-shift': ['rhythm', ['funk', 'electronic', 'minimalism'], ['playful', 'energetic'], ['groove', 'background'], 'bold', '四音音型持續循環；重音（力度、時值、高兩級）每小節移到音型中的下一個位置，聽感上重拍在漂移。'],
  'l1-hemiola': ['rhythm', ['latin', 'electronic', 'minimalism'], ['energetic', 'strange'], ['groove', 'experiment'], 'bold', '三對四：每三個十六分音符一個起音（附點八分），配四個音的音高循環，十二格才完整一輪，橫跨四拍小節產生錯位。'],
  'l1-odd-groups': ['experimental', ['experimental', 'electronic', 'artpop'], ['strange', 'tense'], ['experiment'], 'strange', '每小節依不規則分組（5+5+6、7+9、5+3+5+3…）切開，每組第一音重音並大跳，組內級進，方向逐組交替。', { harmony: 'any' }],
  'l1-speech': ['rhythm', ['artpop', 'rnb', 'folk'], ['tender', 'lonely'], ['main', 'answer'], 'refined', '朗誦式：音節節奏（短短長、長短短…）大多落在同一朗誦音上，每句一個重音音節高一級，句尾上揚（問）或下降（陳述），句間換氣。'],
  'l1-rests': ['rhythm', ['jazz', 'neosoul', 'rnb'], ['calm', 'lonely'], ['main', 'color'], 'refined', '每小節第一拍刻意休止，短動機在拍後進入，再接留白；空白至少佔一半。相鄰動機首尾以級進相連，所以留白中仍有一條隱藏的線。'],
  'l1-tension': ['harmony', ['classical', 'neosoul', 'cinematic'], ['tense', 'elegant'], ['main', 'climax'], 'refined', '每半小節：強拍放倚音（和弦外、與和弦音相距一至二半音）再解決進和弦音；有時把下一個倚音提前在弱拍擊出並延留過強拍（掛留／延留音）。有導引時讀色帶的和弦音，沒有時用暗示的 I–vi–IV–V 類進行。', { harmony: 'chromatic' }],
  'l1-passing': ['harmony', ['jazz', 'bossa', 'classical'], ['elegant', 'warm'], ['main', 'continue'], 'refined', '每拍踩和弦音（依導引的當下和弦），拍與拍之間：相差一個音級放經過音，同音放上／下鄰音，相差較大放兩個十六分經過音。', { harmony: 'chromatic' }],
  'l1-walking': ['harmony', ['jazz', 'bossa', 'funk'], ['warm', 'playful'], ['background', 'groove'], 'familiar', '四分音符走路低音：和弦到來時第一拍放根音（導引的低音），中間為和弦音或級進，換和弦前一拍放下一個根音的上或下鄰音（趨近音）。建議低音域。', { role: 'bass', harmony: 'chromatic', register: [36, 60] }],
  'l1-fragment': ['reference', ['classical', 'jazz', 'artpop'], ['mysterious', 'warm'], ['continue', 'transition'], 'refined', '從選取樂句中找最有個性的三或四音片段（音程種類、跨度、時值種類最多者），往下模進、再把最後兩音縮小重複（liquidation），最後落回片段首音。', { harmony: 'any' }],
};

const PERS: Record<string, Row> = {
  hop: ['personality', ['pop', 'game', 'folk'], ['playful', 'bright'], ['main', 'opening'], 'familiar', '短音、級進為主，偶有小跳；斷奏。'],
  sigh: ['personality', ['classical', 'ambient', 'jpop'], ['melancholy', 'tender'], ['ending', 'answer'], 'familiar', '少數長音下行，中間換氣。'],
  gaze: ['personality', ['cinematic', 'jpop', 'pop'], ['hopeful', 'dreamy'], ['climax', 'question'], 'familiar', '上行並停在高處的長音。'],
  wander: ['personality', ['folk', 'ambient', 'jazz'], ['calm', 'nostalgic'], ['main', 'continue'], 'familiar', '環繞一個音的鄰音型。'],
  wave: ['personality', ['ambient', 'impressionism', 'citypop'], ['dreamy', 'calm'], ['background', 'main'], 'refined', '正弦式起伏，力度隨輪廓變化。'],
  hesitate: ['personality', ['artpop', 'jazz', 'experimental'], ['lonely', 'strange'], ['question', 'experiment'], 'refined', '說一點、停一下；起音稀疏不規則。'],
  run: ['personality', ['game', 'classical', 'rock'], ['energetic', 'tense'], ['climax', 'transition'], 'bold', '十六分音符朝單一方向衝。'],
  fall: ['personality', ['cinematic', 'rock', 'artpop'], ['dark', 'tense'], ['contrast', 'ending'], 'bold', '從高處快速下降，後面留空。'],
  breathe: ['personality', ['ambient', 'minimalism', 'impressionism'], ['calm', 'tender'], ['background', 'color'], 'refined', '長音與留白交替。'],
  unfinished: ['personality', ['jpop', 'pop', 'folk'], ['hopeful', 'nostalgic'], ['question', 'continue'], 'familiar', '結束在非主音，等待下一句。'],
};

const USES: Record<string, Row> = {
  inspire: ['personality', ['pop', 'folk', 'game'], ['bright', 'warm'], ['main', 'opening'], 'familiar', '隨機（或指定）性格產生一筆新短句，內部從 12 個候選中挑選。'],
  continue: ['reference', ['pop', 'classical', 'jpop'], ['warm', 'hopeful'], ['continue'], 'familiar', '沿用選取樂句的節奏，從它的結尾音附近開始，換新的尾巴。'],
  answer: ['reference', ['folk', 'classical', 'gospel'], ['calm', 'warm'], ['answer'], 'familiar', '較稀疏、輪廓倒影、較輕，並多回主音；優先放在空隙或回應聲部。'],
  ornament: ['reference', ['impressionism', 'ambient', 'citypop'], ['dreamy', 'elegant'], ['color'], 'refined', '在最長的音上方高八度加小花瓣音型，很輕。', { role: 'deco' }],
  vary: ['reference', ['classical', 'jazz', 'pop'], ['playful', 'warm'], ['continue', 'return'], 'refined', '保留節奏（中間模進／倒影／交換）或保留輪廓（改節奏）。'],
  wild: ['experimental', ['experimental', 'artpop', 'electronic'], ['strange', 'playful'], ['experiment'], 'strange', '把意外度拉到 0.8 以上，可選擇使用色票外的半音。', { harmony: 'free' }],
};

export const DICE_META: Record<string, MaterialMeta> = {
  ...Object.fromEntries(Object.entries(NEW).map(([id, row]) => [id, make(id, LIB_VOLUME, row)])),
  ...Object.fromEntries(Object.entries(PERS).map(([id, row]) => [`p-${id}`, make(`p-${id}`, 'base', row)])),
  ...Object.fromEntries(Object.entries(USES).map(([id, row]) => [`u-${id}`, make(`u-${id}`, 'base', row)])),
};
