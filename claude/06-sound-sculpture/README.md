# 06 SOUND SCULPTURE

把一種聲音放在轉盤上，用手捏它的起音、材質和共鳴，再用它演奏你的旋律。
2026-12-25 依 `docs/06-SOUND-SCULPTURE.md` 製作。

## 打開

```bash
npm install && npm run dev       # http://localhost:5250
npm run build && npm run preview # http://localhost:5251
```

用 Node 24。音訊引擎來自 `@core`（01），播放器和樂器格式來自 `@kit`，沒有複製一份。

## 怎麼用

- **器皿就是聲音**：高低是時間（起音在下、放開在上），寬窄是音量，花紋和材質來自泛音與噪音。四個把手可以直接拖。
- **手感**：11 個直覺控制（透明／濃厚、柔軟／堅硬、靜止／流動……）。放回中間就是原本的聲音，每次都列出實際改了哪些參數。
- **一生、泛音、濾鏡、活著、效果、層**：需要精準時用的專業參數。
- **變化**：12 種演化方向、10 種骰子、兩個聲音雜交、基因鎖定、家譜。候選按「用這個」才會換上；鎖住的部分不會動。
- **帶我做**：替旋律找聲音、做一件不存在的樂器、還沒有想法。
- **實驗室**：同一段旋律的平行世界、盲聽、從溫柔到陌生、找座位、發明樂器、看頻譜。
- **帶走**：樂器檔（07、08 直接用）、WAV、MIDI、`.wild.json`、整個工作室，或標本圖。

## 資料放在哪裡

全部在這台裝置的瀏覽器裡（IndexedDB `wild-composer-claude-06`，設定在 `wild-composer-claude-06:settings`）。沒有上傳，也沒有呼叫外部服務。

## 檢查

```bash
npm test                              # 引擎與音色庫
npm run e2e                           # 真瀏覽器：滑鼠、觸控、鍵盤，含和其他工具來回
npm run listening                     # 重做聽測包
node ../kit/scripts/check-saving.mjs  # 關掉頁面的瞬間會不會掉資料（06–08 共用）
```

## 文件

- [`TEST-REPORT.md`](TEST-REPORT.md)：P0 對照、已驗證、未驗證、已知限制
- [`docs/ENGINE.md`](docs/ENGINE.md)：雕塑引擎的介面、量測與限制
- [`docs/SOUNDS.md`](docs/SOUNDS.md)：60 個聲音怎麼做的、量測數字與來源
- [`docs/TUTORIAL.md`](docs/TUTORIAL.md)：心態導覽
- [`../kit/docs/INSTRUMENT-CONTRACT.md`](../kit/docs/INSTRUMENT-CONTRACT.md)：共通樂器格式，07、08 和之後的工具都照這份
- 聽測包：[`../evaluation/06-sound-sculpture/listening/README.md`](../evaluation/06-sound-sculpture/listening/README.md)

## 素材與授權

60 個聲音、示範旋律、示範歌和器皿插畫都是為這個工具做的原創內容；聲音由程式合成，沒有取樣，也沒有使用付費服務或外部素材。執行時用到的套件只有 Preact 與 Ajv（皆為 MIT 授權）。
