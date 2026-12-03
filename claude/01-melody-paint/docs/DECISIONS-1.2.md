# DECISIONS · Phase 1.2 (HARMONY GUIDE) · Claude track

Date: 2026-12-01. Spec: `wild-composer/docs/01-MELODY-PAINT-PHASE-1.2.md`. Built on 1.0 / 1.1 / 02 2.0. Nothing was removed; WMF schema unchanged.

## The problem as I read it

She liked the greenhouse, but scribbling still had no direction. 02 lets her pick chords she likes. 1.2 has to make those chords *audible while she draws*, so the next stroke has somewhere to go, without ever taking the melody away from her.

## One data model for 01 and 02

- **A backing is 02 data.** It lives in the work as 02's harmony data (`extensions['claude.wild-composer'].harmony`: strips with frozen pitches and the ids of their notes) on two ordinary voices (和聲, 低音). A record `extensions[...].backing` says which voices are the backing and where they came from.
- **The same data, both ways.** 02's harmony-only or merged export is a backing here without conversion. A 01 work with a backing opens in 02 with editable strips (e2e G26b).
- **Notes stay the playable truth.** Another implementation sees an ordinary multi-voice melody.
- **Seven cards** (`harmony/backings.ts`): 開窗, 舊照片, 獨行, 小小旅程, 青春的陰影, 深夜散步, 回家的路.
  - They are the brief's progressions written as 02 strips: one bar each, voiced with 02's voice leading.
  - 小小旅程 uses the real inversions (G/B, Em/G, C/E: bass third), not a fake descending root.
  - E7 keeps G♯ and C7 keeps B♭ (tested).
- **Card length vs. work length.** On a blank canvas the card sets the length. Under an existing melody it repeats or is cut at the clip end, and the card says so before you apply it (「4 小節，重複 2 次填滿 8 小節」).
- **Locked by default.** The backing voices can't be drawn on, selected, erased or made active, and they are drawn as faint ghosts so the melody stays the main subject. Mute, volume, lock, playing style (平塗／雨落／漣漪／搖擺／呼吸) and guide display are separate controls.

## The guide

- **Regions** (`harmony/guide.ts`): half-open `[start, end)`, sorted, overlap-free, looked up by binary search at **the tick where the note lands** (never the playhead).
  - Built from 02 strips: confidence *known*.
    - core = the chord's own tones (+ bass)
    - colour = extensions + palette tones that don't sit a semitone above a chord tone
  - Built from the notes of other backing voices: confidence *estimated*.
    - One window per half bar, weighted by overlap and beat; windows with the same core merge.
    - So an arpeggio or overlapping long notes give one region per chord, not one per note-off (G06).
  - Microtonal or empty spots: *unknown*. No fake chord; the old assistance applies and the canvas says 自由音群 / 此處留白.
  - A rest strip leaves a real gap.
- **Four strengths** (independent of 溫室／野生／無重力):

  | Strength | What it does |
  |---|---|
  | 貼著色帶畫 | Nearest chord tone (±7 semitones) |
  | 自由穿梭 | Held or on-beat notes go to the nearest chord tone (±3); passing notes may also use colour tones |
  | 偶爾出走 | Only a held/on-beat note already within ¾ semitone of a chord tone is pulled in; everything else keeps its chromatic height |
  | 完全自由 | No change |

  The default follows the mode (溫室 → 自由穿梭, 野生 → 偶爾出走, 無重力 → 完全自由) until she picks one. In zero gravity nothing is snapped, whatever the strength (continuous pitch and curves kept).
- **One pipeline, no double snapping.** The compiler asks `guide(raw, tick, length)` *instead of* the palette snap. It returns the guided pitch, or null where there is no harmony (then the 1.1 snap is used). So a G♯ in E7 is never filtered by a C-major snap afterwards (G09).
- **Long notes (G13).** A held height stays held across a chord change: inside a stroke, if the raw height is within 0.6 semitone of the current note it continues, as a common tone, suspension or deliberate tension. Changing it is an explicit, previewed action on a selection:
  - 「跟著和聲分段」: one note per chord, on its nearest chord tone
  - 「跟著和聲滑」: one note gliding into each new chord's tone
- **Visual.**
  - A narrow colour band under the ruler; the region under the playhead grows and brightens.
  - A tint of the chord tones (stronger) and colour tones (faint) on the canvas rows.
  - Estimated regions have a dashed edge.
  - Chord names only appear with 顯示音名.
  - The tint never covers notes and is one switch (顯示色帶).

## Old features, now aware of the backing

