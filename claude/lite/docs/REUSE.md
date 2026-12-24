# 共用模組

LITE 直接引用 01（`@core`）與 04（`@song`）的原始碼，打包進自己的成品。沒有修改它們，也不需要其他網站在線上。

| 共用模組 | 原本做什麼 | LITE 加了什麼 |
| --- | --- | --- |
| `@core/domain/types`、`music`、`ids`、`rng`、`grooves` | 作品與音符格式、拍點換算、編號、固定種子亂數、鼓件名稱 | `src/music/`：三個場景的素材，以及六個選擇變成八段音樂的規則 |
| `@core/harmony/model`、`swatches`、`voicing` | 和弦資料、色票、挑選最近的和弦位置 | `src/music/play.ts`：各伴奏的節奏型、逐拍低音與二拍低音 |
| `@core/audio/patches`、`recipe` | 音色與合成配方 | `src/music/patches.ts`：LITE 自己的音色 |
| `@core/storage/wmf` | WMF 讀寫與檢查 | `src/music/song.ts`、`src/export/exports.ts`：旋律與和聲轉成 WMF |
| `@core/storage/wrf`、`wrfBridge` | WRF 讀寫與檢查，鼓件對應 | 鼓轉成四小節 WRF |
| `@core/storage/wav` | WAV 編碼 | `wavOf`：用同一份作品離線算圖，可回報進度、可取消 |
| `@core/ui/icons` | 線條圖示 | 只取用，版面與插畫是 LITE 自己的 |
| `@song/model/types`、`song`、`blocks`、`materialize` | 段落、軌道、區塊，展開成可播放的音符 | `toSong`：八段音樂轉成 04 作品 |
| `@song/audio/player` | 播放、跳段、離線算圖 | `src/app/sound.ts`：同時只有一個聲音，連點只播最後一個 |
| `@song/model/io` | 04 專案的備份與讀取 | `makeBackup` 匯出 04 專案；LITE 的備份是另一種格式 |

## 互通

「格式檢查」是 `tests/materials.test.ts`：試聽室 171 項素材的交換檔，都能被共用的讀取程式接受，長度正確；WMF 與 WRF 的音符數也和試聽相同。它沒有打開 01–05。

「實際匯入」由 `node scripts/receivers.mjs` 用各工具自己的匯入按鈕驗證。2026-12-25 執行結果：三個場景各一首，共 114 項 PASS、0 FAIL。這是瀏覽器自動操作，沒有人試聽。

| 送出 | 接收 | 格式檢查 | 實際匯入、播放、重新整理、編輯 |
| --- | --- | --- | --- |
| 主旋律 WMF | 01 旋律 | PASS | PASS |
| 第二段旋律 WMF | 01 旋律 | PASS | PASS |
| 和聲 WMF | 02 和弦 | PASS | PASS |
| 節奏 WRF | 03 節奏 | PASS | PASS |
| 整首 04 專案 | 04 拼貼 | PASS | PASS |
| 主旋律 WMF | 05 花園 | PASS | PASS |
| 第二段旋律 WMF | 05 花園 | PASS | PASS |

## 不會帶過去的

- WMF 沒有鼓；WRF 只有鼓。
- 六張卡的選擇、抽卡紀錄與版本只在 LITE 備份裡，04 專案帶不走。
- 不能從 01–05 匯回 LITE。
