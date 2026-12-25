# WILD COMPOSER · Claude 軌

| 作品 | 位置 | 狀態 |
|---|---|---|
| 01 MELODY PAINT 旋律畫布 | [`01-melody-paint/`](01-melody-paint/README.md) | 1.0／1.1／1.2 與 P2 完成（含精靈） |
| 02 CHORD PALETTE 和聲調色盤 | [`02-chord-palette/`](02-chord-palette/README.md) | 2.0 與 2.1 MUSICAL BLUEPRINT：P0、P1、P2 完成 |
| 03 RHYTHM STAMP 節奏印章工作室 | [`03-rhythm-stamp/`](03-rhythm-stamp/README.md) | P0、P1 完成（含精靈、導覽）；P2 待辦（暫緩） |
| 04 MUSIC COLLAGE LITE 音樂拼貼工作室 | [`04-music-collage/`](04-music-collage/README.md) | P0、P1、P2 完成 |
| 05 MELODY GARDEN 旋律育種花園 | [`05-melody-garden/`](05-melody-garden/README.md) | 2026-12-25 從頭重做（v2）；P0 完成，P1 部分完成 |
| 06 SOUND SCULPTURE 聲音雕塑 | [`06-sound-sculpture/`](06-sound-sculpture/README.md) | 2026-12-25 完成 P0 |
| 07 BASS WEAVER 低音編織 | [`07-bass-weaver/`](07-bass-weaver/README.md) | 2026-12-25 完成 P0 |
| 08 MELODIC DIALOGUE 旋律對話 | [`08-melodic-dialogue/`](08-melodic-dialogue/README.md) | 2026-12-25 完成 P0 |
| CLAUDE LITE 選卡片作曲 | [`lite/`](lite/README.md) | 2026-12-25 從頭重做；六步流程、快速模式、匯出、試聽室完成 |

共同規格：`../docs/wild-composer-kit/`（唯讀）。這個資料夾不讀取也不修改 `../codex/`。

本地資料（IndexedDB）：`wild-composer-claude-01`、`wild-composer-claude-02`、`wild-composer-claude-03`、`wild-composer-claude-04`、`wild-composer-claude-05`。開發 port：01 是 5180，02 是 5190，03 是 5210，04 是 5200，05 是 5230，LITE 是 5240（資料庫 `wild-composer-claude-lite-2`），06 是 5250，07 是 5260，08 是 5270（資料庫 `wild-composer-claude-06`、`-07`、`-08`）。新版 05 的花園放在 `wild-composer-claude-05-vine`，舊版的作品留在 `wild-composer-claude-05`，不會被改動。

封存：[`archive/`](archive/README.md)（舊版 05 與舊版 CLAUDE LITE）。

## 導覽

- 01、02、04 都有一個可以跳過的導覽：照亮真的介面，說明這個單元能做出什麼、核心能力、會練到什麼、下一站拿它做什麼。
- 第一次打開時上方會出現小小的邀請（手機上是導覽按鈕的紅點），不會自己打開；隨時可以按指南針按鈕再看。
- 設計、每一步的文字和測試：[`docs/TOUR.md`](docs/TOUR.md)。

## 素材庫第一冊（LIBRARY EXPANSION VOL. 01）

- 素材從 205 個增加到 586 個（印章、骰子策略、底稿、律動、音色、色票、配方、演奏方式、平行世界、煉金）。舊素材一個都沒改，舊作品聲音不變。
- 01 和 02 上方的「素材館」可以一個一個試聽、盲聽、A/B、標記、隱藏、加標籤；兩邊共用同一份標記。
- 精靈的「換一批」會從素材庫挑三個不同個性的候選。
- 說明、品質檢查和現況：[`docs/LIBRARY-01.md`](docs/LIBRARY-01.md)。

## 01 ↔ 02 一起用

