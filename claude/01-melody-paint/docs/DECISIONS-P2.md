# DECISIONS · 01 P2 · Claude track

Date: 2026-12-04. Sources: the P2 rows of `docs/wild-composer-kit/docs/01-MELODY-PAINT-PROMPT.md` (§5 / §6), `wild-composer/docs/01-MELODY-PAINT-PHASE-1.1.md` (P2 row and §7.5) and `wild-composer/docs/01-MELODY-PAINT-PHASE-1.2.md` (P2 row). Built on 1.0 / 1.1 / 1.2 / wizard / tour. Nothing was removed. The WMF schema and the shared kit are unchanged.

The brief leaves the choice of P2 items to the agent. I chose the ones that make the core loop richer (draw → listen → change) and did not add a second product. Each new thing is opt-in and reversible. None of them writes into the work until you say 套用.

## What was built

### 1. Three advanced brushes: 萬花筒, 藤蔓, 野生 (1.0 P2)

- **Where.** The rail keeps the seven brushes and their 1–7 keys. One more rail button, 進階筆 (key 8), stands for the advanced brush you used last; its panel switches between the three. The rail was already full at 900 px high, so three more buttons would have pushed 調整 off-screen. That is why it is one button.
- **Preview first, always.** An advanced stroke never goes straight into the work. When you lift the pen:
  - the result becomes a pending preview, and it plays at once if sound is already on;
  - the bar shows 聽原本 / 聽新的 (A/B: what is heard *and* drawn flips between the work as it was and the preview), 換一個 (random brushes only), 取消 and 套用;
  - 套用 is one undo step.
- **Drawing on while a preview waits keeps it.** Starting a new stroke while a brush preview is pending applies the preview (toast: 「上一筆已留下（可以復原）。」). Every other kind of preview still cancels, as before. A preview that silently vanished would lose a random take you liked; keeping it costs one Cmd-Z.
- **萬花筒 (kaleidoscope).** The drawn line stays. After it comes its mirror:
  - choices: 往後倒放 (retrograde), 上下翻轉 (inversion), or 四面 (retrograde, inversion and retrograde-inversion, one block each);
  - inversion is counted in steps of the colour (scale), so it stays in the colour;
  - **range mapping** (收進 一個八度／兩個八度／原本的高低): a mirrored block is first moved as a whole by octaves, which keeps its contour;
  - a block wider than the range is then folded note by note. This was a bug I fixed during testing: folding each note on its own broke the inverted contour;
  - deterministic (no seed). The overwrite region covers everything it wrote, not just the drawn span.
- **藤蔓 (vine).** Draw along an existing melody:
  - **the main line is not touched**;
  - the main-line notes under the stroke are the anchors;
  - each chosen anchor grows a short answering branch (2 / 3 / 4 notes, starting a third away, stepping in the colour) in *another* voice. A new voice is made if needed, like 雙頭筆;
  - drawn above the line → branches climb; drawn below → they fall;
  - **density limit**: 稀／中／密 = at most one branch per 2 bars / bar / half bar;
  - with no melody under the stroke, the stroke itself becomes the main line;
  - the anchors used are stored in the stroke extension, with the seed, so the stroke can be rebuilt.
- **野生 (wild).** Pencil-like, then mutated with a seeded RNG:
  - 變異 (how many notes move, split or rest);
  - 音域 (近／中／遠 = up to 1 / 3 / 5 steps, 遠 also allows octave leaps);
  - 節奏偏移 (anticipations / delays of half a grid step);
  - the first note always stays where you drew it.
- **Stable on replay, export, reopen.** Notes are stored as notes (as for every brush). The seed and params are in the stroke extension. Undo/redo restores the same notes and never re-rolls (e2e Q04, Q05; unit tests rebuild from the seed).

### 2. 音色微調: reversible tone tweak (1.0 P1 "per-timbre tone controls" + P2 "可逆音色微調")

