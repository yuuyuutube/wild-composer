# evaluation/phase-1.1 · Claude 軌

Phase 1.1 的 A/B 素材。第一階段的基線還在上一層 `evaluation/`，沒有被覆蓋。

這裡的音訊都是用 App 實際使用的同一套聲音程式碼渲染的（開發用頁面 `/eval.html?task=phase11`）；截圖和交叉匯入檔來自 `npm run e2e:1.1`。

| 路徑 | 內容 |
|---|---|
| `grooves/*-96bpm.wav` | 12 種鼓點，96 BPM、4 小節（10 秒加尾音），律動音量 0.55、總音量 0.8，增益參考完全相同。各自的 pattern、用到的鼓聲、峰值與 RMS 記在 `report.json → grooves` |
| `same-melody/` | 共同 `melody-reference` 的主旋律（時間、音高、時值、力度都沒改），用琥珀琴演奏：純旋律、配 Velvet Groove、配 Midnight Jazz。三份走的是 App 裡「包含目前鼓點」同一條匯出路徑 |
| `inspiration/{window,steps,island}` | 三首只用骰子與印章拼出來、再手動修改的原創片段（.wild.json＋純旋律 WAV＋含鼓點 WAV）。每一步怎麼做的都記在 `report.json → inspiration.*.steps` |
| `cross-import.wild.json` | 透過 UI 用骰子、無重力骰子、背景印章和「裝飾」實際做出來的多聲部素材：有休止、微分音與滑音、可攜音色、來源資訊（insp extension）和律動 extension |
| `roundtrip/` | 共同 fixtures 在 1.1 版本中的 round-trip 回歸結果（語意相等） |
| `screenshots/` | 空畫布、骰子候選、沒有空位時的提示、印章候選、疊加後、律動面板、交叉匯入、底稿、手機 |
| `e2e/` | e2e 下載的檔案與 `e2e-1.1-report.json` |

建議匿名試聽的順序：先聽 `grooves/`（不看名字），再聽 `same-melody/` 的三個版本，最後聽 `inspiration/`。

說明文件：`../../docs/TEST-REPORT-1.1.md`、`../../docs/DECISIONS-1.1.md`。
