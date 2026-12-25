/** The sound library of 06. Pure data: 07 and 08 import `soundById` from here, so nothing in this folder may touch the DOM or start audio. */
import { makeFx, type Instrument } from '@kit/instrument';
import type { Specimen } from '../model/types';
import { AIR } from './air';
import { specimen, type Shelf } from './build';
import { SOUND_IDS } from './ids';
import { KEYS } from './keys';
import { MATERIAL } from './material';
import { STRINGS } from './strings';
import { STRUCK } from './struck';

const SHELF: Shelf = { ...KEYS, ...STRINGS, ...AIR, ...STRUCK, ...MATERIAL };
/** Same order as SOUND_IDS. Treat them as read-only: copy before changing. */
export const SPECIMENS: Specimen[] = SOUND_IDS.map(([id]) => { const d = SHELF[id]; if (!d) throw new Error(`no sound written for ${id}`); return specimen(id, d, makeFx); });
const byId = new Map(SPECIMENS.map((s) => [s.id, s]));
export const specimenById = (id: string): Specimen | null => byId.get(id) ?? null;
export const soundById = (id: string): Instrument | null => byId.get(id)?.inst ?? null;

export { FAMILIES } from './families';
export { ENVELOPES, type EnvPreset } from './envelopes';
export { DEMOS, demoNotes, type Demo, type Phrase } from './demos';
export { SOUND_IDS, type SoundId } from './ids';
export { SKINS, skinOf, withSkin } from './skins';
