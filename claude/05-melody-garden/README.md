# 05 MELODY GARDEN（v2）

把一小段旋律種下去，聽它長成別的樣子，挑出像你想說的那一株，再親手改、接下去、排成一段曲子。
2026-12-25 依 `docs/05-MELODY-GARDEN-PROMPT.md` 從頭重做。沒有參考舊版 05、claude lite 或另一軌的內容；舊版在 [`../archive/05-melody-garden-v1`](../archive/05-melody-garden-v1/README.md)。

## 打開

```bash
npm install && npm run dev      # http://localhost:5230
npm run build && npm run preview # http://localhost:5231
```

用 Node 24。01（`@core`）和 03（`@rhythm`）的音訊引擎、檔案格式、和弦與節奏程式直接沿用，沒有複製一份，也沒有修改。

## 怎麼用

- **育苗室**：32 顆種子、01 的印章、骰子，或自己畫。按一下就聽到，按「種下」才會放進花園。
- **舞台**：每片葉子是一個音。左右是時間、上下是音高、長度是時值、厚薄是力度，捲鬚是休止。可以拖、拉長、畫新的；左右鍵選音、上下鍵改音高、空白鍵播放。
- **變一變**：10 個方向、3 種遠近。起音、長短、音高、力度、結尾、音域都能鎖住；鎖到沒有空間時會說明，不會自己解鎖。
- **接下去**：10 種下一句，或「我自己接」（前面的句子會鎖住）。
- **雜交**：6 種方法，速度和音數不同時會寫出怎麼處理。
- **排成曲**：三種走法、樂句帶（換順序、複製、留白、剪尾），最後種成一株。
- **帶我做**：四條路線，最多 8 步，可以上一步、跳過、離開，重開會停在原來那一步。
- **遊樂場**：禁止下一個音、三個音的宇宙、半成品花園、旋律接龍、手工突變。
- **環境**：9 個，會影響之後怎麼長。換環境不會改旋律，也不會改速度。
- **標本館**：搜尋、收藏、標籤、筆記、比較世代、從任何一代重新開枝。
- **帶走**：WAV、MIDI、`.wild.json`、`.wild-rhythm.json`、整座花園的備份，或直接帶去 01／02／03／04。

## 資料放在哪裡

全部在這台裝置的瀏覽器裡（IndexedDB `wild-composer-claude-05-vine`）。舊版 05 的資料庫 `wild-composer-claude-05` 不會升級或刪除；新版只在裡面以 `vine:` 開頭的名字放一份給 04 讀。

## 檢查

```bash
npm test                       # 引擎與規格 fixture
node scripts/e2e.mjs           # 真瀏覽器，含 01–04 來回（會先建置五個工具）
node scripts/e2e.mjs --part=via04,gym   # 只跑其中幾段
node scripts/listening-pack.mjs # 重做聽測包
```

結果在 [`TEST-REPORT.md`](TEST-REPORT.md)，聽測包在 [`../evaluation/05-melody-garden/listening/index.html`](../evaluation/05-melody-garden/listening/index.html)。設計決定在 [`DECISIONS.md`](DECISIONS.md)，範圍與變更在 [`CHANGELOG.md`](CHANGELOG.md)。
