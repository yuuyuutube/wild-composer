# CLAUDE LITE 素材清單

由 `tests/gen-docs.test.ts` 從程式裡的素材資料直接產生（`GEN=1 npx vitest run tests/gen-docs.test.ts`），所以和網站用的是同一份。

- ID 永久不變；畫面順序和 ID、種子無關。
- 「設計依據」的 R-xx 對應 [RESEARCH.md](RESEARCH.md)。
- 「實際差異」是程式裡的真實參數：進行、伴奏節奏字串（16 格＝一小節，數字＝力度，`-`＝延長，`.`＝休止）、鼓譜、旋律設計、段落表。
- 段落表記號：A/B＝主旋律／第二段，C＝稀疏版，A8＝高八度，`-`＝沒有旋律；鼓 0–3；低＝低音；伴 1＝只彈第一下、伴 2＝照寫；墊＝長音和聲；疊＝第二個聲音疊旋律。

## 餐酒館（jazz）

風格方向：Soft jazz (swing, two-feel, walking, bossa, shuffle)。主旋律 l1-vibes（65–86），第二聲部 l1-clarinet，長音 velvet，低音 l1-upright-bass，伴奏 l1-tine-ep。

### 伴奏（和弦＋低音＋伴奏樂器）

| ID | 名稱 | 卡片說明（聽得到的差異） | 設計依據 | 實際差異（參數） |
|---|---|---|---|---|
| j-h1 | 兩拍換一次和弦 | 和弦每兩拍換一次，電琴短短地點兩下。 | R-J2 guide tones (shell 3–7), Charleston comping (beat 1 + and-of-2) | 進行 ii7 V7 \| Imaj7 \| ii7 V7 \| Imaj7（對比段 IVmaj7 \| iii7 VI7 \| ii7 \| V7sus4:2 V7:2）；大調；伴奏 shell、節奏 `9-----6-........`；低音 two |
| j-h2 | 一直繞回開頭 | 每小節兩個和弦，繞一圈又回到開頭，電琴在反拍輕推。 | I–vi–ii–V turnaround; rootless A/B voicings with voice leading (R-J2) | 進行 Imaj7 vi7 \| ii7 V7 \| Imaj7 vi7 \| ii7 V7（對比段 iii7 VI7 \| ii7 V7 \| iii7 VI7 \| ii7 V7）；大調；伴奏 rootless、節奏 `....6-.......5-.`；低音 walk |
| j-h3 | 小調的慢晃 | 偏暗的小調，和弦長長地鋪著，聽起來比較安靜。 | minor ii–V–i (iiø7–V7♭9–i) toward the relative minor; harmonic-minor G♯ kept in the chord-scale | 進行 viiø7 III7b9 \| vi9 \| viiø7 III7b9 \| vi9（對比段 ii7 \| V7 \| IVmaj7 \| III7b9）；以關係小調為家；伴奏 rootless、節奏 `7-------....5---`；低音 two |
| j-h4 | 藍調色彩 | 帶一點藍調的七和弦，電琴在反拍短短地回應。 | blues-flavoured I7–IV7 with a ii–V turnaround; shell voicings (R-J2) | 進行 I7 \| IV7 \| I7 vi7 \| ii7 V7（對比段 IV7 \| IV7 \| I7 \| V7）；大調；伴奏 shell、節奏 `...6..5....6..5.`；低音 walk |
| j-h5 | 尼龍弦微風 | 尼龍弦吉他撥著切分的和弦，低音只走一和三拍。 | bossa comping: chords on off-beats / anticipations, bass root–fifth (R-J3); straight eighths | 進行 Imaj7 \| vi7 \| ii7 \| V7sus4:2 V7:2（對比段 IVmaj7 \| iv6 \| iii7 \| VI7b9）；大調；伴奏 rootless、節奏 `9..6..6...6..6....6..6...6..6...`；低音 bossa；音色 l1-nylon |
| j-h6 | 半音往下滑 | 和弦一個半音一個半音往下滑，再繞回主和弦。 | iii–♭iii–ii–♭II chromatic descent (tritone substitution) into I | 進行 iii7 biii7 \| ii7 bII7 \| Imaj7 vi7 \| ii7 V7（對比段 IVmaj7 \| iv6 \| iii7 VI7 \| ii7 V7）；大調；伴奏 rootless、節奏 `9-.....6-.......`；低音 walk |
| j-h7 | 四度疊起來 | 電琴用空心的四度疊音，和弦換得很少，很有空間。 | modal vamp, quartal voicings (fourths over the third) | 進行 ii9 \| ii9 \| IVmaj7 \| V7sus4（對比段 IVmaj7 \| IVmaj7 \| ii9 \| V7sus4）；大調；伴奏 quartal、節奏 `9-------......6-`；低音 two |
| j-h8 | 四拍穩穩刷 | 每一拍都彈一下，二、四拍稍重，節奏很穩，像老派的大樂隊。 | Basie-style quarter-note comping, 2 & 4 accented (R-J2) | 進行 I6 \| ii7 V7 \| iii7 VI7 \| ii7 V7（對比段 IV6 \| IV6 \| iii7 VI7 \| ii7 V7）；大調；伴奏 shell、節奏 `5---7---5---7---`；低音 two；音色 felt |
| j-h9 | 借來的暗色 | 明亮的和弦中間，突然出現一個偏暗的顏色。 | borrowed iv (minor subdominant) — the A♭ colour in C | 進行 Imaj7 \| IVmaj7 \| iv6 \| Imaj7（對比段 vi7 \| ii7 \| V7sus4 \| V7）；大調；伴奏 rootless、節奏 `9-----6-----5---`；低音 two |

### 節奏（鼓、速度、律動）

| ID | 名稱 | 卡片說明（聽得到的差異） | 設計依據 | 實際差異（參數） |
|---|---|---|---|---|
| j-r1 | 低音一小節兩個音 | 叮叮鈸搖擺，低音只在一、三拍，很放鬆。 | R-J1 two-feel; R-J2 hi-hat foot on 2 & 4 | 112 BPM、搖擺、低音 two；鼓 ride `7...6.4.7...6.4.` hatC `....6.......6...` kickSoft `3.......3.......` |
| j-r2 | 低音每拍走一步 | 低音每一拍都走一個音，整首一直往前推。 | R-J2 walking quarters; ride pattern + light snare comping | 120 BPM、搖擺、低音 walk；鼓 ride `7...6.4.7...6.4.` hatC `....6.......6...` snareSoft `..........3...........3.......4.` kickSoft `2...2...2...2...` |
| j-r3 | 刷子慢慢畫圈 | 鼓刷輕輕掃過，速度比較慢，每個音都更長。 | brush ballad: swirling brush eighths, light accents on 2 & 4 | 78 BPM、搖擺、低音 two；鼓 brush `4.3.6.3.4.3.6.3.` kickSoft `4...............` hatC `....4.......4...` |
| j-r4 | 直拍 Bossa | 不搖擺的直拍，鼓邊敲出兩小節一句的節奏。 | R-J3 bossa: straight eighths, cross-stick timeline, kick 1 / and-of-2 / 3 / and-of-4 | 124 BPM、直拍、低音 bossa；鼓 rim `7..6..6...6..6....6..6...6..6...` hatC `5.3.5.3.5.3.5.3.` kickSoft `6.....4.6.....4.` |
| j-r5 | 三連音跳躍 | 更明顯的一長一短，像走路時輕輕跳。 | shuffle: triplet-swung eighths on the hats, backbeat 2 & 4 | 104 BPM、三連音跳躍、低音 walk；鼓 hatC `6.4.6.4.6.4.6.4.` snareSoft `....7.......7...` kickSoft `6.......6.......` |
| j-r6 | 拉丁響棒 | 響棒敲兩小節一組的節奏，手鼓在後半拍說話。 | R-J4 2-3 son clave on clave, conga tumbao on the and-of-2 and 4 | 112 BPM、直拍、低音 bossa；鼓 clave `....7...7.......7.....7.....7...` conga `......5.....6.6.` hatC `4.2.4.2.4.2.4.2.` kickSoft `......4.......5.` |
| j-r7 | 鼓偶爾重重一下 | 搖擺中，大鼓和小鼓偶爾在反拍重重點一下。 | swing with drummer "bombs" on off-beats (kick / snare punctuation) | 128 BPM、搖擺、低音 walk；鼓 ride `7...6.4.7...6.4.` hatC `....6.......6...` kickSoft `..............6.......5.........` snareSoft `......5.......................6.` |
| j-r8 | 慵懶十六分 | 速度慢，hi-hat 彈著十六分音符，大鼓不在正拍上。 | neo-soul lounge groove: 16th-swung hats, syncopated kick, backbeat 2 & 4 | 84 BPM、十六分彈跳、低音 pedal；鼓 hatC `5.3.5.3.5.3.5.3.` kickSoft `8..4..6...7.....` snareSoft `....8.......8...` |
| j-r9 | 整齊停頓 | 大家在小節開頭一起點一下，中間留空。 | stop-time: ensemble hit on 1 (+ and-of-2), cymbal keeps 2 & 4, bass plays with the kick | 116 BPM、搖擺、低音 kick；鼓 ride `7.......6.......` hatC `....6.......6...` kickSoft `7.....5.........` |

