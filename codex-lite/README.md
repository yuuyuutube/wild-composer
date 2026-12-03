# WILD COMPOSER · CODEX LITE

一點喜歡，就能成為一首。以原 Codex 01–05 為基底、全新介面的純 Wizard。獨立網址 `/codex-lite/`，首頁 `/` 的 CODEX LITE 入口。

## 怎麼玩

按「開始我的第一首」，一路選：氣氛 → 步伐 → 主題 → 另一句 → 故事 → 收尾 → 命名與帶走。點圖卡先試聽，按「就用這個，下一步」才採用。每一步可「幫我選」，也可以首頁「先幫我做一首」。

喜歡的卡可先「留著」（每步最多兩張），再抽三張。回頭更換已採用的選擇時，舊作品留在作品櫃，另開新方向；受影響的後續草稿重新產生。重選原卡會保留原來後續選擇。

預設四小節主題與另一句，成長為八段、三十二小節、約 80–96 秒的器樂曲。節拍固定 4/4、每首單一速度。故事先聽中間精華，也能聽整首；收尾只比較最後兩小節。沒有必填樂理參數、樂譜或時間軸編輯模式。

## 保存

自動保存使用獨立 IndexedDB `wild-composer-codex-lite-v1`。相同來源下的舊 Codex 庫不遷移、不覆寫。不同網址／瀏覽器／裝置不共用作品，換裝置前下載 `.lite.json` 備份。匯入另開副本，保存具體音符與節奏，不靠種子重建已採用作品。備份上限 32 MiB。

完成頁可下載 WAV、完整備份、幾何海浪 SVG 封面；「帶到完整版」可下載旋律 WMF、另一句 WMF、和聲 WMF、節奏 WRF、完整 04 編排。04 原生備份攜帶樂手、鼓點、段落、轉場及來源素材；WMF／WRF 契約未改。Lite 目前不接受任意既有作品作起點，匯入入口專供 Lite 備份。

## 開發與發佈

在此資料夾執行：

```sh
node scripts/build.mjs
node scripts/serve.mjs
node --test tests/*.test.mjs
node scripts/evaluate.mjs
node scripts/verify.mjs
```

開啟 `http://127.0.0.1:4286/`。來源直接重用 `../codex` 模組；build 複製 ESM 引擎及 Worker 到獨立 `dist/core/`，重寫 Lite 的 import，成品不依賴另一個已發布網站。`build-info.json` 記錄來源 commit 與核心內容雜湊。前端沒有第三方服務、登入或 AI API 需求。

`node scripts/deploy-pages.mjs` 只更新 gh-pages 的 `codex-lite/`、分組首頁與 `.nojekyll`；遇到另一軌同時發佈，最多三次從最新版本套用，沒有強制推送。原版 Codex 只有共用的首頁分組器新增 Lite 區塊；01–05 創作核心、介面、音色及資料庫未改。

[聽測室](evaluation/index.html) · [實際驗收與未測限制](evaluation/REPORT.md)

## 1.0.1 · 海浪與合拍

海浪會隨播放律動，未播放時輕輕漂浮；系統設定「減少動態」時保持靜止。修正「另一句」的意外半音間音高、大跳與和聲對應，主題和收尾也加入整理。舊作品可在完成頁按「讓旋律更合拍」，另存修正版，原曲保留。新候選自動使用新版，已採用作品不暗改。共21項測試；[修正前後試聽](evaluation/harmony-fix/index.html)及[驗收](evaluation/harmony-fix/REPORT.md)。

## 1.0.2 · 播放時間與分享圖

完成頁和底部播放器顯示「已播 X 秒 / 共 Y 秒」。秒數沿整首音樂的時間位置前進；段落試聽從該段起點計算，聽完停留在段落終點，手動停止歸零。總秒數以樂曲長度向上取整；最後音符的自然殘響不另計入音樂時間。

新增無文字、三層海浪與圓日的 1200×630 PNG 分享預覽，以及 SVG／PNG／ICO favicon、Apple touch icon。分享與圖示中繼資料已加入網站首頁。資產已納入版本，不需在一般 build 重畫；在 macOS 可執行 `swift -module-cache-path /private/tmp/codex-lite-swift-cache scripts/brand-assets.swift` 重建。

驗收：25 項測試通過，獨立 build 的 39 個依賴與圖片尺寸通過檢查。本機瀏覽器實際播放確認從零計時、段落跳至 48／84 秒、尾聲播完保留 96／96 秒、停止歸零，以及播放中切回開場。390×844 版面無水平溢出，完成頁與底部時間一致，瀏覽器無錯誤紀錄。
