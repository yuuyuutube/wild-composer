# WILD COMPOSER ACADEMY · 和聲第一堂 v2

在本目錄執行 `node scripts/serve.mjs`，前往 [課前試作](http://127.0.0.1:5210/#listen)。不需要安裝套件。音訊需按下播放，請以本機 HTTP 開啟。教材和合成音源都在本機，只有外部參考連結需要連網。

先聽《再一次》A、B，留一筆直覺。第 7 頁抽出一條線、哼回空缺，第 9 頁選擇改寫位置，第 11 頁換尾聲，第 12 頁比較兩次選擇並下載。所有頁面都能跳讀。左右鍵換頁，搜尋可用 ⌘ K 或 Ctrl K，手機從底部進目錄。

課前選擇、筆記、編輯與進度只存於同一瀏覽器來源。第 9 與第 12 頁共用一份草稿。課前選擇可回第一頁改寫。WAV 匯出當前九格版本，JSON 另含原版、尾聲、預想與文字筆記。JSON 是教學紀錄，無法直接匯入 CHORD PALETTE。處方箋提供手動重做的方法。

## 交付與回溯

- [課綱與依賴](docs/CURRICULUM.md) · [研究](docs/RESEARCH.md) · [六項自審](docs/REVIEW.md) · [驗收](docs/TEST-REPORT.md)
- [設計系統](docs/DESIGN-SYSTEM.md) · [Claude 對照](docs/SOURCE-MAP.md)
- [原版九頁](http://127.0.0.1:5210/history/v1/#listen) 包含舊文件、程式、測試、音源和舊驗收檔。兩版使用不同儲存鍵。封存不包含可重建的 dist。SHA256.json 可核對內容。
- [瀏覽器音訊檢查](http://127.0.0.1:5210/evaluation/audio-check.html) 可重跑離線渲染及下載完整報告。evaluation 的 v1 前綴為舊紀錄。
- 執行 `node --test tests/*.test.mjs`、`node scripts/build.mjs`、`node scripts/check-build.mjs`。將 dist 放在任意靜態站子目錄即可使用，封存與 QA 不包含在發行包。

目前只開放第一堂。未發布，未更動 Claude 工具。
