# WRF v0.1 — WILD RHYTHM FORMAT（共通節奏交換檔）

本文件把 `03-RHYTHM-STAMP-PROMPT.md` §13 的規範落成這一軌的實作說明。**§13 是規範基準**；本文件只說明本軌怎麼讀寫、怎麼驗證，以及哪些地方是本軌私有的。

- 檔名：`*.wild-rhythm.json`（UTF-8 JSON）
- JSON Schema：[`wrf-rhythm-v0.1.schema.json`](wrf-rhythm-v0.1.schema.json)（draft 2020-12）
- 共通 fixture：[`../fixtures/rhythm-reference.wild-rhythm.json`](../fixtures/rhythm-reference.wild-rhythm.json)（§13.2 原文，一字不改）
- 實作（純函式，無 DOM）：`01-melody-paint/src/storage/wrf.ts`（解析、驗證、canonical 輸出、`sameWrf` 語意比較、GM 對照）。01／02／03／04 共用同一份。
- **WMF v0.1 完全不改**：`wmf-melody-v0.1.schema.json` 沒有新增 kind、頂層欄位或 rhythm 欄位；鼓點不會偽裝成音符。

## 1. 頂層

| 欄位 | 規則 |
|---|---|
| `format` | 固定 `"wild-rhythm"` |
| `version` | 固定 `"0.1.0"`；其他版本一律拒絕 |
| `kind` | 固定 `"rhythm"` |
| `id` | 非空字串 |
| `title` | 字串（可空） |
| `ppq` | 固定 `960` |
| `meter` | 固定 `[4, 4]` |
| `tempoBpm` | 有限正數，20–400。讀取端不暗中改值；和作品速度不同時會明說 |
| `lengthTicks` | 正整數、3840 的倍數，1–64 小節 |
| `voices` | 陣列（≤ 64） |
| `hits` | 陣列（≤ 10000，可為空＝留白） |
| `extensions` | 選填 object，未知內容原樣保留 |

其他未定義欄位：拒絕。檔案上限 10 MiB。

## 2. Voice 與 Hit

Voice：`id`、`name`（非空）、`role`（下表 16 種）、`gain`（0–1），選填 `extensions`。允許多個 voice 用同一個 role。

Hit：`id`、`voiceId`（必須存在）、`tick`（整數，0 ≤ tick < lengthTicks）、`velocity`（0–1；0＝靜音事件），選填 `extensions`。voice id、hit id 各自唯一。允許同時、離格、同時間不同 hit；**匯入不去重**。所有 hit 都是最終時間與力度，交換端不再套 swing／量化／humanize。

## 3. 角色、本地 fallback 與 MIDI

| role | 本軌 fallback 音色（紙鼓組） | GM 鍵 |
|---|---|---|
| kick | 大鼓 `kick` | 36 |
| snare | 小鼓 `snare` | 38 |
| closed-hat | 閉合鈸 `hatC` | 42 |
| open-hat | 開放鈸 `hatO` | 46 |
| clap | 拍手 `clap` | 39 |
| rim | 鼓邊 `rim` | 37 |
| low-tom | 低筒鼓 `tomLow` | 45 |
| high-tom | 高筒鼓 `tomHigh` | 50 |
| crash | 碎音鈸 `crash` | 49 |
| ride | 叮叮鈸 `ride` | 51 |
| shaker | 沙鈴 `shaker` | 82 |
| tambourine | 鈴鼓 `tambourine` | 54 |
| cowbell | 牛鈴 `cowbell` | 56 |
| woodblock | 高木魚 `woodHigh` | 76 |
| hand-drum | 康加鼓 `conga` | 64 |
| fx | 三角鐵 `triangle` | 不寫入 MIDI（明確提示） |

- 每個 role 都有可聽的本地合成音色（原創合成，不是錄音取樣）。
- open／closed hat：同一鼓組的 closed hat 一響就停掉還在響的 open hat（播放、鼓墊、WAV 都一樣）。
- 不認得的私有音色（別的工具寫在 `voice.extensions`）：用相同 role 的本地音色播放，並告知「音色降級、資料完整保留」。
- MIDI：第 10 軌（零基 9）、PPQ 960、固定 BPM、力度 1–127，velocity 0 不產生 note，結尾保留到 `lengthTicks`。

## 4. 讀取保證

拒絕並保護目前作品（不開新作品、不改舊作品）的情況：不是 JSON、超過 10 MiB、未知 version／kind、ppq 或 meter 不符、未定義欄位、重複 id、找不到 voice、tick 超界或非整數、velocity／gain 超界、超過 64 voices 或 10000 hits、長度不是整小節。

- `extensions` 內的字串、URL、HTML 或程式**永遠不執行**。
- 未編輯的往返（匯入 → 匯出）語意相同：集合按 id 比較（`sameWrf`），未知 extensions 保留。
- 輸出是 canonical：hits 依 `(tick, id)` 排序。

## 5. 本軌私有的部分（另一軌不需要理解）

- **voice 級**：`extensions["claude.wild-composer"].sound` 記錄本軌的精確音色 id（例如 `kickSoft`）；沒有這個欄位時用上表 fallback。
- **hit 級**：在 03 裡「靜音」的 hit 以 `velocity: 0` 交換（共通語意），原本的力度放在 `extensions["claude.wild-composer"].mutedVelocity`，回到 03 時可以再打開。
- **頂層**：`extensions["claude.wild-composer"]` 可能帶 `lineage`（`familyRole`：original／quiet／peak／fill／ending／variant、`parentId`、操作與說明）和 `swing`（這段已套用的搖擺，避免重複套用）。
- 原始錄音 take、量化前時間、鼓墊配置、Wizard 狀態、伴奏：只在 03 的作品與「完整備份」（`claude.wild-composer.rhythm-backup`）裡，不放進 WRF。

## 6. 01／02／04 如何攜帶 WRF（不動 WMF）

- 01／02 的 Groove Companion：自己的節奏存在 WMF 的 namespaced extension `extensions["claude.wild-composer"].groove.rhythm`（`{ title, lengthTicks, hits, wrf, source }`；`wrf` 是原檔）。這是 WMF 早就允許的私有 extension，schema 不變。
- 匯出時 `.wild-rhythm.json` 是共同的節奏資料；`.wild.json` 只是本軌的配對快照。
- 04：每個 WRF 是素材庫裡的一塊「節奏積木」（`block.groove.rhythm`），可以放進段落、重複、裁切、靜音、調音量，原檔保留。

## 7. 驗證

- `03-rhythm-stamp/tests/model.test.ts`：fixture 同時通過手寫驗證器與 ajv（JSON Schema），往返無差異，13 種損毀案例、空 hits、同 role 多 voice、靜音事件、外來 extensions。
- `03-rhythm-stamp/tests/io.test.ts`：WRF ⇄ 共用鼓引擎（01／02／04 adapter）、全部素材庫鼓點都能輸出合法 WRF、帶著自訂節奏的 WMF 仍通過**未修改的** WMF schema。
- `03-rhythm-stamp/scripts/e2e.mjs`：E19（fixture 往返）、E20（9 種損毀檔）、E21（外來 WRF fallback）、E16／E18（01／02／04 一鍵往返）。

## 8. 跨軌狀態

另一軌（Codex）的 WRF 實作與檔案，本軌依規定**不讀取**其工作區，因此兩軌之間的實際交換**尚未實測**。本軌只保證：共通 fixture 與 §13 規範通過；遇到別的工具寫的 WRF（同 role 多 voice、私有 kit、未知 extensions）時以 fallback 播放、資料不遺失（E21 以模擬檔驗證）。
