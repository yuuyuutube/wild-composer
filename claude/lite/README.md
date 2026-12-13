# WILD COMPOSER · CLAUDE LITE

給沒有作曲經驗的人：選場景，然後在六步裡試聽、選擇，完成一首 32 小節的器樂曲。

- 網站：https://yuuyuutube.github.io/pages/wild-composer/claude-lite/
- 流程：場景 → 伴奏 → 節奏 → 主旋律 → 第二段旋律 → 整首安排 → 結尾 → 完成（命名、播放、匯出）
- 公開場景（順序固定）：餐酒館（輕爵士）、音樂祭（搖滾／流行搖滾）、異世界（動畫風器樂）。海岸公路（City Pop）不出現在新作品與實驗室，但舊作品仍能開、能播、能匯出。

## 開發

```bash
npm install
npm run dev        # http://localhost:5230
npm test           # vitest：素材、旋律品質、作品模型、匯出格式、伴奏配置、整首安排
npm run build      # tsc + vite build → dist/（含 build-info.json）
```

瀏覽器檢查（需要 dev server 或建置版；用全新的瀏覽器設定檔，不會碰到私人作品）：

```bash
node scripts/e2e.mjs http://localhost:5230/ <輸出資料夾>
node scripts/import-check.mjs <01–05 建置版網址根目錄> <e2e 輸出資料夾>/downloads
node scripts/listening-pack.mjs http://localhost:5230/
node scripts/share-assets.mjs http://localhost:5230/   # og.png、apple-touch-icon.png
```

## 架構

- `src/music/`：音樂引擎。所有音符先寫在格子上，整首只套一次律動（直拍／八分搖擺／十六分搖擺）。
  - `genres/`：四個場景的素材，每步 9 個，ID 永久不變（`j-`/`f-`/`i-`/`c-` + `h r m d a e` + 1–9）。
  - `melody.ts`、`develop.ts`：主旋律與第二段旋律（強拍一定是和弦音、長音遇到換和弦會切開、跳進後回頭、B 接 A 的最後一個音）。
  - `song.ts`：8 段 × 4 小節；結尾只改第 8 段。
- `src/audio/`：`render.ts` 用共用核心的音色與鼓組離線渲染（長曲分段、同時渲染再相加）；`player.ts` 一次只播一個聲音，最新的要求優先，試聽有限度的音量對齊（±6 dB），整首與下載不做。
- `src/store/`：作品模型（抽選、保留、步驟相依、版本）與獨立的 IndexedDB `wild-composer-claude-lite`。
- `src/io/`：匯出 WMF v0.1（主旋律、第二段、和聲）、WRF v0.1（節奏）、04 專案備份、WAV、SVG 封面、完整備份。
- `src/art/scenes.ts`：場景插畫（Canvas），動作跟著音訊時間走；`prefers-reduced-motion` 時是靜止畫面。
- `src/ui/`：Preact 介面，hash 路由（GitHub Pages 子目錄、重新整理都能用）。

### 視覺語言「五線譜絲帶」

CLAUDE LITE 自己的設計：五條平行曲線組成的絲帶（在餐酒館是流動的紅酒、在音樂祭是海浪、在異世界繞成魔法陣）、每拍向外打開的聲音圓環、騎在絲帶上的音符、細線條加半透明色塊、網點質感。介面是紙白底、深墨色文字與主要按鈕、紫色代表「可以按、已選擇、正在播」。

### 共用的程式

- `@core` → `../01-melody-paint/src`（音色、鼓組、WMF/WRF、WAV 編碼）；`@collage` → `../04-music-collage/src`（04 的歌曲模型與備份格式）。只讀取，不修改。
- 建置時把兩個資料夾的內容雜湊和 git 版本寫進 `build-info.json` 與 `__BUILD__`。

### 作品資料

- 作品存具體的音符和來源（素材 ID、種子、引擎版本），所以網站更新不會改到舊作品的聲音。
- 演算法改版只影響新的候選；需要修復時另存一份，不改原作。
- 「修改作品」另存新版本；匯入備份一律另開新作品；壞掉的檔案不會改到任何東西。

## 文件

- [docs/RESEARCH.md](docs/RESEARCH.md)：研究來源、採用了什麼、用在哪些素材、簡化。
- [docs/MATERIALS.md](docs/MATERIALS.md)：216 個素材的 ID、用途、設計依據、實際參數（從程式產生）。
- [docs/TEST-REPORT.md](docs/TEST-REPORT.md)：測過什麼、沒測什麼。
- 試聽包：`../evaluation/lite/listening/`（說明在 NOTES.md）。
