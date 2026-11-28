# 實際測試報告

測試日期：2026-11-28（Asia/Taipei）。實作：Codex 軌 1.0.0。

## 環境與重現

- macOS 本機；Node v24.22.3；系統 Python 3；Codex in-app Chromium 158。AudioContext 實際為 48,000 Hz；合成／WAV buffer 為 44,100 Hz。
- 無第三方 Node dependencies；本環境沒有 npm，因此直接使用 Node 命令。
- 預覽 origin：`http://127.0.0.1:4273`；同時驗證 build 子路徑 `/dist/`。伺服器只綁定 loopback，交付前停止。
- 核心測試：`node --test --test-reporter=tap tests/*.test.mjs > evaluation/unit-results.tap`，**22/22 PASS**。
- 交付驗證：`node scripts/verify-deliverables.mjs`，11 WMF / 20 WAV / 20 MIDI 全部合法，UI 往返與 UI WAV 精確匹配；`evaluation/deliverable-verification.json` 記錄結果。
- 建置：`node scripts/build.mjs`，PASS；音訊樣本：`node scripts/evaluate.mjs`，PASS。
- 瀏覽器真實 UI 用 CUA 操作，未用程式直接植入作品。瀏覽器整合頁 `tests/browser.html` 真正建立 AudioContext、Worker、BufferSource、IndexedDB；不是 audio mock。
- `evaluation/browser-results.json` 保存 10 項快速驗證與兩分鐘 loop；`browser-final-quick.json` 保存最後版本 15/15 項快速回歸，包含獨立預聽池、預聽回收與 Worker 中止。

## 必要 Gate

PASS 表示以下列出的實際範圍通過；不表示所有瀏覽器或硬體。整項仍有關鍵未測時列 NOT TESTED，並在證據欄分開說明已驗部分。沒有已知未修復的 FAIL。

| Gate | 結果 | 證據及實際範圍 |
| --- | --- | --- |
| G01 初次使用／啟動聲音 | PASS | 空白直接畫、實際 AudioContext running、播放狀態與 6 個音符，`initial-desktop.jpg`、`cross-import.wild.json` |
| G02 上下坡／水平／點 | PASS | 真實 UI 上坡、自由滑音；純函式下降、水平延長、單點、垂直、邊界檢查 |
| G03 留白 | PASS | 真實兩筆分開；render 最早音符之前逐 sample 為 0，完整 lengthTicks 保留 |
| G04 快慢／DPI／resize | NOT TESTED | sparse/dense 同座標離散結果相等；三尺寸切換不改音符；不同實體 DPI／裝置的同手勢比較未測 |
| G05 三模式 | PASS | 溫室→無重力實際創作；半音／scale／off 純函式與小數音高曲線測試；UI 切模式保留第一筆 |
| G06 三筆刷／seed | PASS | 三種事件行為、固定 seed 結果相等；`brush-pencil/ribbon/spray` WMF/WAV；原始點序與反向 last-pass-wins |
| G07 音色 | PASS（工程） | 十種 patch 可用、保存、真實 buffer 試聽；十份同 lead 比較 WAV；人耳質地喜好 NOT TESTED |
| G08 局部編輯／取消 | NOT TESTED | UI 數值修改與 Undo、框選變化取消已驗；滑音左右邊界裁切與 source 保留單測 PASS；實體 pointercancel、拖出視窗與 pen 中斷未測 |
| G09 Undo/Redo | PASS | 核心 30 次、瀏覽器內 30 次 draw/erase/undo/redo，seed 結果不重抽；UI 修改單音再復原 |
| G10 Transport | PASS | 真實快速 play/stop 20 次、pause、seek、stop、context suspend；兩分鐘循環 241 輪，Stop 後 sources=0 |
| G11 儲存與作品庫 | PASS（測得範圍） | UI 改名下載與 reload 重開、作品庫保留原作、建立圖層後 Undo 再用鍵盤加音；IndexedDB roundtrip 與錯誤 Promise；刪除前確認已實作，未刪使用者作品作測試 |
| G12 共同素材 | PASS | 兩份檔案經 UI chooser→預覽→開啟，2 軌、9/4 音符、原音色／曲線保留；播放啟動 |
| G13 WMF 往返 | PASS | 兩份 fixture 五次往返；UI 下載的 `*-ui-roundtrip.wild.json` 與共同原檔物件深度相等，含未知 extension 與 strokes |
| G14 不合法檔保護 | PASS | malformed JSON、未知版本、非法結構／引用／curve／時間／ID 單測；UI 匯入 invalid curve 清楚顯示錯誤且原作 6 音不變 |
| G15 WAV | PASS | Node／Worker 實際合成；UI 下載 `ui-export.wav` 與 `cross-import.wav` byte 相等；Python wave 獨立解析全部 WAV；見 audio-metrics.json |
| G16 MIDI | PASS | 獨立 parser 檢查 SMF header、960PPQ、tempo 625000µs、tracks、note-on/off、velocity、CC7、end rest；UI 微分音提示後下載 |
| G17 鍵盤／觸控／捲動 | NOT TESTED | 實際鍵盤 Enter 加音、列表／數值編輯、快捷鍵路徑；手機局部 scroll 容器尺寸驗證；實體 touch、多指與 Pencil 未測 |
| G18 行動／背景／減少動態 | NOT TESTED | 1440×900、390×844、1024×768 截圖；390 頁面寬 390，canvas scrollWidth=520/clientWidth=357；context suspend 整合 PASS；真機 Safari、OS sleep、文字放大／reduced-motion 實機測試未做 |
| G19 建置與部署 | PASS（本機靜態） | build 成功；實際以 `/dist/` 子路徑開啟與操作，JS/CSS/schema/Worker 路徑有效；觀察到的主頁 console error/warn 為空；未遠端部署 |
| G20 雙軌交叉匯入 | NOT TESTED | 未讀取／修改另一軌，未取得正式對方交換產物。已提供真實 UI 的 cross-import 供下一輪雙向驗證 |

