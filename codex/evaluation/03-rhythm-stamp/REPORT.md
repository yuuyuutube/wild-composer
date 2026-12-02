# 03 RHYTHM STAMP 驗收與開發報告

2026-12-03，Codex 獨立軌。先完成 04 與 Library Vol.01 基線正式發佈（07e6bdd），完成 04 全部剩餘功能後獨立提交（06a3249），再新增 03。另一軌與使用者正式站作品庫未改。WMF schema 沒有改動。

## 實際完成

P0：16 格演奏台／16 portable 角色／三 kit；共用 AudioContext、循環 raw take 疊錄與逐輪 Undo；真正離格畫布、時間／聲部移動與數值編輯；24 功能印章、30 個既有 Groove；原始／輕整理／整齊／Swing／疏密／力度候選；原版／安靜／高潮／過門家族；七步正式 Wizard；WRF、WAV、鼓 MIDI、完整備份；01／02／04 adapter。

P1：回溯捕捉（最近 1/2/4/8 小節及原相位）、raw 與補償 offset、私人印章與既有 Curator 偏好、前後微時序／呼吸／回答／固定低鼓／換角色／相位 wrap／局部變奏／過門、逐小節候選、短鏈與接縫聽測、Rhythm First 的同音／三音／逐音自訂及 WMF→節奏、對齊 stems、MIDI／Gamepad 可用性檢查與 MIDI mapping。硬體支援寫成條件能力，沒有虛構連接成功。

## 共同契約

新增獨立 WRF schema、runtime validator、WRF-V0.1.md 與精確共通 fixture。voices=3／hits=13、532／978／1450／2903／5312 等非格點時間、重複時間、velocity=0、未知 extensions 都有實質測試。時間／力度均為具體資料，接收端不再次 Swing；未知 kit 依 role 退回 Paper 合成聲音，原私有內容不刪除。WMF 作伴奏或 pitched melody；WRF 另檔、native 全存，不把無音高鼓擊偽造為旋律。

## 驗收矩陣

| 編號 | 結果與界線 |
|---|---|
| R01 | PASS：隔離 4279 空白二小節實際按 pad 錄製、停止錄製後續聽，再看真實印記。 |
| R02 | 桌面滑鼠 PASS，鍵盤路由與輸入保護已實作；真機觸控／同時多指／壓力 NOT TESTED。 |
| R03 | PASS：真實持續錄製四個非空 take（輪次 0／4／5／16，其他輪未敲）。保存 audioTime、absoluteTick、rawTick；另一次新增 take 後 Undo，前四 take 留下。 |
| R04–R06 | PASS：離格原始事件、格線不改資料、0% exact identity、100% 格點、等距往前、Swing 固定來源一次、鎖定與 crop／wrap 邊界。 |
| R07 | PASS：候選不改原作、採用／Undo 實際 UI。比較從同一來源，重新修改不偷偷套過期候選。 |
| R08 | PASS：24 真實功能片段、ghost 合奏與採用 UI；overlay 同聲同時不加倍、replace 僅指定聲部範圍、留白是真刪事件。 |
| R09 | PASS：16 角色實際訊號互異、三 kit、gain/mute/solo 與 open/closed choke；數值不等於真人認定的音質。 |
| R10 | PASS：四個獨立具體家族，事件及 WAV 不同、原版不變。 |
| R11 | PASS：正式 RhythmEngine 在真正 AudioContext 運行 307.2453 秒，100 BPM／四小節／32 完整循環，理論32輪307.2秒；最大提交延遲0、累積相位誤差0，最多4聲源，停止後0。末次 stop 回呼含第33輪的短起頭，並未冒稱33輪完整。 |
| R12 | PASS 基本 UI start/stop/pause 與 tempo 取消；seek／resume 共用同時鐘、backing offset 有實作。大量混合操作仍有人工壓測空間。 |
| R13 | PASS 單一 transport 的鼓／伴奏／合奏與獨立監聽；長循環實測不依 UI frame 觸發。 |
| R14 | PASS：空白錄製、既有 preset、印章三種進入行為；preset＋印章路徑完整走到第7步保存。所有模式共用作品，不要求錄製才能結束。 |
| R15 | PASS：free-pitch fixture 在伴奏渲染後逐欄位不變，曲線與未知 extensions 保存。 |
| R16 | PASS：實際03→02採用→03帶伴奏；01／02共享 WRF adapter 自動音訊及資料驗證。另實測03→01採用WRF→播放→帶伴奏回03，成功。 |
| R17–R18 | PASS：實際03→04新增→選鼓片段→03過門→04僅替換原片段→整曲播放；native UI證據保存，純函式逐欄位驗證其他clips與原source不變。 |
| R19–R20 | PASS：共通 fixture精確 roundtrip、malformed／錯引用／重複ID／非法欄位／NaN／大小／事件數拒絕。 |
| R21 | NOT TESTED：未向另一 Agent 取得 WRF／kit 檔案，不能宣稱跨實作聲音一致。 |
| R22–R23 | PASS：既有回歸與舊作品路徑保留；四take／家族保存重載、原始時間和原聲部保留。 |
| R24–R25 | PASS：13組比較加一首完整作品，共14份實際44.1kHz PCM16 WAV、獨立header／PCM讀取；MIDI獨立parser確認channel10／PPQ／tempo／GM／尾端留白。節拍器不進成品。 |
| R26 | PASS停止後清理及預聽切換；訊號有餘裕，完整爆音與藝術品質仍需人耳。 |
| R27 | 390px 實際視圖 scrollWidth=innerWidth=390，桌面與手機截圖保存；專心敲擊實際顯示全部16格與錄製控制，返回步驟通過；真實行動裝置手勢／多指／筆壓 NOT TESTED。 |
| R28–R30 | 功能不是假按鈕；38.75秒範例含原版／安靜／高潮／過門／留白，提供完整03／04備份、WRF家族、pitched WMF、MIDI與manifest。素材為規格原創基準與agent實際按pad錄音，並非使用者的私人音樂。 |

