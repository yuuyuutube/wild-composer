/**
 * The shared collage reference (spec §17.1), built exactly: 4/4, 100 BPM, 960 PPQ,
 * 15360 ticks each, separate melody / harmony / bass tracks. These are test material,
 * not the user's own works, and are labelled as such everywhere.
 */
import type { Note, Project, Track } from '@core/domain/types';
import { patchFromTimbre, timbreById } from '@core/audio/patches';

export const REF_BPM = 100;
export const REF_LEN = 15360;

type Bar = [number, number, number];
const MELODY: Record<'A' | 'A1' | 'A2', Bar[]> = {
  A: [[64, 67, 64], [64, 60, 57], [60, 57, 65], [62, 59, 55]],
  A1: [[64, 67, 64], [64, 60, 57], [60, 57, 65], [62, 67, 71]],
  A2: [[64, 67, 64], [64, 60, 57], [60, 56, 65], [62, 59, 55]],
};
const CMAJ7 = [55, 59, 64];
const AM7 = [55, 60, 64];
const FMAJ7 = [53, 57, 60, 64];
const FM6 = [53, 56, 60, 62];
const G7 = [53, 55, 59, 62];
const CHORDS: Record<'A' | 'A1' | 'A2', number[][]> = {
  A: [CMAJ7, AM7, FMAJ7, G7],
  A1: [CMAJ7, AM7, FMAJ7, G7],
  A2: [CMAJ7, AM7, FM6, G7],
};
const BASS = [36, 45, 41, 43];

export const REF_TIMBRES = { melody: 'amber', harmony: 'felt', bass: 'roundbass' };
export const REF_VELOCITY = { melody: 0.65, harmony: 0.42, bass: 0.5 };
export const REF_GAIN = { melody: 0.8, harmony: 0.42, bass: 0.45 };

export const REF_NAMES: Record<'A' | 'A1' | 'A2', string> = { A: '共同素材 A', A1: '共同素材 A′', A2: '共同素材 A″' };

export function referenceProject(which: 'A' | 'A1' | 'A2'): Project {
  const patches = (['melody', 'harmony', 'bass'] as const).map((r) => patchFromTimbre(timbreById(REF_TIMBRES[r])!, `ref-${r}`));
  const tracks: Track[] = [
    { id: 'melody', name: '主旋律', patchId: 'ref-melody', gain: REF_GAIN.melody },
    { id: 'harmony', name: '和聲', patchId: 'ref-harmony', gain: REF_GAIN.harmony },
    { id: 'bass', name: '低音', patchId: 'ref-bass', gain: REF_GAIN.bass },
  ];
  const notes: Note[] = [];
  MELODY[which].forEach((bar, b) => {
    const t = b * 3840;
    notes.push({ id: `m${b}a`, trackId: 'melody', startTick: t, durationTicks: 960, pitch: bar[0], velocity: REF_VELOCITY.melody });
    notes.push({ id: `m${b}b`, trackId: 'melody', startTick: t + 960, durationTicks: 960, pitch: bar[1], velocity: REF_VELOCITY.melody });
    notes.push({ id: `m${b}c`, trackId: 'melody', startTick: t + 1920, durationTicks: 1920, pitch: bar[2], velocity: REF_VELOCITY.melody });
  });
  CHORDS[which].forEach((chord, b) => {
    chord.forEach((p, i) => notes.push({ id: `h${b}${i}`, trackId: 'harmony', startTick: b * 3840, durationTicks: 3840, pitch: p, velocity: REF_VELOCITY.harmony }));
    notes.push({ id: `b${b}`, trackId: 'bass', startTick: b * 3840, durationTicks: 3840, pitch: BASS[b], velocity: REF_VELOCITY.bass });
  });
  return {
    format: 'wild-music', version: '0.1.0', kind: 'melody',
    id: `collage-reference-${which}`, title: REF_NAMES[which], ppq: 960, tempoBpm: REF_BPM, meter: [4, 4], lengthTicks: REF_LEN,
    tracks, patches, notes,
    assistance: { mode: 'greenhouse', pitchSnap: 'scale', timeSnapTicks: 240, rootPitchClass: 0, scaleIntervals: [0, 2, 4, 5, 7, 9, 11] },
    extensions: { 'claude.wild-composer': { reference: 'collage-reference v1 (04 spec §17.1)' } },
  };
}
