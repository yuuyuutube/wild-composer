# Claude design system 的延用

本次依使用者指定，採用 Claude 網站既有的紙、墨、版畫顏料視覺語言，沒有另建立無關品牌。

| Academy token／形式 | 既有來源 | 延用方式 |
|---|---|---|
| `--page #eeeae2`、`--paper #f8f5ef`、`--card #ffffff` | `claude/01-melody-paint/src/ui/styles.css` | 整體底色、教材紙面、可操作的元件 |
| `--ink #1e1c1a`、`--ink-2 #5e5850`、`--ink-3 #8f877c` | 同上 | 標題、內文與次要資訊的層級 |
| `--line #ddd5c8`、`--line-2 #e9e3d9` | 同上 | 分隔線與音高／時間格線 |
| 朱紅 `#e5482f`、群青 `#2f45c9`、青綠 `#11806a` | `01/src/ui/theme.ts` 的 PIGMENTS | 根音、可變的三音與固定五音；同時保留文字標示 |
| 系統無襯線字體、PingFang TC／Noto Sans TC fallback | `01/src/ui/styles.css` | 無外部字型依賴，繁體中文優先 |
| 黑色主按鈕、白色膠囊、segmented control、14–18px 紙面圓角 | `01/src/ui/styles.css`，`02/src/ui/palette.css` | 播放、切換比較、頁面與實驗台 |
| 色票的音樂性、同組音的局部變換 | `02/src/ui/palette.css`、`02/src/ui/Mixer.tsx`、核心 mixer | 改動三音的比較，不靠重染背景假裝聲音有變 |
| SVG 細線圖示 | 01／02 既有圖示形式 | 本案自行繪製同類型 SVG，無 Emoji |

閱讀系統新增左側課目錄、中央教材紙面、頁碼、底部播放狀態與音量。它們承接既有工作室的 rail／stage／dock 分工，但以成人閱讀需要增大文字、允許選取與垂直捲動。紙面上的留白服務單一概念；第二頁用時間圖，第三頁用琴鍵，第七頁用小節條帶，不以同一張卡片模板覆蓋所有內容。

圖中的縱向位置代表 MIDI 半音音高，不是五線譜。相同顏色同時附音名／角色標示；第一次 A/B 暫不揭露音名，先讓學習者聽見現象。簡圖不宣稱是真實波形。

手機隱藏側欄，以底部「目錄」保留全部跳轉；複合實驗改為單欄。Reduced Motion 停用 transition／animation，無持續裝飾動畫。
