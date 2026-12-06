# RESEARCH LOG · Claude track

## 2026-11-28 — v0.1 (first playable)

**Built**: P0 complete plus most of P1 (see TEST-REPORT).

**Things learned while building (engineering, not listening):**

- Mouse `PointerEvent.pressure` is 0.5. My first velocity formula mapped that to 62 % of the 力道 slider, so every mouse-drawn note was quieter than intended. Found by measuring live output; fixed so mouse/touch = exactly 力道 and a pen varies ±38 % around it.
- The first loudness pass spread 26 dB between timbres (paper −40 dB, deep −13 dB on the same phrase). Calibrated by RMS on offline renders. Pads with slow attacks measure quieter on short notes; I left 月霧 3 dB lower rather than overcompensating.
- Two portable patches broke the WMF amplitude rule (partial sums 1.08 / 1.09) and one hit 1.0000000000000002 from float addition. A test over all house patches now guards this.
- A stroke's overwrite region was 10 ticks too long (sample-count vs last-tick confusion), and the grid snapping then rounded it up a whole cell. The overwrite test caught it.
- The eraser only sampled along time, so a fast vertical swipe barely erased. It now samples both axes and uses the eraser's on-screen width in ticks.
- A fully replaced stroke's graphite line stayed visible: the picture contradicted the sound. Strokes are now shown only while they still own notes.
- Focus left on the Stop button made Space press Stop again, not Play. Pointer-mode Space now means play.

**Hypotheses for the first listening session (unverified):**

- 琥珀琴 as the default: is a sustaining EP a better first sound than a pluck for "horizontal line = long note"?
- Do stepped glides (ink in greenhouse) feel like singing, or like a broken portamento? The glide time is the 流動 slider.
- Is overwrite-by-default right for spray/stardust, or should texture brushes layer by default?
- Is 4 bars at 96 BPM enough room for a first idea, or does it feel cramped?

**Next iteration candidates** (after the user has listened):

1. A per-voice tone control (bright ↔ dark, short ↔ long tail) with patch copy-on-write.
2. An optional background drone / root reference (P1), clearly marked as practice-only.
3. Velocity shaping along a stroke (needs either note splitting or a WMF expression field, which would be a contract proposal, not a private change).
4. Real-device pass on iPad + Pencil and iPhone Safari.

## 2026-11-29 — Phase 1.1 (creative inspiration)

**User feedback that started it**: greenhouse is safe, but scribbling has no direction; wants dice/cards, template strokes to stack, and drums/metronome.

**My working hypothesis**: what's missing is a *next move* she can hear and then refuse or keep. So one candidate at a time (dice / stamp / sketch demo), always previewed, always editable, never auto-filling the canvas. A groove gives her time and body, and the magnets make stacked material sit together without changing what she already has.

**Found while building (engineering, not listening):**

- Startup race: a work action before the last work finished loading was overwritten by it. All project actions now await startup.
- A background stamp (地平線) landed below the visible register, so the candidate was invisible. The view now widens to show candidates.
- The candidate bar covered the low part of the canvas, exactly where backgrounds go. It now sits under the canvas.
- Stacking stamps: accepted notes stay selected, and background stamps defaulted to *after* the selection, so each next stamp moved right until it fell off the clip. Background and decoration now accompany the selection, and a late default spot is pulled back inside.
- First drum mix spread 21 dB (Midnight Jazz −42 dB vs Cinematic −21 dB). Rebalanced: dense styles −23…−29, sparse −32…−37, all under the melody.
- Stop left a loud taiko's reverb tail ringing (0.027 after 120 ms). Stop now ducks the reverb return, and previews and Play restore it.

**Hypotheses for the next listening session (unverified):**

- Do the 12 groove names match what she hears? Velvet Groove as the Neo Soul direction is the most important one to check.
- Is one candidate at a time (plus 「留住」 cards) better than seeing three cards at once?
- Does 「柔和搭配」 harmony help, or does it make stacks too polite? Compare with 「更多意外」.
- Do background stamps on a 深海 voice sound too heavy under a bright lead? Maybe 月霧 should be the default.

## 2026-12-06 — 03 RHYTHM STAMP P0 (play is creation)

**The ask**: not more drum presets, but making rhythm by hand: play a 4×4 pad over your own 01/02/04 music, loop-record and overdub, stamp, sculpt, grow section versions, then take the groove back to finish a song.

**Working hypothesis**: the pad is an instrument, not a step grid. So the pad and the canvas are separate (sound vs time), raw hit times are always kept, and every change (tidy timing, swing, stamps, family versions) is a candidate you hear A/B on the next bar and accept or refuse. The Wizard edits the same work as the studio, so leaving it never loses anything.

**Contract**: there was no shared rhythm format, so WRF v0.1 is new; its validator lives in the core so all four tools read one implementation. 01/02/04 carry a custom rhythm inside the existing WMF extension, so WMF v0.1 is untouched.

**Found while testing (engineering, not listening):**

- Muting or soloing a voice left its reverb: the core drum voices send straight to the shared room. 03 now gives each voice its own reverb send.
- The same export twice gave different files: the core noise offsets followed a page-wide hit counter. 03's WAV render now counts per render and per sound (opt-in; 01/02/04 unchanged).
- Importing a WRF with another tempo silently kept the work's tempo. It now asks.
- The peak version measured slightly quieter than the original (dynamics were pulled toward 0.8). The strong-beat kick/snare/clap now dig in.

**Hypotheses for the next listening session (unverified):**

- Does playing the pads feel like playing, or like filling in a form? Is the default velocity (medium, no pressure) right?
- Are the 36 stamps named by function (心跳, 步伐, 對話, 句點…) easier to choose than genre names?
- Do the quiet / peak / fill / ending versions sound like the same drummer in different moments, or like different songs?
- In the same-music-different-drums set, does the music change character with the drums?
