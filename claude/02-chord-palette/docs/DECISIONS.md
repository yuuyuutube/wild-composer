# DECISIONS · 02 CHORD PALETTE · Claude track

Date: 2026-11-30. Spec: `wild-composer/docs/02-CHORD-PALETTE-PROMPT.md`. WMF schema and the shared kit unchanged; all harmony semantics live in namespaced extensions (`claude.wild-composer`).

## What I believed the problem was

She can hear the difference between colours of harmony long before she could name them. So the tool has three jobs:

1. Make every colour audible with one tap.
2. Make it easy to place colours in time, and give suggestions that really depend on her melody.
3. Never touch the melody she brought.

Everything below serves those three.

## Architecture: reuse, don't fork

- **Separate site, shared core.** `02-chord-palette` is its own Vite project. It imports 01's `src/` through the `@core` alias, with `dedupe: ['preact', 'ajv']` and `fs.allow`. Nothing in 01 moved, so its URL, database, paths and tests are untouched. The regression suite stayed green: 42/42, 28/28, 12/12, plus 145 unit tests.
- **The new pure harmony engine lives in the shared core** (`01-melody-paint/src/harmony/`). Phase 1.2 of 01 can use the same swatches, voicing, context engine and region model without copying them.
- **02 never imports 01's `ui/studio.ts`.** That module owns engine callbacks for 01 as a singleton. 02 has its own controller (`app/palette.ts`) and pure operations (`app/ops.ts`). The UI is all new and only reuses the generic controls, icons and glyphs.
- **One transport.** The same `AudioEngine` handles the lookahead scheduler, the groove and the metronome. 原旋律／和聲／合奏 is a filtered view of the project that keeps the same note objects. When you switch while playing, the engine's identity check stops the voices that left the view at once. No second clock, no remix.

## Data: notes are the truth, regions are the recipe

- A `HarmonyRegion` stores:
  - its span
  - a swatch snapshot (name, colour, intervals)
  - root and voicing controls
  - **frozen pitches** (upper voices and bass)
  - performance, velocity, seed
  - the ids of the notes it produced

  It lives in `extensions['claude.wild-composer'].harmony`.
- Opening a work never recomputes anything. Template or algorithm updates can't change an old work.
- Editing a region replaces exactly its notes (`putRegion`). Neighbours and the melody are never regenerated (tested on every edit kind).
- Harmony and bass are two ordinary tracks with ordinary patches (portable fallback plus rich recipe). Another implementation sees a normal multi-voice melody.
- **Lazy creation.** Importing a melody adds nothing. The harmony tracks appear when the first colour is placed. So "import → export without edits" round-trips with semantic equality (H23).
- **Edited elsewhere.** If 01 changes a region's notes, opening the work in 02 marks that strip with a dot (`reconcile`) and keeps those notes exactly. If a region's notes were all deleted, the region is dropped.
- **A rest (呼吸) is a region with no notes.** Silence is a real gap.

## Swatches

- **28 swatches**: the 24 from the brief plus four of mine:
  - 遠山: stacked fifths
  - 暮色: minor add9
  - 藍窗: 7♯9 without the fifth, bright and dark at once
  - 微光: a close add2
- Five families. 9 featured chips on first open.
- Intervals ≥ 12 keep their octave (a 9th stays a 9th).
- 回家 follows the palette, so it is major or minor depending on the scale. It is voiced open (root and fifth below, third on top) so it really differs from 晨光.
- Chips are auditioned in the work's own harmony voice at a calm tempo. Loudness is balanced by voice count, so thick chords aren't just louder.
- Tapping a chip only plays it. Placing it is a separate round button. An occupied spot becomes a preview with 替換／插入／取消.

## Voicing (one control = one musical change)

- **spread** close / open (drop-2) / wide. **thickness** −2…+2:
  - Thinner drops the fifth first, then extensions.
  - Thicker adds octave doublings of real chord tones.
