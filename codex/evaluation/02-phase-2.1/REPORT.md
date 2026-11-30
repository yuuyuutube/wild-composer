# CHORD PALETTE 2.1 — MUSICAL BLUEPRINT

交付日期：2026-11-30。開發位置：`wild-composer/codex`。這是既有 01／02 的增量，本輪沒有 push、merge 或發布，也沒有修改另一軌、共通 schema 或正式站的作品庫。

## 立即開始的三個入口

先在 `codex` 執行 `node scripts/serve.mjs`，開啟 `http://127.0.0.1:4273`。如果原本用其他 port，請沿用原 origin，作品庫按 origin 隔離。

1. **完全沒有靈感**：`/02-chord-palette/#guide` → 今天完全沒有靈感 → 聽三張卡 → 採用 → 親手改一點 → 選世界／律動 → 帶到 01。可以一直跳過、返回或退出，不用看和弦名稱。
2. **先用耳朵逛**：`/02-chord-palette/` → 配方圖書館 → 搜尋「深夜散步」「小小旅程」或「王道」→ 聽完整配方／建議演奏。喜歡才決定配合現有長度、選段、接在最後、延長或另開新作。也可只收藏。
3. **把聲音變故事**：和聲旅程，或 Wizard 的故事路線 → 出發／迷失／歸途 → 排順序 → 展開單段的長度、力度與交界 → 試聽 → 採用 → 帶到 01 畫旋律。段落來自圖書館、私人收藏或目前和聲，不限制使用預設三張。

試聽室：`/evaluation/02-phase-2.1/`。先聽 A/B/C，再聽 D/E/F；不必先做功能測試或評分。

## 依階段完成的內容

| 階段 | 本次結果 |
|---|---|
| S0 | 先完成 1.2 實際互通與回歸，基線 78 tests。實際 01 的 10 音旋律匯入 02、增加和聲、輸出回 01 後仍可加筆；來源音符與筆觸逐項比對相同。 |
| S1 / P0 | 40 張固定 ID／版本的配方，完整和弦、實際 notes、低音、時值、風格與關鍵詞搜尋。整配方／單格／建議演奏試聽；明確時間安排；獨立私人收藏及 JSON／WMF 備份。 |
| S2 / P0 | 三張不同起點、保留重抽、前一輪；旋律參考聲部可自行指定；十種煉金工具、全段／選段、原版與候選、局部採用、整格／低音鎖、過期候選拒絕、一次採用一次 Undo。 |
| S3 / P0 | 前三條新 Wizard 路徑與原有兩條路線共存；新路線使用同一作品／Undo／音量／選段。候選、種子、勾選、段落草稿及進度可恢復。01／02 一鍵往返與檔案備援；可信本地區段導引、陌生資料回到估計。 |
| S4 / P1 | 三方向育種、零強度原樣、兩代以上分支、祖先還原、命名／收藏、兩親代融合、實際快照與雙親引用、最多 100 節點。十張驚喜卡；前六張有逐項測試，單音改動及移除低音的範圍也精確驗證。 |
| S5 / P1 | 1–5 段旅程，圖書館／私人收藏／現有和聲、重排、複製、重複、縮放長度、自訂名稱、靜音、段落力度、直接／平滑／留白交界、三種結尾、單段／交界／整段試聽與送入 01。四個世界，固定骨架、速度、旋律，可固定音色或鼓點比較。故事／實驗 Wizard 可走到出口。 |
| S6 | 107 tests、102 個實際 44.1 kHz 渲染案例、62 WAV、合法 WMF、PCM 峰值與 RMS 核對、實際 UI 往返／備份、183.06 秒循環、靜態建置及本報告。 |
| P2 | 未實作 DNA 偏好統計、推薦、完整跨風格拆解混搭；不製造偏好評分或隱性紀錄。 |

1.2 的本次前提為可玩的 P0 和已交付的優先 P1 即興錄製／局部修整；其場景收藏、進階手動區段編輯等尚未補做，詳見 `../01-phase-1.2/acceptance.md`。旅程本次交付段落拼接與明確強弱控制，尚無完整歌曲 automation、變拍、局部速度或全部六種構圖預設。其他四款世界與 P2 不以換名充數。

## 配方、聲音與設計選擇

`02-chord-palette/blueprints.mjs` 是版本化的 40 張資料庫。P12 保留五小節及末尾半小節 Gm7／C7；P19 的最後 Cmaj7 為兩小節。P05／P29 的低音實際為 MIDI 48、47、45、43、41、40、38、43，確實下行，而非只有音名相同。E7 的 G♯、C7 的 B♭、Fm 的 A♭、Dorian 的 B 都保留。13 音群明確省略 11，避免混淆成誤刪或誤解析。

