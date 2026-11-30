# TEST REPORT · Phase 1.2 (HARMONY GUIDE) · Claude track

Date: 2026-12-01. macOS (Darwin 25.5), Node 24.12, Google Chrome 158 (Playwright 1.65.1, headless) and the Claude desktop app's browser pane. **Not tested**: Safari, Firefox, real phones/tablets (phone = Chrome mobile emulation), screen readers. **I cannot listen**: audio is checked by measurements only.

## Commands

| Command | Result |
|---|---|
| `npm test` (01) | **170 / 170**: 145 earlier, plus `tests/guide.test.ts` (16) and `tests/importBacking.test.ts` (9) |
| `npm run e2e:1.2` (built 01 + built 02, Chrome) | **21 / 21**: report and screenshots in `evaluation/01-phase-1.2/e2e/` |
| 01 regression: `OUT=evaluation/regression-02/v1 npm run e2e` / `…/phase-1.1 node scripts/e2e-1.1.mjs` / `…/wizard node scripts/e2e-wizard.mjs` | **42 / 42, 28 / 28, 12 / 12** |
| 02 regression (`npm test`, `npm run e2e`, `npm run e2e:wizard`) | **37 / 37, 26 / 26, 16 / 16** |
| `/eval.html?task=phase12` (dev server) | listening files in `evaluation/01-phase-1.2/` |

## Acceptance (G01–G34)

| ID | Status | Evidence |
|---|---|---|
| G01 | ✅ | Without a backing: no guide, the compiler gets no picker, drawing as in 1.1 (e2e). All 1.0/1.1 suites green. |
| G02 | ✅ | 7 cards. Tapping plays the card under the work without changing it (pending preview); 套用 applies; 給我一組和聲 avoids the last three (e2e + unit). |
| G03 | ✅ | A harmony-only file **exported by the built 02** comes in through the role dialog with a known guide; the existing melody is unchanged (e2e). |
| G04 | ✅ | 02 melody + harmony: every voice kept; melody voices stay editable; only the chosen harmony is locked (unit + e2e). |
| G05 | ✅ | A plain multi-voice file → estimated regions; microtonal → unknown, the picker returns nothing (unit). |
| G06 | ✅ | Arpeggio + overlapping long notes → one region per bar (unit). |
| G07 | ✅ | C–G–Am–F: 3839 / 3840 / 7679 / 7680 → bars 1 / 2 / 2 / 3; outside the clip → none (unit). |
| G08 | ✅ | Drawing in bar 2 while the playhead is in bar 1 follows bar 2's chord (e2e). |
| G09 | ✅ | 貼著色帶畫 picks G♯ in E7 (and B♭ in C7 in the listening files) under a C-major palette (unit + `guide-strong`). |
| G10 | ✅ | A rest strip: the same notes as without a guide (unit). |
| G11 | ✅ | Same gesture, four strengths → four different results; 完全自由 = no guide (unit; `guide-*` files, manifest `strengthsDiffer: 4`). |
| G12 | ✅ | Zero gravity: continuous pitch and curves whatever the strength (unit; `guide-zero-gravity`). The guide display has its own switch. |
| G13 | ✅ | A held height across a chord change stays one note (unit, listening file). 跟著和聲分段／滑 are previews until 套用 (e2e). |
| G14 | ✅ | Replacing the backing, switching modes and previews never touch accepted melody notes (e2e). |
| G15 | ✅ | Dice in two chord regions: held/on-beat notes on that region's chord tones (e2e; 4/4 in both). |
| G16 | ◐ | Stamps (「隨目前音樂」) pass through the same guide code path (unit for `guideEvents`). Private stamps 「原樣」 are untouched. **No dedicated e2e for the stamp case.** |
| G17 | ✅ | Changing the backing makes an open dice candidate stale or drops it (e2e). |
| G18 | ◐ | One transport for backing, melody, drums and metronome (no new clock). The 3-minute loop stress of the shared engine passed in 02. **No 01-specific long run with a backing.** |
| G19 | ✅ | Drawing while it loops: playback never stops; new notes play on the next pass (e2e). |
| G20 | ✅ | Locked backing never selected or made active; mute / lock / guide display independent and reversible (e2e). |
| G21 | ✅ | A/B: another card is heard under the same melody; cancel leaves the work as it was (e2e). It switches at once (stated), not at the next loop. |
| G22 | ✅ | Different length / tempo: explicit choices; cancel changes nothing; non-whole-bar source safe (unit). |
| G23 | ✅ | Looped or cut backings: every event inside `lengthTicks`, ids unique (unit). |
| G24 | ✅ | Both fixtures: import → export with identical notes and extensions (e2e). |
| G25 | ✅ | Unchanged 1.0 import validation (refusals covered by the 1.0 e2e, 42/42). |
| G26 | ✅ | Melody-only and full exports pass the shared schema (e2e). 01 → 02 opens with strips, none marked edited (e2e). Round trip from a real 02 file: `roundtrip/semantic-diff.json` (every source note unchanged). |
| G27 | ◐ | Unknown patches use their portable version with a warning (1.0 behaviour). **Cross-track not tested.** |
| G28 | ✅ | Three WAV scopes render with sensible peaks (e2e: 0.23 / 0.44 / 0.78). No metronome or preview in exports (shared renderer; 02 H27 measured it). |
| G29 | ✅ | MIDI follows the export choice; approximation warnings unchanged (1.0). |
| G30 | ✅ | Reload: backing, guide strength and regions are back (e2e). Old works have no backing → guide off. |
| G31 | ◐ | Phone emulation: choose and apply a backing by tapping, cards 189×102 px, no sideways scroll (e2e). Strengths, roles and fits are keyboard-operable custom controls. **No screen-reader pass.** |
| G32 | ✅ | 12 rapid previews / cancels / stop → no session, no pending (e2e). |
| G33 | — | P1 improvisation recording **not built**. |
| G34 | — | P1 local re-shaping tool **not built** (only 跟著和聲分段／滑). |

