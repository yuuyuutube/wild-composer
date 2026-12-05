# MELODY PAINT｜旋律畫布

WILD COMPOSER 的第一件作品，Codex 獨立軌。直接畫、聽、改、帶走自己的旋律。純本機 Web，無帳號、無後端、無遙測、無 CDN、無付費服務。只在本資料夾實作，未改共同契約或另一軌。

## 啟動

需要 Node.js 22 或更新版本；沒有第三方依賴，不必安裝套件。

```sh
cd /Users/yoyohuang/dev/yuuyuutube/wild-composer/codex
node scripts/serve.mjs
```

開啟 <http://127.0.0.1:4273>。ES modules、Worker 與 schema 讀取需要同源 HTTP。若直接開啟 HTML，「開啟本機網站預覽」會連到預設的 4273 埠並保留目前頁面與錨點。伺服器只綁定 127.0.0.1。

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

即時畫筆是獨立、平滑更新的預聽 voice；完整播放以 Worker 渲染快照，再用 AudioBufferSourceNode 按音訊時鐘排程。一般播放中編輯會暫停；Phase 1.2 的「邊播邊畫」在後續循環更新而不重啟時鐘。循環尾音可與下一輪自然重疊；停止以短漸弱釋放。背景／音訊暫停時需要手動恢復，避免恢復後突然續播。

## 檔案與資料

- IndexedDB：`wild-composer-codex-v1`，自己的 origin／命名空間。輸出可攜檔才能跨來源交換。錯誤會顯示「儲存失敗」，不假裝成功。儲存不可用而換作品前會先下載原作備份。
- WMF：共同 `0.1.0`、PPQ=960、浮點 pitch、pitchCurve、原始點序與未知 extensions 原樣保留；JSON Schema 及額外語意先驗證，匯入預覽後另存新作品。
- WAV：44,100 Hz、PCM 16-bit、單聲道，完整首尾休止與必要 release tail。預設固定 master=.28，聲部 gain、力度、patch gain 皆保留；監聽音量不改輸出，節拍器不輸出。
- MIDI：SMF format 1、PPQ=960、tempo、分軌、力度、CC7、note on/off、結尾休止。小數音高取最近半音；有滑音／微分音時先提示。合成音色不保存於普通 MIDI。
- 匯入最多 10 MiB／10,000 notes／100,000 stroke points；單次音訊渲染最多 180 秒，超出清楚拒絕而不改 WMF。新建長度 1/2/4/8 小節。
- 圖層音量 0 會連同音符保留並忠實輸出；圖層設定已有獨立 mute／solo，Phase 1.2 的伴奏另有群組控制。匯入最多 128 軌，可逐軌編輯，新建上限 8 軌。普通 MIDI 僅 15 個非打擊樂 channel，多於 15 軌會重用 channel。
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

## 02 CHORD PALETTE｜和聲調色盤

