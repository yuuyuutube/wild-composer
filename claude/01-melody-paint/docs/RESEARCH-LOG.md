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
