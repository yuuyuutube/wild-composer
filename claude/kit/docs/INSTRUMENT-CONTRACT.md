# WILD INSTRUMENT v0.1

`.wild-instrument.json`：一件可以演奏的樂器，純資料。06 建立它，07、08 用它演奏，01–05 透過 WMF 音色使用它。
型別與讀寫都在 [`kit/src/instrument.ts`](../src/instrument.ts)。

## 內容

| 欄位 | 意思 |
|---|---|
| `format` / `version` / `kind` | `wild-instrument` / `0.1.0` / `instrument` |
| `id` | 穩定識別。改了聲音就另存成新的 `id`，不覆蓋舊的 |
| `name` `family` `feel` `use` `tags` `note` | 名稱、材質家族、聽感描述、適合做什麼、標籤、自己的筆記 |
| `engine.voice` / `engine.fx` | 需要的聲音引擎（`claude-voice/1`）與效果版本（`kit-fx/1`） |
| `layers` | 1–4 層。每層一份完整的合成配方，加上音量、左右、移調、延後、音域與力度範圍 |
| `fx` | 依序的效果，每種最多一個，各有開關、乾濕、參數 |
| `play` | 單音或複音、同時幾個音、滑音秒數、可彈與最好聽的音域、有沒有明確音高、觸鍵敏感、人味與種子 |
| `trim` | 響度校正（dB），讓不同樂器能公平比較 |
| `roles` | `lead harmony bass pad rhythm answer deco fx` |
| `macros` | 06 直覺控制的位置；`null` ＝手動改過，無法用這個控制描述 |
| `assets` | 需要的外部檔案。內建聲音全是合成，所以是空的 |
| `license` `author` `lineage` | 授權、作者、從哪件聲音怎麼變來的 |

音符、編曲、混音、專案歷史不屬於樂器，不會寫在這裡。

## 相容規則

- 讀 `0.x`。看不懂的欄位原樣保留；主版本不是 0 就拒絕並說明原因。
- 需要的聲音引擎不在就拒絕，不會悄悄換成別的聲音。效果版本不同會提醒。
- 每個數值都有安全範圍（共振、回授、增益、時間），超出就拉回來；範圍內的資料讀寫後一個字都不變。
- 缺少素材會列出名稱。

## 放進 WMF（給 01–05）

WMF 的音色格式沒有改。`toPatch()` 產生一個普通的音色，裡面有三層資料：

1. `portable`：任何讀得懂 WMF 的程式都能播的正弦泛音近似。
2. `extensions["claude.wild-composer"].recipe`：01–05 的聲音引擎會播的版本。多層用 `stack`，音域與力度用 `zone`（核心引擎新增的可選欄位，舊檔案不受影響）。
3. `extensions["claude.wild-composer.instrument"]`：完整樂器。06、07、08 讀回時一模一樣。

01–05 播不出來的部分由 `toPatch().lost` 用白話列出：空間以外的效果、每層的左右位置、單音滑行。

## 使用

```ts
import { readInstrument, writeInstrument, toPatch, fromPatch } from '@kit/instrument';
import { Band, render, plan } from '@kit/play';

const r = readInstrument(text);          // { ok, inst, warnings } 或 { ok: false, error }
band.press(r.inst, 60, 0.8);             // 手彈
await render(plan({ bpm: 96, len: 3840, lanes: [{ id: 'a', name: '', role: 'melody', inst: r.inst, notes, gain: 0.8, pan: 0 }] }));
```

即時播放與離線算圖走同一段程式，所以匯出的 WAV 和聽到的是同一份聲音。
