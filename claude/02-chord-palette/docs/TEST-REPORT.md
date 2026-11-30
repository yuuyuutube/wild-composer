# TEST REPORT · 02 CHORD PALETTE · Claude track

Date: 2026-11-30. Environment: macOS (Darwin 25.5), Node 24.12, Google Chrome 158 (Playwright 1.65.1, headless) and the Claude desktop app's browser pane. **Not tested**: Safari, Firefox, real iPhone / iPad / Android. Touch was tested only through Chrome's mobile emulation (390×844, touch events).

**I cannot listen.** Every audio claim here is a measurement: offline renders, peak / RMS, non-finite samples, note timing. Whether it *sounds* good still needs ears.

## Commands and results

| Command | Result |
|---|---|
| `npm test` (02) | **37 / 37**: real fixtures, exports, edits, sketches, versions, recolour/lock, listening-asset builders, wizard flow (8) |
| `npm run e2e:wizard` (02, built app, Chrome) | **16 / 16** (WZ1–WZ13 + console checks); report in `../evaluation/02-chord-palette/e2e/wizard-report.json` |
| `npm test` (01, includes `tests/harmony.test.ts`) | **145 / 145**: 110 existing + 35 harmony engine |
| `npm run build` (01 and 02) | type check + build OK |
| `npm run e2e` (02, built apps under sub-paths, Chrome) | **26 / 26**; report and screenshots in `../evaluation/02-chord-palette/e2e/` |
| `node scripts/stress.mjs` (H20) | **pass**: 180 s loop, 72 disturbances, max drift 2.7 ms, 0 duplicate schedules, 0 unexpected stops, 0 console errors |
| 01 regression: `OUT=evaluation/regression-02/v1 npm run e2e` | **42 / 42** |
| 01 regression: `OUT=evaluation/regression-02/phase-1.1 node scripts/e2e-1.1.mjs` | **28 / 28** |
| 01 regression: `OUT=evaluation/regression-02/wizard node scripts/e2e-wizard.mjs` | **12 / 12** |

## Acceptance matrix (H01–H34)

**Status key:**

- ✅ automated test passes
- ◐ partly done (what is missing is named)
- — not done

