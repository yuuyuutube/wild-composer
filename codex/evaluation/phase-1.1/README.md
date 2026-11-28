# Phase 1.1 比較素材

啟動：在 codex 內執行 `node scripts/serve.mjs`，開啟 `/evaluation/phase-1.1/`；同一個本機伺服器的 `/` 是新畫布。正式網站未在本輪更新。

- `grooves/`：六種程序鼓點，96 BPM、四小節10秒，保留必要尾音。
- `same-melody/`：共同 reference lead 原音高／時值／力度／速度，純旋律、Velvet Groove、Funky Steps 各一份；同 patch、master 與 track gain。
- `inspiration/`：三份已採用骰子＋背景印章＋裝飾印章、再降低第一音力度的 WMF/WAV，包含三層、休止與自由曲線。檔案由純函式實際生成，不宣稱全部經 UI 手工創作。
- `cross-import.wild.json`：第三份自由作品的普通 WMF；`ui-created.wild.json` 若存在則是實際 UI 採用的作品。鼓點設定為私有 extension；另一軌可保留、不能保證播放此鼓點。
- 原兩份 fixture roundtrip 保留於本目錄，舊 evaluation 完整保留。
- `audio-metrics.json`：12 份 WAV 的 sample count、長度與 peak；`unit-results.txt` 為本輪實際 Node 測試輸出。

操作建議：先骰三次留一筆，再放背景地平線與裝飾閃光，改一個尾音；開／關律動比較，最後下載純旋律與含鼓 WAV。試聽時保持同一設備與舒適音量；不以音量或功能數量判定勝負。
