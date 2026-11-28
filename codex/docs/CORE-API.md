# 可沿用的核心介面

所有以下模組不依賴 UI framework。CHORD PALETTE 可直接重用 WMF 讀寫、pitch/tick 語意、音色與 renderer，不需從 Canvas 還原事件。

- `src/domain.mjs`：`ticksToSeconds(ticks,bpm)`、`pitchToHz(pitch)`、`snapPitch(pitch,assistance)`、`compileStroke(stroke,assistance,options)`、`curveAt(note,offset)`、`sliceNote(note,start,end,id?)`、`eraseRange(notes,trackId,start,end)`、`transformNotes(notes,ids,operation)`、`History`。
- `src/validation.mjs`：`validateAsset(asset,schema)`、`importWild(text,schema)`、`exportWild(asset)`。讀寫完整 WMF snapshot，未知 extensions 保留。
- `src/audio.mjs`：`renderAsset(asset,{rate,master,startTick,endTick})` 回傳 `{samples:Float32Array,rate,peak,duration,musicDuration}`，純函式可在 Node/Worker 運作；`wavBytes(result)` 回傳 PCM WAV Uint8Array。
- 瀏覽器 `renderAsync(asset,options,abortSignal?)` 使用 module Worker；`AudioEngine.unlock()` 必須在使用者手勢中呼叫；`play(asset,{from,to,loop})`、`pause()`、`stop()`、`position()`、`setVolume(value)`、`audition(pitch,patch)`、`dispose()`。
- `src/midi.mjs`：`midiBytes(asset)`、`midiLoss(asset)`。呼叫端須先顯示有損提示；不對原 asset 寫入近似音高。
- `src/storage.mjs`：`openStore()`、`saveProject(db,localKey,asset)`、`listProjects(db)`、`deleteProject(db,localKey)`。回傳 transaction 完成的 Promise；錯誤會 reject。後續獨立工具應使用自己的 DB 名稱。

建立新類型 chord／arrangement 時不能假裝它符合 melody v0.1。可先交換明確具體化的 melody notes；需要新的結構時另提共用契約版本。音高 69=440Hz；PPQ 固定 960；休止用空隙與 lengthTicks 保留。單獨改 assistance 不改 notes。

Phase 1.1：`creative.mjs` 的 `candidate(asset,options)` 為純函式，回傳 fingerprint 與具體notes／可選建軌；`acceptCandidate(asset,draft,mode)` 檢查失效後回傳新的原子snapshot。`groove.mjs` 提供版本化具體hits、`grooveHits`、`drum` 和 `mixGroove`。`renderAsset` / `renderAsync` 新增 `includeGroove`（預設false），transport播放明確傳true；不擴充共同WMF核心欄位。`creative-ui.mjs` 以回呼與 `paint:change` 事件接既有app，不持有正式作品資料的第二份權威副本。