## Listening files (`evaluation/01-phase-1.2/`, details in `manifest.json`)

| file | what | RMS dB |
|---|---|---|
| reference-plain | the fixture, portable | −27.0 |
| reference-pop / -royal / -city | the same melody over three cards (cut to its 2 bars), same backing levels | −25.3 / −25.4 / −25.1 |
| backing-city-night.wild.json | backing only, for 02 ↔ 01 | — |
| guide-strong / -flow / -wild / -free | one fixed gesture (near G♯ in E7, a held note across bars 2→3, a gap, B♭ in C7) at four strengths | −18.8 / −18.3 / −18.6 / −18.4 |
| guide-raw-baseline | the same gesture without a guide (identical to free) | −18.4 |
| guide-zero-gravity | ink glides, zero gravity: nothing snapped | −19.2 |
| groove-off / groove-on | the same ensemble without / with Velvet Groove | −18.3 / −17.9 |
| roundtrip/ | `02-harmony-only.wild.json` (exported by 02) → `01-with-melody.wild.json`, `semantic-diff.json` | — |
| originals/sparse-return-home | 回家的路 played 呼吸, four short strokes with long silences | −21.7 |
| originals/glide-city-night | zero-gravity glides over E7 / C7, kept continuous | −20.3 |

Notes chosen per strength (bar starts in ticks): strong `3840:68 (G♯) … 11520:70 (B♭)`; free/baseline `3840:69 … 11520:71`. The held `6720:64` stays one note in every version.

## Bugs found and fixed while building

- Backing chord notes drawn at full strength competed with the melody → drawn as faint ghosts (screenshot review).
- The twin brush could pick a backing voice as its second voice → locked voices excluded.

## Not verified

How any of it sounds; real phones/tablets; Safari; screen readers; long-run stability with a backing in 01 specifically; cross-track files.
