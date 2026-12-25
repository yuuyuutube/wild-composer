# 音樂互動引擎

`src/model/` 是純函式：同樣的輸入得到同樣的結果，輸入不會被改，隨機都來自種子。介面和劇情版只需要認識 `session.ts` 的 `Session`；想單獨用某一塊時再看其他檔案。

執行：

```
node_modules/.bin/tsc --noEmit
node_modules/.bin/vitest run tests/engine
node ../kit/scripts/node.mjs scripts/story-demo.ts
```

## 一個回答怎麼產生

1. **聽**：`listen` 把旋律切成句子（依休止、長音、輪廓、重複），記下理由與把握度，找出重複的動機、留白、重音與角色。你修正過的句子和動機永遠優先。
2. **想**：樂手的 Profile 決定要延續、模仿、反問還是不說話，也決定等多久、說多少、在哪個音域。
3. **寫**：策略只寫出「節奏＋音階上的高度」。`pen.ts` 的 `settle` 再用動態規劃一次決定整句的音高，同時考慮：重拍與長音落在和弦音、保持原來的上下方向、大跳後往回走、避開和其他聲部長時間相差半音、鎖定的音與音域。
4. **說明**：理由在音符寫完之後才從音符算出來。讓了幾個音、停在哪裡、是不是真的回到主音，都看實際結果。

`Take.notes` 只放新的音（指令類會包含留下的舊音）。套用一律走 `merge(voice, take, range)`：鎖定的音、`held` 的樂句、範圍外的音原封不動，撞到的新音讓路。

## 介面

### `session.ts`

```ts
Session.create({ ground, voices?, players?, title?, id?, clock? }): Session
Session.open(textOrObject, clock?): { ok: true; session; fixed: string[] } | { ok: false; error }

// 讀
session.project                       // 純資料，每次整個換新，舊的參考仍然有效
voice(id)  player(id)  yours  analyse(): Listening  space(range?): SpaceReport
recall(want?): { items, note? }  offer(takeId)  compare(a, b)
phrases(voiceId)  motif(voiceId, noteIds, name?)  sections(): TurnSection[]

// 問（不改變音樂）
ask(request?): Answered               // request 帶 reply、relation、garden、magnet 或 seat 其中一種；都不帶就由樂手決定
order(orderId, request & { take? }): Answered
quote(memoryId, how?, request?): Answered
makeRoom(spaceId, request?): Answered
evolve(way, [voiceA, voiceB], range?): { branches, note? }
planTurns(preset, [a, b]): Turn[]     tryTurns(turns): Applied

// 決定（寫入記憶）
accept(takeId, { quiet?, sound? })    // sound: true 一併換成 take.sound；也可以直接給一個樂器。不給就不換
reject(takeId)  collect(id, kind?)
say(notes, { voice?, name?, range? })  rest(voiceIds, range)  useTurns(turns)

// 聲部、樂手、修正
addVoice  removeVoice(id): Done  addPlayer  setVoice  setTitle(title): Done  setGround(ground): Done
splitPhrase  joinPhrases  moveCut  nameMotif

// 保存
saveRound(name?, note?)  restoreRound(id)  addRound(round)  saved()
save(): string
plan({ ground? })   // 給 kit 的播放與算圖；ground: true 會連背景的旋律、和弦、低音一起
work({ ground? })   // WMF，附上帶不走的東西；ground 同上
```

`Answered = { ok, takes, note?, proof?, quiet?, turns? }`。做不到時 `takes` 是空的，`note` 說原因。

幾個動作的約定：

- `removeVoice`：有鎖住的音就拒絕並說明。移除前的音會進記憶；輪流、樂句修正、還沒決定的候選裡和這個聲部有關的部分一起清掉。
- `setGround`：音符不移動、不轉調，調性或律動不同時會在 `note` 說。新背景比較短時，超出的音會切掉並報數；會切到鎖住的音就拒絕。換之前的版本連同當時的背景存成一次排練，`restoreRound` 會把兩者一起帶回來。
- `plan`、`work` 帶背景時，已經變成聲部的那一軌不會重複。

### 各模組

