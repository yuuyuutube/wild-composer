# 04 MUSIC COLLAGE LITE 驗收與聽測

2026-12-02，Codex 軌。P0 創作路徑已實作並完成下述工程及真實瀏覽器操作驗證；P1 增量另列。人耳主觀美學、使用者自己的三件作品與真機觸控未測，不能以數值稱為通過聽感驗收。

## 前置 gate：01／02

原有 126 項測試全數通過。實際將 02 五小節素材帶到 01，在末段加入新音，再回 02；預設只選新增旋律，沒有重複伴奏，長度保留。實際匯出見 `s0/01-02-ui-return.wild.json`；原測試輸出 `s0/baseline-tests.txt`。01／02 原庫未遷移或刪除。

## 測試層級

- 自動回歸：159 tests，159 pass，含原有 126 項及 33 項 04 測試。完整輸出 `unit-results.txt`。
- 獨立檔案檢查：22 組共同 WAV／WMF；PCM reader 核對標頭、幀數、rate、peak／RMS，獨立 SMF parser 完整讀取 MIDI tempo、track、note-on/off、尾端休止，沒有重用 MIDI writer 當驗證器。`verification.json`。
- 真實操作：IAB Chromium，隔離的 localhost port 4279，使用 UI／實際 AudioContext、檔案選擇器與下載；沒有寫入使用者目前 port 4273 的本機庫。
- 主觀人耳、實際 Safari／iOS、觸控硬體、音訊裝置熱切換、quota 用盡、另一軌 04 成品互通：**NOT TESTED**。

## 真實完成的一首小品

作品「色紙走過的地方」使用共同原創 A／A1／A2，經 Wizard 選小小旅程、開場旋律結尾變奏、逐漸甦醒的聲部安排、把「發展」送 01 實際以鍵盤加入一個音、只帶回新旋律，再插入 960 ticks 的一口氣，命名保存並下載。不是單一 loop 直接複製。

五幕：開場 15360、一口氣 960、發展 15360、綻放 15360、歸途 15360 ticks。100 BPM，16.25 小節，音樂時間 39 秒，含自然尾音 WAV **39.35 秒**。同時實際下載 WMF、MIDI、完整備份；重載保留作品名與 Wizard 第八步。

`ui-first-composition.{collage.json,wild.json,wav,mid}` 是 UI 下載原件；`my-first-composition.*` 是以同一完整備份重現的共同聽測交付。主觀是否值得重聽由使用者評價，Agent 沒有冒稱人耳欣賞結論。

另實際從同作品的「發展」送到 02，改用琥珀和聲，返回僅替換指定和聲，取消低音選取。`ui-after-02-return.collage.json` 經獨立比較確認原素材快照、其他分鏡、原旋律與低音保持完全相同。現版 UI 已預設取消返回低音選取。

## C01–C40 證據矩陣

「程式」指 domain／renderer 自動驗證；「UI」指實際瀏覽器操作。未測範圍明列，不以程式通過宣稱全部裝置或聽感通過。