先建立正確音群，再從轉位／八度候選用 beam search 連接聲部，包含循環末首；不等聲部數使用有進出成本的最小匹配，24 聲部也有界。柔順只是一個可選方向；野生和無重力仍能留下摩擦、小數音高與原本曲線。無法推理的音群不冒用和弦名稱。平滑交界只改相鄰兩格，沒有全曲重排。

聲音沿用已驗證的加法音色與七種 performance。事件的發聲位置、力度、長度都先具體化，播放與離線共用；重開不重新隨機。保存 region 的 portable patch 快照，避免日後預設音色更新讓舊作變音。保留原始旋律 gain／patch／curve，世界只改新和聲。固定保守 master .28，沒有逐檔正規化；最大實際 PCM 峰值約 0.201263，保留 headroom。沒有以此宣稱聽感一定平衡，亦未做人耳美學評分。

畫面沿用原有紙張、植物色與 SVG 音群條；不用原生 alert／confirm／select。段落第一層只放聽、重排和留白，長度／力度／交界等放進可展開控制；文字、形狀與按鈕補足色彩資訊。試聽不等於採用；循環試聽為明確選項，交界試聽明標循環。

## Wizard 與保存

沿用原 `#guide` 對話框、導覽及播放路由，新增五條路徑。原逐格／三段引導仍在可展開區，保留其獨立草稿語意。新旅程共用正式工作室的同一作品，返回只改目前步驟，Undo 才撤回音樂；未採用候選不進作品、WAV 或 WMF。

新 session 放在原 `projects` store 的 `_blueprint-wizard`，收藏放 `_blueprint-library`，沒有提高既有 DB 版本。Wizard 備份為 `codex-blueprint-guide` v1；還原另配作品 ID，重設候選的 revision 與目標 ID，保留具體音符，不重新生成。Studio 改動後會丟棄過期候選，不能以舊 session 覆寫現在作品。

舊資料庫名稱與原 store 不變。首次升級保存 `_pre-blueprint-*` 備份；作品櫃可看到「更新前備份」。新作會先保存原作；私人收藏是獨立快照，封存可還原，匯入另配 ID。單一完整骨架備份上限 10 MiB、收藏 256 份、育種 100 節點；到限制會提示備份，拒絕繼續膨脹，不靜默刪除。Undo 不跨瀏覽器重開，段落草稿 Undo 也是當次操作歷史。

## 01／02 往返與交換邊界

- **02 → 01**：按「帶到旋律畫布」，先保存再切入口。01 明示來源 BPM／長度，讓人確認伴奏角色；可信本地區段預勾，使用者仍可改。以來源速度建立新作品，或明確選保留當前速度並延長。實際 notes 直接播放，不從符號重編。
- **01 → 02**：按「回 02 配色」，預設只帶新旋律，保留原和聲作品；也能明選完整合奏。若帶完整合奏，所有原聲部視為固定來源；02 的參考勾選只影響推薦，不會刪掉其他聲部。
- **同源傳遞**：使用獨立 IndexedDB exchange cache，沒有外部服務；64 份滿額時明示失敗，可改 WMF 檔案，不刪既有素材。不同網域、port 或另一軌不能假設共享儲存。
- **WMF**：仍是 v0.1 melody，共同 schema 沒有變。實際 pitched notes、patch、strokes、未知 extension 為權威。`codex.harmonyContext` 只是私有已知區段 adapter，含具體事件 digest；事件或手動參考聲部改變、版本未知或自由曲線無法解釋時，回到估計／未知。不是完整和弦交換標準。
- **格式限制**：跨軌不承諾還原色格、鼓點、育種或 Wizard。WMF 使用 portable fallback；完整本軌專案才能還原上述編輯結構。MIDI 明示小數音高、滑音與音色近似，不含鼓點。WAV 可選鼓點，節拍器與候選永不輸出。單次最多 180 秒；另存選段有明確範圍與未知 metadata 引用警告，完整備份仍保留原作。

## 實際操作與檔案證據

測試 origin 為獨立的 `127.0.0.1:4278`，IAB。未操作正式站作品庫。最終視窗約 714px 寬，沒有據此宣稱真機手機通過。

