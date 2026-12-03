# TEST REPORT · Claude track · 01 MELODY PAINT

Date: 2026-11-28. Machine: macOS (Darwin 25.5), Node 24.12.0.

Browsers actually used:
- **Google Chrome 156** (system install) through Playwright 1.65.1, headless, for `npm run e2e` and `scripts/stress.mjs`.
- The Claude desktop app's built-in browser pane (Chromium 156, user agent in `evaluation/report.json`), for manual driving and all offline renders in `evaluation/`.

**I cannot hear audio.** Every statement about sound quality below is an engineering measurement, not a listening judgement.

## Commands and results

| Command | Result |
|---|---|
| `npm test` | **64 / 64 passed** (compiler 19, ops/history 8, exchange/WMF/MIDI/WAV/portable renderer 34, loop scheduler 3) |
| `npm run build` | passes (`tsc --noEmit` for app + config, Vite build: 287 KB JS / 95 KB gzip, 17 KB CSS) |
| `npm run e2e` (built app served under `/sub/melody-paint/`) | **42 / 42 checks passed**, log in `evaluation/e2e/e2e-report.json` |
| `node scripts/stress.mjs` (dev server) | passed, see Stress below and `evaluation/e2e/stress-report.json` |
| `/eval.html?task=all` (dev) | wrote every file in `evaluation/` + `evaluation/report.json` |

## Gates G01–G20