- **bass** root / third / fifth / seventh / pedal / none, presented as 落地／輕一點／撐住／懸著／不動的底／漂浮. Changing the bass never moves the upper voices (tested).
- **整組高／低** moves the whole colour: a palette step in greenhouse, a semitone elsewhere.
- **Voice leading.** Every rotation and octave shift is scored by movement from the previous region; common tones stay.
- **Range limits are hard costs.** Upper voices stay at D3–E6. The bass stays at G1–E3 and at least a fifth below the upper voices. Low upper voices under A3 are never closer than a minor third. Found while rendering 02-tender: voice leading had pulled a chord down to A2. Smoothness is no longer allowed to buy a muddy voice.
- A fractional root keeps its offset on every voice (zero gravity). A strip with hand-placed between-semitone voices disables the re-voicing controls rather than snapping them.

## Context engine (harmonic magnetism)

- **Melody profile.** Notes overlapping the span are weighted by:
  - length
  - downbeat and beat position
  - the note that opens the span
  - velocity

  Quick passing notes count less. Slides are sampled along the curve. Between-semitone pitches go to a `micro` weight instead of a pitch class.
- **Pool.** Every swatch × 12 roots is voiced for real, with voice leading.
- **Separate scores:**
  - melody fit
  - semitone clash
  - scale fit (by mode)
  - common tones
  - movement
  - root motion
  - tension
- **Category objectives** weigh those scores differently:
  - 自然延續
  - 換個方向
  - 保留懸念 or 安定下來 (chosen by position, and by whether the smooth answer is already tense)
- **No single consonance score.** The pick among the top five is seeded, so a reroll differs and a seed reproduces.
- **De-duplication.** Suggestions are de-duplicated by actual pitches (bass + upper). They also avoid what is there now and the previous chord, and prefer different swatches.
- **Modes:**
  - Greenhouse weighs scale fit and clashes heavily.
  - Wild rewards borrowed colours.
  - Zero gravity ignores scale fit. With a microtonal melody it moves the whole pool to the melody's average offset (fractional roots).
- **Magnet off** gives honest random colours without melody fitting.
- **Placing a chip by hand.** The same scores choose its root:
  - The first colour leans toward the palette's home.
  - Later ones avoid standing on the previous root. Found while building the listening files: four chips in a row all landed on C.
- **Reasons** are short and descriptive, e.g. 「留住兩個聲音，其他輕輕移動」 or 「結尾不急著回家」. No scores are shown.

## Performance patterns

Seven patterns:

- 平塗
- 雨落: low → high, held to the bar end
- 漣漪: changing subsets on the beat
- 搖擺: bass on 1/3, chord on 2/4, slightly behind
- 留白: one of five sparse cells per bar
- 呼吸: staggered entries, top voices leave first
- 切光: syncopated 16th stabs

All of them:

- generate real notes inside the region
- are seeded, so a loop sounds the same each pass
- keep the frozen pitches (tested)

## Mixing

- **A + B** shows both as dots. Shared tones are filled black.
- **Options:**
  - keep the shared voices and move the rest to B (only if something is shared; otherwise the table says so)
  - add one of B's voices
  - swap one voice
  - 共用低音 (P1)
  - A 的重心＋B 的色彩 (P1)
- Each option is listenable. 「用這個」 is one undo step.
- Every voice can be heard alone, moved, removed or added. Steps follow the mode: palette step, semitone, or a quarter tone in zero gravity.
- **Private swatches** are exact snapshots in their own store. Template mode follows the spot it's placed in; fixed mode always plays the same pitches. They survive deleting the source work (e2e H09). The library backup has its own format, `claude.wild-composer/swatch-library` v1.

## Versions, recolour, lock (P1 that serves the core promise)

