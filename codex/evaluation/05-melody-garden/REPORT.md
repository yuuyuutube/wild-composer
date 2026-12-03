# 05 MELODY GARDEN · 開發與驗收

**最新補完**：[深入培育報告](complete/REPORT.md)。局部配時／重排／和聲重塑、進階手工與比較、草稿／還原、私人研究及素材已補齊；全站254 tests，合計46比較／94 WAV／46 MIDI。以下保留首版驗收歷史。

日期：2026-12-03（Asia/Taipei）。Codex 獨立軌，延續 main 8844970。03 收尾已獨立 commit／push／發布：8844970；Pages 94c18d5，run 46929800180 成功。04 與 Library Expansion 的既有成果、私人作品及契約保留；另一軌原始碼未修改。

## 範圍與階段

P0-A：獨立入口、24 顆／八類精選種子、手工播種、原稿快照、A/B、採用、保存與重開。

P0-B：十種演化方向、每批預設六子代、三種變化幅度；七個基礎保護維度與單音／跨界區段／音域／改動數限制；多父代 DAG；節奏繼承／頭尾融合／問答雜交；變奏工具箱；十種下一句方向、每方向三種呼吸比較；2→4→8→16 小節及可重複、排序、裁切、留白的樂句帶；實際和聲／WRF 背景。

P0-C：四條八步 Wizard、五項手工 Gym、標本館、音樂驅動植物、01–04 直接交換與檔案交換、完整備份、WAV／MIDI／WMF／WRF、共同聽測包。

P1：整段事件與滑音逆行、輪廓／相對音程／改動數保護、輪廓／表情／交錯／共生／受控野生雜交、轉折／激動／平靜生長、九種環境、INNER EAR 與 BREAK THE HABIT、三音擴至五音／解除、偶遇舊收藏、名稱／用途／筆記／收藏／家族／日期搜尋，以及指定聲部、區間與打擊角色的旋律起音抽取。進階局部重排使用樂句帶及手工編輯，沒有另一套自動重排生成器；沒有全球歌曲相似度偵測或能力評分。

P2：未開發偏好推論、複雜生態模擬、跨工具作品索引等研究；不阻塞核心。沒有麥克風、音訊辨識或實體樂器輸入。

## 設計與工程

原始 WMF、來源 snapshot、採用後的具體事件分開保存；收藏不依演算法重新生成。候選在採用前不進正式 revisions；採用再次比對親代、基因條件及環境。DAG 可多父代，循環與過深引用拒絕。輸入文字使用 textContent，不執行 extensions 的程式或 URL。native 為本軌備份，不冒稱共通 Garden 規格。

音高鎖包含完整相對曲線；節奏鎖包含事件數與起音；時值鎖包含事件數、時值與總長；留白鎖同時保護節奏／時值。跨保護區段的整顆音符保持不變。無法滿足時回報原因，不放寬條件。生長在新區間加入事件，舊區間逐事件相同。不同 tempo 的雜交明示跟隨 A 拍數；不同音數循環 B 音高序列；融合裁切使用現有 sliceNote，不裁掉不可見曲線。

重用現有 AudioEngine、Worker、portable／rich 音色與鼓引擎；舊預覽先取消並釋放。一次只有一組花園 transport；修改正式版本停止播放。位置控制明示單次定位，不暗中改原作循環範圍。試聽可採有限 RMS 音量近似匹配，並保留原始 WAV；不宣稱 LUFS 或聽覺等響認證。

環境只換背景時不改旋律；實際育種才可能產生新的音。可信本地／明示預設、由音符估計、未知／自由音群分開顯示。無重力與自由導引不強制修音。02 送入的是 harmonyOnly，避免原旋律疊兩次；啟用的 groove 另轉具體 WRF。04 原 clip 留在舊 asset，回傳只更新指定 clip；長度／速度不符時明示另作新積木。

植物確實由事件決定：onset→間距、pitch→高度、duration→葉長、velocity→葉面與線粗、pitchCurve→銅色曲線；空素材為待播種形態。植物不是品質評分，也可盲聽。

## 實際操作證據

隔離 localhost:4279；未使用使用者正式 origin／4273 的作品做測試。原創共同 fixture、既有自製 Library 及 agent 的實際操作，不冒稱使用者私人作品。

