/** Read-only helpers for the automated checks. Nothing here changes a work. */
import { parseWild, semanticEqual, exportWild } from '@core/storage/wmf';
import { parseWrf, sameWrf, serializeWrf } from '@core/storage/wrf';
import { engine } from '@core/audio/engine';
import { audioStats, decodeWav } from '@core/storage/wav';
import { parseMidi } from '@core/storage/midi';
import { harmonyOf } from '@core/harmony/model';
import { store } from './store';
import * as io from './io';
import * as db from './db';
import * as garden from '../music/garden';
import * as exchange from '../music/exchange';
import * as locks from '../music/locks';
import { evolve } from '../music/evolve';
import { grow, journeyParts } from '../music/grow';
import { cross } from '../music/cross';
import { SEEDS, seedPhrase } from '../music/seeds';
import * as worlds from '../music/worlds';
import * as gym from '../music/gym';
import { printed } from '../music/print';
import { ui } from '../ui/ui';

(window as unknown as Record<string, unknown>).__garden = { store, ui, io, db, garden, exchange, locks, evolve, grow, journeyParts, cross, gym, SEEDS, seedPhrase, worlds, printed, engine, parseWild, exportWild, semanticEqual, parseWrf, sameWrf, serializeWrf, audioStats, decodeWav, parseMidi, harmonyOf };