### 主旋律 A（4 小節）

| ID | 名稱 | 卡片說明（聽得到的差異） | 設計依據 | 實際差異（參數） |
|---|---|---|---|---|
| j-m1 | 一問一答的短句 | 兩個短句，中間留空，後一句回答前一句。 | Berklee: short motif repeated; space as part of the phrase | 節奏 `7---5-6-7-------` / `........5-6-7---` / `7---5-6-7-------` / `......5-7-------`；動機 [0,-1,0,2]；小節做法 m-up-s1-cad；終止 half |
| j-m2 | 八分音符一路走 | 八分音符連著走，像在輕聲說話。 | swing eighth-note line, stepwise with chord tones on the beats | 節奏 `7-5-6-5-7-5-6-5-` / `7-5-6-5-8-------` / `7-5-6-5-7-5-6-5-` / `7-5-6-------....`；動機 [0,1,2,1,0,-1,-2,-1]；小節做法 m-arc-s-1-cad；終止 open |
| j-m3 | 晚一拍才進來 | 旋律在第二拍才開始，比較慵懶。 | Berklee: vary where the phrase starts (after the downbeat) | 節奏 `....7-----5-6---` / `7-------........` / `....7-----5-6---` / `7---------------`；動機 [0,2,1]；小節做法 m-rep-s1-cad；終止 half |
| j-m4 | 搶在拍子前面 | 音常常搶在拍子前半拍進來，有切分感。 | jazz anticipation: notes on the and-of-4 tied over the bar line | 節奏 `7-.6-.7-......7-` / `------..5-6-7...` / `7-.6-.7-......7-` / `------..6-7-----`；動機 [0,1,2,3]；小節做法 m-rep-s1-cad；終止 open |
| j-m5 | 長音慢慢吐氣 | 音很少、很長，像慢慢吐一口氣。 | Berklee: long notes as one extreme of rhythmic contrast | 節奏 `7-------6-------` / `7---------------` / `6-------7-------` / `7---------------`；動機 [0,-1]；小節做法 m-down-s1-cad；終止 half |
| j-m6 | 同一個音敲幾下 | 同一個音重複幾下，再往上一跳。 | repeated-note hook + leap, leap recovered by step | 節奏 `7-5-7---....6-7-` / `8-------........` / `7-5-7---....6-7-` / `8---6-----------`；動機 [0,0,0,0,2]；小節做法 m-down-s1-cad；終止 half |
| j-m7 | 一階一階往上 | 同一個小句子，每次高一點。 | diatonic sequence of a 3-note cell (development by sequence) | 節奏 `7-5-8---........` / `7-5-8---........` / `7-5-8---........` / `7-6-7-----------`；動機 [0,1,2]；小節做法 m-s1-s2-cad；終止 open |
| j-m8 | 一路往下嘆氣 | 旋律從高處一路往下，像嘆一口氣。 | descending contour, sequence one step lower | 節奏 `7-5-5-6---------` / `7-5-5-6---------` / `7-5-6-5-7-------` / `7---------------`；動機 [0,-1,-2,-3]；小節做法 m-s-1-down-cad；終止 half；起音 top |
| j-m9 | 從高音落下 | 從高音開始，畫一個弧線慢慢落下來。 | arch contour from a high start (one shape per phrase) | 節奏 `7-------5-6-7---` / `6-5-6-------....` / `7-------5-6-7---` / `6---5-----------`；動機 [0,-2,-1,0]；小節做法 m-arc-down-cad；終止 open；起音 top |

### 第二段旋律 B（4 小節，接在 A 後）

| ID | 名稱 | 卡片說明（聽得到的差異） | 設計依據 | 實際差異（參數） |
|---|---|---|---|---|
| j-d1 | 前半一樣，後半回家 | 開頭和主旋律一樣，後半改成落回主音。 | parallel period (antecedent / consequent) | 發展方法 answer |
| j-d2 | 同一句升高再說 | 把主旋律的前半升高一點再說一次。 | sequence | 發展方法 sequence |
| j-d3 | 繞著目標音 | 先在目標音的上下繞一下，再落在上面。 | bebop enclosure: step above, half step below, target | 發展方法 enclose |
| j-d4 | 晚兩拍回應 | 先空兩拍，再回應主旋律。 | call and response, displaced by two beats | 發展方法 displace |
| j-d5 | 音拉長變慢 | 主旋律的開頭，每個音都拉長一倍。 | rhythmic augmentation | 發展方法 augment |
| j-d6 | 只取開頭幾個音 | 只拿主旋律開頭的幾個音，一次比一次高。 | fragmentation + rising sequence | 發展方法 fragment |
| j-d7 | 方向倒過來 | 主旋律往上的地方改成往下，往下的改成往上。 | melodic inversion | 發展方法 invert |
| j-d8 | 新的中段再接回來 | 先唱一段新的長音，最後接回主旋律的開頭。 | contrast then return (callback) | 發展方法 callback |
| j-d9 | 音變密、跑起來 | 同樣的音，節奏變快一倍，像在即興。 | rhythmic diminution | 發展方法 diminish |

### 整首安排（8 段 × 4 小節）

| ID | 名稱 | 卡片說明（聽得到的差異） | 設計依據 | 實際差異（參數） |
|---|---|---|---|---|
| j-a1 | 和弦先開場 | 和弦先彈，主旋律出現兩次，中段安靜，最後完整回來。 | head – head – soft middle – head; intro by the piano alone | 前奏:-/鼓0/伴2 → 主題:A/鼓1/低/伴2 → 回應:B/鼓2/低/伴2 → 主題:A/鼓2/低/伴2 → 安靜段:C/鼓1/低/伴1 → 主題:A/鼓2/低/伴2/疊 → 回應:B/鼓2/低/伴2/墊/疊 → 尾段:A/鼓2/低/伴2/墊 |
| j-a2 | 低音越走越快 | 前半低音每小節兩個音，後半改成每拍一個音。 | R-J1 / R-J2: two-feel on the first chorus, walking on the second | 前奏:-/鼓1/低/伴1 → 主題:A/鼓1/低/伴2 → 回應:B/鼓2/低/伴2 → 主題:A/鼓2/低/伴2 → 走起來:A/鼓2/低/伴2 → 回應:B/鼓2/低/伴2/疊 → 高處:A8/鼓3/低/伴2 → 尾段:B/鼓2/低/伴2 |
| j-a3 | 鼓和低音先開場 | 先只有鼓和低音，和弦和旋律後來才加入。 | rhythm-section intro; layers enter one by one | 鼓與低音:-/鼓1/低 → 和弦加入:-/鼓2/低/伴2 → 主題:A/鼓2/低/伴2 → 回應:B/鼓2/低/伴2 → 安靜段:C/鼓1/低/伴1 → 主題:A/鼓2/低/伴2/疊 → 回應:B/鼓3/低/伴2/墊 → 尾段:A/鼓2/低/伴2 |
| j-a4 | 中段只剩三樣 | 中段只剩旋律、低音和輕輕的鼓，最後恢復完整伴奏。 | subtractive arrangement (comping drops out), full return | 主題:A/鼓1/低/伴2 → 回應:B/鼓2/低/伴2 → 主題:A/鼓2/低/伴2 → 減少聲部:C/鼓1/低 → 減少聲部:B/鼓1/低 → 全員回來:A/鼓3/低/伴2/墊 → 回應:B/鼓2/低/伴2/墊/疊 → 尾段:A/鼓2/低/伴2 |
| j-a5 | 中段換一組和弦 | 中段換一組和弦，像走到另一個房間，再回來。 | bridge on contrasting harmony (alt progression), then return | 前奏:-/鼓1/低/伴2 → 主題:A/鼓2/低/伴2 → 回應:B/鼓2/低/伴2 → 另一個房間:C/鼓1/低/伴2 → 另一個房間:C/鼓2/低/伴2/墊 → 主題:A/鼓2/低/伴2/疊 → 回應:B/鼓3/低/伴2/墊 → 尾段:A/鼓2/低/伴2 |
| j-a6 | 最後高八度 | 前面平穩，最後一次主旋律高了八度。 | register climax at the last statement | 主題:A/鼓1/低/伴2 → 回應:B/鼓1/低/伴2 → 主題:A/鼓2/低/伴2 → 回應:B/鼓2/低/伴2 → 安靜段:C/鼓1/低/伴1 → 高八度:A8/鼓3/低/伴2/墊 → 回應:B8/鼓2/低/伴2/墊 → 尾段:A/鼓2/低/伴2 |
| j-a7 | 兩個樂器輪流 | 鐵琴和單簧管輪流說旋律，最後一起。 | trading phrases between two front-line instruments | 前奏:-/鼓1/低/伴2 → 鐵琴:A/鼓2/低/伴2 → 單簧管:B/鼓2/低/伴2 → 鐵琴:A/鼓2/低/伴2 → 單簧管:C/鼓1/低/伴1 → 鐵琴:B/鼓2/低/伴2 → 一起:A/鼓3/低/伴2/疊 → 尾段:B/鼓2/低/伴2/疊 |
| j-a8 | 從很小聲開始 | 一開始很小聲、很少樂器，一段一段加上去。 | gradual build (layering + dynamics) | 很小聲:C/鼓0/低/伴1 → 加入和弦:A/鼓0/低/伴2 → 加入鼓:B/鼓1/低/伴2 → 漸強:A/鼓2/低/伴2 → 漸強:B/鼓2/低/伴2/墊 → 最滿:A/鼓3/低/伴2/墊/疊 → 最滿:B/鼓3/低/伴2/墊/疊 → 尾段:A/鼓2/低/伴2/墊 |
| j-a9 | 兩次高峰 | 中間有一次高點，安靜一下，最後再一次更高。 | two climaxes with a dip between (tension and release twice) | 主題:A/鼓1/低/伴2 → 回應:B/鼓2/低/伴2 → 第一個高點:A8/鼓3/低/伴2/墊 → 安靜下來:C/鼓1/低/伴1 → 再起:A/鼓2/低/伴2 → 回應:B/鼓2/低/伴2/墊/疊 → 第二個高點:B8/鼓3/低/伴2/墊/疊 → 尾段:A/鼓2/低/伴2 |

