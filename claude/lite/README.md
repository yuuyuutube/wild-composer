# CLAUDE LITE

給不會作曲的人用的網站：選場景，再選六次（伴奏、節奏、主旋律、第二段旋律、整首安排、結尾），得到一首 32 小節的器樂曲。可以試聽、保留、重抽、回頭修改、下載，也可以把結果帶到 01–05 繼續編輯。

這是 2026-12-25 從頭重做的版本。舊版封存在 `../archive/lite/`，製作時沒有參考。

## 開發

需要 Node 24。

| 指令 | 用途 |
|---|---|
| `npm run dev` | 開發伺服器，port 5240。首頁 `/`，素材試聽室 `/lab.html` |
| `npm run build` | 型別檢查、打包到 `dist/`，並寫 `dist/build-info.json` |
| `npm test` | 音樂、抽卡、版本、匯出的自動檢查 |
| `npm run e2e` | 用瀏覽器在四種畫面大小走完整流程（要先 build） |
| `npm run receivers` | 把匯出的檔案實際匯入 01–05 |
| `npm run listening` | 產生聽測包到 `../evaluation/lite/listening/` |
| `node scripts/brand.mjs` | 重畫 favicon、apple-touch-icon、分享圖 |
| `node scripts/brand-places.mjs` | 重畫三個場景的連結預覽圖 |
| `node scripts/shot-scene.mjs <場景> <資料夾>` | 不開網站，只看場景插畫 |

## 結構

| 位置 | 內容 |
|---|---|
| `src/music/lib/` | 素材，每步至少九種，數量見 `docs/MATERIALS.md`。新素材加在清單最後，並在 `tests/fixtures/links.json` 後面補上用到它的連結 |
| `src/music/play.ts` | 把伴奏、低音、鼓的寫法變成音符 |
| `src/music/solve.ts` | 把旋律的節奏與輪廓配上當下的和弦 |
| `src/music/develop.ts` | 從主旋律發展第二段的十四種作法 |
| `src/music/render.ts` | 六個選擇 → 八段音樂；九種結尾各自的寫法 |
| `src/music/song.ts` | 八段音樂 → 04 的作品格式。試聽、下載、匯出都用同一份 |
| `src/state/piece.ts` | 作品、抽卡、保留、修改與版本 |
| `src/scene/` | 插畫。只讀 `Stage`（音訊時鐘換算出的狀態），不碰聲音 |
| `src/export/` | 八種匯出與備份讀取 |
| `src/share/` | 作品 ↔ 分享連結，以及打開連結 |
| `scripts/places.mjs` | 打包後產生 `bistro/`、`fest/`、`isekai/` 三個預覽頁 |
| `src/lab/` | 素材試聽室 |

共用 `../01-melody-paint/src`（`@core`）與 `../04-music-collage/src`（`@song`）的程式，沒有修改它們，也不需要其他網站在線上。詳見 `docs/REUSE.md`。

## 規則

- 素材 ID 固定，不可改名或重用。畫面順序和 ID 無關。
- 作品存的是具體音符。改了演算法就把 `ENGINE` 升版，舊作品不會變。
- 完成的作品不會被改寫，任何更動都另存新版本。
- 資料庫 `wild-composer-claude-lite-2` 只屬於這個網站。
- 聲音全部是合成的。

## 分享連結

- 不存資料，作品全部在網址 `#` 後面，不會送到伺服器。朋友打開後先是訪客狀態，按「收進作品」或改編才會存。
- 平常用短連結 `#p=`：場景、種子、移調、六張卡的代號、名稱、檢查碼。打開時重新算出音符，和檢查碼不符就不播。
- 選擇算不出原本的音符時（例如舊引擎的作品），自動改用 `#n=`，把音符壓縮放進網址。
- **連結送出後收不回來，第 1 版的意思不能改。** `lite-2.0` 的素材與作曲規則已經凍結；要改就保留舊的給第 1 版用，新的用第 2 版。`tests/fixtures/links.json` 的連結必須永遠打得開，不可以為了讓測試通過而重新產生。
- 音色不在連結裡。改了合成音色，舊連結聽起來會跟著變。

## 文件

`docs/REUSE.md` 重用表、`docs/RESEARCH.md` 研究紀錄、`docs/MATERIALS.md` 素材清單、`docs/TEST-REPORT.md` 驗收紀錄。
