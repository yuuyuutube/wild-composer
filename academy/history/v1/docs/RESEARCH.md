# 第一堂課的資料來源與教學決策

核對日期：2026-12-05。教材文字、SVG 與音樂事件為本案重新撰寫，沒有複製教材完整文字、譜例或音訊。首堂不包含真實音樂家的訪談、歌曲分析或受保護旋律。

| 一手來源 | 核對內容 | 本案使用位置 |
|---|---|---|
| [Ableton Learning Music — Major triads](https://learningmusic.ableton.com/chords/major-triads.html) | C–E–G，root／third／fifth | 頁 2、4、5、8 |
| [Ableton Learning Music — Minor triads](https://learningmusic.ableton.com/chords/minor-triads) | C–E♭–G 的小三和弦 | 頁 5、8 |
| [University of Puget Sound — Half Steps and Whole Steps](https://musictheory.pugetsound.edu/mt21c/HalfStepsAndWholeSteps.html) | 黑白鍵都計算；半音與全音 | 頁 3 |
| [University of Puget Sound — Introduction to Intervals](https://musictheory.pugetsound.edu/mt21c/IntervalsIntroduction.html) | 音程以字母度數及性質共同描述 | 頁 3、術語 |
| [University of Puget Sound — Triads](https://musictheory.pugetsound.edu/mt21c/Triads.html) | 三度疊置與三和弦的結構 | 頁 4；其他性質只列在未製作課綱 |
| [Ableton Learning Music — Inversions](https://learningmusic.ableton.com/advanced-topics/inversions.html) | 同一和弦可讓三音或五音在最低處；根音不因此改變 | 頁 4 Level B |

曾搜尋 Open Music Theory 的 Triads、Half Steps, Whole Steps, and Accidentals；工具無法讀取其原站正文，因此不將無法擷取的正文列為已完整查閱。半音與三和弦的直接依據改用上表可讀取的一手教學。OMT 可以作為未來擴充研究入口：[Open Music Theory](https://viva.pressbooks.pub/openmusictheory/)。

## 本案的教學推論與原創設計

- 「固定其他條件、只改一個三音」是本案用於辨認因果的教學實驗，沒有宣稱來自某位音樂家的創作公式。
- 先以 A／B 聽辨，再逐步引入術語，最後做局部創作，是任務指定 Ear First → Theory → Creation 的實踐，不宣稱已做學習成效研究。
- 大／小和弦不對應固定的快樂／悲傷。本教材邀請使用者描述自己的感受，不對跨文化聽覺經驗做無來源的一般化結論，也不將情緒簡化成物理上的單一因果。
- 聲音的粗糙度、泛音與文化脈絡只點出還有多項因素，尚未在本堂深入推導。相關音響學及音樂認知研究留給後續單元先查證再撰寫。
- 頻率比使用十二平均律實作：`440 * 2 ** ((pitch - 69) / 12)`，直接承接既有 Claude `domain/music.ts` 的調音方式。這是明確的技術約定，不代表所有音樂傳統都用十二平均律。
- 「根音與最低音」只列為可選深讀，不在核心理解尚未建立時強行要求轉位、級數或調性分析。

## 變因控制

| 實驗 | 固定 | 改變與限制 |
|---|---|---|
| C／Cm | 氈毯琴合成音源、音域、起點、1.5 秒持音、力度 .55、各聲部 gain .65、總線 .5 | 唯一事件差異 E4 → E♭4；沒有另加情緒音效或鼓點。音高不同可能造成微小響度差，實測 RMS 差約 .003 dB |
| 相同旋律／兩種伴奏 | 四個旋律事件 G5–G5–C6–G5、72 BPM、相同音色／力度／音域 | 唯一伴奏差異 E3 → E♭3。「只有旋律」會改變聲部數與響度，課文明確說明用途 |
| 和聲種子 | 第 2–4 小節的全部事件、時序與音色 | 第 1 小節 E3 → E♭3；不是宣稱整首已轉小調，也未分析此進行的和聲功能 |

沒有外部取樣、音樂錄音或生成式 AI API。原創合成聲音沿用使用者提供的 Claude 工具，來源與快照詳見 SOURCE-MAP 與 vendor/source.json。