### 結尾（只改第 8 段）

| ID | 名稱 | 卡片說明（聽得到的差異） | 設計依據 | 實際差異（參數） |
|---|---|---|---|---|
| j-e1 | 和弦落定 | 最後一小節，大家一起停在一個溫暖的和弦上。 | final tonic 6/9 chord, held | 類型 resolve |
| j-e2 | 慢慢淡出 | 最後一段照常演奏，音量逐漸降低。 | fade-out | 類型 fade |
| j-e3 | 一起短短停住 | 最後在同一拍短短點一下，乾脆結束。 | ensemble button on beat 1 | 類型 stop |
| j-e4 | 最後一句的回聲 | 最後一小句重複三次，一次比一次小聲。 | echo repeats of the last gesture | 類型 echo |
| j-e5 | 長長的和弦 | 最後兩小節拉成一個長和弦，叮叮鈸慢慢變大。 | long held tonic with a cymbal swell | 類型 long |
| j-e6 | 只留主旋律 | 伴奏先停，旋律自己把最後一句說完。 | unaccompanied melodic close | 類型 solo |
| j-e7 | 開頭的旋律再出現 | 最後輕輕回到一開始的旋律，再停在主和弦。 | opening theme reprise | 類型 reprise |
| j-e8 | 停一下再結束 | 大家突然停一拍半，再一起彈最後的和弦。 | grand pause then final chord | 類型 pause |
| j-e9 | 最後兩小節再說一次 | 最後兩小節再重複一次，第二次停在主和弦。 | tag ending (repeat the last phrase) | 類型 tag |

## 音樂祭（fest）

風格方向：Festival / classic / alternative / pop rock (power chords, backbeat)。主旋律 lite-lead（62–84），第二聲部 lite-spark，長音 l1-ensemble，低音 l1-finger-bass，伴奏 lite-mute。

### 伴奏（和弦＋低音＋伴奏樂器）

| ID | 名稱 | 卡片說明（聽得到的差異） | 設計依據 | 實際差異（參數） |
|---|---|---|---|---|
| f-h1 | 悶音八分音符 | 吉他壓著弦一直彈八分音符，聲音短而緊。 | R-R2 palm-muted power-chord eighths; I–V–vi–IV | 進行 I5 \| V5 \| vi5 \| IV5（對比段 IV5 \| IV5 \| vi5 \| V5）；大調；伴奏 power、節奏 `7.5.6.5.7.5.6.5.`；低音 eighths |
| f-h2 | 破音長長響著 | 破音吉他每小節重重刷一下，讓聲音一直響著。 | R-R2 sustained (unmuted) power chords; vi–IV–I–V | 進行 vi5 \| IV5 \| I5 \| V5（對比段 IV5 \| V5 \| vi5 \| V5）；以關係小調為家；伴奏 power、節奏 `9-------------7-`；低音 kick；音色 lite-drive |
| f-h3 | 悶音後放開 | 前半小節悶音，後半放開讓和弦響。 | R-R2 palm-mute vs open contrast inside one bar; I–IV–vi–V | 進行 I5 \| IV5 \| vi5 \| V5（對比段 vi5 \| IV5 \| vi5 \| V5）；大調；伴奏 power、節奏 `6.5.6.5.9-------`；低音 kick；音色 lite-drive |
| f-h4 | 經典搖滾三和弦 | 用降七級的和弦，聽起來比較老派、粗獷。 | I–♭VII–IV (mixolydian rock cadence) | 進行 I5 \| bVII5 \| IV5 \| I5（對比段 IV5 \| IV5 \| bVII5 \| V5）；大調；伴奏 power、節奏 `9-----7-....7---`；低音 kick；音色 lite-drive |
| f-h5 | 清音分解和弦 | 乾淨的吉他一個音一個音撥，和弦不重刷。 | clean arpeggiated triads (alternative rock), I–iii–IV–V | 進行 Iadd9 \| iii \| IVadd9 \| V（對比段 vi \| IV \| vi \| Vsus4:2 V:2）；大調；伴奏 add9、節奏 `7.5.6.5.7.5.6.5.`、分解；低音 eighths；音色 lite-clean |
| f-h6 | 一直往上爬 | 和弦一直圍著五級打轉，像快要爆發前。 | vi–V–IV–V (pre-chorus build, never resolving to I) | 進行 vi5 \| V5 \| IV5 \| V5（對比段 IV5 \| V5 \| IV5 \| V5）；以關係小調為家；伴奏 power、節奏 `7.5.6.5.7.5.9-.-`；低音 eighths |
| f-h7 | 低音一路往下 | 低音一階一階往下走，和弦跟著換。 | descending bass line I–V/7–vi–IV (slash chords) | 進行 I \| V/3 \| vi \| IV（對比段 ii \| V/3 \| vi \| Vsus4:2 V:2）；大調；伴奏 triad、節奏 `7--5--7-..6-7-..`；低音 kick；音色 lite-clean |
| f-h8 | 懸掛和弦 | 和弦裡少了三音，聽起來空曠、還沒落下。 | sus2/sus4 colours resolving late (alternative rock) | 進行 Isus4:2 I:2 \| Vsus4:2 V:2 \| vi \| IVadd9（對比段 IVadd9 \| IVadd9 \| Vsus4 \| V）；大調；伴奏 triad、節奏 `8-----6-----6---`；低音 eighths；音色 lite-clean |
| f-h9 | 小調的重拍 | 小調和弦，吉他只在重音的地方一起刷。 | minor rock riff harmony i–♭VI–♭VII with ensemble stabs | 進行 vi5 \| IV5 \| V5 \| vi5（對比段 IV5 \| V5 \| IV5 \| V5）；以關係小調為家；伴奏 power、節奏 `9-..7-....9-..7-`；低音 kick；音色 lite-drive |

### 節奏（鼓、速度、律動）

| ID | 名稱 | 卡片說明（聽得到的差異） | 設計依據 | 實際差異（參數） |
|---|---|---|---|---|
| f-r1 | 標準八拍 | 大鼓一三、小鼓二四，hi-hat 走八分音符。 | R-R1 basic rock beat | 120 BPM、直拍；鼓 hatC `7.5.7.5.7.5.7.5.` kick `8.......8.......` snare `....8.......8...` |
| f-r2 | 大鼓每拍都踩 | 大鼓每一拍都踩，適合跟著跳。 | four-on-the-floor festival beat, open hat on the off-beat | 128 BPM、直拍、低音 octave；鼓 kick `8...8...8...8...` hatO `..6...6...6...6.` snare `....8.......8...` hatC `5...............` |
| f-r3 | 半速，重拍在第三拍 | 小鼓只在第三拍，聽起來慢一半、很重。 | R-R1 half-time feel: backbeat on 3 | 140 BPM、直拍、半速感、低音 pedal；鼓 hatC `6.4.6.4.6.4.6.4.` kick `8.....5.........` snare `........9.......` |
| f-r4 | 加倍速度 | 小鼓在每個反拍，速度感加倍。 | R-R1 double-time: snare on every off-beat (punk drive) | 150 BPM、直拍、低音 eighths；鼓 hatC `6...6...6...6...` kick `8.......8.......` snare `..8...8...8...8.` |
| f-r5 | 低音鼓滾動 | 用低音桶鼓代替 hi-hat，聲音很厚。 | tom-groove (floor tom ostinato instead of hats) | 112 BPM、直拍；鼓 tomLow `7.5.6.5.7.5.6.5.` kick `8.....6.8.......` snare `....8.......8...` |
| f-r6 | 十六分 hi-hat | hi-hat 彈十六分音符，感覺更細更急。 | R-R1 16th-note hats at medium tempo | 104 BPM、直拍；鼓 hatC `7454645474546454` kick `8.....6...8.....` snare `....8.......8...` |
| f-r7 | 大鼓和低音一起切分 | 大鼓踩在反拍上，低音每一下都跟著。 | R-R1 kick/bass lock with syncopated kick (and-of-2, and-of-3) | 116 BPM、直拍、低音 kick；鼓 hatC `6.4.6.4.6.4.6.4.` kick `8.....7...7.....` snare `....8.......8...` |
| f-r8 | 彈跳搖滾 | 一長一短的跳躍節奏，像老派搖滾。 | shuffle rock (swung eighths), backbeat 2 & 4 | 132 BPM、三連音跳躍；鼓 hatC `7.5.7.5.7.5.7.5.` kick `8.....6.8.......` snare `....8.......8...` |
| f-r9 | 一起停一下 | 全團在同一拍重重一下，然後空出來。 | stop hits: ensemble accents with space (kick + crash + bass together) | 124 BPM、直拍、低音 kick；鼓 crash `8...............` kick `9.....8.........` snare `......8.........` hatC `........5.5.5.5.` |

