# WILD COMPOSER · Claude 軌

| 作品 | 位置 | 狀態 |
|---|---|---|
| 01 MELODY PAINT 旋律畫布 | [`01-melody-paint/`](01-melody-paint/README.md) | 1.0／1.1／1.2 完成（含精靈） |
| 02 CHORD PALETTE 和聲調色盤 | [`02-chord-palette/`](02-chord-palette/README.md) | 2.0 與 2.1 MUSICAL BLUEPRINT：P0、P1 完成，P2 未做 |

共同規格：`../docs/wild-composer-kit/`（唯讀）。這個資料夾不讀取也不修改 `../codex/`。

本地資料（IndexedDB）：`wild-composer-claude-01`、`wild-composer-claude-02`。開發 port：01 是 5180，02 是 5190。

## 01 ↔ 02 一起用

- 在 02 做好和聲 → 精靈完成頁或「匯出」按「帶去 01 畫旋律」，01 會開成新作品：和聲鎖成伴奏，直接在上面畫。也可以選「帶去 01，一步步寫旋律」。
- 在 01 畫好旋律 →「匯出」或精靈完成頁按「帶去 02 配和聲」，02 會開成新作品，左邊直接出現替這段旋律找的三組和聲；想試別組時選「做成新版本」，原本的和聲留著。
- 每次交接都會先存好、再開成**新**作品，原本的作品不會被改。正式網站上是一鍵完成；在開發伺服器上會改成下載 `.wild.json`，再到另一邊匯入。
- 整條流程的驗收：[`docs/STEP6-INTEROP.md`](docs/STEP6-INTEROP.md)。