- 1.2 前置互通：10 個原音符及筆觸一致，`roundtrip/ui-prerequisite-02-export.wild.json`。
- 五條新路線都已到保存／回工作室出口；spark 採配方／柔化／世界／安靜，melody 固定原旋律／變體／律動，taste 先盲聽再育種，story 三段與交界，experiment 單音驚喜。跳過也實際使用。`ui-verification.json`。
- 候選保留與重抽後重載，三張名字與勾選不變；完整引導備份下載、貼上匯入、另開新 ID 後三張仍一致且可採用。`roundtrip/ui-guide.blueprint-guide.json`。
- 私人收藏備份、複製、封存／還原、貼上備份、重載，三份獨立收藏都存在。`roundtrip/ui-library.blueprints.json`。
- 實際兩代育種，祖先與兩代名稱／親代可見；另一次雙親融合明確對齊、採用、備份，最後回到祖先。`roundtrip/ui-fusion.harmony.json`。
- 三個 8 小節段落，重排後復原、留白交界，以及另一輪平滑銜接；私人段落可加入再移除、中央段落力度 .8 可保存。`ui-journey.harmony.json`、`roundtrip/ui-journey-energy.harmony.json`。
- 實際 24 小節／84 BPM 旅程送到 01，24 個區段皆為已知；Enter 加一個新旋律音，105 音完整 WMF，旋律單獨返回 02 預覽為 1 音／0 色格，沒有重複伴奏。`roundtrip/ui-24bar-new-melody.wild.json`、`verification.json`。
- 183.06 秒循環：8 小節選段、96 BPM、24 小節旅程加 11 個原音；activeSources 維持 1、max 2，seek 後 stop 為 0，console errors 空。音訊位置與 wall clock 觀察差約 17 ms，但 DOM 診斷約每 100 ms 更新，不能當裝置延遲或主觀漂移測量。`loop-183s.json`。
- 截圖在 `screenshots/`。沒有錄下喇叭回送；WAV 是實際離線 renderer 輸出，與 UI 排程證據分開記錄。

## 38 項共同 Gate

Pass 表示表列證據範圍通過；Not tested 不以推測替代。尚未進行真機／另一 Agent／發起人主觀試玩，以下如實保留。

| # | 狀態 | 證據與範圍 |
|---|---|---|
| 1 | Pass | 78 基線回歸仍通過；舊 guide/model、色票、儲存及音訊測試保留；01／02 實際啟動。 |
| 2 | Pass | B01／B18，全 40 held／performance 真實渲染；recipes.json。 |
| 3 | Pass | B02；共同六骨架、P12／P19 時值、兩個實際低音階梯。 |
| 4 | Pass | B01／B03，逐格 PC、低音、範圍與 WMF schema。 |
| 5 | Pass | B02／B03／B16，G♯、B♭ 與半小節 Gm7／C7。 |
| 6 | Pass | B01／B09，模板 immutable、時間對齊、實際 notes 可編輯。 |
| 7 | Not tested | 已實際搜尋／試聽／套用／收藏；未對初次使用者計時，不能聲稱 10 秒目標通過。 |
| 8 | Pass | B09、實際三候選／保留重抽／重載；音序不同。 |
| 9 | Pass | B09／B17／B25、C01–03；原 reference notes／patch／curve／BPM 不變。 |
| 10 | Pass | B06 十工具均有具體差異、B08／B24 局部可採用。 |
| 11 | Not tested | 固定音色／mix、PCM peak／RMS 可核對；未做人耳響度匹配／美學聽辨，不把較厚聲音視為更好。 |
| 12 | Pass | B07／B23／B26／B28；實際 notes／時序／gain／patch 鎖定、超界選段拒絕。 |
| 13 | Pass | B08／B24、既有 History 測試；一次採用一筆、Redo 音符相同。 |
| 14 | Pass | B05／B27，不等聲部匹配、循環接縫、局部平滑不改其他段。 |
| 15 | Pass | B08／B29、UI 重抽及還原；revision 拒絕，不將候選寫入正式輸出。 |
| 16 | Pass | B10／B21；UI 重載／獨立快照／備份還原／封存復原，patch snapshot 凍結。 |
| 17 | Pass | spark／melody／taste 實際走完，taste 不先顯示名稱／色彩；P1 路徑亦實作。 |
| 18 | Pass | UI 返回／跳過／退出／重入／重載及完整備份；B29 新作品 revision 正確重設，不覆寫 Studio。 |
| 19 | Pass | 同 context 排他預聽、UI play/stop、loop 診斷無重疊 transport。 |
| 20 | Pass | B16／B17、實際純和聲旅程到 01 並繼續畫，24 已知區段。 |
| 21 | Pass | 前置 10 音實際往返與筆觸相等；UI 新音可再次返回 02，verification.json。 |
| 22 | Pass | B16／B19、既有 1.2 guide tests；事件改動／子集／自由曲線回退，不由符號重編。 |
| 23 | Pass | B09／B14／B20／B26；UI 來源速度／長度與角色預覽、明確選擇。 |
| 24 | Pass | B17／B19、roundtrip 兩共同 fixtures，無編輯 semantic equality 與未知 extensions。 |
| 25 | Not tested | 未與另一 Agent 實際互換本次新合奏，保持 pending。 |
| 26 | Pass | 既有 unknown/rich fallback tests、本期 fixture roundtrip；保留未知欄位，UI 明示 fallback；不宣稱私有模型跨軌相容。 |
| 27 | Pass | 原 validation tests、B10／B13／B25／B29：壞引用、版本、非法音高及匯入在切換作品前拒絕。 |
| 28 | Pass | A–F WAV／WMF、既有 MIDI tests／實際匯出；選段／聲部／鼓點／lossy 資訊明示。 |
| 29 | Pass | 具體 notes／performance 保存、UI 重開、原音訊 tests；107 項及 verification.json。不承諾裝置逐樣本相同。 |
| 30 | Not tested | 183.06 秒 loop／seek／stop／切換與資源計數已 Pass；系統睡眠／真機背景掛起與喇叭爆音聽辨尚未驗證，故完整 gate 不標 Pass。 |
| 31 | Not tested | IAB 窄視窗與鍵盤 Enter／輸入／焦點操作已測；真實手機、iOS Safari 與觸控未測。 |
| 32 | Pass | B13／B14／B26／B28；UI 兩代、雙親、祖先還原、完整備份，F01 tree。 |
| 33 | Pass | B12 前六張具體變化，選段與鎖定；UI「只換一個音」預覽及採用。 |
| 34 | Pass | B11／B27；D01–04；固定 patch／groove 控制，原旋律與骨架一致。 |
| 35 | Pass | B15／B24／B27／B28；24 小節 UI 重排／交界／力度／傳到 01，E01 合法時間。 |
| 36 | Pass | story／experiment 實際走到出口、回工作室保留採用結果。 |
| 37 | Not applicable | P2 DNA 統計／混搭未實作，不推斷喜好，也無隱性計數。 |
| 38 | Pass | A–F、manifest、62 WAV／102 WMF 渲染案例、可重跑指令、實際 UI／未測限制與本報告。主觀聽測仍未進行。 |

