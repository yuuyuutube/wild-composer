/** Which material a sound is drawn in: its own choice first, then the library's, then its family's. */
import type { Instrument } from '@kit/instrument';
import type { Skin } from '../model/types';
import { FAMILIES } from './families';
export const SKIN_EXT = 'claude.sound-sculpture.skin';
export const SKINS: Skin[] = ['glass', 'velvet', 'wood', 'metal', 'ceramic', 'paper', 'rubber', 'liquid', 'mist', 'sand', 'tape', 'wire', 'machine', 'creature', 'cosmic'];
const OWN: Record<string, Skin> = { 'snd-bright-piano': 'ceramic', 'snd-fm-ep': 'glass', 'snd-pipe': 'metal', 'snd-upright': 'wood', 'snd-sub': 'liquid', 'snd-vibes': 'metal', 'snd-bells': 'metal', 'snd-woodblock': 'wood', 'snd-whistle': 'glass', 'snd-warm-pad': 'velvet', 'snd-harp': 'wire', 'snd-pluck': 'paper' };
export function skinOf(i: Pick<Instrument, 'id' | 'family'> & { extensions?: Record<string, unknown> }): Skin { const own = i.extensions?.[SKIN_EXT]; return SKINS.includes(own as Skin) ? (own as Skin) : OWN[i.id] ?? FAMILIES.find((f) => f.id === i.family)?.skin ?? 'wire'; }
/** Keeps the look of the parent when a sound gets a new id. */
export const withSkin = (i: Instrument, s: Skin): Instrument => ({ ...i, extensions: { ...i.extensions, [SKIN_EXT]: s } });
