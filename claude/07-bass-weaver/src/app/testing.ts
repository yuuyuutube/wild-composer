/** Only loaded with ?test: lets the end-to-end checks and the listening pack read the state behind the screen. */
import { parseWild } from '@core/storage/wmf';
import { parseWrf } from '@core/storage/wrf';
import { togetherness } from '../model/lock';
import { chordAt } from '@kit/theory';
import * as makers from './makers';
import { nameIn } from './names';
import type { store } from './store';
import { planOf, projectOf, type Work } from './work';

/** The line as note names over the chord that sounds with them, bar by bar: something to read next to the audio. */
const written = (w: Work, bars = 4) => Array.from({ length: bars }, (_, i) => `${i + 1}｜${w.line.filter((n) => n.t >= i * 3840 && n.t < (i + 1) * 3840).map((n) => `${nameIn(n.p, w.ground.key)}${w.ground.chords.length ? `(${chordAt(w.ground.chords, n.t).sym})` : ''}@${Math.round(((n.t % 3840) / 960 + 1) * 100) / 100}`).join(' ')}`);
export function open(s: typeof store) { (window as unknown as { __t: unknown }).__t = { s, projectOf, planOf, parseWild, parseWrf, togetherness, makers, written }; }