- 一顆山丘種子→手改一音→採用→保存→reload，實際可繼續編輯。
- 完整無靈感 Wizard：六子代、保留兩枝、鎖節奏與時值、再次手改、接句、四小節樂句旅程、收藏與下載完整備份。`ui-first-garden.garden.json` 保存七個版本。
- 五項 P0 Gym 全部實際手改並留下版本；接龍另在新增區間放下一音。`ui-gym.garden.json` 保存 13 版本與最終 16 小節。P1 又以 free-pitch／山丘雜交、保護第一音、INNER EAR 空白接句實際產生新音；`ui-p1.garden.json`。
- 四條 Wizard 路徑均操作至收藏／帶走；有旋律、伴奏、習慣路徑可跳過選用候選步驟。完整備份使用真正 file chooser 還原，原花園留在櫃中。
- 01→05→01 實際選段、手改、回傳、明示只替換原選段並播放；單軌同音色替換重用原軌，避免空圖層累積。
- 02→05→02 實際帶伴奏、親手播種三音、回傳並採用；最終補查 harmonyOnly／WRF 分離，避免原旋律或鼓點重複。
- 04→05→04 實際選發展幕的變體 A′ 旋律，手改後只替換原 clip，整曲播放與下載。`ui-04-return.collage.json`。
- 03→05→04 實際 Rhythm First 播種、原 WRF 背景、手改及新增旋律積木。P1 05→03 又實際選「軍鼓」接收起音，沒有改成預設木塊。
- free-pitch 實際勾選兩聲部匯入，原始來源下載與 fixture 深度相等。實際 Worker WAV 匯出 10 秒／peak 0.037903：`ui-p1-solo.wav`。
- 16 小節、100 BPM 四輪真實 AudioContext 播放：153.661333 秒；週期累積誤差 0；停止後 sources=0；最多同時 sources=2。`transport-16.json`、可重現的 `transport-test.html`。
- 390×844、768×1024 均 scrollWidth=innerWidth；手機／桌面截圖保存。窄畫面仍提供循環及位置控制，水平長畫布局部捲動。瀏覽器 console 檢查無錯誤。真機觸控和 Safari 另列未測。

實測修正：候選音樂若無實際差異不硬湊；和聲來源舊旋律重複；04 素材匯出避免 mix gain 再乘；modal 的舊 close event 停止新預聽；手工空白區的加音入口；自由曲線接句的節點隨時值縮放與候選視窗正確關閉；全鎖／區段跨界衝突；本機開啟作品同步更新 last；Wizard 換步驟捲回當前問題。

## G05 驗收矩陣

PASS 是所列工程／介面行為，不能代替真人聽感或學習研究。NOT TESTED 不算 PASS。

| ID | 結果與證據 |
|---|---|
| G05-01 | PASS：三音手工／種子／真實播放與編輯。 |
| G05-02 | PASS：手工、既有印章／骰子、WMF、02 背景、03 Rhythm First／WRF 來源均有可操作入口；實際跨工具流程見上。 |
| G05-03 | PASS：24 顆、八類；至少20種不同事件結構，低音類真正在低音音域；明示重用素材，沒有冒稱24個新創作。 |
| G05-04 | PASS：預設六個不同候選，最多十個方向嘗試；條件不足明示減量／不可用。 |
| G05-05 | PASS：十方向實際事件規則與差異檢查，候選可看改動範圍。 |
| G05-06 | PASS：親代／候選／獨奏／同背景比較；同一可取消 transport。人耳偏好未測。 |
| G05-07 | PASS：候選快照、不採用／放下不變原稿；stale 條件拒絕。 |
| G05-08 | PASS：多子代、祖先重開枝、多父 DAG；重複 ID／循環／深度拒絕。 |
| G05-09 | PASS：起音／時值／數量／總長／留白逐事件斷言；力度鎖可另加。 |
| G05-10 | PASS：pitch＋curve、單音及整顆跨界保護，未靜默吸附。 |
| G05-11 | PASS：全鎖、超出音域、改動數無解清楚拒絕，有限批次。 |
| G05-12 | PASS：實際改高低／加音／拉長／移動，提供刪除、local Undo/Redo 與正式版本 Undo/Redo。 |
| G05-13 | PASS：共同七音 fixture 的 +12／×2／pivot64／尾音67／完整重複精確斷言。 |
| G05-14 | PASS：滑音倒影反號、相對曲線移調、時間縮放與完整有效曲線逆行；sliceNote 裁切。 |
| G05-15 | PASS：空、單音、重疊、微分音、非格點、首尾休止可保存且原稿不改。 |
| G05-16 | PASS：節奏繼承、融合、問答可編輯；三種接法比較；親代不變。 |
| G05-17 | PASS：B 序列循環、共同 A 拍數、切點與來源位置明示；合法性檢查。 |
| G05-18 | PASS：七 P0＋三 P1 生長方向；三種呼吸、原句＋下一句試聽；原句精確保護。 |
| G05-19 | PASS：2→4→8→16 合法資料及完整 native 生長階段。 |
| G05-20 | PASS：實際四小節旅程，另測16小節重複、留白、裁切及來源不變。 |
| G05-21 | PASS：實際接龍／INNER EAR 不採用任何生成候選，親手接新音再交換。 |
| G05-22 | PASS：九環境，各有和聲、演奏、時值偏好、音群或自由條件；背景比較原旋律相同。 |
| G05-23 | PASS：可信／估計／未知明示；自由環境不強行推根音。 |
| G05-24 | PASS：02 和聲、03 WRF 依旋律拍數同步；整合 render 與四輪 AudioContext 驗證。 |
| G05-25 | PASS：03 Rhythm First 實際播種；共同 WRF 單聲部起音斷言、力度與原檔保護。 |
| G05-26 | PASS：五 P0 遊戲實際手改結果；無答案、無分數。 |
| G05-27 | PASS：四路徑至完成；可回退、略過選用候選、自由編輯。 |
| G05-28 | PASS：三模式、reload、完整還原保持作品與 Wizard；未跨重開保存 Undo stack。 |
| G05-29 | PASS：收藏／搜尋／用途／筆記／家族／日期／恢復封存／祖先重開；採用事件與音色快照不重生成。 |
| G05-30 | PASS：同資料植物相同、盲聽、逐音選取與真實數值；不是隨機裝飾。 |
| G05-31 | PASS：三份 WMF fixture 語意 roundtrip；free-pitch 實際 UI 原檔深度相等，正式共用引擎播放。 |
| G05-32 | PASS：原 WRF fixture 合法 roundtrip、未知 extension 保留；實際播放／單聲部取種。 |
| G05-33 | PASS：01→05→01 實際往返，單元測試斷言未選聲部／選區外不變；邊界交叉替換需改新增。 |
| G05-34 | PASS：02→05→02 實際往返；harmonyOnly 無舊旋律，輸回只含新旋律，鼓另檔。 |
| G05-35 | PASS：03→05→04 新積木實測；共同 WRF 精確相同、原 assets 保留。 |
| G05-36 | PASS：04→05→04 指定片替換實測；其他 clip／source snapshots 深度斷言；成長或多聲部要求新積木。 |
| G05-37 | PASS：自存／手存／reload／file chooser 完整還原；lineage、環境、旅程、來源保留。 |
| G05-38 | PASS：60 WAV PCM、29 MIDI 獨立解析、WMF／WRF schema、native 檢查；微分音／音色損失及尾音明示。 |
| G05-39 | PASS（工程）：快速切換取消、loop／暫停續播／位置／停止，四輪後回收。實際人耳爆音評估 NOT TESTED。 |
| G05-40 | PASS（Chromium）：390／768 無頁面橫溢、鍵盤編輯／焦點／reduced-motion、候選512音與畫面80列上限。真機多指、Safari與256版本操作延遲 NOT TESTED。 |
| G05-41 | PASS：版本、metadata、曲線／tick、環境、來源偏移、循環、超深DAG與上限拒絕；原作品在驗證後才替換；unknown extensions 不執行。 |
| G05-42 | 本軌 PASS：229 自動測試、01–04 回歸及各 verifier；另一 Agent 雙向 WMF／WRF 實測 NOT TESTED，未取得其05檔案。 |