### 主旋律 A（4 小節）

| ID | 名稱 | 卡片說明（聽得到的差異） | 設計依據 | 實際差異（參數） |
|---|---|---|---|---|
| f-m1 | 短短的口號 | 短短一句重複兩次，很好記。 | R-P1: short motif repeated (chant-like hook) | 節奏 `7-7-8---........` / `7-7-8---6---....` / `7-7-8---........` / `7-6-7-----------`；動機 [0,0,1]；小節做法 m-rep-m-cad；終止 full |
| f-m2 | 長音高喊 | 音很少、拉很長，像在台上大聲唱。 | long sustained anthem notes over driving accompaniment | 節奏 `8-------7-------` / `8---------------` / `7-------8-------` / `9---------------`；動機 [0,1]；小節做法 m-up-s1-cad；終止 half；音域 +2 |
| f-m3 | 吉他短樂句 | 像吉他手彈的一小段樂句，同一句重複。 | riff-like lead line: same rhythm, repeated on each chord | 節奏 `7.6.7.8---......` / `7.6.7.8---......` / `7.6.7.8---......` / `7.6.7.9---------`；動機 [0,0,1,2]；小節做法 m-m-m-cad；終止 open |
| f-m4 | 慢慢往上衝 | 一句比一句高，最後衝上去。 | rising sequence to a peak (build) | 節奏 `7-6-7---........` / `7-6-7---........` / `7-6-7---7-6-7---` / `9---------------`；動機 [0,-1,0]；小節做法 m-s1-s2-peak；終止 open |
| f-m5 | 晚半拍的切分 | 音常在反拍進來，跟著大鼓的切分。 | syncopated vocal-style line on the off-beats | 節奏 `..7-..6-7---....` / `..7-..6-8---....` / `..7-..6-7---....` / `..7-..6-7-------`；動機 [0,-1,0]；小節做法 m-up-s-1-cad；終止 full |
| f-m6 | 從高處落下 | 從高音直接喊出來，再一路下來。 | descending chorus line from a high start | 節奏 `9---7-6-7---....` / `8---6-5-6---....` / `7---6-5-6-7-....` / `7---------------`；動機 [0,-1,-2,-1]；小節做法 m-s-1-down-cad；終止 full；起音 top |
| f-m7 | 同一個音敲著 | 同一個音一直敲，最後才改變。 | repeated-note verse line, change at the end | 節奏 `7.6.7.6.7---....` / `7.6.7.6.7---....` / `7.6.7.6.7---....` / `8-------7-------`；動機 [0,0,0,0,0]；小節做法 m-m-s1-cad；終止 half |
| f-m8 | 一問一答 | 前兩小節問，後兩小節答。 | question / answer phrase (antecedent / consequent) | 節奏 `7-6-7-8-9-------` / `........7-6-7---` / `7-6-7-8-9-------` / `........7-6-7---`；動機 [0,1,2,3,4]；小節做法 m-down-m-cad；終止 full |
| f-m9 | 一個大跳 | 開頭往上大跳一下，再慢慢走回來。 | R-P1 / Evan Call: leap as the climax, recovered by step | 節奏 `7-9-----7-6-7---` / `6-----------....` / `7-9-----7-6-7---` / `6-7-------------`；動機 [0,4,3,2]；小節做法 m-down-m-cad；終止 half；起音 low |

### 第二段旋律 B（4 小節，接在 A 後）

| ID | 名稱 | 卡片說明（聽得到的差異） | 設計依據 | 實際差異（參數） |
|---|---|---|---|---|
| f-d1 | 前半一樣，後半落地 | 開頭和主旋律一樣，後半改成落回主音。 | parallel period | 發展方法 answer |
| f-d2 | 整句升高 | 主旋律的前半升高一點再唱一次。 | sequence | 發展方法 sequence |
| f-d3 | 吉他重複樂句 | 只拿開頭一小段，像吉他重複彈。 | riff: one cell repeated on every chord | 發展方法 riff |
| f-d4 | 衝到最高 | 一路往上，在最高的音停住。 | climax: highest note of the song | 發展方法 climax |
| f-d5 | 只取開頭幾個音 | 主旋律開頭的幾個音，一次比一次高。 | fragmentation | 發展方法 fragment |
| f-d6 | 一路往下 | 從高處開始，整句一路往下走。 | descending answer | 發展方法 descend |
| f-d7 | 晚兩拍回應 | 先空兩拍，再回應主旋律。 | call and response, displaced | 發展方法 displace |
| f-d8 | 音拉長 | 每個音拉長一倍，聽起來更寬。 | augmentation (half-time melody) | 發展方法 augment |
| f-d9 | 方向倒過來 | 往上的地方改成往下，往下的改成往上。 | inversion | 發展方法 invert |

### 整首安排（8 段 × 4 小節）

| ID | 名稱 | 卡片說明（聽得到的差異） | 設計依據 | 實際差異（參數） |
|---|---|---|---|---|
| f-a1 | 安靜主歌，大聲副歌 | 第一段只有輕輕的鼓，後面全團一起大聲。 | R-R1 quiet verse / loud chorus dynamics | 前奏:-/鼓2/低/伴2 → 安靜段:A/鼓1/低/伴1 → 安靜段:B/鼓1/低/伴1 → 大聲:A/鼓3/低/伴2/墊/疊 → 大聲:B/鼓2/低/伴2/墊/疊 → 中段:C/鼓1/低/伴1/墊 → 大聲:A8/鼓3/低/伴2/墊/疊 → 尾段:B/鼓3/低/伴2/墊 |
| f-a2 | 吉他先彈 | 吉他自己彈一段，鼓和低音才進來。 | guitar intro, band enters on a fill | 吉他:-/鼓0/伴2 → 全團:-/鼓3/低/伴2 → 主題:A/鼓2/低/伴2 → 回應:B/鼓2/低/伴2 → 主題:A/鼓3/低/伴2/墊/疊 → 中段:C/鼓1/低/伴1 → 回應:B/鼓3/低/伴2/墊/疊 → 尾段:A/鼓2/低/伴2/墊 |
| f-a3 | 中段換成半速 | 中段鼓變成半速，重拍在第三拍，再回到原速。 | R-R1 half-time bridge | 前奏:-/鼓2/低/伴2 → 主題:A/鼓2/低/伴2 → 回應:B/鼓2/低/伴2 → 半速:A/鼓2/低/伴2/墊 → 半速:C/鼓2/低/伴1/墊 → 原速:A/鼓3/低/伴2/墊/疊 → 回應:B/鼓3/低/伴2/墊/疊 → 尾段:A/鼓2/低/伴2 |
| f-a4 | 中段只剩低音和鼓 | 中段吉他停下來，只剩低音、鼓和旋律。 | breakdown: guitars drop out, then return | 主題:A/鼓2/低/伴2 → 回應:B/鼓2/低/伴2 → 主題:A/鼓3/低/伴2/墊/疊 → 減少聲部:C/鼓1/低 → 減少聲部:B/鼓2/低 → 全員回來:A/鼓3/低/伴2/墊/疊 → 回應:B/鼓3/低/伴2/墊/疊 → 尾段:A/鼓2/低/伴2 |
| f-a5 | 一層一層疊上去 | 一開始只有鼓，每段多一個樂器。 | additive build (layers enter one per section) | 鼓:-/鼓2 → 加低音:C/鼓2/低 → 加吉他:A/鼓2/低/伴2 → 回應:B/鼓2/低/伴2 → 加和聲:A/鼓3/低/伴2/墊 → 回應:B/鼓2/低/伴2/墊/疊 → 最滿:A8/鼓3/低/伴2/墊/疊 → 尾段:B/鼓3/低/伴2/墊/疊 |
| f-a6 | 最後高八度 | 最後一次主旋律高了八度，全團最大聲。 | final chorus up an octave | 前奏:-/鼓2/低/伴2 → 主題:A/鼓2/低/伴2 → 回應:B/鼓2/低/伴2 → 主題:A/鼓2/低/伴2/墊 → 安靜段:C/鼓1/低/伴1 → 高八度:A8/鼓3/低/伴2/墊/疊 → 高八度:B8/鼓3/低/伴2/墊/疊 → 尾段:A/鼓2/低/伴2/墊 |
| f-a7 | 兩把吉他輪流 | 主奏吉他和電子主奏輪流彈旋律。 | trading lines between two lead voices | 前奏:-/鼓2/低/伴2 → 吉他:A/鼓2/低/伴2 → 電子:B/鼓2/低/伴2 → 吉他:A/鼓2/低/伴2 → 電子:C/鼓1/低/伴1 → 吉他:B/鼓3/低/伴2/墊 → 一起:A/鼓3/低/伴2/墊/疊 → 尾段:B/鼓2/低/伴2/疊 |
| f-a8 | 兩次高峰 | 中間衝一次，安靜下來，最後再衝一次。 | two climaxes with a dip | 主題:A/鼓2/低/伴2 → 回應:B/鼓2/低/伴2 → 第一個高點:A8/鼓3/低/伴2/墊/疊 → 安靜下來:C/鼓1/低/伴1 → 再起:A/鼓2/低/伴2 → 回應:B/鼓2/低/伴2/墊 → 第二個高點:B8/鼓3/低/伴2/墊/疊 → 尾段:A/鼓3/低/伴2/墊/疊 |
| f-a9 | 從頭到尾全力 | 幾乎每段都是全團，只有中段短短減少。 | high-energy arrangement, one short breath in the middle | 前奏:-/鼓3/低/伴2 → 主題:A/鼓2/低/伴2 → 回應:B/鼓2/低/伴2/墊 → 主題:A/鼓3/低/伴2/墊/疊 → 喘口氣:C/鼓1/低/伴1 → 主題:A/鼓3/低/伴2/墊/疊 → 回應:B/鼓3/低/伴2/墊/疊 → 尾段:A8/鼓3/低/伴2/墊/疊 |

