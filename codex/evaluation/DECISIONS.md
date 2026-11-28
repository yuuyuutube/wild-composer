# 設計與工程決策

日期：2026-11-28，Codex 軌，實作版本 1.0.0。基準為使用者指定的 `../docs/wild-composer-kit`，本軌只寫 `codex/`。

## 畫布與主權

暖紙、赭紅與低彩度綠，讓音樂本身成為畫面。主工作區保留三種畫法、音色、三模式與播放；專業資訊置於設定與音符編輯。初次進入是空白作品，沒有強制教學、帳號或自動播放。預設四小節、96 BPM、C 五聲、48–72 音域、240 ticks 靠齊，忠於啟動建議。

同一聲部以新筆實際時間範圍覆蓋舊音；跨界舊音拆兩段。新筆與舊筆不會自動連接。其他聲部不變。擦除亦按時間區間裁切當前圖層，因此同時同層的重疊音會一起被裁切；這是可預期的時間橡皮擦。

模式設定只供後續編譯使用。無重力切換會選毛筆幫助直接體驗曲線，但不改舊資料。音高和時間靠齊能分別調整。原始筆觸是淡色疊圖；實際音符和曲線始終來自 notes。筆觸保存設定 snapshot 和 seed，手動編輯不重新編譯。

## 筆刷

| 筆刷 | 具體音樂行為 | 可觀察材料 |
| --- | --- | --- |
| 鉛筆 | 按固定 tick 間距取樣，同音相鄰合併；水平筆為長音，單點為短音 | core 測試的水平線與速度無關取樣；UI cross-import 前五音 |
| 毛筆 | 一筆一個 note，保留轉折的 pitchCurve；自由模式以小數音高和非格點時間演奏 | example-3、UI cross-import 第二筆 |
| 噴槍 | 固定密度取樣，LCG 種子散布音高，短時值、筆壓影響力度 | core 測試固定 seed；可在 UI 用同線比較 |

一筆是依橫向座標定義的旋律，同一 x 以最後跨越的線段為準。反向手勢原始點序保留。離散音符數與橫向 span／密度相關，不使用輸入速度當節奏。曲線保留原始轉折，超過 2048 節點才做上限抽稀；極密集手勢可能損失部分細節，未宣稱任意精度。每筆最多 8192 原始點、1024 離散事件。

`sliceNote` 為每個裁切邊界插入線性插值，再重建相對 offset。拉音符尾端會等比例伸縮該音符曲線，避免曲線越界；手動改 pitch 為整個輪廓移調。

## 無依賴 ES modules

選擇原生 ES modules 與 Canvas 2D，不需要 framework 或安裝步驟。以純函式分離模型、編譯、裁切、變化、驗證、合成、MIDI；DOM、AudioContext、IndexedDB 在邊界。Node 內建 test runner 與 build 複製即可重現。沒有第三方依賴，故沒有需要鎖版的 npm 套件、CDN、font 或圖片。

相對資源和 import.meta.url 可部署子路徑。伺服器綁 loopback，4273 與其他作品隔離；4173 在瀏覽器出現其他作品快取，因此改用 4273，不清除使用者其他網站資料。

## 音訊

十種音色都採共同 portable 加法合成。以整數與非整數泛音、輕微 detune、分頻比例、起音／持音／尾音差異，提供短促、厚重、霧狀與金屬質地。這個選擇重視可攜、可測與聲音一致；尚未用 FM、噪音、卷積或商業音源。描述如「紙上顆粒」是合成共鳴的質地意圖，並非實際噪音取樣。

音符逐樣本累積相位；pitchCurve 在半音域線性插值，再轉 Hz，與畫面幀率無關。Nyquist 以上泛音略過，不重新分配振幅。ADSR 依契約線性，0 秒起音／尾音改採最短 2ms／4ms 防 click。note-off 從當前 envelope 值釋放，包含短於 attack 的音。

Worker 以 44.1kHz 渲染完整 snapshot。即時播放以 AudioBufferSourceNode 排程此 buffer；離線 WAV 使用相同 samples。音效卡實際 context 48kHz 時由瀏覽器重取樣。預聽是單組 oscillators，連續移動更新 frequency，抬筆／cancel 時漸弱回收。

排程器每 25ms 看前方 150ms，AudioContext clock 定位。每個循環建立新的 source，尾音保留至下一輪；source 32 組上限，超限短漸弱 stealing。暫停／停止／編輯中止正在準備的 Worker，停止舊 source 並清理 timer；沒有隱藏的自動恢復播放。每頁一個 AudioContext。

增益：velocity × track.gain × portable.gain × master .28。一般振幅保持線性；僅絕對值超過 .85 時採 .85+.14*tanh((abs-.85)/.14) 軟膝，最終小於 .99，密集重疊匯入也保留 headroom。所有音色比較使用同一原始旋律、力度、聲部 gain 與 master，未個別 normalize。數位峰值不代表耳機實際聲壓。

參照官方 API 文件：

- [AudioBufferSourceNode](https://developer.mozilla.org/en-US/docs/Web/API/AudioBufferSourceNode)：預載 buffer、重用 buffer 而每次建立 source。
- [AudioContext.resume](https://developer.mozilla.org/en-US/docs/Web/API/AudioContext/resume)：在使用者手勢中恢復 context。

## 資料與交換

完整共用 schema 複製至本軌（未修改）。小型 validator 明確實作 schema 使用的每個 keyword，再做 ID、引用、時間、有效曲線音高、泛音總和、總點數檢查。這不是一般用途完整 Draft 2020-12 引擎；如未來契約增加 keyword，需更新 validator 與測試。

匯入先 parse／驗證／預覽，再儲存舊作品並以新的本機 key 開啟。wire asset ID 不重寫，未知 extensions 不執行、不過濾。庫名與 key 不依 asset ID，避免不同來源 ID 撞名。作品名用 textContent／input.value 顯示，不把檔案文字當 HTML。

自動儲存等待 IndexedDB transaction complete 才稱成功。序列化儲存佇列避免舊 snapshot 蓋新 snapshot。WMF 不摻入 UI 狀態或合成 instance。圖層增益為共同 gain 欄位，沒有私有 mute 狀態需要猜測。

## 刻意延後

未加入全曲 AI、和弦工具、鼓機、雲端、帳號、網路音源、P2 大量筆刷。下一輪先用人耳評估十音色和三示例，再決定增加富音色 DSP／更強的局部時間變化。真機觸控與雙軌交換需要相應裝置及對方輸出。
