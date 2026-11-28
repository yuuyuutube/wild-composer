# evaluation/ · Claude 軌

這裡的每個檔案都是實際產生出來的：音訊是在瀏覽器裡用和 App 相同的聲音程式碼（OfflineAudioContext）渲染的，`/eval.html?task=all` 會重新產生這些檔案；截圖、匯出檔和交叉匯入素材來自 `npm run e2e`。

| 路徑 | 內容 |
|---|---|
| `roundtrip/*.roundtrip.wild.json` | 兩份共同 fixture 原樣匯入再匯出的結果（已確認語意相等，見 `report.json`） |
| `wav/*.portable.wav` | 兩份 fixture 用可攜音色渲染（44.1 kHz／16-bit／立體聲） |
| `midi/*.mid` | 兩份 fixture 的 MIDI |
| `timbres/reference-lead-*.wav` | 共同 reference 的主旋律（速度、時間、音高、力度都相同），分別用本軌 11 種音色演奏；音量依 RMS 對齊，沒有逐檔正規化 |
| `demos/{quiet,turn,drift}.{wild.json,wav}` | 三首原創示例：留白（安靜）、轉折（律動與轉折、含一個微分音的彎音）、漂流（無重力滑音、顆粒、微分音） |
| `cross-import.wild.json` | 透過 UI 實際畫出來的素材，給另一軌匯入（2 個聲部、4 筆筆觸、不在格點上的時間、微分音與滑音、可攜音色加上 extensions） |
| `screenshots/` | 初始畫面、創作後、匯入、色票、音色、刪除確認、手機、平板 |
| `report.json` · `loudness.json` | 長度、峰值、RMS、NaN 檢查、round trip、MIDI 解析結果 |
| `e2e/` | e2e 下載的檔案、`e2e-report.json`（42 項檢查）、`stress-report.json` |

建議聽的順序（AB-EVALUATION §3）：先聽 `wav/` 比較兩軌的共通基準，再聽 `timbres/`，最後聽 `demos/`。

說明文件：`../docs/TEST-REPORT.md`（測試結果、未驗證項目）、`../docs/DECISIONS.md`（設計與技術決策）。
