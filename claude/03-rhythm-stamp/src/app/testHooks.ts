/** Read-only helpers for the automated checks (scripts/e2e.mjs, scripts/listening-pack.mjs). Nothing here changes a work (player / engine are exposed only to read timing and levels). */
import { parseWrf, validateWrf, sameWrf, serializeWrf } from '../contracts/wrf';
import { toWrf, workFromWrf, patternOf } from '../model/pattern';
import { readDrumMidi, writeDrumMidi } from '../model/midi';
import { renderRhythm, renderStems, bufferToWav, wavSeconds } from '../audio/render';
import { onsetsOf, keepsTiming, RF_EXT } from '../model/melody';
import { chainPattern } from '../model/chain';
import { analyzeTaps } from '../model/latency';
import { drumSource, makePlan } from '../audio/plan';
import { allStamps } from '../model/stamps';
import { workFromGroove } from '../model/library';
import { quietVersion, peakVersion, fillVersion, endingVersion } from '../model/family';
import { quantize, applySwing, thin, thicken } from '../model/sculpt';
import { readBackup, makeBackup, accompanimentFrom } from '../model/io';
import { parseWild, semanticEqual } from '@core/storage/wmf';
import { player } from '../audio/player';
import { engine } from '@core/audio/engine';
import { PAD_ROLES, PAD_CODES } from '../model/kits';

(window as unknown as Record<string, unknown>).__rhythmTest = {
  parseWrf, validateWrf, sameWrf, serializeWrf, toWrf, workFromWrf, patternOf, readDrumMidi, writeDrumMidi, renderRhythm, renderStems, onsetsOf, keepsTiming, RF_EXT, chainPattern, analyzeTaps, bufferToWav, wavSeconds,
  drumSource, makePlan, allStamps, workFromGroove, quietVersion, peakVersion, fillVersion, endingVersion, quantize, applySwing, thin, thicken,
  readBackup, makeBackup, accompanimentFrom, parseWild, semanticEqual, player, engine, PAD_ROLES, PAD_CODES,
};
