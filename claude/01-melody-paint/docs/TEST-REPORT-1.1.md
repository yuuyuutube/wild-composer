# TEST REPORT · Phase 1.1 · Claude track

Date: 2026-11-29. Machine: macOS (Darwin 25.5), Node 24.12.0, Google Chrome 156 (system) via Playwright 1.65.1, headless. Offline renders ran in the desktop app's built-in Chromium 156.

**I cannot hear audio.** Every statement about musicality and groove feel below is a measurement or a design intention, not a listening judgement.

## Commands and results

| Command | Result |
|---|---|
| S0 baseline before any change | 64/64 unit tests, build OK, git tree clean (= pushed `f5d4f1d`) |
| `npm test` | **110/110** (v1.0's 64 + phrase / stamps / candidates / magnetism 35 + grooves / sketches / private stamps 11) |
| `npm run build` | passes (375 KB JS / 125 KB gzip) |
| `npm run e2e:1.1` (built app under `/sub/melody-paint/`) | **28/28** → `evaluation/phase-1.1/e2e/e2e-1.1-report.json` |
| `OUT=evaluation/phase-1.1/regression-v1 npm run e2e` (v1.0 suite on 1.1 code) | **42/42** (v1.0 baseline files not overwritten) |
| `node scripts/stress-1.1.mjs` | see Stress below |
| `/eval.html?task=phase11` | all files in `evaluation/phase-1.1/` + `report.json` |

## Bugs found and fixed during this phase

| Found by | Bug | Fix |
|---|---|---|
| browser check | A work action right after startup was overwritten when the last work finished loading | Project actions await startup |
| browser check | 地平線 candidate landed below the visible register (invisible) | View widens to show candidates |
| browser check | The candidate bar covered the low part of the canvas | Bar moved under the canvas; 採用/取消 pinned (visible on phones without scrolling) |
| e2e I07 | Stacking stamps pushed each next one further right until it fell off the clip | Background/decoration accompany the selection; late default spots pulled inside |
| e2e I14 | **Seeking while playing desynced the UI from the engine (also in v1.0)**: the UI showed "stopped" while sound continued | Studio follows the engine's transport state both ways |
| e2e I11 | 「只聽鼓點」 leaked the melody's reverb | Melody reverb sends go through a per-session bus that follows the listen mode |
| e2e I16 | Stop left a loud taiko's reverb tail (0.027 at 120 ms) | Stop ducks the reverb return; Play and previews restore it |
| unit | Harmony magnet accepted a perfect fourth where a fifth was available | Picks the steadiest neighbour first |
| offline measurement | Groove levels spread 21 dB (Jazz −42 dB) | Kit rebalanced (see Audio) |

## Gates I01–I27

| ID | Lvl | Status | Evidence |
|---|---|---|---|
| I01 | P0 | **PASS** | e2e: 「給我靈感」 on an empty canvas → 10-note candidate with 8 distinct pitches, auditioned; project notes 0, no history entry |
| I02 | P0 | **PASS** | e2e: 10 rerolls → 10/10 distinct (onset/length/pitch/velocity), 0 extra preview voices alive. Unit: each personality has its shape (gaze rises ≥8/10, sigh falls ≥8/10, run is >3× denser than breathe) |
| I03 | P0 | **PASS** | e2e: accept = one undo; ⌘Z → 0 notes; ⇧⌘Z → identical JSON (ids included). Unit: same seed+context → identical candidate |
| I04 | P0 | **PASS** | e2e: Esc → work byte-identical, 0 preview voices; changing the palette marks the candidate stale and disables 採用 until 重新產生 / 採用原樣 |
| I05 | P0 | **PASS** | e2e near the end: stays ≤ 15360. Full voice: message + 疊加/取代/延長 offered, the existing note untouched. Unit: a 1-semitone register still yields legal notes |
| I06 | P0 | **PASS** | 29 stamps: 主角 8 · 背景 8 · 裝飾 6 · 結構 7; all realised as notes. Unit: every stamp legal in 3 modes × 3 stretches × mirrors; 山丘/句點 match the brief's reference events exactly |
| I07 | P0 | **PASS** | e2e: 山丘 ×2 stretch + raised before accepting (span 6720, 5 notes), placed twice; a stamped note moved/lengthened with the normal keyboard editing |
| I08 | P0 | **PASS** | e2e: 主旋律 (琥珀琴) + 背景 (深海) + 裝飾 (玻璃微光); lead notes byte-identical after adding background/decoration |
| I09 | P0 | **PASS** | e2e: same 心跳 stamp, magnet on → pitch 48 vel 0.446 (below the lead, accompaniment level); off → pitch 52 vel 0.62; existing notes identical; toggling marks the candidate stale |
| I10 | P0 | **PASS** | e2e: zero gravity → 22 fractional pitches / 30 curves over 6 rolls; greenhouse → all in palette, integer. Unit: wild uses outside notes only when opted in |
| I11 | P0 | **PASS** | e2e: 電子 0.20 · 木魚 0.30 · 心跳 0.34 · 彈指 0.21 peak; 只看 0.000 with a beat pulse; all from the shared clock |
| I12 | P0 | **PASS (engineering) / listening NOT TESTED** | 12 cards; choosing one plays it. Unit: 12 distinct patterns; the six P0 styles have six different kits. Whether they *feel* like their names is up to your ears |
| I13 | P0 | **PASS** | e2e: empty canvas + Velvet Groove → 「只有律動」; drew 5 notes and rolled a dice candidate while it played (heard in the merged preview); one session |
| I14 | P0 | **PASS** | e2e: tempo → 120, seek, 20 style switches (≤3 groove segments kept), pause/resume via Space, Stop → 0.0000 peak 350 ms later |
| I15 | P0 | **PASS** | e2e: 1.5-bar loop for 8 s → max 5720 < 5760, 2 wraps (≈2 expected). Unit: each hit exactly once per pass; uneven windows give identical hits; a mid-bar loop end cuts cleanly. Phase rule: drums lock to the clip's bar grid, documented in DECISIONS-1.1 |
| I16 | P0 | **PASS** | e2e: 4+ layers + Cinematic at volume 1 + metronome at 1 → limiter output peak 0.859, 0 NaN; 120 ms after Stop 0.0006 |
| I17 | P0 | **PASS** | e2e: bossa/variant 2/vol 0.42/swing 0.2 + notes survive reload; nothing starts playing |
| I18 | P0 | **PASS** | e2e: both fixtures import with all notes/curves/extension; a real **v1 IndexedDB** (projects store only) upgrades to v2 and its work (pitch 64.5) opens unchanged. v1.0 e2e 42/42 |
| I19 | P0 | **PASS** | e2e: exported work passes the shared schema, notes carry `insp` provenance; a file with `track-a.groove` shows 「此檔有額外的鼓點設定…」 and keeps it verbatim. `phase-1.1/roundtrip/` fixtures still semantically equal |
| I20 | P0 | **PASS** | e2e: default WAV RMS 0.077 vs opt-in groove WAV 0.124 (44.1 kHz), both < 0.99 peak; MIDI has conductor + melody tracks only |
| I21 | P0 | **PASS (Chromium phone emulation)** | e2e 390×844 touch: dice by tap, tapping the canvas moved the candidate (0 → 11520), tap 取消; chips 46 px; no hover needed. Real iPhone: NOT TESTED |
| I22 | P1 | **PASS (unit + UI paths)** | continue keeps rhythm; vary keeps rhythm or start; answer sparser, into the lead's gap or a 回應 voice; ornament quiet and higher; wild outside notes only when opted in. Used through the UI in the cross-import and the 3 evaluation pieces |
| I23 | P1 | **PASS (unit)** | harmony: tritone over a held note → steadier neighbour in 柔和搭配; untouched in 原樣/更多意外/zero gravity/off; passing tones untouched. Space/rhythm/answer covered by I09 + unit. Audible difference: listening NOT TESTED |
| I24 | P1 | **PASS** | e2e: collect → delete source → reload → 原樣放入 keeps intervals [0,−9,0]; 隨目前音樂 available. Unit: exact snapshot (60.25, curve, off-grid 137), library round-trip, bad data rejected, share as valid WMF |
| I25 | P1 | **PASS** | e2e: 一問一答 guides only; demo is a candidate; accept adds notes; closing keeps them |
| I26 | P1 | **PASS** | e2e (I20) + offline: 「包含目前鼓點」 WAV parses, louder than the melody only, no metronome; `phase-1.1/same-melody/` uses the same path |
| I27 | P0 | **NOT TESTED** | Needs the other track's file. Ours: `evaluation/phase-1.1/cross-import.wild.json` (dice + zero-gravity dice + 心跳 + 裝飾, 3 voices, 23 notes, 5 off-grid, 3 microtonal/curved, portable patches, provenance and groove extension) |

## Stress

`scripts/stress-1.1.mjs` (Chrome, dev server; `evaluation/phase-1.1/e2e/stress-report.json`):

- 30 rerolls in 69 ms total, 0 extra live preview voices.
- Then answer + ornament + a layered dice phrase (this run ended with 2 voices and 42 notes; the 3-voice stacking is covered by e2e I08/I16).
- Groove + woodblock metronome playing, 20 style switches → 2 groove segments kept.
- **60 s loop: 6/6 wraps**, at most 9 melody voices, drum-node tracking bounded at 96, still playing at the end, **0 voices after Stop**.
- 20 undo + 20 redo → identical notes; 5/5 export→import cycles.
- JS heap 12 MB, 0 console errors. CPU was not profiled.

## Audio measurements (`evaluation/phase-1.1/report.json`)

- **Grooves** (96 BPM, 4 bars, groove volume 0.55, master 0.8): dense styles −23…−29 dB RMS (Funky −23.2, Ritual −23.6, Broken −23.7, Cinematic −23.2, Velvet −25.5, Lazy −29.0, Arcade −29.4), sparse −30…−37 (Bossa −30.3, Dream −31.1, Jazz −32.3, Minimal −36.2, Floating −36.8). Peaks 0.35–0.75. The melody reference is −20 dB.
- **Same melody**: peak 0.62 alone, 0.75 with Velvet, 0.74 with Jazz. The lead events are unchanged.
- **Pieces**: 窗邊 20 notes / 2 voices, 腳步 34 notes / 3 voices, 漂流的島 18 notes / 3 voices (6 curves). Peaks 0.49–0.66, no safety scaling needed.
- Peaks are digital values only; they say nothing about how loud headphones are.

## Not verified / limitations

- **Listening**: whether the grooves feel like their names (above all Velvet Groove as the Neo Soul direction), whether the dice phrases are memorable, whether stamp stacks are pleasant, and whether 柔和搭配 makes things too polite. All of this needs your ears (the A/B files are in `evaluation/phase-1.1/`).
- Safari / iOS / iPad + Pencil: not run (same as v1.0).
- I27 cross-track: pending the other track's file.
- The visual playhead / beat pulse reads `AudioContext.currentTime` without `outputLatency` compensation.
- A candidate can't change its timbre before accept; change the voice's timbre after accepting (it's one click and undoable).
- Percussion MIDI export: not implemented (by choice; the brief allows it).

## Manual checks I can't do

1. Listen to `phase-1.1/grooves/*.wav` without looking at the names; write down what each makes your body want to do.
2. Listen to the three `same-melody/` files. Does the groove change how you hear the melody?
3. iPhone: tap 「給我靈感」, tap the canvas to move the candidate, then 採用. Lock the screen while the groove plays; when you come back, 「啟用聲音」 should appear.