| ID | Status | Evidence |
|---|---|---|
| G01 | **PASS** | e2e: canvas is drawable right away, one-line hint, no login or tutorial; the first pointer gesture starts audio (`audio: running`). If audio is suspended or fails, a 「啟用聲音」 banner appears (code path checked by hand; I couldn't force a real autoplay refusal). |
| G02 | **PASS** | e2e: rising → `[55,57,60,62,64,67]`, falling → reversed, horizontal → one 2482-tick note, tap → one 226-tick note. Unit tests cover the same. |
| G03 | **PASS** | e2e: the gap between strokes stays empty and the clip is not shortened. WAV check: leading silence 0.00000, trailing residue after the last release ≤ 0.0003 (≈ −70 dB). Silence in rests is also unit-tested on the portable reference renderer. |
| G04 | **PASS** | Unit: slow (400 points) vs fast (6 points) drawing of the same path give identical notes; a different stroke pitch window gives the same result. e2e: resizing the window leaves note events byte-identical. Real high-DPI hardware: the canvas uses DPR ≤ 3 for drawing only, and the music never depends on it. |
| G05 | **PASS** | e2e + unit: greenhouse snaps to the palette, wild gives integer semitones outside the palette, zero gravity gives fractional pitch with a curve (e.g. 50.4378 + 7-point curve). Switching modes leaves existing events byte-identical. |
| G06 | **PASS** | Unit + e2e: pencil gives discrete notes with no curves, ink gives one curved note, spray gives many short grains with a stored seed. Same seed gives identical notes, a different seed gives different ones. |
| G07 | **PASS (engineering) / listening NOT TESTED** | 11 timbres, saved per track (e2e checks the patch id is saved). `evaluation/timbres/` holds the same reference lead in all 11, RMS matched to −20 dB ±1 (mist −23, paper −22 on purpose). Whether they *sound* good needs a human. |
| G08 | **PASS** | e2e: dragging moves the selection only (snapped), keyboard edits touch only the selection, the eraser cuts a hole in a long note (2 pieces remain), and `pointercancel` commits nothing. Unit: note and curve splitting keeps the exact sounding pitch at every surviving tick. |
| G09 | **PASS** | e2e: 22 operations undo and redo exactly; undo → redo of a spray stroke restores identical notes. Unit: 30 random-brush strokes undo/redo to the identical snapshots. |
| G10 | **PASS** | e2e: playhead advances 934 ticks in 0.6 s (922 expected at 96 BPM); Stop gives 0 voices and position 0; 20 rapid Space presses leave a sane state; a tempo change while playing keeps playing at the new tempo. Unit: loop pieces hit every note exactly once per pass, including the first note after each wrap. Stress: 22 / 22 loop wraps in 120 s. |
| G11 | **PASS** | e2e: autosave survives a reload; duplicate then delete with a confirm dialog works. The save indicator only turns to 「已儲存」 after the IndexedDB transaction completes; on failure it shows 「無法儲存」 + 「匯出備份」. The IndexedDB name `wild-composer-claude-01` is separate from any other track. |
| G12 | **PASS** | e2e: both shared fixtures import through the UI with all tracks, notes, curves and the unknown extension, and play with both voices. |
| G13 | **PASS** | Unit: both fixtures round-trip semantically equal, twice; the unknown extension is kept. e2e: our own exported `.wild.json` passes the shared JSON Schema (Ajv 2020-12). Files: `evaluation/roundtrip/*.roundtrip.wild.json`. |
| G14 | **PASS** | Unit: 20 kinds of broken file rejected (broken JSON, wrong version/kind, bad references, duplicate ids, out-of-range times, pitches and curves, partial sums, extra fields, meter, scale). e2e: a corrupt file and a `9.0.0` file are rejected through the UI and the current work is unchanged. Strings are kept as data, never rendered as HTML. |
| G15 | **PASS** | e2e: downloaded WAV is 44.1 kHz, 16-bit, stereo, 12.2 s for a 10 s clip, peak 0.616. Evaluation renders: all peaks ≤ 0.77, no NaN/Infinity, the safety scale never triggered, and the metronome is not in the export path. The full length is the clip plus a natural tail. |
| G16 | **PASS** | Unit: SMF format 1, PPQ 960, tempo 625000 µs (96 BPM), every track ends at 7680 (trailing rest kept), velocities and channels correct. 60.25 → 60 and the curves are listed as losses *before* export. e2e: the downloaded `.mid` has the `MThd` header, format 1, PPQ 960. Opening it in a real DAW: NOT TESTED. |
| G17 | **PASS (Chromium)** | e2e: keyboard cursor + Enter / Tab / Delete with a screen-reader live region; touch drawing on a phone viewport (CDP touch); touch scrolls the page outside the canvas but draws on it. Two-finger pan: code only, NOT TESTED automatically. |
| G18 | **PARTIAL** | Chromium emulation of 390×844 (touch, DPR 3, reduced motion) and 1024×768: no console errors, layout checked in screenshots. Background/foreground: when the context gets suspended, playback pauses and the banner appears (seen in the hidden browser pane). **Real iPhone / iPad / Safari: NOT TESTED.** |
| G19 | **PASS** | `npm run build` reproducible; e2e serves `dist/` under `/sub/melody-paint/`, all assets load, 0 console errors on desktop, phone and tablet. |
| G20 | **NOT TESTED** | Needs the other track's export. Ours is ready: `evaluation/cross-import.wild.json`, made through the UI (2 voices, 4 strokes, 34 off-grid notes, 35 microtonal/curved, portable patches + `claude.wild-composer` extensions). |

## Stress (Chrome, `scripts/stress.mjs`)

240 notes on two voices (a third of them microtonal), 180 BPM loop for 120 s: audio clock 119.99 s, **22 / 22 loop wraps**, at most 44 voices at once (cap 48), timer lag ≤ 10 ms, still playing at the end, **0 voices after Stop**, then 30 undo/redo pairs and **5 / 5** export → import cycles with all 240 notes, 0 console errors.

Side note: the same run inside the *hidden* desktop browser pane paused after about 11 s, because the pane suspended its AudioContext and the engine pauses on suspension by design. Real background-tab behaviour in Safari/iOS is not verified.

## Measured audio facts (`evaluation/report.json`)

| Material | Length | Peak | RMS |
|---|---|---|---|
| melody-reference, portable | 5.05 s | 0.212 | −27.0 dB |
| free-pitch, portable | 5.05 s | 0.157 | −29.4 dB |
| reference lead × 11 timbres | 5.96–9.76 s | 0.38–0.70 | −19.7 … −23.3 dB |
| demo 留白 / 轉折 / 漂流 | 16.6 / 11.2 / 16.6 s | 0.38 / 0.64 / 0.77 | −23.7 / −17.8 / −18.9 dB |

The fixture clip is exactly 5.000 s (7680 ticks at 96 BPM); the WAV adds a 0.05 s tail because the last release ends inside the clip. Pitch is checked on the pure-JS portable reference renderer: 69 → 440.0 Hz, 81 → 880.0 Hz, 69.5 → 452.9 Hz, and a curve reaches 820–880 Hz at its end.

## Not verified / limitations

- **Listening quality** of all 11 timbres, the demos, glides and reverb: needs human ears (A/B files are in `evaluation/`).
- **Safari (macOS/iOS), Firefox, iPad + Pencil pressure, real phones**: not run. `cancelAndHoldAtTime` is deliberately not used (Firefox lacks it), and envelopes are released from computed values.
- **Real headphone loudness**: digital peaks only.
- **Live vs offline equivalence** is by construction (same `buildVoice`), not sample-compared. I measured live peaks with an analyser (≈0.2 on a pencil melody) but didn't compare them per sample.
- **Visual playhead vs audio clock offset**: the playhead reads `AudioContext.currentTime` each frame. Output latency (`outputLatency`) is not compensated or measured.
- G20 cross-track import: pending the other track's file.
- MIDI files are not tested in a third-party DAW; WAV files are checked by my own decoder and Python's `wave` module.
- If a stroke covers a time range, overwrite mode replaces that range on its track even for spray/stardust. That's predictable but can surprise; 「疊加」 avoids it.

## Manual test steps for what I couldn't run

1. iPhone Safari: open the deployed `dist/`, tap the canvas, check you hear the preview; lock the screen while playing, come back, and check the 「啟用聲音」 banner brings sound back.
2. iPad + Pencil: draw with ink while pressing harder and softer. Velocity should vary (pressure ±38 % around 力道).
3. Open `evaluation/midi/*.mid` in GarageBand/Logic: you should see 2 voice tracks with notes on the right beats, and the file should end exactly at the end of bar 2 (7680 ticks), trailing rest included.

## P0 / P1 / P2

| Level | Item | State |
|---|---|---|
| P0 | Canvas ready immediately, free drawing + tap, audible notes and glides, live preview | done |
| P0 | Three modes incl. real fractional pitch + curves; scale & tempo control | done |
| P0 | ≥ 6 timbres | 11 |
| P0 | ≥ 3 real brushes (discrete / continuous / granular) | pencil, ink, spray |
| P0 | Edit, erase, select, Undo/Redo ≥ 20 | done (300 steps) |
| P0 | Play / pause / stop / seek / loop | done |
| P0 | Save / reopen / duplicate / rename / delete-with-confirm | done |
| P0 | WMF import/export both ways, WAV, MIDI | done |
| P0 | Desktop + mobile basics, keyboard alternative | done (Chromium); real devices untested |
| P0 | Shared fixtures + tests | done |
| P1 | More expressive brushes | wash, stardust, echo, twin |
| P1 | ≥ 10 distinct timbres | 11 |
| P1 | Range editing / variations with preview → apply/cancel | done (stretch, mirror, retrograde, simplify, humanize, variation, snap…) |
| P1 | ≥ 2 editable voices with own timbre / gain / mute / solo | done (up to 8) |
| P1 | Local loop region, audition of single notes | done (ruler drag; tap note) |
| P1 | Examples | 3 originals |
| P1 | Timbre comparison samples | `evaluation/timbres/` |
| P1 | Optional background reference drone | done in P2 (伴奏夥伴 持續根音, see `DECISIONS-P2.md`) |
| P1 | Per-timbre tone controls (bright/soft/tail…) | done in P2 (音色微調: 亮度／起音／尾音 per voice) |
| P2 | Pen pressure → velocity | done (pen only) |
| P2 | Pro scale (bar numbers, note names), BPM display | done |
| P2 | Kaleidoscope / vine / wild brushes, pitch-bend MIDI, hardware | done 2026-12-04 (`TEST-REPORT-P2.md`); free-curve tool deferred |
4. Listen to `evaluation/timbres/*.wav` at the same volume and note which ones you'd keep (AB-EVALUATION §3).
