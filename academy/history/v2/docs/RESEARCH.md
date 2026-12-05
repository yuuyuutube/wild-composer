# 第一堂課的資料來源與教學決策

核對日期：2026-12-05。教材文字、SVG 與音樂事件為本案重新撰寫，沒有複製教材完整文字、譜例或音訊。真實歌曲只引用分析觀點與作品連結，沒有嵌入錄音或曲譜。

| 一手來源 | 核對內容 | 本案使用位置 |
|---|---|---|
| [Ableton Learning Music — Major triads](https://learningmusic.ableton.com/chords/major-triads.html) | C–E–G，root／third／fifth | 頁 2、4、5 |
| [Ableton Learning Music — Minor triads](https://learningmusic.ableton.com/chords/minor-triads) | C–E♭–G 的小三和弦 | 頁 5 |
| [University of Puget Sound — Half Steps and Whole Steps](https://musictheory.pugetsound.edu/mt21c/HalfStepsAndWholeSteps.html) | 黑白鍵都計算；半音與全音 | 頁 3 |
| [University of Puget Sound — Introduction to Intervals](https://musictheory.pugetsound.edu/mt21c/IntervalsIntroduction.html) | 音程以字母度數及性質共同描述 | 頁 3、術語 |
| [University of Puget Sound — Triads](https://musictheory.pugetsound.edu/mt21c/Triads.html) | 三度疊置與三和弦的結構 | 頁 4；其他性質只列在未製作課綱 |
| [Ableton Learning Music — Inversions](https://learningmusic.ableton.com/advanced-topics/inversions.html) | 同一和弦可讓三音或五音在最低處；根音不因此改變 | 頁 6 |

曾搜尋 Open Music Theory 的 Triads、Half Steps, Whole Steps, and Accidentals；工具無法讀取其原站正文，因此不將無法擷取的正文列為已完整查閱。半音與三和弦的直接依據改用上表可讀取的一手教學。OMT 可以作為未來擴充研究入口：[Open Music Theory](https://viva.pressbooks.pub/openmusictheory/)。

## 本案的教學推論與原創設計

- 「固定其他條件、只改一個三音」是本案用於辨認因果的教學實驗，沒有宣稱來自某位音樂家的創作公式。
- 先以 A／B 聽辨，再逐步引入術語，最後做局部創作，是任務指定 Ear First → Theory → Creation 的實踐，不宣稱已做學習成效研究。
- 大／小和弦不對應固定的快樂／悲傷。本教材邀請使用者描述自己的感受，不對跨文化聽覺經驗做無來源的一般化結論，也不將情緒簡化成物理上的單一因果。
- 聲音的粗糙度、泛音與文化脈絡只點出還有多項因素，尚未在本堂深入推導。相關音響學及音樂認知研究留給後續單元先查證再撰寫。
- 頻率比使用十二平均律實作：`440 * 2 ** ((pitch - 69) / 12)`，直接承接既有 Claude `domain/music.ts` 的調音方式。這是明確的技術約定，不代表所有音樂傳統都用十二平均律。

## 這次採用的研究與界線

- [IES／WWC 教學實務指引](https://ies.ed.gov/ncee/wwc/PracticeGuide/1) 將具體與抽象表徵連結、範例與練習交替列為中等證據，要求深入解釋的提問有較強支持。預先提問的證據較弱。課前選擇用來留下個人比較基準。當事人是否因此更會創作，仍需二次試學。
- [Alan W. Pollack 對 In My Life 的分析](https://www.icce.rug.nl/~soundscapes/DATABASES/AWP/iml.shtml) 與 [The Beatles 官方作品頁](https://www.thebeatles.com/my-life) 分別支持分析觀點與作品身分。第 7 頁引導聆聽相近唱句下的半音下行。不同歌曲沒有共用相同和弦進行的前提，也沒有推測作者當時想法。
- [Hunter、Schellenberg 與 Schimmack，2008](https://www.tandfonline.com/doi/full/10.1080/02699930701438145) 討論速度和大小調線索不一致的片段。研究未測試本堂單顆 Cm 或換音色練習。本課把事件、可數的音程和個人感覺分開。沒有用泛音或協和感推導情緒。

## 變因控制

| 問題 | 固定與改動 | 可推論的限度 |
|---|---|---|
| 同一句為何有不同襯法 | A 與 B 只差第 5 格琴的 E4／E♭4。上下間距 4+3 變 3+4，內聲 D4 到 E4 再到 C4 的步幅由 +2、−4 變 +1、−3 | 聲音組合和線條變了。意外程度取決於聽者記得什麼 |
| 哪一層改了 | 同一聲部分別比 A 和 B，避免用獨奏與合奏的音量差下結論 | 空缺版少一個音，專用來練習想像 |
| 低音能單獨移動嗎 | 上方三音不動，低處 C3 改 E3 | 音域、重複音與間距也變，不等於更換和弦性質 |
| 同個 Cm 能有幾種步伐 | 四次短奏只提前第 2、4 下各四分之一拍，另一版固定時間只換音色 | 換音色也會改變包絡和感知響度。不能據此指定情緒 |
| 何時回歸 | 010 與 011 固定第 5 格，只換第 9 格。不同位置的 Cm 所處的前後文不同 | 同位置逐對比較。跨位置是創作上的比較，無法隔離純粹的位置效應 |