## 真實音訊量測

`audio-metrics.json` 記錄每份檔案 sample count、sample rate、peak、dBFS、時長與檔案大小。共通 reference/free-pitch 都是精確 5 秒音樂片段，最後實際 release 均落在片段內，因此 WAV 亦為 5 秒，沒有多加整段尾音。十音色中的月霧尾音超過片段，為約 5.10626 秒。

| 素材 | WAV 秒數 | peak normalized |
| --- | ---: | ---: |
| melody-reference portable | 5 | 0.051133 |
| free-pitch portable | 5 | 0.037798 |
| 十種自家音色比較 | 5–5.10626 | 0.103259–0.173930 |
| 原創 example-1 / 2 / 3 | 10 / 8.27587 / 10 | 0.103734 / 0.112949 / 0.089222 |
| UI cross-import | 10 | 0.087976 |
| 200 音重疊壓力素材 | 2.5 | 0.975070 |

真實 sine buffer 零交叉測試涵蓋 440Hz、880Hz、約 452.893Hz，誤差在取樣窗允許的 2Hz 內；tick→seconds 精確基準 960=.625s、7680=5s。所有驗證 buffer 均 finite，無 NaN/Infinity、無非預期 clipping，包含首段休止；尾音長度依真實 note-off 與 release 計。

兩分鐘測試使用 120 BPM、960 tick 循環，AudioContext 經過 120 秒：241 次排程（含 lookahead 的下一輪），maxSources=2、停止後0。畫面與音訊時鐘採樣差異檢查最大 10.24 ticks（約 5.33ms @120BPM），這是讀取時鐘時刻不同的程式量測，**不是耳機輸出與實際螢幕的硬體延遲測量**。

## 實際 UI 交付

`cross-import.wild.json`：兩次真實滑鼠拖曳，第一筆溫室鉛筆、第二筆無重力毛筆；6 notes、2 strokes、首尾與中間留白、小數 pitch、非格點時值、portable patches、namespaced extension。title「畫室裡的兩道風」經 input 保存修正後重新下載核對。

截圖：`initial-desktop.jpg`、`created-desktop.jpg`、`mobile-390.jpg`、`tablet-1024.jpg`、`advanced-variation.jpg`。都是實際頁面截圖，無合成 mockup。

最後一輪修正：名稱保存時機、Undo 移除圖層後的 active track、匯入專屬色票顯示、窄畫面音量、對話框內錯誤訊息、毛筆靠齊時間後超出端點時的保持音高、取消準備時釋放 Worker、單點快速手勢與完整包絡預聽。相關範圍已回歸；兩分鐘 loop 後僅修改預聽池與 Worker 中止處理，未重跑相同兩分鐘等待。

## 未測與限制

- 沒有用人耳、耳機／喇叭評估美感、音色平衡、是否過尖或想重聽；請在試聽室用相同設備比較。數字不能替代聽感。
- 真機 iOS Safari／iPad Pencil、壓力感應硬體、快速手勢跨裝置對照、實體 pointercancel、不同 DPI、OS sleep 復原未測。
- 配額真的耗盡、瀏覽器私密模式、惡劣 CPU 負載未做；已驗儲存 transaction 拒絕會傳回錯誤，介面有錯誤與下載備份路徑。
- 未做正式無障礙讀屏或文字200%放大評估，只有 semantic controls、鍵盤替代和焦點樣式實作；不宣稱 WCAG 認證。
- 普通 MIDI 不保留滑音／精準微分音／合成 patch；多於15軌重用通道，可能有 MIDI 播放器的同音衝突。
- Python jsonschema 不在此環境，未執行該套件；本軌共享 schema keyword validator 與語意測試通過，schema byte hash 與共同原檔相同。
- 依規格未自行做另一軌設計比較、push、merge 或遠端發布。

## 下一輪手動驗收

1. 真機開啟本機／靜態站，以 touch/Pencil 做 T1–T4；測頁面外捲動、畫布橫向捲動、取消手勢與背景恢復。
2. 用舒適音量聽十色與三份示例，寫下喜歡／不喜歡及想改的聲音；不要用 peak 大小選勝負。
3. 在兩軌各備份作品，互相匯入 `cross-import.wild.json`；播放、再匯出並比較共同欄位與 extensions。這一步完成才可將 G20 改 PASS。