| 檔案 | 主要匯出 |
|---|---|
| `listen.ts` | `listen(ground, voices, corrections?)`、`phrasesOf`、`splitPhrase`、`joinPhrases`、`moveCut`、`nameMotif`、`motifOf`、`likeness(a, b, ground)`、`apart(a, b, ground)`（0 相同，1 完全不同） |
| `motif.ts` | `MOVES`（11 種）、`rework(notes, move, at, room, arg?) → { notes, changed, … }` |
| `reply.ts` | `REPLIES`（11 種）、`replies(ask)`、`answers(ask) → { takes, note? }` |
| `relate.ts` | `RELATIONS`（13 種）、`relate(ask)`、`relations(ask)` |
| `garden.ts` | `GARDEN`（12 種）、`grow(ask)`、`growths(ask)`、`canons(along)`、`check(a, b, rule, ground?)` |
| `counter.ts` | `ownLine(along, k)`：「旋律獨立」的寫法；`portrait`：句子、級進比例、動機回來幾次、句頭與高點離主旋律多遠 |
| `magnet.ts` | `MAGNETS`、`suggest(ask, { t, p, d? }, magnet) → { t, p, why, moved }`、`pull(ask)`（改既有的音）、`applyMagnet(ask)`（寫新的） |
| `players.ts` | `PLAYERS`（10 位）、`answerAs(profile, ask, { n })`、`reactAs`、`blend(a, b, x)` |
| `band.ts` | `SEATS`、`propose(seat, profile, jam, { n })`、`proposals`。低音接 07 的 `perform` |
| `orders.ts` | `ORDERS`（15 個）、`obey(ask, takeOrVoice, orderId, memory) → { takes, proof, note?, quiet?, turns? }` |
| `turns.ts` | `TURN_PRESETS`、`turnsFor`、`applyTurns(input, turns) → { voices, changes, notes }`、`sectionsOf`（給 04 的段落） |
| `memory.ts` | `remember`、`recall`、`QUOTES`（7 種）、`quote`、`quoteOf` |
| `space.ts` | `energy`、`readSpace`、`SPACE_WAYS`（7 種）、`makeRoom` |
| `evolve.ts` | `EVOLVES`（5 種）、`evolve(input, way)`、`roundOf` |

名稱帶 `…s` 或 `…Of` 的版本（`answers`、`relations`、`growths`、`proposals`、`quoteOf`）多回一個 `note`，說明為什麼沒有結果或為什麼比較少。

## 對位、平行和聲、副旋律、填補

| | 兩個聲部的關係 | 這裡對應 |
|---|---|---|
| 對位 | 兩條線各自說得通，方向與節奏互相獨立 | 反向、斜向、同向、節奏互補、模仿、延遲模仿、卡農 |
| 嚴格對位 | 對位加上特定歷史風格的約束，例如避開平行五八度、重拍協和 | `check(…, 'species')` 只做檢查，不保證生成結果符合整套規則 |
| 平行和聲 | 固定距離跟著走，像一條線變厚 | 平行進行、「共同前進」 |
| 副旋律 | 有主從之分，自己的動機在主旋律旁邊走 | 旋律獨立、音域分離、對比動機 |
| 填補 | 只在空檔或長音底下出現，拿掉歌仍完整 | 持續聲部、「補充」、「附和」 |

`check` 的四種進行是占比，合計 100。同一段 C 大調旋律（E4 G4 A4 G4｜A4 C5 A4 F4）的統計：

| 關係 | 反向 | 斜向 | 平行 | 起音互補 | 平均距離 |
|---|---|---|---|---|---|
| 在下面照鏡子 | 57 | 43 | 0 | 25 | 14.4 半音 |
| 低三度 | 0 | 0 | 100 | 0 | 3.8 半音 |
| 一個音撐到底 | 0 | 100 | 0 | 89 | 12.8 半音 |

提示不是錯誤。平行五八度與重拍協和只有選「嚴格」時才會提。

## 印譜與判讀

格式是「小節.拍 音名（和弦：級數）拍長」。級數相對於當下和弦的根音。

### 你說的話

- 白天，C 大調，Am7 等著回答：`1.1 E4(C:3) 1.2 G4(C:5) 1.2.5 A4(C:6) 1.3 G4(C:5)`
- 夜裡，D 小調，搖擺：`1.1.67 A4 1.2 D5 1.3 C5 1.3.67 A4 1.4 F4 1.4.67 G4（Dm7）｜2.1 B♭4 2.2.67 A4 2.3 G4（Gm7）`，後面是 A7 與 Dm7

### 回答

**模仿，照著說一次（白天）** `2.1 E4(Am7:5) 2.2 G4(♭7) 2.2.5 A4(1) 2.3 G4(♭7)`
節奏與走向完全相同，G4 在 Am7 上是七音，長音仍在和弦裡，不用改。

