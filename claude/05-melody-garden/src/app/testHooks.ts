/** Helpers for the automated checks (scripts/e2e.mjs, scripts/listening-pack.mjs). Pure functions plus the store. */
import { parseWild, semanticErrors, exportWild, semanticEqual } from '@core/storage/wmf';
import { parseWrf, validateWrf } from '@core/storage/wrf';
import { parseMidi } from '@core/storage/midi';
import { renderProject, bufferChannels, safetyScale } from '@core/audio/render';
import { encodeWav } from '@core/storage/wav';
import { garden } from './store';
import * as mel from '../engine/mel';
import { vary } from '../engine/evolve';
import { extend } from '../engine/grow';
import { crossbreed } from '../engine/cross';
import { SEEDS, seedMel } from '../engine/seeds';
import { PRESETS, presetEnv } from '../engine/envs';
import { compose } from '../engine/compose';
import { growPlant } from '../engine/plant';
import { parseGarden, serializeGarden, revisionProject, journeyProject, importFromProject } from '../engine/io';
import { rhythmOfMel, seedFromWrf, envFromWrf } from '../engine/rhythmSeed';
import { validateConstraints } from '../engine/locks';
import { makeSpace } from '../engine/space';
import * as gym from '../engine/gym';
import * as journey from '../engine/journey';
import { STAMPS } from '@core/domain/stamps';

(window as unknown as Record<string, unknown>).__gardenTest = {
  garden, parseWild, semanticErrors, exportWild, semanticEqual, parseWrf, validateWrf, parseMidi, renderProject, bufferChannels, safetyScale, encodeWav,
  mel, vary, extend, crossbreed, SEEDS, seedMel, PRESETS, presetEnv, compose, growPlant, parseGarden, serializeGarden, revisionProject, journeyProject, importFromProject,
  rhythmOfMel, seedFromWrf, envFromWrf, validateConstraints, makeSpace, gym, journey, STAMPS,
};
