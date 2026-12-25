# 07 BASS WEAVER

替一首歌織一條低音：看它跟大鼓在哪裡碰面，換一種走法，再親手把它改成你的。
2026-12-25 依 `docs/07-BASS-WEAVER-prompt.md` 製作。

## 打開

```bash
npm install && npm run dev       # http://localhost:5260
npm run build && npm run preview # http://localhost:5261
```

用 Node 24。引擎與播放器來自 `@core`（01）、`@kit`（共用）與 `@sound`（06 的音色），沒有複製一份。

## 怎麼用

- **織布機**：粗線是低音，木樁是大鼓，綁在一起的地方就是同時響。可以拉高低、拉長短、畫、擦、滑音、鎖住。
- **換一種低音**：新的線先用虛線疊在上面，按「用這個」才會換掉。
- **走法、跟鼓、樂手、素材、手感、變化**：15 種走法、7 種和鼓的關係、11 位樂手、12 種做法與 20 種風格的素材、8 個重量、骰子和混種。每個候選都用一句話說明它做了什麼。
- **指定路線**：點一個起點和一個終點，出現 8 條走過去的路。
- **帶我做**：四個入口，包含「低音先來」：先有一句低音，再長出和弦與旋律。
- **實驗室**：七種地基並排、盲聽、九個小實驗、家族樹。
- **帶走**：WAV（整首、只有低音、沒有低音）、MIDI、`.wild.json`、`.wild-rhythm.json`，或直接帶去 01–06、08。

## 資料放在哪裡

全部在這台裝置的瀏覽器裡（IndexedDB `wild-composer-claude-07`，設定在 `wild-composer-claude-07:settings`）。沒有上傳，也沒有呼叫外部服務。

## 檢查

```bash
npm test                              # 引擎
npm run e2e                           # 真瀏覽器：滑鼠、觸控、鍵盤，含和其他工具來回
npm run listening                     # 重做聽測包（約 3 分鐘）
node ../kit/scripts/check-saving.mjs  # 關掉頁面的瞬間會不會掉資料（06–08 共用）
```

## 文件

- [`TEST-REPORT.md`](TEST-REPORT.md)：P0 對照、已驗證、未驗證、已知限制
- [`docs/ENGINE.md`](docs/ENGINE.md)：引擎怎麼想、印出來讀過的例子、給 08 與 ANOTHER CHILDHOOD 的接法
- [`docs/CELLS.md`](docs/CELLS.md)：111 組低音素材
- [`docs/TUTORIAL.md`](docs/TUTORIAL.md)：心態導覽
- [`../kit/docs/PLAYER-CONTRACT.md`](../kit/docs/PLAYER-CONTRACT.md)：樂手人格的共通格式
- 聽測包：[`../evaluation/07-bass-weaver/listening/README.md`](../evaluation/07-bass-weaver/listening/README.md)

## 素材與授權

低音素材、示範歌、織布機插畫和音色都是為這個工具做的原創內容；聲音由程式合成，沒有取樣，也沒有使用付費服務或外部素材。執行時用到的套件只有 Preact 與 Ajv（皆為 MIT 授權）。
