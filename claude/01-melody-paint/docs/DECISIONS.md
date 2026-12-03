# DECISIONS · Claude track · 01 MELODY PAINT

Contract version used: WMF v0.1.0 (`wmf-melody-v0.1.schema.json`, unchanged). Date: 2026-11-28.

## Stack

| Choice | Why |
|---|---|
| Vite 7 + TypeScript 5.9 + Preact 11 | Static, no backend, relative `base: './'` so `dist/` works under any sub-path. Preact keeps the panels declarative at ~10 KB; the canvas itself is imperative 2D. |
| Native Web Audio, own scheduler (no Tone.js) | Full control of the pitch-curve automation and of the exact WMF portable envelope; one shared voice builder for live and `OfflineAudioContext` export. Scheduling: 25 ms timer, 0.12 s lookahead on `AudioContext.currentTime` (1.4 s while the tab is hidden). |
| Ajv (draft 2020-12) + hand-written semantic checks | The shared schema is the source of truth; semantics the schema can't express (references, curve rules, ranges, partial sums, limits) are checked separately with Chinese messages. |
| No Tonal | The scale needs here are 40 lines (`domain/scales.ts`). |

## Data model

- **The internal project *is* a WMF asset.** No parallel internal format, so there is nothing to lose in round trips. Unknown extensions stay on the objects they came with. Editor-only state goes into namespaced extensions (`claude.wild-composer`): track mute/solo, stroke brush params + seed + `brushVersion`, note `soft` (watercolour envelope), patch rich recipe.
- **Notes are authoritative.** Strokes are compiled once when they're drawn; nothing is ever recompiled on load, mode change or resize. Raw strokes are only drawn if at least one note still points to them, so the picture never shows a line whose sound has been fully replaced or erased.
- **Local project key ≠ asset id.** IndexedDB records are keyed by a local key, so importing a file whose id matches a local work never overwrites it, and imported ids are never rewritten.
- **History** = immutable snapshots (structural sharing), 300 steps. Undo/redo never re-samples random brushes.

## Melody compiler (`domain/compile.ts`)

- Strokes are stored normalised (x 0–1 over start/endTick, y over the creation-time pitch window), exactly as WMF describes; compilation reads the stroke back from that record, so the stored stroke and the notes always agree.
- Rasterised on a **fixed 10-tick grid**, not pixels or pointer events. Slow vs fast drawing of the same path and different DPR/canvas sizes give identical notes (tested).
- **Last pass wins** when drawing back over a time; the input order of points is preserved in the file.
- Light dejitter: median-of-3 (removes single-sample noise, keeps corners) + optional box blur from the brush's 流動 slider.
- Snapping with **hysteresis** (must pass the midpoint by 0.22 semitone) and a fixed **downward tie-break**, so a line on a boundary never flickers.
- Pencil: segments per time-grid cell (≥ 34 % coverage), merges equal neighbours, so a horizontal line is one long note. Without a time grid it splits on pitch change and keeps off-grid starts.
- Ink: one continuous note per stroke. Zero gravity → full curve simplified with RDP (0.035 semitone tolerance). Greenhouse/wild → "stepped glide": holds each allowed pitch and slides between them.
- Spray / stardust: seeded (mulberry32), stratified along the stroke so the outline survives, capped (256 / 64 grains), duplicate grains dropped.
- Local overwrite (default): cuts only the drawn time range on the affected track(s), keeping both outside parts with interpolated curve boundary points. 「疊加」 switch layers instead. Fragments under 15 ticks are dropped (avoids clicks).

## Default start state

4 bars, 4/4, 96 BPM, about 2⅓ octaves visible (48–76), greenhouse, C major pentatonic (「空地」), 1/16 grid, timbre 「琥珀琴」 (a soft electric-piano that sustains, so long horizontal lines are audibly long), loop on. These follow the brief's suggestion. I chose an EP-like default instead of a pluck because with a pluck a horizontal line would sound the same as a short note.

## Sound

