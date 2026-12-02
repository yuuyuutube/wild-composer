# 05 MELODY GARDEN 開發紀錄

開工快照：main 8844970；03／04及Library已推送，gh-pages 94c18d5。既有204項回歸通過，另增2項排程測試。03私人印章、短鏈、分軌及混合transport UI通過，WMF／WRF契約不修改。正式試玩與私人創作資料未被隔離測試覆寫。

規格05共550行完整閱讀，搭配既有MASTER／01各期／02各期／03／04／Library／WMF／WRF及本軌開發與驗收文件。P0-A先完成一顆種子→手改／演化→採用→保存；P0-B再擴展鎖定、雜交、下一句、8–16小節；P0-C完成五項Gym、四條Wizard、互通與音檔，通過後才推進P1。

美術：不以隨機植物裝飾音樂。枝條高度與走向取自相對音高，葉長取duration，節點間距取onset，葉面取velocity，曲線取pitchCurve。形態是描述，不是品質評分。沿用紙張與植物色，但給05更明確的溫室／標本桌與枝葉線條。

資料：獨立Garden DB、不可變WMF revisions、多父代DAG、明示環境快照、clip instance樂句帶、共同Undo。候選不寫入正式revisions。原始import snapshot保存；新版本保存具體事件及操作參照。未知extensions不執行。正式交換沿用WMF、WRF分檔，不增加Garden共通schema。

## 完成紀錄（2026-12-03）

P0-A／P0-B／P0-C及P1增量均已落地。完整清單、G05-01–42、實際UI證據、聲音／資料驗證與未測限制見 `evaluation/05-melody-garden/REPORT.md`；簡明操作見 `05-melody-garden/README.md`。自動測試229項，29組比較、60 WAV、29 MIDI、7可還原花園，四輪實際播放153.661333秒、phaseError=0、剩餘sources=0。沒有修改WMF／WRF契約或另一軌程式。

模組邊界：music為合法事件與鎖定；variation為演化／雜交／生長與有限批次；model為不可變revision與DAG；environment為獨立背景與來源可信度；journey為具體樂句帶；editor與gym保留手工創作；exchange處理指定目標，不猜主旋律。可供未來角色重用，不預先實作其他Roadmap工具。