| ID | Status | Evidence / note |
|---|---|---|
| H01 | ✅ | e2e H01: 9 featured chips. One tap plays. No dialog, no key or scale question, and the work is untouched. |
| H02 | ✅ | 28 swatches incl. a real rest. All 27 sounding swatches give different pitch sets at the same root (unit). |
| H03 | ✅ | e2e H03: slot → chip → place ×4; strips on screen match the notes. Move, resize, duplicate, split and delete are unit-tested. A loop of one strip is available in the mixer. |
| H04 | ✅ | A rest region has no notes. A non-whole-bar length (9120 ticks) is kept and the last strip ends at the clip end. |
| H05 | ✅ | Unit (every edit kind) + e2e H05: four mixer changes leave every other strip's notes byte-identical. Undo and redo are snapshot-exact. |
| H06 | ✅ | e2e H06: a preview doesn't touch the work; accept is one step; undo restores exactly. H06b: changing the work marks an open preview stale, and it can't be accepted silently (重新產生／照原樣放進來). |
| H07 | ✅ | Unit: spread, thickness, bass, performance and velocity each change real events. Bass-only keeps the upper voices. |
| H08 | ✅ | Unit + e2e H08: shared voices are kept; no common tone is invented (the table says so). Add / swap / remove are real pitches. |
| H09 | ✅ | e2e H09: name, colour, save; delete the source work; reload; place again. |
| H10 | ✅ | Unit + e2e: 3 categories with 3 different pitch sets. Reproducible per seed. |
| H11 | ✅ | Unit: different melodies and different previous chords give different suggestions, on synthetic notes and on both fixtures. |
| H12 | ✅ | e2e H12 + unit: both fixtures import with every note, curve, fractional pitch, rest, tempo and length unchanged. Nothing is added until a colour is placed. |
| H13 | ✅ | Unit + e2e H13: after harmonising, every original track, patch, note and stroke compares equal one by one. Assistance and foreign extensions are untouched. |
| H14 | ✅ | e2e H14: 原旋律／和聲／合奏 switch while playing. The engine stops voices that leave the view at once (same note objects, identity check). Preview comparison has three ways to listen (單獨聽／放進這段／前後一起). Loudness of the three reference stories is within 0.2 dB. |
| H15 | ✅ | Modes and the magnet switch only change new suggestions (they are inputs to `suggest`). Nothing re-renders existing strips (unit + code path: `setMode` only edits `assistance`). Pitch snapping in 02 is per-voice step size. |
| H16 | ✅ | Unit + e2e H16: a hand-placed between-semitone voice is kept and exported. The free-pitch fixture survives with curves. Wild mode keeps a clashing 玻璃碎片. |
| H17 | ✅ | e2e H17 + unit: 8 sketches preview without writing; accept writes; the melody is unchanged. |
| H18 | ✅ | Unit: 7 patterns, all different in onset/length/velocity, same pitch set, deterministic, always inside the region. Files 07–09. |
| H19 | ✅ | e2e H19: an empty work plays the groove; changing it leaves notes and tempo alone. 12 grooves + metronome (4 sounds + visual). Separate volumes. |
| H20 | ✅ | `scripts/stress.mjs`: 180 s loop of the demo + Velvet groove. Every 7–23 s one of: tempo 140↔72, 5 rapid chip taps, a random seek, hear-mode switch, version switch (72 disturbances). Position vs. the audio clock in steady stretches: **max 2.7 ms** over 1709 samples; 0 duplicate scheduled voices; ≤ 17 voices at once; timer lag ≤ 11 ms; session fully cleared after Stop. Headless Chrome on macOS only. |
| H21 | ◐ | No file clips: the highest peak in the listening set is −2.4 dBFS, with headroom from a ≤ 8-voice cap, per-voice balance and the master limiter. Chip previews stop the previous one (no pile-up). Stop on a phone is a large target (e2e). **Not heard; not measured on a real phone.** |
| H22 | ✅ | e2e H22: save → reload → identical work. Storage errors show 「沒有存到」 with the reason; backup export as fallback. Quota-full was **not** simulated. |
| H23 | ✅ | Unit: both fixtures round-trip without edits with semantic equality (`10-free-pitch-roundtrip.wild.json`). |
| H24 | ✅ | e2e H24a/H24b: merged and harmony-only exports pass the shared schema. Both open in the built 01, play, and keep every voice. 01 resolves the new chord timbres. In 01 they edit like any multi-voice notes (01 has no strip editor; that is expected). |
| H25 | ◐ | 02 → 01 → 02 brings the strips back with nothing marked edited (e2e). Unknown patches use their portable version with a warning, and foreign extensions are kept. **The other track's files were not tested** (isolation rule; not claimed). |
| H26 | ✅ | e2e H26: broken JSON, unknown version, out-of-range pitch and a bad reference are all refused; the work is untouched. Merging a harmony file with different tempo/length asks first. |
| H27 | ✅ | e2e H27: a WAV with the metronome on and a preview open equals the plain render within 1 LSB. Chrome's offline renderer itself varies by ±1 LSB between identical renders. Drums only when 「包含目前鼓點」 is on. |
| H28 | ✅ | Unit: MIDI division 960, tempo, one MIDI track per voice, every note. Approximations are listed before export (`midiLosses`). |
| H29 | ◐ | e2e H29 (phone emulation, taps only): slot → chip → place → next colour → accept → play; no sideways scroll; 52 px play button. Desktop: keyboard (Space, ⌘Z/⇧⌘Z, Esc; band: ←/→ select, Alt+←/→ move, Enter listen, Delete). Every drag has buttons. **No screen-reader pass; no real touch device.** |
| H30 | ✅ | 01 regression 42 + 28 + 12 e2e and 145 unit tests green. 01's database, URL and timbre list are unchanged. |
| H31 | ✅ | e2e H31 + unit: versions A/B/C. Switching while playing keeps playing; melody and tempo are fixed. Each version keeps its own harmony. You can take one strip from another version. |
| H32 | ✅ | e2e H32 + unit: whole-piece recolour is not a fixed loop (different per seed) and leaves locked strips identical. |
| H33 | ◐ | Free pitches can be set per voice (quarter-tone steps in zero gravity), saved and exported. Typing an exact cents value is not offered yet. |
| H34 | — | That is 01 Phase 1.2 (STEP 3 of the plan). |