### 結尾（只改第 8 段）

| ID | 名稱 | 卡片說明（聽得到的差異） | 設計依據 | 實際差異（參數） |
|---|---|---|---|---|
| f-e1 | 和弦落定 | 最後一小節，全團停在主和弦上。 | final tonic power chord, held | 類型 resolve |
| f-e2 | 慢慢淡出 | 最後一段照常演奏，音量逐漸降低。 | fade-out | 類型 fade |
| f-e3 | 一起短短停住 | 全團在同一拍重重一下，馬上停。 | ensemble cut-off on beat 1 | 類型 stop |
| f-e4 | 最後一句的回聲 | 最後一小句重複三次，一次比一次小聲。 | echo of the last gesture | 類型 echo |
| f-e5 | 長長的和弦 | 最後拉一個很長的和弦，鼓一直滾。 | held final chord over a cymbal / tom roll | 類型 long |
| f-e6 | 只留主旋律 | 伴奏先停，吉他自己把最後一句彈完。 | unaccompanied lead close | 類型 solo |
| f-e7 | 開頭的旋律再出現 | 最後回到一開始的旋律，再停在主和弦。 | opening theme reprise | 類型 reprise |
| f-e8 | 停一下再結束 | 全團突然停一拍半，再一起重重一下。 | grand pause then final hit | 類型 pause |
| f-e9 | 鼓滾一陣再結束 | 桶鼓一路滾下來，最後一起重重收尾。 | rock ending: tom roll into the last hit | 類型 tag |

## 異世界（isekai）

風格方向：Bright anime-pop instrumental (piano, strings, bells)。主旋律 l1-soft-lead（67–88），第二聲部 lite-bell，長音 l1-ensemble，低音 l1-finger-bass，伴奏 l1-bright-piano。

### 伴奏（和弦＋低音＋伴奏樂器）

| ID | 名稱 | 卡片說明（聽得到的差異） | 設計依據 | 實際差異（參數） |
|---|---|---|---|---|
| i-h1 | 王道進行 | 動畫歌常見的和弦順序，有點酸又往上走。 | IV–V–iii–vi "royal road" progression, piano eighths | 進行 IVmaj7 \| V \| iii7 \| vi（對比段 ii7 \| iii7 \| IVmaj7 \| Vsus4:2 V:2）；以關係小調為家；伴奏 add9、節奏 `7.5.6.5.7.5.6.5.`；低音 pop |
| i-h2 | 明亮的四和弦 | 從小調開始，一路走到明亮的主和弦。 | vi–IV–V–I (minor start, major arrival) | 進行 vi \| IV \| V \| I（對比段 IV \| V \| iii \| vi）；大調；伴奏 triad、節奏 `7--5--6-7--5--6-`；低音 pop |
| i-h3 | 低音慢慢往下 | 低音一階一階往下走，像故事慢慢展開。 | descending bass in the style of the canon pattern (I–V/7–vi–iii/5–IV–I/3–IV–V) | 進行 I V/3 \| vi iii/5 \| IV I/3 \| IV V（對比段 IV V \| iii vi \| ii V/3 \| I V）；大調；伴奏 triad、節奏 `7-5-6-5-7-5-6-5-`、分解；低音 pedal |
| i-h4 | 快要起飛 | 和弦一直沒回家，有往前衝的感覺。 | vi–V–IV–V (no tonic: forward motion) | 進行 vi \| V \| IV \| V（對比段 IV \| V \| IV \| V）；以關係小調為家；伴奏 add9、節奏 `7.5.6.5.7.5.9-.-`；低音 eighths |
| i-h5 | 一個意外的和弦 | 第二個和弦突然變亮，帶出一點驚喜。 | secondary dominant III7 → vi (harmonic-minor G♯ in C) | 進行 I \| III7 \| vi \| IV Vsus4（對比段 IV \| V \| iii7 \| vi）；大調；伴奏 triad、節奏 `8-----6-----6-..`；低音 pop |
| i-h6 | 豎琴分解和弦 | 和弦一個音一個音往上撥，像豎琴。 | ii–V–I–vi with harp arpeggios | 進行 ii7 \| V7 \| Imaj7 \| vi7（對比段 IVmaj7 \| iii7 \| ii7 \| Vsus4）；大調；伴奏 spread、節奏 `7454645474546454`、分解；低音 pedal；音色 l1-harp |
| i-h7 | 冒險的大和弦 | 借來的兩個大和弦，聽起來像在出發。 | I–♭VI–♭VII–I (borrowed "heroic" cadence) | 進行 I \| bVI \| bVII \| I（對比段 IV \| bVI \| bVII \| V）；大調；伴奏 triad、節奏 `9-------7---7---`；低音 eighths |
| i-h8 | 每小節換兩次 | 和弦換得比較快，每小節兩個。 | two chords per bar, bright pop motion (I–V–vi–iii–IV–I–ii–V) | 進行 I V \| vi iii \| IV I \| ii V（對比段 IV V \| iii vi \| IV V \| I V）；大調；伴奏 add9、節奏 `7.5.6---7.5.6---`；低音 pop |
| i-h9 | 長長的弦樂 | 和弦長長地鋪著，像遠方的風景。 | R-A1 bed first: sustained strings, IV–V–I–vi | 進行 IVmaj7 \| V \| Iadd9 \| vi7（對比段 ii7 \| IVmaj7 \| ii7 \| Vsus4）；大調；伴奏 spread、節奏 `7---------------`；低音 pedal；音色 l1-ensemble |

### 節奏（鼓、速度、律動）

| ID | 名稱 | 卡片說明（聽得到的差異） | 設計依據 | 實際差異（參數） |
|---|---|---|---|---|
| i-r1 | 輕快八拍 | 輕快的八拍鼓，hi-hat 走八分音符。 | anime-pop 8-beat | 140 BPM、直拍；鼓 hatC `6.4.6.4.6.4.6.4.` kick `7.....5.7.......` snare `....7.......7...` |
| i-r2 | 十六分快走 | hi-hat 十六分音符，速度快、很有精神。 | 16-beat pop | 150 BPM、直拍；鼓 hatC `6343534363435343` kick `7.....6...7.....` snare `....7.......7...` |
| i-r3 | 只有拍手和沙鈴 | 沒有大鼓小鼓，只有沙鈴和拍手，很輕。 | light percussion bed (shaker + clap) | 120 BPM、直拍；鼓 shaker `5.3.5.3.5.3.5.3.` clap `....6.......6...` kickSoft `5...............` |
| i-r4 | 大鼓每拍都踩 | 大鼓每一拍都踩，像在奔跑。 | four-on-the-floor with off-beat open hats | 132 BPM、直拍、低音 octave；鼓 kick `8...8...8...8...` hatO `..5...5...5...5.` clap `....7.......7...` |
| i-r5 | 半速大鼓 | 小鼓只在第三拍，聽起來寬闊。 | half-time cinematic beat | 150 BPM、直拍、半速感、低音 pedal；鼓 hatC `5.3.5.3.5.3.5.3.` kick `8.......6.......` snare `........8.......` |
| i-r6 | 進行曲小鼓 | 小鼓連續敲著，像隊伍出發。 | march snare (16th rolls on 4) | 116 BPM、直拍；鼓 snareSoft `7.4.4.4.7.4.6.66` kickSoft `7.......7.......` hatC `................` |
| i-r7 | 彈跳的節奏 | 一長一短跳著走，比較可愛。 | bouncy shuffle pop (swung eighths) | 118 BPM、三連音跳躍；鼓 hatC `6.4.6.4.6.4.6.4.` kick `7.......7.....5.` snare `....7.......7...` |
| i-r8 | 桶鼓戰鼓 | 低沉的桶鼓連續敲著，像遠方的鼓聲。 | taiko-like tom ostinato (original pattern) | 128 BPM、直拍；鼓 tomLow `8..5..7.8..5..7.` taiko `8...............` clap `....6.......6...` |
| i-r9 | 先停住再衝 | 鼓先在重音停住，後半小節再衝出去。 | stop-and-go hits with kick/bass lock | 136 BPM、直拍、低音 kick；鼓 crash `7...............` kick `8.....7.....7...` snare `......7.....7...` hatC `........5.5.5.5.` |

