# MELODY PAINT Phase 1.2 驗收與遊玩說明

本次交付為可獨立遊玩的 P0，以及優先的 P1 即興 take／局部修整。沿用 01、1.1、02 引擎和音色；不修改 WMF schema、另一軌、舊 IndexedDB 名稱或已有作品。2.1 的完整進行圖書館沒有提前實作。

## 分階段結果

- S1：讀取既有 02 和聲單獨／合奏實際輸出。手動角色選擇；完整來源 snapshot；鎖定伴奏；BPM／長度差異顯示；新作品或明確延長。ID 碰撞拒絕合併，不猜測未知引用。
- S2：七張具體音符伴奏卡、平塗／雨落、獨聽／與旋律試聽／停止／採用，隨機卡短期不重複。新伴奏卡明示適配目前長度。來源 provider 為 `harmony-context.mjs` 的本地區段，可由未來 2.1 提供合法新資料，不改畫布。
- S3：四種導引、核心音 overlay、目前區段高亮、顯示與吸附分離、可隱藏音名。半開區間、非調內音、未知曲線 fallback、長音保留；骰子及印章新增原型／和聲適配比較。
- S4：邊播邊畫透過 Worker 準備後續循環 buffer，不重啟音訊時鐘。更新取消舊 Worker、忽略過期結果；Undo／Redo 也更新音訊快照。固定旋律的多張伴奏預聽不提交專案。旋律／合奏 WMF、WAV、MIDI。
- S5：音訊時鐘即興錄製、按住 Enter 或指標輸入、跨 loop 曲線分段、再聽／留下／丟掉 take、新聲部疊錄、整個 take Undo。選取區域的保持原音／貼近色帶／連續滑動候選，接受才變更。

## 實際操作證據

本機獨立測試 origin `127.0.0.1:4278`，使用 IAB、1280px 畫面，未操作正式網站作品庫。

1. 七張卡逐一按「單獨聽」，等待 Web Audio 播放狀態後停止；套用深夜散步。實際聲音排程啟動／停止已觀察，沒有以工具操作代替人耳美學評分。
2. 開啟邊播邊畫，Enter 新增音符 20 → 21，主播放仍顯示暫停；另一次真正拖筆 29 → 32，播放未中斷。新聲音使用後續循環，渲染若趕不上已排程起點，可能再晚一輪。最終 Undo／Redo 實測 33 → 32 → 33，兩次皆維持播放狀態，console 無 error。
3. 真正錄製 Enter take，留下後 21 → 22，一次 Undo → 21。另一 take 再聽前後專案始終 28 個音，丟掉後仍 28；停止與取消會釋放預聽聲。離開畫布／失焦會安全結束錄製，完整 take 留待選擇。
4. 實際 02 合奏 `01-reference-clear.wild.json` 經貼上 UI 驗證；Lead／Reply 不選為和聲，手動選八個和聲聲部；來源 96 BPM／7680 ticks、原專案 96 BPM／15360 ticks 差異有顯示；建立新作品後保留 27 個音，新增 Enter → 28，實際按 WMF 下載。
5. 真正下載的合奏及旋律單獨 WMF 已保存於 `roundtrip/ui-*.wild.json`；原 27 個音、前 10 個 tracks、patches、strokes、未知 extension 及來源快照精確比對通過。旋律單獨為 10 個音／3 聲部，沒有八個伴奏聲部。見 `roundtrip/ui-semantic-diff.json`。
6. 重新整理後伴奏、導引與已接受旋律重現；四種 SVG 插圖選項實際選擇，沒有原生 select 外觀。控制台觀察未見 error。`guide-options.jpg` 是實際介面截圖。

## 自動驗證

`node --test tests/*.test.mjs`：78 項通過（原有 63 項 + 本期 15 項），零失敗。見 `unit-results.txt`。`node scripts/build.mjs` 通過，新的 import 路徑保持可在子目錄部署。既有 `verify-deliverables.mjs` 通過；其輸出引用的是舊階段證據，不把裡面的舊計數當成本期驗收數。

本期測試涵蓋七卡兩種演奏、3839/3840/7679/7680、G♯／B♭、四強度、無重力／長音、不確定曲線、無和聲時原編譯、來源不變、角色、碰撞拒絕、context 候選、單次與多次 loop wrap、選取修整和更新 Worker 競態。後者是可控時鐘單元測試，不是假稱實際裝置長時間測試。