## Listening files (`../evaluation/02-chord-palette/`)

All files are in place. See `manifest.md` / `manifest.json` for each file's chords, voices, rich/portable, peak and RMS.

| file | RMS dB | peak dBFS |
|---|---|---|
| 00-reference-original (portable) | −27.0 | −13.5 |
| 01-reference-clear | −24.4 | −9.4 |
| 02-reference-tender | −24.6 | −9.4 |
| 03-reference-unresolved | −24.6 | −9.7 |
| 04 / 05 / 06 voicing | −22.4 / −22.3 / −22.4 | −6.4 / −5.6 / −7.8 |
| 07 / 08 / 09 performance | −21.3 / −21.0 / −21.7 | −6.4 / −9.1 / −8.5 |
| 10-free-pitch | −24.2 | −9.6 |
| originals 1 / 2 | −19.8 / −17.9 | −5.0 / −2.4 |

Two problems were found and fixed while making these files:

1. In the first render the harmony was about 9 dB over the reference melody. Default harmony/bass gains were lowered, and the three stories use the same, lower gains.
2. A voice-leading choice pulled a chord down to A2. Range limits are now hard costs.

## Bugs found by the tests and fixed

- Tapping a second chip during playback stopped the main transport (stress run). A chip preview no longer owns the transport.
- Four chips in a row all landed on the same root (listening-asset build). Placing now avoids standing on the previous root.
- 回家 voiced exactly like 晨光 (swatch uniqueness test). It now uses its own open layout.
- 01 CSS class names (`.chip`, `.transport`, `.tempo`) collided with 02's. 02's were renamed.

## Not verified / known limits

- How anything sounds (needs the user's ears).
- Safari / iOS / iPadOS / Android, real touch, screen readers, `prefers-reduced-motion` on a device.
- Cross-track exchange with the other agent's files.
- IndexedDB quota-full behaviour.
- The 10 s / 1 min / 5 min experience targets of the brief: these need a real first-time user.

## STEP 2 · guided mode (精靈), 2026-12-01

| ID | Status | What was checked |
|---|---|---|
| WZ1 | ✅ | 從空白開始 opens a fresh 4-bar work; the previous work is kept in 作品 |
| WZ2 | ✅ | Tapping a card plays it (groove, tempo, chord in place) without changing the work; 下一步 keeps it |
| WZ3 | ✅ | 換一批 gives a different set and clears the preview |
| WZ4 | ✅ | A colour step selects its bar. A chip placed by hand from the library fills it and 下一步 goes on |
| WZ5 | ✅ | 上一步 restores the work exactly as it was when the step began |
| WZ6 | ✅ | 跳過 adds nothing |
| WZ7 | ✅ | A sketch shortcut fills the remaining bars and jumps to 調一格 |
| WZ8 | ✅ | 調一格 follows the strip you tap; the others are unchanged |
| WZ9 | ✅ | Finished piece: every bar coloured, chosen playing style, looping, saved, valid WMF |
| WZ10 | ✅ | 再做一個版本 keeps the finished harmony as version A and restarts on B |
| WZ11 | ✅ | 離開 mid-way keeps everything; the mixer is back for free editing |
| WZ12 | ✅ | 從我的旋律開始 with no melody → import → the wizard dresses that melody; every melody note unchanged |
| WZ13 | ✅ | Phone emulation: taps only; cards 334×76 px; no sideways scroll |
| unit | ✅ | Walking the flow with three different pick patterns gives three different complete pieces. `optionsFor` never mutates its input and is reproducible per seed/page. 調一格 changes one strip only. A sketch shortcut fills all bars. |

Regression after STEP 2: 02 unit 37/37, 02 e2e 26/26, 01 unit 145/145 (the only core change was the suggestion wording and is covered by those tests).

**Listening files**: `../evaluation/02-chord-palette/wizard/`:

- `wizard-a`, `wizard-b`, `wizard-c`: three walks through the flow with different picks
- `wizard-reference-melody`: the flow on the reference melody

The manifest lists the exact path of choices. These are scripted walks using the same calls as the wizard, **not** a person using it.

**Not verified**: a real first-time user going through it, and how long that takes; a real phone; a screen reader.