### 主旋律 A（4 小節）

| ID | 名稱 | 卡片說明（聽得到的差異） | 設計依據 | 實際差異（參數） |
|---|---|---|---|---|
| i-m1 | 好記的短句 | 一個短短的句子，說兩次就記得。 | R-P1 short memorable motif, repeated | 節奏 `7-6-8---7-------` / `7-6-8---9-------` / `7-6-8---7-------` / `6-7-8-----------`；動機 [0,-1,1]；小節做法 m-up-m-cad；終止 full |
| i-m2 | 大跳之後慢慢下來 | 開頭往上大跳，再一步一步走回來。 | R-A2 leap then stepwise recovery | 節奏 `7---9-------7-6-` / `7-------........` / `7---9-------7-6-` / `7---6-----------`；動機 [0,5,4,3]；小節做法 m-down-m-cad；終止 half；起音 low |
| i-m3 | 一階一階上升 | 每一句都比前一句高一點。 | rising sequence (rise) | 節奏 `7-6-7-8---......` / `7-6-7-8---......` / `7-6-7-8---......` / `9---------------`；動機 [0,-1,0,1]；小節做法 m-s1-s2-peak；終止 open |
| i-m4 | 弧線 | 先往上走到最高，再慢慢下來。 | arch contour (rise and fall) | 節奏 `7-6-7-8-9-------` / `8-7-6-----......` / `7-6-7-8-9-------` / `8-7-7-----------`；動機 [0,1,2,3,4]；小節做法 m-down-up-cad；終止 full |
| i-m5 | 長音慢慢唱 | 音很少、拉得很長，很遼闊。 | R-A3 simplicity: long notes over a moving bed | 節奏 `7-------6-------` / `8---------------` / `7-------6-------` / `7---------------`；動機 [0,1]；小節做法 m-up-s-1-cad；終止 half |
| i-m6 | 跳著走 | 短音跳著走，像小步快跑。 | dotted / skipping rhythm, light and short notes | 節奏 `7--6.7--6.8-----` / `7--6.7--6.7-----` / `7--6.7--6.8-----` / `9---------------`；動機 [0,-1,0,-1,2]；小節做法 m-s-1-m-cad；終止 full |
| i-m7 | 一問一答 | 前兩小節問，後兩小節回答。 | question / answer (antecedent / consequent) | 節奏 `7-6-7---8-------` / `........7-6-7---` / `7-6-7---8-------` / `........7-6-7---`；動機 [0,-1,0,2]；小節做法 m-down-m-cad；終止 full |
| i-m8 | 晚一拍進來 | 每一句都晚一拍進來，有點俏皮。 | phrases begin after the downbeat | 節奏 `....7-6-8-------` / `....7-6-7-------` / `....7-6-8-------` / `....7-6-7-------`；動機 [0,-1,1]；小節做法 m-s-1-s1-cad；終止 half |
| i-m9 | 從高處灑下 | 從高音開始，一路往下灑落。 | descending line from a high start | 節奏 `9-7-6-7-8-------` / `7-6-5-6-7-------` / `7-6-5-6-7-6-....` / `7---------------`；動機 [0,-1,-2,-1,0]；小節做法 m-s-1-down-cad；終止 full；起音 top |

### 第二段旋律 B（4 小節，接在 A 後）

| ID | 名稱 | 卡片說明（聽得到的差異） | 設計依據 | 實際差異（參數） |
|---|---|---|---|---|
| i-d1 | 前半一樣，後半回家 | 開頭和主旋律一樣，後半改成落回主音。 | parallel period | 發展方法 answer |
| i-d2 | 衝到最高 | 一路往上，停在整首最高的音。 | R-A2 climax with the big leap | 發展方法 climax |
| i-d3 | 整句升高 | 主旋律的前半升高一點再說一次。 | sequence | 發展方法 sequence |
| i-d4 | 一路往下 | 從高處開始，整句一路往下走。 | descending answer (fall after rise) | 發展方法 descend |
| i-d5 | 只取開頭幾個音 | 主旋律開頭的幾個音，一次比一次高。 | fragmentation | 發展方法 fragment |
| i-d6 | 新的中段再接回來 | 先唱一段新的長音，最後接回主旋律開頭。 | contrast then callback | 發展方法 callback |
| i-d7 | 音拉長 | 每個音拉長一倍，聽起來更遼闊。 | augmentation | 發展方法 augment |
| i-d8 | 晚兩拍回應 | 先空兩拍，再回應主旋律。 | call and response, displaced | 發展方法 displace |
| i-d9 | 方向倒過來 | 往上的地方改成往下，往下的改成往上。 | inversion | 發展方法 invert |

### 整首安排（8 段 × 4 小節）

| ID | 名稱 | 卡片說明（聽得到的差異） | 設計依據 | 實際差異（參數） |
|---|---|---|---|---|
| i-a1 | 和弦開場 | 和弦先彈，旋律出現兩次，中段安靜，最後全部一起。 | R-A1 bed first, melody last; standard form | 前奏:-/鼓0/伴2 → 主題:A/鼓1/低/伴2 → 回應:B/鼓2/低/伴2 → 主題:A/鼓2/低/伴2/墊/疊 → 安靜段:C/鼓1/低/伴1/墊 → 主題:A/鼓2/低/伴2/墊/疊 → 回應:B/鼓3/低/伴2/墊/疊 → 尾段:A/鼓2/低/伴2/墊 |
| i-a2 | 鐵琴跟著唱 | 後半段鐵琴在高八度跟著旋律。 | R-A2 instrumentation arc: a second colour joins later | 主題:A/鼓1/低/伴2 → 回應:B/鼓2/低/伴2 → 主題:A/鼓2/低/伴2 → 安靜段:C/鼓1/低/伴1/墊 → 鐵琴加入:A/鼓2/低/伴2/墊/疊 → 鐵琴加入:B/鼓2/低/伴2/墊/疊 → 最滿:A8/鼓3/低/伴2/墊/疊 → 尾段:B/鼓2/低/伴2/墊/疊 |
| i-a3 | 中段換一組和弦 | 中段換一組和弦，像進到另一個地方。 | bridge on alternate harmony | 前奏:-/鼓1/低/伴2/墊 → 主題:A/鼓2/低/伴2 → 回應:B/鼓2/低/伴2 → 另一個地方:C/鼓1/低/伴2/墊 → 另一個地方:C/鼓2/低/伴2/墊/疊 → 主題:A/鼓2/低/伴2/墊/疊 → 回應:B/鼓3/低/伴2/墊/疊 → 尾段:A/鼓2/低/伴2/墊 |
| i-a4 | 中段只剩弦樂 | 中段鼓和和弦停下，只剩弦樂和旋律。 | R-A1 layers removed in the middle, full return | 主題:A/鼓2/低/伴2 → 回應:B/鼓2/低/伴2 → 主題:A/鼓3/低/伴2/墊/疊 → 減少聲部:C/鼓0/墊 → 減少聲部:B/鼓0/低/墊 → 全員回來:A/鼓3/低/伴2/墊/疊 → 回應:B/鼓2/低/伴2/墊/疊 → 尾段:A/鼓2/低/伴2/墊 |
| i-a5 | 從很安靜開始 | 一開始只有和弦和旋律，一段一段加上去。 | gradual build | 很安靜:C/鼓0/伴1 → 加入低音:A/鼓0/低/伴2 → 加入鼓:B/鼓1/低/伴2 → 漸強:A/鼓2/低/伴2/墊 → 漸強:B/鼓2/低/伴2/墊/疊 → 最滿:A8/鼓3/低/伴2/墊/疊 → 最滿:B/鼓3/低/伴2/墊/疊 → 尾段:A/鼓2/低/伴2/墊 |
| i-a6 | 最後高八度 | 最後一次主旋律高了八度。 | final statement up an octave | 前奏:-/鼓1/低/伴2/墊 → 主題:A/鼓2/低/伴2 → 回應:B/鼓2/低/伴2 → 主題:A/鼓2/低/伴2/墊 → 安靜段:C/鼓1/低/伴1/墊 → 高八度:A8/鼓3/低/伴2/墊/疊 → 高八度:B8/鼓3/低/伴2/墊/疊 → 尾段:A/鼓2/低/伴2/墊 |
| i-a7 | 兩個聲音輪流 | 主旋律和鐵琴輪流說，最後一起。 | question / answer between two voices | 前奏:-/鼓1/低/伴2 → 主奏:A/鼓2/低/伴2 → 鐵琴:B/鼓2/低/伴2 → 主奏:A/鼓2/低/伴2/墊 → 鐵琴:C/鼓1/低/伴1/墊 → 主奏:B/鼓2/低/伴2/墊 → 一起:A/鼓3/低/伴2/墊/疊 → 尾段:B/鼓2/低/伴2/墊/疊 |
| i-a8 | 兩次高峰 | 中間有一次高點，安靜一下，最後再更高。 | two climaxes with a dip | 主題:A/鼓1/低/伴2 → 回應:B/鼓2/低/伴2 → 第一個高點:A8/鼓3/低/伴2/墊/疊 → 安靜下來:C/鼓0/低/伴1/墊 → 再起:A/鼓2/低/伴2 → 回應:B/鼓2/低/伴2/墊 → 第二個高點:B8/鼓3/低/伴2/墊/疊 → 尾段:A/鼓2/低/伴2/墊 |
| i-a9 | 中段變半速 | 中段鼓變成半速，聽起來更寬，再回到原速。 | half-time middle section | 前奏:-/鼓2/低/伴2 → 主題:A/鼓2/低/伴2 → 回應:B/鼓2/低/伴2 → 半速:C/鼓2/低/伴1/墊 → 半速:A/鼓2/低/伴2/墊/疊 → 原速:A/鼓3/低/伴2/墊/疊 → 回應:B/鼓3/低/伴2/墊/疊 → 尾段:A/鼓2/低/伴2/墊 |

