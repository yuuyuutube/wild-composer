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