- **Dice and stamps.** New material (inspiration, continue, answer, ornament, vary; stamps in 「隨目前音樂」) passes through the same guide as 自由穿梭 or 貼著色帶畫. This needs the harmony magnet on, applies only to non-microtonal material, and moves notes by at most 2 semitones. Private stamps placed 「原樣」 are untouched.
- **Stale candidates.** The candidate environment key now includes the backing. Changing it makes an open candidate stale or drops it (G17).
- **Groove, metronome, sketches** share the one transport, as before.

## Bringing a file in

From the panel's 「從 02 帶進來」, or 匯入 → 「當伴奏，在上面畫」.

- **Roles.** Every voice gets a role: 伴奏／旋律／不要. Only 02's harmony voices are suggested as backing; anything else is suggested as melody, so nothing is assumed to be a chord or muted (G04).
- **建立新作品** uses the file's tempo and length.
- **加入目前作品** never changes the melody. Different lengths offer explicit choices:
  - shorter: 重複／只放一次
  - longer: 延長畫布／只放前 N 小節

  A different tempo is stated: the ticks stay, so it plays at this work's tempo. Incoming ids are always fresh, all events stay inside the clip, and an existing backing is replaced (undoable).

## Exports

- WMF 「只有旋律」 drops the backing voices, their patches and the harmony/backing records.
- 「旋律＋伴奏」 keeps everything.
- WAV can be melody only, + backing, or + drums.
- MIDI follows the same choice.
- The metronome and previews are never exported.

## Deliberately not done (P1 / P2)

- **Improvisation recording in the free editor** (Y = pitch, count-in, overdub onto new voices). A first version exists inside the wizard's 即興 step (see below). **Update 2026-12-04:** the free editor got 鍵盤即興 in P2 (computer keys, on-screen keys, Web MIDI; takes layer into the active voice; no count-in, no Y = pitch).
- **Local 「試試其他走法」** for a selected passage (lock some notes, several candidates).
- **Hand-editing region boundaries.** Regions come from the strips or estimation only.
- **Saved "scenes"** (backing + groove + guide + timbre).
- **Time-stretching / transposing an imported backing.**
- **Adaptive accompaniment** (P2). Still not done: the spec row says 「另有規格才開發」. The P2 companion and adaptive drums (`DECISIONS-P2.md`) are the simple, honest versions.

## Wizard 2.0 (STEP 4, 2026-12-01)

**Ways in.** The wizard opens on 「從哪裡開始？」 with seven entries:

- 空白, 靈感骰子, 旋律印章, 律動與鼓點, 和聲底色, 02 的作品, 即興演奏.
- Each is a **route through one step library**, so every route is built from the same tested steps.
- `ENTRIES` (id, words, icon, route) and `LIB` (step definitions) are plain data, so a story version can reword or reorder them without touching the steps.
- 「從空白開始」 is the original 8-step flow, unchanged. Its 地板 step now offers whole backings on its next pages, so the melody she already wrote can get chords under it.

**Backing step.** Three cards per page. Tapping plays the card looping under the work (a preview; nothing changes). 下一步 keeps it.

- The wizard always works in 4 bars. An 8-chord card (小小旅程) uses its first 4 chords.
- 上一步 removes it exactly (snapshot); 跳過 adds nothing.
- Phrases chosen after a backing follow it through the same guide as the free editor: in the e2e, 14/14 held notes landed on chord tones.

**From a 02 work.** Opens a file 02 exported. Its harmony voices become the locked backing; any melody voices come along as editable melody.

- 2 bars → looped to 4.
- Longer → only the first 4 bars, said so; the source file is unchanged.
- A file without 02 harmony is refused with a pointer to the panel, where she can assign roles herself.

**Improvisation (即興墊).** The backing loops; up to six pads show the tones of **the chord sounding now** (re-read from the guide at the audio clock's tick, so the pads change with the chords). Holding a pad sounds a note and records it at the transport's real tick.

- **Takes.** A take is one pass of the loop (or until 停止) and becomes a card. Listening to it is a preview; keeping it adds all its notes as **one** undo step. Losing focus, 上一步, 離開 or the next step throws an unfinished take away and releases every voice.
- **對齊拍子** (default on) rounds to an eighth. It never moves a note into the next chord: a note pressed just before a bar line is rounded back instead. The e2e found this: one note had landed under the wrong chord.
- **Keyboard.** Keys 1–6 play the pads.
- **Not claimed.** No latency compensation (the press time is the audio clock's position when the event arrives), no count-in, and takes don't overdub onto separate voices.

**Shared work.** Opening another work closes the wizard (it belonged to the previous one); every entry keeps the work you came from in 作品. Leaving at any point keeps an ordinary work, backing included.