| 項目 | 結果與證據 |
| --- | --- |
| C01 舊功能回歸 | 原 126 tests 通過；五小節 02→01→02 真實 UI gate，原資料庫只讀。 |
| C02 三份素材 | 共同 A／A1／A2 逐一實際選檔、試播、確認；庫內三份，四幕十六小節。`three-file-import-ui.json`。收藏及來源不變程式驗證。 |
| C03 單一素材 | 實際單檔匯入、構圖；單來源不同出場／留白程式驗證。完整八步 UI 小品採三來源，單來源八步未逐步重做。 |
| C04 可攜聲部 | notes／tracks／curves／休止程式驗證，未知保留未分類並可手動指派；真實三聲部匯入。 |
| C05 rich fallback | 通用 WMF portable fallback 與 extensions 回歸通過，匯入介面明示；未與另一軌 04 rich 音色逐項人耳比較。 |
| C06 六構圖 | 六基礎＋四進階有實體事件，1／3 素材程式驗證；UI 採用十六小節旅程。 |
| C07 空白與自然長度 | 非整小節、首尾休止程式驗證；UI 小品實際加入四分之一小節留白。 |
| C08 獨立實例 | 唯一 ID、快照不變程式驗證；UI 複製一片段、只擦該片段、Undo 還原。 |
| C09 長曲同步 | 真實 AudioContext 64 小節 183.008 秒，含 loop、seek、pause／resume；最終 sources 0，errors []。`long-playback-ui.json`。未校準聲卡延遲。 |
| C10 BPM 選擇 | follow／new／取消不變程式驗證，匯入 UI 明示選擇；首份來源速度另開、後兩份跟隨實測。 |
| C11 編輯與 Undo | 重排／複製／拆分／裁切程式驗證，UI 複製與擦除／復原、SVG 真實滑鼠拖曳選時間成功。完整鍵盤重排未逐項重做。 |
| C12 刪除留白 | 預設同長空白、明示 ripple 程式驗證；UI 提供兩個獨立動作。 |
| C13 局部減法 | 原曲線完整恢復、部分恢復不破壞其他 gate、實例作用範圍程式及 UI 驗證。`restore-eraser-ui.json`。 |
| C14 減法 A/B 與鎖定 | `sculpt-before/after.wav` 實際不同音訊；鎖定內容保持，程式通過；主觀偏好未測。 |
| C15 鼓與共同時鐘 | 實際合成 hit、phase、同一 renderPlan／AudioContext；有鼓 64 小節與無鼓 UI 小品均完成。 |
| C16 六種生長 | repeat／ending／less／slow／higher／rhythm 等實際變奏程式通過；UI 採用結尾變奏，原版／候選 WAV 可比較。 |
| C17 創作自由 | 指定聲部、微分音與滑音不量化、其他聲部保持程式驗證；跨界長音保留，不自動吸附音階。 |
| C18 五基本轉場 | direct／breath／fade-in／fade-out／hush 有不同實體結果及程式驗證；UI 插入一口氣，三種接縫 WAV。 |
| C19 邊界與釋音 | 曲線裁切、重複、時間拉伸、跨界及合法輸出程式通過；ADSR／短邊緣 ramp、停止 sources 0。爆音與美感人耳未測。 |
| C20 有限播放結束 | 38.4 秒＋尾音實際自然停止、狀態「播放結束」、sources 0。`nonloop-playback-ui.json`。 |
| C21 混音 | gain、mute、solo、section gain 產生實際音訊差異／比例，程式通過；UI 有可操作控制。人耳一致性未測。 |
| C22 正式 Wizard | 三來源走完八步、實際短曲下載成功；題目以心動／故事／樂手／呼吸等直覺語言。 |
| C23 回頭與保存 | 模式切換、重載保留第八步、作品名與分鏡 UI 驗證；具體編排共享 history，候選可重抽／跳過。 |
| C24 候選安全 | 試聽不改快照、過期 revision 拒絕、Undo／Redo 具體事件程式驗證。 |
| C25 04↔01 | 真實選段送 01、畫新音返回、新旋律增一片段、原伴奏無重複；production adapter 程式回歸。 |
| C26 04↔02 | 真實改琥珀和聲返回；獨立比較來源／其他分鏡／原旋律低音不變；production adapter 程式回歸。 |
| C27 檔案交換 | 真實 file chooser 匯入不依賴原工具 DB；缺來源需手動目標、BPM／長度不符拒絕程式驗證。未跨兩個不同 origin 實際完整往返。 |
| C28 完整備份 | 程式深度相等含鼓／轉場／版本／Wizard；實際貼 UI 下載原件另開恢復、重載五分鏡及第八步成功。 |
| C29 fixtures | 原兩份 WMF 未編輯深度相等，未知 extensions 保留；source solo 只套一次，未知 note／track extension 回歸。 |
| C30 輸出合法 | 各變換與 22 份交付 WMF schema、引用、時間與曲線通過。 |
| C31 大曲輸出 | 實際把完成作品 WMF 的 101 音、四軌、62400 ticks 用檔案選擇器分別開進 01／02 並播放，保留 16.25 小節／39 秒，`whole-wmf-ui.json`。12000 音程式驗證輸出兩個合法平行聲部檔，同起點／全長；來源超大 metadata 明示拒絕。超限拆檔未逐份 UI 重做。 |
| C32 MIDI | 獨立完整 SMF parser 核對 tempo、PPQ 960、note 起止、軌與全長 EOT；UI 下載 MIDI 亦通過。未實際開外部 DAW。 |
| C33 WAV | 22 份音訊非靜音、有限值、合法時長／header，最高 peak 0.270341 以下，沒有觸發 limiter；真實 UI WAV 39.35 秒。 |
| C34 無效輸入 | 損毀 JSON／版本／引用／範圍／音高／超限拒絕，原作不變程式驗證；未對每種壞檔重做 UI。 |
| C35 播放資源 | 真實 seek／pause／resume／stop 與模式切換、preview 取消；64 小節結束 sources 0。失焦處理程式已接入，硬體換裝置與所有失焦情境未實測。 |
| C36 裝置與可及性 | 桌面 1440×900、390×844 窄畫面實測，整頁無橫向溢出；按鈕／輸入取代必須拖曳，文字標示並非只有顏色；真實觸控／螢幕閱讀器完整流程未測。 |
| C37 資源上限 | 四分鐘／事件／記憶體工作量／資料大小檢查與取消；64 小節實際播放及 WAV 完成；低記憶體真機未測。 |
| C38 實際短曲 | 39.35 秒 UI 小品，開始、變化、01 新旋律、留白與有限結束，WAV／WMF／MIDI／備份俱全。 |
| C39 誠實分類 | 本報告分程式、檔案解析、真實操作、人耳／裝置未測，不以 peak 或 pass 數代替美學。 |
| C40 交付 | 聽測室、22 組 WAV／WMF、編排備份、MIDI、stems、manifest、操作說明齊備；另一軌 04 **未測**。 |

