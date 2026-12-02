# 03 RHYTHM STAMP 節奏印章工作室

用耳朵和手指創造節奏。`#guide` 七步正式 Wizard、`#studio` 演奏與拼貼、`#lab` 律動實驗，共用同一作品與復原歷史。

手機可先按「專心敲擊」，16 格與錄製控制可同時看見，再返回當下步驟。

先玩：從空白或已有鼓點開始，選幾個聲音，按開始疊錄，使用滑鼠／觸控或 1234、QWER、ASDF、ZXCV 敲面板。它們是 16 個樂器，不是步進格。停止錄製可繼續聽；每一輪 take 保留 raw 音訊時鐘。也可以完全不用錄製，靠功能印章走完整個 Wizard。

時間畫布顯示真正離格位置。格線切換只改視圖；拖印記改時間／聲部，框選、複製貼上、重複小節、力度、靜音、鎖定與數值編輯。播放中修改顯示下一輪生效；定位、BPM、停止／切頁會收音，不偷偷累加 transport。

24 個功能型局部印章：心跳、步伐、手掌、細節、切分、對話、過門、句點、留白、野生。Ghost 可單聽或合奏，採用才改；疊加的同聲同時印記不加倍。既有 30 組 Groove 全數可作起點。私人印章沿用共通 Curator 偏好鍵，不另建衝突收藏。

原始／輕整理／整齊、Swing、疏密與力度先比較再採用。整理 0% 不改，等距 tie 往前；Swing 以明確 8/16 subdivision 和固定來源計算一次。保護低鼓／軍鼓與鎖定事件；另有前後微時序、回答、相位 wrap、換角色、過門等有界候選。

家族有原版／安靜／高潮／過門，可各自修改並更新版本，短鏈只作接縫試聽，整首仍由 04 管理。回溯捕捉保留最近八小節的工具內演奏、選 1/2/4/8 小節與原相位；不開麥克風。延遲補償可自行設 offset，raw 仍保留，不宣稱零延遲。

Rhythm First：單聲部或已選事件 → 同一音高、三個音、自選每音音高／長度／留白 → 真正 WMF → 01 繼續畫。同時事件明示取第一 ID，實際起音不吸附。可反向匯入 WMF 起音作節奏。

16 種原創 one-shot 合成角色、三種 kit。Paper 的既有低鼓／軍鼓／hat／ride／wood 波形保留；其他聲音以獨立共振、瞬態與包絡設計。Closed/Open hat 有 choke。MIDI／Gamepad 僅裝置及瀏覽器可用時啟用；本機沒有硬體驗證，介面不冒稱已連接。

01／02 的律動夥伴可匯入／匯出 WRF，送到 03 加伴奏演奏，再預覽採用。04 可匯入真正 WRF 鼓片段，重複／裁切／混音與局部替換；送03保留原project/section/clip，回來只有明示選擇才更新。不同 origin 用 WRF 與伴奏 WMF 配對檔案。未將鼓點假裝成 pitched notes。

WRF 共通規格見 [WRF-V0.1](../contracts/WRF-V0.1.md)。native 備份保留所有 takes／伴奏／聲部／kit／家族／Wizard。自動存檔使用獨立 `wild-composer-codex-rhythm-v1`，不遷移 01／02／04 庫。WAV 只聽鼓／伴奏／合奏、自然尾音／精確循環，可取消；節拍器不匯出。MIDI channel 10、GM 角色，FX 沒有固定對應明示略過。P1 對齊 stems 共同起點與尾長，無各自正規化。

限制：固定 4/4、單 BPM、音訊一次四分鐘；WRF 64 小節／10000 擊、native 32 MiB／256 takes／64 家族／80 私人印章，canvas 超過16voices仍可編輯而面板只對應前16格。真機多指、壓力、Safari、MIDI／Gamepad與另一 Agent交換、人耳偏好仍需實測。未開發 P2 奇數拍、自由速度或音訊 onset 辨識。

驗收與音檔：[共同聽測室](../evaluation/03-rhythm-stamp/index.html)、[REPORT](../evaluation/03-rhythm-stamp/REPORT.md)。執行 `node --test tests/*.test.mjs`、`node scripts/evaluate-rhythm.mjs`、`node scripts/verify-rhythm.mjs`、`node scripts/build-pages.mjs`。
