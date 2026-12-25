# 08 MELODIC DIALOGUE

說一句旋律，聽別的樂手怎麼回答；換人帶頭、換關係、換性格，再把整段對話帶走。
2026-12-25 依 `docs/08-MELODIC-DIALOGUE-prompt.md` 製作。

## 打開

```bash
npm install && npm run dev       # http://localhost:5270
npm run build && npm run preview # http://localhost:5271
```

用 Node 24。引擎與播放器來自 `@core`（01）、`@kit`（共用）與 `@sound`（06 的音色），沒有複製一份。

## 怎麼用

- **對話**：左邊是樂手，右邊是每個人說的話。可以畫、拖、拉長、擦掉、重新斷句。
- **回答**：11 種回答方式，可以決定誰先說、隔多久開口、說多長、回哪一句。候選先用虛線放在畫面上，按「用這個」才會寫進作品。
- **關係、對位、指揮、輪流、聽見**：八種關係、對位花園、整團的指揮、誰帶頭，以及引擎聽到了什麼。每個候選都寫出為什麼。
- **排練**：十位樂手坐下來一輪一輪地玩，每一輪都留著，可以回去。
- **帶我做**：四條路線。
- **實驗室**：平行對話、盲聽與其他小實驗。
- **換背景**：可以帶著大家說過的話換到另一首歌。音不會移調，調性不同時畫面會說明。
- **帶走**：WAV、MIDI、`.wild.json`，或直接帶去 01–07。04 會先問要不要照輪流分段。

## 資料放在哪裡

全部在這台裝置的瀏覽器裡（IndexedDB `wild-composer-claude-08`，設定在 `wild-composer-claude-08:settings`）。沒有上傳，也沒有呼叫外部服務。

## 檢查

```bash
npm test                          # 引擎
npm run e2e                       # 真瀏覽器：滑鼠、觸控、鍵盤，含和其他工具來回
node scripts/e2e.mjs --part=talk  # 只跑其中一段
npm run listening                 # 重做聽測包
node ../kit/scripts/check-saving.mjs # 關掉頁面的瞬間會不會掉資料（06–08 共用）
```

## 文件

- [`TEST-REPORT.md`](TEST-REPORT.md)：P0 對照、已驗證、未驗證、已知限制
- [`docs/ENGINE.md`](docs/ENGINE.md)：引擎怎麼想、介面、印出來讀過的例子
- [`docs/ANOTHER-CHILDHOOD.md`](docs/ANOTHER-CHILDHOOD.md)：給 ANOTHER CHILDHOOD 的接法；最小示範是 `scripts/story-demo.ts`
- [`docs/EXCHANGES.md`](docs/EXCHANGES.md)：48 組原創對話素材
- [`docs/TUTORIAL.md`](docs/TUTORIAL.md)：心態導覽
- [`../kit/docs/PLAYER-CONTRACT.md`](../kit/docs/PLAYER-CONTRACT.md)：樂手人格的共通格式
- 聽測包：[`../evaluation/08-melodic-dialogue/listening/README.md`](../evaluation/08-melodic-dialogue/listening/README.md)

## 素材與授權

旋律、對話、示範歌、人物插畫和音色都是為這個工具做的原創內容；聲音由程式合成，沒有取樣，也沒有使用付費服務或外部素材。執行時用到的套件只有 Preact 與 Ajv（皆為 MIT 授權）。
