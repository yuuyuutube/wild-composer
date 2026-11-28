# Phase 1.1 實際驗收

2026-11-28，Codex 本機增量。S0 基線 22 項及 build PASS；S1–S4 完成主要實作；S5 完成部分 P1，S6 交付以下實測與素材。沒有改共同 schema、另一軌、正式網站或既有資料庫；未提交／推送／部署本輪變更。

環境：macOS、Node 24.22.3、Codex Chromium 158、AudioContext 48000Hz，WAV 44100Hz / PCM16 mono。獨立測試 origin 127.0.0.1:4274，正式與舊 origin 不受影響。保留原 evaluation 的測試與 A/B 基線。測試用庫有三層九音的 UI 創作，未拿正式作品做清空或刪除測試。

## 實際命令及證據

- `node --test tests/*.test.mjs`：34/34 PASS，含原22項與新增12項。輸出 `unit-results.txt`。
- `node scripts/build.mjs`：PASS，無外部套件。新增模組依相對 URL 進入 dist。
- `node scripts/evaluate-phase11.mjs`：12份實際渲染比較 WAV、3份原創 WMF、cross-import與兩份fixture roundtrip。音訊數據見 `audio-metrics.json`。
- Python wave / struct 獨立解析本目錄13份 WAV（另含 UI WAV）：44100Hz/16-bit/mono、非空、無滿幅 clipping。
- 真實 UI：空白骰子預聽→取消→重新產生→採用，接著地平線與閃光採用，變成3軌9音。reload 後保留作品、鼓點與底稿。連續再抽30次後原作仍為9音。含鼓WAV下載與Node共用renderer bytes完全相等（`ui-verification.json`，10秒，peak .152173）。
- 真實 AudioContext 快速測試15項 PASS（非mock），另含鼓點的960tick局部循環120.01秒：241次排程，maxSources=2，停止後0。原始輸出 `browser-results.json`。時鐘兩次讀取最大差5.12tick，約2.67ms@120BPM；不是耳機與螢幕硬體延遲量測。
- 實際390×844 viewport：innerWidth=390、document scrollWidth=390。候選可點按產生與取消。截圖在 screenshots/；未以此冒充實體 touch/Pencil。
- 觀察主頁 console error/warn 為空。未測惡劣 CPU 負載或作業系統休眠。

## 追加 Gate

PASS 僅表示列出的實測範圍；重要未實測或未實作列 NOT TESTED，不以單元測試假裝聽感通過。

| ID | 狀態 | 證據／界線 |
|---|---|---|
| I01 | PASS | UI空白生成候選，未採用音符0，預聽/取消後才採用6音；純函式無副作用 |
| I02 | PASS | UI再抽30次不堆疊、不寫正式作品；輪廓/節奏/力度有seed變化及十種性格；人耳辨識差異未測 |
| I03 | PASS | 同seed深度相等、20次採用Undo/Redo、附帶建軌原子恢復 |
| I04 | PASS | fingerprint檢查、Esc/cancel停止預聽；環境變化不能用舊候選提交；無原作副作用 |
| I05 | PASS | clip結尾明確拒絕並提示縮短/前移/延長；所有模板在三模式中驗證合法，極端聲壓與聽感未測 |
| I06 | PASS | 四類各4種、共16種事件模板，所有模式可驗證；背景/裝飾UI採用 |
| I07 | PASS | 位置/時長/錨點/音色/力度可重建候選，採用成普通notes；曲線伸縮單測 |
| I08 | PASS | 實際3軌9音保存重開，原主角保留；圖層音量、靜音/獨奏已實作，混音單測 |
| I09 | PASS | 空間磁力開關改變新背景音域、裝飾疏密，舊事件深度相等；聲音主觀優劣未測 |
| I10 | PASS | 三模式、浮點與曲線、WMF重開純函式回歸；未對舊素材套用磁力 |
| I11 | NOT TESTED | 3種DSP節拍音及無聲顯示已實作且DSP不同；逐種同步真實音訊聽測未做 |
| I12 | PASS（工程） | 六種pattern/重音不同，六份96BPM十秒鼓點WAV；風格是否成立等待人耳 |
| I13 | PASS（測得範圍） | 真實只聽鼓點待機、同engine；繪畫沿用獨立預聽聲部；未測真機Pencil邊畫 |
| I14 | NOT TESTED | 快速play/stop20次、seek/pause/context suspend真實回歸PASS；逐風格切換20次及所有tempo情境未完整實測 |
| I15 | PASS | 含鼓局部一拍loop兩分鐘、phase reset、hit wrap範圍單測；Stop來源歸零 |
| I16 | PASS（工程） | 舊200notes極端mix finite/小於.99；新增全部WAV合法有限、峰值有headroom。實際耳機音壓未測 |
| I17 | PASS | 3軌UI創作reload、具體hits/seed/patch與底稿保留，不自動播放；UI WMF普通roundtrip |
| I18 | PASS（自動化） | 原22項含兩份fixture深度往返、free曲線、未知extension；沒有DB migration |
| I19 | PASS | 新三份/實際UI WMF可驗證且往返；新鼓點私有extension保留。其他軌鼓點extension提示路徑已實作，未實際對方檔測試 |
| I20 | PASS | 預設render忽略鼓點/底稿、候選不在asset；原WAV/MIDI解析測試繼續PASS |
| I21 | NOT TESTED | 390px佈局、點按候選/取消、原鍵盤編輯可用；真機touch、Pencil、完整讀屏未測 |
| I22 | NOT TESTED（完整項） | 接續/回應/裝飾/變奏有選區輪廓與節奏上下文、曲線保留，無素材會提示；野生骰子未實作；聽感未測 |
| I23 | NOT TESTED | 僅完成基本空間磁力與原音高/拍點；獨立和聲/句子/呼應磁力未實作 |
| I24 | NOT TESTED | 私人印章永久收藏庫未實作；未放無效按鈕 |
| I25 | PASS（基本） | 八種區域提示，UI載入舊作品後音符9個不變，reload保持、關閉不刪音；無示範筆畫 |
| I26 | PASS | 真實UI勾含鼓WAV，與Node共用離線renderer bytes一致；不含節拍器、候選與底稿 |
| I27 | NOT TESTED | 沒有拿另一軌輸出做雙向匯入；提供cross-import供下一輪 |

## 限制與下一輪

本輪未實作私人印章庫、野生骰子、獨立進階磁力、12鼓組及多變體、底稿候選示範、P2伴奏。候選預聽暫停原播放，結束後手動恢復；鼓點設定/速度切換採安全暫停，不是無縫換pattern。所有素材可拒絕，不宣稱音階內必定和諧。

同時間同軌可以明選疊加，可能產生張力或擁擠；「取代」才裁切該候選時間區的舊音。改候選音色會另建軌，不改原軌patch。普通MIDI不還原私有mute/solo，UI明示輸出全部旋律軌。

還需要真機觸控、實體手勢取消、iOS Safari/Pencil、耳機/喇叭試聽、跨Agent互通。原v1未測G04/G08/G17/G18/G20仍保留，沒有因新增功能自動改PASS。

下一輪先以A空白不慌/B三層拼貼/C換律動/E留白自由/G保存短作品五個任務實玩，記錄想留下的旋律與不喜歡的聲音。若主觀方向成立，優先補私人收藏和更細緻的呼應／留白磁力，而非先增添更多preset。
