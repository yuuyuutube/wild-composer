# MELODY PAINT｜旋律畫布

WILD COMPOSER 的第一件作品，Codex 獨立軌。直接畫、聽、改、帶走自己的旋律。純本機 Web，無帳號、無後端、無遙測、無 CDN、無付費服務。只在本資料夾實作，未改共同契約或另一軌。

## 啟動

需要 Node.js 22 或更新版本；沒有第三方依賴，不必安裝套件。

```sh
cd /Users/yoyohuang/dev/yuuyuutube/wild-composer/codex
node scripts/serve.mjs
```

開啟 <http://127.0.0.1:4273>。請用 HTTP 啟動，勿直接雙擊 HTML；ES modules、Worker 與 schema 讀取需要同源 HTTP。伺服器只綁定 127.0.0.1。

```sh
node --test tests/*.test.mjs
node scripts/build.mjs
node scripts/evaluate.mjs
node scripts/verify-deliverables.mjs
node scripts/serve.mjs --dist
```

若有 npm，也可以使用 `npm run dev`、`npm test`、`npm run build`、`npm run evaluate`。此環境沒有 npm，以上 Node 命令已實際執行。更換連接埠：`PORT=4274 node scripts/serve.mjs`；不同 origin 有不同作品庫。

`dist/` 可直接放到任何靜態 HTTP/HTTPS 主機或子路徑，保留目錄結構及 `.mjs` 的 JavaScript MIME type。GitHub Pages 發布網址為 https://yuuyuutube.github.io/wild-composer/codex/；試聽室位於同一路徑的 `evaluation/`。

## 先這樣玩

1. 在空白畫布由左向右畫。畫高一點就聽到高音；留白就是休止。
2. 鉛筆形成清楚的音符，同音連成長音；毛筆形成連續滑音；噴槍形成可重現的小顆粒。
3. 按播放；切換聲音顏料。同一筆刷可以使用十種不同的加法合成音色。
4. 選取／移動：拖音符改時間與高低；拖尾端改長度。也可用下方音符列表與數值編輯。框選後可以預覽倒影、移調、變輕，喜歡才套用。
5. 加一個圖層畫另一句。圖層設定可改名稱和音量。
6. 「帶走旋律」下載 WMF 供重開、WAV 供聆聽、MIDI 供其他音樂軟體。

設定內可調音階色票、起點、音高與時間吸附、速度、長度、音域、縮放、力度、顆粒密度與散布、節拍器、局部循環。切模式與換視窗只影響後續操作，不重算舊旋律。

鍵盤：畫布方向鍵移動游標、Enter 加音；選取模式 Tab 輪選音符、方向鍵移動選取音符（Shift 為微分音）、Delete 刪除。Space 播放、Esc 停止、⌘/Ctrl Z 復原、⌘/Ctrl Shift Z 重做。輸入欄內不攔截文字快捷鍵。

## 能力與取捨

| 範圍 | 狀態 |
| --- | --- |
| P0 創作循環 | 實作：三模式、三筆刷、十音色、編輯、100 筆歷史、Transport、儲存重開、WMF/WAV/MIDI、鍵盤、響應式 |
| P1 | 實作：最多 8 個新建圖層、全圖層編輯與獨立音色/音量、框選、複製、局部變化前後試聽與確認、局部循環、三份示例、十音色比較 |
| P1 延後 | solo/mute 快捷控制（目前可用圖層 gain=0）、時間拉伸整個選區、人性化、額外音樂筆刷、持續背景根音、自訂音集合 UI |
| P2 | 實作筆壓記錄與離散筆刷力度響應；其餘不擴張 |

十種音色以泛音比例與線性 ADSR 設計，全部直接符合 portable 定義；沒有私有 DSP，因此本軌即時與 WAV 用同一合成結果。音色是原創合成質地，不宣稱真實樂器擬真。主觀音質仍待人耳聽測。

即時畫筆是獨立、平滑更新的預聽 voice；完整播放以 Worker 渲染快照，再用 AudioBufferSourceNode 按音訊時鐘排程。播放中編輯會暫停。循環尾音可與下一輪自然重疊；停止以短漸弱釋放。背景／音訊暫停時需要手動恢復，避免恢復後突然續播。

## 檔案與資料