- **Voice graph**: oscillators / PeriodicWave / FM pairs / filtered noise → optional keytracked filter with envelope → optional tanh drive → linear ADSR → kill-gain → bus. Every oscillator and filter `detune` is driven by **one ConstantSource in cents** with linear ramps. That gives exactly WMF's linear-in-semitones curve interpolation, evaluated on the audio clock and identical offline.
- **Portable mode** follows the WMF reference semantics literally: sine partials, phase 0, linear ADSR, note-off ramps from the current value, partials above Nyquist skipped, `velocity × track.gain × portable.gain × master`. Minimum attack 2 ms / release 4 ms to avoid clicks (recorded in `audio/schedule.ts`).
- **11 house timbres**, each a different synthesis idea rather than one oscillator with different cutoffs: FM electric piano, marimba-like inharmonic pluck + noise click, inharmonic bell, detuned saw pad, breathy tuned noise, flute (breath + scoop + vibrato), an imaginary wobbly reed (odd harmonics, bandpass formant, wide slow vibrato, scoop), inharmonic metal with FM and drive, resonant square with pitch drop, tuned narrow-band noise "paper", and a heavy low voice. Each one also has a portable approximation.
- **Loudness calibration**: rendered the shared reference lead through every timbre offline and matched RMS to −20 dBFS (±1 dB). Two deliberate exceptions: 月霧 (slow pad, −23 dB on short notes) and 紙上顆粒 (percussive, −22 dB). Portable versions are matched to −22 dB. Numbers are in `evaluation/report.json`.
- **Safety**: conservative master (0.7 live / 0.8 export), a DynamicsCompressor at −8 dBFS as a limiter, high-register attenuation (−6 dB per 2 octaves above C6) in the rich engine, 48-voice cap with 15 ms steal ramps, sound only after a user gesture, and WAV export scaled down if anything still exceeds 0.98 (never triggered in the evaluation renders). Digital peak levels say nothing about how loud headphones actually are.
- **Reverb** ("space"): one convolver with a deterministic seeded impulse, so live and offline match. Bypassed in portable mode.

## Transport

- **Editing while playing**: the scheduler re-reads the snapshot every tick and only commits ~0.12 s ahead, so edits are heard within about 0.1 s. A sounding note that was deleted or changed fades out in 15 ms. Tempo, loop or length changes re-anchor the clock at the current position.
- Notes crossing the loop end are held only until the loop point; their release tail continues naturally.
- When the AudioContext is suspended or interrupted (e.g. iOS backgrounding), playback pauses and a 「啟用聲音」 banner appears.
- Space toggles play. After a mouse/touch press, focus usually sits on a button, so Space on a button still means play in pointer mode; keyboard (Tab) users keep normal button activation.

## UI / art direction

"Paper, ink, printmaking pigments": warm grey page, an off-white paper canvas, ink-black controls, one Riso-like pigment per voice (vermilion, ultramarine, ochre, viridian, magenta…). Notes are drawn as pigment pills with a darker "attack" dot; glides are thick ribbons; velocity sets opacity. Raw strokes appear as faint graphite. Snap rows are faint dotted threads, so they guide without saying "wrong". The canvas is the largest element. All controls are custom-built (no native select, range, checkbox or confirm). Icons are one hand-drawn SVG set with no emoji. Every important control has visible Chinese text: rail labels, chips, toolbar captions. There's no decorative copy; the only hint is 「由左往右畫，聽聽你的線條。」, shown while the canvas is empty.

Phone portrait: canvas first (58 vh), tools as a horizontally scrolling row, panels become bottom sheets, and the page scrolls normally outside the canvas. Two fingers on the canvas pan horizontally when zoomed.

## What I deliberately left out

- P2: pressure-to-velocity is implemented for pens, but there's no per-note velocity curve (WMF has no field for it). Not done: kaleidoscope / vine / wild brushes, reversible timbre tweaking, MIDI pitch-bend export, optional background drone (P1), hardware.
- 「萬花筒筆」 was dropped in favour of the selection transforms (上下翻／倒轉), which cover the same musical idea and are editable.
- **Update 2026-12-04:** the P2 items above (萬花筒／藤蔓／野生, reversible tone tweak, pitch-bend MIDI, drone, hardware keyboard) were built later. See `DECISIONS-P2.md`.

## Interfaces for CHORD PALETTE (02)

See `CORE-INTERFACES.md`.
