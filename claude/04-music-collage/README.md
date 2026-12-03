# 04 MUSIC COLLAGE LITE 音樂拼貼工作室 · Claude 軌

把一段喜歡的四小節，拼成一首有開始、變化、結束的小曲。不需要懂樂理，也沒有「一鍵生成整首」：每一步都是先聽候選、再由你決定。

- 正式網站：`https://yuuyuutube.github.io/wild-composer/claude/04-music-collage/`
- 規格：`../../docs/04-MUSIC-COLLAGE-LITE-PROMPT.md`
- 重用 01 的核心（`../01-melody-paint/src`，以 `@core` 匯入）：音色、鼓點、WMF、MIDI、WAV、對話框與控制項。04 的編排資料只存在 04。

## 啟動

```bash
cd wild-composer/claude/04-music-collage
npm install
npm run dev          # http://localhost:5200
```

開發伺服器上，「帶去 01／02」會改成下載 `.wild.json`（因為三個工具不在同一個網址下）；正式網站和 `scripts/e2e.mjs` 的擺法一樣，是一鍵往返。

## 測試

```bash
export PATH=~/.nvm/versions/node/v24.12.0/bin:$PATH
npm test                     # 模型單元測試（22 項）
npm run typecheck
# 端對端與聽測素材用建置後的 01、02、04，照正式網站的目錄擺在同一個網址下
(cd ../01-melody-paint && npm run build) && (cd ../02-chord-palette && npm run build) && npm run build
node scripts/e2e.mjs             # P0 C01–C40 對應的 29 項＋P1 6 項 → ../evaluation/04-music-collage/e2e/
node scripts/listening-pack.mjs  # §17.2 聽測素材 → ../evaluation/04-music-collage/listening/
```

結果與未測項：[`docs/TEST-REPORT.md`](docs/TEST-REPORT.md)。設計決定：[`docs/DECISIONS.md`](docs/DECISIONS.md)。

## 怎麼用

### 我的第一首作品（Wizard，正式創作模式）

上方「我的第一首作品」。四個入口（一段想長大、好幾個片段、一個 loop、從故事開始），八個問題：

1. 哪段最讓你心動？——從 01／02 的作品、匯入的 `.wild.json` 或共同素材挑一到三段，每段都能先聽。
2. 想讓它怎麼長大？——三種構圖候選，先聽再選；可以「換三種」或自己一段一段放。
3. 哪裡想再聽一次？——複製一段、讓開頭回來當結尾、讓旋律變一點。
4. 哪些樂手要出場？——一段一段決定誰出聲、誰休息；可以請鼓手加入。
5. 想加入自己的旋律嗎？——帶一段去 01 畫，畫好帶回來。
6. 這兩段接得舒服嗎？——每個接縫可以先聽，選一種接法。
7. 想在哪裡結束？——從頭聽到尾，修最後一段，選自然消失或剛好停住。
8. 給它一個名字——存起來、WAV、完整備份、WMF。

每一步都可以上一步、跳過（可跳的那幾步）、存好先離開，下次從同一步繼續；也可以隨時「到 Studio 自己改」，Wizard 和 Studio 改的是同一首。

### Studio

- **素材**（左）：我的素材、共同素材 A／A′／A″、鼓點、01・02 作品（直接讀本機 01／02 的作品，不會改動它們）。每個積木可以試聽、收藏、改名、指定聲部角色，按「新段落」或「疊在這段」放進作品。
- **分鏡**（中上）：段落卡可以拖曳排序、複製、切開、加長縮短、刪除（刪除時會問「往前補上」或「留下空白」）。卡與卡之間是接縫。
- **時間軸**（中下）：每位樂手一行，有靜音、獨奏、鎖住。片段可以拖曳、用方向鍵移動一拍（Shift 一小節）、複製、切開、修頭尾。「擦／補」模式下點格子就擦掉或補回那一小節的那位樂手。
- **工具**（右）：構圖、減法（誰出場）、生長（旋律變化）、接縫、樂手（音量、音色、速度、尾音、可攜音色）、實驗室（平行編曲、情緒地圖、另存版本）。
- 所有候選都先試聽（可 A／B 對照原版），按「採用」才改作品；作品若在這之間被改過，候選會標示失效，要「重新產生」。
- 復原／重做（⌘Z／⌘⇧Z）、空白鍵播放、Delete 刪除片段、⌘D 複製。

### 01／02 ↔ 04 往返

- 選一段 → 「帶去 01 畫旋律」：那一段的伴奏在 01 鎖住，另有一個空白聲部可以畫。01 上方出現「帶回 04」，04 會問要「新增成一位樂手／取代原本的旋律／疊在原本的旋律上」。
- 選一段 → 「帶去 02 換和聲」：02 收到那一段的旋律，挑好和聲後按「帶回 04（只換和聲）」，04 只換掉那一段的和聲與低音（原本的擦掉、可補回），旋律和其他段落不變。
- 也可以完全用檔案往返：在 01／02 存成 `.wild.json`，回 04 按「匯入」，一樣會問要放回哪裡。

## 匯出

| 格式 | 內容 |
|---|---|
| WAV | 聽到的就是輸出的：鼓、轉場、音量、房間都在。可選整首／選中的段落／選中的片段；自然尾音（最多多 6 秒）或剛好停住 |
| 分軌 WAV（P1） | 每位樂手一個檔，起點、長度、結尾和整首相同 |
| WMF `.wild.json` | 共通交換格式，只帶有音高的音符；超過上限會合法分段並清楚命名 |
| MIDI | 960 PPQ、固定速度，有音高的音符各自一軌，鼓在第 10 軌 |
| 完整備份 `.collage.json` | 素材快照、家族關係、編排、鼓點、轉場、版本；用「匯入」還原，會另開一首 |

## 資料

- IndexedDB：`wild-composer-claude-04`（作品、素材庫、版本），設定在 localStorage `wild-composer-claude-04:settings`。
- 01／02 的資料庫只讀不寫。一鍵往返用同網站的 localStorage 交接一個 WMF 檔，讀完就刪。
- 不上傳任何東西，不用付費 AI。

## 檔案

- `src/model/`：歌曲模型（段落、樂手、片段、擦除範圍、轉場）、構圖模板、減法、旋律變化、render plan、WMF／MIDI／備份
- `src/audio/player.ts`：單一播放器（預先排程、循環、seek）與離線 WAV
- `src/app/store.ts`：狀態、候選、Undo、儲存、往返；`src/wizard/flow.ts`：Wizard 步驟
- `src/ui/`：Studio、Wizard、對話框
- `scripts/e2e.mjs`、`scripts/listening-pack.mjs`：驗收與聽測素材
- 01／02 為往返新增：`../01-melody-paint/src/storage/collageReturn.ts`、`../01-melody-paint/src/ui/returnTo04.tsx`、兩邊 `handoff.ts` 的「帶回 04」
