# LIBRARY EXPANSION VOL. 01 — 律動與鼓點（Claude track）

01 MELODY PAINT 與 02 CHORD PALETTE 共用同一個律動庫（`01-melody-paint/src/domain/grooves.ts` + `src/library/grooves-lib01.ts`）。

- 既有 12 個律動：資料與展開結果完全不變（`tests/library-compat.test.ts` 指紋檢查），這次只補上中繼資料（`added: 'base'`）。
- 新增 **41 個**原創律動，共 **53 個**，新增的律動合計 109 個變體。
- 新增 **10 種**鼓聲，全部是 WebAudio 即時合成，不用取樣。

> 說明：我無法聆聽聲音。以下寫的是設計意圖，加上程式化檢查與離線渲染的數值（音量、峰值），不是主觀聽感。音樂好不好聽，最後以使用者實際試聽為準。

## 1. 設計原則

1. **聲部有分工**：大鼓、小鼓、hi-hat（或替代的鈴鼓、沙鈴、ride）各自承擔一件事：重心、反拍、時間格。每個律動先決定「重心在哪」，例如在第一拍、第三拍、二四拍，或刻意跳過某一拍。
2. **力度有形狀**：不用平板力度。hi-hat 用 `7-4-6-4` 這類輪廓標出拍點的強弱。鬼音用 2–3，重音用 8–9。測試要求每個新律動在基本變體裡至少有 3 種力度。
3. **留白**：輕柔、氛圍、儀式類刻意留空，例如 Earth Drum 的太鼓之間有大片空白（ma），Heartbeat 每兩拍才一次心跳。
4. **變體是同一個律動的家人**：通常是「基本／多一點（或換一個加料聲部）／過門」。過門放在循環的最後一拍或最後一小節，結束後回到開頭（常在開頭加一聲鈸）。測試確認每個「過門」最後一拍確實比基本型更密。
5. **不抄**：沒有複製任何可辨認的歌曲鼓點或著名 break。傳統節奏線（2-3 son clave、12/8 鈴聲線）屬於共通音樂語彙，會在 `meta.note` 中註明，周圍的鼓聲部則是原創。
6. **名稱**：沿用基本律動的短英文名（如 'Velvet Groove'），讓律動清單一致。`feel` 用一句白話中文描述聽到什麼，樂理放在 `meta.note`。

## 2. 微時間（microtiming）：設計出來的推拉，不是隨機

引擎提供三層時間控制，這次三層都用上：

| 工具 | 用途 | 例子 |
|---|---|---|
| `offsets`（每個聲部固定偏移） | 整個聲部前傾或後仰 | Pocket Soul：大鼓 −10、小鼓 +28、拍手 +20 ticks |
| `micro`（每個十六分位置的偏移，循環） | 一拍之內的形狀：哪些格早、哪些格晚 | City Lights `[0,+5,0,+7]`：e 和 a 略晚，有彈性；Garage Eights：八分反拍早 5、二四拍晚 7，往前衝又有重量 |
| `humanize`（決定性雜湊抖動） | 只保留很小的「手感」 | 新律動都 ≤ 8 ticks；電玩和 Trap 類刻意設為 0 |

- 單位：960 ticks = 一拍。120 BPM 時 10 ticks ≈ 5 ms。
- 測試上限：`micro` ≤ 12、`offsets` ≤ 30。
- 三連音格（每小節 12 或 24 格）只有落在十六分格上的點（也就是拍點）會套用 `micro`，所以三連音律動用 `[0,0,0,0,10,0,0,0]` 讓二四拍落後，例如 Sunday Shuffle。
- Street Samba 的 `[0,−6,+4,−2]` 是「森巴裡面的十六分音符不等長」這個常見觀察的設計性致意，**不是**量測數據。

## 3. 各家族清單（新增 41 個）

