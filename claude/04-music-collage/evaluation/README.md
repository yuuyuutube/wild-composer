# 04 MUSIC COLLAGE · 驗收與聽測素材（Claude 軌）

- `index.html`：聽測頁（每個檔案可以直接播放、下載），讀 `listening/*/manifest.json`。
- `listening/`：規格 §17.2 的聽測素材，由 `04-music-collage/scripts/listening-pack.mjs` 在建置後的 01、02、04 上實際操作產生。
  - `reference/`：共同素材 A／A′／A″（§17.1 自製測試素材，不是使用者作品），WAV＋WMF
  - `layout/`：同三素材的三種構圖（journey、awakening、dialogue），WAV＋pitched WMF
  - `sculpt/`：同一份排列，只差誰出場（before／after）
  - `grow/`：同一句旋律的原樣、換結尾、換節奏，WAV＋WMF
  - `transition/`：同一個接縫的直接接上、留一口氣、前段淡出
  - `roundtrip-01-04/`、`roundtrip-02-04/`：真實一鍵往返：04 送出的檔、01／02 帶回的檔、前後的歌曲資料與該段 WAV、語意差異 `semantic-diff.json`
  - `my-first-composition/`：《紙飛機的午後》43 秒：01 寫旋律 → 02 配和聲 → 04 Wizard。完整備份、WAV（本軌音色與可攜音色）、MIDI、pitched WMF、種子檔、創作決策紀錄 `decisions.md`
  - `long-form/`：64、75 小節的輸出與播放壓力測試（WAV、MIDI、WMF）
  - `bridge/`（P1）：同一個接縫的直接接上，與三種和聲橋梁（G7、Db7、G7sus4），已對齊響度。用 `node scripts/listening-pack.mjs --only=bridge` 單獨重做，不動其他組
  - `blueprint/`（P2）：構圖觀察簿。`tapped` 是手按 11 個記號做出的構圖排在共同素材上，`collected` 是「小小旅程」收藏後在新作品再用一次；各附 `.blueprint.json`（只有抽象結構）
- `e2e/`：`scripts/e2e.mjs` 的報告 `report.json`、截圖、往返紀錄、輸出的 WAV。

**重要**：這些數字都是客觀檢查（時長、peak、RMS、音符數、差異）。Agent 沒有聆聽，不代表主觀聽測通過。比較組已對齊響度（相同 RMS、峰值不超過 −1 dBFS），每個檔案的增益記在各組的 `manifest.json`。另一軌（Codex）的成品沒有拿來比較：跨軌聽測未進行。
