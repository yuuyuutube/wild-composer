/**
 * What a card can be taken away as. The WAV is what the card plays; the exchange file carries the same notes:
 * accompaniments and melodies as WMF (01, 02, 05), rhythms as WRF (03), arrangements and endings as a whole 04 project.
 */
import { exportWild } from '@core/storage/wmf';
import { WRF_EXT, serializeWrf } from '@core/storage/wrf';
import { makeBackup } from '@song/model/io';
import type { Song } from '@song/model/types';
import { SCENE_NAMES, matOf } from '../music/lib';
import { drumsToWrf, sectionProject } from '../music/song';
import { BAR } from '../music/theory';
import type { LaneId, SceneId, SectionMusic, Step } from '../music/types';
import { metaOf, songOf } from '../state/piece';
import { STEP_NAMES, soundOf, wholeOf, type Sound } from './fixed';
import { barsIn } from './measure';

export const EXCHANGE: Record<Step, { label: string; say: string }> = {
  comp: { label: 'WMF', say: 'WMF 和聲檔' }, rhythm: { label: 'WRF', say: 'WRF 節奏檔' }, melody: { label: 'WMF', say: 'WMF 旋律檔' }, second: { label: 'WMF', say: 'WMF 旋律檔' },
  form: { label: '04', say: '04 專案，完整三十二小節' }, ending: { label: '04', say: '04 專案，完整三十二小節' },
};
const titleOf = (scene: SceneId, step: Step, id: string) => `${SCENE_NAMES[scene]}・${STEP_NAMES[step]}・${matOf(scene, step, id).name}`;
export const baseName = (scene: SceneId, step: Step, id: string) => `${titleOf(scene, step, id)}（${id}）`;
const pieceOf = (s: Sound, id: string, title: string) => ({ id: `lab-${id}`, title, scene: s.scene, bpm: s.bpm, key: s.key });
/** The song object the player and the WAV both read. */
export const labSong = (s: Sound, step: Step, id: string): Song => songOf(pieceOf(s, id, titleOf(s.scene, step, id)), s.music);

/** Several sections as one stretch of music, so an eight-bar accompaniment is one eight-bar file. */
export function joined(ss: SectionMusic[]): SectionMusic {
  let at = 0; const out: SectionMusic = { name: ss[0].name, chords: [], parts: [], drums: [], gain: 1 };
  for (const s of ss) {
    out.chords.push(...s.chords.map((c) => ({ ...c, start: c.start + at })));
    out.drums.push(...s.drums.map((h) => ({ ...h, t: h.t + at })));
    for (const p of s.parts) { const ns = p.notes.map((n) => ({ ...n, t: n.t + at })), l = out.parts.find((x) => x.lane === p.lane); if (l) l.notes.push(...ns); else out.parts.push({ ...p, notes: ns }); }
    at += barsIn(s) * BAR;
  }
  return out;
}

export interface TextFile { name: string; mime: string; text: string }
export function exchangeOf(scene: SceneId, step: Step, id: string): TextFile {
  const title = titleOf(scene, step, id), base = baseName(scene, step, id), mime = 'application/json';
  if (step === 'form' || step === 'ending') return { name: `${base}.collage.json`, mime, text: makeBackup(labSong(wholeOf(scene, step, id), step, id)) };
  const s = soundOf(scene, step, id), p = pieceOf(s, id, title), meta = metaOf(p, s.music);
  if (step === 'rhythm') return { name: `${base}${WRF_EXT}`, mime, text: serializeWrf(drumsToWrf(s.music[0].drums, 4, s.bpm, p.id, title)) };
  // a second melody is its own four bars; the bar of the first one before it was only there to lead in
  const m = step === 'comp' ? joined(s.music) : s.music[s.music.length - 1], tune: LaneId[] = ['lead', 'second'];
  const wmf = sectionProject(m, meta, { bars: barsIn(m), id: p.id, title, lanes: step === 'comp' ? undefined : tune });
  return { name: `${base}.wild.json`, mime, text: exportWild(wmf) };
}

export function save(name: string, data: Blob): void {
  const a = document.createElement('a'), url = URL.createObjectURL(data);
  a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 20_000);
}