### 結尾（只改第 8 段）

| ID | 名稱 | 卡片說明（聽得到的差異） | 設計依據 | 實際差異（參數） |
|---|---|---|---|---|
| i-e1 | 和弦落定 | 最後一小節，大家一起停在明亮的主和弦。 | final tonic add9 chord, held | 類型 resolve |
| i-e2 | 慢慢淡出 | 最後一段照常演奏，音量逐漸降低。 | fade-out | 類型 fade |
| i-e3 | 一起短短停住 | 大家在同一拍點一下，乾脆結束。 | ensemble button | 類型 stop |
| i-e4 | 最後一句的回聲 | 最後一小句重複三次，一次比一次小聲。 | echo of the last gesture | 類型 echo |
| i-e5 | 長長的和弦 | 最後拉一個很長的和弦，弦樂慢慢散開。 | long held tonic | 類型 long |
| i-e6 | 只留主旋律 | 伴奏先停，旋律自己把最後一句唱完。 | unaccompanied melodic close | 類型 solo |
| i-e7 | 開頭的旋律再出現 | 最後回到一開始的旋律，再停在主和弦。 | opening theme reprise | 類型 reprise |
| i-e8 | 停一下再結束 | 大家突然停一拍半，再一起彈最後的和弦。 | grand pause then final chord | 類型 pause |
| i-e9 | 最後兩小節再說一次 | 最後兩小節再重複一次，第二次停在主和弦。 | tag ending | 類型 tag |

## 海岸公路（citypop，不出現在新作品與實驗室；舊作品仍可開啟）

風格方向：City pop (maj7 colours, 16-beat, interlocking guitar / EP)。主旋律 l1-soft-lead（65–86），第二聲部 l1-brass，長音 velvet，低音 l1-finger-bass，伴奏 l1-tine-ep。

### 伴奏（和弦＋低音＋伴奏樂器）

| ID | 名稱 | 卡片說明（聽得到的差異） | 設計依據 | 實際差異（參數） |
|---|---|---|---|---|
| c-h1 | 七和弦往下走 | 大七和弦一階一階往下，很都會。 | R-C2 IVmaj7–iii7–ii7–Imaj7 (maj7 colours) | 進行 IVmaj7 \| iii7 \| ii7 \| Imaj7（對比段 ii7 \| iii7 \| IVmaj7 \| V7sus4）；大調；伴奏 rootless、節奏 `7-..6-..7-..6-..`；低音 synco |
| c-h2 | 只是一直晃 | 兩個和弦來回晃，空間很多。 | two-chord vamp IVmaj7–iii7 | 進行 IVmaj7 \| iii7 \| IVmaj7 \| iii7（對比段 ii7 \| V7sus4 \| ii7 \| V7sus4）；大調；伴奏 rootless、節奏 `..6-..6-..6-..6-`；低音 octave |
| c-h3 | 小調的夜晚 | 小調的七和弦，比較安靜。 | minor ii–V–i toward vi (♯9 / harmonic-minor colour) | 進行 vi9 \| ii7 \| III7#9 \| vi9（對比段 IVmaj7 \| V7 \| iii7 \| VI7）；以關係小調為家；伴奏 rootless、節奏 `7---..6-....6---`；低音 synco |
| c-h4 | 轉一圈 | 經典的一級到六級再回來。 | Imaj7–vi7–ii7–V7 | 進行 Imaj7 \| vi7 \| ii7 \| V7（對比段 IVmaj7 \| V7 \| iii7 \| VI7）；大調；伴奏 rootless、節奏 `7-..6.6-..6.7-..`；低音 pop |
| c-h5 | 吉他切音 | 吉他一直切短短的和弦，和鍵盤互相交錯。 | R-C2 interlocking 16th guitar chops | 進行 IVmaj7 \| V7sus4 \| iii7 \| vi7（對比段 ii7 \| V7sus4 \| IVmaj7 \| V7）；大調；伴奏 triad、節奏 `..6...6...6...6.`；低音 synco；音色 lite-clean |
| c-h6 | 借來的暗色 | 明亮中借一個偏暗的和弦。 | borrowed iv in a maj7 setting | 進行 Imaj7 \| IVmaj7 \| iv7 \| iii7 VI7（對比段 ii7 \| V7 \| Imaj7 \| VI7）；大調；伴奏 rootless、節奏 `7---..6-7---..6-`；低音 pop |
| c-h7 | 半音滑下 | 和弦半音半音地滑下來。 | chromatic ii–♭II substitution | 進行 ii7 \| bII7 \| Imaj7 \| vi7（對比段 IVmaj7 \| iv7 \| iii7 \| biii7）；大調；伴奏 rootless、節奏 `7-..7-..6---6---`；低音 synco |
| c-h8 | 銅管短促 | 和弦短短一下，像銅管點一下。 | brass-like stabs on the and-of-2 | 進行 IVmaj7 \| V7 \| iii7 \| vi7（對比段 ii7 \| iii7 \| IVmaj7 \| V7sus4）；大調；伴奏 triad、節奏 `......7.......6.`；低音 octave；音色 l1-brass |
| c-h9 | 長長鋪著 | 電鋼琴長長地鋪著，很放鬆。 | sustained EP bed | 進行 Imaj7 \| IVmaj7 \| Imaj7 \| IVmaj7（對比段 ii7 \| iii7 \| IVmaj7 \| V7sus4）；大調；伴奏 rootless、節奏 `7---------------`；低音 pop |

### 節奏（鼓、速度、律動）

| ID | 名稱 | 卡片說明（聽得到的差異） | 設計依據 | 實際差異（參數） |
|---|---|---|---|---|
| c-r1 | 十六拍 | hi-hat 十六分音符，很緊。 | R-C1 16-beat | 104 BPM、直拍；鼓 hatC `6343534363435343` kick `7.....6...7.....` snare `....7.......7...` |
| c-r2 | 八拍 | 簡單的八拍，比較穩。 | R-C1 8-beat | 112 BPM、直拍；鼓 hatC `6.4.6.4.6.4.6.4.` kick `7.......7.......` snare `....7.......7...` |
| c-r3 | 大鼓每拍 | 大鼓每拍都踩，像跳舞。 | four-on-the-floor disco | 116 BPM、直拍、低音 octave；鼓 kick `7...7...7...7...` hatO `..5...5...5...5.` clap `....7.......7...` |
| c-r4 | 輕輕的十六分搖擺 | 十六分音符有一點點搖擺。 | 16th swing | 96 BPM、十六分彈跳；鼓 hatC `6343534363435343` kick `7..5..6...7.....` snare `....7.......7...` |
| c-r5 | 鼓邊輕敲 | 用鼓邊代替小鼓，很輕。 | cross-stick groove | 100 BPM、直拍；鼓 hatC `5.3.5.3.5.3.5.3.` kickSoft `7.....6.7.......` rim `....7.......7...` |
| c-r6 | 手鼓加入 | 加上手鼓和沙鈴，更有夏天感。 | percussion layer (conga, shaker) | 108 BPM、直拍；鼓 shaker `5353535353535353` conga `......5.....6.6.` kick `7.......7.......` snare `....7.......7...` |
| c-r7 | 大鼓和低音一起 | 大鼓切分，低音每下都跟著。 | kick / bass lock | 110 BPM、直拍、低音 kick；鼓 hatC `6.4.6.4.6.4.6.4.` kick `7.....6...6.....` snare `....7.......7...` |
| c-r8 | 半速 | 小鼓在第三拍，很悠閒。 | half-time | 128 BPM、直拍、半速感、低音 pedal；鼓 hatC `5.3.5.3.5.3.5.3.` kick `7.......5.......` snare `........7.......` |
| c-r9 | 整齊停頓 | 大家在重音一起停一下。 | stop hits | 108 BPM、直拍、低音 kick；鼓 crash `7...............` kick `8.....7.........` snare `......7.........` hatC `........5.5.5.5.` |

### 主旋律 A（4 小節）

