/** Read-only helpers for the automated checks (scripts/e2e.mjs, scripts/listening-pack.mjs). Nothing here changes a song. */
import { parseWild, semanticErrors, exportWild } from '@core/storage/wmf';
import { withReturnInfo } from '@core/storage/collageReturn';
import { parseMidi } from '@core/storage/midi';
import { materialize, windowPlan } from '../model/materialize';
import { layout, songLength, validateSong, coverage } from '../model/song';
import { readBackup, exportWmf, exportCollageMidi } from '../model/io';
import { LAYOUTS } from '../model/templates';
import { planSeconds, renderPlan } from '../audio/player';
import { fromMarks, fromSong, writeBlueprint } from '../model/blueprint';

(window as unknown as Record<string, unknown>).__collageTest = {
  parseWild, semanticErrors, parseMidi, materialize, windowPlan, layout, songLength, validateSong, coverage, readBackup, exportWmf, exportCollageMidi, LAYOUTS, planSeconds, renderPlan, exportWild, withReturnInfo, fromMarks, fromSong, writeBlueprint,
};
