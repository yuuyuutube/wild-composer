/** Read-only handles for the automated checks, only with ?test in the address. */
import { parseWild } from '@core/storage/wmf';
import { audioStats, decodeWav } from '@core/storage/wav';
import { readInstrument } from '@kit/instrument';
import { siblingInstruments, siblingWorks } from '@kit/idb';
import { render } from '@kit/play';
import { SPECIMENS } from '../library';
import { measure, refPlan } from '@kit/loud';
import { evolve } from '../model/evolve';
import { levelGuess } from '../model/acoustics';
import { describe } from '../model/params';
import { readProject } from '../model/project';
import * as carry from './carry';
import * as level from './level';
import * as listen from './listen';
import { message } from './midi';
import { store } from './store';
if (new URLSearchParams(location.search).has('test')) (window as unknown as Record<string, unknown>).__t = { store, carry, listen, level, measure, refPlan, evolve, midi: message, SPECIMENS, levelGuess, describe, readProject, readInstrument, parseWild, audioStats, decodeWav, render, siblingInstruments, siblingWorks };