## 素材與重跑

- `recipes.json`／`recipe-verification.json`：40 組配方、實際 voicing／bass／movement、兩種渲染訊號。
- `recipes/P01…P40-performance.wav`、held／performance WMF、各自 `.harmony.json` 完整快照。held 的 40 次渲染有量測但不重複存 WAV；共同 A 額外有固定音色 held WAV。
- `common/A01…A06`：84 BPM、共同 Reference Soft portable patch、平塗、無鼓，每首精確循環兩次。
- `common/B01…B04`：P08 三和弦／七和弦／延伸／局部 E7；同速度、音色、長度與 bass，未個別正規化。
- `common/C01…C03`：reference 原 96 BPM／7680 ticks、notes／patch／gain 不變，伴奏明示 fit。
- `common/D01…D04`：P11 同骨架、84 BPM，四種世界差異是刻意控制變因，各附本軌專案。
- `common/E01-journey`：8／8／8 小節、84 BPM，約 68.57 秒樂曲＋release，中央一拍留白；`E01-with-new-melody` 是用真正 01 adapter 編譯三條新原創線的示例，非人類現場錄製。實際 UI 鍵盤新旋律另存於 roundtrip，沒有用生成示例冒充人類試玩。
- `common/F01-*`：祖先／兩代 WAV／WMF、tree 專案、首格 whole lock／末格 bass lock。
- `manifest.json`：每案 tempo／length／具體和弦／patch portable／mix／seed／方法／peak／RMS／鼓點／限制。
- `verification.json`、`ui-verification.json`、`loop-183s.json`、`unit-results.txt`：工程與實際 UI 證據。

```sh
node --test tests/*.test.mjs
# 107 passed, 0 failed
node scripts/evaluate-blueprints.mjs
# 102 WMF/render cases, 62 WAV files, maximum float peak 0.2012677639722824
node scripts/verify-blueprints.mjs
# 62 PCM peak/RMS checks, 40 saved projects, UI 24-bar known context/new melody, two-parent snapshot
node scripts/build.mjs
node scripts/build-pages.mjs
# only builds local dist/ and _site/; does not publish
```

## 留給下一階段

人耳音色／音量與「想再聽一次」的判斷、發起人 15–30 分鐘自然創作、另一軌雙向素材交換、真機 Safari／iPad／手機、裝置延遲及系統背景恢復仍待實測。未以客觀 peak／RMS 取代這些結論。數百個音色或長旅程仍可能觸及共同 128 tracks／patches／note 數上限，會明示拒絕；本期沒有虛構更大的共通能力。

未來可在版本化 template registry、具體事件 alchemy candidate、HarmonyContext adapter、獨立收藏 snapshot 與 lineage 節點之上新增配方／分析；不需改 01 編譯器或依賴舊演算法重建已接受作品。人耳選擇仍是創作的決策來源。