| ID | 名稱 | 卡片說明（聽得到的差異） | 設計依據 | 實際差異（參數） |
|---|---|---|---|---|
| c-m1 | 短句重複 | 短短一句重複兩次。 | short motif repeated | 節奏 `7-6-8---........` / `7-6-8---6---....` / `7-6-8---........` / `7-6-7-----------`；動機 [0,-1,1]；小節做法 m-rep-m-cad；終止 full |
| c-m2 | 切分 | 音常在反拍進來。 | syncopated line | 節奏 `..7-..6-7---....` / `..7-..6-8---....` / `..7-..6-7---....` / `..7-..6-7-------`；動機 [0,-1,0]；小節做法 m-up-s-1-cad；終止 full |
| c-m3 | 長音 | 音很少、很長。 | long notes | 節奏 `7-------6-------` / `7---------------` / `6-------7-------` / `7---------------`；動機 [0,-1]；小節做法 m-down-s1-cad；終止 half |
| c-m4 | 往上走 | 一句比一句高。 | rising sequence | 節奏 `7-6-7---........` / `7-6-7---........` / `7-6-7---7-6-7---` / `8---------------`；動機 [0,-1,0]；小節做法 m-s1-s2-peak；終止 open |
| c-m5 | 一問一答 | 前兩小節問，後兩小節答。 | question / answer | 節奏 `7-6-7-8-9-------` / `........7-6-7---` / `7-6-7-8-9-------` / `........7-6-7---`；動機 [0,1,2,3,4]；小節做法 m-down-m-cad；終止 full |
| c-m6 | 從高處落下 | 從高音開始往下。 | descending | 節奏 `8---7-6-7---....` / `7---6-5-6---....` / `7---6-5-6-7-....` / `7---------------`；動機 [0,-1,-2,-1]；小節做法 m-s-1-down-cad；終止 full；起音 top |
| c-m7 | 晚一拍 | 每一句晚一拍進來。 | late entry | 節奏 `....7-6-8-------` / `....7-6-7-------` / `....7-6-8-------` / `....7-6-7-------`；動機 [0,-1,1]；小節做法 m-s-1-s1-cad；終止 half |
| c-m8 | 同一個音 | 同一個音敲幾下再變。 | repeated notes | 節奏 `7.6.7.6.7---....` / `7.6.7.6.7---....` / `7.6.7.6.7---....` / `8-------7-------`；動機 [0,0,0,0,0]；小節做法 m-m-s1-cad；終止 half |
| c-m9 | 弧線 | 往上再往下。 | arch contour | 節奏 `7-6-7-8-9-------` / `8-7-6-----......` / `7-6-7-8-9-------` / `8-7-7-----------`；動機 [0,1,2,3,4]；小節做法 m-down-up-cad；終止 full |

### 第二段旋律 B（4 小節，接在 A 後）

| ID | 名稱 | 卡片說明（聽得到的差異） | 設計依據 | 實際差異（參數） |
|---|---|---|---|---|
| c-d1 | 後半回家 | 開頭一樣，後半落回主音。 | parallel period | 發展方法 answer |
| c-d2 | 升高 | 前半升高再說一次。 | sequence | 發展方法 sequence |
| c-d3 | 繞著目標音 | 在目標音上下繞一下。 | enclosure | 發展方法 enclose |
| c-d4 | 晚兩拍 | 空兩拍再回應。 | displacement | 發展方法 displace |
| c-d5 | 拉長 | 每個音拉長一倍。 | augmentation | 發展方法 augment |
| c-d6 | 開頭幾個音 | 只用開頭幾個音。 | fragmentation | 發展方法 fragment |
| c-d7 | 反向 | 方向倒過來。 | inversion | 發展方法 invert |
| c-d8 | 新中段 | 新的長音再接回來。 | callback | 發展方法 callback |
| c-d9 | 往下 | 整句往下走。 | descent | 發展方法 descend |

### 整首安排（8 段 × 4 小節）

| ID | 名稱 | 卡片說明（聽得到的差異） | 設計依據 | 實際差異（參數） |
|---|---|---|---|---|
| c-a1 | 標準 | 前奏、主題兩次、中段安靜、最後完整。 | standard | 前奏:-/鼓2/低/伴2 → 主題:A/鼓2/低/伴2 → 回應:B/鼓2/低/伴2 → 主題:A/鼓2/低/伴2/墊/疊 → 安靜段:C/鼓1/低/伴1/墊 → 主題:A/鼓3/低/伴2/墊/疊 → 回應:B/鼓2/低/伴2/墊/疊 → 尾段:A/鼓2/低/伴2 |
| c-a2 | 鼓和低音先 | 先鼓和低音，再加上其他。 | rhythm intro | 鼓與低音:-/鼓2/低 → 加鍵盤:-/鼓2/低/伴2 → 主題:A/鼓2/低/伴2 → 回應:B/鼓2/低/伴2 → 安靜段:C/鼓1/低/伴1 → 主題:A/鼓3/低/伴2/墊/疊 → 回應:B/鼓2/低/伴2/墊/疊 → 尾段:A/鼓2/低/伴2 |
| c-a3 | 中段減少 | 中段只剩低音和鼓。 | breakdown | 主題:A/鼓2/低/伴2 → 回應:B/鼓2/低/伴2 → 主題:A/鼓3/低/伴2/墊/疊 → 減少:C/鼓1/低 → 減少:B/鼓1/低 → 回來:A/鼓3/低/伴2/墊/疊 → 回應:B/鼓2/低/伴2/墊/疊 → 尾段:A/鼓2/低/伴2 |
| c-a4 | 換和弦 | 中段換一組和弦。 | bridge | 前奏:-/鼓1/低/伴2 → 主題:A/鼓2/低/伴2 → 回應:B/鼓2/低/伴2 → 另一段:C/鼓1/低/伴2/墊 → 另一段:C/鼓2/低/伴2/墊 → 主題:A/鼓2/低/伴2/墊/疊 → 回應:B/鼓3/低/伴2/墊/疊 → 尾段:A/鼓2/低/伴2 |
| c-a5 | 高八度 | 最後高八度。 | octave climax | 主題:A/鼓2/低/伴2 → 回應:B/鼓2/低/伴2 → 主題:A/鼓2/低/伴2 → 回應:B/鼓2/低/伴2 → 安靜段:C/鼓1/低/伴1 → 高八度:A8/鼓3/低/伴2/墊/疊 → 回應:B8/鼓2/低/伴2/墊 → 尾段:A/鼓2/低/伴2 |
| c-a6 | 輪流 | 主奏和銅管輪流。 | trading | 前奏:-/鼓2/低/伴2 → 主奏:A/鼓2/低/伴2 → 銅管:B/鼓2/低/伴2 → 主奏:A/鼓2/低/伴2 → 銅管:C/鼓1/低/伴1 → 主奏:B/鼓2/低/伴2 → 一起:A/鼓3/低/伴2/墊/疊 → 尾段:B/鼓2/低/伴2/疊 |
| c-a7 | 漸強 | 從很小聲開始。 | build | 小聲:C/鼓0/低/伴1 → 加入:A/鼓1/低/伴2 → 加入:B/鼓2/低/伴2 → 漸強:A/鼓2/低/伴2/墊 → 漸強:B/鼓2/低/伴2/墊/疊 → 最滿:A8/鼓3/低/伴2/墊/疊 → 最滿:B/鼓3/低/伴2/墊/疊 → 尾段:A/鼓2/低/伴2/墊 |
| c-a8 | 兩次高峰 | 中間一次高點，最後再一次。 | two peaks | 主題:A/鼓2/低/伴2 → 回應:B/鼓2/低/伴2 → 高點:A8/鼓3/低/伴2/墊/疊 → 安靜:C/鼓1/低/伴1 → 再起:A/鼓2/低/伴2 → 回應:B/鼓2/低/伴2/墊 → 高點:B8/鼓3/低/伴2/墊/疊 → 尾段:A/鼓2/低/伴2 |
| c-a9 | 中段半速 | 中段鼓變半速。 | half-time middle | 前奏:-/鼓2/低/伴2 → 主題:A/鼓2/低/伴2 → 回應:B/鼓2/低/伴2 → 半速:C/鼓2/低/伴1/墊 → 半速:A/鼓2/低/伴2/墊 → 原速:A/鼓3/低/伴2/墊/疊 → 回應:B/鼓2/低/伴2/墊/疊 → 尾段:A/鼓2/低/伴2 |

### 結尾（只改第 8 段）

| ID | 名稱 | 卡片說明（聽得到的差異） | 設計依據 | 實際差異（參數） |
|---|---|---|---|---|
| c-e1 | 和弦落定 | 停在主和弦。 | resolve | 類型 resolve |
| c-e2 | 淡出 | 音量逐漸降低。 | fade | 類型 fade |
| c-e3 | 一起停 | 同一拍短短停住。 | stop | 類型 stop |
| c-e4 | 回聲 | 最後一句重複變小聲。 | echo | 類型 echo |
| c-e5 | 長和弦 | 拉一個長和弦。 | long | 類型 long |
| c-e6 | 只留旋律 | 伴奏先停。 | solo | 類型 solo |
| c-e7 | 回到開頭 | 開頭旋律再出現。 | reprise | 類型 reprise |
| c-e8 | 停一下 | 停一拍半再結束。 | pause | 類型 pause |
| c-e9 | 再說一次 | 最後兩小節重複。 | tag | 類型 tag |

共 216 個素材（公開 162 個）。
