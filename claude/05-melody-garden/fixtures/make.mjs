// Writes the shared §18.1 reference seed. Run once: node fixtures/make.mjs
import { writeFileSync } from 'node:fs';
const N = [[240, 480, 60, .72], [960, 720, 64, .82], [1980, 360, 67, .65], [2460, 600, 65, .74], [3840, 720, 64, .78], [4800, 480, 62, .68], [5520, 960, 60, .8]];
const doc = {
  format: 'wild-music', version: '0.1.0', kind: 'melody', id: 'garden-seed-reference', title: 'Garden seed reference', ppq: 960, tempoBpm: 100, meter: [4, 4], lengthTicks: 7680,
  tracks: [{ id: 'garden-lead', name: 'Garden lead', patchId: 'garden-reference-patch', gain: 0.8 }],
  patches: [{ id: 'garden-reference-patch', name: 'Garden reference', portable: { partials: [{ ratio: 1, amplitude: 0.7 }, { ratio: 2, amplitude: 0.2 }], attackSec: 0.02, decaySec: 0.1, sustain: 0.7, releaseSec: 0.15, gain: 0.65 } }],
  notes: N.map(([s, d, p, v], i) => ({ id: `g${i + 1}`, trackId: 'garden-lead', startTick: s, durationTicks: d, pitch: p, velocity: v })),
  strokes: [],
  assistance: { mode: 'greenhouse', pitchSnap: 'off', timeSnapTicks: 0, rootPitchClass: 0, scaleIntervals: [0, 2, 4, 5, 7, 9, 11] },
  extensions: { 'org.example.garden-fixture': { note: 'unknown extension: keep verbatim', keep: [1, 2, { deep: true }] } },
};
writeFileSync(new URL('./garden-seed-reference.wild.json', import.meta.url), JSON.stringify(doc, null, 2) + '\n');