獨立入口：[http://127.0.0.1:4273/02-chord-palette/](http://127.0.0.1:4273/02-chord-palette/)。沿用上面的 `node scripts/serve.mjs`，不必安裝依賴。本輪僅本機開發，尚未發布。

先點色票聽，再選時間格並「採用到這一段」。在混色區換排列、逐音升降或精確輸入小數高度，試聽後採用。沒方向時用三張上下文候選或八種音樂底稿。原旋律／和聲／合奏可以來回比較；「試玩一段」會明示載入共同原創旋律，不自動摻入新作。

25 張色票、七種演奏方式、六款既有鼓點；私人色票保存實際音群／音色／演奏設定。最多三套配色快照可命名、試聽、整段或局部採用，切換從同一片段明確重播。尚無第二條和聲帶、連續 morph、分項磁力、空間效果或自動辨識匯入和弦語意；不以畫面暗示未做的能力。

02 IndexedDB 為 `wild-composer-codex-harmony-v1`，和 01 的 `wild-composer-codex-v1` 完全分開。`projects` 保存作品和 `_session`；`swatches` 保存與來源作品獨立的私人色票。專案備份格式 `codex-harmony-project` v1，包含原旋律、具體音符、色格、配色快照、鼓點及私人色票快照。私人色票另可備份為 `codex-harmony-swatches` v1。匯入備份不覆寫現有收藏，衝突另配 ID。Undo 不跨重開保存。

01 的 `.wild.json` 匯入後鎖定原資料，不量化、不重畫、不改音色。WMF 仍為原共通 melody 0.1.0；新增實際和聲／低音多聲部，原 ID、曲線、未知 extensions 保留。無編輯匯出語意一致。和聲單獨輸出無旋律私有 metadata；普通多聲部 WMF 匯回 02 作完整參考，不猜測其和弦編輯模型。要恢復色格請用專案備份。可把合奏 WMF 匯回 01 繼續畫；後續 Phase 1.2 已加入「以和聲為語境」導引，2.1 再提供本地已知區段 adapter。

WAV 同用既有 Worker／純加法 renderer，44.1kHz PCM16 mono、master .28，保留首尾休止與必要 release；可明選鼓點，不含節拍器／未採用試色。MIDI 為實際音符多軌輸出，對滑音／小數音高與原音色有損，介面明示。單次渲染上限 180 秒，輸出仍經原 schema 與語意驗證。和聲多格可能觸及共通 128 tracks／patches 上限，會拒絕操作，不無聲丟資料。

聽測入口：`evaluation/02-chord-palette/index.html`。包含全部 00–10 共同對照、三份和聲單獨 WMF、兩件實際 UI 操作的原創作品、完整專案、MIDI、manifest 量測。主觀人耳藝術評價、真機 Safari／iPad 及另一軌互傳仍需後續實測；瀏覽器出聲操作與客觀 PCM 檢查不等同主觀聽測通過。

```sh
node --test tests/*.test.mjs
node scripts/evaluate-harmony.mjs
node scripts/build.mjs
```

生成聽測會要求 `originals/` 裡已有實際瀏覽器匯出的兩件作品與備份，缺少時失敗，絕不偷換成腳本作品。完整 Gate 與限制見 `evaluation/02-chord-palette/acceptance.md`；設計研究見 `docs/CHORD-PALETTE.md`。

## 新增：引導創作模式（兩條路線）

在 02 頁面按「帶我完成一段音樂」或「開始引導創作」。自由工作室仍保留全部功能。

- **逐格陪我創作**：選起點 → 找第一個聲音 → 一段一段接下去 → 選發聲方式 → 選鼓點或安靜 → 命名保存。
- **先聽三段，再帶我修改**：同一旋律、同音色／速度，先試聽三套具體和聲 → 保留一套 → 局部改一段（也可保留原樣）→ 演奏與節奏 → 命名保存。

每張卡分開「聽聽看」與「我喜歡這個」，按下一步才留下；不需要學和弦名稱。可以再換一組、刻意留白、回上一步；已接受的其他段落不重新生成。最終試聽可以直接回去改一段、發聲方式或節奏，改完回到總覽，不必重走整個流程。

起點可用共同原創旋律、目前作品的原旋律、空白和聲，或帶入 01 的 `.wild.json`。引導會另外建立作品，原曲 notes／曲線／音色／extensions 保留，原工作室作品在最後採用前不變。按「保存這件作品」會在同一 IndexedDB 交易保存原作品和新作品，再切換工作室。新作品一律使用新 key，匯入舊引導備份也不覆寫原件。可中途「帶著目前成果進工作室」，已留下及明確選取的當前候選都會帶入，整次採用可用工作室 Undo 回復。

引導草稿放在原02資料庫 `projects` store 的保留 key `_guided-session`，不混入作品櫃，也不更動01資料庫。進度、候選具體音符、待選狀態、來源及種子一起保存；關閉引導後再開可繼續，重載也可復原。另提供 `codex-harmony-guide` v1 JSON 備份／匯入，恢復完成的備份會先到總覽，需主動保存新副本。WMF及一般專案備份只含正式作品，不會偷偷帶入未完成引導。

引導保留一份目前進度；未完成時換路線會先讓你選擇備份、繼續或明確重新開始。寫入失敗會提示備份，同一分頁仍可保留記憶體草稿；關閉瀏覽器前請確認保存狀態或下載備份。

測試：`node --test tests/*.test.mjs`；兩條實際 UI 操作形成的作品、截圖及恢復證據在 `evaluation/02-chord-palette/wizard/`，`node scripts/verify-guide.mjs` 可重算音訊與資料比對。完整紀錄見該目錄 `TEST-REPORT.md`。本次未發布。

## Phase 1.2：跟著和聲畫

這是增量功能；01、1.1、02 與引導創作入口、舊作品庫及 WMF 契約保持可用。沒有變更另一軌。

1. 按「跟著和聲畫」，先單獨聽或與旋律一起聽七張伴奏卡。選平塗長音或雨落分解，喜歡才套用。卡片會明示適配目前畫布的長度。
2. 或在 02 匯出和聲／合奏 WMF，回到 01 按「帶入 02 和聲」。也可「貼上 WMF」JSON。手動指定參考聲部；未選中的主旋律仍播放，不會被誤當和聲。可採來源速度與長度建立新作品，或保留目前速度並明確延長畫布。ID 碰撞會拒絕合併，改用新作品即可。
3. 展開「伴奏與導引設定」，選貼著色帶、自由穿梭、偶爾出走或完全自由。色帶顯示與吸附可分別關閉；無重力不強制量化。沒有可信區段時回到原來的輔助。匯入音符的分窗推估會標示「估計」，不宣稱辨識出原和弦。
4. 勾選「邊播邊畫」，按「播放伴奏與旋律」。X 仍是樂曲時間，改動在後續循環聽見；播放時鐘不重啟。既有長音不因和聲交界被自動截斷。伴奏層鎖定、可靜音／獨奏／調音量；請在「新的旋律」作畫。
5. 骰子及印章會參考新音所在的和聲。取消「隨和聲適配」可比較原型。既有候選在作品改變後失效。選取旋律後，可在局部變化中比較「跟著和聲走」的保持原音、貼近色帶及連續滑動，接受才改選區。
6. 「即興錄製」使用聲音時鐘記下當下時間；Y 是音高、停留是長度，X 不控制時間。也可聚焦畫布按住 Enter，方向鍵改下一音高。離開畫布／失焦／停止會安全收音，take 先待選：再聽、留下成新圖層，或丟掉；一次 Undo 還原整個 take。跨循環切成合法曲線片段，可再次錄製疊層。沒有假稱零延遲，尚無預備拍及裝置延遲校正。
7. 「帶走旋律」可排除伴奏，或匯出合奏；WAV 另選是否包含鼓點。節拍器不匯出。WMF 保留鼓點設定與原來源快照；MIDI 近似警告仍存在。

聽測室：啟動後開啟 `http://127.0.0.1:4273/evaluation/01-phase-1.2/`。重建素材：`node scripts/evaluate-harmony-guide.mjs`。驗收證據與未測限制見 [Phase 1.2 驗收報告](evaluation/01-phase-1.2/acceptance.md)。P1 本次優先完成錄製與局部候選；場景收藏、完整手動區段編輯、進階時間縮放／移調仍留待後續。

## Phase 2.1：從喜歡的和聲開始

保留 01／1.1／1.2、原色票與 Wizard。`/02-chord-palette/#guide` 新增五條創作旅程，原逐格／三段流程仍可展開使用；新旅程共用目前作品及 Undo。40 組真實配方、三張起點與保留重抽、十種煉金、整格／低音鎖、獨立私人配方、育種與雙親融合、三段以上旅程、四種世界及驚喜卡都可直接試玩。

建議第一次選「今天完全沒有靈感」，聽三張、留下喜歡的，再選一個演奏世界或鼓點，按「帶到 01 畫旋律」。01 會讓你確認速度、長度及伴奏角色；跟著已知和聲畫或即興錄製，再按「回 02 配色」，預設只帶自己的旋律，不重複舊伴奏。沒有靈感也可以只逛「配方圖書館」、收藏，或先聽聽測室，不用完成教學。

本軌同源往返使用獨立本地交換 cache；跨網域／另一軌請用 WMF。共同 schema 仍是 v0.1，音符是權威；本地已知區段透過私有 adapter 提供 1.2 導引，未知資料仍標估計／未知。完整和聲專案保存可編輯結構；WMF 不承諾還原另一軌色格／育種／鼓點。

107 項 tests 通過；共同 A–F 與 40 配方共 102 渲染案例、62 WAV，另有實際 24 小節往返作品、備份還原及 183 秒循環證據。試聽入口：`/evaluation/02-phase-2.1/`。[完整開發、遊玩與 38 項驗收報告](evaluation/02-phase-2.1/REPORT.md)。人耳美學、真機手機與另一 Agent 實際交換尚未測試；P2 DNA 分析未實作。本輪未發布。

```sh
node --test tests/*.test.mjs
node scripts/evaluate-blueprints.mjs
node scripts/verify-blueprints.mjs
node scripts/build-pages.mjs
```

## MELODY PAINT：旋律引導創作

01 現在也有獨立引導入口 `/#guide`，畫布上方按「帶我畫一段旋律」即可開始。兩條完整路線為 `/#guide/harmony`（跟著喜歡的和聲畫）及 `/#guide/line`（從一條線開始）。兩條都帶你走到回答、律動、局部修改、命名保存與回 02 配色；保留原本自由畫布、作品與共用 Undo。

引導以同一張畫布創作，預設收起其他工具並聚焦一句；骰子、印章、底色及修改候選都先聽再採用。加伴奏不改原旋律，接回答不覆寫已有聲音；完成的待選即興 take 可重載再聽。進度存於獨立的 `wild-composer-codex-melody-guide-v1`，不改原作品庫版本；可下載完整引導備份，貼上另開恢復。WMF 仍只含已採用的正式作品。

02「帶到旋律畫布」會進入和聲路線，原有角色、速度及長度確認保留。回 02 預設只帶旋律及 take，避免重複伴奏。122 項 tests 通過；實際兩條路線、拖筆、即興、恢復與往返證據見 [旋律 Wizard 驗收報告](evaluation/01-wizard/REPORT.md)，試聽入口 `/evaluation/01-wizard/`。

```sh
node --test tests/*.test.mjs
node scripts/evaluate-melody-guide.mjs
```

## 快速骰子：先聽完整草稿

01 與 02 標題旁及 Wizard 路線入口新增「快速骰子」，直接網址分別是 `/#quick`、`/02-chord-palette/#quick`。一次骰好配方、速度、演奏、音色及律動；01 另產生與和聲適配、前後有動機關聯的完整旋律。畫面只需要再聽、重骰、留下新作品三種決定，取消不改目前作品，採用先保存原作。保留配方自然全長，包括五小節；不把每個音符獨立隨機化。完成後仍可使用原有工作室修改、保存、匯出及往返 01／02。

既有 Wizard 的迷惑來源主要是每步仍有過多分支、試聽／選取／提交狀態交錯，以及整首與作畫範圍並存。快速骰子先提供一個完整結果供耳朵判斷；後續聚焦改版也重排逐步流程的工具。

測試新增兩入口共 120 個 seed／模式組合的合法事件、末小節旋律、同 seed 具體音樂一致性與有限值／headroom，合計 125 項 tests。實際 UI 驗收：01 原作 29 音在重骰時仍為 29，另存五小節草稿後為 40；02 的 Wizard 快速入口可試聽、重骰、另存及重載，console errors 空。截圖：`evaluation/quick-dice/`。人耳美學仍需試玩判斷。

## 聚焦當下的 Wizard

01 與 02 的現代引導一次只呈現目前步驟；候選預先準備，主線以三個為主（無可用差異時減少）。只需要「先聽 → 留下 → 下一步」，留下後顯示確認與「想換一個」。下一步仍可保留目前版本，不強迫採用建議；試聽不會改作品。

01 作畫時保留畫布與一句話提示；骰子、印章與即興錄製收在「不知道畫什麼？」，換句子／圖層、比較原版、循環、Undo／Redo／跳過及備份各自收進可展開選項。底部共用完整作品試聽與下一步。02 自動準備起點與變化，世界與節奏先各給三種；育種、煉金、旅程編輯、固定條件與更多比較方式仍可展開。故事路線沿用剛留下的開場，再接轉折與歸途。

02 Wizard 的配方直接留下剛才試聽的具體版本，不再要求選五種時間放置方式；無來源旋律時保留配方自然時長，有旋律則沿用既有適配引擎。自由工作室仍保留完整放置工具、原逐格／三段引導與既有作品格式。快速骰子與 01／02 往返仍可使用。

126 項回歸測試通過；實際桌面與 390 × 844 窄螢幕操作證據見 [聚焦引導驗收](evaluation/focused-wizard/REPORT.md)。

## 04 MUSIC COLLAGE LITE 音樂拼貼工作室

新增獨立入口 `/04-music-collage/#guide`（八步 Wizard）、`#studio`（自由拼貼）、`#lab`（編曲實驗桌），保留 01／02。先在 02 開啟喜歡的四小節，按「帶到 04 拼成作品」；再從 04 的同裝置作品庫或 WMF 檔案帶入兩個變體，挑主題、聽構圖、安排樂手、變奏、轉場、結束、命名匯出。只有一段也能完成，不需知道和弦名稱。

已完成素材快照／家族、分鏡與時間軸、六基礎及四進階構圖、減法與局部擦除、旋律生長、五基本及五進階轉場、平行編排、逐段主觀起伏、混音鎖定、01／02 選段往返、自動保存與完整備份、WAV／WMF／MIDI／stems。原庫不遷移，未知音色使用原 portable 近似並保留來源；WMF 不冒充完整編排格式。

159 項 tests 通過，實際完成 39.35 秒小品、三檔逐份匯入、備份恢復、04↔01／02 與 64 小節 183 秒播放驗證；22 組共同 WAV／WMF、MIDI、完整編排與分軌已交付。人耳美學、真機觸控與另一軌 04 互通未測。

操作：[04 使用說明](04-music-collage/README.md)；架構與 P1 範圍：[開發紀錄](docs/MUSIC-COLLAGE.md)；證據：[驗收報告](evaluation/04-music-collage/REPORT.md)；聽測室 `/evaluation/04-music-collage/`。

## LIBRARY VOL.01 私人音樂策展

01／02 標頭新增「私人策展 · 素材庫」，直接入口 `/#curator`、`/02-chord-palette/#curator`，Wizard 的展開選項亦可進入後返回當前步驟。可以盲聽、連續試聽、A/B、固定音樂比較、風格／心情／用途篩選、收藏、私人分類、隱藏恢復及偏好備份。

兩批新增 240 個材料或策略：印章總數 80、骰子 26、01 底稿 20、Groove 30、合成音色 34、色票 49、配方 72、演奏 27、世界 16、煉金 22。沒有勉強填滿長期數量目標。舊定義與作品快照保持原樣，WMF Schema 不變；新材料可帶到 04 作積木。配方可明示 fit 或另開自然長度作品，八小節不默默縮短。

175 項測試通過，240 個新增材料逐批完整技術渲染，32 份代表性 WAV／WMF 與兩首編排小品；真人美學、真機觸控、另一 Agent 成品互匯未測。操作、盤點與研究來源：[Library Vol.01](docs/LIBRARY-01.md)；證據：[驗收報告](evaluation/library-01/REPORT.md)；盲聽入口 `/evaluation/library-01/`。

## 03 節奏印章工作室

新增獨立 `/03-rhythm-stamp/#guide` 七步 Wizard、`#studio` 4×4 演奏台、`#lab` 律動實驗。親手疊錄的 raw 時間可以保留、比較及復原；24 個局部印章、三 kit、四個家族、回溯捕捉與 Rhythm First。01／02 的律動夥伴加入 WRF 匯入／匯出／送03，04 支援真正鼓點積木與指定片段返回替換。WMF 契約及舊資料不變。

先在02開自己的和聲 →「到03親手改鼓點」→ 開始疊錄或蓋印章 → 比較與保存家族 → 帶到04安排段落。也能從03空白直接玩。詳細說明：[03 README](03-rhythm-stamp/README.md)、[WRF契約](contracts/WRF-V0.1.md)、[實際驗收](evaluation/03-rhythm-stamp/REPORT.md)。201項自動檢查、307.245秒真實AudioContext測試、14份WAV及native／WRF／WMF／MIDI素材；人耳美學與硬體仍需試玩。

## 05 MELODY GARDEN · 旋律育種花園

[Wizard 從種子到自己的旋律](https://yuuyuutube.github.io/wild-composer/codex/05-melody-garden/#guide) · [自由花園](https://yuuyuutube.github.io/wild-composer/codex/05-melody-garden/#studio) · [WILD GYM Lite](https://yuuyuutube.github.io/wild-composer/codex/05-melody-garden/#lab)。24顆種子、手工三音、基因保護、六子代、三種接句／雜交比較、2→16小節、植物標本、多父家族、01–04互通及完整備份。原作不重新生成，背景／旋律／鼓點分開交換。

[操作說明](05-melody-garden/README.md) · [逐項驗收與限制](evaluation/05-melody-garden/REPORT.md) · [共同聽測標本館](evaluation/05-melody-garden/index.html)。254測試、46比較與94 WAV；[深入培育補完](evaluation/05-melody-garden/complete/REPORT.md)加入局部配時、重排、和聲重塑、手工 Gym、家族比較、私人技法／草稿與安全還原。自由花園按「深入培育」即可開始；真人聽感、另一Agent交換及真機Safari仍未測。