- **A / B / C.** Up to three harmonies for the same melody inside one work, stored in the extension.
- **Switching** swaps only the harmony notes and regions, while playing, on the same timeline. The old chords stop at once and the new ones start at the next scheduled note.
- **「從版本 B 拿這一格」** mixes versions per spot.
- **「整段重新配色」** is a preview that re-solves every unlocked strip in order. The pin locks a strip against recolouring and sketches.

## Sketches

Eight directions. Each slot names a category, families and a root rule, and the context engine solves it against the real melody. The same sketch therefore gives different chords for another seed or melody (tested). A sketch is a full-piece preview; nothing is written until 採用.

## Sound

- **Four new voices for chords:** 氈毯琴 (felt piano), 絲絨 (pad), 圓木低音 (round bass), and 紙燈籠 (my own: organ partials, a glassy decaying partial, a breath band, slow vibrato). The harmony voice can also use 01's 琥珀琴／月霧／玻璃微光／溫木.
- **Chord loudness calibrated** by rendering the same chords: felt −22.0, velvet −21.9, lantern −22.0 dB RMS.
- **Defaults: harmony 0.42, bass 0.45 track gain.** First renders put the harmony 9 dB over a melody. Now chords sit under a typical 01 melody (−20 dB).
- Thick chords are balanced per voice (√(3/n)) so thickness isn't loudness.

## Deliberately not done (yet)

- Per-factor magnet strengths (P1)
- A true second harmony layer (P1)
- Inferring editable strips from an unmarked multi-voice file (P1)
- Continuous morphing (P2)
- 01 brushes that listen to the harmony: that is Phase 1.2 (STEP 3)

## Guided mode (STEP 2, 2026-12-01)

**Why.** The free editor offers a lot, and someone with no music background still needs a path from nothing to a finished piece. The wizard is a real way of making music: every answer is something you heard, and the result is an ordinary work. It is not a feature tour.

**Shape.** The order runs body → sound → colours bar by bar → refine one → playing style → ending → done.

- **Feel and voice come first**: groove/tempo and the harmony voice. Every colour you audition afterwards is heard with them.
- **Colours come one bar at a time.** Each colour step offers the context engine's three categories, so a choice always leads from the previous colour and the melody.
- **The last bar is its own step** (回家／懸著／安靜) because the ending changes the meaning of everything before it.
- **調一格 makes the mixer optional but discoverable.** It offers three real variants of one strip: spread, bass, thickness, or a mix with a contrasting colour. Tapping another strip on the band retargets it.

**Separation.**

- `wizard/flow.ts` is pure data. A step is `{kind, ask, name, pages, span}`; an option is `{name, hint, art, result: Project, listen}`. The option *is* the finished result, so previewing plays it and 「下一步」 commits exactly what was heard.
- `wizard/session.ts` holds state: index, page, seed, picked, a snapshot per step, entries.
- `ui/Wizard.tsx` only draws.
- **Story version.** The questions (`ask`), names and hints live in the data, so a later story version (ANOTHER CHILDHOOD, NPCs asking) can replace the voice without touching the flow. I didn't add a dialogue system now; it isn't needed yet.

**Shared data, never destructive.**

- The wizard writes through the same `commit` as the editor: one undo step per choice.
- 「上一步」 restores the snapshot taken when the step began (an undoable commit).
- Options are rebuilt whenever the work changes under them, e.g. when you place a chip by hand during a colour step, so nothing you did is overwritten.
- Starting from a melody or sketch when the work already has harmony keeps that harmony as its own version. With three versions already, the wizard works on a copy.
- 「同一段旋律，再做一個版本」 at the end starts again on a new version from the first colour.

**Entries.** 空白 / 我的旋律 (asks for an import first if there is none) / 底稿 / 調整目前這首. There are several ways in, and you can always change your answer.

**Text fixes found while checking the wizard on a phone screenshot.** The 換個方向 reason repeated itself, and the second-to-last bar was called the 結尾. `isLast` is now only the real end of the clip.
