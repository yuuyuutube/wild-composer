# 封存（2026-12-25）

| 內容 | 原本位置 | 狀態 |
|---|---|---|
| [`05-melody-garden-v1/`](05-melody-garden-v1/README.md) | `claude/05-melody-garden/` | 舊版 05（garden-engine/2），由新的 `claude/05-melody-garden/` 取代 |
| [`lite/`](lite/README.md) | `claude/lite/` | CLAUDE LITE |
| `evaluation/05-melody-garden-v1/`、`evaluation/lite/` | `claude/evaluation/…` | 兩者的測試證據與聽測包 |

只搬了位置，程式行為沒有改。唯一的修改是相對路徑（`@core` 等共用程式多了一層 `../`）。
兩者仍可在原資料夾裡 `npm run build`、`npm run dev`。

舊版 05 的瀏覽器資料庫叫 `wild-composer-claude-05`。新版不會改動、也不會刪除裡面的作品。