| 家族 | 基本（既有） | 新增 |
|---|---|---|
| 直拍 straight | funk | Garage Eights（搖滾）、City Lights（城市流行）、Morning Run（日系流行）、Tight Wire Funk（放克鬼音） |
| 搖擺 swing | velvet, jazz | Pocket Soul（Neo Soul / 福音口袋）、Two Feel（爵士二拍感）、Swing Sixteen（搖擺十六分 R&B） |
| 跳躍拍 shuffle | — | Sunday Shuffle（福音三連音）、Roadhouse Shuffle（藍調搖滾）、Skip Step（流行十六分跳躍） |
| 半速感 halftime | dream | Slow Motion（半速搖滾）、Trap Air（半速電子，32 分 hi-hat 滾奏，另有 16 分三連音變體）、Rain Ballad（R&B 慢歌，彈指） |
| 三連音／12-8 | — | Slow Twelve（12/8 抒情）、Bell Six（12 拍鈴聲線＋6/8 大鼓＋4/4 沙鈴）、Triplet Rain（16 分三連音，重音形成四分三連音） |
| 拉丁與巴西 | bossa | Bossa Night（刷子＋原創邊擊）、Street Samba（森巴風）、Son Night（2-3 son clave）、Cumbia Walk（昆比亞風，刮瓜）、Baião Sun（巴西東北風，三角鐵） |
| 舞曲 dance | arcade | Warehouse（浩室）、Mirror Ball（迪斯可）、Two-Step（英式車庫）、Break Lane（原創碎拍）、Chip Runner（電玩） |
| 破碎與錯位 broken | broken | Three Over Four（三對四）、Fives（5/4 感跨 4 小節）、Seven Shadows（7/8 感 2+2+3 / 3+2+2）、Late Backbeat（反拍晚一格再早一格） |
| 輕柔 soft | lazy | Brush Sweep（刷子抒情）、Felt Mallets（毛氈槌低鼓）、Pillow Beat（彈指 lo-fi）、Lullaby Tick（搖籃滴答） |
| 儀式與手鼓 ritual | ritual, cinematic | Hand Circle（低鼓／康加／邦哥互相接話）、Earth Drum（4 小節太鼓，留白後爆發） |
| 行進 march | — | Parade（32 分格小鼓滾奏）、Toy Soldier（玩具兵）、Procession（緩慢附點行列） |
| 脈動與氛圍 pulse | floating, minimal | Heartbeat（心跳＋呼吸般的沙鈴力度起伏）、Three Clocks（4 對 3 對 16 的極簡複節奏） |

**風格覆蓋**：

- 福音、Neo Soul、R&B 口袋：Pocket Soul、Sunday Shuffle、Swing Sixteen、Rain Ballad、Slow Twelve
- 放克：Tight Wire Funk
- 搖滾：Garage Eights、Roadhouse Shuffle、Slow Motion
- 城市流行：City Lights
- 電玩：Chip Runner、Toy Soldier
- 極簡：Three Clocks、Lullaby Tick

**探索性格分布**（新增）：熟悉 13、精緻 13、強烈 9、陌生 6。

**格線**：每小節 16 / 12 / 24 / 32 格，循環長度為 1、2、4 小節。

## 4. 新增鼓聲（`src/audio/drums.ts`，只新增 `case`，既有聲部程式碼未改）

| 聲部 | 合成方式 | LEVEL |
|---|---|---|
| tomMid / tomHigh | 與 tomLow 同家族：正弦波音高下滑＋鼓棒噪音。音高更高、尾音更短，另加約 1.59 倍的第二膜振動模態，避免聽起來像純「嗶」聲 | 0.6 / 0.55 |
| cowbell | 兩個方波（560 / 828 Hz，非八度關係）經帶通 1.65 kHz，先快速衰減再短暫餘響 | 0.42 |
| tambourine | 高頻帶通噪音，三次快速重擊（鈴片落定），再加短暫閃光 | 0.26 |
| clave | 2.48 kHz 單一共振模態（50 ms）＋乾的高頻點擊 | 0.42 |
| bongo | 410→352 Hz 短音高＋第二模態＋掌擊噪音 | 0.5 |
| snap | 2.35 kHz 窄帶噪音，極快衰減，加一點高頻邊緣 | 0.7 |
| crash | 沿用 ride 的金屬方波群，音高提高、濾波打開，加噪音尾巴（約 1.4 s），電平較低 | 0.24 |
| guiro | 9 個帶通噪音小脈衝（間距逐漸變短，整體先強後弱），模擬刮過齒槽 | 0.33 |
| triangle | 三個高頻非諧和正弦模態（2.96 / 7.42 / 10.35 kHz），長餘響，加點擊 | 0.1 |

