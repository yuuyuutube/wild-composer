# 05 MELODY GARDEN 開發紀錄

開工快照：main 8844970；03／04及Library已推送，gh-pages 94c18d5。既有204項回歸通過，另增2項排程測試。03私人印章、短鏈、分軌及混合transport UI通過，WMF／WRF契約不修改。正式試玩與私人創作資料未被隔離測試覆寫。

規格05共550行完整閱讀，搭配既有MASTER／01各期／02各期／03／04／Library／WMF／WRF及本軌開發與驗收文件。P0-A先完成一顆種子→手改／演化→採用→保存；P0-B再擴展鎖定、雜交、下一句、8–16小節；P0-C完成五項Gym、四條Wizard、互通與音檔，通過後才推進P1。

美術：不以隨機植物裝飾音樂。枝條高度與走向取自相對音高，葉長取duration，節點間距取onset，葉面取velocity，曲線取pitchCurve。形態是描述，不是品質評分。沿用紙張與植物色，但給05更明確的溫室／標本桌與枝葉線條。

資料：獨立Garden DB、不可變WMF revisions、多父代DAG、明示環境快照、clip instance樂句帶、共同Undo。候選不寫入正式revisions。原始import snapshot保存；新版本保存具體事件及操作參照。未知extensions不執行。正式交換沿用WMF、WRF分檔，不增加Garden共通schema。

## 完成紀錄（2026-12-03）

P0-A／P0-B／P0-C及P1增量均已落地。完整清單、G05-01–42、實際UI證據、聲音／資料驗證與未測限制見 `evaluation/05-melody-garden/REPORT.md`；簡明操作見 `05-melody-garden/README.md`。自動測試229項，29組比較、60 WAV、29 MIDI、7可還原花園，四輪實際播放153.661333秒、phaseError=0、剩餘sources=0。沒有修改WMF／WRF契約或另一軌程式。

模組邊界：music為合法事件與鎖定；variation為演化／雜交／生長與有限批次；model為不可變revision與DAG；environment為獨立背景與來源可信度；journey為具體樂句帶；editor與gym保留手工創作；exchange處理指定目標，不猜主旋律。可供未來角色重用，不預先實作其他Roadmap工具。

## 深入培育補完（2026-12-03）

完成局部配時／片段重排／和聲重塑、十方向指定、共生設定、累計鎖定的私人技法路線、手工單特質 Gym、跨代圖與 A/B、SVG／PNG／動態植物、預設關閉的私人選擇描述、真實送出足跡、草稿及非覆寫還原。舊二十四素材逐份比對已發布 WMF 完全相等，再新增三個手工四小節主題。完整花園帶走相關 Curator 記憶與筆記；WMF／WRF schema 無變動。

新增模組：workbench（選區與音樂變換）、routes（有界組合策略）、manual（手工限制與音域）、insights（描述與 DAG）、records（草稿／收藏／足跡）、specimen（原生 SVG）。garden-1.1 只標記新增結果，舊作品不重算。可編輯事件上限依選區計算，保護外音符逐事件留存；和聲／播放一致尊重 backing offset 與 repeat／stop。

全站254 tests；新增17比較／34 WAV／17 MIDI，共46比較／94 WAV／46 MIDI。實際七個版本資料、256分枝容量、完整備份還原、05→04及19.2667秒播放驗收通過。證據、P1/P2對應與未測：[深入培育報告](../evaluation/05-melody-garden/complete/REPORT.md)。真人美學、真機及另一 Agent 05 交換仍未測。
