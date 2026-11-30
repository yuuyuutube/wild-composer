# Core modules reusable by 02 CHORD PALETTE

None of these depend on the DOM; the audio ones need a `BaseAudioContext` only.

| Module | Exports | Notes |
|---|---|---|
| `domain/types.ts` | `Project, Note, Track, Patch, Stroke, Assistance, PPQ, EXT` | WMF v0.1 shapes. A future chord asset can reuse `Note`, `Track`, `Patch`. |
| `domain/music.ts` | `pitchToHz, ticksToSec, secToTicks, curveAt, notePitchAt, simplifyCurve` | Pure. |
| `domain/scales.ts` | `PALETTES, snapPitch, snapToScale, stepPitch, scalePitches, isInScale` | Palettes are root + intervals; CHORD PALETTE can build chords from `scalePitches`. |
| `domain/rng.ts` | `makeRng(seed)` | Deterministic everywhere. |
| `domain/compile.ts` | `compileStroke(stroke, settings) → { notes, regions }` | Gesture → notes. |
| `domain/ops.ts` | `cutNotes, sliceNote, addStroke, moveNotes, eraseAlong, transposeSel, stretchSel, mirror*, humanizeSel, variationSel…` | All pure, return new projects. |
| `domain/history.ts` | `History` | Snapshot undo/redo. |
| `audio/voice.ts` | `createGraph(ctx, master)`, `buildVoice(graph, patch, spec, dest, portable)` | Same code path for live and offline. |
| `audio/render.ts` | `renderProject(project, opts) → AudioBuffer`, `scheduleNote` | Offline export. |
| `audio/engine.ts` | `engine.play / pause / stop / position / startPreview / playNote` | One AudioContext per page. |
| `audio/patches.ts` | `TIMBRES, patchFromTimbre, recipeOf` | Rich recipe in `patch.extensions['claude.wild-composer']`. |
| `storage/wmf.ts` | `parseWild, exportWild, semanticEqual, semanticErrors` | |
| `storage/midi.ts` | `exportMidi, parseMidi, midiLosses` | |
| `storage/wav.ts` | `encodeWav, decodeWav, audioStats` | |

To reuse them, move `domain/`, `audio/` and `storage/` into a track-local `core/` folder when 02 starts. They don't import anything from `ui/`.

## Added in Phase 1.1 (all pure unless noted)

| Module | Exports | Notes |
|---|---|---|
| `domain/phrase.ts` (phrase generator) | `generatePhrase(options, context, seed)`, `generateFromReference({use, reference, …}, seed)`, `PERSONALITIES`, `DICE_USES` | Motif/rhythm/contour, bounded search (12 candidates), deterministic. Reusable by MELODY GARDEN (variation) and CHORD PALETTE (top-line suggestions). |
| `domain/stamps.ts` (stamp library) | `STAMPS`, `realizeStamp(stamp, placement)` | Relative events in degrees/semitones + role. Never touches a project. |
| `domain/privateStamps.ts` | `stampFromSelection`, `privateToDef`, `stampToProject`, `exportLibrary`, `importLibrary` | Library format `claude.wild-composer/stamp-library` v1 (not a WMF kind). |
| `domain/magnet.ts` (context assistance) | `registerFor`, `placePhrase`, `freeSpans`, `nearbyNotes`, `harmonize`, `thinAgainst`, `alignStart`, `fitRegister` | Reads existing notes, only shapes new candidates. |
| `domain/inspire.ts` (candidate builder) | `buildCandidate(project, spec, ctx)`, `applyCandidate(project, built, overlap)`, `envKey` | Spec → notes + new voice/patch; `applyCandidate` is the single atomic change committed on accept. |
| `domain/grooves.ts` (groove patterns) | `GROOVES`, `expandGroove(preset, settings)`, `hitsInRange(expansion, a, b)`, `METRONOME_SOUNDS` | Pattern data + deterministic expansion; phase locked to clip ticks. RHYTHM STAMP can reuse the hit model `{tick, voice, vel}`. |
| `domain/sketch.ts` | `SKETCHES`, `sectionTicks` | Composition guides. |
| `audio/drums.ts` (BaseAudioContext) | `playDrum(graph, voice, when, vel, dest, state)`, `playClick(...)` | Same code live and offline. |
| `audio/engine.ts` | `setGroove`, `setGrooveVolume`, `setListen`, `beat()`, `setMetronome(on, vol, sound)` | Drums share the one transport/scheduler. |
| `ui/studio.ts` (candidate controller) | `rollDice`, `startStamp`, `reroll`, `adjustCandidate`, `moveCandidateTo`, `nudgeCandidate`, `auditionCandidate`, `acceptCandidate`, `cancelCandidate`, `keepCard`, `restoreCard`, `sketchDemo` | UI layer; depends on the pure modules above. |

## Added for 02 CHORD PALETTE (2026-11-30)

The core was **not moved**: 02 is a separate Vite project (`../02-chord-palette`) that imports this `src/` through the alias `@core` (with `resolve.dedupe: ['preact', 'ajv']`). That keeps 01's paths, build and tests unchanged. Moving it into a track-level `core/` folder is still possible later; nothing in `harmony/` imports `ui/`.

| Module | Exports | Notes |
|---|---|---|
| `harmony/swatches.ts` | `SWATCHES` (28), `FAMILY_NAMES`, `homeIntervals`, `pcsOf` | Interval templates; values ≥ 12 keep their octave. |
| `harmony/voicing.ts` | `voice(intervals, root, {spread, thickness, bass, center, prev})`, `movement`, `commonTones` | Each control changes one thing. Fractional roots keep their offset. |
| `harmony/performance.ts` | `PERFORMANCES` (7), `perform(upper, bass, dur, perf, seed)` | Real onsets/lengths/velocities, seeded, always inside the region. |
| `harmony/context.ts` | `suggest(input)`, `drawOne`, `bestRoot`, `profile`, `TENSION` | Context assistance: melody profile (weighted, curve-sampled) × every swatch × root, voiced with voice leading, several separate scores, per-category objective, seeded pick among the best. Pure and fast (< 10 ms). |
| `harmony/mixer.ts` | `mixOptions(a, b)`, `addVoice`, `removeVoice`, `moveVoice`, `toTemplate` | Mixing gives real pitch sets; never invents a common tone. |
| `harmony/sketches.ts` | `SKETCHES` (8), `buildSketch(def, ctx)` | Directions, solved by the context engine (not fixed progressions). |
| `harmony/model.ts` | `HarmonyRegion`, `ensureHarmony`, `harmonyOf`, `makeRegion`, `placeRegion`, `putRegion`, `moveRegion`, `resizeRegion`, `duplicateRegion`, `splitRegion`, `removeRegion`, `reconcile`, `renderRegion` | Regions live in `extensions['claude.wild-composer'].harmony`; notes stay authoritative; editing a region replaces only its notes. Phase 1.2 can read the same data. |

Small changes to existing files (all additive; 01 regression green):

- `audio/patches.ts`: `HARMONY_TIMBRES` (氈毯琴, 絲絨, 圓木低音, 紙燈籠) — a separate list, so 01's timbre picker is unchanged; `timbreById` resolves both lists, so a 02 work opens in 01 with its rich sound.
- `ui/artGlyphs.tsx`: `GrooveGlyph` moved here from `groovePanel.tsx` (re-exported there) so 02 can draw grooves without importing 01's studio singleton.
- `scripts/e2e-1.1.mjs`, `scripts/e2e-wizard.mjs`: honour `OUT=` like `e2e.mjs`, so regression runs don't overwrite the committed baseline.
