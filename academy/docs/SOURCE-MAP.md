# Claude／Codex Lite 的實際盤點與教學對應

盤點日期：2026-12-05。以實際存在的 README、開發決策與核心程式為準；以下不代表重新驗收所有既有工具。

## 已讀入口與實作

| 範圍 | 已檢視的文件／實作 | 音樂能力與可轉化的實驗 |
|---|---|---|
| MASTER PLAN | `docs/wild-composer-kit/docs/MASTER-PLAN.md` | Ear First、可逆的局部改動、No Wrong Sounds、直覺參數與實際音樂參數的區分。Academy 進一步把隱藏原理公開，而不是複製工具導覽 |
| 01 MELODY PAINT | README、`docs/DECISIONS.md`、`src/domain/music.ts`、`src/harmony/model.ts`／`mixer.ts`、`src/audio/engine.ts`／`voice.ts`／`patches.ts`／`schedule.ts`、`src/ui/theme.ts`／`styles.css`／`tour01.tsx` | 時間／音高畫布、音階吸附與自由音高、音高曲線、局部音符、伴奏導引、多聲部、持音包絡。可做連續／離散音高、輪廓、音階／和弦音與非和弦音、保留節奏改音高的實驗 |
| 02 CHORD PALETTE | README、DECISIONS／DECISIONS-2.1、`src/blueprint/alchemy.ts`、`src/wizard/flow.ts`、`src/ui/palette.css`；共享的 harmony model／mixer／voicing／performance 介面 | 和弦是具體的音高集合，根音、上方聲部與低音分開保存；混色可保留共同音、加入／交換一音；煉金包含聲部接近、重心、密度、異色、迂迴等。可把抽象色票轉成和弦結構、聲部進行、排列、重新配和聲的可聽比較 |
| 03 RHYTHM STAMP | `docs/03-RHYTHM-STAMP-PROMPT.md`；Claude 沒有 `03-rhythm-stamp/` 專案 | 是規劃，不假裝已有完整工具。01 已有 grooves、drums 與 humanize 等共享能力，可作未來節拍／細分／重音／microtiming 教具，但不等同 03 已落地 |
| 04 MUSIC COLLAGE LITE | README、`docs/DECISIONS.md`、`src/model/grow.ts`、`src/wizard/flow.ts`、`src/ui/collage.css`；model 內 materialize／song／bridge／blueprint 等模組入口 | 以段落、聲部、片段與時間窗組織作品；Grow 的局部變化保留原始素材並衍生新版本，可做重複、換結尾、增減值、節奏改變、倒影、呼應與家族樹。先區分素材變化與歌曲結構，避免把編排當成所有旋律發展知識 |
| 05 MELODY GARDEN | `docs/05-MELODY-GARDEN-PROMPT.md`；Claude 沒有 `05-melody-garden/` 專案 | 是規劃。04 的 GROW LITE 有部分變奏，但不宣稱已是獨立 05。Academy 後續可獨立建立移調／模進／倒影／逆行等教材，不等待工具完工 |
| Wizard／Tutorial | 01／02／04 README，01 tour01、02 wizard flow，04 wizard flow；`claude/docs/TOUR.md` 的導覽定位 | Wizard 讓使用者逐步選擇真實音樂候選；Tutorial 提供工具心態。Academy 改成提問→聽覺比較→觀察→原理→實驗→創作，沒有重做抽卡或按鈕介紹 |
| 素材擴充 | `docs/library-expansion-01.md`；`claude/docs/LIBRARY-01.md`，`claude/docs/library-01/harmony.md`／`recipes.md`；音源 TIMBRES／HARMONY_TIMBRES | 文件記錄全庫 586 素材；和聲演奏 31、色票 60、平行世界 20、和聲底稿 16 等為文件數字，未在本任務重新逐項聽測。演奏型態描述擊點、聲部分配、swing、踏板與力度，適合未來拆開比較。配方只是一種音樂語彙，不能當作風格唯一公式 |
| CODEX LITE | `codex-lite/README.md`、`composer.mjs`、package 與 serve/build 流程入口 | 順序：和聲→律動→旋律→另一句→故事→收尾；具體音符快照、固定 4/4、各場景素材與版本保留。Academy 以此為骨架，但先補足概念先備，不把各種候選的名稱誤當音樂原理 |

## 本堂採用與補充

- 設計：直接承接 01 的 token、02 的工作台與膠囊控制形式；詳見 DESIGN-SYSTEM。
- 聲音：重用 01 的 `createGraph`、`buildVoice`、`patchFromTimbre`、`timbreById`；選既有 `felt`、`amber`、`wood`、`roundbass`。保留其振盪器、包絡、濾波與限幅；關閉混響回傳以減少前後示範的殘響干擾。
- 音樂資料：本堂的九小節曲例、四小節新尾聲和固定種子的鼓聲重新手寫，沒有複製既有配方後宣稱自己創作完整歌曲。
- 新增教育層：區分音符／音高、和弦／和聲、根音／低音；以音程、半音與三音解釋色票的具體內容。既有工具為降低門檻隱藏的公式，於需要時才展開。
- 不直接沿用既有抽卡、WMF 儲存控制與完整 transport：本堂示範短且明確，以獨立薄層處理播放互斥、停止、音量及離線渲染，避免讀寫原作品庫。

## 來源隔離

原始 Claude／Codex 工具保持不變。音訊依賴透過 `scripts/vendor-entry.ts` 在 Academy 內封裝，輸出 `vendor/claude-audio.mjs`；`vendor/meta.json` 記錄打包依賴，`vendor/source.json` 記錄來源版本、各檔 SHA-256 及 bundle SHA-256。這個快照不會在一般 build 時從正在開發的 Claude 自動更新。

若未來要更新快照，可在 Academy 執行：

```sh
../claude/01-melody-paint/node_modules/.bin/esbuild scripts/vendor-entry.ts --bundle --format=esm --target=es2022 --outfile=vendor/claude-audio.mjs --metafile=vendor/meta.json
```

僅在需要更新音源時執行；之後重新記錄來源雜湊、跑課程測試與音訊檢查。原專案的 esbuild 是更新快照的開發工具，不是 Academy 執行／發佈所需依賴。

## 第二輪的 CHORD PALETTE 核對

檢視 Claude 02 的 src/ui/Transport.tsx、Drawer.tsx、Mixer.tsx、theory.ts。顯示音名後，第 3 個半音顯示為 E♭。Mixer 的 step 在「野生」回傳 ±1，「溫室」搜尋音階內下一個音，「無重力」回傳 ±0.25。處方指定上方 E 自己的向下鍵，避免按到整組移調或低音。低音處方另用「落地」「輕一點」或低音列。這是源碼對照，尚未在使用者的真實作品中操作。

## 第三輪講座

上一節的調色區、根音、三音與低音屬封存版本。第三輪先從音樂現象建立知識。MELODY PAINT 的音色、長短與時間位置，MUSIC COLLAGE LITE 的段落安排，只在處方箋列為實作方向。原創短曲的旋律與和聲沿用第二輪，重新安排樂器進出。沒有從工具編號推導必須先學何種樂理。