**電平校準**（程式化，非聽測）：

- 以 OfflineAudioContext 在 Chromium 中渲染每個聲部（力度 1），比較峰值與起音後 100 ms 的 RMS，並與最接近的既有聲部對齊：tom 對 tomLow、bongo 對 conga、clave 和 cowbell 對 woodHigh、tambourine 和 guiro 對 shaker、snap 對 clap、crash 和 triangle 對 ride。
- 高頻聲部（triangle、crash）刻意放低，因為同樣 RMS 下，高頻聽起來較響。
- 每個新聲部都有對應的殘響送出量（`SEND`）。

**整體律動渲染**：

- 以各自的建議速度渲染全部 53 個律動、所有變體，共約 130 次渲染，經 0.55 律動匯流排與主限幅器。
- 最高峰值 0.75，沒有削波。
- 新律動基本型的 RMS 約在 −21 到 −39 dBFS 之間；既有律動為 −23 到 −38.5。
- 輕柔與氛圍類刻意較安靜。Lullaby Tick 原本 −44 dB，已提高力度到約 −39 dB。

## 5. 參考（一般節奏知識，未複製任何錄音或樂譜）

- 鼓組基本功：大鼓、小鼓、hi-hat 的分工、鬼音、開合 hi-hat、過門語法、半速與兩拍感。
- 時值與律動研究的一般概念：搖擺比例、微時間（push / pull、laid-back）、「口袋」。
- 非洲－古巴與巴西節奏的共通語彙：son clave（2-3）、12/8 不對稱鈴聲線、tumbao 開音位置、surdo「第二下最重」、ganzá 的第四個十六分重音、baião 的附點低音型、cumbia 中刮瓜與 llamador（反拍手鼓）的角色分工。所有具體鼓譜都是為本工具原創。
- 舞曲：four-on-the-floor、迪斯可開合 hat、英式車庫 two-step 的「跳過第三拍」、碎拍的大小鼓換位。
- 極簡音樂的複節奏與相位概念（多條不同週期的時間線在小節頭相遇）。

## 6. 限制

- **只有 4/4**：WMF 拍號固定 4/4，因此 5/4、7/8、6/8 都以 4/4 內的交錯節奏表達。Fives 用「5 拍句子 ×3 + 1 拍補位 = 4 小節」，Seven Shadows 用「7/8 兩組 + 1 拍補位 = 2 小節」，Bell Six 和 Slow Twelve 用每小節 12 格三連音。真正的奇數拍號需要先擴充 WMF。
- **三連音格的微時間**只作用在拍點上（引擎以十六分位置索引 `micro`）。
- **鼓聲不交換**：WMF 交換鼓聲時只帶律動設定（preset id），不帶鼓聲合成。新鼓聲在另一個實作（或 04）若沒有相同的 id 就無法發聲，請以 preset id 對照。
- 律動選單從 12 個增加到 53 個。UI 的分頁與篩選（依 `GROOVE_META` 的家族、風格、性格）屬於策展與 Wizard 的工作，本次未處理。
- 發現既有引擎的一個小問題（未修改，因為不屬於這次的檔案範圍）：`expandGroove` 中 humanize 雜湊使用的 `VOICE_INDEX` 是依「第一次展開時遇到的順序」建立的全域表，因此同一律動的 humanize 結果可能隨使用者先播放哪個律動而改變。測試裡總是先展開基本律動，所以沒有暴露這個問題。建議改用固定的聲部索引表（例如依 `DrumVoice` 名稱排序或雜湊）。修正前需確認相容性指紋，因為基本律動的展開結果可能會變。

## 7. 測試

- `tests/library-grooves.test.ts`（新增）：格線必須是 8/12/16/24/32 格每小節、12 個家族都有新素材、每個新律動有 ≥ 2 個真正不同的變體且至少 3 種力度、微時間上限、過門最後一拍更密、新聲部確實被使用。
- `tests/library-quality.test.ts`（grooves 區塊）與 `tests/library-compat.test.ts`：通過。
- `tests/groove.test.ts`：原本「12 個律動」的斷言改為檢查 `BASE_GROOVES` 仍是同樣 12 個、順序不變、內容相同且排在最前面；「每個律動都不同」改為套用到全部律動（53 個）。
