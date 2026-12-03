# TEST REPORT · 01 P2 · Claude track

Date: 2026-12-04. macOS (Darwin 25.5), Node 24.12, Chrome through Playwright (headless). What was built and why: [`DECISIONS-P2.md`](DECISIONS-P2.md).

**Not tested:**
- a real MIDI keyboard (the e2e uses a fake Web MIDI device);
- Safari, Firefox, iOS; real phones (phone = 390 px Chrome emulation);
- screen readers.

**I cannot listen.** Sound is checked by measurements only: WAV peaks, hashes and MIDI events.

## Commands

| Command | Result |
|---|---|
| `npm test` (01) | **320 / 320**: 298 earlier, plus `tests/p2.test.ts` (22) |
| `npm run e2e:p2` (built 01, port 5189) | **20 / 20**, three runs in a row after the fix below. Report `evaluation/p2/results.json`; screenshots `evaluation/p2/screenshots/`; downloaded MIDI/WAV in `evaluation/p2/e2e/` |
| 01 regression: `e2e`, `e2e-1.1`, `e2e-wizard`, `e2e-1.2`, `e2e-wizard-1.2`, `e2e-tour` | **42, 28, 12, 21, 18, 18**: all pass |
| 02 (shares 01's core): `npm test`, `e2e`, `e2e-2.1`, `e2e-p2`, `e2e-library`, `e2e-step6`, `e2e-wizard` | **104; 26, 31, 11, 11, 14, 16**: all pass |
| 04 (send-to-01 limit now 16 bars): `npm test`, `e2e`, `e2e-p2` | **44; 46, 7**: all pass |

## Acceptance (Q01–Q20, `scripts/e2e-p2.mjs`)

| ID | What was checked | Status |
|---|---|---|
| Q01 | The rail keeps the 7 brushes and adds one 進階筆 button (key 8). Its panel offers 萬花筒／藤蔓／野生. | ✅ |
| Q02 | A 萬花筒 stroke becomes a preview: 16 notes, 12 of them after the drawn span. The work and history are unchanged; it is heard at once. | ✅ |
| Q03 | 聽原本 shows and plays the work as it was (0 notes). 聽新的 brings the preview back. | ✅ |
| Q04 | 套用 is one step, 「畫一筆（萬花筒）」. Undo removes it; redo restores identical notes. | ✅ |
| Q05 | 野生: 7 rerolls give 7 different takes. The kept take stores its seed and reopens identically. | ✅ |
| Q06 | 藤蔓: 9 branch notes from 3 anchors in a new voice, above the line. The main line is byte-for-byte the same. | ✅ |
| Q07 | A new stroke while a brush preview waits keeps the preview (one undo step) and says 「上一筆已留下（可以復原）。」 | ✅ |
| Q08 | 音色微調: 亮度 +0.3 and 尾音 −0.2 are saved on the voice as one step 「音色微調」. 回到原本 removes the key; undo brings it back. | ✅ |
| Q09 | 伴奏夥伴: on an empty canvas it plays pitch classes {0, 7} of a C colour (peak 0.157). Nothing is written into the work. 簡單低音 gives 8 notes. | ✅ |
| Q10 | 跟著旋律 is saved with the groove and reaches the engine. Under a busy melody, the exported drums differ (different WAV hash, same length). | ✅ |
| Q11 | WAV without the companion: silent on an empty work (peak 0.0000). 包含伴奏夥伴 mixes it in (peak 0.219). | ✅ |
| Q12 | MIDI with 保留滑音 (on by default when there are glides): 52 bend events, up to 16383 and back to 8192. Switched off: none, and the old warning returns. | ✅ |
| Q13 | 鍵盤即興: A plays (lit pad, live voice) and release stops it. E / D don't switch tools or roll dice. X moves up an octave. | ✅ |
| Q14 | On-screen pads play while pressed and stop on release (pointer). | ✅ |
| Q15 | 錄音: 4 key presses during playback give a 4-note take in order, as a preview. 套用 keeps it in the active voice as one step. | ✅ |
| Q16 | MIDI keyboard (fake device): 連接 finds 1 input. Note-on plays at its velocity (100/127); note-on with velocity 0 releases. | ✅ |
| Q17 | Per-voice motion: playing lights the sounding note at the playhead (738 → 2510 lit pixels). | ✅ |
| Q18 | 片段長度 offers 16 小節 (61440 ticks). | ✅ |
| Q19 | No console errors on desktop. | ✅ |
| Q20 | Phone 390 px: 進階筆 is reachable. The keys bar shows 8 + 8 keys of ≥ 41×48 px that fit without scrolling; the start overlay is hidden. No sideways scroll. | ✅ |

## Unit tests (`tests/p2.test.ts`, 22)

- **Advanced brushes:** separate from the rail's seven.
- **萬花筒:**
  - retrograde, inversion and RI blocks;
  - range folding keeps the inverted contour;
  - deterministic.
- **藤蔓:**
  - main line kept;
  - density limit;
  - downward when drawn below;
  - fallback to the main line;
  - stable for a seed.
- **野生:**
  - seeded;
  - identity with no variation;
  - first note fixed;
  - stays in the colour; continuous in zero gravity.
- **Companion:**
  - off by default, never saved as notes;
  - root and fifth only when the colour has it;
  - bass and pad patterns;
  - follows 1.2 regions.
- **Adaptive drums:**
  - counts only melody voices;
  - steps back when the melody is busy, speaks up when it rests;
  - kick and main snare unchanged.
- **MIDI bend:**
  - off is the same as before;
  - on: RPN range, curve, return to centre, a spare channel for overlapping bent notes.
- **Tone:** a flat tweak is the identity; attack and release scale both ways.

## Bugs found and fixed while testing

- **萬花筒 range folding** moved each note by octaves on its own, which broke an inverted contour. Whole blocks now move together; only a block wider than the range is folded note by note.
- **Slider keys** (shared core, `ui/controls.tsx`): fast arrow presses stepped from a stale value and were lost. The slider now steps from its last value.
- **A stroke audition stopped later playback** (since 1.0, `studio.playSpan`). The timer that ends a short audition after a stroke did not check whether playback had been restarted since. So pressing 錄音 (or play) shortly after drawing could be stopped by the old timer about 0.1 s later. The take was then empty, and the next press started a new recording. The timer now belongs to one transport start (`playRun`). Found by Q15: 3 failures out of 3 before the fix, 3 passes out of 3 after.
- **Phone keys bar:** the start overlay covered it, and a row of 12 keys did not fit. The overlay is now hidden while the bar is open; phones show 8 keys per row.

## Not verified

- How any of it sounds: the companion's balance, 亮度 and 尾音 in practice, adaptive drums by ear.
- A real MIDI keyboard's latency and channel handling.
- How other programs follow pitch bend in exported MIDI: only the bytes were checked.
- Long recording sessions; Safari's Web MIDI (unsupported, should show 這個瀏覽器不支援 MIDI; not run).
