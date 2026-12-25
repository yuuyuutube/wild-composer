# 08 MELODIC DIALOGUE 測試報告（2026-12-25）

環境：macOS、Node 24、系統 Chrome（Playwright）。

## 已驗證

| 項目 | 結果 |
|---|---|
| 引擎單元測試 | PASS 163／163 |
| 型別檢查 | PASS |
| 真瀏覽器操作（滑鼠、觸控、鍵盤） | PASS 159／159，主控台沒有錯誤 |
| 桌面 1400×900、手機 390×844 截圖逐張看過 | PASS |
| 觸控目標 ≥44×44（360、390、768、1180 寬，各 31 個畫面） | PASS，螢幕鋼琴的黑鍵例外（手機上約 27px 寬，放大會蓋住白鍵） |
| 改完立刻重新整理不掉資料 | PASS |
| 「旋律獨立」印成音名與和弦讀過 | PASS |

## P0 對照

| P0 | 結果 | 證據 |
|---|---|---|
| DIALOGUE CANVAS | PASS | 畫、拖、拉長、斷句、擦掉；分開看或同一個音高看 |
| LISTENING ENGINE | PASS | 「聽見」頁列出引擎聽到的樂句與落點 |
| CALL & RESPONSE | PASS | 11 種回答，按「用這個」才寫入 |
| COUNTERPOINT GARDEN | PASS | 48 組示範裡，「旋律獨立」的句頭全部錯開、重拍全部在和弦音 |
| DIALOGUE MAGNETISM、MUSICAL RELATIONSHIPS | PASS | 八種關係，每個候選說明原因 |
| 留白控制 | PASS | 拿掉的音會列出來 |
| 至少八種人格、Player Profile | PASS | 十位；格式見 `kit/docs/PLAYER-CONTRACT.md` |
| THE JAM ROOM、BAND DIRECTOR | PASS | 每一輪都能回去；整團指揮 |
| TURN-TAKING | PASS | 04 可以照輪流分段：段落、總長、音都正確 |
| 專案內音樂記憶 | PASS | 收藏、不要、換背景、移除聲部都會記得 |
| PARALLEL CONVERSATIONS | PASS | 切換時位置不跳 |
| 原創對話素材庫 | PASS | 48 組 |
| Wizard、Studio、Laboratory、Mindset Tutorial | PASS | 四條路線、八個問題 |
| 保存、匯出、跨工具 | PASS | 01–07 來回；空間滿時改成下載並說明 |
| 劇情版可呼叫的核心介面 | PASS | `docs/ANOTHER-CHILDHOOD.md`、`scripts/story-demo.ts` |

## 未驗證（NOT TESTED）

- 好不好聽（聽測包 61 段，請你自己聽）
- 手機、平板、MIDI 鍵盤實機，Safari、Firefox
- 比 844 更矮的手機上「理由不用捲就看得到」

## 已知限制

- 換到不同調的歌時音不會移調，可能不合和弦；畫面會說明。
- 「旋律獨立」約 4% 的句子最高點仍和主旋律靠近，這時理由不會說錯開。
- 同一種要求有時找不到可用的答案，畫面會說原因。
