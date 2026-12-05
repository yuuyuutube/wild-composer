# WILD COMPOSER ACADEMY

第一堂課：**只改一個音，色彩就變了**。九頁、約 15–20 分鐘的繁體中文互動教材。這是和聲章節的第一堂原型；其餘課程僅規劃，待使用者確認後才製作。

## 啟動

需要 Node.js 20 以上，無須安裝套件：

```sh
cd /Users/yoyohuang/dev/yuuyuutube/wild-composer/academy
node scripts/serve.mjs
```

開啟 http://127.0.0.1:5210/ 。也可用 `npm run dev`。若環境沒有 npm，直接使用上述 Node 指令即可。可用 `PORT=5211 node scripts/serve.mjs` 更換連接埠；不同來源的學習進度與筆記不共用。

## 使用

- 左右方向鍵、上一頁／下一頁、目錄與頁碼都可自由跳讀。輸入欄、滑桿、按鈕與展開閱讀保留自己的鍵盤操作。
- 搜尋教材（⌘K／Ctrl+K）、術語索引、實驗索引與每頁來源。
- 右上角全螢幕；瀏覽器不支援或不允許時會顯示提示。
- 所有聲音都由使用者點擊啟動。示範互斥，換頁、失焦或切到背景時停止。
- 頁面、已讀狀態、創作和弦選擇及筆記保存於此瀏覽器的 `wild-composer-academy-v1`，不讀寫 Claude 的作品資料庫。
- 第七頁可下載四小節和聲種子的 JSON／44.1kHz、16-bit、單聲道 WAV。WAV 包含自然放音；JSON 保存實際音符、原版對照與筆記，是 Academy 自訂資料，不冒充 WMF。

## 建置與驗證

```sh
node --test tests/*.test.mjs
node --check src/app.mjs
node --check src/audio.mjs
node scripts/build.mjs
node scripts/serve.mjs --dist
```

`dist/` 可整個放到靜態主機的任意子路徑。執行與一般建置皆無 Claude／Codex 來源依賴，不需要第三方服務、字型、登入或 AI API。請透過 HTTP 開啟；不使用 `file://`，以避免 ES module 與瀏覽器音訊政策差異。參考來源連結需要網路，核心教材與合成示範不需要外部網路。

開發用音訊驗證：[evaluation/audio-check.html](evaluation/audio-check.html)。以正式引擎渲染 14 組示範，提供報告下載及 C／Cm／和聲種子 WAV。它不會改動學習進度；一般建置不包含這個開發頁。

## 檔案

- `src/course.mjs`：九頁教材、深度閱讀、章節大綱、來源、術語及實驗資料。
- `src/music.mjs`：原創示範音符、固定變因的比較資料、和聲種子與 WAV 編碼。
- `src/audio.mjs`：共用播放控制、音訊排程、停止競態防護與離線渲染。
- `src/visuals.mjs`：SVG 圖示、音高圖、時間圖與旋律圖。
- `src/app.mjs`、`style.css`：閱讀介面、搜尋、保存、下載與響應式呈現。
- `vendor/claude-audio.mjs`：Claude 01 音訊核心的獨立封裝快照，原始碼未改動。
- `docs/`：研究、課程規劃、設計對照與驗收。

[研究對照](docs/SOURCE-MAP.md) · [課程規劃](docs/CURRICULUM.md) · [專業來源](docs/RESEARCH.md) · [設計系統](docs/DESIGN-SYSTEM.md) · [驗收與限制](docs/TEST-REPORT.md)
