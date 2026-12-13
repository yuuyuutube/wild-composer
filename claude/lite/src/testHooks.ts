/** Hooks for the automated checks (Playwright): pure functions and the player, no private data. */
import { player } from './audio/player';
import { renderInfo, renderScore, stats } from './audio/render';
import { cardRequest, previewScore, songRequest } from './audio/previews';
import { GENRES, PUBLIC_ORDER, materials } from './music/genres';
import { STEPS } from './music/types';
import { choose, createWork, ensureDeck, makeCandidate, quickWork, refreshScore } from './store/work';
import { listWorks, readLiteBackup, makeLiteBackup, saveWork, DB_NAME } from './store/db';
import { collageBackup, harmonyWmf, melodyWmf, rhythmWrf } from './io/exchange';
import { coverPng, coverSvg, exportFile, wavOf } from './io/files';
import { encodeWav } from '@core/storage/wav';
import { current } from './ui/state';
import { drawScene } from './art/scenes';

(window as unknown as { __lite: unknown }).__lite = {
  player, renderScore, renderInfo, stats, cardRequest, previewScore, songRequest, GENRES, PUBLIC_ORDER, STEPS, materials,
  choose, createWork, ensureDeck, makeCandidate, quickWork, refreshScore, listWorks, readLiteBackup, makeLiteBackup, saveWork, DB_NAME,
  current: () => current.get(), drawScene, collageBackup, harmonyWmf, melodyWmf, rhythmWrf, coverPng, coverSvg, exportFile, encodeWav, wavOf, build: typeof __BUILD__ !== 'undefined' ? __BUILD__ : null,
};
