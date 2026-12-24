import type { SceneId } from '../music/types';
import type { DrawScene } from './stage';
import { drawBistro } from './bistro';
import { drawFest } from './fest';
import { drawIsekai } from './isekai';
export const PLACES: Record<SceneId, DrawScene> = { bistro: drawBistro, fest: drawFest, isekai: drawIsekai };