## P1 與 P2

P1 已做：回應／倒影與祖先回看、手動親緣循環檢查、十種構圖、整曲／選段平行候選、獨立編排版本、主觀逐段起伏、五種進階轉場、共同起點 stems、明示時間拉伸。和聲橋梁使用既有 02 engine，兩候選只動接縫和聲，旋律／低音及原來源保持，替換回 direct 可撤銷其效果。

P1 聲音／資料程式驗證：局部平行編曲不改其他幕、emotion 略過鎖定、祖先快照不變、回應保留前句、stems 同起點與共同長度，浮點合奏誤差小於 1e-6；另交 PCM16 stems，量化容許誤差另檢查。部分進階 UI 分支尚未逐項人手點完。

P1 未做：完整多維情緒 automation、自由手繪曲線、pan／共用空間效果、保持原秒數的跨 BPM 匯入、進階接續增補、自動相關素材推薦。P2 SONG BLUEPRINT LITE 未做。

## 如何比較聲音

開啟同目錄 `index.html`：先聽 reference A／A1／A2，再比較三構圖、減法前後、結尾與節奏變奏、三種接縫、兩個和聲橋梁。`roundtrip/` 保存實際 production adapter 的 scripted 輸入／輸出與 semantic-diff；明確區別於 `ui-*` 真實操作原件。

全部固定共同 portable 音色、100 BPM、mono 44100 Hz PCM16、master .28，不逐檔正規化。`manifest.json` 有時長、peak／RMS、鼓事件與來源。`stems/manifest.json` 是可疊加的共同起點分軌，`stems/mix.wav` 是參考合奏。固定音量比較時，減少樂手自然會更安靜，沒有偷偷提高音量抹平編曲差異。

建議使用者評價：哪個構圖讓你想再聽？哪個接縫像突然被切斷？有沒有某個樂手讓主題被蓋住？哪些建議想保留一半？這些答案尚未收集，不推測使用者偏好。

## 重現

在 `codex`：

```sh
node --test tests/*.test.mjs
node scripts/evaluate-collage.mjs
node scripts/verify-collage.mjs
node scripts/build-pages.mjs
node scripts/serve.mjs
```

瀏覽器聲音壓測入口 `/tests/collage-browser.html`，按相應按鈕，等待完成再下載觀察紀錄。這是獨立工程 harness，不寫作品庫；真實操作原件保留於本目錄。使用者 port 4273 與正式站作品未被測試程式寫入。

## 完成增量驗收（2026-12-03）

基線已在 main 07e6bdd 提交推送，gh-pages 819d9cfa 發佈成功（Pages run 46920944100）。先前未完成／未發佈為當時狀態，本節更新為準。

四維曲線、鎖定排除、立體聲 pan／短反射、PCM16、對齊 stems 相加、原始快照保護、空白接續與增補、同來源實例候選、保留秒數的音符／曲線／筆觸／鼓點縮放、構圖收藏與 13 個構圖均自動驗證通過。整數 tick 四捨五入的時長誤差至多一 tick。

隔離 port 4279 真實 UI 通過情緒滑桿、試聽、採用、Undo、構圖命名與保存。原先完整 Wizard／01／02 交換、183 秒 AudioContext 壓測證據仍保留。新增 11 組 44.1 kHz WAV／WMF／完整備份：乾聲、曲線、空間、三構圖、接續增補及自己的構圖；最大 peak < .265，沒有逐曲正規化。獨立解析 WAV header 確認聲道與 byte count。

真機多指／壓力、Safari、真人人耳美學、另一 Agent 的 04 增量交換仍 NOT TESTED。空間效果是短反射；WMF 仍以具體音符／固定音量近似，native 保留完整表情，沒有宣稱共通 WMF 支援完整編曲自動化。