## P1 實測與聽測素材

實際 UI 回溯保存最近一小節的兩個木塊 hit（2970／3397 tick）→三音路徑→01「另開並接著畫」，得到兩個真正可編輯音符並播放。原先畫布101音留在作品庫，沒有把生成旋律鎖成伴奏。raw take轉印章／private lineage及各進階操作有實作；完整硬體／Safari未測。

`reference-groove` 精確共通 fixture；`timing-study` 同一真實演奏的 raw/light/grid/swing；`section-family` 四小節家族；`same-harmony` 同一referenceA與三種鼓；`first-rhythm-song` 38.75秒完整作品；`rhythm-first` 保留木塊起音的真正旋律。固定音量、不各自正規化，最大peak約.271，沒有藉大聲當作品較好。metadata與verification提供來源、kit、事件、長度、peak／RMS；不是LUFS或人耳美學認證。

實測發現並修正：停止錄製後 Undo 按鈕仍 disabled；首次未播放時 position=NaN 使蓋章小節為空；03旋律送01誤走和聲鎖定管道；鼓用WMF容器缺少契約最小聲部；WRF多聲部音量未乘入04。修正後分別重新實測或以音訊回歸測試確認。

## 邊界

固定4/4與單tempo，不開發P2奇數拍／自由速度、外部音訊取onset、完整DAW。MIDI FX無固定GM對應明示略過，WRF／WAV仍有。私人kit為合成近似，未知metadata保留但不執行。真機壓力、MIDI／Gamepad、Safari、另一Agent交換及人耳偏好未測；不要將技術PASS當成所有人一定喜歡。

## 發佈前補完

補完指定 take 的私人印章與 retrospective 相位、不同聲部配置的短鏈、手動修改後再 Swing 的資料保護、候選跨循環的排程快照及快速連按播放的取消。分軌匯出使用固定專案快照，避免中途改狀態。隔離4279真實 UI 完成私人印章保存／重開／單聽／採用、家族短鏈接縫、實際多檔分軌下載、音色切換／暫停／定位／BPM／保存重載，console無錯誤。原201項加3項資料回歸，共204項通過。真機與另一Agent交換仍未測；本輪未改WMF或WRF契約。
