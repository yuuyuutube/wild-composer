# DECISIONS · Phase 1.1 (Creative Inspiration System) · Claude track

Date: 2026-11-29. Builds on v1.0 (`DECISIONS.md`); nothing from v1.0 was removed or rewritten.
WMF schema unchanged; all new data lives in namespaced extensions (`claude.wild-composer`).

## What I believed the problem was

The user's feedback: greenhouse mode makes it safe, but scribbling has no direction. My reading is that she needs a *next move* she can hear, and a way to put moves *together* that keeps her in charge. So every new feature produces **one candidate at a time**: you can hear it, move it, reroll it or refuse it. Nothing fills the canvas for her.

## One candidate controller for dice, stamps and sketch demos

- States: idle → draft → audition → accept / reroll / cancel (`ui/studio.ts`).
- The candidate is a pure *spec* (dice settings + seed, or stamp + placement) built by `domain/inspire.ts` into notes plus any voice it needs. **The project is never touched until accept.** The preview is a merged copy computed on the fly (`studio.shown`), so playback, the groove and the canvas all hear and see it, while autosave, history and export only ever see the real project.
- Accept = **one** commit containing the new voice, its patch and the notes. Undo removes all of it; redo restores the identical ids (history is snapshots, so nothing is regenerated).
- Reroll replaces only the candidate. Cancel / Esc / a new candidate stop its preview voices.
- **Stale detection**: the candidate records tempo, clip length, palette/snapping and magnet settings. If any of these change, the bar says so and 「採用」 is disabled until you choose 「重新產生」 or 「採用原樣」. A candidate is never altered silently and then committed.
- **Placement**: tapping the canvas while a candidate is shown moves it there (no drag and drop needed on a phone); ←/→/↑/↓ nudge it; dragging elsewhere still draws normally.
- When the voice has no room: the candidate is shortened if possible; otherwise the bar explains the situation and offers 疊加／取代／移到空白處／延長片段. It never overwrites quietly.
- When a candidate lands outside the visible register, the view widens to the union, so it's always visible and nothing visible disappears.

## Inspiration dice (`domain/phrase.ts`)