- Three sliders per voice in the timbre panel:
  - 亮度: a ±9 dB high-shelf at 2.2 kHz, before the envelope;
  - 起音: attack ×1/6 … ×6;
  - 尾音: release ×1/3 … ×3.
- 試聽 plays three notes with the tweak. 回到原本 removes it.
- A slider drag is one undo step (「音色微調」).
- Stored on the voice (`extensions['claude.wild-composer'].tone`). It is **not portable**: other tools play the timbre as designed. Removing it removes the key, so "back to original" is byte-for-byte the original voice.
- Applied the same way to live playback, the drawing preview voice, note audition and WAV. WAV length grows with a longer 尾音.

### 3. 伴奏夥伴: accompaniment partner (1.1 P2, §7.5; also covers 1.0 P1 "background drone")

- Three forms:
  - 持續根音: root + fifth, re-breathed every 2 bars;
  - 簡單低音: root on beat 1, fifth on beat 3, every bar;
  - 柔和鋪底: an airy pad of root, fifth and octave, plus the third only when the colour clearly has one.
- Each form has its own house timbre.
- **Respects the chosen pitch environment.** It follows the colour's root and uses only intervals the colour has. A colour with no fifth gets its 6 or 8 instead, or none at all.
- With a 1.2 harmony backing, it follows each backing region's root instead.
- It never offers chords or progressions (that is 02's job), so it doesn't pretend to be CHORD PALETTE.
- **Heard, never written.** The notes are derived on the fly for playback (`studio.heard`, a memoised "shown + companion" project).
  - The saved work only stores the setting (`extensions[...].partner`).
  - WAV leaves it out unless you switch on 包含伴奏夥伴.
  - MIDI and .wild.json never contain it.
- Lives in the 律動 panel, next to the drums, because both are listening companions. Switching it on or picking a form starts playback, as tapping a groove card does.

### 4. 跟著旋律: adaptive drums (1.1 P2 "可選自適應節奏")

- A switch on the groove.
- Melody onsets are counted per beat. Backing, companion and muted voices are left out.
- Where a beat is busy (≥ 3 onsets):
  - off-8th cymbal hits drop out;
  - cymbals go down to 72 %;
  - snare/kick ghost notes (< 0.35) drop out.
- In a 2-onset beat, cymbals go to 88 %.
- In a bar where the melody rests, the drums get 12 % louder.
- Kick and main snare hits never change, so the groove is still the groove.
- Deterministic. The same rules apply live and in WAV.

### 5. MIDI pitch bend (1.0 P2)

- 保留滑音 in the MIDI card. It appears only when there are glides or in-between pitches, and is on by default then.
- Each bent channel gets an RPN 0 bend range. The range is the widest glide, at least ±2 and at most ±24.
- Bends are written:
  - before the note-on;
  - every ≤ 20 ticks along the curve;
  - back to centre at the note-off.
- **Polyphony:** a bent note that overlaps another note of its voice moves to a spare channel (never 9). That way the bend never drags the other note along.
- The loss list says how many notes become bends, and that some programs need their bend range set to match.
- Off, the file is byte-compatible with before.

### 6. 鍵盤即興: keyboard / MIDI improvisation (1.0 P2 接續硬體, 1.1 P2 實體控制器或鍵盤即興)

- The piano button in the transport opens a bar under the canvas.
  - **Greenhouse:** the A-row plays the colour's steps and the Q-row continues higher.
  - **Wild / zero gravity:** a piano layout (white keys on A-row, black on Q-row).
  - Z / X or ‹ › change the octave.
  - The on-screen keys work with mouse and touch. Phones show 8 keys per row, each ≥ 40 px.
  - While the bar is open, the keys play instead of triggering tool shortcuts (E, D, 1–7…). Space still plays/pauses.
- **錄音** plays from the start (or the loop start) and catches what you play at the transport's real tick, quantised to the grid.
  - Stopping (the button, pause, or the clip end) makes the take a preview: listen before/after, 套用 or 取消.
  - It is layered into the active voice and never overwrites.
  - This is the free-editor counterpart of the wizard's 即興 step, which remains as it was.
- **MIDI keyboard:** 連接 MIDI 鍵盤 asks the browser for Web MIDI only when pressed (no sysex).
  - Note-on/off from any input, velocity kept. A note arriving while the bar is closed opens it.
  - Unsupported browsers or a refused permission are shown as a status. Nothing breaks.

### 7. Per-voice motion (1.0 P2 "獨立聲部動態視覺")

- While playing, every sounding note lights up at the playhead in its voice's pigment.
- Each voice has its own pulse shape: ring, diamond, square, cross. The pulse's size follows the note's velocity.
- With 減少動態效果, only the light remains, without the pulse.

### 8. Longer clips (1.0 P2 "更長片段")

- 片段長度 now goes up to **16 小節**. The 骰子 "延長片段" path also goes up to 16.
- Nothing else had an 8-bar assumption (checked: schema, 02, 04, sketches, grooves).

### Kept from before

Pen pressure → velocity and the pro scale were already done.

## Deferred, with reasons

| Item | Why not now |
|---|---|
| Free-curve tool (自由曲線工具) | 毛筆 already draws free glides and 無重力 gives continuous pitch. A separate Bézier-style curve editor is a different interaction model and would need its own spec. |
| More meters (更多拍號, 1.2 P2) | Bars are 4/4 throughout 01, 02 and 04 (`TICKS_PER_BAR`, grooves, sketches, harmony regions, 04 sections). Changing that is a cross-tool change, not a 01 P2 item. The spec row says 「另有規格才開發」. |
| Real-time reharmonisation / adaptive accompanist (即時和聲改編、自適應樂手, 1.2 P2) | Marked 「另有規格才開發」. The partner and adaptive drums are deliberately the honest, non-intelligent versions. |
| Full structured exchange / multi-section arrangement (1.2 P2) | That is 04 MUSIC COLLAGE's job and it exists. |
| Special non-grid / free-meter experiments (1.1 P2) | 無重力 + 時間格「不吸附」 already allow free timing. Free *meter* needs the meter work above. |
| Portable drum data (1.1 P2 research) | Research only; see below. |
| Count-in and "overdub onto a new voice" for 錄音 | Takes layer into the active voice; add a voice first if you want a new one. |

## Research note: portable drum data (1.1 P2 「可攜鼓點資料擴充研究」)

**Today.** A work's drums are a *reference* in `extensions['claude.wild-composer'].groove`:
- the preset id and variant;
- swing, density, dynamics, volume, adaptive.

Only this implementation can play it. Other tools see a melody with no drums. Drums reach other programs only through WAV (opt-in).

**Options looked at:**

1. **Drums as an ordinary WMF track with GM percussion key numbers.**
   - Pro: valid v0.1, and any MIDI export could map it to channel 10.
   - Con: WMF v0.1 portable patches are sine partials, so every other implementation would play a kick as a 36-semitone sine tone. The work would sound wrong elsewhere. **Rejected.**
2. **Keep the reference extension (current).**
   - Pro: honest. Others ignore it and the melody stays correct.
   - Con: drums are lost outside Claude's tools.
3. **A v0.2 proposal for the kit owners:**
   - an optional `percussion` block next to `tracks`: `{ voices: [{ id, gm, role: 'kick'|'snare'|'hat'|…, portable: { noise: { band, decay } } }], hits: [{ tick, voice, velocity }] }`;
   - a matching portable rule: band-passed noise with an exponential decay, sample-exact like the tonal portable rule.
   - Implementations that don't know the block ignore it, as with extensions. Those that do can render it, and MIDI writers map `gm` to channel 10.

**Recommendation.**
- Keep option 2 until the kit adds something like option 3. The schema is the shared contract and I may not change it.
- The data model in `domain/grooves.ts` (`expandGroove` → `Hit { tick, voice, vel }`) already maps 1:1 onto the proposed `hits` list. Adopting it later is a writer, not a redesign.
- MIDI drum export (channel 10 from those hits) stays not done. It was already listed as deferred in 1.1.