**模仿，照著說一次（夜裡）** `3.1.67 A4(A7:1) 3.2 E5(5) 3.3 C♯5(3) 3.3.67 A4 3.4 G4(♭7) 3.4.67 A4｜4.1 C5(Dm7:♭7) 4.2.67 B♭4 4.3 A4(5)`
原句的 D5、C5 在 A7 上會變成掛留音與小三度，所以讓成 E5、C♯5。讓位的音數寫在理由裡。

**延續，放慢走遠（夜裡）** `3.1 A4(A7:1) 2.83 拍　3.4 G4(♭7)　4.1 F4(Dm7:♭3) 3.77 拍`
用對方最後的 B♭4 A4 G4 放慢一倍，再往下一階。A7 的七音 G4 下行解決到 Dm7 的三音 F4。

**結束，用你的開頭收尾（夜裡）** `3.1 A4 3.1.67 E5 3.2.67 C♯5 3.3 A4 3.4 F4 3.4.67 E4｜4.1 D4(Dm7:1)`
借開頭的四度上行，再 F–E–D 級進到主音；和弦同時 A7 → Dm7，所以理由說「和弦也同時回家」。

**結束（白天）** `2.1 G4 2.1.5 F4 2.2 E4 2.2.5 D4 2.3 C4(Am7:♭3)`
旋律回到主音，但和弦還在 Am7。理由寫「和弦還沒回家，只算半個句點」。

**懸念，反問一句（白天）** `2.1 G4(♭7) 2.1.5 A4(1) 2.2 B4(Am7:2)`
重複對方的語尾，改成往上停在 B4，也就是 C 大調的導音。

**節奏回應，晚半拍的影子（夜裡）** 起音全部比原句晚半拍，原本在拍子上的音變成反拍，音高改走和弦音。

**方向反轉，倒影（白天）** `E4 C4 B3 C4`，對應原句 `E4 G4 A4 G4`：上三階變下三階，上一階變下一階。

**留白** 沒有音，理由寫「你停在 G4。這裡什麼都不加，讓它自己響完」。

### 十位樂手，同一句 `A4 C5 A4 F4`（F），接著是 G7 → C

| 樂手 | 第一個反應 | 判讀 |
|---|---|---|
| 傾聽者 | D4 … G4 | 等一拍才進來，只有兩個音 |
| 回聲 | B5 D6 B5 G5 | 輪廓相同，搬到高八度附近 |
| 說書人 | F4 G4 A4 G4 E4 | 從對方停下的音起步，自己走出一個弧 |
| 極簡者 | G5 … C5 | 兩個音，G7 → C 收住 |
| 舞者 | G4 A4 G4 F4，全在反拍 | 短音，節奏為主 |
| 探險家 | G4 D4 G4 C5 G4 | 附點的長音值，跨過小節線，音程寬 |
| 浪漫派 | F5 D5 B4（四拍長音） | 放慢，稍微拖後 |
| 建築師 | B4 D5 B4 G4，換節奏 | 保留音高順序，只動一個變數 |
| 搗蛋鬼 | 在你說完之前進來，停在 D6 | 早進、切分、故意不說完 |
| 守護者 | D3 → C3 | 低音區，兩個音把和弦送回家 |

兩兩差異 `apart`：白天 0.39–1.00，夜裡 0.30–1.00。最接近的是舞者與建築師，都喜歡保留音高、改節奏；一個短一個實。

### 對位花園（節錄）

**反向，在下面照鏡子**，旋律 `E4 G4 A4 G4 E4｜C5 B4 A4 E4`，回應 `C4 G3 … G3｜E3 G3 … C4`。旋律上行時下行，重拍是大三度、八度。

**卡農**：不改任何音，試 6 種延遲與最多 10 種移位，重要位置至少 72% 合和弦、會打架的重疊時間不超過 14% 才算成立。這首旋律可以晚 1 拍、高八度（89%），或晚 2 拍、低三度（81%）。48 首手寫作品的旋律裡有 11 首找不到，這時不產生結果，並說出最接近的組合差在哪裡。

**平行，低三度**：31 個音裡 26 個隔著三度或六度，其餘為了和弦換了距離，所以不是機械平移。

**旋律獨立**：先排出句子，再寫音。每句是「動機 → 走過去 → 停在重拍的長音 → 換氣」：第一句提出動機，第二句搬到別的高度，中間一句只拿前半拆開往前推，最後一句帶著動機走回家。句頭選在離主旋律句頭至少一拍的位置。引擎會寫出幾種版本，用完成的音符比較級進、動機、句頭與高點，再留下最好的一個和一個明顯不同的。

夜裡（D 小調，搖擺），主旋律兩句各從 1.1.67、5.1.67 開始，最高音 D5 在 1.2、F5 在 5.2：