- Not `random(allowedPitches)`. Each of the 10 personalities owns 3 hand-written **rhythm cells** (onset + length in sixteenths) and a **contour generator** in scale degrees. A phrase = motif → repeated/sequenced (the sequence step depends on the personality) → a personality-specific ending (sigh/breathe lengthen the last note, gaze ends on its peak, unfinished ends off the home note, fall ends low).
- 12 sub-seeded variants are generated and ranked internally (collisions with the target voice, register fit, wished direction, personality traits, "not the same as the previous candidate"). The score is never shown.
- Pitch: degrees are mapped through the current palette (root + intervals), so the phrase always speaks the user's chosen colour. The register is centred by the space magnet and compressed proportionally when it's narrow (it never loops forever).
- Wild: notes outside the palette appear **only** when the wild dice's 「允許色票外的音」 switch is on. Greenhouse settings are never changed.
- Zero gravity: legato notes may slide in from the previous pitch (real `pitchCurve`), onsets get a small deterministic drift, and with surprise a little microtonal colour. Discrete pitch correction is never applied.
- Uses: 靈感 / 接下一句 (same rhythm, starts near where the reference ended, new tail) / 回應我 (sparser, mirrored, placed in the lead's next gap or on a 「回應」 voice) / 裝飾 (petals around the longest notes an octave up, quiet) / 變奏 (keeps rhythm or contour, changes the rest) / 野生. The context uses need a selection, and the panel says so instead of pretending.
- 「留住」 keeps up to 5 candidate "cards" so a good idea isn't lost by rolling again (P1).

## Stamps (`domain/stamps.ts`)

- All **29** stamps from the brief, each designed as relative events. Contours are scale degrees (`d`) or semitones (`s`, snapped in greenhouse). The palette is the melodic map in every mode, so switching modes changes colour, not shape.
- The four relative stamps (漣漪, 花瓣, 拖尾, 殘影) grow from the selected phrase and fall back to a generic shape when nothing is selected.
- Roles decide the voice: 主角 and 結構 go on the current lead voice, 背景 on a 「背景」 voice (created on first use, default timbre 深海, or the stamp's own suggestion: 雲層/潮汐 → 月霧, 雨滴/星空 → 玻璃微光, 搖籃/織布 → 溫木), and 裝飾 on a 「裝飾」 voice (玻璃微光).
- Default placement: melodic stamps continue after the selection, background and decoration accompany it (same start), and a default spot that would run past the clip end is pulled back inside. Found by the e2e test: stacking several stamps used to push each one further right.
- Editing before accept: 早/晚/高/低, 拉長/縮短 (×2 / ×½, rests stretch too, minimum note 30 ticks), 上下翻, 倒轉, 變體 (seeded variant that keeps the first and last notes). After accept they are ordinary notes.

## Musical magnetism (`domain/magnet.ts`)

- Separate from v1.0 snapping: one switch, 「語境磁力」, turns off every new context magnet while pitch/time snapping keeps working as before.
- **Rhythm**: phrases start on a bar line if the gap allows, else a half bar, else a beat; taps snap to a beat (a bar for structural stamps).
- **Space**: lead in the middle; background below the lead's lowest note, anchored on the palette's home note (only a default); decoration above the lead's highest note. Velocity ×0.72 for background, ×0.6 for decoration, ×0.85 for answers. Decoration and background drop notes that would hit right on a busy lead's onsets.
- **Harmony (P1)**: for important notes only (long, or on a beat), a semitone / tritone / major-seventh clash with a sounding note moves one palette step to a steadier interval if one exists. Only in 「柔和搭配」; 「原樣」 and 「更多意外」 leave tension; zero gravity is never corrected. Passing tones are left alone.
- **Phrase / answer (P1)**: continue starts near where the reference ended; answer prefers the lead's own next gap and otherwise uses another voice.
- Magnets only shape the *new* candidate. Existing notes, curves, velocities and patches are only read (tested).

## Groove companion (`domain/grooves.ts`, `audio/drums.ts`)

- **12 original patterns**, each with 2 variants (基本 / 多一點), written as step strings per drum voice, with per-pattern swing (on a 16th or 8th grid), deterministic humanize and per-voice laid-back offsets (e.g. Velvet's snare +22 ticks). The names are listening references only; whether they deliver the feel needs ears.
- **21 synthesized drum voices**, no samples: sine kicks with pitch drops, filtered-noise snares with tone bodies, a 3-burst clap, 808-style ride from six square partials, choking open/closed hats, toms, congas, woodblocks, a taiko, chip-tune kick/snare/hat, and a distant knock through heavy reverb. Velocity curve = vel^1.6, so ghost notes stay ghostly.
- **One transport**: drums are scheduled by the *same* lookahead scheduler, on the same `AudioContext` clock and loop pieces as the notes. No second clock exists. Pattern phase locks to the clip's bar grid (tick 0 = pattern start), and a loop that ends mid-bar cuts the pattern at the loop end (unit-tested: every hit once per pass, uneven scheduler windows give identical hits).
- Style changes start at the next bar line (or the loop start), shown as 「下一小節換成…」; turning the groove off is immediate; tempo change / seek re-anchor the drums too; Stop fades every drum voice in 12 ms.
- 「全部／只聽鼓點／只聽旋律」 are bus gains, so they're instant and never change the work's mute state. An empty canvas can play the groove alone (「只有律動」) while you draw.
- **Metronome**: 電子 / 木魚 / 心跳 / 彈指 + 只看 (a pulse on the ruler, stronger on beat 1). It has its own volume and never reaches an export.
- Levels: the dense styles measure −23…−29 dB RMS and the deliberately sparse ones (Jazz, Floating, Minimal) −32…−37 dB, against the melody's −20 dB. The groove bus defaults to 0.55, under the melody.
- **Saved** per work as `extensions['claude.wild-composer'].groove` (preset, variant, swing, density, dynamics, volume, on, version). Opening a work never starts sound.
- **WAV**: default = music only. 「包含目前鼓點」 (P1) mixes the groove via the same `playDrum` code offline. MIDI stays melody-only (the dialog's loss notes apply), and percussion is never disguised as melody notes.
- Importing a file with another implementation's drum-like extension shows 「此檔有額外的鼓點設定…」 and keeps it verbatim.

## Music sketch (P1, `domain/sketch.ts`)

All 8 from the brief. A sketch is drawn as faint vermilion section lines with a 1–2 character label at the top, plus hatching on 「留白」 sections. It's silent and never changes `lengthTicks` or notes. A section with a demo offers 「聽一段示範」, which is a normal candidate restricted to that section (「答」/「乙」 sections go to the 「回應」 voice). The choice is saved in the project's namespaced extension.

## Private stamps (P1)

IndexedDB **v2** adds a `stamps` store (the upgrade only adds a store; tested from a real v1 database). A stamp stores an exact snapshot: tick offsets, lengths, absolute pitches (fractional kept), curves, velocities, the trailing rest up to the next beat, the palette it was made in, the timbre and its source. It never depends on the source still existing (tested: delete the source, reload, reuse). There are two ways to place one: 「原樣放入」 (exact intervals) and 「隨目前音樂」 (degrees in the current palette, with the microtonal remainder and curves kept). The library backup uses its own format `claude.wild-composer/stamp-library` v1 (it doesn't pretend to be a WMF kind), and a single stamp can be shared as an ordinary `.wild.json` melody.

## Provenance

Accepted notes carry `extensions['claude.wild-composer'].insp = { src, use?, t (template/personality), seed, v (generator version), g (group) }`. No synthetic strokes are created, so nothing pretends to be a hand-drawn line. Playback never reads provenance.

## Deliberately not done

- P2 accompaniment partner (drone / bass), adaptive rhythm and hardware, as the brief asks: P0/P1 first. **Built 2026-12-04**: see `DECISIONS-P2.md`.
- Velocity curves inside one note (WMF has no field for it).
- Percussion MIDI export.

## Guided mode (精靈), added 2026-11-30 at the user's request

**Why**: with every tool available she still didn't know where to start. The wizard asks one question at a time and is a separate entry point. Nothing in the editor was changed.

- **Order**: feel first (groove/tempo → palette → lead voice), then melody (phrase 1 = bars 1–2, phrase 2 = bar 3), then layers (floor, sparkle), then the ending (bar 4). A 4-bar loop, because it's short enough to finish in a few minutes and long enough to have a beginning, a turn and an end.
- **Three options per step** plus 換一批 (3 batches where it makes sense) and 跳過. Each card has an illustration made from the real result (groove glyph, colour ring, timbre shape, the actual phrase contour) and **plays when tapped**. Melodic options show as the usual translucent candidate and loop the whole piece with the groove, so they're heard in context. 「下一步」 commits the picked one.
- **Built from the existing parts**: grooves, palettes, timbres, `buildCandidate` (dice with `start`/`region`, stamps), `applyCandidate`. The floor is one stamp per bar on a small bass motion (home, two palette steps down, one step down, home). In the wizard, 星空 is treated as decoration (a bright voice above), not as part of the low floor. The ending replaces whatever is in bar 4 (`overlap: replace`, bar 4 only).
- **Undo-safe**: the work is snapshotted at the start of each step; 「上一步」 restores that snapshot exactly (an ordinary undoable commit). The wizard never deletes the work you came from: starting it from a work that has notes opens a new work.
- **Leaving** at any point (「離開」 / 「自己繼續改」) just closes the panel. The work is an ordinary, saved, fully editable project.
- **Layout**: a card under the canvas (the canvas stays visible, so choices connect to the notes that appear). On phones, 「下一步」 gets its own full-width row and the canvas keeps a fixed 300 px.
