# WRF v0.1 — Wild Rhythm Format

獨立於 WMF v0.1；WMF schema 完全不變。規範來源是雙 Agent 03 prompt §13。UTF-8 `.wild-rhythm.json`，最多 10 MiB；無程式、網路或外部資源執行。

頂層必填 format=`wild-rhythm`、version=`0.1.0`、kind=`rhythm`、非空 id、string title、ppq=960、meter=[4,4]、有限 tempoBpm 20–400、lengthTicks 為 3840 倍數且 1–64 小節、voices、hits。可選 extensions object，未知內容完整保留。頂層／voice／hit 其他欄位不允許。

最多 64 voices：非空 id/name、role、gain 0–1；可選 extensions。角色依 schema 的 16 種列舉。最多 10000 hits：非空 id/voiceId、整數 tick ≥0 且 < lengthTicks、velocity 0–1；可選 extensions。各 ID 集合唯一，引用存在。可有空 hits、重複時間、同聲部同時多 hit、velocity=0；匯入不去重。

所有時間與力度是已採用的具體結果，接收端不得重新套 swing／quantize／humanize。未知 kit 依 role portable fallback，原 metadata 保留；Codex 原創合成不是樂器錄音。共通 fallback closed-hat 會截短同 kit 的 open-hat，資料本身不刪除。

[JSON Schema](wrf-rhythm-v0.1.schema.json) 管結構；runtime 額外驗證 byte size、ID 唯一、voiceId 引用與 tick < lengthTicks。共通 [fixture](../fixtures/rhythm-reference.wild-rhythm.json) 精確保留 3 voices／13 hits／非格點與 `test.reference`。

WRF 只交換鼓點；伴奏 WMF 需另外攜帶。Codex native `.rhythm-project.json` 包含 raw takes、backing、kit、家族與 Wizard，不是跨 Agent 共通格式。私有 extensions 保存不代表其他實作能重現同一 rich 音色。
