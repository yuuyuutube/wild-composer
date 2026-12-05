# WILD COMPOSER ACADEMY · Chapter 00 第一堂

在 academy 目錄執行 `node scripts/serve.mjs`，從 [音樂由哪些元素構成？](http://127.0.0.1:5210/#start) 開始。教材與合成音源可離線透過本機 HTTP 使用，外部延伸閱讀需網路。直接開啟根網址可續讀。瀏覽器以網址來源分開儲存，不會修改前兩版學習筆記。

- 左右方向鍵翻頁。下方還有內容時可捲動或按「繼續閱讀」。按 ⌘ K 或 Ctrl K 搜尋，點頁碼可進入目錄。手機由底部目錄切換資源。
- 本堂有六個部分。第一遍可一路讀完，遇到「核心知識」停一下，試著用圖解說給自己聽。講師補充可自行展開。音訊需按播放，Esc 停止。
- 課前及課末的文字皆可不填。課後可下載本人的筆記。學生不需要上傳檔案或登入。
- 本次只製作 00.01。其餘是課綱。沒有發布到外部網站。

## 教材文件

[知識地圖與課綱](docs/CURRICULUM.md) · [教學方法和舊版逐頁審查](docs/METHOD.md) · [研究來源](docs/RESEARCH.md) · [六視角自審](docs/REVIEW.md) · [測試紀錄](docs/TEST-REPORT.md) · [設計系統](docs/DESIGN-SYSTEM.md) · [原始工具對照](docs/SOURCE-MAP.md)

[第一版九頁](http://127.0.0.1:5210/history/v1/#listen) 與 [第二版十二頁](http://127.0.0.1:5210/history/v2/#listen) 可獨立閱讀。兩版開發文件、原始碼、驗收資料及雜湊保留於 history。dist 為可重建輸出，未在版本中重複封存。第二版驗收中的第一版雜湊檢查請由現行專案統一執行。

## 建置與驗證

`node scripts/map.mjs` 從 src/map.mjs 生成課綱。`node --test tests/*.test.mjs` 驗證兩版封存、依賴圖、頁面、圖解與音樂事件。[打開音訊驗證](http://127.0.0.1:5210/evaluation/audio-check.html) 可重跑瀏覽器離線渲染。`node scripts/build.mjs` 後跑 `node scripts/check-build.mjs`。dist 可獨立部署至子目錄，不包含歷史版本與驗收工具。
