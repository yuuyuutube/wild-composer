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