- 在 02 做好和聲 → 精靈完成頁或「匯出」按「帶去 01 畫旋律」，01 會開成新作品：和聲鎖成伴奏，直接在上面畫。也可以選「帶去 01，一步步寫旋律」。
- 在 01 畫好旋律 →「匯出」或精靈完成頁按「帶去 02 配和聲」，02 會開成新作品，左邊直接出現替這段旋律找的三組和聲；想試別組時選「做成新版本」，原本的和聲留著。
- 每次交接都會先存好、再開成**新**作品，原本的作品不會被改。正式網站上是一鍵完成；在開發伺服器上會改成下載 `.wild.json`，再到另一邊匯入。
- 整條流程的驗收：[`docs/STEP6-INTEROP.md`](docs/STEP6-INTEROP.md)。


## 04 和 01／02 一起用

- 04 的素材庫可以直接讀同一個網站上 01、02 存的作品（只讀，不改），也可以匯入 `.wild.json`。
- 在 04 選一段 →「帶去 01 畫旋律」或「帶去 02 換和聲」；01／02 上方會出現「帶回 04」，回到 04 時會先問要怎麼放回去，原本的段落與其他樂手不會被動到。
- 驗收與聽測素材：[`04-music-collage/docs/TEST-REPORT.md`](04-music-collage/docs/TEST-REPORT.md)、`evaluation/04-music-collage/`。

## 03 和 01／02／04 一起用

- 節奏交換檔 WRF v0.1（`.wild-rhythm.json`）：[`03-rhythm-stamp/contracts/WRF-V0.1.md`](03-rhythm-stamp/contracts/WRF-V0.1.md)。驗證器放在共用核心，四個工具讀同一份。WMF v0.1 沒有任何改動。
- 01、02 的「律動」面板多了「我的節奏」：匯入自己的節奏、在 03 編輯、匯出成 WRF、改回原本的鼓點。帶回去時只換鼓，旋律與和聲不動（同一首就地換、可以復原）。
- 04 可以匯入 WRF 當成節奏積木；選一個鼓片段按「在 03 編輯節奏」，回到 04 時先預覽，你決定才換。
- 03 的「長旋律」（RHYTHM FIRST）把一段節奏長成旋律，一鍵帶去 01：另開新作品，伴奏鎖住、長出來的旋律可以繼續畫、鼓點當 groove。
- 驗收與聽測素材：[`03-rhythm-stamp/docs/TEST-REPORT.md`](03-rhythm-stamp/docs/TEST-REPORT.md)、`evaluation/03-rhythm-stamp/`。

## 05 和 01／02／03／04 一起用

- 01、02 的「匯出」與 04 的段落工具多了「帶去 05」：旋律成為一顆種子，其他聲部（02 的和聲、04 的伴奏）成為它生長的世界。
- 05 的任何一顆種子都可以帶去 01（含伴奏）、02（試和聲）、03（旋律的起音變成 WRF 節奏）、04；從 04 來的旋律會帶著回程資訊，帶回 04 時由 04 預覽、你決定怎麼放。
- 04 會自動讀到 05 花園裡的作品（只讀）。
- 驗收與聽測素材：[`05-melody-garden/TEST-REPORT.md`](05-melody-garden/TEST-REPORT.md)、`evaluation/05-melody-garden/`。

## 06／07／08 和前面的工具一起用

- 三個工具共用 [`kit/`](kit/docs)：播放器、樂器格式、12 首示範歌。樂器格式的說明在 [`kit/docs/INSTRUMENT-CONTRACT.md`](kit/docs/INSTRUMENT-CONTRACT.md)，樂手人格在 [`kit/docs/PLAYER-CONTRACT.md`](kit/docs/PLAYER-CONTRACT.md)。
- 作品都存成 WMF v0.1。誰是旋律、低音、和聲，記在擴充欄位 `claude.wild-composer.ground`；08 的輪流記在 `claude.wild-composer.turns`。WMF 本身沒有改動，舊工具看不懂的部分會原樣保留。
- 04 可以直接讀 06、07、08 的作品；放進 08 的對話時會先問要不要照輪流分段。
- 分享圖與手機圖示用各工具自己的繪圖程式產生：`node kit/scripts/brand.mjs`。