## 共同聽測與驗證

29 組：共同 reference 1、同音色變奏6、8／16小節2、親代B與三雜交4、三環境純背景／實際育種6、實際UI Gym 6、整合1、藝術研究3。親代A是共同reference。另附04整合 song.wav，以及一份實際UI WAV，共60音檔。

所有比較附合法 WMF、MIDI 與由音符生成的 SVG；需要者另附背景 WMF、WRF、native Garden。完整04備份在 `07-integration/song.collage.json`。共同曲線素材與 WRF 在 `roundtrip/`；`manifest.json` 記來源、速度、長度、比較策略、原始峰值與試聽增益。藝術研究以重複、回答、呼吸、對比、回歸為原創結構，沿用本軌原創合成素材；不取用歌曲或藝人錄音。

`verify-garden.mjs` 獨立讀PCM header／每個sample／peak／RMS／長度及MIDI chunks／每個起止／力度／tempo／EOT，並驗證所有交換與native檔、原稿相等、背景比較及真實AudioContext結果。最大原始mix peak約0.18873。未對正式作品個別正規化；試聽使用有限RMS近似，長休止較多者可能不達目標，明示增益上限。

聽測入口 `index.html` 匿名標本編號先聽，展開才顯示策略。沒有真人審美評分；Agent 未做人耳試聽，不能用峰值或合法性宣稱「好聽」或「學會作曲」。尚未驗證真機Safari、觸控精度、長時間背景分頁、不同實作的音色等價、跨Agent交換及使用者研究。

## 重現

在 Codex 目錄執行：

```sh
node --test tests/*.test.mjs
node scripts/evaluate-garden.mjs
node scripts/verify-garden.mjs
node scripts/verify-rhythm.mjs
node scripts/verify-collage.mjs
node scripts/verify-library.mjs
node scripts/build.mjs
```

瀏覽器測試使用單獨 origin。開 `05-melody-garden/#guide` 做八步旅程，`#lab` 做五種手工遊戲；另開 `evaluation/05-melody-garden/transport-test.html` 按四輪驗收，約154秒後下載結果。聲音開始需要使用者手勢。IndexedDB 不能跨 origin，跨站用 WMF／WRF 或本軌完整備份，不宣稱雲端同步。