- IndexedDB：`wild-composer-codex-v1`，自己的 origin／命名空間。輸出可攜檔才能跨來源交換。錯誤會顯示「儲存失敗」，不假裝成功。儲存不可用而換作品前會先下載原作備份。
- WMF：共同 `0.1.0`、PPQ=960、浮點 pitch、pitchCurve、原始點序與未知 extensions 原樣保留；JSON Schema 及額外語意先驗證，匯入預覽後另存新作品。
- WAV：44,100 Hz、PCM 16-bit、單聲道，完整首尾休止與必要 release tail。預設固定 master=.28，聲部 gain、力度、patch gain 皆保留；監聽音量不改輸出，節拍器不輸出。
- MIDI：SMF format 1、PPQ=960、tempo、分軌、力度、CC7、note on/off、結尾休止。小數音高取最近半音；有滑音／微分音時先提示。合成音色不保存於普通 MIDI。
- 匯入最多 10 MiB／10,000 notes／100,000 stroke points；單次音訊渲染最多 180 秒，超出清楚拒絕而不改 WMF。新建長度 1/2/4/8 小節。
- 圖層音量 0 會連同音符保留並忠實輸出；此版本無獨立 mute 狀態。匯入最多 128 軌，可逐軌編輯，新建上限 8 軌。普通 MIDI 僅 15 個非打擊樂 channel，多於 15 軌會重用 channel。
- 自動儲存有 300ms debounce；關閉前建議等待「已存於本機」或下載 WMF。未提供跨重開的 Undo 歷史。

## 交付與驗證

`evaluation/`：兩份 fixture roundtrip、十份相同 lead 音色 WAV、三份示例 WMF/WAV/MIDI、真實 UI 的 `cross-import.wild.json`、UI 下載 WAV/MIDI、桌面／手機／平板／變化預覽截圖、音訊量測。

`docs/TEST-REPORT.md` 記錄逐 Gate 證據與未測；`docs/DECISIONS.md` 說明設計、DSP、筆刷與架構；`docs/CORE-API.md` 說明後續 CHORD PALETTE 可沿用的介面。開發用實際瀏覽器驗證頁在 `/tests/browser.html`，不包含於部署 build。

尚未驗證：真機 iOS Safari、iPad Pencil、實際耳機/喇叭主觀聽測、另一軌雙向互通；未以 Chromium 尺寸模擬冒充真機測試。

## GitHub Pages 發布

原始碼保存在 repository 的 `main`，靜態網站保存在 `gh-pages`。GitHub Pages 設為從 `gh-pages` 根目錄發布。這條路徑不需要 Actions workflow 授權。

本機重現發布產物：`node scripts/build-pages.mjs`，產物為 `_site/`。發布：`node scripts/deploy-pages.mjs`（需要已登入且具 repository 推送權限的 GitHub CLI）。原始碼變更須先 commit / push 到 main，再執行發布。

部署會在暫存 checkout 更新 `gh-pages`，不切換工作區分支；只替換網站的 `codex/` 子目錄，保留其他軌道與既有首頁，且不使用 force push。主作品及試聽室都放在 `codex/` 子路徑；首次發布的網站根目錄導向此作品。

## Phase 1.1 增量版（本機開發）

沿用原作品庫與 WMF，無資料庫升版、清空或音符重編譯。本增量版透過既有 gh-pages 流程發布至 `/wild-composer/codex/`，保留根目錄雙軌入口與 Claude 版。

- 「給我靈感」：十種短樂句性格，先以虛線預覽；只聽一筆或放進作品聽，再決定留下、重抽或取消。位置、長度、音色與力道放在可展開的設定內。
- 「蓋個印章」：主角、背景、裝飾、結構各四種。背景／裝飾會建議獨立圖層；一次採用與附帶建軌可一起 Undo。可明選疊加／取代。採用後直接使用原有音符編輯器修改。
- 「律動夥伴」：六種風格方向，保守音量，可只播鼓點邊畫；切換設定會暫停，手動重播生效。節拍器有電子、木質、心跳與無聲拍點，沿用原來節拍器音量控制。
- 「音樂底稿」：八種不發聲的四區構圖提示，開關不改音符。語境磁力只作用新候選的音域與疏密；原來的音階與拍點吸附獨立保留。
- 圖層設定新增靜音／獨奏。聲部狀態保存在 `track.extensions['codex.mix']`，播放與 WAV 尊重此狀態；普通 MIDI 仍輸出旋律事件與 track gain，沒有保證還原此私有監聽狀態。
- WAV 預設不含鼓點，勾選「包含目前鼓點」才混入。節拍器、未採用候選與底稿提示永不匯出。

新增對照素材與限制見 `evaluation/phase-1.1/README.md`，試聽入口 `/evaluation/phase-1.1/`。

```sh
node --test tests/*.test.mjs
node scripts/evaluate-phase11.mjs
```

本輪未完成的 P1：私人印章永久收藏庫、野生骰子、和聲／句子／呼應磁力的獨立控制、更多鼓組變體及底稿示範筆畫；P2 未實作。接續／回應／裝飾／變奏已有基礎上下文處理，仍需聽測與精修。

## 圖像選項與自訂控制項

印章、靈感性格、底稿、鼓點等改為SVG選擇盤，點圖卡選用，點「試聽」只聽固定參考；關閉不改作品。長度與縮放使用分段選擇，音符列表支援搜尋。所有select可視介面、radio/checkbox及通知/確認框均為站內自訂樣式，保留鍵盤與焦點操作。既有音樂資料及DB不變。驗證與截圖：`evaluation/ui-controls/TEST-REPORT.md`。