| Gate | 證據／狀態 |
| --- | --- |
| G01 | 舊測試回歸；disabled／無區段沿用原 compile；實際舊 02 合奏載入 |
| G02 | 七卡兩演奏合法，自動測試；七卡 UI 真正啟播／停止；深夜散步 UI 套用 |
| G03 | 02 和聲單獨輸出經 production import domain 往返；原 18 個音不變；原生檔案 picker 自動化未完成 |
| G04 | 02 合奏 UI 手選角色、全部來源聲部保留、實際播放／下載；27 → 28 |
| G05–G06 | 小節窗估計／分解和聲／微分音 unknown 測試；UI 明示估計；不是原和弦辨識保證 |
| G07–G10 | 精確邊界、落點 tick、借用音和無和聲 fallback 自動測試；所有繪畫採落點而非播放頭 |
| G11–G14 | 四結果相同輸入素材；自由／長音／原資料不變測試；UI 模式可獨立選 |
| G15–G17 | 原 1.1 候選／採用／失效測試及本期和聲 context；私人原型不改寫；新增取消適配比較 |
| G18 | 沿用單一 AudioContext；buffer 更新不動 started／nextCycle 競態測試；本期未做長時間裝置漂移實測 |
| G19 | 實際 Enter 及拖筆後播放持續；更新快照用於後續循環 |
| G20 | 個別 mix 與 guide 狀態獨立保存／載回；設定變更走 Undo；未逐一完成所有裝置組合 |
| G21 | library 單聽／合奏預覽只用 clone；套用才提交，重新開始播放有文字說明；每卡合奏固定目前 tempo、長度和旋律 |
| G22–G23 | 差異 UI；不裁原旋律；延長與碰撞拒絕測試；非整小節沿用共用驗證 |
| G24–G25 | 舊 fixtures semantic roundtrip、版本／引用／超限測試；本期來源／ID 不變比對 |
| G26 | 真正 UI 旋律與合奏匯出通過原驗證；02 → 01 已操作；01 → 02 的 UI 重匯尚未操作 |
| G27 | portable fallback 提示與未知資料保存；另一 Agent 跨軌未測 |
| G28 | 13 組實際 WAV + WMF；三範圍基準、有限值／長度／peak／RMS；不含節拍器或候選；尚無人耳削波／音漏評分 |
| G29 | 原 MIDI 回歸測試通過；原小數／滑音近似確認保留；未另做外部 DAW 驗收 |
| G30 | 真正刷新載回本機專案；保持原 storage 名稱；未接受 take 是暫存，不跨重開保存 |
| G31 | 鍵盤、指標實際操作；有文字與 SVG；觸控實機未測，viewport override 回傳仍 1280px，未把它冒充 390px 驗收 |
| G32 | 七卡啟播／停止、錄製停止／取消操作與空 console；來源釋放機制沿用短 fade；裝置中斷／Safari 未實測 |
| G33 | 真正 take 保留／Undo／再聽／丟棄；多次 loop wrap 自動測試；實際跨多輪拖奏與延遲校正未測 |
| G34 | 選區修整資料／時間／未選音不變自動測試；原候選採用／Undo 流程；尚未逐一 UI 聽測全部三候選 |

## 聽測素材

執行 `node scripts/evaluate-harmony-guide.mjs` 可重建。`index.html` 是試聽室；`manifest.json` 記錄配方區段、聲部／patch／gain、BPM、ticks、方式、seed、peak 和 RMS。WAV 為同一 portable engine、44.1kHz mono PCM16、master .28，沒有逐檔正規化，最高 peak 約 0.1449，均有限且小於 1。

- reference-plain：共同 fixture 完整不動。
- reference-pop／royal／city：同一 fixture、同音色／力度／速度；只將新增伴奏明示分成與來源長度相合的四格，不截原旋律。
- backdrop-only：實際和聲單獨 WMF／WAV。
- guide-strong／flow／wild／free：相同 `shared-input.json`，四小節 84 BPM、Fmaj7–E7–Am7–C7，相同音色與增益；有接近 G♯／B♭ 的筆畫、跨和聲長滑音與留白。
- groove-on／off：同一合奏、Midnight Jazz、volume .28、swing .08，差別只有音訊鼓點；WMF 設定仍可編輯。
- originals：原創稀疏問答與含小數 pitch／曲線的跨和聲滑音；由腳本生成，沒有冒充真人即興作品。
- roundtrip：保留兩份實際既有 02 輸出、production 01 加旋律結果及 semantic diff；另有真正 UI 下載版。

## 已知邊界與後續 P1

沒有可信 metadata 時用小節窗口，因此同小節多個和聲可能合成一個估計音群；可重選參考聲部或關閉導引，尚無區段邊界編輯。未提供完整三層樂理評分，只畫可確認的核心音提示。無重力始終不強制和聲吸附。

即興使用實際 AudioContext 時間，未校正裝置／輸入延遲，無預備拍、自動刪除上一回合或量化 UI。以完整 take 留下／丟掉及新聲部疊錄為本期範圍；編輯專案後舊待選 take 會被拒絕，須丟掉重錄。選區跟隨提供保持／貼近／滑動，尚無獨立鎖單音 UI 或明確分段候選。

場景收藏、完整區段微調、秒數時間縮放、跨工具一鍵捷徑、進階移調和更多演奏方式未做，保留為後續 P1。另一軌、Safari／iOS／觸控、實際裝置長循環與人耳音樂美學評分未測。檔案 chooser 的 `setFiles` 工具兩次失效；產品原檔案入口保留，本期實際 UI 匯入以貼上相同 WMF JSON 完成。

本次未 commit／push／發布；僅完成工作區實作、build 與驗收素材。