```
第一句  2.1 F4(Gm7:♭7)  2.2 G4(1)  2.2.67 F4(♭7)  2.3 D4(5)  2.4 C4(4)｜3.1 C♯4(A7:3) 長音
第二句  4.1 C4(Dm7:♭7)  4.2 D4(1)  4.2.67 C4｜4.3 D4  4.4 E4(2)  4.4.67 D4｜5.1.67 B♭3(Bbmaj7:1)  5.3 A3(7) 長音
第三句  6.3 G4(A7:♭7)  6.4 A4(1)  6.4.67 G4｜7.1 F4(Dm7:♭3)  7.2 E4(2)  7.3 D4(1) 長音
```

- 動機是「上一階、回來」。第二句連說兩次，第二次高一階；第三句再從高處出現一次。
- C4 → C♯4 是跟著 A7 的導音走；最後 F–E–D 級進回到主音，和弦也在 Dm7。
- 第一句的句頭落在主旋律的長音底下，三句都離主旋律的句頭 3.5 拍以上。
- 第二句尾巴 D4 → B♭3 是三度小跳，接著級進到 A3。

三首歌也用同樣方式讀過。`燈留一盞` 的動機 F♯4 E4 D4 後來換高度成 B4 A4 G4，收在主音 G；`十一點的高架橋` 三句，收在主音 A；`巷口轉兩次彎` 收在主音 B♭，另一個版本在 G7b9 上停在 A♭（降九音），再級進到 G。句子之間偶爾會跳七度以上，都隔著一次換氣。

### 一起演奏

鍵盤 `Dm7: F3 C4 D4 → Gm7: F3 G3 B♭3 → A7: G3 A3 C♯4 → Dm7: F3 C4 D4`
每隻手指平均移動約 1 個半音。你說話時每半小節平均 1.0 下，你停下來時 2.4 下。

## 檢查數字

測試素材是兩首示範旋律，加上 `src/library` 的 48 首手寫作品。

| 檢查 | 結果 |
|---|---|
| 11 種回答 | 1406 個、6749 個音；重拍在和弦音上 99.2%；1508 個長音沒有一個落在刺耳的位置 |
| 同一種回答的不同候選 | 1224 對，沒有一對差異低於 0.1 |
| 引用類回答與原句的相似度 | 平均 0.88；換成別首旋律或亂數音高是 0.59 |
| 13 種關係 | 17392 個音，重拍 99.6%，沒有持續的半音摩擦 |
| 12 種對位 | 21193 個音，重拍 99.3% |
| 10 位樂手 | 2160 對，平均差異 0.80，15 對太像（差異低於 0.15） |
| 15 個指令 | 有結果時，從音符重新計算的數值全部往正確方向 |
| 輪流 | 288 條時間軸，安靜的人真的安靜，240 條「一起」結尾都停在和弦音 |
| 旋律獨立（48 首） | 級進平均 83.5%，最低 65%；三句以上的全部有動機重現；句頭全部錯開至少約一拍；95.8% 的句子高點錯開；重拍 100% 在和弦音 |
| 速度（這台 Mac，48 首） | 問一次中位數 4 毫秒，最慢 48；下一個指令中位數 2，最慢 65 |
| 低音 | 小節第一拍 98.1% 是根音或指定低音 |

指令的平均前後值：少彈一點每小節 2.5 → 1.3 個音；多留空間 44 → 75% 安靜；跟著我的節奏 33 → 100% 同時起音；不要一直跟著我 86 → 0%；增加律動 20 → 75% 反拍；更安靜 60 → 33。

## 規則式分析的限制

- 樂句是從音符推測的，沒有聽到呼吸或語氣。沒有休止又一直等長的旋律，切點把握度會低，請直接修正。
- 動機比較的是起音位置與音階級數。裝飾很多的變奏、改了拍號的引用認不出來。
- `likeness` 與 `apart` 是比較用的尺，不是人耳感受。0.88 不代表「聽起來有 88% 像」。
- 和弦是給定的。沒有和弦時只依調性判斷，結果會比較保守，也不會自動重新配和弦。
- 只處理 4/4、八分音符以上的格線，十六分音符會出現在加快的動機裡，不會主動寫複雜節奏。
- 重拍落和弦音讓結果安全，也讓它比較規矩。想要大膽一點，把和聲磁力改成「可以有張力」或「完全自由」。
- `species` 只檢查兩個聲部的平行五八度、重拍協和、開頭與結尾，不是完整的嚴格對位批改。
- 全部檢查都是看譜與統計。好不好聽、像不像在對話，沒有經過聽測。
